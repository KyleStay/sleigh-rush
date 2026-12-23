// Work in screen-sized tolerances, then commit ordinary editable track points.
const direction = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const along = (p, a, d) => [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d];
function nearbyEnd(p, paths, radius, except) {
  let best = null;
  for (const l of paths) {
    if (l.length < 2 || l[0][2]) continue;
    for (const first of [true, false]) {
      const end = first ? l[0] : l.at(-1),
        d = dist(p, end);
      if (d >= radius || (except && dist(except, end) < 0.01)) continue;
      let j = first ? 1 : l.length - 2;
      while (j > 0 && j < l.length - 1 && dist(l[j], end) < 0.001)
        j += first ? 1 : -1;
      best = { point: end.slice(0, 2), angle: direction(l[j], end) };
      radius = d;
    }
  }
  return best;
}
// Give each input sample equal weight per unit of distance, independent of
// event rate, then fit a smooth piecewise cubic through the filtered knots.
function fittedStroke(raw, zoom, entry, exit) {
  const a = entry?.point || raw[0],
    b = exit?.point || raw.at(-1);
  const pts = [a, ...raw.slice(1, -1), b];
  const lengths = [0];
  for (let i = 1; i < pts.length; i++)
    lengths.push(lengths.at(-1) + dist(pts[i - 1], pts[i]));
  const len = lengths.at(-1);
  if (len < 3 / zoom) return [a];
  const n = Math.max(1, Math.round((len * zoom) / 28)),
    knots = [a];
  let index = 1;
  function at(s) {
    while (index < pts.length - 1 && lengths[index] < s) index++;
    const f =
      (s - lengths[index - 1]) / (lengths[index] - lengths[index - 1] || 1);
    return pts[index].map((v, j) => pts[index - 1][j] * (1 - f) + v * f);
  }
  for (let i = 1; i < n; i++) {
    const q = [0, 0];
    for (let k = -4; k <= 4; k++) {
      const p = at((len * (i + k / 8)) / n);
      for (let j = 0; j < 2; j++) q[j] += (p[j] * (5 - Math.abs(k))) / 25;
    }
    knots.push(q);
  }
  knots.push(b);
  // Ease into the joint over a finger-width instead of a sharp first chord.
  for (const [joint, reverse] of [
    [entry, false],
    [exit, true],
  ]) {
    if (!joint || n < 2) continue;
    const j = reverse ? n - 1 : 1;
    const d = dist(joint.point, knots[j]);
    const guide = along(joint.point, joint.angle, d);
    if (d < 1 || dist(knots[j], guide) > 1.55 * d) continue;
    knots[j] = knots[j].map((v, k) => 0.38 * v + 0.62 * guide[k]);
  }
  const angles = knots.map((p, i) =>
    direction(knots[Math.max(0, i - 1)], knots[Math.min(n, i + 1)]),
  );
  if (entry) angles[0] = entry.angle;
  if (exit) angles[n] = exit.angle + Math.PI;
  const out = [a];
  for (let i = 0; i < n; i++) {
    const p = knots[i],
      q = knots[i + 1],
      d = dist(p, q);
    if (d < 1e-5) continue;
    const u = along(p, angles[i], d / 3),
      v = along(q, angles[i + 1], -d / 3);
    const steps = Math.max(8, Math.ceil(d / 4));
    for (let j = 1; j <= steps; j++) {
      const t = j / steps,
        s = 1 - t;
      out.push(
        p.map(
          (w, k) =>
            s * s * s * w +
            3 * s * s * t * u[k] +
            3 * s * t * t * v[k] +
            t * t * t * q[k],
        ),
      );
    }
  }
  // A steady tangent at a free lip prevents tiny finger tremors turning
  // into extreme launch spin. Leave the intentional middle curvature intact.
  if (out.length >= 7) {
    for (const reverse of [false, true]) {
      const end = reverse ? out.length - 1 : 0,
        step = reverse ? -1 : 1;
      const anchor = out[end],
        angle = reverse ? angles[n] + Math.PI : angles[0];
      for (let j = 1; j <= 2; j++) {
        const index = end + j * step;
        out[index] = along(anchor, angle, dist(anchor, out[index]));
      }
    }
  }
  return out;
}
// Choose a catch just shallower than the descent. The projected normal
// impulse and the angle of the runners must both be inside the crash limits.
function landingGuide(sim) {
  if (
    sim.edge ||
    sim.crash ||
    sim.flight < 0.16 ||
    sim.vy < 0 ||
    Math.abs(sim.vx) < 20
  )
    return null;
  const speed = Math.hypot(sim.vx, sim.vy);
  const right = sim.vx > 0;
  const slope = Math.atan2(sim.vy, Math.abs(sim.vx));
  const limit = Math.asin(Math.min(0.95, (impactLimit * 0.8) / speed));
  const incoming = right ? slope : -slope;
  for (const fraction of [0.32, 0.48, 0.65, 0.8, 1]) {
    const delta = Math.min(slope + 0.1, limit * fraction);
    const tilt = incoming - (right ? delta : -delta);
    if (Math.cos(sim.a - tilt) < 0.16) continue;
    const angle = right ? tilt : tilt + Math.PI;
    const before = Math.min(
      10,
      (Math.abs(sim.vx) * speed * Math.sin(delta)) / (G * 2),
    );
    // Display the usable angle range under the finger. Clip both ends
    // to the same runner orientation constraint used for a suggested catch.
    const sign = right ? 1 : -1;
    const bounds = [0.025, limit].map((d) => {
      let a = incoming - sign * d;
      if (Math.cos(sim.a - a) < 0.16) {
        let lo = tilt,
          hi = a;
        for (let i = 0; i < 10; i++) {
          const mid = (lo + hi) / 2;
          if (Math.cos(sim.a - mid) >= 0.16) lo = mid;
          else hi = mid;
        }
        a = lo;
      }
      return right ? a : a + Math.PI;
    });
    return {
      point: along([sim.x, sim.y], angle, -before),
      angle,
      contact: [sim.x, sim.y],
      before,
      bounds,
    };
  }
  return false;
}
function findLanding(p, trail, radius) {
  let selected;
  for (const frame of trail) {
    const guide = frame[8];
    if (!guide) continue;
    const d = dist(p, guide.contact);
    if (d < radius) {
      selected = guide;
      radius = d;
    }
  }
  return selected;
}
function landingStroke(guide, raw, zoom, exit) {
  const { point, angle, before } = guide;
  const join = along(point, angle, before + 26 / zoom);
  const first = sample(point, join);
  let i = raw.findIndex((p) => dist(p, point) > 42 / zoom);
  if (i < 0) return sample(point, along(join, angle, 90 / zoom));
  const tail = fittedStroke(
    [join, ...raw.slice(i)],
    zoom,
    { point: join, angle },
    exit,
  );
  return first.concat(tail.slice(1));
}

// Evaluate a stroke with the same fixed timesteps, collisions, and switch
// timing as playback. Missing the new line is not a successful repair.
function testStroke(stroke, base, origin) {
  const track = railsFor(stroke.length ? [...base, stroke] : base);
  const sim = release(track, origin);
  let bottom = origin[1],
    length = 0,
    idle = 0,
    onLine = 0,
    landings = [],
    last = null;
  for (const edge of track) {
    bottom = Math.max(bottom, edge.y, edge.v);
    if (edge.stroke === stroke) length += edge.length;
  }
  const need = Math.min(length * 0.55, 55);
  let end = null;
  if (!sandbox()) {
    for (const path of stroke.length ? [...base, stroke] : base)
      for (const point of [path[0], path.at(-1)])
        if (!end || point[0] > end[0]) end = point;
  }
  for (let i = 0; i < (sandbox() ? 14400 : 54000); i++) {
    if (sim.edge?.stroke === stroke) {
      if (last) onLine += Math.hypot(sim.x - last[0], sim.y - last[1]);
      last = [sim.x, sim.y];
    } else last = null;
    if (!sim.edge && i % 3 === 0) {
      const guide = landingGuide(sim);
      if (guide) landings.push(guide);
    }
    if (
      sim.crash ||
      sim.y > bottom + fallLimit ||
      idle > 120 ||
      (end && Math.hypot(sim.x - end[0], sim.y - end[1]) < 14)
    )
      break;
    advance(sim, track, 1 / 120);
    idle = Math.hypot(sim.vx, sim.vy) < 0.01 ? idle + 1 : 0;
  }
  return {
    crash: !!sim.crash,
    stalled: idle > 120,
    used: onLine >= need && need > 0,
    landings,
    loops: sim.loops,
  };
}

function safeStroke(stroke, base, origin, zoom, kind, force = false) {
  const assess = (path) =>
    testStroke(path, base, base.length ? origin : leftEnd(path));
  const first = assess(stroke);
  const keep = {
    stroke,
    changed: false,
    crash: first.crash,
    missed: !first.used || first.stalled,
  };
  if (
    !first.crash &&
    first.used &&
    !first.stalled &&
    (kind !== "loop" || first.loops)
  )
    return keep;
  const radius = (force ? 360 : first.crash ? 210 : 75) / zoom;
  const entry = nearbyEnd(stroke[0], base, 1),
    exit = nearbyEnd(stroke.at(-1), base, 1);
  const a = stroke[0],
    b = stroke.at(-1);
  const budget = performance.now() + (force ? 450 : 110);
  function* alternatives() {
    if (kind === "loop") {
      const height = stroke.reduce((h, p) => Math.max(h, a[1] - p[1]), 0);
      for (const scale of [0.9, 0.78, 0.65, 0.5, 0.38, 0.28]) {
        if (height * scale < 48) break;
        yield loopPoints(...a, (height * scale) / 2);
      }
      return;
    }
    // Soften bends first, keeping the endpoints and any existing joins.
    if (first.crash || entry || exit || !base.length) {
      for (const parts of [6, 3, 1]) {
        const raw = Array.from(
          { length: parts + 1 },
          (_, i) => stroke[Math.round((i * (stroke.length - 1)) / parts)],
        );
        yield fittedStroke(raw, zoom, entry, exit);
      }
      if (!base.length) {
        const [p, q] = a[0] < b[0] ? [a, b] : [b, a];
        for (const drop of [12, 35, 60])
          yield sample(p, [q[0], Math.max(q[1], p[1] + drop / zoom)]);
      }
      if (entry && !exit) {
        const length = dist(a, b);
        for (const weight of [0.35, 0.65, 1]) {
          const tip = along(a, entry.angle, length);
          yield fittedStroke(
            [a, b.map((v, i) => v + (tip[i] - v) * weight)],
            zoom,
            entry,
          );
        }
      }
    }
    if (!base.length || (entry && exit && !force)) return;
    // Look for a catch near the entire drawn path, including when the player
    // drew backwards or began far away from the predicted flight.
    let guides = first.landings;
    // A premature collision can hide the rest of the useful flight path.
    if (first.crash && base.length && base.length < 150 && guides.length < 12) {
      const prior = testStroke([], base, origin);
      guides = prior.landings;
    }
    const hits = [];
    for (const guide of guides) {
      const p = guide.contact;
      let d = radius;
      for (
        let j = 0;
        j < stroke.length;
        j += Math.max(1, Math.floor(stroke.length / 35))
      ) {
        const q = stroke[j];
        if (Math.abs(q[0] - p[0]) < d) d = Math.min(d, dist(q, p));
      }
      if (d < radius) hits.push({ guide, d });
    }
    hits.sort((l, r) => l.d - r.d);
    for (const { guide } of hits.slice(0, 6)) {
      const p = guide.contact;
      const forward = (q) =>
        (q[0] - p[0]) * Math.cos(guide.angle) +
        (q[1] - p[1]) * Math.sin(guide.angle);
      const reverse = forward(a) > forward(b);
      const end = reverse ? a : b,
        anchor = reverse ? entry : exit;
      const raw = reverse ? [...stroke].reverse() : stroke;
      const tail = raw.filter((q) => forward(q) > 42 / zoom);
      if (tail.length) yield landingStroke(guide, [p, ...tail], zoom, anchor);
      if (forward(end) > 42 / zoom)
        yield landingStroke(guide, [p, end], zoom, anchor);
      if (!anchor || force) {
        const length = Math.max(65 / zoom, forward(end));
        yield sample(guide.point, along(p, guide.angle, length));
      }
    }
  }
  for (const candidate of alternatives()) {
    if (candidate.length < 2) continue;
    const result = assess(candidate);
    if (
      !result.crash &&
      !result.stalled &&
      result.used &&
      (kind !== "loop" || result.loops > first.loops)
    )
      return { stroke: candidate, changed: true, crash: false };
    if (performance.now() > budget) break;
  }
  return keep;
}
function leftEnd(path) {
  return path[0][0] < path.at(-1)[0] ? path[0] : path.at(-1);
}
