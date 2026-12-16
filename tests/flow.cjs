const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } }),
      errors = [];
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => errors.push(e));
    await p.goto("http://127.0.0.1:8787");
    await p.evaluate(() => plaque.decode());
    assert.equal(await p.evaluate(() => plaque.naturalWidth), 992);
    const click = (a) =>
      p
        .locator('[data-a="' + a + '"]')
        .first()
        .click();
    await click("compose");
    await p.fill("textarea", "愿明日天晴 <test>");
    await click("choose");
    await p.waitForTimeout(1300);
    await p.screenshot({ path: "docs/choose.png" });
    const findSpot = async (page) =>
      page.evaluate(() => {
        const best = tree.targets
          .filter((t) => t.empty)
          .sort(
            (a, b) =>
              Math.hypot(a.x - 195, a.y - 420) -
              Math.hypot(b.x - 195, b.y - 420),
          )[0];
        return best ? [best.x, best.y] : null;
      });
    const spot = await findSpot(p);
    assert(spot);
    await p.mouse.click(...spot);
    let posted = 0;
    await p.route("**/api/wish", async (route) => {
      posted++;
      const result = await route.fetch();
      assert.equal(result.status(), 200);
      // The server committed, but the phone loses the response.
      await route.abort("connectionreset");
    });
    await click("hang");
    await p.waitForSelector("[data-a=open]");
    await p.waitForTimeout(3200);
    const slot = await p.evaluate(() => ui.located);
    assert.equal(posted, 1);
    await p.screenshot({ path: "docs/found.png" });
    await p.reload();
    await click("list");
    await click("locate");
    await p.waitForTimeout(1350);
    await p.mouse.click(195, 422);
    await p.waitForTimeout(780);
    assert.equal(await p.evaluate(() => ui.panel), "");
    assert.equal(await p.evaluate(() => gl.getError()), 0);
    await click("open");
    assert.equal(await p.textContent("dialog p"), "愿明日天晴 <test>");
    await click("share");
    await p.waitForSelector("[data-a=copy]");
    const share = await p.evaluate(() => ui.current.share);
    const friend = await b.newPage({ viewport: { width: 390, height: 844 } });
    await friend.goto("http://127.0.0.1:8787/?s=" + share);
    await friend.waitForSelector("[data-a=beside]");
    assert.equal(await friend.evaluate(() => ui.located), slot);
    assert.equal(await friend.evaluate(() => ui.mine.length), 0);
    assert.equal(await friend.evaluate(() => ui.publicBody), "");
    await click("visibility");
    assert.equal(await p.evaluate(() => ui.panel), "publish");
    await click("visibility");
    await p.waitForFunction(() => ui.current.public && !ui.busy);
    await friend.goto("http://127.0.0.1:8787/");
    await friend.click(".browse");
    await friend.click("[data-a=next]");
    await friend.waitForFunction(() => ui.publicBody === "愿明日天晴 <test>");
    await friend.waitForTimeout(1300);
    await friend.mouse.click(195, 422);
    await friend.waitForFunction(() => ui.panel === "public");
    assert.equal(await friend.textContent("dialog p"), "愿明日天晴 <test>");
    assert.equal(await friend.locator("[data-a=visibility]").count(), 0);
    await friend.click("[data-a=close]");
    await click("visibility");
    await p.waitForFunction(() => !ui.current.public && !ui.busy);
    await friend.mouse.click(195, 422);
    await friend.waitForFunction(
      () =>
        !ui.publicBody && ui.located == null && ui.notice.includes("未公开"),
    );
    await friend.goto("http://127.0.0.1:8787/?s=" + share);
    await friend.waitForSelector("[data-a=beside]");
    assert.equal(await friend.evaluate(() => ui.publicBody), "");
    await friend.click("[data-a=beside]");
    await friend.fill("textarea", "与你同愿");
    await friend.click("[data-a=choose]");
    await friend.waitForTimeout(1300);
    assert.equal(await friend.evaluate(() => ui.beside), slot);
    await friend.screenshot({ path: "docs/beside.png" });
    const adjacent = await findSpot(friend);
    assert(adjacent);
    await friend.mouse.click(...adjacent);
    await friend.click("[data-a=hang]");
    await friend.waitForSelector("[data-a=open]");
    const other = await friend.evaluate(() => ui.located);
    assert.notEqual(other, slot);
    const positions = require("../mini/tree.js").treeModel().slots;
    assert(
      Math.hypot(
        positions[other].x - positions[slot].x,
        positions[other].y - positions[slot].y,
        positions[other].z - positions[slot].z,
      ) <= 2.3,
    );
    await friend.click("[data-a=open]");
    friend.on("dialog", (d) => d.accept());
    await friend.click("[data-a=remove]");
    await friend.waitForFunction(() => ui.mine.length === 0);
    await click("share");
    await p.waitForSelector("[data-a=copy]", { state: "detached" });
    await friend.reload();
    await friend.waitForFunction(() => ui.notice === "分享已失效");
    p.on("dialog", (d) => d.accept());
    await click("remove");
    await p.waitForFunction(() => ui.mine.length === 0);
    await p.goto("http://127.0.0.1:8787/?stress=1");
    await p.waitForTimeout(500);
    assert.equal(await p.evaluate(() => ui.stress), true);
    assert.deepEqual(errors, []);
    console.log(
      "Passed public, private, stale reader, lost-reply hang, reload, find, share, neighboring wish, revoke, delete, 10k mode",
    );
  } finally {
    await b.close();
  }
})();
