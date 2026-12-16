const $ = (s) => document.querySelector(s),
  canvas = $("canvas"),
  dialog = $("dialog"),
  w = canvas.clientWidth,
  h = canvas.clientHeight,
  d = Math.min(3, Math.sqrt(2400000 / (w * h)), devicePixelRatio);
canvas.width = w * d;
canvas.height = h * d;
const gl = canvas.getContext("webgl", {
  alpha: false,
  antialias: true,
  preserveDrawingBuffer: false,
});
if (!gl) {
  document.body.textContent = "请启用浏览器硬件加速后重新打开";
  throw Error("WebGL unavailable");
}
const labelCanvas = Object.assign(document.createElement("canvas"), {
  width: 512,
  height: 512,
});
const photo = new Image();
photo.src = "/sky.jpg";
const plaque = new Image();
plaque.src = "/wish.png";
const tree = createTree({
  plaque,
  gl,
  labelCanvas,
  w,
  h,
  photo,
  click: (slot) => actions.click(slot),
});
let points = new Map(),
  ui;
function point(e) {
  const box = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - box.left) * w) / box.width,
    y: ((e.clientY - box.top) * h) / box.height,
  };
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  points.set(e.pointerId, point(e));
  actions.stop();
  tree.down([...points.values()]);
};
canvas.onpointermove = (e) => {
  if (points.has(e.pointerId)) {
    points.set(e.pointerId, point(e));
    tree.move([...points.values()]);
  }
};
canvas.onpointerup = canvas.onpointercancel = (e) => {
  points.delete(e.pointerId);
  tree.up();
};
canvas.onwheel = (e) => {
  e.preventDefault();
  actions.stop();
  tree.zoom(point(e), Math.exp(-e.deltaY * 0.003));
};
let lastFrame = 0;
function draw() {
  const now = Date.now();
  if (now - lastFrame >= 15) {
    tree.render(now);
    lastFrame = now;
  }
  requestAnimationFrame(draw);
}
draw();
const api = client({
  get: () => localStorage.key5,
  save: (k) => (localStorage.key5 = k),
  code: () => "",
  request: async (path, data, key) =>
    (
      await fetch(path, {
        method: data ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      })
    ).json(),
});
function button(a, label, style = "", slot = "") {
  return (
    '<button class="' +
    style +
    '" data-a="' +
    a +
    '" data-slot="' +
    slot +
    '">' +
    label +
    "</button>"
  );
}
function esc(value) {
  let p = document.createElement("p");
  p.textContent = value;
  return p.innerHTML;
}
function discovery(v) {
  const near = v.located != null,
    theme = v.theme === 2 ? " night" : "";
  const head = near
    ? button("returnTree", "‹ 树上") + esc(v.place)
    : '<span class="total">' + v.matchCount + " 份</span>寻愿";
  const zones = near
    ? ""
    : '<div class="zones">' +
      ["全部", ...v.zones]
        .map((name, i) =>
          button("filterZone", name, v.filter === i - 1 ? "active" : "", i - 1),
        )
        .join("") +
      "</div>";
  const note = near
    ? button(
        "open",
        v.position + " / " + v.matchCount + "　阅读全文 ›",
        "reading-link",
        v.located,
      )
    : '<div class="seek-note">' +
      (v.matchCount ? "转动树冠，轻点金光里的牌" : "这里还没有公开心愿") +
      "</div>";
  const turns =
    v.matchCount > 1
      ? button("previous", "上一份") +
        button("randomWish", "随缘看看", "lucky") +
        button("next", "下一份")
      : !v.matchCount
        ? v.publicCount
          ? button("filterZone", "查看全部", "lucky", -1)
          : button("browse", "刷新心愿", "lucky")
        : near
          ? button("returnTree", "回到树上")
          : button("next", "看看这份心愿", "lucky");
  return (
    '<div class="seek' +
    theme +
    '"><div class="seekbar' +
    (near ? " reading" : "") +
    '">' +
    head +
    button("leaveSeek", "退出") +
    "</div>" +
    zones +
    '</div><div class="seek-bottom' +
    theme +
    '">' +
    note +
    '<div class="turns">' +
    turns +
    "</div></div>"
  );
}
function view(v) {
  if (ui?.panel === "write" && v.panel === "write") {
    ui = v;
    $("dialog output").textContent = v.notice;
    dialog.querySelectorAll("button").forEach((b) => (b.disabled = v.busy));
    return;
  }
  const samePanel = ui?.panel === v.panel;
  const scroll = samePanel ? dialog.querySelector(".inner")?.scrollTop : 0;
  const refocus =
    samePanel && document.activeElement.matches(".toggle:focus-visible");
  ui = v;
  $("header").className = v.theme === 2 ? "title night" : "title";
  $('[data-a="orbit"]').textContent = v.orbiting ? "暂停" : "环绕";
  const near = v.located != null && !v.selecting;
  $(".side").className =
    "side" + (near || v.selecting ? " focus" : v.theme === 2 ? " dark" : "");
  const nav = $(".bearings");
  nav.className =
    "bearings" +
    (near ? " near" : v.selecting ? "" : " horizon") +
    (v.theme === 2 ? " dark" : "");
  nav.style.display = v.selecting && v.beside != null ? "none" : "flex";
  nav.innerHTML = near
    ? button("overview", v.place + "　看位置 ›", "spot")
    : button("zone", "‹", "", (v.bearing + 3) % 4) +
      button(
        "guide",
        "<span>" +
          v.zones[v.bearing] +
          "</span> · " +
          v.wishes[v.bearing].title,
        "compass",
      ) +
      button("zone", "›", "", (v.bearing + 1) % 4);
  if (!near)
    nav
      .querySelectorAll("button")
      .forEach((b, i) =>
        b.setAttribute(
          "aria-label",
          ["上一个方位", "查看四方祝愿", "下一个方位"][i],
        ),
      );
  $(".hint").classList.toggle("contrast", near || v.selecting);
  $(".hint").textContent = v.selecting
    ? "转动树冠，点 ＋ 选枝"
    : v.marked && v.markedSector === v.bearing
      ? "轻点金圈 · 回到牌前"
      : v.stress
        ? "万牌演示"
        : v.located != null
          ? v.received
            ? v.publicBody
              ? "公开心愿 · 轻点阅读全文"
              : ""
            : "轻点祈福牌 · 翻面"
          : "左右转动树冠，双指拉近";
  const browse = $(".browse");
  browse.hidden =
    v.seeking || !v.publicCount || v.selecting || v.located != null || v.stress;
  browse.textContent = "公开心愿 · " + v.publicCount + " ›";
  $("footer").innerHTML = v.selecting
    ? button("close", "取消选位")
    : v.located != null
      ? button("home", "返回全景") +
        (v.received
          ? button("beside", "挂在旁边", "primary")
          : button("open", "心愿详情", "primary", v.located))
      : button("compose", "挂心愿", "primary compose") +
        button("list", "我的祈福牌");
  $("header").style.display = v.located != null || v.selecting ? "none" : "";
  $("#discovery").innerHTML = v.seeking ? discovery(v) : "";
  for (const el of document.querySelectorAll(".side,.hint,footer"))
    el.style.display = v.seeking ? "none" : "";
  if (v.seeking) {
    nav.style.display = "none";
    $("header").style.display = "none";
    $("footer").replaceChildren();
    document
      .querySelectorAll(".zones button")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.classList.contains("active"))),
      );
  }
  const item = v.current;
  let content = "",
    buttons = "",
    title = "";
  const setting = (label, a, action) =>
    '<div class="setting">' + label + button(a, action, "link") + "</div>";
  switch (v.panel) {
    case "guide":
      title = "四方祝愿";
      content =
        '<div class="sub">选一句合心意的祝福，转到那一面。</div><div class="directions">' +
        [1, 0, 3, 2]
          .map((i) =>
            button(
              "zone",
              "<strong>" +
                v.zones[i] +
                " · " +
                v.wishes[i].title +
                "</strong><small>" +
                v.wishes[i].line +
                "</small>",
              "direction" + (i === v.bearing ? " chosen" : ""),
              i,
            ),
          )
          .join("") +
        "</div>";
      break;
    case "credit":
      title = "树下指南";
      content = [
        [
          "看树选枝",
          "左右滑动绕树，上下调整视角。双指或滚轮拉近，轻点「＋」选枝。",
        ],
        [
          "找回与翻牌",
          "从「我的祈福牌」回到牌前。轻点翻面，正面是心愿，背面是「如愿」。",
        ],
        [
          "公开与分享",
          "私密心愿仅自己可读，公开后所有访客可读。分享位置不会改变可见范围。",
        ],
      ]
        .map(
          ([key, line]) =>
            '<div class="tip"><strong>' + key + "</strong>" + line + "</div>",
        )
        .join("");
      break;
    case "write":
      title = "写下心愿";
      content =
        '<div class="paper"><textarea aria-label="心愿" placeholder="愿家人平安，岁岁欢喜"></textarea><div class="count">' +
        Array.from(v.body).length +
        ' / 100</div></div><div class="sub">默认仅自己可见，选枝后可设为公开。<br>本机访客清除浏览器数据后将无法找回。</div>';
      buttons = button("choose", "去选树枝", "primary");
      break;
    case "confirm":
      title = "系在这里？";
      content =
        '<div class="sub">' +
        v.place +
        '</div><div class="sub">' +
        v.blessing +
        "</div><p>" +
        esc(v.body) +
        "</p>" +
        button(
          "toggleDraft",
          '公开心愿<i class="track"></i>',
          "toggle" + (v.publish ? " on" : ""),
        ) +
        '<div class="sub">' +
        (v.publish
          ? "所有访客都能读到正文，请勿填写个人信息。"
          : "仅自己可见，分享位置也不会公开正文。") +
        "</div>";
      buttons =
        button("cancel", "再选选") +
        button("hang", v.publish ? "公开并挂牌" : "系上红绳", "primary");
      break;
    case "list":
      title = "我的祈福牌";
      content =
        v.mine
          .map((i) =>
            button(
              "locate",
              '<span class="meta">' +
                i.place +
                '<span class="state">' +
                (i.public ? "公开" : "私密") +
                '</span></span><span class="excerpt">' +
                esc(i.body) +
                "</span><small>第 " +
                i.no +
                " 号　·　" +
                i.date +
                "</small>",
              "row",
              i.slot,
            ),
          )
          .join("") || '<div class="sub">还没有挂牌，写下第一份心愿吧。</div>';
      if (!v.mine.length) buttons = button("compose", "写下心愿", "primary");
      break;
    case "publish":
      title = "公开这份心愿？";
      content =
        "<p>" +
        esc(item.body) +
        '</p><div class="sub">所有访客都能读到正文。请勿公开姓名、联系方式等个人信息。改回私密后，已读的内容无法收回。</div>';
      buttons =
        button("close", "取消") + button("visibility", "确认公开", "primary");
      break;
    case "public":
      title = "公开心愿";
      content =
        '<div class="sub">' +
        v.place +
        "</div><p>" +
        esc(v.publicBody) +
        "</p>";
      if (v.seeking) buttons = button("beside", "挂在旁边", "primary");
      else if (v.publicCount > 1)
        buttons = button("browse", "去寻愿", "primary");
      break;
    case "detail":
      title = "第 " + item.no + " 号";
      content =
        '<div class="sub">' +
        item.place +
        "　·　" +
        item.date +
        "</div><p>" +
        esc(item.body) +
        "</p>" +
        setting(
          item.public ? "所有人可见" : "仅自己可见",
          "visibility",
          item.public ? "改为私密" : "公开心愿",
        ) +
        setting("位置分享", "share", item.share ? "取消分享" : "开启分享");
      buttons =
        button("remove", "摘下祈福牌", "danger") +
        (item.share ? button("copy", "复制定位链接", "primary") : "");
      break;
  }
  if (content) {
    const close = ["confirm", "publish"].includes(v.panel)
      ? ""
      : '<button class="dismiss" aria-label="关闭" data-a="close">×</button>';
    dialog.innerHTML =
      '<div class="head" id="panelTitle" tabindex="-1" autofocus>' +
      title +
      close +
      '</div><div class="inner">' +
      content +
      '</div><output class="feedback"></output>' +
      (buttons ? '<section class="buttons">' + buttons + "</section>" : "");
    const toggle = dialog.querySelector(".toggle");
    if (toggle) {
      toggle.setAttribute("role", "switch");
      toggle.setAttribute("aria-checked", String(v.publish));
    }
    if (!dialog.open) dialog.showModal();
    if ($("textarea")) $("textarea").value = v.body;
    if (scroll) dialog.querySelector(".inner").scrollTop = scroll;
    if (refocus && toggle) toggle.focus({ preventScroll: true });
  } else {
    dialog.close();
    dialog.replaceChildren();
  }
  $("main > output").textContent = content ? "" : v.notice;
  if (content) {
    $("dialog output").textContent = v.notice;
    $("dialog output").classList.toggle(
      "success",
      ["已设为仅自己可见", "心愿已公开"].includes(v.notice),
    );
  }
  document.querySelectorAll("button").forEach((b) => (b.disabled = v.busy));
}
const actions = controller(api, tree, view);
dialog.oncancel = (e) => {
  e.preventDefault();
  if (!ui.busy) actions[ui.panel === "confirm" ? "cancel" : "close"]();
};
dialog.oninput = (e) => {
  if (e.target.tagName === "TEXTAREA") {
    const body = actions.input(e.target.value);
    if (body !== e.target.value) e.target.value = body;
    $(".count").textContent = Array.from(body).length + " / 100";
  }
};
document.onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const a = b.dataset.a;
  if (a === "remove" && !confirm("永久删除这份心愿？")) return;
  if (a === "copy") {
    let url = location.origin + "/?s=" + ui.current.share;
    try {
      await navigator.clipboard.writeText(url);
      b.textContent = "已复制";
    } catch {
      prompt("复制链接", url);
    }
    return;
  }
  actions[a](Number(b.dataset.slot));
};
if (location.search.includes("stress=1")) actions.stress();
actions.init(new URLSearchParams(location.search).get("s") || "");
