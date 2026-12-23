const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d"),
  sky = document.createElement("canvas");
let c = ctx,
  W,
  H,
  D,
  seed;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function dot(x, y, r, col) {
  c.fillStyle = col;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
}
function box(x, y, w, h, col, r = 0) {
  c.fillStyle = col;
  c.beginPath();
  if (c.roundRect) c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
  c.fill();
}
function path(points, col, width = 0) {
  c.beginPath();
  for (let [x, y] of points) c.lineTo(x, y);
  if (width) {
    c.lineJoin = c.lineCap = "round";
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  } else {
    c.fillStyle = col;
    c.fill();
  }
}
function glow(x, y, r, col) {
  let g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, "transparent");
  dot(x, y, r, g);
}
function star(x, y, r, n = 5, col = "#ffda49") {
  let p = Array.from({ length: 2 * n }, (_, i) => {
    let a = (i * Math.PI) / n,
      s = i % 2 ? r * 0.48 : r;
    return [x + s * Math.sin(a), y - s * Math.cos(a)];
  });
  if (n === 5) {
    path(p, "#ec8723", 4);
    path(p, "#fff5ac", 2);
  }
  path(p, col);
}
function pine(x, y, h, dark, light, lights = false) {
  c.save();
  c.translate(x, y);
  c.scale(h / 100, h / 100);
  box(-3, -16, 6, 16, dark);
  for (let i = 3; i >= 0; i--) {
    let w = 12 + i * 5,
      t = -100 + i * 17;
    path(
      [
        [0, t],
        [-w, t + 36],
        [-w * 0.5, t + 33],
        [-w * 0.62, t + 39],
        [0, t + 36],
        [w * 0.6, t + 39],
        [w * 0.5, t + 33],
        [w, t + 36],
      ],
      dark,
    );
    path(
      [
        [0, t],
        [-w * 0.86, t + 30],
        [-w * 0.28, t + 25],
        [-w * 0.38, t + 29],
        [w * 0.25, t + 23],
        [w * 0.8, t + 29],
      ],
      light,
    );
    if (lights) {
      for (let j = -2; j <= 2; j++) {
        let a = j * w * 0.35,
          b = t + 31 - Math.abs(j) * 2;
        let col = ["#ff7785", "#ffdf70", "#61fff1"][(i + j + 3) % 3];
        glow(a, b, 6, col);
        dot(a, b, 1.45, col);
      }
    }
  }
  if (lights) star(0, -100, 6);
  c.restore();
}
function cabin(x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  box(-32, -34, 70, 36, "#412856");
  box(15, -55, 8, 30, "#382654");
  path(
    [
      [-41, -33],
      [-12, -62],
      [17, -33],
      [45, -33],
      [23, -62],
      [-12, -62],
    ],
    "#55528e",
  );
  path(
    [
      [-35, -31],
      [-12, -57],
      [13, -31],
    ],
    "#412856",
  );
  path(
    [
      [-41, -32],
      [-12, -62],
      [16, -32],
      [45, -32],
    ],
    "#e3edff",
    7,
  );
  for (let a of [-19, 3, 22]) {
    glow(a, -18, 21, "#ff914bad");
    box(a - 5, -24, 11, 14, "#ffcf73", 1);
    box(a, -24, 1, 14, "#994052");
    box(a - 5, -18, 11, 1, "#994052");
  }
  dot(-12, -40, 4, "#ffdf8d");
  c.restore();
}
function background(theme) {
  sky.width = canvas.width;
  sky.height = canvas.height;
  c = sky.getContext("2d");
  c.scale(D, D);
  seed = 178 + theme;
  let g = c.createLinearGradient(0, 0, 0, H);
  let colors = [
    ["#101b50", "#39448e", "#b179b7", "#ffc0aa"],
    ["#081e48", "#125377", "#45bab5", "#ffc895"],
    ["#271557", "#683b99", "#d56698", "#ffbb83"],
    ["#091939", "#20487f", "#519ecd", "#fadaee"],
    ["#081e48", "#125377", "#45bab5", "#ffc895"],
    ["#271557", "#683b99", "#d56698", "#ffbb83"],
    ["#351637", "#98344e", "#ee8276", "#ffdb8d"],
    ["#0d143b", "#353482", "#9967c0", "#faabac"],
    ["#081e39", "#104b69", "#4a9eb0", "#ffbfa5"],
  ][theme];
  colors.forEach((v, i) => g.addColorStop([0, 0.32, 0.57, 0.76][i], v));
  box(0, 0, W, H, g);
  for (let i = 0; i < (W * H) / 2700; i++) {
    let x = W * rand(),
      y = H * rand() * 0.65;
    dot(x, y, rand() * 1.3, "#fff9");
    if (i % 14 === 0) star(x, y, 2 + rand() * 4, 4, "#fffada");
  }
  if (theme === 8) {
    // Long, softly layered curtains of polar light.
    for (let j = 0; j < 3; j++)
      for (let x = 0; x < W; x += 2) {
        const u = x / W;
        const edge =
          H *
          (0.24 +
            j * 0.062 +
            0.07 * Math.sin(7 * u + j * 0.6) +
            0.024 * Math.cos(16 * u + j));
        const ribbon = c.createLinearGradient(0, edge - H * 0.24, 0, edge + 15);
        ribbon.addColorStop(0, "transparent");
        ribbon.addColorStop(0.9, ["#79ffcf6b", "#54fae657", "#cb99ff57"][j]);
        ribbon.addColorStop(1, "transparent");
        box(x, edge - H * 0.24, 2, H * 0.24 + 15, ribbon);
      }
  }
  if (theme === 6) {
    for (let j = 0; j <= 40; j++) {
      let x = (j * W) / 40,
        y = H * (0.095 + 0.09 * Math.abs(Math.sin((j * Math.PI) / 20)));
      if (j > 0)
        path(
          [
            [
              ((j - 1) * W) / 40,
              H * (0.095 + 0.09 * Math.abs(Math.sin(((j - 1) * Math.PI) / 20))),
            ],
            [x, y],
          ],
          "#301438",
          2,
        );
      const col = ["#ff7081", "#ffdb64", "#87ffdf"][j % 3];
      glow(x, y + 6, 16, col);
      dot(x, y + 6, 3.5, col);
    }
  }
  let mx = W * 0.81,
    my = H * (W < 650 ? 0.245 : 0.215),
    r = Math.min(W * 0.078, H * 0.061);
  glow(mx, my, r * 3.5, "#ffe5a859");
  dot(mx, my, r, "#fff2c4");
  for (let i = 0; i < 9; i++) {
    let a = rand() * 6.28,
      d = rand() * r * 0.75;
    dot(
      mx + d * Math.cos(a),
      my + d * Math.sin(a),
      r * rand() * 0.14,
      "#ffd89266",
    );
  }
  for (let i = 0; i < 2; i++) {
    for (let x = -H * 0.4; x < W + H * 0.5; x += H * (0.16 + rand() * 0.24)) {
      let y = H * (0.42 + i * 0.14 + rand() * 0.17),
        w = H * (0.25 + rand() * 0.25);
      path(
        [
          [x - w, y + w],
          [x, y],
          [x + w, y + w],
          [x + w, H],
          [x - w, H],
        ],
        i ? "#515597" : "#8074b4",
      );
      path(
        [
          [x, y],
          [x - w * 0.16, y + w * 0.31],
          [x - w * 0.03, y + w * 0.45],
          [x - w * 0.31, y + w],
          [x + w, y + w],
        ],
        i ? "#424883" : "#7366a7",
      );
      path(
        [
          [x - w * 0.32, y + w * 0.32],
          [x, y],
          [x + w * 0.33, y + w * 0.33],
          [x + w * 0.1, y + w * 0.2],
          [x + w * 0.08, y + w * 0.28],
          [x - w * 0.04, y + w * 0.15],
          [x - w * 0.17, y + w * 0.3],
          [x - w * 0.15, y + w * 0.22],
        ],
        i ? "#a9a9df" : "#dac9ef",
      );
    }
  }
  for (let i = 0; i < 3; i++) {
    let base = (x) =>
      H * (0.725 + i * 0.102 + 0.046 * Math.sin((x / H) * 6 + i * 3));
    let color = ["#394683", "#253768", "#13244f"][i];
    for (let x = -10; x < W + 20; x += 5 + rand() * 10)
      pine(
        x,
        base(x) + 5,
        H * (0.035 + rand() * 0.12),
        color,
        ["#5c67a1", "#435797", "#30477c"][i],
      );
    path(
      [
        [0, H],
        ...Array.from({ length: Math.ceil(W / 5) + 1 }, (_, j) => [
          j * 5,
          base(j * 5),
        ]),
        [W, H],
      ],
      color,
    );
    if (i === 0)
      for (let j = 0; j < 7; j++) {
        let x = W * (0.29 + rand() * 0.52);
        cabin(x, base(x) + 8, (H / 1000) * (0.55 + rand() * 0.65));
      }
    if (i === 1) {
      cabin(W * 0.72, base(W * 0.72), H / 720);
      cabin(W * 0.23, base(W * 0.23), H / 920);
    }
  }
  for (let x of [0.025, 0.115, 0.91, 0.99])
    pine(
      x * W,
      H * 1.02,
      H * (x === 0.025 || x === 0.99 ? 0.39 : 0.265),
      "#0d2047",
      "#667fba",
      true,
    );
  c = ctx;
}
function santa(x, y, a, t, part = "both", lean = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const size = mode === "edit" ? 0.86 : Math.max(0.86, 0.49 / z);
  c.scale(size, size);
  const red = "#f03343",
    wine = "#9e1838",
    fur = "#fff9eb",
    boot = "#281d41";
  if (part !== "sled") {
    path(
      [
        [-14, -21],
        [13, -19],
        [18, -26],
      ],
      boot,
      10,
    );
    c.save();
    c.translate(-11, -21);
    c.rotate(lean);
    c.translate(11, 21);
    path(
      [
        [-21, -43],
        [-44, -45 + Math.sin(t) * 3],
        [-66, -53 + Math.cos(t) * 5],
        [-58, -45],
        [-68, -40],
        [-43, -37],
        [-22, -35],
      ],
      red,
    );
    dot(-22, -27, 17, wine);
    dot(-10, -29, 18, red);
    path(
      [
        [-23, -22],
        [1, -21],
      ],
      boot,
      5,
    );
    box(-4, -24, 7, 6, "#ffd65a");
    dot(-9, -52, 15, "#ffe2ae");
    path(
      [
        [-26, -55],
        [-36, -60],
        [-26, -73],
        [-15, -77],
        [-5, -73],
        [4, -59],
      ],
      red,
    );
    dot(-36, -59, 6, fur);
    path(
      [
        [-25, -56],
        [-11, -61],
        [3, -60],
      ],
      fur,
      8,
    );
    dot(-1, -54, 1.9, boot);
    dot(6, -50, 4, "#ff9165");
    for (let [u, v, r] of [
      [-20, -48, 6],
      [-13, -42, 8],
      [-5, -39, 8],
      [2, -43, 7],
      [6, -46, 4],
    ])
      dot(u, v, r, fur);
    path(
      [
        [-15, -34],
        [-1, -29],
        [7, -33],
      ],
      red,
      9,
    );
    dot(8, -33, 5, "#143657");
    c.restore();
    const handX = -11 + 19 * Math.cos(lean) + 12 * Math.sin(lean);
    const handY = -21 + 19 * Math.sin(lean) - 12 * Math.cos(lean);
    path(
      [
        [handX, handY],
        [32, -17],
      ],
      "#542440",
      2,
    );
  }
  if (part !== "rider") {
    path(
      [
        [-23, -14],
        [-18, -3],
      ],
      "#ffc450",
      4,
    );
    path(
      [
        [17, -14],
        [15, -3],
      ],
      "#ffc450",
      4,
    );
    path(
      [
        [-36, -26],
        [-22, -17],
        [23, -17],
        [35, -23],
        [26, -8],
        [-24, -8],
      ],
      wine,
    );
    path(
      [
        [-36, -26],
        [-24, -16],
        [22, -16],
        [35, -23],
      ],
      "#ff5250",
      5,
    );
    path(
      [
        [-37, -3],
        [26, -3],
        [40, -10],
        [41, -16],
        [36, -17],
      ],
      "#ffcf54",
      4,
    );
  }
  c.restore();
}

// Switch times live in each replay frame, so scrubbing also rewinds the toys.
function drawMachine(g, age) {
  const { trigger: x, y, span: w, width: b } = g;
  if ((x + w + b) * z + ox < 0 || x * z + ox > W) return;
  const clamp = (t) => Math.min(1, Math.max(0, t));
  const f = clamp(age / 0.63),
    lift = clamp((age - 0.63) / (bridgeDelay - 0.63)),
    s = w / 780;
  const gold = "#ffce57",
    cream = "#fff1ce",
    red = "#ef3655",
    blue = "#233969",
    mint = "#58ebcd";
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  function wheel(x, y, r, a) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    for (let j = 0; j < 10; j++) {
      c.rotate(Math.PI / 5);
      box(-4, -r - 4, 8, 11, gold, 2);
    }
    dot(0, 0, r, gold);
    dot(0, 0, r - 5, blue);
    for (let j = 0; j < 6; j++) {
      c.rotate(Math.PI / 3);
      box(-2, 0, 4, r - 5, gold);
    }
    dot(0, 0, 5, cream);
    c.restore();
  }
  const active = age >= 0;
  path(
    [
      [0, 0],
      [0, 75],
      [716, 75],
      [716, 15],
    ],
    blue,
    9,
  );
  path(
    [
      [0, 0],
      [0, 75],
      [716, 75],
      [716, 15],
    ],
    gold,
    3,
  );
  box(-27, -(active ? 6 : 14), 54, 15, active ? mint : red, 6);
  for (let j = 0; j < 13; j++)
    dot(25 + j * 54, 75, 5, f * 13 > j ? mint : cream);
  // A line of presents, a snowball chute, or a swinging bell relay.
  if (g.kind === "domino") {
    for (let i = 0; i < 13; i++) {
      c.save();
      c.translate(42 + 50 * i, 69);
      c.rotate(clamp((f * 14 - i) / 1.7) * 1.07);
      box(-10, -57, 21, 57, i % 2 ? mint : red, 4);
      box(-3, -57, 6, 57, cream);
      box(-10, -41, 21, 6, cream);
      c.restore();
    }
  } else if (g.kind === "ball") {
    path(
      [
        [15, 105],
        [680, 230],
        [715, 78],
      ],
      blue,
      11,
    );
    path(
      [
        [15, 103],
        [680, 228],
      ],
      cream,
      5,
    );
    const p = clamp(f * 1.15) ** 2;
    c.save();
    c.translate(45 + 610 * p, 82 + 115 * p);
    c.rotate(21 * p);
    dot(0, 0, 24, "#a7dcff");
    dot(-3, -3, 21, "white");
    dot(-9, 4, 4, "#bcdff6");
    dot(7, -5, 3, "#bcdff6");
    c.restore();
    wheel(689, 217, 26, clamp((f - 0.86) * 7) * 3);
  } else {
    for (let i = 0; i < 8; i++) {
      const t = clamp(f * 9 - i);
      c.save();
      c.translate(55 + i * 84, 76);
      c.rotate(-Math.sin(t * Math.PI) * 1.02);
      path(
        [
          [0, 0],
          [0, 65],
        ],
        cream,
        4,
      );
      dot(0, 66, 19, t > 0 ? mint : gold);
      box(-23, 73, 46, 7, cream, 3);
      dot(0, 84, 6, gold);
      c.restore();
    }
  }
  wheel(718, 70, 28, f * 6);
  wheel(764, 47, 19, -lift * 8);
  const B = b / s;
  const hinge = g.kind === "bell",
    slide = g.kind === "ball";
  const tipX = hinge
    ? 780 + B * Math.cos((1 - lift) * 1.23)
    : slide
      ? 780 + B * lift
      : 780 + B / 2;
  const tipY = hinge
    ? B * Math.sin((1 - lift) * 1.23)
    : slide
      ? 0
      : 137 * (1 - lift);
  // The weight drops as the bridge rises; it only becomes solid at rest.
  path(
    [
      [738, 80 + lift * 137],
      [738, -115],
      [780 + B / 2, -115],
      [tipX, tipY],
    ],
    cream,
    3,
  );
  wheel(738, -115, 16, 6 * lift);
  wheel(780 + B / 2, -115, 16, 6 * lift);
  box(714, 83 + lift * 137, 48, 45, red, 7);
  box(733, 83 + lift * 137, 9, 45, gold);
  box(714, 96 + lift * 137, 48, 7, gold);
  c.translate(780, hinge || slide ? 0 : tipY);
  if (hinge) c.rotate((1 - lift) * 1.23);
  if (slide) c.scale(Math.max(0.02, lift), 1);
  box(0, -4, B, 21, blue, 4);
  box(0, -5, B, 9, cream, 3);
  for (let i = 8; i < B - 5; i += 23) dot(i, 10, 4, lift === 1 ? mint : gold);
  c.restore();
}
function wreath(x, y, time) {
  c.save();
  c.translate(x, y);
  const radius = Math.max(64, 39 / z);
  c.scale(radius / 65, radius / 65);
  for (let j = 0; j < 32; j++) {
    c.rotate(Math.PI / 16);
    dot(0, 65, 10, j % 2 ? "#157169" : "#074850");
    if (j % 2 === 0) {
      const color = ["#ff3456", "#ffe697", "#52ffde"][j % 3];
      glow(0, 65, 14, color);
      dot(0, 65, 4 + Math.sin(time * 6 + j), color);
    }
  }
  path(
    [
      [-19, -78],
      [18, -55],
      [19, -79],
      [-19, -56],
    ],
    "#fb3a51",
  );
  dot(0, -66, 6, "#ffc854");
  c.restore();
}

function comets(t) {
  for (let i = 0; i < 5; i++) {
    let phase = (t * 0.16 + i * 0.213) % 1;
    const x = W * (1.35 - 1.7 * phase),
      y = H * (0.03 + i * 0.058 + phase * 0.28);
    const tail = c.createLinearGradient(x, y, x + W * 0.16, y - H * 0.026);
    tail.addColorStop(0, "#fff7df");
    tail.addColorStop(1, "transparent");
    path(
      [
        [x, y],
        [x + W * 0.16, y - H * 0.026],
      ],
      tail,
      2,
    );
    glow(x, y, 13, "#ffd3a5");
    star(x, y, 5, 4, "#fffcec");
  }
}
