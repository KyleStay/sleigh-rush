const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const { railsFor, advance, release, generate, G, loopPoints } =
  vm.runInNewContext(
    ["physics.js", "courses.js"]
      .map((f) => fs.readFileSync(__dirname + "/" + f, "utf8"))
      .join("\n") + "\n;({railsFor,advance,release,generate,G,loopPoints})",
  );
function run(line, seconds) {
  const rails = railsFor([line]),
    r = release(rails, [0, 0]);
  for (let j = 0; j < seconds * 120; j++) advance(r, rails, 1 / 120);
  return r;
}
assert.equal(
  run(
    [
      [0, 0],
      [500, 0],
    ],
    2,
  ).x,
  0,
);
const hill = Array.from({ length: 201 }, (_, i) => [
  i * 2,
  100 * Math.sin((i * Math.PI) / 180),
]);
assert.ok(run(hill, 2.3).vx < 0);
const sharp = run(
  [
    [0, 0],
    [100, 100],
    [5000, 100],
  ],
  8,
);
assert.ok(Math.abs(sharp.vx - Math.sqrt(G * 100)) < 1e-7);
const flat = run(
  [
    [0, 0],
    [100, 100],
    [5000, 100],
  ],
  1,
);
assert.ok(Math.abs(flat.vx - sharp.vx) < 1e-7);
const crash = run(
  [
    [0, 0],
    [100, 300],
    [5000, 300],
  ],
  1.2,
);
assert.ok(crash.crash);
const short = run([[0, 0], [100, 140], ...loopPoints(300, 140, 100)], 2.8);
assert.ok(short.loops === 0);
const launch = run(generate(5)[0], 1.2);
assert.ok(!launch.edge);
const flight = run(generate(5)[0], 1.7);
assert.ok(Math.abs(flight.vx - launch.vx) < 1e-7);
assert.ok(Math.abs(flight.vy - launch.vy - G * 0.5) < 1e-7);
assert.ok(Math.abs(flight.a - launch.a - launch.spin * 0.5) < 1e-7);
for (let i of [0, 1, 2, 3, 6, 7, 8]) {
  const rails = railsFor(generate(i)),
    r = release(rails, [0, 0]);
  assert.equal(r.vx, 0);
  let previous = 0,
    maxLean = 0,
    longestFall = 0;
  const crossed = new Set();
  let reverseCatches = 0;

  for (let j = 0; j < 54000 && r.x < rails.at(-1).u - 5; j++) {
    const air = r.air,
      airborne = !r.edge;
    advance(r, rails, 1 / 120);
    if (airborne && r.edge && r.vx < 0 && r.edge.tx < 0) reverseCatches++;
    maxLean = Math.max(maxLean, r.lean);
    longestFall = Math.max(longestFall, r.flight);
    if (r.edge?.gate) crossed.add(r.edge.gate.trigger);
    let energy = (r.vx * r.vx + r.vy * r.vy) / 2 - G * r.y;
    assert.ok(energy - previous < 0.00001);
    if (air === r.air) assert.ok(Math.abs(energy - previous) < 0.00001);
    previous = energy;
  }
  assert.ok(r.x >= rails.at(-1).u - 5);
  assert.equal(r.loops, [6, 7, 8, 11, 0, 0, 24, 29, 37][i]);
  assert.ok(!r.crash);
  assert.ok(maxLean > 0.62 && maxLean < 1);
  assert.ok(longestFall > 1.8);
  if (i >= 6) assert.equal(reverseCatches, i - 3);
  assert.equal(crossed.size, [3, 4, 5, 6, 0, 0, 8, 8, 10][i]);
  assert.equal(Object.keys(r.switches).length, [3, 4, 5, 6, 0, 0, 8, 8, 10][i]);
  // Start beyond the switch and verify the open bridge cannot support a rider.
  const gate = rails.gates[0];
  const lip = gate.trigger + gate.span;
  const bypass = release(rails, [lip - 50, gate.y]);
  bypass.speed = 200;
  for (let j = 0; j < 60; j++) advance(bypass, rails, 1 / 120);
  assert.ok(!bypass.edge && bypass.y > gate.y + 20);

  assert.equal(r.flips, [2, 3, 4, 5, 0, 0, 15, 22, 29][i]);
  assert.ok(r.peak > 6 && r.peak < 14);
}
console.log("Gravity, energy, rollback, detachment and all 122 loops passed");

// The same arch can carry a slow sled on top and a fast inverted one below.
// Aim each ballistic trajectory at the apex after 50 ms.
function catchAtOrigin(strokes, vx, vy, angle, seconds = 0.1) {
  const track = railsFor(strokes),
    t = 0.05;
  const sled = release(track, [-vx * t, -vy * t + (G * t * t) / 2]);
  Object.assign(sled, { vx, vy: vy - G * t, a: angle });
  for (let i = 0; i < Math.round(seconds * 120); i++)
    advance(sled, track, 1 / 120);
  return sled;
}
const arch = Array.from({ length: 100 }, (_, i) => {
  const x = 2 * i - 99;
  return [x, (x * x) / 200 - 0.005];
});
for (const points of [arch, [...arch].reverse()]) {
  const upper = catchAtOrigin([points], 120, 80, 0);
  const lower = catchAtOrigin([points], -440, -70, Math.PI);
  assert.ok(upper.edge?.tx > 0 && upper.load > 0 && !upper.crash);
  assert.ok(lower.edge?.tx < 0 && lower.load > 0 && !lower.crash);
  assert.ok(lower.x < -18 && lower.y > 0);
  const slow = catchAtOrigin([points], -80, -70, Math.PI);
  assert.ok(!slow.edge && slow.vy > 0 && slow.y > 0.8);
}
const floor = [
    [-200, 0],
    [200, 0],
  ],
  crossing = [
    [-100, -100],
    [100, 100],
  ];
for (const lines of [
  [floor, crossing],
  [crossing, floor],
]) {
  const landed = catchAtOrigin(lines, 250, 55, 0);
  assert.equal(landed.edge.ty, 0);
  const track = railsFor(lines),
    sled = release(track, [-40, 0]);
  sled.speed = 300;
  for (let i = 0; i < 32; i++) advance(sled, track, 1 / 120);
  assert.ok(sled.x > 35 && sled.y === 0 && !sled.crash);
}
// Make the top of a loop a separate stroke whose stored tangent runs the
// opposite way. Crossing a vertical strand must not switch the sled to it.
const loop = loopPoints(0, 0, 100),
  a = Math.floor(loop.length * 0.35),
  b = Math.floor(loop.length * 0.65);
const split = railsFor([
  [[-120, 0], ...loop.slice(0, a + 1)],
  loop.slice(a, b + 1).reverse(),
  [...loop.slice(b), [400, 0]],
  [
    [45, -260],
    [45, 50],
  ],
]);
const sled = release(split, [-90, 0]);
sled.speed = 800;
for (let i = 0; i < 135; i++) advance(sled, split, 1 / 120);
assert.equal(sled.loops, 1);
assert.ok(sled.x > 100 && !sled.crash && sled.air === 0);
console.log(
  "Two-sided catches, gravity release, crossing priority and split loop passed",
);

// Crossing the underside upright shortly after takeoff used to turn the
// rider upside down instantly. The inverted approach above must still work.
for (const path of [arch, [...arch].reverse()]) {
  const hop = catchAtOrigin([path], 440, -70, 0, 0.075);
  assert.ok(!hop.edge && !hop.crash && Math.abs(hop.a) < 0.01);
  assert.ok(hop.vy < 0 && hop.vx === 440);
}
