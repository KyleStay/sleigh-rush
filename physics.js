// Distances are canvas units. Positive y points down.
const G = 760;
function railsFor(lines) {
  const rails = [];
  for (const stroke of lines) {
    const points =
      stroke.at(-1)[0] < stroke[0][0] ? [...stroke].reverse() : stroke;
    let prev;
    for (let i = 1; i < points.length; i++) {
      let [x, y] = points[i - 1],
        [u, v] = points[i],
        length = Math.hypot(u - x, v - y);
      if (length < 1e-6) continue;
      const edge = {
        x,
        y,
        u,
        v,
        length,
        tx: (u - x) / length,
        ty: (v - y) / length,
        prev,
      };
      if (prev) prev.next = edge;
      rails.push(edge);
      prev = edge;
    }
  }
  // Keep crossings independent. Only weld coincident stroke endpoints.
  for (let e of rails)
    if (!e.next) {
      let next = rails.find(
        (n) => !n.prev && n !== e && Math.hypot(n.x - e.u, n.y - e.v) < 0.01,
      );
      if (next) {
        e.next = next;
        next.prev = e;
      }
    }
  for (let e of rails) {
    const n = e.next || e,
      p = e.prev || e;
    const turn = Math.atan2(
      p.tx * n.ty - p.ty * n.tx,
      p.tx * n.tx + p.ty * n.ty,
    );
    e.curve =
      turn /
      (e.length + (e.prev ? p.length / 2 : 0) + (e.next ? n.length / 2 : 0));
  }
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
    idle: 0,
    turn: 0,
    loops: 0,
  };
  for (const e of rails) {
    const s = (x - e.x) * e.tx + (y - e.y) * e.ty;
    if (
      s >= -1e-6 &&
      s <= e.length + 1e-6 &&
      Math.abs((x - e.x) * e.ty - (y - e.y) * e.tx) < 1e-5 &&
      e.tx >= 0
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
// Exact ballistic intersection with each finite, one-sided rail. Capture only
// the inward normal impulse on landing, leaving tangential velocity intact.
function fly(r, rails, dt) {
  let best = dt,
    hit,
    offset;
  for (const e of rails) {
    let a = (G * e.tx) / 2,
      b = r.vy * e.tx - r.vx * e.ty,
      c = (r.y - e.y) * e.tx - (r.x - e.x) * e.ty;
    let disc = b * b - 4 * a * c;
    if (disc <= 0) continue;
    let t =
      Math.abs(a) < 1e-10
        ? b > 0
          ? -c / b
          : Infinity
        : (-b + Math.sqrt(disc)) / (2 * a);
    if (t <= 1e-8 || t > best) continue;
    let s =
      (r.x + r.vx * t - e.x) * e.tx +
      (r.y + r.vy * t + (G * t * t) / 2 - e.y) * e.ty;
    if (s >= -1e-6 && s <= e.length + 1e-6) {
      best = t;
      hit = e;
      offset = s;
    }
  }
  r.x += r.vx * best;
  r.y += r.vy * best + (G * best * best) / 2;
  r.vy += G * best;
  r.air += best;
  r.load = 0;
  if (hit) {
    r.edge = hit;
    r.s = offset;
    r.speed = r.vx * hit.tx + r.vy * hit.ty;
  }
  return dt - best;
}
function advance(r, rails, dt) {
  r.time += dt;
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
      if (r.edge) r.s = dir > 0 ? 0 : r.edge.length;
    }
  }
  let target = r.edge
    ? Math.atan2(r.edge.ty, r.edge.tx)
    : Math.atan2(r.vy, r.vx);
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
