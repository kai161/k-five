const assert = require("node:assert/strict");
const { treeModel, createTree } = require("../mini/tree");
const a = treeModel().slots;
assert.equal(a.length, 10000);
assert.equal(new Set(a.map((p) => p.x + ":" + p.y)).size, 10000);
assert.deepEqual(a, treeModel().slots);
assert(a.every((p) => Number.isFinite(p.z) && Number.isFinite(p.yaw)));
assert.equal(new Set(a.map((p) => p.arm)).size, 40);
assert(a.some((p) => p.z < -3) && a.some((p) => p.z > 3));
let picked = null;
const t = createTree({
  w: 390,
  h: 844,
  photo: { width: 0 },
  click: (slot) => (picked = slot),
});
t.set([94]);
t.fly(94);
t.render(Date.now() + 1300);
t.down([t.targets[0]]);
t.up();
assert.equal(picked, 94);
picked = null;
t.down([
  { x: 100, y: 400 },
  { x: 250, y: 400 },
]);
t.move([
  { x: 30, y: 400 },
  { x: 320, y: 400 },
]);
t.up();
assert.equal(picked, null);
console.log(
  "10,000 distinct deterministic anchors, centered hit and pinch separation passed",
);

for (let i = 0; i < 4; i++) {
  t.set([], true);
  t.faceZone(i);
  t.render(Date.now() + 1200);
  assert(t.targets.length > 0);
  assert(t.targets.every((q) => t.sectorOf(q.slot) === i));
  const chosen = t.targets[0].slot;
  assert(t.address(chosen).startsWith(t.zones[i]));
  t.set([chosen]);
  t.fly(chosen, 0, true);
  for (const ms of [555, 975, 1700, 3150]) t.render(Date.now() + ms);
  assert(t.camera.d < 3);
  t.faceZone(i, chosen);
  t.render(Date.now() + 900);
  const pin = t.targets.find((q) => q.marker);
  assert(pin);
  t.down([pin]);
  t.up();
  assert.equal(picked, chosen);
}
