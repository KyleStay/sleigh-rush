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
// Detect a sustained final turn before smoothing. Compare equal distances
// either side of a possible corner, not equal counts of pointer events.
// Keep the split on the original vertex so sparse flicks stay accurate.
const takeoffs = new WeakMap();
const approaches = new WeakMap();
function takeoffCorner(pts, lengths, zoom) {
  const end = pts.at(-1),
    len = lengths.at(-1);
  let best,
    strongest = 0.09;
  for (let i = pts.length - 2; i > 0; i--) {
    const tail = (len - lengths[i]) * zoom;
    if (tail > 85 || lengths[i] * zoom < 32) break;
    if (tail < 9 || dist(pts[i], end) * zoom < tail * 0.965) continue;
    const width = Math.min(tail, 16) / zoom;
    function side(sign) {
      const s = lengths[i] + sign * width;
      let k = i;
      while (
        (lengths[k + sign] - s) * sign < 0 &&
        k + sign > 0 &&
        k + sign < pts.length - 1
      )
        k += sign;
      const f = (s - lengths[k]) / (lengths[k + sign] - lengths[k] || 1);
      return pts[k].map((v, j) => v + f * (pts[k + sign][j] - v));
    }
    const left = side(-1),
      right = side(1),
      corner = pts[i];
    const incoming = direction(left, corner),
      angle = direction(corner, end);
    const turn = Math.cos(incoming - angle);
    if (
      turn > 0.9 ||
      turn < -0.55 ||
      Math.cos(direction(corner, right) - angle) < 0.97
    )
      continue;
    const strength = 2 - dist(left, right) / width;
    if (strength > strongest) {
      strongest = strength;
      best = { i, corner, incoming, angle, width };
    }
  }
  return best;
}

// Trim only the knee. The traverse and straight launch share tangents
// with the two ends of this short quadratic fillet.
function fitTakeoff(pts, lengths, zoom, entry, split) {
  const { i, corner, incoming, angle, width } = split;
  const trim = width * 0.53;
  const left = along(corner, incoming, -trim),
    right = along(corner, angle, trim);
  let k = i;
  while (k > 1 && lengths[k - 1] > lengths[i] - trim) k--;
  const out = fittedStroke([...pts.slice(0, k), left], zoom, entry, {
    point: left,
    angle: incoming + Math.PI,
  });
  const knee = out.length - 1;
  const steps = Math.max(32, Math.ceil(trim));
  for (let j = 1; j <= steps; j++) {
    const t = j / steps;
    out.push(
      left.map(
        (v, d) =>
          v * (1 - t) ** 2 + 2 * t * (1 - t) * corner[d] + t * t * right[d],
      ),
    );
  }
  out.push(...sample(right, pts.at(-1)).slice(1));
  takeoffs.set(out, { knee, angle });
  return out;
}

// Horizontal travel beyond both ends distinguishes a drawn return from
// a backwards straight stroke. Ignore small hand tremors.
function returnSpan(path) {
  const a = path[0][0],
    b = path.at(-1)[0];
  let low = a,
    high = a;
  for (const [x] of path) {
    low = Math.min(low, x);
    high = Math.max(high, x);
  }
  return Math.max(high - Math.max(a, b), Math.min(a, b) - low);
}
function meetsFlight(path, angle, zoom) {
  const p = path[0];
  const q = path.find((v) => dist(p, v) * zoom >= 20) || path.at(-1);
  return (
    (q[0] - p[0]) * Math.cos(angle) + (q[1] - p[1]) * Math.sin(angle) >=
    -5 / zoom
  );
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
  const split = !exit && takeoffCorner(pts, lengths, zoom);
  if (split) return fitTakeoff(pts, lengths, zoom, entry, split);
  const spacing = returnSpan(pts) * zoom > 18 ? 14 : 28;
  const n = Math.max(1, Math.round((len * zoom) / spacing)),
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
  else {
    // Use the last deliberate motion, independent of touch event frequency.
    index = 1;
    const lip = at(Math.max(0, len - 24 / zoom));
    if (dist(lip, b) * zoom > 6) angles[n] = direction(lip, b);
  }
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
  if (entry)
    approaches.set(
      out,
      Math.min(out.length - 1, Math.max(8, Math.ceil((out.length - 1) / n))),
    );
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
  if (raw.every((p) => dist(p, raw[0]) * zoom < 12))
    return sample(point, along(point, angle, before + 116 / zoom));
  const path = fittedStroke(raw, zoom, null, exit);
  // A drag away from the landing direction is a backwards drawing, not a
  // request for a hairpin at the contact point.
  if (!meetsFlight(raw, angle, zoom)) return path;
  return easeCatch(guide, path, zoom);
}

// Blend by distance along the drawing. Keep a straight contact patch, then
// fade the correction to zero with zero slope before the launch lip.
function easeCatch(guide, path, zoom, shift = 0) {
  const { point, angle, contact } = guide;
  const lengths = [0];
  for (let i = 1; i < path.length; i++)
    lengths.push(lengths.at(-1) + dist(path[i - 1], path[i]));
  const length = lengths.at(-1);
  const split = takeoffs.get(path);
  const run = Math.min(
    split ? lengths[split.knee] * 0.85 : length * 0.8,
    Math.max(64 / zoom, dist(contact, path[0]) * 1.6),
  );
  const pad = Math.min(run * 0.26, 14 / zoom);
  const out = sample(point, contact);
  for (let i = 1; i < path.length; i++) {
    const d = lengths[i];
    if (d <= run) approaches.set(out, out.length);
    const t = Math.max(0, Math.min(1, (d - pad) / (run - pad)));
    const w = t * t * (3 - 2 * t);
    const straight = along(contact, angle, d);
    out.push(
      path[i].map(
        (v, k) =>
          straight[k] * (1 - w) + w * (v + shift * (contact[k] - path[0][k])),
      ),
    );
  }
  if (split)
    takeoffs.set(out, {
      ...split,
      knee: split.knee + out.length - path.length,
    });
  return out;
}

// Compare the same distance fractions even when the two fits contain very
// different numbers of points (especially around a tightly sampled lip).
function profile(path, parts = 24) {
  const lengths = [0];
  for (let i = 1; i < path.length; i++)
    lengths.push(lengths.at(-1) + dist(path[i - 1], path[i]));
  let j = 1;
  return Array.from({ length: parts + 1 }, (_, i) => {
    const s = (lengths.at(-1) * i) / parts;
    while (j < path.length - 1 && lengths[j] < s) j++;
    const f = (s - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
    return path[j - 1].map((v, k) => v + f * (path[j][k] - v));
  });
}
function editCost(path, target, zoom, reference) {
  const angle = (p) => direction(p.at(-2), p.at(-1));
  const samples = profile(path);
  let cost =
    90 * (1 - Math.cos(angle(path) - angle(target))) +
    30 *
      (1 -
        Math.cos(
          direction(path[0], path[1]) - direction(target[0], target[1]),
        ));
  let worst = 0;
  for (let i = 0; i < samples.length; i++) {
    const error = dist(samples[i], reference[i]) * zoom;
    worst = Math.max(worst, error);
    cost += error / samples.length;
    if (i)
      cost +=
        2 *
        (1 -
          Math.cos(
            direction(samples[i - 1], samples[i]) -
              direction(reference[i - 1], reference[i]),
          ));
  }
  return cost + worst * 0.35 + dist(path.at(-1), target.at(-1)) * zoom * 0.6;
}

// A tail can hit Santa long after he has left the rail. Test the complete
// flight for each cut. Safety is not monotone, so probe back from the end
// before refining the furthest safe interval.
function safePrefix(
  stroke,
  assess,
  first,
  preview,
  zoom,
  deadline,
  requiredReturn,
) {
  const lengths = [0];
  for (let i = 1; i < stroke.length; i++)
    lengths.push(lengths.at(-1) + dist(stroke[i - 1], stroke[i]));
  const total = lengths.at(-1);
  let retained = 0,
    best;
  function tryPath(path, length) {
    if (length <= retained || length * zoom < 12 || path.length < 2)
      return false;
    const result = assess(path);
    if (!result.used || result.crash || result.stalled) return false;
    // Preserve a turn already ridden before impact. A hook drawn after
    // the crash should not disqualify the safe approach.
    if (
      first.returnTravel >= requiredReturn &&
      result.returnTravel < requiredReturn
    )
      return false;
    retained = length;
    best = { stroke: path, changed: true, trimmed: true, crash: false };
    return true;
  }
  if (preview && preview !== stroke) {
    const size = preview.reduce(
      (s, p, i) => (i ? s + dist(p, preview[i - 1]) : 0),
      0,
    );
    if (size < total) tryPath(preview, size);
  }
  if (!first.used && !best && !first.impact) return;
  const n = stroke.length;
  const probes = new Set([n - 1]);
  if (first.impact) {
    let d = Infinity,
      near;
    for (let i = 1; i < n; i++) {
      const delta = dist(stroke[i], first.impact);
      if (delta < d) {
        near = i;
        d = delta;
      }
    }
    if (d * zoom < 12) {
      probes.add(near + 1);
      probes.add(near);
    }
  }
  for (let i = 1; i <= 16; i++) probes.add(Math.ceil(n * (1 - i / 17)));
  let upper = n;
  for (const count of [...probes].sort((a, b) => b - a)) {
    if (count >= n || count < 2) continue;
    if (lengths[count - 1] <= retained || performance.now() > deadline) break;
    if (!tryPath(stroke.slice(0, count), lengths[count - 1])) {
      upper = count;
      continue;
    }
    let lo = count;
    while (upper - lo > 1 && performance.now() < deadline) {
      const mid = Math.floor((lo + upper) / 2);
      if (tryPath(stroke.slice(0, mid), lengths[mid - 1])) lo = mid;
      else upper = mid;
    }
    break;
  }
  return best;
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
    rightTravel = 0,
    leftTravel = 0,
    lipDistance = Infinity,
    lip,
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
      // Rails are indexed left to right. Follow the actual contact face
      // and signed speed, including a gravity-driven reversal on this rail.
      if (sim.speed) {
        const nextLip =
          sim.edge.strokeDirection * sim.speed > 0 ? stroke.at(-1) : stroke[0];
        if (nextLip !== lip) lipDistance = Infinity;
        lip = nextLip;
      }
      if (lip) lipDistance = Math.min(lipDistance, dist([sim.x, sim.y], lip));
      if (last) {
        onLine += Math.hypot(sim.x - last[0], sim.y - last[1]);
        rightTravel += Math.max(0, sim.x - last[0]);
        leftTravel += Math.max(0, last[0] - sim.x);
      }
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
    impact: sim.crash && [sim.crash.x, sim.crash.y],
    stalled: idle > 120,
    lipDistance,
    returnTravel: Math.min(rightTravel, leftTravel),
    used: onLine >= need && need > 0,
    landings,
    loops: sim.loops,
  };
}

function safeStroke(stroke, base, origin, zoom, kind, preview) {
  const assess = (path) =>
    testStroke(path, base, base.length ? origin : downhillStart(path));
  const first = assess(stroke);
  const split = takeoffs.get(stroke);
  const turn = kind === "pencil" && returnSpan(stroke) * zoom > 18;
  const requiredReturn = turn
    ? Math.min(20 / zoom, returnSpan(stroke) * 0.4)
    : 0;
  const keep = {
    stroke,
    changed: false,
    crash: first.crash,
    missed: !first.used || first.stalled,
  };
  if (
    !first.crash &&
    first.used &&
    first.returnTravel >= requiredReturn &&
    (!split || first.lipDistance * zoom < 8) &&
    !first.stalled &&
    (kind !== "loop" || first.loops)
  )
    return keep;
  // Search once in order of distance, including the wider recovery zone.
  const radius = 360 / zoom;
  const entry = nearbyEnd(stroke[0], base, 1),
    exit = nearbyEnd(stroke.at(-1), base, 1);
  const a = stroke[0],
    b = stroke.at(-1);
  const budget = performance.now() + 450;
  const reference = profile(stroke);
  const prefix =
    first.crash && (kind === "pencil" || kind === "curve")
      ? safePrefix(
          stroke,
          assess,
          first,
          preview,
          zoom,
          budget - 280,
          requiredReturn,
        )
      : null;
  // Keep a successful drawing intact ahead of large global corrections.
  if (prefix) return prefix;
  function* alternatives() {
    if (kind === "loop") {
      const height = stroke.reduce((h, p) => Math.max(h, a[1] - p[1]), 0);
      for (const scale of [0.9, 0.78, 0.65, 0.5, 0.38, 0.28]) {
        if (height * scale < 48) break;
        yield loopPoints(...a, (height * scale) / 2);
      }
      return;
    }
    // Reduce waviness only in the traverse, leaving both the approach
    // and every sample of a deliberate takeoff intact.
    if (split || turn || first.crash) {
      let path = stroke;
      for (let pass = 0; pass < 24; pass++) {
        path = path.map((p, i) =>
          i < 3 || i >= (split?.knee ?? path.length - 1) - 2
            ? p
            : p.map((v, j) => (path[i - 2][j] + 2 * v + path[i + 2][j]) / 4),
        );
        if ([2, 9, 23].includes(pass)) yield path;
      }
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
    if (!base.length || entry || exit) return;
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
      const reverse = turn
        ? !meetsFlight(stroke, guide.angle, zoom) ||
          (meetsFlight([...stroke].reverse(), guide.angle, zoom) &&
            dist(b, p) < dist(a, p))
        : (a[0] - b[0]) * Math.cos(guide.angle) > 0;
      const end = reverse ? a : b;
      const raw = reverse ? [...stroke].reverse() : stroke;
      // Preserve the entire outgoing curve, including bends back over itself.
      const orient = (path) => (reverse ? path.reverse() : path);
      yield orient(easeCatch(guide, raw, zoom));
      yield orient(easeCatch(guide, raw, zoom, 1));
      if ((end[0] - p[0]) * Math.cos(guide.angle) > 0) {
        // A single long bend avoids the overshoot of a very late catch.
        const launch = direction(raw.at(-2), end);
        const handle = dist(p, end) * 0.35;
        const u = along(p, guide.angle, handle),
          v = along(end, launch, -handle);
        const patch = sample(guide.point, p);
        const n = Math.max(12, Math.ceil(dist(p, end) / 4));
        for (let j = 1; j < n; j++) {
          const t = j / n,
            s = 1 - t;
          patch.push(
            p.map(
              (x, k) =>
                s ** 3 * x +
                3 * s * s * t * u[k] +
                3 * s * t * t * v[k] +
                t ** 3 * end[k],
            ),
          );
        }
        for (let j = 1; j <= 2; j++)
          patch[patch.length - j] = along(end, launch, (-3 * handle * j) / n);
        patch.push(end);
        yield orient(patch);
      }
      const index = raw.findIndex((q) => forward(q) > 42 / zoom);
      const tail = index < 0 ? [] : raw.slice(index);
      if (tail.length) yield orient(landingStroke(guide, [p, ...tail], zoom));
      if (forward(end) > 42 / zoom)
        yield orient(landingStroke(guide, [p, end], zoom));
      const length = Math.max(65 / zoom, forward(end));
      yield orient(sample(guide.point, along(p, guide.angle, length)));
    }
  }
  let best,
    cost = Infinity;
  for (const candidate of alternatives()) {
    if (candidate.length < 2) continue;
    if (turn && returnSpan(candidate) < returnSpan(stroke) * 0.65) continue;
    if (entry && dist(candidate[0], a) > 0.01) continue;
    if (exit && dist(candidate.at(-1), b) > 0.01) continue;
    let score = editCost(candidate, stroke, zoom, reference);
    if (split) {
      const delta = direction(candidate.at(-2), candidate.at(-1)) - split.angle;
      score +=
        350 * Math.abs(Math.sin(delta / 2)) + dist(candidate.at(-1), b) * zoom;
    }
    if (score >= cost) continue;
    const result = assess(candidate);
    // A near miss at the lip can turn an intended jump into a flat launch.
    if (split && result.lipDistance * zoom > 8) score += 250;
    score += Math.min(100, Math.max(0, result.lipDistance * zoom - 6) * 2);
    if (score >= cost) continue;
    if (
      !result.crash &&
      !result.stalled &&
      result.used &&
      result.returnTravel >= requiredReturn &&
      (kind !== "loop" || result.loops > first.loops)
    ) {
      best = { stroke: candidate, changed: true, crash: false };
      cost = score;
      if (kind === "loop" || score < 2) break;
    }
    if (performance.now() > budget) break;
  }
  if (split && first.used && !first.crash && !first.stalled && cost >= 250)
    return keep;
  return best || keep;
}
function downhillStart(path) {
  const a = path[0],
    b = path.at(-1);
  const fromStart = path[1][1] > a[1],
    fromEnd = path.at(-2)[1] > b[1];
  if (fromStart !== fromEnd) return fromStart ? a : b;
  return a[1] <= b[1] ? a : b;
}
