const $ = (id) => document.getElementById(id),
  dialog = document.querySelector("dialog"),
  section = document.querySelector("section");
const icon = (name) => '<i style="--icon:url(assets/' + name + '.svg)"></i>';
function bind(id, img, fn) {
  let b = $(id);
  b.innerHTML = icon(img);
  b.onclick = fn;
  b.setAttribute("aria-label", b.title || id);
}
function modal(title, body, options) {
  section.innerHTML = "<h2>" + title + "</h2>" + body;
  for (let [name, fn] of options) {
    let b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => {
      dialog.close();
      fn();
    };
    section.append(b);
  }
  dialog.showModal();
}
bind("close", "x", () => {
  dialog.oncancel?.();
  dialog.close();
});
let audio,
  muted = false;
function chime(n = 0) {
  if (muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  audio.resume();
  let o = audio.createOscillator(),
    g = audio.createGain();
  o.frequency.value = 523 * 2 ** (n / 12);
  o.connect(g);
  g.connect(audio.destination);
  g.gain.value = 0.085;
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.55);
  o.start();
  o.stop(audio.currentTime + 0.6);
}
bind("sound", "volume-2", () => {
  $("sound").innerHTML = icon((muted = !muted) ? "volume-x" : "volume-2");
  chime();
});
bind("full", "maximize", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    modal(
      "Full screen",
      "On iPhone, open Share in Safari, choose Add to Home Screen, then launch Sleigh Rush from its icon.",
      [],
    );
  }
});
document.onfullscreenchange = () =>
  ($("full").innerHTML = icon(
    document.fullscreenElement ? "minimize" : "maximize",
  ));
const names = [
  "Frostpine Valley",
  "Aurora Express",
  "Sugarplum Peaks",
  "Midnight Flight",
  "My Snowpark",
];
const profiles = [
  [
    [-160, 6],
    [0, 0],
    [105, 18],
    [360, 206],
    [490, 226],
    [760, 65],
    [940, 153],
    [1120, 249],
    [1350, 90],
    [1550, 260],
    [1800, 105],
    [1990, 176],
    [2290, 330],
    [2550, 210],
    [2770, 255],
  ],
  [
    [-180, -15],
    [0, 0],
    [290, 255],
    [510, 160],
    [720, 300],
    [1010, 65],
    [1280, 304],
    [1470, 270],
    [1720, 118],
    [1910, 365],
    [2060, 292],
    [2310, 381],
    [2540, 195],
    [2940, 360],
  ],
  [
    [-140, 5],
    [0, 0],
    [135, 54],
    [320, 305],
    [520, 172],
    [655, 234],
    [865, 62],
    [1090, 336],
    [1410, 135],
    [1590, 279],
    [1810, 165],
    [2140, 400],
    [2320, 250],
    [2600, 380],
    [2910, 145],
    [3200, 360],
  ],
  [
    [-120, 0],
    [0, 0],
    [240, 260],
    [455, 166],
    [740, 310],
    [910, 445],
    [1180, 205],
    [1440, 383],
    [1710, 322],
    [2060, 546],
    [2410, 303],
    [2580, 479],
    [2930, 392],
    [3300, 510],
  ],
];
let level = 0,
  lines = [],
  start = [0, 0],
  historyBack = [],
  future = [],
  mode = "edit",
  tool = "pencil",
  cam = [0, 0],
  zoom = 1,
  z,
  ox,
  oy,
  rider,
  stars = [],
  total,
  score,
  finish,
  particles = [],
  draft = [],
  pointers = new Map(),
  gesture,
  curve,
  dirty = false;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function generate(i) {
  if (i === 4) return [];
  let a = profiles[i],
    out = [[]];
  for (let j = 1; j < a.length; j++) {
    let [x, y] = a[j - 1],
      [u, v] = a[j],
      n = Math.ceil((u - x) / 6);
    for (let k = 0; k < n; k++) {
      let t = k / n,
        X = x + (u - x) * t;
      if (
        (i === 3 && ((X > 455 && X < 620) || (X > 1180 && X < 1320))) ||
        (i === 2 && X > 865 && X < 980)
      ) {
        if (out.at(-1).length) out.push([]);
        continue;
      }
      out.at(-1).push([X, y + (v - y) * (0.5 - 0.5 * Math.cos(Math.PI * t))]);
    }
  }
  return out;
}
function save() {
  try {
    localStorage.setItem("rush" + level, JSON.stringify({ lines, start }));
  } catch {
    say("Storage full. Changes are temporary.");
  }
}
function rebuild() {
  stars = [];
  finish = null;
  for (let line of lines) {
    let d = 0;
    for (let j = 1; j < line.length; j++) {
      let p = line[j];
      d += dist(p, line[j - 1]);
      if (d > 123 && dist(p, start) > 85) {
        stars.push([p[0], p[1] - 46]);
        d = 0;
      }
      if (!finish || p[0] > finish[0]) finish = p;
    }
  }
  total = stars.length;
  score = 0;
  particles = [];
  update();
}
function snapshot() {
  return JSON.stringify({ lines, start });
}
function remember() {
  historyBack.push(snapshot());
  if (historyBack.length > 50) historyBack.shift();
  future = [];
}
function restore(state) {
  ({ lines, start } = JSON.parse(state));
  rebuild();
  save();
}
function undo(a, b) {
  if (mode !== "edit" || !a.length) return;
  b.push(snapshot());
  curve = null;
  restore(a.pop());
}
function load(i, fresh = false) {
  pointers.clear();
  select("pencil");
  level = (i + names.length) % names.length;
  mode = "edit";
  cam = [0, 0];
  zoom = 1;
  historyBack = [];
  future = [];
  curve = null;
  draft = [];
  gesture = null;
  lines = generate(level);
  start = [0, 0];
  let data;
  try {
    data = localStorage.getItem("rush" + level);
  } catch {}
  if (data && !fresh) restore(data);
  else rebuild();
  if (fresh) save();
  $("course").innerHTML = names[level] + icon("chevron-down");
  background(level);
  view();
  say("");
}
function view() {
  z = Math.min(W / 1080, H / 650);
  if (W < H) z = Math.min(W / 545, H / 760);
  z *= zoom;
  ox = W * 0.18 - cam[0] * z;
  oy = H * (W < H ? 0.405 : 0.39) - cam[1] * z;
  $("home").textContent = Math.round(zoom * 100) + "%";
}
function resize() {
  W = innerWidth;
  H = innerHeight;
  D = Math.min(devicePixelRatio, 2);
  canvas.width = W * D;
  canvas.height = H * D;
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
  ctx.setTransform(D, 0, 0, D, 0, 0);
  background(level);
  view();
}
onresize = resize;
let timer;
function say(s) {
  clearTimeout(timer);
  $("message").textContent = s;
  if (s) timer = setTimeout(() => say(""), 2500);
}
function update() {
  let edit = mode === "edit",
    run = mode === "run";
  $("tools").hidden = $("zoom").hidden = !edit;
  $("score").hidden = $("reset").hidden = edit;
  $("score").textContent = "★ " + score + " / " + total;
  $("ride").innerHTML =
    icon("play") + (edit ? "Ride" : run ? "Pause" : "Resume");
  $("ride").classList.toggle("running", run);
  $("undo").disabled = !historyBack.length;
  $("redo").disabled = !future.length;
}
function stop() {
  mode = "edit";
  cam = start.slice();
  rebuild();
  view();
  say("");
}
dialog.oncancel = () => {
  if (
    mode === "pause" &&
    section.querySelector("h2")?.textContent.match(/Finish|Off the track/)
  )
    stop();
};
function ride() {
  if (dialog.open) return;
  if (mode === "edit") {
    if (!lines.length) {
      say("Draw a track first");
      return;
    }
    pointers.clear();
    rider = { x: start[0], y: start[1] - 1, vx: 205, vy: 0, a: 0, time: 0 };
    cam = start.slice();
    curve = null;
    draft = [];
    gesture = null;
    mode = "run";
    chime();
    say("");
  } else mode = mode === "run" ? "pause" : "run";
  update();
}
$("ride").onclick = ride;
bind("reset", "rotate-ccw", stop);
function end(win) {
  let best = score;
  try {
    let key = "best-" + level + "-" + total;
    best = Math.max(score, Number(localStorage.getItem(key)));
    if (win) localStorage.setItem(key, best);
  } catch {}
  mode = "pause";
  update();
  if (win) [0, 4, 7, 12].forEach((n, i) => setTimeout(() => chime(n), i * 115));
  modal(
    win ? "Finish!" : "Off the track",
    "★ " +
      score +
      " / " +
      total +
      " stars collected" +
      (win ? " · Best " + best : ""),
    [
      ...(win && level < 4
        ? [["Next course", () => load((level + 1) % 4)]]
        : []),
      [
        "Ride again",
        () => {
          stop();
          ride();
        },
      ],
      ["Edit track", stop],
    ],
  );
}
function tick(dt) {
  let r = rider;
  r.time += dt;
  let x = r.x,
    y = r.y;
  r.vy += 760 * dt;
  r.x += r.vx * dt;
  r.y += r.vy * dt;
  let hit = false;
  for (let line of lines)
    for (let j = 1; j < line.length; j++) {
      let [a, b] = line[j - 1],
        [u, v] = line[j];
      if (a > u) {
        [a, u] = [u, a];
        [b, v] = [v, b];
      }
      if (u - a < 0.01 || r.x < a || r.x > u) continue;
      let m = (v - b) / (u - a),
        h = b + (r.x - a) * m;
      if (y > b + (x - a) * m + 3 || r.y < h - 0.5 || r.vy < m * r.vx - 40)
        continue;
      let angle = Math.atan(m),
        speed = Math.max(
          105,
          Math.min(685, (r.vx + r.vy * m) / Math.hypot(1, m) + dt * 20),
        );
      r.y = h;
      r.vx = speed * Math.cos(angle);
      r.vy = speed * Math.sin(angle);
      hit = true;
      break;
    }
  r.grounded = hit;
  if (hit && level >= 2 && level <= 3) {
    for (let lip of level === 2 ? [865] : [455, 1180]) {
      if (
        x < lip - 12 &&
        r.x >= lip - 12 &&
        Math.abs(r.y - profiles[level].find((q) => q[0] === lip)[1]) < 24
      ) {
        r.vx = 400;
        r.vy = -90;
        chime(12);
      }
    }
  }
  r.a += (Math.atan2(r.vy, r.vx) - r.a) * dt * (hit ? 22 : 5);
  if (hit && Math.random() < 0.45)
    particles.push([
      r.x - 18,
      r.y - 3,
      -100,
      -Math.random() * 100,
      0.35,
      "#fff",
    ]);
  for (let p of stars)
    if (!p.got && Math.hypot(r.x - p[0], r.y - 30 - p[1]) < 52) {
      p.got = true;
      score++;
      chime([0, 4, 7, 12, 7, 4][score % 6]);
      update();
      for (let k = 0; k < 10; k++)
        particles.push([
          p[0],
          p[1],
          Math.random() * 260 - 130,
          Math.random() * 280 - 200,
          0.5,
          "#ffdf68",
        ]);
    }
  cam[0] += (r.x - cam[0]) * dt * 9;
  cam[1] += (r.y - cam[1]) * dt * 4;
  if (finish && r.x >= finish[0] - 5 && Math.abs(r.y - finish[1]) < 90)
    return end(true);
  if (
    r.y > Math.max(start[1], finish?.[1] || 0) + 1100 ||
    r.x > (finish?.[0] || 0) + 250 ||
    r.time > 180
  )
    end(false);
}
bind("prev", "chevron-left", () => load(level - 1));
bind("next", "chevron-right", () => load(level + 1));
bind("course", "map", () =>
  modal(
    "Choose a course",
    "",
    names.map((s, i) => [s, () => load(i)]),
  ),
);
bind("help", "circle-help", () =>
  modal(
    "How to play",
    "<p>Tap the snow while riding to jump. Collect stars and reach the flag. Draw ramps across gaps or take off at speed.</p><p>Drag to sketch a trail or lay a straight line. For a curve, drag between endpoints, then move the bend and release.</p><p>Place the flag tool on a trail to move Santa. Pinch to zoom and pan. Tap the zoom percentage to recenter.</p><p>My Snowpark starts empty. Edits save on this device. Space plays or pauses. Esc returns to editing.</p>",
    [],
  ),
);
function select(t) {
  tool = t;
  curve = null;
  for (let b of $("tools").children) b.classList.toggle("selected", b.id === t);
  canvas.style.cursor = t === "hand" ? "grab" : "crosshair";
}
for (let [id, img, title, fn] of [
  ["pencil", "pencil", "Freehand"],
  ["line", "slash", "Straight line"],
  ["curve", "spline", "Curve"],
  ["erase", "eraser", "Eraser"],
  ["hand", "hand", "Pan"],
  ["spawn", "flag", "Move start"],
  ["undo", "undo-2", "Undo", () => undo(historyBack, future)],
  ["redo", "redo-2", "Redo", () => undo(future, historyBack)],
  [
    "clear",
    "trash-2",
    "Clear track",
    () =>
      modal("Clear track?", "You can undo clearing the track.", [
        [
          "Clear track",
          () => {
            remember();
            lines = [];
            curve = null;
            start = [0, 0];
            rebuild();
            save();
            select("pencil");
          },
        ],
        ...(level < 4
          ? [["Restore original course", () => load(level, true)]]
          : []),
      ]),
  ],
]) {
  if (id === "undo" || id === "clear")
    $("tools").append(document.createElement("b"));
  let b = document.createElement("button");
  b.id = id;
  b.title = title;
  $("tools").append(b);
  bind(id, img, fn || (() => select(id)));
}
select("pencil");
function magnify(value, x = W / 2, y = H / 2) {
  let p = world([x, y]);
  zoom = Math.max(0.32, Math.min(4, value));
  view();
  let q = world([x, y]);
  cam[0] += p[0] - q[0];
  cam[1] += p[1] - q[1];
  view();
}
bind("plus", "plus", () => magnify(zoom * 1.3));
bind("minus", "minus", () => magnify(zoom / 1.3));
bind("home", "flag", () => {
  cam = start.slice();
  zoom = 1;
  view();
});
canvas.onwheel = (e) => {
  e.preventDefault();
  if (mode === "edit")
    magnify(zoom * Math.exp(-e.deltaY * 0.001), e.clientX, e.clientY);
};
const world = ([x, y]) => [(x - ox) / z, (y - oy) / z];
function nearest(p, limit = 16 / z) {
  let best = p;
  for (let l of lines)
    for (let i = 1; i < l.length; i++) {
      let [x, y] = l[i - 1],
        dx = l[i][0] - x,
        dy = l[i][1] - y,
        t = Math.max(
          0,
          Math.min(
            1,
            ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy || 1),
          ),
        ),
        q = [x + t * dx, y + t * dy];
      if (dist(q, p) < limit) {
        limit = dist(q, p);
        best = q;
      }
    }
  return best;
}
function erase(p) {
  let out = [];
  for (let l of lines) {
    let chunk = [];
    for (let q of l) {
      if (dist(p, q) < 19 / z) {
        if (chunk.length > 1) out.push(chunk);
        chunk = [];
      } else chunk.push(q);
    }
    if (chunk.length > 1) out.push(chunk);
  }
  lines = out;
}
function sample(a, b, m) {
  let n = Math.max(
    2,
    Math.ceil((m ? dist(a, m) + dist(m, b) : dist(a, b)) / 5),
  );
  return Array.from({ length: n + 1 }, (_, i) => {
    let t = i / n;
    return a.map((v, j) =>
      m
        ? v * (1 - t) ** 2 + 2 * m[j] * t * (1 - t) + b[j] * t * t
        : v + (b[j] - v) * t,
    );
  });
}
function pinch() {
  let [a, b] = pointers.values();
  return [dist(a, b), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]];
}
canvas.onpointerdown = (e) => {
  if (mode === "run" && rider.grounded) {
    rider.vy = Math.min(-260, rider.vy - 245);
    rider.grounded = false;
    chime(9);
    return;
  }
  if (mode !== "edit") return;
  canvas.setPointerCapture(e.pointerId);
  let s = [e.clientX, e.clientY];
  pointers.set(e.pointerId, s);
  if (pointers.size > 1) {
    if (gesture?.tool === "erase") undo(historyBack, future);
    gesture = { pinch: pinch() };
    draft = [];
    curve = null;
    return;
  }
  let p = world(s);
  gesture = { tool: e.button === 1 ? "hand" : tool, s, p };
  if (tool === "erase") {
    remember();
    erase(p);
  } else if (tool === "spawn") {
    remember();
    start = nearest(p, Infinity);
    rebuild();
    save();
  } else if (tool === "curve" && curve) draft = sample(...curve, p);
  else draft = [nearest(p)];
};
canvas.onpointermove = (e) => {
  if (!gesture || !pointers.has(e.pointerId)) return;
  let s = [e.clientX, e.clientY],
    g = gesture;
  pointers.set(e.pointerId, s);
  if (g.pinch) {
    if (pointers.size < 2) return;
    let [d, m] = pinch(),
      [old, a] = g.pinch;
    magnify((zoom * d) / (old || 1), ...a);
    cam[0] += (a[0] - m[0]) / z;
    cam[1] += (a[1] - m[1]) / z;
    view();
    g.pinch = [d, m];
    return;
  }
  let p = world(s);
  if (g.tool === "hand") {
    cam[0] += (g.s[0] - s[0]) / z;
    cam[1] += (g.s[1] - s[1]) / z;
    view();
  }
  if (g.tool === "erase") for (let q of sample(g.p, p)) erase(q);
  if (g.tool === "pencil" && dist(draft.at(-1), p) > 3 / z) draft.push(p);
  if (g.tool === "curve" || g.tool === "line")
    draft = curve ? sample(...curve, p) : sample(draft[0], nearest(p));
  g.s = s;
  g.p = p;
};
canvas.onpointerup = (e) => {
  pointers.delete(e.pointerId);
  let g = gesture;
  if (!g) return;
  if (g.pinch && pointers.size) return;
  gesture = null;
  if (g.tool === "erase") {
    rebuild();
    save();
  }
  if (draft.length > 1 && dist(draft[0], draft.at(-1)) > 4) {
    if (g.tool === "curve" && !curve) {
      curve = [draft[0], draft.at(-1)];
      say("Drag to bend the curve");
      return;
    }
    if (g.tool === "pencil") {
      draft[draft.length - 1] = nearest(draft.at(-1));
      for (let k = 0; k < 2; k++)
        draft = draft.map((p, i, l) =>
          !i || i === l.length - 1
            ? p
            : p.map((v, j) => (l[i - 1][j] + 2 * v + l[i + 1][j]) / 4),
        );
      draft = draft.flatMap((p, i, l) =>
        i ? sample(l[i - 1], p).slice(1) : [p],
      );
    }
    remember();
    if (!lines.length)
      start = draft[0][0] < draft.at(-1)[0] ? draft[0] : draft.at(-1);
    lines.push(draft);
    curve = null;
    rebuild();
    save();
    say("");
  }
  draft = [];
};
canvas.onpointercancel = () => {
  pointers.clear();
  gesture = null;
  draft = [];
  rebuild();
  save();
};
onkeydown = (e) => {
  if (dialog.open) return;
  if (e.code === "Space") {
    e.preventDefault();
    ride();
  }
  if (e.key === "Escape") stop();
  if ((e.metaKey || e.ctrlKey) && e.key === "z") {
    e.preventDefault();
    $(e.shiftKey ? "redo" : "undo").click();
  }
};
function draw(t) {
  c.drawImage(sky, 0, 0, W, H);
  for (let i = 0; i < (W * H) / 5500; i++)
    dot(
      (i * 197.73 + Math.sin(t + i) * 9 + W) % W,
      (i * 173.6 + t * (9 + (i % 18))) % H,
      0.6 + (i % 4) * 0.45,
      "#ffffff9c",
    );
  c.save();
  c.translate(ox, oy);
  c.scale(z, z);
  for (let l of lines) {
    c.save();
    c.translate(0, 5);
    path(l, "#24346899", 12);
    c.translate(0, -2);
    path(l, "#8fdcff", 10);
    c.restore();
    path(l, "#fff", 9);
  }
  if (lines.length && (level === 2 || level === 3))
    for (let lip of level === 2 ? [865] : [455, 1180]) {
      let origin = [lip, profiles[level].find((q) => q[0] === lip)[1]],
        point = nearest(origin, 24);
      if (point === origin) continue;
      let [x, y] = point;
      for (let j = 0; j < 3; j++)
        path(
          [
            [x - 45 + 12 * j, y - 12],
            [x - 38 + 12 * j, y - 6],
            [x - 45 + 12 * j, y],
          ],
          "#62ffe2",
          4,
        );
    }
  if (draft.length > 1) {
    path(draft, "#ffda64", 7);
    for (let p of [draft[0], draft.at(-1)]) dot(...p, 7, "white");
  }
  for (let [i, p] of stars.entries()) {
    if (p.got || p[0] * z + ox > W + 20 || p[0] * z + ox < -20) continue;
    let x = p[0],
      y = p[1] + 3 * Math.sin(t * 3 + i);
    glow(x, y, 32, "#ffcf4855");
    star(x, y, 15);
    dot(x - 3, y - 4, 2, "#fff8bf");
  }
  if (finish) {
    let [x, y] = finish;
    path(
      [
        [x, y],
        [x, y - 105],
      ],
      "white",
      6,
    );
    for (let j = 0; j < 6; j++)
      path(
        [
          [x, y - j * 17],
          [x, y - j * 17 - 7],
        ],
        "#ff4353",
        6,
      );
    path(
      [
        [x, y - 103],
        [x + 54, y - 88],
        [x, y - 70],
      ],
      "#fa3455",
    );
    star(x + 15, y - 87, 7);
  }
  if (lines.length) {
    if (mode === "edit") santa(...start, 0, t);
    else santa(rider.x, rider.y, rider.a, t);
  } else {
    c.fillStyle = "white";
    c.textAlign = "center";
    c.font = "26px Lilita";
    c.fillText("Draw your first slope", (W / 2 - ox) / z, (H * 0.45 - oy) / z);
  }
  for (let p of particles) dot(p[0], p[1], p[4] * 7, p[5]);
  if (gesture?.tool === "erase") dot(...gesture.p, 19 / z, "#ff556688");
  c.restore();
}
let last = 0,
  acc = 0;
function edgeScroll(dt) {
  if (
    !gesture ||
    gesture.pinch ||
    !["line", "curve", "pencil"].includes(gesture.tool) ||
    !pointers.size
  )
    return;
  const [x, y] = gesture.s;
  const speed = (v, size) => Math.max(0, v - size + 36) - Math.max(0, 36 - v);
  let dx = speed(x, W),
    dy = speed(y, H);
  if (!dx && !dy) return;
  cam[0] += (dx * dt * 10) / z;
  cam[1] += (dy * dt * 10) / z;
  view();
  canvas.onpointermove({
    pointerId: pointers.keys().next().value,
    clientX: x,
    clientY: y,
  });
}
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (mode === "run" && !dialog.open) {
    acc += dt;
    while (acc >= 1 / 120 && mode === "run") {
      tick(1 / 120);
      acc -= 1 / 120;
    }
    for (let p of particles) {
      p[0] += p[2] * dt;
      p[1] += p[3] * dt;
      p[3] += 400 * dt;
      p[4] -= dt;
    }
    particles = particles.filter((p) => p[4] > 0);
    view();
  }
  if (mode === "edit" && !dialog.open) edgeScroll(dt);
  draw(now / 1000);
  requestAnimationFrame(frame);
}
resize();
load(0);
requestAnimationFrame(frame);
