const Realm = typeof require === "function" ? require("./grove") : Grove3D;
const drawRealm = typeof require === "function" ? require("./draw") : WishGL;
const treeModel = Realm.scaffold;
function createTree({ gl, w, h, photo, plaque, click, labelCanvas }) {
  const { add, sub, mul, mix, dot, unit, cross, radial } = Realm;
  const { sin, cos, PI } = Math;
  const model = treeModel();
  const { slots } = model;
  const mesh = gl ? Realm.geometry(model.arms) : null;
  const gpu = gl
    ? drawRealm(gl, photo, plaque, mesh.vertices, labelCanvas)
    : null;
  const lights = mesh ? mesh.lights : [];
  if (mesh) mesh.vertices = null;
  const focal = h * 0.87,
    center = [0, 4.28, 0],
    home = Math.max((focal * 13.7) / w, h > 710 ? 25.4 : 23.5);
  const base = { target: center, yaw: 0.035, pitch: 0.12, d: home };
  let state = { ...base },
    camera,
    motion,
    mode = 0,
    items = [],
    taken = new Set(),
    picked = null,
    seeking = false,
    selecting = false,
    neighbor = null;
  let orbiting = false,
    previous = 0;
  let targets = [],
    last,
    start,
    moved,
    dropAt = 0;
  const slotPos = (s) => [s.x, s.y, s.z];
  function update() {
    const back = radial(state.yaw, cos(state.pitch), sin(state.pitch)),
      side = radial(state.yaw + PI / 2, 1, 0);
    camera = {
      eye: add(state.target, mul(back, state.d)),
      back,
      side,
      top: cross(back, side),
      lens: [(2 * focal) / w, (2 * focal) / h],
    };
  }
  update();
  function project(p) {
    const delta = sub(p, camera.eye),
      depth = -dot(delta, camera.back),
      factor = focal / depth;
    return {
      x: w * 0.5 + dot(delta, camera.side) * factor,
      y: h * 0.5 - dot(delta, camera.top) * factor,
      depth,
      factor,
    };
  }
  const wrap = (x) => Math.atan2(sin(x), cos(x));
  let inscription = "",
    rotation = 0,
    flipStart = null;
  const zones = ["南面", "东面", "北面", "西面"];
  const sector = (yaw) => ((Math.round(yaw / (PI / 2)) % 4) + 4) % 4;
  let bearing = 0,
    report,
    onPullBack,
    pin = null;
  function address(id) {
    const s = slots[id],
      zone = sector(s.yaw),
      offset = wrap(s.yaw - (zone * PI) / 2);
    return (
      zones[zone] +
      " · " +
      (s.y < 5.6 ? "下层" : s.y < 7.5 ? "中层" : "上层") +
      (offset < -0.24 ? "左枝" : offset > 0.24 ? "右枝" : "中枝")
    );
  }
  function fly(id, z, drop = false, near = false) {
    const s = id == null ? null : slots[id];
    pin = null;
    rotation = 0;
    flipStart = null;
    inscription = "";
    picked = near ? null : id;
    dropAt = drop ? Date.now() : 0;
    const to = s
      ? {
          target: add(slotPos(s), [0, -0.66, 0]),
          yaw: s.yaw,
          pitch: 0.035,
          d: near
            ? Math.max(4, (3.3 * focal) / w)
            : (0.42 * focal) / Math.min(w * 0.38, h * 0.18),
        }
      : { ...base };
    to.yaw = state.yaw + wrap(to.yaw - state.yaw);
    motion = { from: state, to, at: Date.now(), length: 1100 };
    if (drop) {
      const yaw = state.yaw + wrap((sector(s.yaw) * PI) / 2 - state.yaw);
      const wide = { ...base, yaw };
      motion = {
        from: state,
        to: wide,
        at: dropAt,
        length: 550,
        next: {
          from: wide,
          to: { ...to, yaw: yaw + wrap(s.yaw - yaw) },
          at: dropAt + 2110,
          length: 900,
        },
      };
    }
  }
  function step(now) {
    if (orbiting && !motion && !last)
      state = {
        ...state,
        yaw: state.yaw + Math.min(0.1, (now - previous) * 0.001) * 0.26,
      };
    previous = now;
    if (motion) {
      const { from, to, at, length } = motion,
        p = Math.min(1, Math.max(0, (now - at) / length)),
        t = p * p * (3 - 2 * p);
      const a = mix(from.target, to.target, t),
        arc =
          from.d < 8 && Math.abs(from.yaw - to.yaw) > 1 ? 3 * sin(t * PI) : 0;
      state = {
        target: a,
        yaw: from.yaw + (to.yaw - from.yaw) * t,
        pitch: from.pitch + (to.pitch - from.pitch) * t,
        d: from.d + (to.d - from.d) * t + arc,
      };
      if (p === 1) motion = motion.next || null;
    }
    update();
  }
  const white = [1, 1, 1],
    gold = [1, 0.726, 0.266],
    red = [0.79, 0.134, 0.05];
  const buf = new Float32Array(12 * 45000);
  let offset = 0;
  function vertex(p, n, c, u, v, k) {
    for (let a of [p, n, c]) {
      buf[offset++] = a[0];
      buf[offset++] = a[1];
      buf[offset++] = a[2];
    }
    buf[offset++] = u;
    buf[offset++] = v;
    buf[offset++] = k;
  }
  function quad(a, b, c, d, n, col, kind, uv = [0, 0, 1, 1]) {
    const [l, t, r, f] = uv;
    vertex(a, n, col, l, t, kind);
    vertex(b, n, col, r, t, kind);
    vertex(c, n, col, r, f, kind);
    vertex(a, n, col, l, t, kind);
    vertex(c, n, col, r, f, kind);
    vertex(d, n, col, l, f, kind);
  }
  function flush(fn) {
    if (offset > buf.length) throw Error("Scene batch capacity exceeded");
    if (offset && gpu) fn(buf.subarray(0, offset));
    offset = 0;
  }
  function billboard(p, size, color, k) {
    let x = mul(camera.side, size),
      y = mul(camera.top, size);
    quad(
      add(sub(p, x), y),
      add(add(p, x), y),
      sub(add(p, x), y),
      sub(sub(p, x), y),
      camera.back,
      color,
      k,
    );
  }
  function line(a, b, r, color, k = 4) {
    const axis = mul(unit(cross(sub(b, a), camera.back)), r);
    quad(
      sub(a, axis),
      add(a, axis),
      add(b, axis),
      sub(b, axis),
      camera.back,
      color,
      k,
    );
  }
  // The front and reverse use the same painted ornament with a separate gilded rim.
  const outline = [
    [-0.496, 0.9],
    [-0.422, 0.765],
    [-0.32, 0.73],
    [-0.27, 0.667],
    [-0.12, 0.67],
    [0, 0.63],
    [0.12, 0.67],
    [0.27, 0.667],
    [0.32, 0.73],
    [0.422, 0.765],
    [0.496, 0.9],
    [0.496, 1.93],
    [0.39, 2.05],
    [0.28, 2.14],
    [0, 2.18],
    [-0.28, 2.14],
    [-0.39, 2.05],
    [-0.496, 1.93],
  ];
  function ornament(id, time, focus) {
    const s = slots[id],
      anchor = slotPos(s);
    const age = (Date.now() - dropAt) / 1000;
    const swing =
      0.066 * sin(time * 1.87 + id) +
      0.035 * cos(id) +
      (focus && age < 3 ? 0.31 * Math.exp(-1.8 * age) * sin(age * 8) : 0);
    const overview = seeking && picked == null;
    const yaw =
        (overview ? state.yaw : s.yaw) +
        (focus ? rotation : 0) +
        0.083 * sin(time + id),
      normal = radial(yaw, 1, 0);
    const x = radial(yaw + PI / 2, cos(swing), sin(swing)),
      down = radial(yaw + PI / 2, sin(swing), -cos(swing));
    const k = 0.42,
      cord = 0.085;
    let origin = anchor;
    const position = (u, v, z = 0) =>
      add(
        add(add(origin, mul(x, u * k)), mul(down, v * k + cord)),
        mul(normal, z * k),
      );
    let middle = position(0, 1.38),
      pt = project(middle);
    const visible =
      pt.depth > 0.1 &&
      pt.x > -40 &&
      pt.x < w + 40 &&
      pt.y > -80 &&
      pt.y < h + 70;
    if (!visible) return;
    const radius = k * pt.factor;
    if (!focus) {
      if (picked != null && state.d < 5 && radius > w * 0.4) return;
      if (dot(camera.back, normal) < -0.14 && state.d > 7) return;
      if (
        picked != null &&
        Math.abs(w * 0.5 - pt.x) < w * 0.32 &&
        Math.abs(h * 0.5 - pt.y) < h * 0.37
      )
        return;
      const overlaps = () =>
        targets.some(
          (t) =>
            !t.empty &&
            ((overview && Math.hypot(pt.x - t.x, pt.y - t.y) < 34) ||
              (Math.abs(pt.x - t.x) < radius * 1.2 &&
                Math.abs(pt.y - t.y) < radius * 2.3)),
        );
      if (overlaps()) {
        // Fan out small groups in projection only. The cord stays on its actual branch.
        if (!overview || items.length > 12 || state.d < 8) return;
        const x0 = pt.x,
          spacing = Math.max(36, radius * 1.25);
        let found = false;
        for (let i = 1; i <= 2 * targets.length; i++) {
          const dx = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * spacing;
          if (x0 + dx < 18 || x0 + dx > w - 18) continue;
          origin = add(anchor, mul(camera.side, dx / pt.factor));
          middle = position(0, 1.38);
          pt = project(middle);
          if (!overlaps()) {
            found = true;
            break;
          }
        }
        if (!found) return;
      }
    }
    targets.push({
      ...pt,
      middle,
      slot: id,
      r: Math.max(seeking ? 22 : 13, radius * 0.8),
    });
    if (!gpu) return;
    line(anchor, position(0, 0.09), Math.max(0.009, 0.48 / pt.factor), red);
    const front = dot(normal, sub(camera.eye, middle)) > 0 ? 1 : -1;
    const a = front * 0.095;
    const face = (u1, v1, u2, v2, z, kind, uv) =>
      quad(
        position(front * u1, v1, z),
        position(front * u2, v1, z),
        position(front * u2, v2, z),
        position(front * u1, v2, z),
        mul(normal, front),
        white,
        kind,
        uv,
      );
    const artwork = radius < 100 ? 13 : 10;
    face(-0.913, 0, 0.917, 2.49, a, artwork, [0, 0, 1, 1350 / 1586]);
    // A second hinge lets the silk fringe lag behind the wooden body.
    const lower = 0.062 * sin(time * 2.31 + id) - swing * 0.5;
    const fringe = (u) =>
      add(
        position(0, 2.49, a),
        add(
          mul(x, k * (cos(lower) * u + sin(lower) * 0.436)),
          mul(down, k * (cos(lower) * 0.436 - sin(lower) * u)),
        ),
      );
    quad(
      position(-0.913, 2.49, a),
      position(0.917, 2.49, a),
      fringe(0.917),
      fringe(-0.913),
      normal,
      white,
      artwork,
      [0, 1350 / 1586, 1, 1],
    );
    if (radius > 18 || focus || Math.abs(dot(normal, camera.back)) < 0.3) {
      for (let j = 0; j < outline.length; j++) {
        const [u, v] = outline[j],
          [u1, v1] = outline[(j + 1) % outline.length];
        const n = unit(add(mul(x, v1 - v), mul(down, u - u1)));
        for (const [start, end, scale, shade] of [
          [-0.094, -0.071, 0.97, gold],
          [-0.071, 0.071, 0.97, [0.72, 0.36, 0.105]],
          [0.071, 0.094, 0.97, gold],
        ]) {
          const edge = (x, y, z) =>
            position(x * scale, 1.4 + (y - 1.4) * scale, z);
          quad(
            edge(u, v, start),
            edge(u1, v1, start),
            edge(u1, v1, end),
            edge(u, v, end),
            n,
            shade,
            7,
          );
        }
      }
    }
    if (focus)
      face(
        -0.45,
        0.845,
        0.45,
        1.758,
        a + front * 0.004,
        front === 1 && inscription ? 12 : 11,
      );
    else
      face(-0.45, 0.845, 0.45, 1.59, a + front * 0.004, 11, [0, 0, 1, 0.817]);
  }
  function runLights(time) {
    for (const l of lights) {
      const f = 0.55 + 0.42 * sin(l[1] * 3 + time * 1.8 + l[2]);
      billboard(l, 0.084 + f * l[3], gold, 16);
    }
    for (let i = 0; i < 76; i++) {
      const p = radial(
        i * 2.399 + time * 0.021,
        2 + sin(i * 64) * 3.48,
        -1.7 + ((i * 3.42 + time * 0.21) % 12.5),
      );
      billboard(
        p,
        0.04 + 0.066 * (1 + sin(i * 41 + time * 2)),
        [1, 0.83, 0.38],
        i % 6 ? 15 : 16,
      );
    }
    let prior;
    for (let i = 0; i < 225; i++) {
      const a = i * 0.046 + time * 0.3,
        p = radial(
          a,
          1.32 + 0.12 * sin(i * 0.034),
          0.72 + ((i * 0.046 + time * 0.3) % 10.35) * 0.424,
        );
      if (prior && p[1] > prior[1])
        line(
          prior,
          p,
          0.009 + 0.006 * sin(i * 0.085 + time),
          [0.49, 0.3, 0.09],
          3,
        );
      prior = p;
      billboard(p, 0.064 + 0.047 * sin(i * 1.1), [1, 0.65, 0.16], 15);
    }
    // Gilded arc in the mist behind the crown.
    const halo = add([0, 5.36, 0], mul(camera.back, -6));
    for (let i = 0; i < 310; i++) {
      const a = (i * PI) / 310,
        r = 6.01 + 0.019 * sin(i * 0.2 + time);
      const p = add(
        halo,
        add(mul(camera.side, r * cos(a)), mul(camera.top, r * sin(a))),
      );
      billboard(
        p,
        i % 31 === 0 ? 0.24 : 0.079,
        [0.9, 0.62, 0.24],
        i % 31 === 0 ? 16 : 15,
      );
    }
  }
  // Follow the chosen twig through its real fork, then bloom at the tied cord.
  function blessing(s, age) {
    const root = model.arms[s.arm - (s.arm % 2)].p;
    const anchor = slotPos(s);
    function point(t) {
      if (t < 0.18) return add(anchor, [0, -0.66 * (1 - t / 0.18), 0]);
      const f = (t - 0.18) / 0.82;
      if (s.arm % 2 && f < 0.44)
        return Realm.spline(model.arms[s.arm].p, s.t * (1 - f / 0.44));
      return Realm.spline(
        root,
        s.arm % 2 ? (0.55 * (1 - f)) / 0.56 : s.t * (1 - f),
      );
    }
    const u = (age - 0.53) / 0.95;
    const tint = [1, 0.52, 0.085];
    if (u > 0 && u < 1.45) {
      for (let i = 0; i < 50; i++) {
        const t = u - i * 0.009;
        if (t < 0 || t > 1) continue;
        const pos = point(t);
        billboard(
          pos,
          (i === 0 ? 0.56 : 0.137) * (1 - i / 52),
          tint,
          i === 0 ? 16 : 15,
        );
      }
    }
    const f = (age - 1.34) / 1.03;
    if (f > 0 && f < 1) {
      const size = Math.sin(PI * f);
      for (let i = 0; i < 8; i++) {
        const a = (i * PI) / 4 + 0.23 * f;
        for (let j = 0; j < 30; j++) {
          const b = (j * PI) / 15,
            r = (1 - (1 - f) ** 3) * (0.52 - 0.46 * cos(b)),
            q = 0.166 * sin(b);
          const pos = add(
            anchor,
            add(
              mul(camera.side, r * cos(a) - q * sin(a)),
              mul(camera.top, r * sin(a) + q * cos(a)),
            ),
          );
          billboard(pos, size * 0.11, i % 2 ? tint : [1, 0.32, 0.14], 15);
        }
        billboard(
          add(
            anchor,
            add(
              mul(camera.side, 1.39 * f * cos(a)),
              mul(camera.top, 1.39 * f * sin(a)),
            ),
          ),
          size * 0.21,
          gold,
          16,
        );
      }
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4,
          r = (0.65 + 0.6 * sin(i * 8.9)) * f * 1.9;
        billboard(
          add(
            anchor,
            add(
              mul(camera.side, r * cos(a)),
              mul(camera.top, r * sin(a) + f * f),
            ),
          ),
          size * (0.08 + 0.08 * (i % 3)),
          gold,
          16,
        );
      }
      billboard(anchor, size * 0.61, gold, 16);
    }
  }
  function render(now) {
    step(now);
    const index = sector(state.yaw);
    if (index !== bearing) {
      bearing = index;
      if (report) report(index);
    }
    if (flipStart) {
      const progress = Math.min(1, Math.max(0, (now - flipStart.at) / 670));
      rotation = flipStart.from + PI * progress * progress * (3 - 2 * progress);
      if (progress === 1) {
        rotation %= 2 * PI;
        flipStart = null;
      }
    }
    const time = (now % 3600000) / 1000;
    targets = [];
    if (gpu) {
      gpu.begin(camera, time, mode, picked, state.d, inscription);
      quad(
        [-1, -1, 0],
        [1, -1, 0],
        [1, 1, 0],
        [-1, 1, 0],
        camera.back,
        white,
        20,
      );
      flush(gpu.send);
      gpu.mesh();
      runLights(time);
      flush(gpu.lights);
    }
    if (neighbor != null && selecting && taken.has(neighbor))
      ornament(neighbor, time, false);
    for (let id of items) {
      if (
        (id !== pin || state.d <= 8 || sector(slots[id].yaw) !== bearing) &&
        id !== picked &&
        !(id === neighbor && selecting)
      )
        ornament(id, time, false);
      if (targets.length >= 105) break;
    }
    if (gpu) {
      // In discovery mode, keep the lit front-facing tags visible through foliage.
      if (seeking && picked == null) {
        flush(gpu.markers);
        for (const t of targets) {
          const radius = Math.min(38, Math.max(22, t.factor * 0.75));
          billboard(
            t.middle,
            (radius + 1.4 * sin(2 * time + t.slot)) / t.factor,
            gold,
            19,
          );
        }
        flush(gpu.markers);
      } else flush(gpu.pendants);
      if (picked != null) {
        quad(
          [-1, -1, 0],
          [1, -1, 0],
          [1, 1, 0],
          [-1, 1, 0],
          camera.back,
          white,
          22,
        );
        flush(gpu.resolve);
      }
    }
    if (picked != null && (taken.has(picked) || selecting)) {
      ornament(picked, time, true);
      if (gpu) flush(gpu.markers);
    }
    if (gpu && picked != null && dropAt && now - dropAt < 2400) {
      blessing(slots[picked], (now - dropAt) / 1000);
      flush(gpu.blessing);
    }
    if (
      pin != null &&
      picked == null &&
      state.d > 8 &&
      sector(slots[pin].yaw) === bearing
    ) {
      const pos = add(slotPos(slots[pin]), [0, -0.66, 0]),
        pt = project(pos);
      if (!selecting) {
        ornament(pin, time, true);
        if (gpu) flush(gpu.markers);
      }
      targets.unshift({ ...pt, slot: pin, r: 24, marker: true });
      if (gpu) {
        billboard(pos, (19 + 2 * sin(time * 3)) / pt.factor, white, 18);
        flush(gpu.markers);
      }
    }
    if (selecting && picked == null && pin == null) {
      let count = 0;
      for (let i = 0; i < 10000 && count < 22; i++) {
        const id = (i * 3121 + 183) % 10000,
          s = slots[id];
        if (
          neighbor != null &&
          Math.hypot(
            s.x - slots[neighbor].x,
            s.y - slots[neighbor].y,
            s.z - slots[neighbor].z,
          ) > 2.3
        )
          continue;
        if (neighbor == null && sector(s.yaw) !== bearing) continue;
        if (taken.has(id) || Math.cos(s.yaw - state.yaw) < 0.08) continue;
        const p = slotPos(s),
          pt = project(p);
        if (
          (neighbor != null &&
            targets.some(
              (q) =>
                q.slot === neighbor &&
                Math.abs(pt.x - q.x) < q.factor * 0.49 &&
                Math.abs(pt.y - q.y) < q.factor * 1.23,
            )) ||
          pt.depth < 0.3 ||
          pt.x < 22 ||
          pt.x > w - 22 ||
          pt.y < 100 ||
          pt.y > h - 148 ||
          (pt.x > w * 0.8 && pt.y < h * 0.32) ||
          targets.some((q) => Math.hypot(pt.x - q.x, pt.y - q.y) < 49)
        )
          continue;
        targets.push({ ...pt, slot: id, r: 22, empty: true });
        count++;
        if (gpu) billboard(p, 13 / pt.factor, white, 17);
      }
      if (gpu) flush(gpu.markers);
    }
  }
  function releaseDistantWish() {
    if (!seeking || picked == null || state.d < 8) return;
    picked = null;
    inscription = "";
    targets = [];
    if (onPullBack) onPullBack();
  }
  function zoom(pt, factor) {
    motion = null;
    const d = Math.max(1.1, Math.min(home, state.d / factor));
    const pan = add(
      mul(camera.side, (pt.x - w * 0.5) / focal),
      mul(camera.top, (h * 0.5 - pt.y) / focal),
    );
    let target = add(state.target, mul(pan, state.d - d));
    if (d > home * 0.82) target = mix(target, center, (d / home - 0.82) / 0.18);
    state = { ...state, target, d };
    update();
    releaseDistantWish();
  }
  function down(pts) {
    if (!pts.length) return;
    last = pts;
    start = pts[0];
    moved = pts.length > 1;
  }
  function move(pts) {
    if (!last || last.length !== pts.length) {
      last = pts;
      moved = true;
      return;
    }
    const a = pts[0],
      b = last[0];
    if (!a) return;
    if (pts.length > 1) {
      const dist = (t) => Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y);
      zoom(
        { x: (a.x + pts[1].x) / 2, y: (a.y + pts[1].y) / 2 },
        dist(pts) / Math.max(1, dist(last)),
      );
      moved = true;
    } else if (moved || Math.hypot(a.x - start.x, a.y - start.y) > 4) {
      moved = true;
      motion = null;
      releaseDistantWish();
      state = {
        ...state,
        yaw: state.yaw - ((a.x - b.x) * PI * 1.46) / w,
        pitch: Math.max(
          -0.49,
          Math.min(0.7, state.pitch + ((a.y - b.y) * 2) / h),
        ),
      };
      update();
    }
    last = pts;
  }
  function up() {
    if (last && !moved) {
      let score = Infinity,
        hit;
      for (let p of targets) {
        if (!!p.empty !== selecting) continue;
        const d = Math.hypot(start.x - p.x, start.y - p.y);
        if (p.marker && d < p.r) {
          hit = p;
          break;
        }
        if (
          (d < p.r ||
            (picked === p.slot &&
              Math.abs(start.x - p.x) < p.r * 0.7 &&
              Math.abs(start.y - p.y) < p.r)) &&
          d <= score
        ) {
          score = d;
          hit = p;
        }
      }
      if (hit) click(hit.slot);
    }
    last = null;
  }
  return {
    zones,
    address,
    sectorOf(id) {
      return sector(slots[id].yaw);
    },
    watch(fn, pullBack) {
      report = fn;
      onPullBack = pullBack;
    },
    faceZone(index, id = null) {
      fly(null);
      motion.to.yaw = state.yaw + wrap((index * PI) / 2 - state.yaw);
      motion.length = 780;
      pin = id;
    },
    orbit(v) {
      orbiting = v;
    },
    render,
    fly,
    zoom,
    down,
    move,
    up,
    near(id) {
      fly(id, 0, false, true);
    },
    theme(v) {
      mode = v;
    },
    flip() {
      if (inscription && picked != null && !flipStart)
        flipStart = { at: Date.now(), from: rotation };
    },
    set(list, select = false, nearby = null, body = "", seek = false) {
      seeking = seek;
      inscription = body;
      items = list;
      taken = new Set(list);
      selecting = select;
      neighbor = nearby;
      if (select) {
        picked = null;
        pin = null;
      }
    },
    destroy() {
      if (gpu) gpu.destroy();
    },
    get targets() {
      return targets.slice();
    },
    get camera() {
      return { ...state };
    },
  };
}
if (typeof module !== "undefined") module.exports = { createTree, treeModel };
