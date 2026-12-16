const assert = require("node:assert/strict");
const { createTree } = require("../mini/tree");
const controller = require("../mini/controller");
(async () => {
  const slots = [564, 500, 3240]; // west, north, east
  for (const [w, h] of [
    [360, 690],
    [320, 568],
    [390, 844],
  ]) {
    let ui, actions;
    const tree = createTree({ w, h, click: (id) => actions.click(id) });
    const api = {
      state: { slots: [...slots, 1], publicSlots: slots, mine: [] },
      refresh: async () => {},
      read: async (slot) => ({ body: String(slot) }),
    };
    actions = controller(api, tree, (v) => (ui = v));
    await actions.browse();
    const paint = () => tree.render(Date.now() + 1500);
    const check = () => {
      paint();
      assert.equal(ui.located, null);
      assert.equal(ui.publicBody, "");
      assert.deepEqual(
        tree.targets.map((t) => t.slot).sort(),
        slots.slice().sort(),
      );
    };
    check();
    for (let i = 0; i < 48; i++) {
      tree.down([{ x: 0, y: 0 }]);
      tree.move([{ x: w / 35, y: 0 }]);
      tree.up();
      check();
    }
    for (const id of slots) {
      const target = tree.targets.find((t) => t.slot === id);
      tree.down([target]);
      tree.up();
      await Promise.resolve();
      paint();
      assert.equal(ui.located, id);
      assert.equal(ui.publicBody, String(id));
      const pair = (d) => [
        { x: w / 2 - d, y: h / 2 },
        { x: w / 2 + d, y: h / 2 },
      ];
      tree.down(pair(120));
      tree.move(pair(8));
      tree.up();
      check();
    }
    actions.filterZone(3);
    await actions.next();
    paint();
    tree.zoom({ x: w / 2, y: h / 2 }, 0.05);
    paint();
    assert.equal(ui.filter, 3);
    assert.equal(ui.located, null);
    assert.equal(ui.matchCount, 1);
    actions.destroy();
  }
  console.log(
    "3 public tags visible around the tree, tap and pinch back, filter retained",
  );
})();
