// Distances are canvas units. Positive y points down.
const G = 760,
  impactLimit = 350;
function railsFor(lines) {
  const rails = [];
  rails.gates = [];
  rails.bins = new Map();
  for (const stroke of lines) {
    const points =
      stroke.at(-1)[0] < stroke[0][0] ? [...stroke].reverse() : stroke;
    const gate = stroke[0][2];
    if (gate) rails.gates.push(gate);
    let prev;
    for (let i = 1; i < points.length; i++) {
      let [x, y] = points[i - 1],
        [u, v] = points[i],
        length = Math.hypot(u - x, v - y);
      if (length < 1e-6) continue;
      const edge = {
        strokeDirection: points === stroke ? 1 : -1,
        x,
        y,
        u,
        v,
        length,
        stroke,
        gate,
        tx: (u - x) / length,
        ty: (v - y) / length,
        prev,
      };
      if (prev) prev.next = edge;
      rails.push(edge);
      for (
        let k = Math.floor(Math.min(x, u) / 128);
        k <= Math.floor(Math.max(x, u) / 128);
        k++
      ) {
        if (!rails.bins.has(k)) rails.bins.set(k, []);
        rails.bins.get(k).push(edge);
      }
      prev = edge;
    }
  }
  // A face is oriented so the sled sits on its left (screen coordinates).
  // Keep a single geometric edge in the spatial index and course metadata.
  // Its reverse has the opposite normal and traverses the same stroke backwards.
  for (const e of rails) {
    e.back = {
      x: e.u,
      y: e.v,
      u: e.x,
      v: e.y,
      tx: -e.tx,
      ty: -e.ty,
      length: e.length,
      stroke: e.stroke,
      strokeDirection: -e.strokeDirection,
      gate: e.gate,
      back: e,
    };
  }
  const ends = [];
  for (const e of rails) {
    e.back.next = e.prev?.back;
    e.back.prev = e.next?.back;
    if (!e.next) ends.push(e);
    if (!e.prev) ends.push(e.back);
  }
  // Only join actual stroke ends. Inside a loop the connected path takes
  // priority over every intersecting strand, including its own return path.
  for (const e of ends) {
    if (e.next) continue;
    let next,
      alignment = -Infinity;
    for (const other of ends) {
      if (other === e || other.next || other === e.back) continue;
      const n = other.back;
      if (Math.hypot(n.x - e.u, n.y - e.v) >= 0.01) continue;
      const dot = e.tx * n.tx + e.ty * n.ty;
      if (dot > -0.95 && dot > alignment) {
        next = n;
        alignment = dot;
      }
    }
    if (next) {
      e.next = next;
      next.prev = e;
      next.back.next = e.back;
      e.back.prev = next.back;
    }
  }
  for (let e of rails) {
    // Kinks are discrete collisions, so omit them from smooth curvature.
    const smooth = (q) => q && e.tx * q.tx + e.ty * q.ty >= Math.cos(0.14);
    const n = smooth(e.next) ? e.next : e,
      p = smooth(e.prev) ? e.prev : e;
    const turn = Math.atan2(
      p.tx * n.ty - p.ty * n.tx,
      p.tx * n.tx + p.ty * n.ty,
    );
    e.curve =
      turn /
      (e.length + (e.prev ? p.length / 2 : 0) + (e.next ? n.length / 2 : 0));
  }
  for (const e of rails) e.back.curve = -e.curve;
  return rails;
}
function release(rails, [x, y]) {
  const r = {
    x,
    y,
    vx: 0,
    vy: 0,
    a: 0,
    time: 0,
    load: 0,
    peak: 0,
    air: 0,
    spin: 0,
    flight: 0,
    flips: 0,
    idle: 0,
    turn: 0,
    loops: 0,
    switches: {},
    lean: 0,
    leanRate: 0,
  };
  for (const edge of rails) {
    // At rest start on the face that supports gravity, regardless of pen direction.
    const e = edge.tx < 0 ? edge.back : edge;
    if (e.gate) continue;
    const s = (x - e.x) * e.tx + (y - e.y) * e.ty;
    if (
      s >= -1e-6 &&
      s <= e.length + 1e-6 &&
      Math.abs((x - e.x) * e.ty - (y - e.y) * e.tx) < 1e-5
    ) {
      r.edge = e;
      r.s = s;
      r.speed = 0;
      r.a = Math.atan2(e.ty, e.tx);
      if (s < e.length - 1e-6) break;
    }
  }
  return r;
}
// Test the two roots of the ballistic intersection. The derivative at a root
// selects the approached face. Absorb only the velocity normal to the surface.
function fly(r, rails, dt) {
  let best = dt,
    hit,
    offset,
    alignment = -Infinity;
  const x2 = r.x + r.vx * dt;
  for (
    let k = Math.floor(Math.min(r.x, x2) / 128);
    k <= Math.floor(Math.max(r.x, x2) / 128);
    k++
  )
    for (const e of rails.bins.get(k) || []) {
      if (!solid(e, r)) continue;
      let a = (G * e.tx) / 2,
        b = r.vy * e.tx - r.vx * e.ty,
        c = (r.y - e.y) * e.tx - (r.x - e.x) * e.ty;
      let disc = b * b - 4 * a * c;
      if (disc <= 0) continue;
      const root = Math.sqrt(disc);
      for (const sign of [1, -1]) {
        // Use the conjugate form when b and the signed root nearly cancel.
        let t =
          sign * b > 0
            ? (-2 * c) / (b + sign * root)
            : a === 0
              ? Infinity
              : (-b + sign * root) / (2 * a);
        // A contact computed from a preview sample may round a few ulps
        // beyond this tick, then look like a zero-time root on the next.
        if (t <= 1e-8 || t > dt + 1e-10 || t > best + 1e-8) continue;
        t = Math.min(dt, t);
        const face = sign > 0 ? e : e.back;
        const s =
          (r.x + r.vx * t - face.x) * face.tx +
          (r.y + r.vy * t + (G * t * t) / 2 - face.y) * face.ty;
        if (s < -1e-6 || s > face.length + 1e-6) continue;
        // A simultaneous crossing is not two successive collisions. Favor
        // a runner-side landing and the smallest change of travel direction.
        const angle = r.a + r.spin * t;
        // A brief hop across a returning strand must not snap the runners
        // through 180 degrees. A genuinely inverted approach can still catch.
        const facing = Math.cos(angle) * face.tx + Math.sin(angle) * face.ty;
        if (r.flight + t <= 0.18 && facing < 0 && root <= impactLimit) continue;
        const along = Math.abs(r.vx * face.tx + (r.vy + G * t) * face.ty);
        const match = facing + along / (Math.hypot(r.vx, r.vy + G * t) || 1);
        if (hit && Math.abs(t - best) <= 1e-8 && match <= alignment) continue;
        best = t;
        hit = face;
        offset = s;
        alignment = match;
      }
    }
  r.x += r.vx * best;
  r.y += r.vy * best + (G * best * best) / 2;
  r.vy += G * best;
  r.air += best;
  r.flight += best;
  r.a += r.spin * best;
  r.load = 0;
  if (hit) {
    const impact = r.vy * hit.tx - r.vx * hit.ty;
    if (
      impact > impactLimit ||
      (r.flight > 0.18 && Math.cos(r.a - Math.atan2(hit.ty, hit.tx)) < 0)
    )
      wipeout(r);
    else if (r.flight > 0.18)
      r.flips += Math.floor(
        (Math.abs(r.spin * r.flight) + 1.85) / (Math.PI * 2),
      );
    r.flight = 0;
    r.edge = hit;
    r.s = offset;
    r.speed = r.vx * hit.tx + r.vy * hit.ty;
    r.vx = r.speed * hit.tx;
    r.vy = r.speed * hit.ty;
    // Contact cannot pull Santa onto a ceiling. If the curvature cannot
    // sustain this face, leave immediately without snapping the pose to it.
    if (hit.tx - (r.speed * r.speed * hit.curve) / G < -1e-7) r.edge = null;
  }
  return dt - best;
}
function wipeout(r) {
  if (!r.detached && !r.crash)
    r.crash = {
      x: r.x,
      y: r.y,
      vx: r.vx,
      vy: r.vy,
      a: r.a,
      time: r.time,
      spin: r.spin - r.vx / 70,
    };
}
const bridgeDelay = 0.94;
function solid(e, r) {
  return !e.gate || r.time - r.switches[e.gate.trigger] >= bridgeDelay;
}
function advance(r, rails, dt) {
  const stepTime = dt;
  if (!r.detached)
    for (const gate of rails.gates) {
      if (
        r.switches[gate.trigger] === undefined &&
        r.edge &&
        Math.abs(r.y - gate.y) < 10 &&
        Math.abs(r.x - gate.trigger) < 24
      )
        r.switches = { ...r.switches, [gate.trigger]: r.time };
    }
  r.time += dt;
  // The separated rider keeps his incoming velocity and can land independently.
  if (r.crash) {
    const q = r.crash;
    if (!q.body) {
      const body = release(
        [],
        [q.x + 29 * Math.sin(q.a), q.y - 29 * Math.cos(q.a)],
      );
      Object.assign(body, {
        vx: q.vx,
        vy: q.vy,
        a: q.a,
        spin: q.spin,
        detached: true,
      });
      q.body = body;
    }
    advance(q.body, rails, dt);
    q.angle = (q.angle ?? q.a) + q.spin * dt;
  }
  // Solve along each chord under constant tangential acceleration. At a
  // smooth joint rotate the velocity, preserving its magnitude exactly.
  for (let step = 0; step < 100 && dt > 1e-10; step++) {
    const e = r.edge;
    if (!e) {
      dt = fly(r, rails, dt);
      continue;
    }
    let v = r.speed,
      a = G * e.ty;
    r.load = e.tx - (v * v * e.curve) / G;
    if (r.load < -1e-7) {
      r.spin = v * e.curve;
      r.edge = null;
      continue;
    }
    r.peak = Math.max(r.peak, r.load);
    const dir = Math.sign(v || a) || 1;
    const ds = dir > 0 ? e.length - r.s : -r.s;
    const disc = v * v + 2 * a * ds;
    // Split at a reversal so an underpowered climb rolls back naturally.
    const reversal = v * a < 0 ? -v / a : Infinity;
    const exit =
      disc < 0
        ? Infinity
        : Math.abs(ds) < 1e-10
          ? 0
          : (2 * ds) / (v + dir * Math.sqrt(disc));
    const t = Math.min(dt, exit, reversal);
    r.s += v * t + (a * t * t) / 2;
    r.speed = t === reversal ? 0 : v + a * t;
    r.x = e.x + r.s * e.tx;
    r.y = e.y + r.s * e.ty;
    r.vx = r.speed * e.tx;
    r.vy = r.speed * e.ty;
    dt -= t;
    if (t === exit) {
      r.edge = dir > 0 ? e.next : e.prev;
      if (r.edge && !solid(r.edge, r)) r.edge = null;
      if (r.edge) {
        const n = r.edge;
        r.s = dir > 0 ? 0 : n.length;
        const dot = e.tx * n.tx + e.ty * n.ty;
        // A kink is an impact or a takeoff, never a speed-preserving redirect.
        if (dot < Math.cos(0.14)) {
          const inward = r.vy * n.tx - r.vx * n.ty;
          if (inward < 0) {
            r.edge = null;
            r.spin = 0;
          } else {
            if (inward > impactLimit) wipeout(r);
            r.speed *= Math.max(0, dot);
            r.vx = r.speed * n.tx;
            r.vy = r.speed * n.ty;
          }
        }
      } else {
        const prev = dir > 0 ? e.prev : e.next;
        r.spin = prev
          ? (r.speed *
              Math.atan2(
                prev.tx * e.ty - prev.ty * e.tx,
                prev.tx * e.tx + prev.ty * e.ty,
              ) *
              dir *
              2) /
            (prev.length + e.length)
          : 0;
      }
    }
  }
  // Spring-damped hip rotation responds to support force without feeding
  // energy back into the sled. Keep its state in the replay snapshots.
  const tuck = Math.max(-0.11, Math.min(0.91, (r.load - 1) * 0.155));
  r.leanRate += ((tuck - r.lean) * 360 - r.leanRate * 29) * stepTime;
  r.lean += r.leanRate * stepTime;
  let target = r.edge ? Math.atan2(r.edge.ty, r.edge.tx) : r.a;
  let delta = Math.atan2(Math.sin(target - r.a), Math.cos(target - r.a));
  r.a += delta;
  if (r.edge) {
    r.turn += delta;
    if (Math.abs(r.turn) > Math.PI * 1.94) {
      r.loops++;
      r.turn = 0;
    }
  } else r.turn = 0;
}
