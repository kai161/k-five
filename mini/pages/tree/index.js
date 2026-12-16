const { createTree } = require("../../tree");
const client = require("../../client");
const controller = require("../../controller");
const config = require("../../config");
const points = (e) => e.touches.map((t) => ({ x: t.x, y: t.y }));
Page({
  data: {
    count: 0,
    titles: {
      guide: "四方祝愿",
      credit: "树下指南",
      write: "写下心愿",
      confirm: "系在这里？",
      list: "我的祈福牌",
      publish: "公开这份心愿？",
      public: "公开心愿",
    },
    panel: "",
    located: null,
    theme: 0,
    mine: [],
    demo: config.demo,
  },
  onLoad(q) {
    this.share = q.s || "";
    wx.hideShareMenu();
  },
  onReady() {
    if (
      config.demo &&
      wx.getAccountInfoSync().miniProgram.envVersion !== "develop"
    ) {
      wx.showModal({ title: "请配置正式服务", showCancel: false });
      return;
    }
    this.createSelectorQuery()
      .select("#tree")
      .fields({ node: true, size: true })
      .exec(([{ node, width: w, height: h }]) => {
        const d = Math.min(
          3,
          Math.sqrt(2400000 / (w * h)),
          wx.getWindowInfo().pixelRatio,
        );
        node.width = w * d;
        node.height = h * d;
        const gl = node.getContext("webgl", { alpha: false, antialias: true });
        if (!gl) {
          wx.showModal({ title: "设备未能启动 3D 绘制", showCancel: false });
          return;
        }
        const labelCanvas = wx.createOffscreenCanvas({
          type: "2d",
          width: 512,
          height: 512,
        });
        const photo = node.createImage();
        photo.src = "/sky.jpg";
        const plaque = node.createImage();
        plaque.src = "/wish.png";
        this.tree = createTree({
          plaque,
          gl,
          labelCanvas,
          w,
          h,
          photo,
          click: (s) => this.actions.click(s),
        });
        const api = client({
          get: () => wx.getStorageSync(config.base),
          save: (k) => wx.setStorageSync(config.base, k),
          code: () =>
            config.demo
              ? ""
              : new Promise((resolve, reject) =>
                  wx.login({ success: (r) => resolve(r.code), fail: reject }),
                ),
          request: (path, data, key) =>
            new Promise((resolve, reject) =>
              wx.request({
                url: config.base + path,
                data,
                method: data ? "POST" : "GET",
                header: { Authorization: "Bearer " + key },
                success: (r) =>
                  typeof r.data === "object"
                    ? resolve(r.data)
                    : reject(Error("服务异常")),
                fail: () => reject(Error("无法连接服务")),
              }),
            ),
        });
        this.actions = controller(
          api,
          this.tree,
          (v) => this.setData({ ...v, count: Array.from(v.body).length }),
          config.demo,
        );
        this.actions.init(this.share);
        this.node = node;
        this.draw();
      });
  },
  draw() {
    if (!this.node || this.hidden) return;
    const now = Date.now();
    if (!this.lastFrame || now - this.lastFrame >= 15) {
      this.tree.render(now);
      this.lastFrame = now;
    }
    this.frame = this.node.requestAnimationFrame(() => this.draw());
  },
  onHide() {
    this.hidden = true;
    if (this.node) this.node.cancelAnimationFrame(this.frame);
  },
  onShow() {
    if (this.hidden) {
      this.hidden = false;
      this.draw();
    }
  },
  onUnload() {
    this.onHide();
    if (this.actions) this.actions.destroy();
    if (this.tree) this.tree.destroy();
  },
  start(e) {
    if (this.actions) this.actions.stop();
    if (this.tree) this.tree.down(points(e));
  },
  move(e) {
    if (this.tree) this.tree.move(points(e));
  },
  end() {
    if (this.tree) this.tree.up();
  },
  input(e) {
    const body = this.actions.input(e.detail.value);
    this.setData({ count: Array.from(body).length });
    if (body !== e.detail.value) return body;
  },
  act(e) {
    if (!this.actions || this.data.busy) return;
    const { a, slot } = e.currentTarget.dataset;
    if (a === "remove")
      wx.showModal({
        title: "永久摘下这块牌？",
        success: (r) => {
          if (r.confirm) this.actions.remove();
        },
      });
    else this.actions[a](slot);
  },
  onShareAppMessage() {
    const item = this.data.current;
    return {
      title: "我在树上挂了一份祝福",
      path: "/pages/tree/index?s=" + ((item && item.share) || ""),
      imageUrl: "/sky.jpg",
    };
  },
});
