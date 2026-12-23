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
    [355, 0.78, 116, "jump", 102, 128],
    [465, 1.06, 164, 119, "big", 150, 107],
    [515, 0.92, "jump", 122, 172, "big", 135, 180, 126],
    [620, 1.17, 204, 151, 186, "big", 134, 214, "jump", 165, 133],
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
      n = Math.ceil(Math.hypot(u - x, v - y) / 4);
    for (let j = 1; j <= n; j++)
      point(X + ((u - X) * j) / n, Y + ((v - Y) * j) / n);
  }
  function arc(radius, from, to) {
    const X = x,
      Y = y,
      n = Math.ceil((radius * Math.abs(to - from)) / 3);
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
  for (const feature of features) {
    line(x + 160, y);
    if (typeof feature === "number") {
      for (const p of loopPoints(x, y, feature).slice(1)) point(...p);
      line(x + 185, y);
    } else {
      // Symmetric takeoff and landing, separated by the natural flight range.
      const angle = feature === "big" ? 0.86 : 0.54,
        // Pick a radius whose launch angular velocity gives one rotation
        // between the two ramp tangents during unpowered flight.
        r =
          (4 * y * Math.sin(angle)) /
          (2 * Math.PI -
            2 * angle +
            4 * (1 - Math.cos(angle)) * Math.sin(angle));
      arc(r, 0, -angle);
      const takeoff = angle - angle / (2 * Math.ceil((r * angle) / 3));
      const range = 2 * y * Math.sin(2 * takeoff);
      out.push([]);
      point(
        x + range - 10,
        y - 10 * Math.tan(takeoff - 0.01) + (out.length > 2 ? 2 : 0.01),
      );
      line(x + 10, y + 10 * Math.tan(takeoff - 0.01));
      arc(r, angle, 0);
    }
  }
  line(x + 210, y);
  arc(depth * 0.91, 0, -1.04);
  line(x + 75, y - 75 * Math.tan(1.04));
  return out;
}
