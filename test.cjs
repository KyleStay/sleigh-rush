const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
(async () => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--allow-file-access-from-files"],
  });
  try {
    const page = await browser.newPage({
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e));
    await page.goto(
      process.env.GAME_URL || pathToFileURL(process.cwd() + "/index.html").href,
    );
    await page.waitForFunction(() => typeof ride === "function");
    assert.ok(
      await page.evaluate(() => level === 5 && ghost.some((p) => !p[3])),
    );
    for (const selected of ["pencil", "erase", "spawn"]) {
      await page.click("#" + selected);
      const before = await page.evaluate(() => ({
        cam: [...cam],
        data: JSON.stringify([lines, start, historyBack]),
      }));
      await page.keyboard.down("Space");
      await page.mouse.move(140, 390);
      await page.mouse.down();
      await page.mouse.move(194, 423);
      await page.keyboard.up("Space");
      await page.mouse.up();
      assert.ok(
        await page.evaluate(
          ({ before, selected }) =>
            mode === "edit" &&
            tool === selected &&
            !spacePan &&
            canvas.style.cursor === "crosshair" &&
            Math.abs((before.cam[0] - cam[0]) * z - 54) < 0.01 &&
            Math.abs((before.cam[1] - cam[1]) * z - 33) < 0.01 &&
            JSON.stringify([lines, start, historyBack]) === before.data,
          { before, selected },
        ),
      );
    }
    await page.click("#pencil");
    await page.keyboard.press("p");
    assert.ok(await page.evaluate(() => mode === "run"));
    await page.keyboard.press("Space");
    assert.ok(await page.evaluate(() => mode === "pause"));
    await page.keyboard.press("Escape");
    await page.evaluate(() => load(5));
    // Share the edited course through the UI, then visit it in a fresh
    // context with its own saved track. Avoid the real system clipboard.
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (url) => (window.copied = url) },
      });
      lines.push([
        [380.125, 215],
        [440, 250],
        [600, 290],
      ]);
      start = lines[0][10].slice(0, 2);
      rebuild();
    });
    await page.click("#share");
    await page.getByText("Copy link", { exact: true }).click();
    const shared = await page.evaluate(() => ({
      url: window.copied,
      state: snapshot(),
    }));
    assert.match(shared.url, /#track=1\./);
    const receiver = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    receiver.on("pageerror", (e) => errors.push(e));
    const prior = JSON.stringify({
      lines: [
        [
          [0, 0],
          [101, 55],
        ],
      ],
      start: [0, 0],
    });
    await receiver.addInitScript(
      (value) => localStorage.setItem("rush5", value),
      prior,
    );
    await receiver.goto(shared.url);
    await receiver.waitForFunction(
      () => typeof sharedTrack !== "undefined" && sharedTrack,
    );
    assert.equal(await receiver.evaluate(() => snapshot()), shared.state);
    await receiver.evaluate(() => {
      lines.pop();
      rebuild();
      save();
    });
    assert.equal(
      await receiver.evaluate(() => localStorage.getItem("rush5")),
      prior,
    );
    await receiver.evaluate(() => load(5));
    assert.equal(await receiver.evaluate(() => snapshot()), prior);
    await page.evaluate(() => load(0));
    const courseURL = await page.evaluate(() => trackURL());
    await receiver.goto(courseURL);
    await receiver.waitForFunction(() => sharedTrack && level === 0);
    assert.ok(await receiver.evaluate(() => pristine()));
    await receiver.goto(page.url() + "#track=1.truncated");
    await receiver.waitForFunction(() => !sharedTrack && level === 5);
    assert.equal(await receiver.evaluate(() => snapshot()), prior);
    await receiver.close();
    const savedShapes = await page.evaluate(() => {
      load(4, true);
      const shapes = [
        [
          [0, 0],
          [70, 160],
          [150, 270],
          [260, 330],
          [370, 330],
          [440, 320],
        ],
        [
          [0, 0],
          [200, 130],
          [300, 174],
          [430, 180],
          [520, 140],
        ],
        [
          [0, 0],
          [70, 130],
          [160, 260],
          [250, 320],
          [350, 340],
          [460, 300],
          [540, 260],
        ],
        [
          [0, 0],
          [90, 110],
          [170, 160],
          [260, 170],
          [330, 140],
          [400, 160],
          [480, 220],
          [560, 245],
        ],
        [
          [0, 0],
          [300, 300],
          [430, 430],
        ],
        [
          [0, 0],
          [120, 180],
          [260, 280],
          [400, 300],
          [500, 300],
          [520, 280],
        ],
      ];
      let count = 0;
      for (const [i, shape] of shapes.entries())
        for (const sign of [1, -1]) {
          const raw = shape.map(([x, y]) => [sign * x, y]);
          const [x, y] = raw.at(-1);
          const good = fittedStroke(raw, z);
          const full = fittedStroke(
            [...raw, i === 1 ? [x - sign * 45, y - 120] : [x, y - 200]],
            z,
          );
          const simulate = (path) => testStroke(path, [], downhillStart(path));
          if (simulate(good).crash || !simulate(full).crash)
            throw Error("Bad crash fixture " + i);
          const fixed = safeStroke(
            full,
            [],
            [0, 0],
            z,
            "pencil",
            sign > 0 ? good : undefined,
          );
          const result = simulate(fixed.stroke);
          if (
            !fixed.trimmed ||
            result.crash ||
            !result.used ||
            result.stalled ||
            (fixed.stroke !== good &&
              !fixed.stroke.every((p, j) => p === full[j]))
          )
            throw Error("Lost shape " + i + " " + sign);
          count++;
        }
      return count;
    });
    assert.equal(savedShapes, 12);
    console.log("Verified safe trims", savedShapes);
    const turns = await page.evaluate(() => {
      load(4, true);
      const results = [1, -1].map((sign) => {
        const descent = Array.from({ length: 31 }, (_, i) => [
          sign * i * 16,
          430 * (1 - (1 - i / 30) ** 2),
        ]);
        const bend = Array.from({ length: 33 }, (_, i) => [
          sign * (540 + 86 * Math.sin((Math.PI * i) / 32)),
          344 + 86 * Math.cos((Math.PI * i) / 32),
        ]);
        const path = fittedStroke([...descent, ...bend], z);
        const check = safeStroke(path, [], [0, 0], z, "pencil");
        lines = [check.stroke];
        start = downhillStart(lines[0]);
        rebuild();
        ride();
        let anticipated = false;
        for (let i = 0; i < 340; i++) {
          tick(1 / 120);
          if (rider.vx * sign > 0 && rider.lookX * sign < 0) anticipated = true;
          if (rider.vx * sign < -100) break;
        }
        const turned =
          anticipated && !rider.crash && !!rider.edge && rider.vx * sign < -100;
        stop();
        return turned;
      });
      load(5, true);
      return results;
    });
    assert.deepEqual(turns, [true, true]);
    const ramps = await page.evaluate(() => {
      const guide = ghost.filter((q) => q[8])[10][8],
        [x, y] = guide.contact;
      return [0, 80, 200].map((drop) => {
        const raw = [
          [0, 0],
          [85, 65],
          [180, 100],
          [280, 95],
          [400, 40],
        ].map(([u, v]) => [x + u, y + v + drop]);
        const path = drop ? fittedStroke(raw, z) : landingStroke(guide, raw, z);
        const { stroke } = safeStroke(path, lines, start, z, "pencil");
        const result = testStroke(stroke, lines, start);
        return (
          result.used &&
          !result.crash &&
          result.lipDistance * z < 6 &&
          dist(stroke.at(-1), raw.at(-1)) < 0.01 &&
          Math.abs(
            direction(stroke.at(-2), stroke.at(-1)) -
              direction(raw.at(-2), raw.at(-1)),
          ) < 0.01
        );
      });
    });
    assert.deepEqual(ramps, [true, true, true]);
    const kicks = await page.evaluate(() => {
      const guide = ghost.filter((q) => q[8])[10][8],
        [x, y] = guide.contact;
      return [0, 80, 200].map((drop) => {
        const raw = [
          [0, 0],
          [85, 65],
          [180, 100],
          [320, 100],
          [332, 84],
        ].map(([u, v]) => [x + u, y + v + drop]);
        const path = drop ? fittedStroke(raw, z) : landingStroke(guide, raw, z);
        const { stroke } = safeStroke(path, lines, start, z, "pencil");
        const track = railsFor([...lines, stroke]),
          sled = release(track, start);
        for (let i = 0; i < 600 && sled.x < stroke.at(-1)[0]; i++)
          advance(sled, track, 1 / 120);
        const dense = raw.flatMap((v, i) =>
          i ? sample(raw[i - 1], v).slice(1) : [v],
        );
        const intent = takeoffs.get(fittedStroke(dense, z));
        return (
          !!intent &&
          !sled.edge &&
          !sled.crash &&
          sled.vy < 0 &&
          Math.abs(sled.a - Math.atan2(-16, 12)) < 0.01 &&
          Math.abs(sled.spin) < 0.01 &&
          Math.abs(intent.angle - sled.a) < 0.01 &&
          dist(stroke.at(-1), raw.at(-1)) < 0.01
        );
      });
    });
    assert.deepEqual(kicks, [true, true, true]);
    const rough = await page.evaluate(() => {
      let crashes = 0,
        auto = 0;
      for (let j = 0; j < 80; j++) {
        const x = 240 + (j % 10) * 29,
          y = 170 + Math.floor(j / 10) * 52;
        const pts = Array.from({ length: 19 }, (_, i) => [
          x + i * 14,
          y +
            Math.sin(i * 0.53) * 20 +
            ((j % 4) - 1.5) * i * 6 +
            Math.sin(i * j) * 5,
        ]);
        const path = fittedStroke(pts, z);
        if (testStroke(path, lines, start).crash) crashes++;
        const result = safeStroke(path, lines, start, z, "pencil");
        const check = testStroke(result.stroke, lines, start);
        if (check.crash) throw Error("Assisted crash " + j);
        if (check.used) auto++;
      }
      return { crashes, auto };
    });
    console.log("Uneven landing trials", rough);
    assert.ok(rough.crashes > 30 && rough.auto === 80);
    // A stroke too far below the flight for the old automatic search.
    const touch = await page.context().newCDPSession(page);
    const gesture = (type, x, y) =>
      touch.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x === undefined ? [] : [{ x, y, id: 0 }],
      });
    await page.evaluate(() => load(4, true));
    await gesture("touchStart", 40, 290);
    await gesture("touchMove", 255, 505);
    await gesture("touchMove", 348, 598);
    await page.waitForFunction(() => gesture?.safeDraft);
    await gesture("touchMove", 348, 455);
    await page.waitForFunction(() => !previewPending && ghost.at(-1)[6]);
    await gesture("touchEnd");
    assert.ok(
      await page.evaluate(
        () =>
          lines.length === 1 &&
          !ghost.at(-1)[6] &&
          historyBack.length === 1 &&
          $("message").textContent.includes("safe part"),
      ),
    );
    await page.tap("#undo");
    assert.equal(await page.evaluate(() => lines.length), 0);
    await page.tap("#redo");
    await page.reload();
    await page.evaluate(() => load(4));
    assert.ok(
      await page.evaluate(() => lines.length === 1 && !ghost.at(-1)[6]),
    );
    await page.evaluate(() => {
      load(4, true);
      load(5, true);
    });
    const drawMiss = async () => {
      await gesture("touchStart", 95, 615);
      for (let i = 1; i <= 12; i++)
        await gesture("touchMove", 95 + i * 10, 615);
      await gesture("touchEnd");
    };
    await page.tap("#assist");
    await drawMiss();
    assert.ok(
      await page.evaluate(() => lines.length === 2 && !ghost.some((q) => q[7])),
    );
    await page.tap("#undo");
    await page.tap("#assist");
    await drawMiss();
    assert.ok(
      await page.evaluate(
        () => lines.length === 2 && ghost.some((q) => q[7]) && !ghost.at(-1)[6],
      ),
    );
    const placed = await page.evaluate(() => JSON.stringify(lines.at(-1)));
    await gesture("touchStart", 145, 540);
    for (let i = 1; i <= 10; i++)
      await gesture("touchMove", 145 + 12 * i, 540 + 3 * i);
    await gesture("touchEnd");
    assert.ok(
      await page.evaluate(
        (previous) =>
          lines.length === 3 &&
          JSON.stringify(lines[1]) === previous &&
          draft.length === 0 &&
          gesture === null,
        placed,
      ),
    );
    await page.tap("#undo");
    assert.ok(
      await page.evaluate(
        (previous) =>
          lines.length === 2 && JSON.stringify(lines.at(-1)) === previous,
        placed,
      ),
    );
    await page.tap("#undo");
    assert.ok(await page.evaluate(() => lines.length === 1));
    const candidates = await page.evaluate(() => {
      const checks = ghost.filter((q) => q[8]);
      return checks.map((q) => {
        const guide = q[8],
          landing = landingStroke(guide, [guide.contact], z);
        const track = railsFor([...lines, landing]),
          sled = release(track, start);
        while (sled.time < q[4] + 0.02) advance(sled, track, 1 / 120);
        return !!sled.edge && !sled.crash;
      });
    });
    assert.ok(candidates.length > 20 && candidates.every(Boolean));
    await page.touchscreen.tap(326, 408);
    assert.ok(
      await page.evaluate(
        () => lines.length === 2 && ghost.some((q) => q[7]) && !ghost.at(-1)[6],
      ),
    );
    await page.tap("#undo");
    await page.tap("#assist");
    assert.equal(
      await page.locator("#assist").getAttribute("aria-pressed"),
      "false",
    );
    await page.tap("#assist");
    const cd = await page.context().newCDPSession(page);
    const finger = (type, x, y) =>
      cd.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x === undefined ? [] : [{ x, y, id: 0 }],
      });
    await page.evaluate(() => load(4));
    for (const [x, y, dx, dy] of [
      [55, 300, 9, 8],
      [201, 411, 10, 1],
    ]) {
      await finger("touchStart", x, y);
      for (let j = 1; j <= 14; j++)
        await finger("touchMove", x + dx * j, y + dy * j + (j % 2 ? 3 : -3));
      await finger("touchEnd");
    }
    assert.ok(
      await page.evaluate(() => {
        const [l, r] = lines;
        return (
          lines.length === 2 &&
          dist(l.at(-1), r[0]) < 0.001 &&
          Math.abs(direction(l.at(-2), l.at(-1)) - direction(r[0], r[1])) <
            0.001 &&
          !ghost.at(-1)[6] &&
          ghost.some((q) => q[3] && q[0] > r[5][0])
        );
      }),
    );
    await page.evaluate(() => {
      load(4, true);
      load(5, true);
    });
    console.log(
      candidates.length,
      "landing samples, one-tap ramp and uneven touch join passed",
    );
    await page.tap("#ghost");
    assert.ok(await page.evaluate(() => !showGhost));
    await page.tap("#ghost");
    await page.tap("#ride");
    await page.waitForFunction(() => rider.time > 0.4);
    await page.tap("#ride");
    await page.locator("#scrubber").fill("10");
    assert.ok(await page.evaluate(() => rider.time < 0.1));
    await page.tap("#here");
    assert.ok(await page.evaluate(() => mode === "edit"));
    await page.evaluate(() => {
      load(5, true);
      ride();
      for (let j = 0; j < 800; j++) tick(1 / 120);
    });
    assert.ok(
      await page.evaluate(() => mode === "run" && rider.y > lowPoint + 9000),
    );
    await page.evaluate(() => stop());
    const outcomes = await page.evaluate(() =>
      [110, 350].map((y) => {
        load(5, true);
        lines.push([
          [320, y],
          [800, y],
        ]);
        rebuild();
        ride();
        for (let j = 0; j < 375 && mode === "run"; j++) tick(1 / 120);
        const result = [!!rider.crash, mode, !!rider.crash?.body];
        stop();
        return result;
      }),
    );
    assert.deepEqual(outcomes, [
      [false, "run", false],
      [true, "pause", true],
    ]);
    for (let i of [0, 1, 2, 3, 6, 7, 8]) {
      const result = await page.evaluate((i) => {
        load(i);
        const predicted = ghost.at(-1);
        if (!ghost.some((q) => q[3] && q[5] > 0.6) || !ghost.some((q) => q[7]))
          throw Error("Missing loaded or landing ghost");
        ride();
        for (let j = 0; j < 54000 && mode === "run"; j++) tick(1 / 120);
        if (Math.abs(predicted[4] - rider.time) > 0.001)
          throw Error("Ghost timing drift");
        const result = [
          names[i],
          section.querySelector("h2")?.textContent,
          score,
          total,
          rider.loops,
          rider.peak,
          rider.air,
          rider.time,
        ];
        dialog.close();
        return result;
      }, i);
      console.log(result);
      assert.equal(result[1], "Finish!");
      assert.equal(result[2], result[3]);
      assert.equal(result[4], [6, 7, 8, 11, 0, 0, 24, 29, 37][i]);
    }
    await page.evaluate(() => {
      load(8);
      remember();
      lines = lines.slice(1);
      rebuild();
      save();
      load(8);
    });
    assert.ok(
      await page.evaluate(
        () => !pristine() && localStorage.getItem("rush8").length < 5000,
      ),
    );
    await page.tap("#restoreLevel");
    await page
      .getByRole("button", { name: "Reset level", exact: true })
      .last()
      .tap();
    assert.ok(
      await page.evaluate(() => pristine() && !localStorage.getItem("rush8")),
    );
    await page.tap("#undo");
    assert.ok(await page.evaluate(() => !pristine()));
    await page.tap("#redo");
    assert.ok(await page.evaluate(() => pristine()));
    await page.tap("#next");
    const drag = async (x, y, a, b) => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(a, b, { steps: 12 });
      await page.mouse.up();
    };
    const count = () => page.evaluate(() => lines.length);
    await drag(50, 300, 160, 400);
    assert.equal(await count(), 1);
    await page.tap("#line");
    await drag(160, 400, 240, 400);
    await page.tap("#curve");
    await page.mouse.move(240, 400);
    await page.mouse.down();
    await page.mouse.move(295, 390, { steps: 6 });
    await page.mouse.move(330, 300, { steps: 6 });
    await page.mouse.up();
    assert.equal(await count(), 3);
    await page.tap("#loop");
    await drag(330, 300, 330, 200);
    assert.equal(await count(), 4);
    assert.ok(
      await page.evaluate(() =>
        lines.at(-1).some((p, j, l) => j && p[0] < l[j - 1][0]),
      ),
    );
    await page.tap("#undo");
    await page.tap("#undo");
    assert.equal(await count(), 2);
    await page.tap("#redo");
    assert.equal(await count(), 3);
    await page.tap("#erase");
    await drag(200, 380, 200, 420);
    assert.equal(await count(), 4);
    await page.reload();
    await page.tap("#prev");
    assert.equal(await count(), 4);
    await page.tap("#ride");
    await page.tap("#ride");
    await page.tap("#reset");
    for (let [width, height] of [
      [320, 640],
      [390, 844],
      [844, 390],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height });
      assert.ok(
        await page.evaluate(() =>
          [...document.querySelectorAll("button")].every((b) => {
            let r = b.getBoundingClientRect();
            return (
              !r.width ||
              (r.left >= 0 &&
                r.right <= innerWidth + 1 &&
                r.bottom <= innerHeight + 1)
            );
          }),
        ),
      );
    }
    const recovery = await browser.newPage();
    recovery.on("pageerror", (e) => errors.push(e));
    const damaged = JSON.stringify({ lines: [3], start: [0, 0] });
    await recovery.addInitScript(
      (data) => localStorage.setItem("rush5", data),
      damaged,
    );
    await recovery.route("**/game.js", (route) => route.abort());
    await recovery.goto(page.url());
    assert.equal(await recovery.locator("#startup").count(), 0);
    assert.match(await recovery.locator("#course").innerText(), /Jump Lab/i);
    assert.equal(
      await recovery.evaluate(() => localStorage.getItem("rush5")),
      damaged,
    );
    await recovery.route("**/game.js?*", (route) => route.abort());
    await recovery.reload();
    assert.ok(await recovery.locator("#startup a").isVisible());
    await recovery.close();
    assert.deepEqual(errors, []);
    console.log("Editor, storage, ride controls and layouts passed");
  } finally {
    await browser.close();
  }
})();
