// Public discovery using isolated fixtures, including one private slot.
const assert = require("node:assert/strict"),
  { chromium } = require("playwright-core");
const tree = require("../mini/tree").createTree({ w: 390, h: 844 });
const ids = Array.from({ length: 40 }, (_, i) => 3900 + i * 103);
const side = (i) => ids.filter((id) => tree.sectorOf(id) === i);
const visible = [...side(0).slice(0, 5), ...side(1).slice(0, 3), side(2)[0]];
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const [width, height] of [
      [390, 844],
      [320, 568],
    ]) {
      const p = await browser.newPage({
        viewport: { width, height },
        deviceScaleFactor: 2,
      });
      p.setDefaultTimeout(5500);
      const errors = [],
        reads = [];
      p.on("pageerror", (e) => errors.push(e));
      await p.route("**/api/tree*", (r) =>
        r.fulfill({
          json: { slots: [...visible, 1], publicSlots: visible, mine: [] },
        }),
      );
      let revoked;
      await p.route("**/api/read", (r) => {
        const { slot } = r.request().postDataJSON();
        reads.push(slot);
        return r.fulfill({
          json:
            slot === revoked
              ? { error: "这份心愿未公开或已摘下" }
              : { body: "愿所行皆坦途，所遇皆良善。" },
        });
      });
      await p.goto("http://127.0.0.1:8787");
      const tap = (a) => p.click('[data-a="' + a + '"]'),
        zone = (i) => p.click('.zones [data-slot="' + i + '"]');
      const shot = async (n) => {
        await p.waitForTimeout(1050);
        assert.equal(await p.evaluate(() => gl.getError()), 0);
        if (process.env.SEEK_SHOTS)
          await p.screenshot({
            path: path.join(process.env.SEEK_SHOTS, width + n + ".png"),
          });
      };
      await tap("browse");
      await shot("tree");
      assert.equal(reads.length, 0);
      assert.equal(await p.evaluate(() => ui.located), null);
      await zone(1);
      await shot("east");
      const targets = await p.evaluate(() => tree.targets);
      assert(
        targets.length > 0 && targets.every((t) => side(1).includes(t.slot)),
      );
      await p.mouse.click(targets[0].x, targets[0].y);
      await p.waitForFunction(() => ui.publicBody);
      await p.waitForTimeout(350);
      await shot("near");
      const current = () => p.evaluate(() => ui.located);
      const first = await current();
      assert.equal(first, targets[0].slot);
      await tap("next");
      assert.notEqual(await current(), first);
      await tap("previous");
      assert.equal(await current(), first);
      await tap("randomWish");
      assert.notEqual(await current(), first);
      assert(side(1).includes(await current()));
      await tap("open");
      await p.waitForSelector("dialog[open]");
      await tap("close");
      await tap("returnTree");
      assert.equal(await p.evaluate(() => ui.filter), 1);
      await zone(3);
      assert.equal(await p.evaluate(() => ui.matchCount), 0);
      await zone(2);
      revoked = visible.at(-1);
      await tap("next");
      await p.waitForFunction(() => ui.matchCount === 0 && ui.located === null);
      await zone(-1);
      await tap("leaveSeek");
      await p.waitForSelector("[data-a=compose]");
      assert.equal(await p.evaluate(() => ui.seeking), false);
      assert(reads.every((slot) => visible.includes(slot)));
      assert.deepEqual(errors, []);
      await p.close();
      console.log(width, "discovery passed");
    }
  } finally {
    await browser.close();
  }
})();
