// Units are shared by the geometry, the picking camera and the 10,000 permanent slots.
const Grove3D = (() => {
  const TAU = Math.PI * 2,
    { cos, sin, sqrt } = Math;
  function random(seed) {
    return () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (p, s) => [p[0] * s, p[1] * s, p[2] * s];
  const mix = (a, b, t) => add(mul(a, 1 - t), mul(b, t));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => mul(a, 1 / (Math.sqrt(dot(a, a)) || 1));
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const radial = (a, r, y) => [sin(a) * r, y, cos(a) * r];
  const up = [0, 1, 0];
  function spline(points, t) {
    const u = Math.max(0, Math.min(0.999999, t)) * (points.length - 1),
      i = Math.floor(u),
      f = u - i;
    const a = points[Math.max(i - 1, 0)],
      b = points[i],
      c = points[i + 1],
      d = points[Math.min(i + 2, points.length - 1)];
    return b.map(
      (x, k) =>
        x +
        0.5 *
          f *
          (c[k] -
            a[k] +
            f *
              (2 * a[k] -
                5 * x +
                4 * c[k] -
                d[k] +
                f * (3 * (x - c[k]) + d[k] - a[k]))),
    );
  }
  const stem = [
    [0, -0.25, 0, 1.38],
    [0.15, 0.5, 0, 0.92],
    [0.24, 1.28, 0.04, 0.7],
    [-0.25, 2.36, 0.16, 0.62],
    [-0.14, 3.13, 0.08, 0.56],
    [0.41, 4, -0.06, 0.48],
    [0.34, 4.96, -0.2, 0.39],
    [-0.29, 5.98, -0.05, 0.31],
    [-0.24, 7.06, 0.14, 0.235],
    [0.15, 7.97, 0.2, 0.158],
    [-0.15, 9, 0.04, 0.088],
    [0.26, 9.96, 0.05, 0.02],
  ];
  // The order of boughs and the coordinate seed are part of the persistence format.
  function scaffold() {
    const rng = random(3254),
      arms = [],
      slots = [];
    const levels = [
      [4, 3.05, 4.63, 4.85, 1.31],
      [5, 4.52, 6.29, 4.54, 0.43],
      [4, 5.88, 7.84, 3.64, 1.1],
      [4, 7.24, 9.12, 2.35, 0.38],
      [3, 8.54, 9.88, 1.28, 1.48],
    ];
    for (let [count, base, height, span, angle] of levels) {
      for (let j = 0; j < count; j++) {
        const a = angle + (j * TAU) / count + (rng() - 0.5) * 0.32,
          y = height + (rng() - 0.5) * 0.77,
          r = span * (0.84 + rng() * 0.16);
        const from = spline(stem, (base + 0.2 + rng() * 0.39) / 10.35),
          dir = rng() > 0.5 ? 1 : -1;
        const at = (t, h, radius, offset = 0) => [
          ...add(
            mul(from, 1 - t),
            radial(a + offset * dir, t * r, h - from[1] * (1 - t)),
          ),
          (radius * r) / 4.6,
        ];
        const p = [
          at(0, from[1], 0.35),
          at(0.21, from[1] + 0.84, 0.26, 0.19),
          at(0.44, y - 0.21, 0.18, 0.1),
          at(0.66, y - 0.08, 0.126, -0.1),
          at(0.86, y + 0.18, 0.083, -0.08),
          at(1, y + 0.62, 0.023, 0.015),
        ];
        arms.push({ p, a, r });
        // A fork grows from the actual central curve.
        const fork = spline(p, 0.55);
        const q = [
          [...fork.slice(0, 3), (0.115 * r) / 4.6],
          at(0.68, y - 0.05, 0.09, 0.18),
          at(0.84, y + 0.13, 0.061, 0.41),
          at(0.96, y + 0.39, 0.016, 0.51),
        ];
        arms.push({ p: q, a: a + 0.5 * dir, r });
      }
    }
    for (let i = 0; i < 10000; i++) {
      const arm = arms[i % arms.length],
        f = (Math.floor(i / arms.length) + 0.5) / 250;
      const t = i % 2 === 0 ? 0.385 + f * 0.525 : 0.19 + f * 0.69;
      const b = spline(arm.p, t);
      slots.push({
        x: b[0],
        y: b[1] - b[3] * 0.65,
        z: b[2],
        yaw: Math.atan2(b[0], b[2]),
        arm: i % arms.length,
        t,
      });
    }
    return { arms, slots };
  }
  function geometry(arms) {
    const rng = random(901),
      range = (a, b) => a + rng() * (b - a);
    let data = new Float32Array(12 * 262144),
      index = 0;
    function vertex(p, n, col, u, v, type) {
      if (index === data.length) {
        let next = new Float32Array(data.length * 2);
        next.set(data);
        data = next;
      }
      data[index++] = p[0];
      data[index++] = p[1];
      data[index++] = p[2];
      data[index++] = n[0];
      data[index++] = n[1];
      data[index++] = n[2];
      data[index++] = col[0];
      data[index++] = col[1];
      data[index++] = col[2];
      data[index++] = u;
      data[index++] = v;
      data[index++] = type;
    }
    function join(prev, ring, type) {
      for (let k = 1; k < ring.length; k++)
        for (const v of [
          prev[k - 1],
          ring[k - 1],
          ring[k],
          ring[k],
          prev[k],
          prev[k - 1],
        ])
          vertex(v[0], v[1], v[2], v[3], v[4], type);
    }
    const bark = [0.96, 0.768, 0.473],
      ivory = [0.97, 0.765, 0.482],
      gold = [1, 0.77, 0.25];
    function tube(path, steps, sides, col = bark, type = 0, twist = 0) {
      let prev, axis;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          p = spline(path, t),
          r = p[3],
          tangent = unit(sub(spline(path, t + 0.003), spline(path, t - 0.003)));
        if (!axis) axis = Math.abs(tangent[1]) < 0.9 ? up : [1, 0, 0];
        const second = unit(cross(tangent, axis));
        axis = cross(second, tangent);
        const ring = [];
        for (let j = 0; j <= sides; j++) {
          const a = (j * TAU) / sides + t * twist;
          const ridges =
            type === 0 && sides >= 8
              ? 1 +
                0.087 * cos(a * 5 - t * twist * 6) +
                0.039 * cos(a * 9 - t * twist * 8)
              : 1;
          const n = add(mul(axis, cos(a)), mul(second, sin(a)));
          ring.push([
            add(p, mul(n, r * ridges)),
            n,
            mul(col, 0.97 + (ridges - 1) * 0.87),
            j / sides,
            t,
          ]);
        }
        if (prev) join(prev, ring, type);
        prev = ring;
      }
    }
    tube(stem, 55, 26, ivory, 0, 4.5);
    for (let i = 0; i < 9; i++) {
      const phase = (i * TAU) / 9,
        path = [];
      for (let k = 0; k <= 17; k++) {
        const t = k / 17,
          center = spline(stem, t * 0.8),
          r = center[3];
        path.push([
          ...add(
            center,
            radial(phase + t * 6 + 0.31 * sin(t * 10 + phase), r * 0.86, 0),
          ),
          (0.24 + 0.07 * sin(phase * 3 + t * 8)) * r,
        ]);
      }
      tube(path, 32, 8, i % 2 ? ivory : bark, 0, 2);
      const root = [
        path[0],
        [...radial(phase + 0.22, 1.04, 0.45), 0.4],
        [...radial(phase, 1.52, 0.14), 0.24],
        [...radial(phase + 0.16, 2.1, 0.035), 0.13],
        [...radial(phase + 0.32, 2.86, -0.22), 0.017],
      ];
      tube(root, 17, 9, ivory, 0, 0.8);
    }
    function leaf(p, a, len, width, col, tilt, type = 1) {
      const side = radial(a + 1.57, width, 0),
        front = radial(a, len, tilt);
      const b = add(p, front);
      const n = unit(cross(side, front)),
        normal = n[1] < 0 ? mul(n, -1) : n;
      // UVs describe a whole leaf, with its stem on the middle of the lower edge.
      const a0 = sub(p, side),
        a1 = add(p, side),
        b0 = sub(b, side),
        b1 = add(b, side);
      const left = unit(sub(normal, mul(side, 2.7))),
        right = unit(add(normal, mul(side, 2.7)));
      vertex(a0, left, col, 0, 0, type);
      vertex(a1, right, col, 1, 0, type);
      vertex(b1, right, col, 1, 1, type);
      vertex(a0, left, col, 0, 0, type);
      vertex(b1, right, col, 1, 1, type);
      vertex(b0, left, col, 0, 1, type);
    }
    const lights = [];
    // One foliage palette. Vary the silhouette continuously around the trunk.
    function crown(origin, size, phase) {
      const angle = Math.atan2(origin[0], origin[2]);
      const height = 0.62 + 0.17 * sin(angle) + 0.08 * cos(phase * 3);
      const spread = 1 + 0.1 * cos(angle * 2) - 0.04 * sin(phase);
      const shade = range(-0.07, 0.09);
      const flower = rng() < 0.29 && origin[1] > 4;
      for (let i = 0; i < 16; i++) {
        const a = phase + i * 2.39996,
          t = Math.sqrt(i / 16),
          r = t * size * spread;
        const rise = size * (height * (1 - 0.85 * t * t) + range(-0.1, 0.1));
        const tuft = add(origin, radial(a, r, rise));
        const base = add(origin, radial(a, r * 0.58, 0.05));
        if (i % 2 === 0)
          tube(
            [
              [...origin.slice(0, 3), 0.029],
              [...base, 0.018],
              [...tuft, 0.006],
            ],
            4,
            4,
            bark,
          );
        // Neighbouring leaves share light and shadow instead of a random tint per leaf.
        const sun =
          0.44 +
          0.29 * (1 - t) +
          0.16 * cos(a - 0.9) +
          shade +
          range(-0.07, 0.07);
        for (let j = 0; j < 34; j++) {
          const phi = TAU * rng(),
            d = range(0, 0.35) * size,
            h = range(-0.15, 0.17);
          const p = add(tuft, radial(phi, d, 0.07 * size + h));
          const value = Math.min(
            1,
            Math.max(0, sun + h * 0.93 + range(-0.07, 0.07)),
          );
          const color =
            value < 0.54
              ? mix([0.032, 0.26, 0.265], [0.2, 0.63, 0.47], value / 0.54)
              : mix(
                  [0.2, 0.63, 0.47],
                  [0.78, 0.93, 0.57],
                  (value - 0.54) / 0.46,
                );
          leaf(
            p,
            phi,
            range(0.23, 0.47) * size,
            range(0.092, 0.158) * size,
            color,
            (0.19 - 0.69 * d) * size + range(-0.07, 0.11),
          );
        }
        if (flower && (i === 4 || i === 10 || i === 13)) {
          for (let j = 0; j < 5; j++) {
            const c = add(
              tuft,
              radial(j * 2.4, range(0.04, 0.29), range(0.22, 0.34)),
            );
            for (let k = 0; k < 5; k++)
              leaf(
                c,
                (k * TAU) / 5 + j,
                0.11,
                0.058,
                [1, 0.965, 0.75],
                0.06 + 0.05 * sin(k + j),
                2,
              );
          }
          lights.push([...tuft, 0.12]);
        }
      }
    }
    for (let { p, a, r } of arms) {
      tube(p, 17, 9, ivory, 0, 1.2);
      const end = p[p.length - 1];
      crown(end, 0.82 + r * 0.071, a);
      const b = spline(p, 0.55),
        end2 = add(b, radial(a + 0.83, 0.68, 0.79));
      tube(
        [
          [...b.slice(0, 3), 0.08],
          [...mix(b, end2, 0.49), 0.057],
          [...end2, 0.014],
        ],
        6,
        6,
        ivory,
      );
      crown(end2, 0.69, a);
    }
    crown([0.03, 10.08, 0.06], 1.15, 0);
    // Tapered floating island with a moss shelf and a skirt of mineral spires.
    let prev;
    for (let [height, radius, col] of [
      [0.15, 0.01, [0.22, 0.47, 0.35]],
      [0.13, 1.4, [0.32, 0.55, 0.32]],
      [0, 2.45, [0.58, 0.75, 0.33]],
      [-0.19, 3.16, [0.31, 0.54, 0.35]],
      [-0.4, 3.05, [0.27, 0.47, 0.38]],
      [-0.62, 2.62, [0.38, 0.55, 0.52]],
      [-1.1, 1.8, [0.36, 0.53, 0.56]],
      [-1.64, 0.1, [0.61, 0.78, 0.81]],
    ]) {
      const ring = [];
      for (let j = 0; j <= 85; j++) {
        let a = (j * TAU) / 85,
          r = radius * (1 + 0.04 * cos(7 * a) + 0.035 * sin(13 * a));
        ring.push([
          radial(a, r, height + 0.03 * cos(a * 11)),
          unit(radial(a, 0.5, height > -0.21 ? 1 : -0.26)),
          mul(col, range(0.86, 1.08)),
          j / 85,
          height,
        ]);
      }
      if (prev) join(prev, ring, 5);
      prev = ring;
    }
    for (let i = 0; i < 65; i++) {
      const a = i * 2.4,
        r = range(1.1, 2.69),
        p = radial(a, r, -0.38);
      const rock = range(0.13, 0.45),
        depth = range(0.14, 0.36) + (3 - r) * 0.35;
      tube(
        [
          [...p, rock],
          [...add(p, [0, -depth * 0.55, 0]), rock * 0.73],
          [...add(p, [-0.08, -depth, 0]), rock * 0.48],
        ],
        3,
        6,
        [0.42, 0.65, 0.65],
        5,
      );
    }
    for (let i = 0; i < 2100; i++) {
      const a = TAU * rng(),
        r = range(1.25, 3.06);
      const p = radial(a, r, 0.13 - 0.16 * (r - 1.3) + range(0, 0.09));
      leaf(p, a, 0.16, 0.047, [0.36, 0.68, 0.41], range(0.11, 0.28));
      if (rng() < 0.105) {
        const f = add(p, [0, 0.21, 0]),
          col = [1, 0.97, 0.8];
        for (let j = 0; j < 4; j++)
          leaf(f, a + j * 1.57, 0.073, 0.04, col, 0.055, 2);
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7 + 0.37;
      for (let k = 0; k < 10; k++) {
        const s = a + 0.008 * k,
          h = range(-2.73, -1.53);
        tube(
          [
            [...radial(s, 2.89, -0.07), 0.039],
            [...radial(s, 3.25, -0.4), 0.036],
            [...radial(s, 3.38, -1.12), 0.028],
            [...radial(s, 3.4, h), 0.002],
          ],
          7,
          3,
          [0.78, 0.958, 1],
          6,
        );
      }
    }
    return { vertices: data.subarray(0, index), lights };
  }
  return {
    scaffold,
    geometry,
    random,
    add,
    sub,
    mul,
    mix,
    dot,
    unit,
    cross,
    radial,
    spline,
  };
})();
if (typeof module !== "undefined") module.exports = Grove3D;
