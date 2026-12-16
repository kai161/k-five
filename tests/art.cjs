// Render all three zoom levels without writing a wish or touching user data.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e));
    await p.goto("http://127.0.0.1:8787");
    await p.evaluate(() => Promise.all([photo.decode(), plaque.decode()]));
    await p.waitForFunction(() => !ui.busy);
    for (let i = 0; i < 3; i++) {
      if (i) {
        await p.click("[data-a=home]");
        await p.click("[data-a=theme]");
        await p.waitForFunction(() => !ui.notice);
      }
      await p.waitForTimeout(200);
      await p.screenshot({ path: "docs/theme" + i + ".png" });
      await p.mouse.move(193, 319);
      await p.mouse.wheel(0, -355);
      await p.waitForTimeout(250);
      await p.screenshot({ path: "docs/branch" + i + ".png" });
      await p.evaluate(() => actions.locate(9779));
      await p.waitForTimeout(1350);
      await p.screenshot({ path: "docs/detail" + i + ".png" });
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
