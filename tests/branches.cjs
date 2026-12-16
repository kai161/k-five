const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
    });
    await p.goto("http://127.0.0.1:8787/");
    await p.waitForFunction(() => !ui.busy && tree.targets.length);
    assert.equal(await p.locator("[data-a=zone]:visible").count(), 2);
    await p.click("[data-a=guide]");
    assert.equal(await p.locator(".direction").count(), 4);
    await p.click('.direction[data-slot="1"]');
    await p.waitForFunction(() => ui.bearing === 1);
    await p.waitForTimeout(850);
    assert.match(await p.innerText(".compass"), /前程似锦/);
    await p.click('[data-a=zone][data-slot="0"]');
    await p.waitForTimeout(950);
    await p.click("[data-a=compose]");
    await p.fill("textarea", "花开如愿");
    await p.click("[data-a=choose]");
    await p.click("[data-a=guide]");
    await p.screenshot({ path: "docs/directions.png" });
    await p.click("dialog [data-a=close]");
    assert(await p.evaluate(() => ui.selecting && ui.body === "花开如愿"));
    for (let i = 0; i < 4; i++) {
      await p.waitForFunction(
        (index) => ui.bearing === index && tree.targets.some((t) => t.empty),
        i,
      );
      assert.equal(
        await p.locator(".bearings span").textContent(),
        ["南面", "东面", "北面", "西面"][i],
      );
      await p.locator(".bearings [data-a=zone]").last().click();
      await p.waitForTimeout(900);
    }
    await p.click("footer [data-a=close]");
    await p.waitForTimeout(1250);
    for (let i = 0; i < 4; i++) {
      await p.evaluate((index) => actions.zone(index), i);
      await p.waitForTimeout(980);
      assert.equal(await p.evaluate(() => gl.getError()), 0);
      await p.screenshot({ path: "docs/branch-view-" + i + ".png" });
    }
  } finally {
    await browser.close();
  }
})();
