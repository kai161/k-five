const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("http://127.0.0.1:8787/");
    await p.waitForFunction(() => !ui.busy && tree.targets.length > 0);
    await p.click("[data-a=orbit]");
    await p.waitForFunction(() => tree.camera.yaw > 0.16);
    await p.mouse.move(90, 425);
    await p.mouse.down();
    await p.mouse.move(240, 525, { steps: 9 });
    await p.mouse.up();
    assert(
      await p.evaluate(
        () => !ui.orbiting && tree.camera.yaw < -1 && tree.camera.pitch > 0.3,
      ),
    );
    await p.screenshot({ path: "docs/side.png" });
    await p.mouse.wheel(0, -340);
    await p.waitForFunction(() => tree.camera.d < 18);
    await p.evaluate(() => actions.stress());
    const status = await p.evaluate(async () => {
      const start = performance.now();
      let frames = 0;
      const render = tree.render;
      tree.render = (now) => {
        frames++;
        render(now);
      };
      await new Promise((resolve) => setTimeout(resolve, 1500));
      tree.render = render;
      return {
        fps: Math.round((1000 * frames) / (performance.now() - start)),
        visible: tree.targets.length,
        gl: gl.getError(),
      };
    });
    console.log(status);
    assert(
      status.visible > 0 &&
        status.visible <= 105 &&
        status.gl === 0 &&
        status.fps > 0,
    );
    for (const slot of [0, 9999, 4996]) {
      await p.evaluate((id) => actions.locate(id), slot);
      await p.waitForTimeout(1300);
      assert(
        await p.evaluate(
          (id) =>
            tree.targets.some(
              (t) => t.slot === id && Math.hypot(t.x - 195, t.y - 422) < 42,
            ) && gl.getError() === 0,
          slot,
        ),
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
