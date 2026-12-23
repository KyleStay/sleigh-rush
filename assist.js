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
