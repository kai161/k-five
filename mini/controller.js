function controller(api, tree, update, demo = true) {
  let ui = {
      zones: tree.zones,
      wishes: [
        { title: "良缘相伴", line: "南风送暖，愿相爱的人常相伴。" },
        { title: "前程似锦", line: "旭日东升，愿新的旅程有好开端。" },
        { title: "岁岁平安", line: "北辰长明，愿家人安康，归途有灯。" },
        { title: "耕耘有获", line: "西风送秋，愿一路辛劳都有收获。" },
      ],
      bearing: 0,
      panel: "",
      beside: null,
      located: null,
      received: false,
      publish: false,
      publicBody: "",
      publicCount: 0,
      seeking: false,
      filter: -1,
      matchCount: 0,
      position: 0,
      theme: 0,
      orbiting: false,
      body: "",
      busy: false,
      mine: [],
      notice: "",
      selecting: false,
      stress: false,
    },
    timer,
    readID = 0,
    matches = [];
  function publicMatches(filter) {
    return (api.state.publicSlots || []).filter(
      (slot) => filter === -1 || tree.sectorOf(slot) === filter,
    );
  }
  function seekTree(filter, preferred) {
    ++readID;
    actions.stop();
    matches = publicMatches(filter);
    const index =
      filter !== -1
        ? filter
        : (preferred ??
          (matches.length ? tree.sectorOf(matches[0]) : ui.bearing));
    tree.faceZone(index);
    patch({
      seeking: true,
      filter,
      located: null,
      received: false,
      publicBody: "",
      panel: "",
      marked: false,
      beside: null,
      notice: "",
    });
    sync();
  }
  function cycle(step) {
    if (!ui.seeking || !matches.length) return;
    const i = matches.indexOf(ui.located),
      n = matches.length;
    let j = i < 0 ? (step < 0 ? n - 1 : 0) : (i + step + n) % n;
    if (!step)
      j =
        i < 0
          ? Math.floor(Math.random() * n)
          : (i + 1 + Math.floor(Math.random() * (n - 1))) % n;
    return locate(matches[j]);
  }
  function patch(v) {
    if (v.panel !== undefined && v.panel !== ui.panel && v.notice === undefined)
      ui.notice = "";
    Object.assign(ui, v);
    update({ ...ui });
  }
  function toast(notice) {
    clearTimeout(timer);
    patch({ notice });
    timer = setTimeout(() => patch({ notice: "" }), 3000);
  }
  function sync() {
    let { slots, mine } = api.state;
    const used = new Set(slots),
      shown = ui.seeking ? matches : slots.slice();
    if (demo && !ui.selecting && !ui.seeking) {
      const samples = ui.stress
        ? Array.from({ length: 10000 }, (_, i) => i)
        : [
            9779,
            ...Array.from(
              { length: 48 },
              (_, i) => 40 * (91 + ((i * 71) % 148)) + (i % 40),
            ),
          ];
      for (const slot of samples) if (!used.has(slot)) shown.push(slot);
    }
    tree.set(
      shown,
      ui.selecting,
      ui.beside,
      (!ui.seeking && mine.find((item) => item.slot === ui.located)?.body) ||
        (ui.received && ui.located != null ? ui.publicBody : ""),
      ui.seeking,
    );
    patch({
      matchCount: ui.seeking ? matches.length : 0,
      position: ui.seeking ? matches.indexOf(ui.located) + 1 : 0,
      publicCount: (api.state.publicSlots || []).length,
      mine: mine.map((a) => ({
        ...a,
        place: tree.address(a.slot),
        date: new Date(Date.parse(a.created) + 28800000)
          .toISOString()
          .slice(0, 10),
        no: String(a.slot + 1).padStart(5, "0"),
      })),
    });
  }
  async function run(fn) {
    if (ui.busy) return;
    patch({ busy: true });
    try {
      await fn();
    } catch (e) {
      toast(e.message || "网络异常，请重试");
    } finally {
      patch({ busy: false });
    }
  }
  async function readPublic(slot, detail = false) {
    const id = ++readID;
    try {
      const { body } = await api.read(slot);
      if (
        id !== readID ||
        ui.located !== slot ||
        !ui.received ||
        ui.selecting ||
        ui.panel
      )
        return;
      patch({ publicBody: body, panel: detail ? "public" : "" });
      sync();
    } catch (error) {
      if (id !== readID || ui.located !== slot) return;
      if (ui.seeking && error.message?.includes("未公开")) {
        // Remove a revoked or deleted plaque from this visit immediately.
        api.state.publicSlots = api.state.publicSlots.filter(
          (id) => id !== slot,
        );
        seekTree(ui.filter, ui.bearing);
        toast(error.message);
        return;
      }
      patch({ publicBody: "" });
      sync();
      toast(error.message || "暂时无法读取");
    }
  }
  function locate(slot, drop = false) {
    if (ui.seeking && !matches.includes(slot)) return;
    ++readID;
    actions.stop();
    tree.fly(slot, 5.2, drop);
    patch({
      panel: "",
      selecting: false,
      current: null,
      marked: false,
      located: slot,
      publicBody: "",
      place: tree.address(slot),
      beside: null,
      notice: "",
      received: ui.seeking || !api.state.mine.some((a) => a.slot === slot),
    });
    sync();
    if (ui.received && api.state.publicSlots?.includes(slot))
      return readPublic(slot);
  }
  function open(slot) {
    if (ui.seeking) return readPublic(slot, true);
    const current = ui.mine.find((a) => a.slot === slot);
    if (current) {
      patch({ panel: "detail", current });
      return;
    }
    if (api.state.publicSlots?.includes(slot)) return readPublic(slot, true);
    toast(
      api.state.slots.includes(slot) ? "这是一份私密心愿" : "这是一块示例牌",
    );
  }
  const actions = {
    init: (s) =>
      run(async () => {
        let data = await api.init(s);
        sync();
        if (s) {
          if (data.shared != null) {
            locate(data.shared);
            toast("有人为你挂了一块祈福牌");
          } else toast("分享已失效");
        }
      }),
    guide() {
      actions.stop();
      patch({ panel: "guide" });
    },
    zone(index) {
      actions.stop();
      tree.faceZone(index);
      if (ui.panel === "guide") patch({ panel: "" });
      patch({ located: null, beside: null, received: false, marked: false });
      if (ui.selecting) sync();
    },
    overview() {
      const id = ui.located;
      if (id == null) return;
      actions.stop();
      tree.faceZone(tree.sectorOf(id), id);
      patch({
        located: null,
        received: false,
        marked: true,
        markedSector: tree.sectorOf(id),
      });
      sync();
    },
    credit() {
      patch({ panel: "credit" });
    },
    beside() {
      patch({ panel: "write", publish: false, beside: ui.located });
    },
    compose() {
      actions.stop();
      patch({ panel: "write", publish: false, located: null, beside: null });
    },
    close() {
      if (ui.panel === "guide") return patch({ panel: "" });
      if (ui.panel === "publish") return patch({ panel: "detail" });
      if (ui.selecting) {
        actions.home();
      }
      patch({ panel: "", selecting: false });
      sync();
    },
    input: (body) => {
      // Count Unicode code points, matching Go utf8.RuneCountInString.
      ui.body = Array.from(body).slice(0, 100).join("");
      if (ui.notice && ui.body.trim()) patch({ notice: "" });
      return ui.body;
    },
    choose() {
      if (api.state.slots.length >= 10000) return toast("树上的挂点已满");
      if (!ui.body.trim()) return toast("先写下一句心愿");
      patch({
        panel: "",
        selecting: true,
        marked: false,
        seeking: false,
        filter: -1,
      });
      actions.stop();
      if (ui.beside == null) {
        if (tree.camera.d < 8) tree.faceZone(ui.bearing);
      } else tree.near(ui.beside);
      sync();
    },
    click(slot) {
      if (ui.busy || ui.panel) return;
      if (!ui.selecting) {
        if (ui.located !== slot) return locate(slot);
        if (ui.received) return open(slot);
        tree.flip();
        return;
      }
      patch({
        slot,
        place: tree.address(slot),
        blessing: ui.wishes[tree.sectorOf(slot)].line,
        panel: "confirm",
      });
      if (ui.beside == null) tree.faceZone(tree.sectorOf(slot), slot);
    },
    cancel() {
      if (ui.beside != null) tree.near(ui.beside);
      else tree.faceZone(tree.sectorOf(ui.slot));
      patch({ panel: "" });
      sync();
    },
    hang() {
      return run(async () => {
        const slot = ui.slot;
        try {
          await api.change("wish", { slot, body: ui.body, public: ui.publish });
        } catch (e) {
          if (e.message.includes("选走")) {
            tree.fly(null);
            patch({ panel: "" });
            sync();
          }
          throw e;
        }
        patch({ body: "", publish: false });
        locate(slot, true);
      });
    },
    list() {
      return run(async () => {
        await api.refresh();
        sync();
        patch({ panel: "list", located: null });
      });
    },
    locate,
    open,
    toggleDraft() {
      patch({ publish: !ui.publish });
    },
    browse() {
      actions.stop();
      return run(async () => {
        await api.refresh();
        if (!api.state.publicSlots?.length) {
          patch({ panel: "", publicBody: "" });
          sync();
          return toast("还没有公开的心愿");
        }
        seekTree(-1);
      });
    },
    filterZone(index) {
      if (ui.seeking) seekTree(index);
    },
    returnTree() {
      seekTree(ui.filter, ui.bearing);
    },
    leaveSeek() {
      ++readID;
      matches = [];
      tree.fly(null);
      patch({
        seeking: false,
        filter: -1,
        located: null,
        received: false,
        publicBody: "",
        panel: "",
        notice: "",
      });
      sync();
    },
    previous: () => cycle(-1),
    next: () => cycle(1),
    randomWish: () => cycle(0),
    visibility() {
      const { slot, created, public: isPublic } = ui.current;
      if (!isPublic && ui.panel !== "publish")
        return patch({ panel: "publish" });
      return run(async () => {
        await api.change("visibility", { slot, created, enable: !isPublic });
        sync();
        open(slot);
        toast(isPublic ? "已设为仅自己可见" : "心愿已公开");
      });
    },
    share() {
      return run(async () => {
        const { slot, share, created } = ui.current;
        await api.change("share", { slot, created, enable: !share });
        sync();
        open(slot);
      });
    },
    remove() {
      return run(async () => {
        await api.change("remove", {
          slot: ui.current.slot,
          created: ui.current.created,
        });
        actions.close();
        actions.home();
        toast("已摘下");
      });
    },
    stop() {
      if (ui.orbiting) {
        tree.orbit(false);
        patch({ orbiting: false });
      }
    },
    orbit() {
      if (ui.orbiting) return actions.stop();
      if (ui.located != null || tree.camera.d < 8) actions.home();
      tree.orbit(true);
      patch({ orbiting: true });
    },
    home() {
      actions.stop();
      tree.fly(null);
      patch({ located: null, received: false, beside: null, marked: false });
      if (ui.selecting) sync();
    },
    theme() {
      const theme = (ui.theme + 1) % 3;
      tree.theme(theme);
      patch({ theme });
      toast(["云海初晴", "金霞满枝", "暮色流萤"][theme]);
    },
    stress() {
      patch({ stress: !ui.stress });
      sync();
      toast(ui.stress ? "万牌演示已开启" : "已退出演示");
    },
    destroy() {
      ++readID;
      clearTimeout(timer);
    },
  };
  tree.watch(
    (bearing) => patch({ bearing }),
    () => {
      ++readID;
      patch({
        located: null,
        publicBody: "",
        received: false,
        position: 0,
        notice: "",
      });
    },
  );
  patch({});
  return actions;
}
if (typeof module !== "undefined") module.exports = controller;
