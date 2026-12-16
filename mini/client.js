function client(io) {
  let key = io.get() || "",
    state = { slots: [], mine: [] };
  async function login() {
    const res = await io.request("/api/login", { code: await io.code() }, "");
    if (!res?.token) throw Error(res?.error || "登录失败，请重试");
    key = res.token;
    io.save(key);
  }
  async function call(path, data) {
    if (!key) await login();
    let res = await io.request("/api/" + path, data, key);
    // The server rejects expired sessions before executing any mutations.
    if (res?.error === "登录已失效") {
      await login();
      res = await io.request("/api/" + path, data, key);
    }
    if (!res || typeof res !== "object") throw Error("服务暂不可用");
    if (res.error) throw Error(res.error);
    return res;
  }
  async function refresh(share = "") {
    const next = await call("tree?s=" + encodeURIComponent(share));
    if (!Array.isArray(next.slots) || !Array.isArray(next.mine))
      throw Error("未能读取树上的心愿");
    state = next;
    return state;
  }
  async function change(path, data) {
    try {
      const result = await call(path, data);
      if (result.ok !== true) throw Error("未收到操作确认");
      return await refresh();
    } catch (error) {
      // Never resubmit an ambiguous write. Reconcile with an authenticated read.
      let latest;
      try {
        latest = await refresh();
      } catch {
        throw Error("暂时无法确认，请恢复网络后在「我的祈福牌」核对");
      }
      const item = latest.mine.find((a) => a.slot === data.slot);
      if (
        path === "wish" &&
        item &&
        item.body === data.body.trim() &&
        !!item.public === !!data.public
      )
        return latest;
      if (path === "remove" && !latest.slots.includes(data.slot)) return latest;
      if (
        (path === "share" || path === "visibility") &&
        item &&
        item.created === data.created &&
        Boolean(path === "share" ? item.share : item.public) === data.enable
      )
        return latest;
      throw error;
    }
  }
  return {
    init: refresh,
    read: (slot) => call("read", { slot }),
    change,
    refresh,
    get state() {
      return state;
    },
  };
}
if (typeof module !== "undefined") module.exports = client;
