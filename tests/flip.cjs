// Fixture-only data. No user's browser storage or database rows are needed.
const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({
      viewport: { width: 390, height: 774 },
      deviceScaleFactor: 2,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    let body = "好运";
    await p.route("**/api/tree*", (route) =>
      route.fulfill({
        json: {
          slots: [3240],
          mine: body
            ? [{ body, slot: 3240, created: "2026-12-15T00:00:00Z" }]
            : [],
        },
      }),
    );
    await p.goto("http://127.0.0.1:8787/");
    await p.waitForFunction(() => !ui.busy && tree.targets.length);
    await p.screenshot({ path: "docs/tree-updated.png" });
    const open = async () => {
      await p.evaluate(() => actions.locate(3240));
      await p.waitForTimeout(1450);
    };
    const shot = async (name) => {
      await p.screenshot({ path: "docs/" + name + ".png" });
      return p.evaluate(() => {
        const px = new Uint8Array(188 * 360 * 4);
        gl.readPixels(296, 594, 188, 360, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return gl.getError();
      });
    };
    await open();
    assert.equal(await shot("wish-front"), 0);
    for (const name of ["wish-back", "wish-return"]) {
      await p.mouse.click(195, 387);
      await p.waitForTimeout(800);
      assert.equal(await shot(name), 0);
      assert.equal(await p.evaluate(() => ui.panel), "");
    }
    body = "";
    await p.reload();
    await p.waitForFunction(() => !ui.busy && tree.targets.length);
    await open();
    assert(await p.evaluate(() => ui.received && !ui.mine.length));
    await p.mouse.click(195, 387);
    assert(await p.evaluate(() => ui.notice.includes("私密")));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
