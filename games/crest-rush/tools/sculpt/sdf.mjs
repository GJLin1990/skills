// 雕塑工具：用平滑布林把圓潤的形狀捏在一起，再抽成一整塊沒有接縫的網格。
// 每個零件（prim）可以帶骨頭與顏色，交界處的權重與顏色會自然過渡。
import { MeshoptSimplifier } from '../../node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js';

const { sqrt, max, min, abs, hypot, exp, floor, sin, cos } = Math;
export const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/* ------------------------------------------------------------------ 形狀 */
/** 橢球；rot = [rx, ry, rz]（XYZ 順序，弧度） */
export function ell(cx, cy, cz, rx, ry, rz, rot) {
  const R = rot && basis(rot);
  return (x, y, z) => {
    x -= cx;
    y -= cy;
    z -= cz;
    if (R) [x, y, z] = [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z];
    const a = hypot(x / rx, y / ry, z / rz);
    if (a < 1e-6) return -min(rx, ry, rz);
    const b = hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
    return (a * (a - 1)) / b;
  };
}
/** 兩端粗細不同的膠囊；sx、sz 讓截面壓扁（以線段為軸，先縮放 z） */
export function cap(a, b, r1, r2 = r1, flat = 1) {
  const [ax, ay, az] = a;
  const bx = b[0] - ax;
  const by = b[1] - ay;
  const bz = (b[2] - az) / flat;
  const l2 = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    x -= ax;
    y -= ay;
    z = (z - az) / flat;
    const t = clamp((x * bx + y * by + z * bz) / l2);
    return (hypot(x - bx * t, y - by * t, z - bz * t) - lerp(r1, r2, t)) * min(1, flat);
  };
}
/** 圓角方塊 */
export function box(cx, cy, cz, hx, hy, hz, r = 0.05, rot) {
  const R = rot && basis(rot);
  return (x, y, z) => {
    x -= cx;
    y -= cy;
    z -= cz;
    if (R) [x, y, z] = [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z];
    const qx = abs(x) - hx + r;
    const qy = abs(y) - hy + r;
    const qz = abs(z) - hz + r;
    return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r;
  };
}
/** 圓環；axis：環面法線 'x' | 'y' | 'z' */
export function torus(cx, cy, cz, R0, r, axis = 'y', squash = 1) {
  return (x, y, z) => {
    x -= cx;
    y -= cy;
    z -= cz;
    const h = axis === 'x' ? x : axis === 'y' ? y : z;
    const u = axis === 'x' ? hypot(y, z) : axis === 'y' ? hypot(x, z) : hypot(x, y);
    return (hypot(u - R0, h / squash) - r) * min(1, squash);
  };
}
/** 圓柱（圓角）；axis 為軸向，h 為半高 */
export function cyl(cx, cy, cz, R0, h, r = 0.03, axis = 'y', sx = 1) {
  return (x, y, z) => {
    x -= cx;
    y -= cy;
    z -= cz;
    const t = axis === 'x' ? x : axis === 'y' ? y : z;
    const u = axis === 'x' ? hypot(y, z / sx) : axis === 'y' ? hypot(x, z / sx) : hypot(x, y / sx);
    const a = u - R0 + r;
    const b = abs(t) - h + r;
    return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r;
  };
}
/** 沿折線的管子（r 可為函式 t→半徑） */
export function tube(pts, r) {
  const seg = [];
  for (let i = 0; i < pts.length - 1; i++) seg.push([pts[i], pts[i + 1], i / (pts.length - 1), (i + 1) / (pts.length - 1)]);
  const R = typeof r === 'function' ? r : () => r;
  return (x, y, z) => {
    let d = 1e9;
    for (const [a, b, t0, t1] of seg) {
      const bx = b[0] - a[0];
      const by = b[1] - a[1];
      const bz = b[2] - a[2];
      const t = clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz));
      d = min(d, hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - R(lerp(t0, t1, t)));
    }
    return d;
  };
}
/** 平滑曲線取樣（給 tube 用） */
export function curve(pts, n = 16) {
  const out = [];
  const P = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let k = 0; k <= n; k++) {
    const f = (k / n) * (pts.length - 1);
    const i = min(pts.length - 2, floor(f));
    const t = f - i;
    const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    out.push(
      [0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)),
    );
  }
  return out;
}
/** 2D 輪廓往 z 擠出（fn 為 2D 距離） */
export const extrude = (fn, cz, h, r = 0.04) => (x, y, z) => {
  const a = fn(x, y) + r;
  const b = abs(z - cz) - h + r;
  return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r;
};
/** 左右對稱 */
export const sym = (f) => (x, y, z) => f(abs(x), y, z);
export const inter = (...fs) => (x, y, z) => max(...fs.map((f) => f(x, y, z)));
export const minus = (a, b) => (x, y, z) => max(a(x, y, z), -b(x, y, z));
export const shell = (f, t) => (x, y, z) => abs(f(x, y, z)) - t;

function basis([a, b, c]) {
  const [ca, sa, cb, sb, cc, sc] = [cos(a), sin(a), cos(b), sin(b), cos(c), sin(c)];
  // R = Rx·Ry·Rz 的轉置（世界 → 局部）
  const m = [cb * cc, -cb * sc, sb, ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb, sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb];
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

/* ------------------------------------------------------------------ 雜訊 */
const h3 = (x, y, z) => {
  const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - floor(s);
};
export function noise(x, y, z) {
  const i = floor(x);
  const j = floor(y);
  const k = floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(x - i);
  const v = s(y - j);
  const w = s(z - k);
  const L = lerp;
  return L(L(L(h3(i, j, k), h3(i + 1, j, k), u), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w);
}

/* ------------------------------------------------------------------ 顏色 */
export const hex = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* ------------------------------------------------------------------ 合成 */
/** prims: [{ f, k, bone, c, sub, w }]；回傳總距離函式 */
export function combine(prims) {
  return (x, y, z) => {
    let d = 1e9;
    for (const p of prims) {
      const e = p.f(x, y, z);
      if (p.sub) {
        const k = p.k ?? 0.02;
        const h = max(k - abs(d + e), 0) / k;
        d = max(d, -e) + h * h * k * 0.25;
      } else {
        const k = p.k ?? 0.04;
        if (d > 1e8) d = e;
        else {
          const h = max(k - abs(d - e), 0) / k;
          d = min(d, e) - h * h * k * 0.25;
        }
      }
    }
    return d;
  };
}

/** 表面網（surface nets）＋ 牛頓投影：平滑、貼合、三角形均勻 */
export function mesh(F, lo, hi, cell) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1);
  const [nx, ny, nz] = n;
  const g = new Float32Array(nx * ny * nz).fill(1);
  const id = (i, j, k) => (k * ny + j) * nx + i;
  // 先粗看一遍，離表面遠的整塊跳過
  const B = 5;
  for (let k = 0; k < nz; k += B)
    for (let j = 0; j < ny; j += B)
      for (let i = 0; i < nx; i += B) {
        const h = (B * cell) / 2;
        const d = F(lo[0] + i * cell + h, lo[1] + j * cell + h, lo[2] + k * cell + h);
        const skip = abs(d) > h * 1.75 * 1.6 + 0.02;
        for (let c = k; c < min(nz, k + B); c++) for (let b = j; b < min(ny, j + B); b++) for (let a = i; a < min(nx, i + B); a++) g[id(a, b, c)] = skip ? d : F(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
      }
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let s = 0;
        const v = [];
        for (let c = 0; c < 8; c++) {
          const d = g[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
          v.push(d);
          if (d < 0) s++;
        }
        if (s === 0 || s === 8) continue;
        let [px, py, pz, m] = [0, 0, 0, 0];
        for (let a = 0; a < 8; a++)
          for (const bit of [1, 2, 4]) {
            if (a & bit) continue;
            const b = a | bit;
            if (v[a] < 0 === v[b] < 0) continue;
            const t = v[a] / (v[a] - v[b]);
            px += (a & 1) + (bit === 1 ? t : 0);
            py += ((a >> 1) & 1) + (bit === 2 ? t : 0);
            pz += (a >> 2) + (bit === 4 ? t : 0);
            m++;
          }
        vid[id(i, j, k)] = pos.length / 3;
        pos.push(lo[0] + (i + px / m) * cell, lo[1] + (j + py / m) * cell, lo[2] + (k + pz / m) * cell);
      }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const d = g[id(i, j, k)] < 0;
        if (d !== g[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !d);
        if (d !== g[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !d);
        if (d !== g[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !d);
      }
  const P = Float32Array.from(pos);
  const N = new Float32Array(P.length);
  const G = [0, 0, 0];
  for (let i = 0; i < P.length; i += 3) {
    let [x, y, z] = [P[i], P[i + 1], P[i + 2]];
    for (let it = 0; it < 4; it++) {
      const d = F(x, y, z);
      grad(F, x, y, z, G);
      const s = clamp(d, -cell * 0.6, cell * 0.6);
      x -= G[0] * s;
      y -= G[1] * s;
      z -= G[2] * s;
    }
    grad(F, x, y, z, G);
    P.set([x, y, z], i);
    N.set(G, i);
  }
  return { pos: P, nor: N, idx: Uint32Array.from(idx) };
}
function grad(F, x, y, z, o) {
  const e = 0.0025;
  const gx = F(x + e, y, z) - F(x - e, y, z);
  const gy = F(x, y + e, z) - F(x, y - e, z);
  const gz = F(x, y, z + e) - F(x, y, z - e);
  const l = hypot(gx, gy, gz) || 1;
  o[0] = gx / l;
  o[1] = gy / l;
  o[2] = gz / l;
}

/** 凹處自然變暗 */
export function occlusion(F, x, y, z, nx, ny, nz, reach = 0.16) {
  let o = 0;
  let w = 1;
  for (let i = 1; i <= 5; i++) {
    const h = (reach * i) / 5;
    o += w * max(0, h - F(x + nx * h, y + ny * h, z + nz * h));
    w *= 0.72;
  }
  return clamp(1 - (o / reach) * 0.62);
}

/** 骨頭權重：離哪根骨頭的零件近就跟誰，交界處平滑混合 */
export function weigh(prims, bones, x, y, z, soft) {
  const d = new Array(bones.length).fill(1e9);
  for (const p of prims) {
    if (p.sub || !p.bone) continue;
    const b = Array.isArray(p.bone) ? p.bone[x >= 0 ? 0 : 1] : p.bone;
    const i = bones.indexOf(b);
    d[i] = min(d[i], p.f(x, y, z));
  }
  const m = min(...d);
  let w = d.map((v) => exp(-(v - m) / soft));
  const top = w.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 4);
  const s = top.reduce((a, [v]) => a + v, 0);
  return top.map(([v, i]) => [i, v / s]);
}

/** 零件顏色：交界寬度 soft */
export function paint(prims, x, y, z, soft = 0.008) {
  let m = 1e9;
  const l = [];
  for (const p of prims) {
    if (!p.c) continue;
    const d = p.sub ? abs(p.f(x, y, z)) - 0.004 : p.f(x, y, z);
    l.push([d, p.c]);
    m = min(m, d);
  }
  let r = [0, 0, 0];
  let s = 0;
  for (const [d, c] of l) {
    const w = exp(-(d - m) / soft);
    if (w < 0.002) continue;
    s += w;
    r = [r[0] + c[0] * w, r[1] + c[1] * w, r[2] + c[2] * w];
  }
  return [r[0] / s, r[1] / s, r[2] / s];
}

/** 減面：保留顏色與輪廓 */
export async function simplify(m, attrs, stride, weights, tris, abs = 0) {
  await MeshoptSimplifier.ready;
  const want = Math.min(m.idx.length, Math.floor(tris) * 3);
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(m.idx, m.pos, 3, attrs, stride, weights, null, want, abs || 0.05, abs ? ['ErrorAbsolute'] : []);
  // 重新編號
  const map = new Int32Array(m.pos.length / 3).fill(-1);
  const keep = [];
  const out = new Uint32Array(idx.length);
  idx.forEach((v, i) => {
    if (map[v] < 0) {
      map[v] = keep.length;
      keep.push(v);
    }
    out[i] = map[v];
  });
  return { idx: out, keep };
}
