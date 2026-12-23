// Each loop advances a little while turning, so its entrance and exit cross.
function loopPoints(x, y, r) {
  const n = Math.ceil((2 * Math.PI * r) / 3);
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [x + r * (Math.sin(a) + 0.14 * a), y - r * (1 - Math.cos(a))];
  });
}
function generate(i) {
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
  const [depth, slope, ...features] = courses[i];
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
  function arc(radius, from, to) {
    const X = x,
      Y = y,
      n = Math.ceil((Math.abs(radius) * Math.abs(to - from)) / 3);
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
      const angle = plunge ? 0 : feature === "big" ? 0.86 : 0.54;
      const turns = feature === "double" ? 2 : 1;
      let takeoff = 0;
      if (angle) {
        const radius =
          (4 * head * Math.sin(angle)) /
          (2 * Math.PI * turns -
            2 * angle +
            4 * (1 - Math.cos(angle)) * Math.sin(angle));
        arc(radius, 0, -angle);
        takeoff = angle - angle / (2 * Math.ceil((radius * angle) / 3));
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
