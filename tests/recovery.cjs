const assert = require("node:assert/strict");
const client = require("../mini/client");
const test = require("node:test");
function fixture() {
  let online = true,
    expired = false,
    writes = 0,
    logins = 0,
    failRead = false,
    failReply = false,
    record = null;
  const io = {
    get: () => "",
    save: () => {},
    code: async () => "test-code",
    async request(path, data) {
      if (!online) throw Error("网络不可用");
      if (path === "/api/login") {
        expired = false;
        return { token: "key" + ++logins };
      }
      if (expired) return { error: "登录已失效" };
      if (path.startsWith("/api/tree")) {
        if (failRead) {
          failRead = false;
          throw Error("网络不可用");
        }
        return {
          slots: record ? [record.slot] : [],
          mine: record ? [{ ...record }] : [],
        };
      }
      writes++;
      if (path === "/api/wish") {
        if (record) return { error: "这里刚被选走，请换个位置" };
        record = {
          ...data,
          body: data.body.trim(),
          created: "2026-12-14T10:00:00Z",
        };
      }
      if (failReply) {
        failReply = false;
        throw Error("网络不可用");
      }
      return { ok: true };
    },
  };
  return {
    api: client(io),
    loseReply() {
      failReply = true;
    },
    loseRead() {
      failRead = true;
    },
    expire() {
      expired = true;
    },
    offline(v) {
      online = !v;
    },
    stats() {
      return { writes, logins };
    },
  };
}
const data = { slot: 0, body: "  家人平安 " };
test("丢失写入回包时回读自己的原牌，不重复提交", async () => {
  const f = fixture();
  await f.api.init();
  f.loseReply();
  await f.api.change("wish", data);
  assert.equal(f.api.state.mine[0].slot, 0);
  assert.equal(f.stats().writes, 1);
});
test("提交后的首次刷新失败，恢复后仍能精确确认", async () => {
  const f = fixture();
  await f.api.init();
  f.loseRead();
  await f.api.change("wish", data);
  assert.equal(f.api.state.mine[0].body, "家人平安");
  assert.equal(f.stats().writes, 1);
  await assert.rejects(
    f.api.change("wish", { slot: 0, body: "新的愿望" }),
    /选走/,
  );
});
test("离线不会显示虚假成功", async () => {
  const f = fixture();
  await f.api.init();
  f.offline(true);
  await assert.rejects(f.api.change("wish", data));
  assert.deepEqual(f.api.state.mine, []);
  f.offline(false);
  await f.api.change("wish", data);
  assert.equal(f.stats().writes, 1);
});
test("会话中途过期，重新登录后仅重试明确未执行的写入", async () => {
  const f = fixture();
  await f.api.init();
  f.expire();
  await f.api.change("wish", data);
  assert.deepEqual(f.stats(), { logins: 2, writes: 1 });
});
