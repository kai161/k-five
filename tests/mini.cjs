// Exercise the actual Page handlers with a local wx shim. This is not a device test.
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
let prototype,
  storage = new Map(),
  sent = [];
global.Page = (def) => {
  prototype = def;
};
const config = require("../mini/config.js");
assert.equal(config.demo, true);
assert.equal(config.base, "http://127.0.0.1:8787");
global.wx = {
  createOffscreenCanvas: () => ({}),
  hideShareMenu() {},
  getAccountInfoSync: () => ({ miniProgram: { envVersion: "develop" } }),
  getWindowInfo: () => ({ pixelRatio: 2 }),
  getStorageSync: (k) => storage.get(k),
  setStorageSync: (k, v) => storage.set(k, v),
  showModal: (o) => o.success({ confirm: true }),
  request: async (o) => {
    sent.push(o.method + " " + new URL(o.url).pathname);
    try {
      const r = await fetch(o.url, {
        headers: { ...o.header, "Content-Type": "application/json" },
        method: o.method,
        body: JSON.stringify(o.data),
      });
      o.success({ data: await r.json() });
    } catch (e) {
      o.fail(e);
    }
  },
};
// Exercise real picking and camera logic. Chrome tests exercise the GPU.
const runtime = require("../mini/tree"),
  create = runtime.createTree;
runtime.createTree = (opts) => create({ ...opts, gl: null });
require("../mini/pages/tree/index.js");
const noop = () => {};
function mount(q = {}) {
  let frames = 0;
  const context = {};
  const node = {
    createImage: () => ({ width: 1920, height: 1277 }),
    getContext: () => context,
    requestAnimationFrame: () => ++frames,
    cancelAnimationFrame: noop,
  };
  const page = {
    ...prototype,
    data: { ...prototype.data },
    setData(v) {
      Object.assign(this.data, v);
    },
    createSelectorQuery() {
      return {
        select() {
          return this;
        },
        fields() {
          return this;
        },
        exec(cb) {
          cb([{ node, width: 390, height: 844 }]);
        },
      };
    },
  };
  page.onLoad(q);
  page.onReady();
  page.tap = (a, slot) => page.act({ currentTarget: { dataset: { a, slot } } });
  page.idle = async () => {
    for (let i = 0; i < 100 && page.data.busy; i++) await delay(20);
    assert(!page.data.busy, page.data.notice);
  };
  page.pick = () => {
    page.tree.render(Date.now() + 1500);
    const spots = page.tree.targets.filter((t) => t.empty);
    assert(spots.length);
    page.start({ touches: [spots[0]] });
    page.end();
    assert.equal(page.data.panel, "confirm");
  };
  return page;
}
(async () => {
  let p = mount();
  await p.idle();
  assert(storage.size > 0, p.data.notice);
  p.tap("compose");
  p.input({ detail: { value: "微信本地验收" } });
  p.tap("choose");
  p.tap("guide");
  assert.equal(p.data.panel, "guide");
  p.tap("zone", 2);
  assert(p.data.selecting);
  assert.equal(p.data.body, "微信本地验收");
  p.pick();
  assert.equal(p.data.blessing, p.data.wishes[2].line);
  assert.match(p.data.place, /北面/);
  p.tap("cancel");
  p.pick();
  assert.equal(p.data.publish, false);
  p.tap("toggleDraft");
  assert.equal(p.data.publish, true);
  p.tap("hang");
  await p.idle();
  const slot = p.data.located;
  assert(Number.isInteger(slot), p.data.notice);
  p.onHide();
  p.onShow();
  p.onUnload();
  p = mount();
  await p.idle();
  p.tap("list");
  await p.idle();
  assert.equal(p.data.mine[0].slot, slot);
  p.tap("locate", slot);
  p.tap("open", slot);
  assert.equal(p.data.current.public, true);
  p.tap("visibility");
  await p.idle();
  assert.equal(p.data.current.public, false);
  p.tap("share");
  await p.idle();
  const card = p.onShareAppMessage();
  assert(!JSON.stringify(card).includes("微信本地验收"));
  const s = card.path.split("?s=")[1];
  assert.match(s, /^[a-f0-9]{48}$/);
  const owner = storage;
  storage = new Map();
  const friend = mount({ s });
  await friend.idle();
  assert.equal(friend.data.located, slot);
  assert(friend.data.received);
  assert.equal(friend.data.mine.length, 0);
  friend.tap("beside");
  friend.input({ detail: { value: "朋友" } });
  friend.tap("choose");
  friend.pick();
  friend.onUnload();
  storage = owner;
  p.tap("remove");
  await p.idle();
  assert.equal(p.data.mine.length, 0);
  p.onUnload();
  assert(sent.includes("POST /api/share"));
  console.log("Mini Page + local wx shim + Go + PostgreSQL passed");
})();
