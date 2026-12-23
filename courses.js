// Each loop advances a little while turning, so its entrance and exit cross.
function loopPoints(x, y, r) {
  const n = Math.ceil((2 * Math.PI * r) / 3);
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [x + r * (Math.sin(a) + 0.14 * a), y - r * (1 - Math.cos(a))];
  });
}
function generate(i, rings = []) {
  if (i === 4) return [];
  if (i === 5) {
    // An unfinished ski jump. The player draws whatever comes next.
    let points = [];
    for (let j = 0; j <= 100; j++) {
      let t = j / 100;
      points.push([210 * t, 160 * (1 - (1 - t) ** 2) - 54 * t * t]);
    }
    points.push([228, 106 - (18 * 108) / 210]);
    return [points];
  }
  // Each act is a continuous run. No resets or scripted velocity changes.
  const marathons = [
    [
      480,
      0.96,
      "braid",
      "domino",
      "vault",
      "wave",
      "skip",
      "ball",
      "crown",
      "bell",
      "big",
      "drop",
      "braid",
      "ball",
      "vault",
      "domino",
      "wave",
      "crown",
      "double",
      "bell",
      "skip",
      "vault",
      "ball",
      "triple",
      "braid",
      "wave",
      "domino",
      "crown",
      "big",
    ],
    [
      580,
      1.14,
      "skip",
      "triple",
      "ball",
      "crown",
      "vault",
      "domino",
      "wave",
      "braid",
      "deep",
      "bell",
      "skip",
      "crown",
      "domino",
      "vault",
      "triple",
      "wave",
      "ball",
      "braid",
      "double",
      "bell",
      "crown",
      "vault",
      "skip",
      "wave",
      "domino",
      "triple",
      "braid",
      "ball",
      "vault",
      "crown",
      "big",
    ],
    [
      680,
      1.23,
      "vault",
      "braid",
      "ball",
      "skip",
      "wave",
      "domino",
      "crown",
      "triple",
      "drop",
      "bell",
      "vault",
      "braid",
      "skip",
      "ball",
      "crown",
      "wave",
      "double",
      "domino",
      "triple",
      "vault",
      "bell",
      "deep",
      "crown",
      "skip",
      "ball",
      "braid",
      "wave",
      "vault",
      "domino",
      "triple",
      "crown",
      "bell",
      "double",
      "braid",
      "skip",
      "ball",
      "vault",
      "wave",
      "triple",
      "crown",
    ],
  ];
  const courses = [
    [
      355,
      0.78,
      116,
      "domino",
      "jump",
      102,
      128,
      "wave",
      "ball",
      "drop",
      0.31,
      "bell",
      0.23,
      "big",
      0.35,
    ],
    [
      465,
      1.06,
      164,
      119,
      "ball",
      "big",
      150,
      107,
      "domino",
      "wave",
      "double",
      0.29,
      "bell",
      "deep",
      0.33,
      0.25,
      "ball",
    ],
    [
      515,
      0.92,
      "jump",
      "bell",
      122,
      172,
      "domino",
      "big",
      135,
      180,
      126,
      "ball",
      "drop",
      0.33,
      "wave",
      "domino",
      "double",
      0.24,
      0.31,
      "bell",
    ],
    [
      620,
      1.17,
      204,
      151,
      186,
      "domino",
      "big",
      134,
      214,
      "ball",
      "jump",
      165,
      133,
      "bell",
      "wave",
      "double",
      0.29,
      "domino",
      "deep",
      0.35,
      0.26,
      "ball",
      "big",
      "bell",
      0.31,
    ],
  ];
  const [depth, slope, ...features] = courses[i] || marathons[i - 6];
  const out = [[]];
  let x = 0,
    y = 0;
  function point(u, v) {
    x = u;
    y = v;
    out.at(-1).push([x, y]);
  }
  function line(u, v) {
    const X = x,
      Y = y,
      n = Math.ceil(Math.hypot(u - x, v - y) / 9);
    for (let j = 1; j <= n; j++)
      point(X + ((u - X) * j) / n, Y + ((v - Y) * j) / n);
  }
  // Use the same angular sampling to design the landing and draw the launch.
  function arcSteps(radius, angle) {
    const spacing =
      i < 6 ? 3 : Math.min(9, Math.max(3, Math.abs(radius) * 0.012));
    return Math.ceil(Math.abs(radius * angle) / spacing);
  }
  function ringFlight(dx, vy, duration) {
    if (i < 6) return;
    const count = Math.max(1, Math.floor(duration / 0.7));
    for (let j = 1; j <= count; j++) {
      const f = j / (count + 1),
        t = f * duration;
      rings.push([x + dx * f, y + vy * t + (G * t * t) / 2 - 30]);
    }
  }
  function arc(radius, from, to) {
    const X = x,
      Y = y,
      n = arcSteps(radius, to - from);
    for (let j = 1; j <= n; j++) {
      const a = from + ((to - from) * j) / n;
      point(
        X + radius * (Math.sin(from) - Math.sin(a)),
        Y + radius * (Math.cos(a) - Math.cos(from)),
      );
    }
  }
  const valley = depth * 0.72;
  point(-120, -120 * Math.tan(slope));
  line(0, 0);
  const fall = depth - valley * (1 - Math.cos(slope));
  line(fall / Math.tan(slope), fall);
  arc(valley, slope, 0);

  let loss = 0;
  for (const feature of features) {
    const head = y - loss;
    const speed = Math.sqrt(2 * G * head);
    line(x + 160, y);
    if (typeof feature === "number") {
      for (const p of loopPoints(
        x,
        y,
        feature < 1 ? head * feature : feature,
      ).slice(1))
        point(...p);
      line(x + 185, y);
    } else if (feature === "braid" || feature === "crown") {
      // Nested lobes cross one another without welding at the crossings.
      const radii =
        feature === "braid"
          ? [0.34, 0.22, 0.3]
          : [0.205, 0.285, 0.36, 0.285, 0.205];
      for (const ratio of radii) {
        const radius = head * ratio,
          origin = x,
          base = y;
        const n = Math.ceil(
          (2 * Math.PI * radius) / Math.min(9, Math.max(4, radius * 0.02)),
        );
        for (let j = 1; j <= n; j++) {
          const a = (j * 2 * Math.PI) / n;
          point(
            origin +
              radius * (Math.sin(a) + a * (feature === "braid" ? 0.065 : 0.11)),
            base - radius * (1 - Math.cos(a)),
          );
        }
      }
      line(x + head * 0.4, y);
    } else if (feature === "vault") {
      // Launch left from inside an unfinished loop. The ballistic arc
      // must meet the underside of the far lip after a complete flip.
      const theta = 0.48;
      const radius =
        (4 * head * Math.sin(theta)) /
        (2 * Math.PI + 2 * theta + 4 * (1 + Math.cos(theta)) * Math.sin(theta));
      line(x + head * 1.7, y);
      const sweep = Math.PI - theta;
      arc(radius, 0, -sweep);
      const actual = theta + sweep / (2 * arcSteps(radius, sweep));
      const v = Math.sqrt(2 * G * (y - loss)),
        vx = v * Math.cos(actual);
      const length = 2 * (y - loss) * Math.sin(2 * actual);
      const landing = actual + 0.032;
      const X = x - length,
        Y = y,
        offset = 0.45;
      ringFlight(-length, -v * Math.sin(actual), length / vx);
      out.push([]);
      point(X + offset, Y - offset * Math.tan(landing));
      line(X - offset, Y + offset * Math.tan(landing));
      loss += (Y - loss) * Math.sin(0.032) ** 2;
      arc(radius, -Math.PI - landing, -2 * Math.PI);
      line(x + length + head * 0.6, y);
    } else if (feature === "skip") {
      // Three short catches. Each landing curves straight into the next jump.
      for (const angle of [0.38, 0.69, 0.46]) {
        const from = 0;
        const radius =
          (4 * (y - loss) * Math.sin(angle)) /
          (2 * Math.PI -
            2 * angle +
            4 * (1 - Math.cos(angle)) * Math.sin(angle));
        arc(radius, from, -angle);
        const launch = angle - angle / (2 * arcSteps(radius, angle));
        const X = x + 2 * (y - loss) * Math.sin(2 * launch),
          Y = y,
          tilt = launch - 0.032;
        const d = Math.min(6, 0.012 * (y - loss));
        const upward = Math.sqrt(2 * G * (y - loss)) * Math.sin(launch);
        ringFlight(X - x, -upward, (2 * upward) / G);
        out.push([]);
        point(X - d, Y - d * Math.tan(tilt));
        line(X + d, Y + d * Math.tan(tilt));
        loss += (Y - loss) * Math.sin(0.032) ** 2;
        arc(radius, tilt, 0);
      }
    } else if (["ball", "domino", "bell"].includes(feature)) {
      // A pressure plate releases a chain that closes the gap ahead.
      const gate = {
        kind: feature,
        trigger: x,
        y,
        span: speed * 1.12,
        width: Math.max(245, speed * 0.33),
      };
      line(x + gate.span, y);
      out.push([[x, y, gate]]);
      line(x + gate.width, y);
      out.push([[x, y]]);
      line(x + 180, y);
    } else if (feature === "wave") {
      // A wide convex crown leaves just enough positive support at the crest.
      const a = 0.71;
      arc(head * 0.49, 0, -a);
      arc(-head * 2.48, -a, a);
      arc(head * 0.49, a, 0);
    } else {
      const plunge = feature === "deep" || feature === "drop";
      const angle = plunge
        ? 0
        : feature === "big"
          ? 0.86
          : feature === "triple"
            ? 0.96
            : 0.54;
      const turns = feature === "double" ? 2 : feature === "triple" ? 3 : 1;
      let takeoff = 0;
      if (angle) {
        const radius =
          (4 * head * Math.sin(angle)) /
          (2 * Math.PI * turns -
            2 * angle +
            4 * (1 - Math.cos(angle)) * Math.sin(angle));
        arc(radius, 0, -angle);
        takeoff = angle - angle / (2 * arcSteps(radius, angle));
      }
      const v = Math.sqrt(2 * G * (y - loss)),
        vx = v * Math.cos(takeoff),
        up = v * Math.sin(takeoff);
      const drop = plunge ? (feature === "deep" ? 2700 : 1450) : 0;
      const down = Math.sqrt(up * up + 2 * G * drop);
      const range = (vx * (up + down)) / G;
      // Intersect a shallow catch ramp just before its curved runout.
      const catchAngle = Math.atan2(down, vx) - 0.032;
      const X = x + range,
        Y = y + drop;
      const offset = Math.min(8, (0.02 * vx * vx) / G);
      ringFlight(range, -up, range / vx);
      out.push([]);
      point(X - offset, Y - offset * Math.tan(catchAngle));
      line(X + offset, Y + offset * Math.tan(catchAngle));
      loss += (Y - loss) * Math.sin(0.032) ** 2;
      arc((Y - loss) * 0.49, catchAngle, 0);
    }
  }
  line(x + 210, y);
  arc((y - loss) * 0.91, 0, -1.04);
  line(x + 75, y - 75 * Math.tan(1.04));
  return out;
}
