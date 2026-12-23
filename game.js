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
  "Frostpine Factory",
  "Aurora Express",
  "Sugarplum Works",
  "Midnight Flight",
  "My Snowpark",
  "Jump Lab",
  "Holly Helix",
  "Comet Run",
  "Polar Odyssey",
];
const courseOrder = [0, 1, 2, 3, 6, 7, 8, 4, 5];
const durations = [
  "0:34",
  "0:37",
  "0:47",
  "0:59",
  "",
  "",
  "2:20",
  "3:47",
  "5:15",
];
const sandbox = () => level === 4 || level === 5;
const nextId = (step) =>
  courseOrder[
    (courseOrder.indexOf(level) + step + courseOrder.length) %
      courseOrder.length
  ];
let rings = [],
  original = [],
  lineBounds = new Map(),
  starBins = new Map();
const fallLimit = 16000;
let rails = [];
let ghost = [],
  slow = false,
  lowPoint = 0,
  editorCam = [0, 0],
  focus = null;
let assist = true;
bind("assist", "magnet", () => {
  assist = !assist;
  $("assist").setAttribute("aria-pressed", assist);
  say(assist ? "Drawing assist on" : "Drawing assist off");
});
let showGhost = true,
  previewPending = false,
  lastPreview = 0;
bind("ghost", "ghost", () => {
  showGhost = !showGhost;
  $("ghost").setAttribute("aria-pressed", showGhost);
  if (showGhost) trace();
  update();
});
function trace(track = rails, origin = start) {
  previewPending = false;
  ghost = [];
  if (!track.length || !showGhost) return;
  const sim = release(track, origin);
  const bottom =
    track === rails
      ? lowPoint
      : track.reduce((m, e) => Math.max(m, e.y, e.v), origin[1]);
  let idle = 0,
    wasGrounded = !!sim.edge,
    rodeDraft = false;
  for (let i = 0; i < (sandbox() ? 14400 : 54000); i++) {
    const ground = !!sim.edge;
    if (ground && sim.edge.stroke === draft) rodeDraft = true;
    const landing = ground && !wasGrounded;
    const done =
      sim.crash ||
      sim.y > bottom + fallLimit ||
      idle > 120 ||
      (finish &&
        track === rails &&
        Math.hypot(sim.x - finish[0], sim.y - finish[1]) < 14);
    if (i % 3 === 0 || ground !== wasGrounded || done)
      ghost.push([
        sim.x,
        sim.y,
        sim.a,
        ground,
        sim.time,
        sim.lean,
        !!sim.crash,
        landing,
        landingGuide(sim),
      ]);
    if (done) break;
    wasGrounded = ground;
    advance(sim, track, 1 / 120);
    idle = Math.hypot(sim.vx, sim.vy) < 0.01 ? idle + 1 : 0;
  }
  return rodeDraft && !sim.crash && idle <= 120;
}
function drawGhost() {
  const gap = Math.max(65, 118 * z);
  let last = start,
    previousDot = null;
  c.save();
  const guides = assist && tool === "pencil";
  if (guides) {
    let prev;
    for (const frame of ghost) {
      if (
        prev &&
        frame[8] != null &&
        prev[8] != null &&
        Math.abs(frame[0] * z + ox - W / 2) < W / 2 + 100
      )
        path(
          [prev, frame],
          frame[8] && prev[8] ? "#43ffce53" : "#ff5c7455",
          15 / z,
        );
      prev = frame;
    }
  }
  for (const [x, y, a, ground, time, lean, crash, landing, guide] of ghost) {
    const sx = x * z + ox,
      sy = y * z + oy;
    const visible = sx >= -90 && sx <= W + 90 && sy >= -90 && sy <= H + 90;
    if (!visible) {
      if (
        Math.hypot(x - last[0], y - last[1]) * z >=
        gap * (landing ? 0.62 : 1)
      )
        last = [x, y];
      continue;
    }
    if (
      !ground &&
      (!previousDot ||
        Math.hypot(x - previousDot[0], y - previousDot[1]) * z >= 11)
    ) {
      dot(
        x,
        y,
        2.8 / z,
        guides && guide !== null ? (guide ? "#85ffda" : "#ff8392") : "#ffdf80",
      );
      previousDot = [x, y];
    }
    if (landing) dot(x, y, 5 / z, "#59ffcd");
    if (crash) {
      c.save();
      c.translate(x, y);
      c.scale(1 / z, 1 / z);
      dot(0, 0, 11, "#eb3554");
      path(
        [
          [-4, -4],
          [4, 4],
        ],
        "white",
        2.5,
      );
      path(
        [
          [-4, 4],
          [4, -4],
        ],
        "white",
        2.5,
      );
      c.restore();
    }
    if (
      !crash &&
      Math.hypot(x - last[0], y - last[1]) * z < gap * (landing ? 0.62 : 1)
    )
      continue;
    last = [x, y];
    c.globalAlpha = crash ? 0.66 : landing ? 0.56 : ground ? 0.34 : 0.43;
    santa(x, y, a, time, "both", lean);
    c.globalAlpha = 1;
  }
  c.restore();
}
function editHere() {
  const [x, y] = focus || [rider.x, rider.y];
  stop();
  cam = [x - (W * 0.25) / z, y - (H * 0.15) / z];
  view();
}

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
  dirty = false;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function pristine() {
  return (
    start[0] === 0 &&
    start[1] === 0 &&
    lines.length === original.length &&
    lines.every((l, i) => l === original[i])
  );
}
function resetLevel() {
  if (mode !== "edit") stop();
  remember();
  lines = original.slice();
  start = [0, 0];
  cam = [0, 0];
  zoom = 1;
  draft = [];
  gesture = null;
  select("pencil");
  rebuild();
  view();
  save();
  say("Level reset");
}
function confirmReset() {
  modal(
    "Reset level?",
    "Restore " +
      names[level] +
      " and its starting point. You can undo this until you leave the level.",
    [
      ["Reset level", resetLevel],
      ["Cancel", () => {}],
    ],
  );
}
$("restoreLevel").onclick = confirmReset;
$("share").onclick = shareTrack;
function save() {
  if (sharedTrack) return;
  try {
    if (pristine()) localStorage.removeItem("rush" + level);
    else localStorage.setItem("rush" + level, snapshot());
  } catch {
    say("Storage full. Changes are temporary.");
  }
}
function rebuild() {
  stars = [];
  rails = railsFor(lines);
  finish = null;
  lineBounds = new Map();
  for (let line of lines) {
    let min = Infinity,
      max = -Infinity;
    for (const p of line) {
      min = Math.min(min, p[0]);
      max = Math.max(max, p[0]);
    }
    lineBounds.set(line, [min, max]);
    let d = 0;
    for (let j = 1; j < line.length; j++) {
      let p = line[j];
      d += dist(p, line[j - 1]);
      if (
        !line[0][2] &&
        d >
          (level >= 6
            ? Math.max(155, Math.sqrt(Math.max(0, p[1])) * 7)
            : 123) &&
        p[0] > start[0] &&
        dist(p, start) > 85
      ) {
        let a = Math.atan2(p[1] - line[j - 1][1], p[0] - line[j - 1][0]);
        if (line.at(-1)[0] < line[0][0]) a += Math.PI;
        stars.push([p[0] + 42 * Math.sin(a), p[1] - 42 * Math.cos(a)]);
        d = 0;
      }
      if (j === line.length - 1) {
        const end = line[0][0] > p[0] ? line[0] : p;
        if (!finish || end[0] > finish[0]) finish = end;
      }
    }
  }
  // Place stars along the ballistic arc over gaps between ramps.
  if (level < 6)
    for (let e of rails) {
      if (e.next || e.ty >= 0 || e.tx <= 0 || e.v <= start[1]) continue;
      const speed = Math.sqrt(2 * G * (e.v - start[1]));
      const span = (-2 * speed * e.ty) / G;
      const range = span * speed * e.tx;
      if (
        !rails.some(
          (n) =>
            !n.prev &&
            Math.abs(n.x - e.u - range) < 35 &&
            Math.abs(n.y - e.v) < 40,
        )
      )
        continue;
      for (let j = 1; j < range / 135; j++) {
        const t = (span * j) / Math.ceil(range / 135);
        stars.push([
          e.u + speed * e.tx * t,
          e.v + speed * e.ty * t + (G * t * t) / 2 - 32,
        ]);
      }
    }
  lowPoint = rails.reduce((max, e) => Math.max(max, e.y, e.v), start[1]);
  if (sandbox()) {
    stars = [];
    finish = null;
  }
  trace();
  if (finish) for (const [x, y] of rings) stars.push([x, y, true]);
  starBins = new Map();
  for (const p of stars) {
    const bin = Math.floor(p[0] / 512);
    if (!starBins.has(bin)) starBins.set(bin, []);
    starBins.get(bin).push(p);
  }
  total = stars.length;
  score = 0;
  particles = [];
  update();
}
function snapshot() {
  // Keep unmodified generated strokes by index, even on multi-minute tracks.
  return JSON.stringify({
    lines: lines.map((l) => {
      const i = original.indexOf(l);
      return i < 0 ? l : i;
    }),
    start,
  });
}
function remember() {
  historyBack.push(snapshot());
  if (historyBack.length > 50) historyBack.shift();
  future = [];
}
function readTrack(state) {
  const saved = JSON.parse(state);
  const point = (p) =>
    Array.isArray(p) &&
    Number.isFinite(p[0]) &&
    Number.isFinite(p[1]) &&
    Math.abs(p[0]) < 1e7 &&
    Math.abs(p[1]) < 1e7;
  if (!point(saved?.start) || !Array.isArray(saved.lines))
    throw Error("Invalid saved start");
  const paths = saved.lines.map((l) => (Number.isInteger(l) ? original[l] : l));
  if (!paths.every((l) => Array.isArray(l) && l.length >= 2 && l.every(point)))
    throw Error("Invalid saved stroke");
  lines = paths;
  start = saved.start;
}
function restore(state) {
  readTrack(state);
  rebuild();
  save();
}
function undo(a, b) {
  if (mode !== "edit" || !a.length) return;
  b.push(snapshot());
  restore(a.pop());
}
function load(i, fresh = false, incoming = null) {
  sharedTrack = !!incoming;
  if (!incoming && location.hash.startsWith("#track="))
    history.replaceState(null, "", location.href.split("#")[0]);
  pointers.clear();
  select("pencil");
  level = (i + names.length) % names.length;
  mode = "edit";
  cam = [0, 0];
  zoom = 1;
  historyBack = [];
  future = [];
  draft = [];
  gesture = null;
  rings = [];
  original = generate(level, rings);
  lines = original.slice();
  start = [0, 0];
  let data;
  try {
    data = localStorage.getItem("rush" + level);
  } catch {}
  let warning = "";
  if (incoming) {
    readTrack(JSON.stringify(incoming));
    cam = start.slice();
    warning = "Shared copy. Share again to keep edits.";
  } else if (data && !fresh) {
    try {
      readTrack(data);
    } catch {
      // Never replace an unreadable track just because the page opened.
      // Keep a recovery copy if the user later edits the default course.
      try {
        localStorage.setItem("rush-recovery-" + level, data);
      } catch {}
      warning = "Saved track unavailable. Opened the original.";
    }
  }
  rebuild();
  if (fresh) save();
  $("course").innerHTML =
    (sharedTrack ? "Shared track" : names[level]) + icon("chevron-down");
  background(level);
  view();
  if (
    incoming &&
    ghost.find((q) => Math.abs(q[0] - start[0]) > 1)?.[0] < start[0]
  ) {
    cam[0] -= (W * 0.64) / z;
    view();
  }
  say(warning);
}
function view() {
  z = Math.min(W / 1080, H / 650);
  if (W < H) z = Math.min(W / 545, H / 760);
  const editing = mode === "edit";
  if (!editing)
    z = Math.min(W / (W < H ? 640 : 900), H / 790) / (rider?.scale || 1);
  else z *= zoom;

  ox = W * (editing ? 0.18 : 0.5) - cam[0] * z;
  oy = H * (editing ? (W < H ? 0.405 : 0.31) : 0.52) - cam[1] * z;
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
  $("score").hidden = edit || sandbox();
  $("reset").hidden = $("speed").hidden = edit;
  $("here").hidden = mode !== "pause";
  $("share").hidden = !edit;
  $("sandbox").hidden = !edit || level === 5;
  $("restoreLevel").hidden = !edit || level === 4 || pristine();
  $("progress").hidden = edit || !finish;
  $("scrubber").hidden = mode !== "pause" || !recording.length;
  $("scrubber").max = Math.max(0, recording.length - 1);
  $("scrubber").value = recording.length - 1;
  $("score").textContent = "★ " + score + " / " + total;
  $("ride").innerHTML =
    icon("play") +
    (edit
      ? "Ride"
      : run
        ? "Pause"
        : rider.crash && rider.time - rider.crash.time >= 0.8
          ? "Retry"
          : "Resume");
  $("ride").classList.toggle("running", run);
  $("undo").disabled = !historyBack.length;
  $("redo").disabled = !future.length;
}
function stop() {
  mode = "edit";
  cam = editorCam.slice();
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
    editorCam = cam.slice();
    focus = null;
    recording = [];
    acc = 0;
    rider = release(rails, start);
    cam = start.slice();
    draft = [];
    gesture = null;
    mode = "run";
    chime();
    say("");
  } else {
    if (
      mode === "pause" &&
      rider.crash &&
      rider.time - rider.crash.time >= 0.8
    ) {
      stop();
      ride();
      return;
    }
    if (mode === "pause") {
      recording.length = Number($("scrubber").value) + 1;
      for (let p of stars) if (!p.got) delete p.collectedAt;
      focus = null;
    }
    mode = mode === "run" ? "pause" : "run";
  }
  update();
}
let recording = [];
$("speed").onclick = () => {
  $("speed").textContent = (slow = !slow) ? "¼×" : "1×";
};
$("sandbox").onclick = () => load(5);
$("here").onclick = editHere;
$("scrubber").oninput = (e) => {
  let i = Number(e.target.value);
  rider = { ...recording[i] };
  if (rider.crash)
    rider.crash = {
      ...rider.crash,
      body: rider.crash.body ? { ...rider.crash.body } : null,
    };
  focus = null;
  particles = [];
  score = 0;
  for (let p of stars) {
    p.got = p.collectedAt <= rider.time;
    if (p.got) score++;
  }
  $("score").textContent = "★ " + score + " / " + total;
  $("ride").innerHTML =
    icon("play") +
    (rider.crash && rider.time - rider.crash.time >= 0.8 ? "Retry" : "Resume");
  cam = [rider.x, rider.y];
  view();
};
$("ride").onclick = ride;
bind("reset", "rotate-ccw", stop);
function end(win) {
  let best = score;
  try {
    let key = "best-" + level + "-" + total;
    best = Math.max(score, Number(localStorage.getItem(key)));
    if (win && !sharedTrack) localStorage.setItem(key, best);
  } catch {}
  mode = "pause";
  update();
  if (win) [0, 4, 7, 12].forEach((n, i) => setTimeout(() => chime(n), i * 115));
  modal(
    win ? "Finish!" : "Off the track",
    (!sandbox() ? Object.keys(rider.switches).length + " bridges · " : "") +
      rider.loops +
      " loops · " +
      rider.peak.toFixed(1) +
      " g peak · " +
      rider.air.toFixed(1) +
      " s airborne<br>★ " +
      score +
      " / " +
      total +
      " stars collected" +
      (win ? " · Best " + best : ""),
    [
      ...(win && !sandbox()
        ? [["Next course", () => load(level === 8 ? 0 : nextId(1))]]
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
// Forecast a short stretch of the real course. Looking along the tangent
// alone sends the camera past the apex of a hairpin or rollback.
function followRide(r, dt) {
  if (!r.lookUntil || r.time >= r.lookUntil) {
    const future = { ...r };
    for (let i = 0; i < 30 && !future.crash; i++)
      advance(future, rails, 1 / 120);
    r.lookX = future.x - r.x;
    r.lookY = future.y - r.y;
    r.lookUntil = r.time + 0.05;
  }
  const width = W / z,
    height = H / z;
  for (const [axis, pos, lead, span] of [
    [0, r.x, r.lookX, width],
    [1, r.y, r.lookY, height],
  ]) {
    const aim = pos + Math.max(-span * 0.24, Math.min(span * 0.24, lead));
    cam[axis] += (aim - cam[axis]) * (1 - Math.exp(-dt * 9));
    cam[axis] = Math.max(
      pos - span * 0.22,
      Math.min(pos + span * 0.22, cam[axis]),
    );
  }
}
function tick(dt) {
  let r = rider;
  const switches = r.switches;
  advance(r, rails, dt);
  if (switches !== r.switches) chime(-9);
  for (const g of rails.gates) {
    const age = r.time - r.switches[g.trigger];
    if (age >= bridgeDelay && age < bridgeDelay + dt) chime(16);
  }
  const speed = Math.hypot(r.vx, r.vy);
  const desired = Math.min(2.8, Math.max(1, speed / 900));
  r.scale = (r.scale || 1) + (desired - (r.scale || 1)) * dt * 4;
  recording.push({
    ...r,
    crash: r.crash
      ? { ...r.crash, body: r.crash.body ? { ...r.crash.body } : null }
      : null,
  });
  if (r.crash) {
    const age = r.time - r.crash.time;
    if (age < dt) {
      chime(-20);
      say("Wipeout!");
    }
    if (age > 0.8) {
      focus = [r.crash.x, r.crash.y];
      mode = "pause";
      update();
    }
    return;
  }
  r.idle = Math.hypot(r.vx, r.vy) < 0.01 ? r.idle + dt : 0;
  if (r.idle > 1) {
    stop();
    say("Start on a downhill slope");
    return;
  }
  if (r.edge && Math.random() < 0.45)
    particles.push([
      r.x - 18,
      r.y - 3,
      -100,
      -Math.random() * 100,
      0.35,
      "#fff",
    ]);
  for (
    let k = Math.floor((r.x - 90) / 512);
    k <= Math.floor((r.x + 90) / 512);
    k++
  )
    for (let p of starBins.get(k) || [])
      if (
        !p.got &&
        Math.abs(p[0] - r.x) < 90 &&
        Math.hypot(
          r.x + (r.edge ? 30 * Math.sin(r.a) : 0) - p[0],
          r.y - (r.edge ? 30 * Math.cos(r.a) : 30) - p[1],
        ) < 52
      ) {
        p.got = true;
        p.collectedAt = r.time;
        score++;
        chime([0, 4, 7, 12, 7, 4][score % 6]);
        update();
        for (let k = 0; k < (p[2] ? 32 : 10); k++)
          particles.push([
            p[0],
            p[1],
            Math.random() * 260 - 130,
            Math.random() * 280 - 200,
            0.5,
            p[2] ? ["#fa4261", "#ffda66", "#70ffd5"][k % 3] : "#ffdf68",
          ]);
      }
  followRide(r, dt);
  if (sandbox() && (r.y > lowPoint + fallLimit || r.time > 120)) {
    const site = recording.findLast((q) => q.edge) || recording[0];
    focus = [
      site.x + site.vx * 0.32,
      site.y + site.vy * 0.32 + (G * 0.32 * 0.32) / 2,
    ];
    editHere();
    return;
  }
  if (finish && Math.hypot(r.x - finish[0], r.y - finish[1]) < 14)
    return end(true);
  if (r.y > lowPoint + fallLimit || r.time > 450) end(false);
}
bind("prev", "chevron-left", () => load(nextId(-1)));
bind("next", "chevron-right", () => load(nextId(1)));
bind("course", "map", () =>
  modal("Choose a course", "", [
    ...[6, 7, 8, 0, 1, 2, 3, 4, 5].map((i) => [
      names[i] + (durations[i] ? "   ·   " + durations[i] : ""),
      () => load(i),
    ]),
    ...(level !== 4 ? [["Reset current level", confirmReset]] : []),
  ]),
);
bind("help", "circle-help", () =>
  modal(
    "How to play",
    "<p>The magnet tests new strokes and adjusts rough landings. If a new bend causes a crash, mint marks the last working preview. Lift your finger to keep a safe section when possible, then draw from its end. Undo restores the previous track. Turn off the magnet for manual drawing. Tap the mint flight path for a landing or drag from it to keep drawing. Pink marks risky catches. A red cross shows a predicted crash. Tap the ghost to hide the preview. Pause and drag the replay slider, then tap Edit here to change a landing. Start on a downhill slope. Gravity powers the ride. Both sides of a line work. Cross another line to ride through it, or join ends to connect them. Drop at least three loop radii before a loop. The mint section shows the landing or join. Finish with a short upward stroke. An orange tip and arrow show the takeoff.</p><p>Drag to sketch a trail or lay a straight line. Drag up from a trail end with the loop tool. Trace a curve in one drag. Lift your finger to place it. Each new drag adds another stroke.</p><p>Place the flag tool on a trail to move Santa. Pinch to zoom and pan. Tap the zoom percentage to recenter.</p><p>My Snowpark starts empty. Edits save on this device. Hold Space and drag to pan. Press P to play or pause. Esc returns to editing.</p>",
    [],
  ),
);
let spacePan = false;
function select(t) {
  tool = t;
  refreshTool();
}
function refreshTool() {
  const dragging = gesture?.tool === "hand";
  const t = spacePan || dragging ? "hand" : tool;
  for (let b of $("tools").children) b.classList.toggle("selected", b.id === t);
  canvas.style.cursor = dragging
    ? "grabbing"
    : t === "hand"
      ? "grab"
      : "crosshair";
}
for (let [id, img, title, fn] of [
  ["pencil", "pencil", "Freehand"],
  ["line", "slash", "Straight line"],
  ["curve", "spline", "Curve"],
  ["loop", "loop", "Loop"],
  ["erase", "eraser", "Eraser"],
  ["hand", "hand", "Pan (hold Space)"],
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
            start = [0, 0];
            rebuild();
            save();
            select("pencil");
          },
        ],
        ...(level !== 4 ? [["Reset level", confirmReset]] : []),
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
    if (l[0][2]) {
      if (!l.some((q) => dist(p, q) < 19 / z)) out.push(l);
      continue;
    }
    if (!l.some((q) => dist(p, q) < 19 / z)) {
      out.push(l);
      continue;
    }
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
// Fit a single quadratic to the drag, weighted by distance along the path.
function fitArc(points, end) {
  const start = points[0],
    lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(lengths.at(-1) + dist(points[i - 1], points[i]));
  const length = lengths.at(-1);
  if (!length || points.length < 3) return sample(start, end);
  let weight = 0;
  const control = [0, 0];
  for (let i = 1; i < points.length - 1; i++) {
    const t = lengths[i] / length,
      s = 1 - t,
      basis = 2 * t * s;
    const w = basis * (lengths[i + 1] - lengths[i - 1]);
    weight += w * basis;
    for (let j = 0; j < 2; j++)
      control[j] += w * (points[i][j] - s * s * start[j] - t * t * end[j]);
  }
  return weight
    ? sample(
        start,
        end,
        control.map((v) => v / weight),
      )
    : sample(start, end);
}
function pinch() {
  let [a, b] = pointers.values();
  return [dist(a, b), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]];
}
canvas.onpointerdown = (e) => {
  if (mode !== "edit") return;
  canvas.setPointerCapture(e.pointerId);
  let s = [e.clientX, e.clientY];
  pointers.set(e.pointerId, s);
  if (pointers.size > 1) {
    if (gesture?.tool === "erase") undo(historyBack, future);
    previewPending = true;
    gesture = { pinch: pinch() };
    refreshTool();
    draft = [];
    return;
  }
  let p = world(s);
  gesture = { tool: spacePan || e.button === 1 ? "hand" : tool, s, p };
  if (gesture.tool === "hand") {
    refreshTool();
    return;
  }
  if (gesture.tool === "pencil" && assist) {
    const g = gesture;
    g.entry = nearbyEnd(p, lines, (e.pointerType === "touch" ? 28 : 18) / z);
    g.catch = showGhost && !g.entry && findLanding(p, ghost, 24 / z);
    g.raw = [g.entry?.point || p];
    g.radius = e.pointerType === "touch" ? 28 : 18;
    draft = g.catch ? landingStroke(g.catch, g.raw, z) : [g.raw[0]];
    previewPending = !!g.catch;
  } else if (tool === "erase") {
    remember();
    erase(p);
  } else if (tool === "spawn") {
    remember();
    start = nearest(p, Infinity);
    rebuild();
    save();
  } else {
    let snap = nearest(p);
    for (const l of lines)
      for (const end of [l[0], l.at(-1)]) if (dist(p, end) < 14 / z) snap = end;
    draft = [snap.slice(0, 2)];
    if (gesture.tool === "curve") gesture.arc = [draft[0]];
  }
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
  if (g.raw) {
    if (dist(g.raw.at(-1), p) * z > 2) {
      g.raw.push(p);
      g.exit = nearbyEnd(p, lines, g.radius / z, g.raw[0]);
      draft = g.catch
        ? landingStroke(g.catch, g.raw, z, g.exit)
        : fittedStroke(g.raw, z, g.entry, g.exit);
    }
  } else if (g.tool === "pencil" && dist(draft.at(-1), p) > 3 / z)
    draft.push(p);
  if (g.tool === "loop")
    draft = loopPoints(...draft[0], Math.max(30, dist(draft[0], p) / 2));
  if (g.arc) {
    if (dist(g.arc.at(-1), p) * z > 2) g.arc.push(p);
    draft = fitArc(g.arc, nearest(p));
  }
  if (g.tool === "line") draft = sample(draft[0], nearest(p));
  if (g.tool === "erase" || draft.length > 1) previewPending = true;
  g.s = s;
  g.p = p;
};
canvas.onpointerup = (e) => {
  // A fast flick can end beyond the last pointermove. Include the release
  // position before committing this stroke and starting a fresh gesture.
  if (!pointers.has(e.pointerId)) return;
  if (gesture && !gesture.pinch && dist(gesture.s, [e.clientX, e.clientY]) > 1)
    canvas.onpointermove(e);
  pointers.delete(e.pointerId);
  let g = gesture;
  if (!g) return;
  if (g.pinch && pointers.size) return;
  gesture = null;
  if (g.tool === "hand") return refreshTool();
  if (g.tool === "erase") {
    rebuild();
    save();
  }
  if (draft.length > 1 && dist(draft[0], draft.at(-1)) > 4) {
    if (g.tool === "pencil" && !g.raw) {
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
    const check = assist
      ? safeStroke(draft, lines, start, z, g.tool, g.safeDraft)
      : null;
    if (check?.changed) draft = check.stroke;
    remember();
    if (!lines.length) start = downhillStart(draft);
    if (g.catch && !g.exit && dist(g.raw[0], g.raw.at(-1)) * z < 12) {
      // Keep the end of a one-tap ramp reachable for the next stroke.
      const [x, y] = draft.at(-1),
        sx = x * z + ox,
        sy = y * z + oy;
      cam[0] += (sx - Math.max(65, Math.min(W - 85, sx))) / z;
      cam[1] += (sy - Math.max(100, Math.min(H - 140, sy))) / z;
      view();
    }
    lines.push(draft);
    rebuild();
    save();
    if (check?.trimmed) say("Kept the safe part. Draw from the new end.");
    else if (check?.crash) say("Try a longer landing");
    else if (check?.missed) say("Draw closer to the flight path");
    else say("");
  }
  draft = [];
};
canvas.onpointercancel = () => {
  pointers.clear();
  gesture = null;
  refreshTool();
  draft = [];
  rebuild();
  save();
};
function releasePan() {
  spacePan = false;
  refreshTool();
}
window.addEventListener("keyup", (e) => {
  if (e.code === "Space") releasePan();
});
window.addEventListener("blur", () => {
  if (gesture?.tool === "hand") {
    gesture = null;
    pointers.clear();
  }
  releasePan();
});
onkeydown = (e) => {
  if (dialog.open) return;
  if (e.code === "Space") {
    e.preventDefault();
    if (e.repeat) return;
    if (mode === "edit") {
      spacePan = true;
      refreshTool();
    } else ride();
  }
  if (
    e.code === "KeyP" &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !e.repeat &&
    !gesture
  ) {
    releasePan();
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
  if (level === 7) comets(t);
  if (mode !== "edit" && rider.flight > 0.12) {
    const streak = Math.min(1, (rider.flight - 0.12) * 2);
    for (let i = 0; i < 55; i++) {
      const layer = 0.1 + (i % 7) * 0.045;
      const x = (((i * 313.14 - rider.x * layer) % W) + W) % W;
      const y = (((i * 421.75 - rider.y * layer) % H) + H) % H;
      path(
        [
          [x, y],
          [
            x - rider.vx * layer * 0.035 * streak,
            y - rider.vy * layer * 0.035 * streak,
          ],
        ],
        "#fff6",
        1.6,
      );
    }
  }
  for (let i = 0; i < (W * H) / 5500; i++) {
    const depth = 0.025 + (i % 4) * 0.022;
    dot(
      (((i * 197.73 + Math.sin(t + i) * 9 - cam[0] * depth) % W) + W) % W,
      (((i * 173.6 + t * (9 + (i % 18)) - cam[1] * depth) % H) + H) % H,
      0.6 + (i % 4) * 0.45,
      "#ffffff9c",
    );
  }
  c.save();
  c.translate(ox, oy);
  c.scale(z, z);
  for (let l of lines) {
    const bounds = lineBounds.get(l);
    if (bounds && (bounds[1] * z + ox < -24 || bounds[0] * z + ox > W + 24))
      continue;
    if (l[0][2]) continue;
    c.save();
    c.translate(0, 5);
    // Skip off-screen stretches on long courses.
    if (l.length > 350) {
      let left = (-ox - 20) / z,
        right = (W - ox + 20) / z;
      let a = l.findIndex((p) => p[0] >= left && p[0] <= right);
      if (a < 0) {
        c.restore();
        continue;
      }
      let b = l.findLastIndex((p) => p[0] >= left && p[0] <= right);
      l = l.slice(Math.max(0, a - 1), b + 2);
    }
    path(l, "#24346899", 12);
    c.translate(0, -2);
    path(l, "#8fdcff", 10);
    c.restore();
    path(l, "#fff", Math.max(9, 3.6 / z));
  }
  for (const gate of rails.gates)
    drawMachine(
      gate,
      mode === "edit"
        ? -1
        : rider.time - (rider.switches[gate.trigger] ?? Infinity),
    );
  if (mode === "edit" && showGhost && ghost.length) drawGhost();
  if (gesture?.raw) {
    for (const snap of [gesture.entry, gesture.exit, gesture.catch]) {
      if (!snap) continue;
      if (snap.bounds) {
        const [a, b] = snap.bounds;
        const fan = Array.from({ length: 17 }, (_, i) =>
          along(snap.contact, a + ((b - a) * i) / 16, 86 / z),
        );
        path([snap.contact, ...fan], "#53ffcb44");
        for (const edge of [fan[0], fan.at(-1)])
          path([snap.contact, edge], "#72ffdc", 1.5 / z);
      }
      const p = snap.point;
      path(
        [along(p, snap.angle, -38 / z), along(p, snap.angle, 49 / z)],
        "#78ffdc",
        2 / z,
      );
      dot(...p, 8 / z, "#79ffdd");
      dot(...p, 4 / z, "#14244b");
    }
  }
  if (draft.length > 1) {
    const unsafe = assist && showGhost && !previewPending && ghost.at(-1)?.[6];
    path(draft, unsafe ? "#ff6280" : "#ffda64", 7);
    if (unsafe && gesture?.safeDraft) {
      path(gesture.safeDraft, "#78ffdc", 7);
      dot(...gesture.safeDraft.at(-1), 5 / z, "#78ffdc");
    }
    const split = takeoffs.get(draft);
    const approach = approaches.get(draft);
    if (!unsafe && approach) path(draft.slice(0, approach + 1), "#78ffdc", 7);
    if (split) {
      const tip = draft.at(-1);
      if (!unsafe) path(draft.slice(split.knee), "#ff974d", 7);
      path(
        [
          along(tip, split.angle + 2.55, 10 / z),
          tip,
          along(tip, split.angle - 2.55, 10 / z),
        ],
        "white",
        2.5 / z,
      );
    }
    for (let p of [draft[0], draft.at(-1)]) dot(...p, 7, "white");
  }
  if (mode !== "edit" || !showGhost)
    for (let [i, p] of stars.entries()) {
      if (p.got || p[0] * z + ox > W + 20 || p[0] * z + ox < -20) continue;
      let x = p[0],
        y = p[1] + 3 * Math.sin(t * 3 + i);
      if (p[2]) wreath(x, y, t);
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
    if (mode === "edit") santa(...start, release(rails, start).a, t);
    else if (rider.crash) {
      const q = rider.crash,
        body = q.body || q;
      santa(rider.x, rider.y, rider.a, t, "sled");
      const a = q.angle ?? q.a;
      santa(
        body.x - 29 * Math.sin(a),
        body.y + 29 * Math.cos(a) - (body.edge ? 22 : 0),
        a,
        t,
        "rider",
      );
    } else santa(rider.x, rider.y, rider.a, t, "both", rider.lean);
  } else if (draft.length < 2) {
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
    (gesture.catch && gesture.raw.length === 1) ||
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
    acc += dt * (slow ? 0.25 : 1);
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
  if (
    mode === "edit" &&
    showGhost &&
    previewPending &&
    now - lastPreview > (rails.length > 1500 ? 250 : 95)
  ) {
    lastPreview = now;
    if (draft.length > 1) {
      const origin = lines.length ? start : downhillStart(draft);
      if (
        trace(railsFor([...lines, draft]), origin) &&
        gesture?.raw?.length > 1
      )
        gesture.safeDraft = draft;
    } else if (gesture?.tool === "erase") trace(railsFor(lines));
    else trace();
  }
  $("hint").hidden = !(
    mode === "edit" &&
    showGhost &&
    assist &&
    tool === "pencil" &&
    level === 5 &&
    lines.length === 1 &&
    !gesture &&
    !historyBack.length &&
    cam[0] === 0
  );
  if (mode !== "edit" && finish)
    $("progress").value = Math.max(
      0,
      Math.min(1, (rider.x - start[0]) / (finish[0] - start[0] || 1)),
    );
  $("stats").hidden = mode === "edit";
  if (mode !== "edit")
    $("stats").textContent =
      rider.load.toFixed(1) +
      " g  ·  " +
      rider.loops +
      " " +
      (rider.loops === 1 ? "loop" : "loops") +
      " · " +
      rider.flips +
      " flips" +
      (rider.flight > 0.25 ? " · " + rider.flight.toFixed(1) + " s air" : "");
  draw(now / 1000);
  requestAnimationFrame(frame);
}
resize();
window.addEventListener("hashchange", openTrackLink);
openTrackLink().then(() => {
  draw(0);
  $("startup")?.remove();
  requestAnimationFrame(frame);
});
