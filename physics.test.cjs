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
for (let i = 0; i < 4; i++) {
  const rails = railsFor(generate(i)),
    r = release(rails, [0, 0]);
  assert.equal(r.vx, 0);
  let previous = 0,
    maxLean = 0,
    longestFall = 0;
  const crossed = new Set();

  for (let j = 0; j < 10800 && r.x < rails.at(-1).u - 5; j++) {
    const air = r.air;
    advance(r, rails, 1 / 120);
    maxLean = Math.max(maxLean, r.lean);
    longestFall = Math.max(longestFall, r.flight);
    if (r.edge?.gate) crossed.add(r.edge.gate.trigger);
    let energy = (r.vx * r.vx + r.vy * r.vy) / 2 - G * r.y;
    assert.ok(energy - previous < 0.00001);
    if (air === r.air) assert.ok(Math.abs(energy - previous) < 0.00001);
    previous = energy;
  }
  assert.ok(r.x >= rails.at(-1).u - 5);
  assert.equal(r.loops, [6, 7, 8, 11][i]);
  assert.ok(!r.crash);
  assert.ok(maxLean > 0.62 && maxLean < 1);
  assert.ok(longestFall > 1.8);
  assert.equal(crossed.size, i + 3);
  assert.equal(Object.keys(r.switches).length, i + 3);
  // Start beyond the switch and verify the open bridge cannot support a rider.
  const gate = rails.gates[0];
  const lip = gate.trigger + gate.span;
  const bypass = release(rails, [lip - 50, gate.y]);
  bypass.speed = 200;
  for (let j = 0; j < 60; j++) advance(bypass, rails, 1 / 120);
  assert.ok(!bypass.edge && bypass.y > gate.y + 20);

  assert.equal(r.flips, [2, 3, 4, 5][i]);
  assert.ok(r.peak > 6 && r.peak < 14);
}
console.log("Gravity, energy, rollback, detachment and all 32 loops passed");
