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
  c.roundRect(x, y, w, h, r);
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
  ][theme % 4];
  colors.forEach((v, i) => g.addColorStop([0, 0.32, 0.57, 0.76][i], v));
  box(0, 0, W, H, g);
  for (let i = 0; i < (W * H) / 2700; i++) {
    let x = W * rand(),
      y = H * rand() * 0.65;
    dot(x, y, rand() * 1.3, "#fff9");
    if (i % 14 === 0) star(x, y, 2 + rand() * 4, 4, "#fffada");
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
function santa(x, y, a, t, part = "both") {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(0.86, 0.86);
  const red = "#f03343",
    wine = "#9e1838",
    fur = "#fff9eb",
    boot = "#281d41";
  if (part !== "sled") {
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
        [-14, -21],
        [13, -19],
        [18, -26],
      ],
      boot,
      10,
    );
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
    path(
      [
        [9, -32],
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
