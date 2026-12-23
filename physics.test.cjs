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
assert.ok(
  run(
    [
      [0, 0],
      [100, 100],
      [300, -100],
    ],
    1.7,
  ).vx < 0,
);
let flat = run(
  [
    [0, 0],
    [100, 100],
    [5000, 100],
  ],
  8,
);
assert.ok(Math.abs(flat.vx - Math.sqrt(2 * G * 100)) < 1e-7);
let short = run([[0, 0], [100, 140], ...loopPoints(300, 140, 100)], 2.2);
assert.ok(short.air > 0 && short.loops === 0);
for (let i = 0; i < 4; i++) {
  const rails = railsFor(generate(i)),
    r = release(rails, [0, 0]);
  assert.equal(r.vx, 0);
  let previous = 0;
  for (let j = 0; j < 4000 && r.x < rails.at(-1).u - 5; j++) {
    const air = r.air;
    advance(r, rails, 1 / 120);
    let energy = (r.vx * r.vx + r.vy * r.vy) / 2 - G * r.y;
    assert.ok(energy - previous < 0.00001);
    if (air === r.air) assert.ok(Math.abs(energy - previous) < 0.00001);
    previous = energy;
  }
  assert.ok(r.x >= rails.at(-1).u - 5);
  assert.equal(r.loops, [3, 4, 5, 7][i]);
  assert.ok(r.peak > 6 && r.peak < 9);
}
console.log("Gravity, energy, rollback, detachment and all 19 loops passed");
