// 程序生成的可拼接貼圖：不需要下載任何圖檔
import * as THREE from 'three';
import { mulberry } from '../sim/world.js';

const N = 256;

function tex(data, srgb = false) {
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function valueNoise(rnd, cells) {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  return (x, y) => {
    const fx = (x / N) * cells;
    const fy = (y / N) * cells;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    let u = fx - i;
    let v = fy - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const a = g[(j % cells) * cells + (i % cells)];
    const b = g[(j % cells) * cells + ((i + 1) % cells)];
    const c = g[((j + 1) % cells) * cells + (i % cells)];
    const d = g[((j + 1) % cells) * cells + ((i + 1) % cells)];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
}

function worley(rnd, cells) {
  const px = new Float32Array(cells * cells);
  const py = new Float32Array(cells * cells);
  for (let i = 0; i < px.length; i++) {
    px[i] = rnd();
    py[i] = rnd();
  }
  return (x, y) => {
    const fx = (x / N) * cells;
    const fy = (y / N) * cells;
    const ci = Math.floor(fx);
    const cj = Math.floor(fy);
    let f1 = 9;
    let f2 = 9;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const i = (ci + di + cells) % cells;
        const j = (cj + dj + cells) % cells;
        const dx = ci + di + px[j * cells + i] - fx;
        const dy = cj + dj + py[j * cells + i] - fy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) f2 = d;
      }
    return f2 - f1;
  };
}

/** R: 雲用 fbm　G: 泡沫網紋（蕾絲狀）　B: 細 fbm　A: 焦散紋 */
export function makeNoiseTexture() {
  const rnd = mulberry(21);
  const oct = [4, 8, 16, 32, 64].map((c) => valueNoise(rnd, c));
  const fine = [16, 32, 64, 128].map((c) => valueNoise(rnd, c));
  const w1 = worley(rnd, 9);
  const w2 = worley(rnd, 23);
  const w3 = worley(rnd, 6);
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let f = 0;
      let a = 0.5;
      for (const o of oct) {
        f += o(x, y) * a;
        a *= 0.5;
      }
      let g = 0;
      a = 0.5;
      for (const o of fine) {
        g += o(x, y) * a;
        a *= 0.5;
      }
      const wx = x + (oct[2](x, y) - 0.5) * 14;
      const wy = y + (oct[3](x, y) - 0.5) * 14;
      const mx = ((wx % N) + N) % N;
      const my = ((wy % N) + N) % N;
      const lace = Math.max(0, 1 - w1(mx, my) * 2.1) * 0.62 + Math.max(0, 1 - w2(mx, my) * 1.9) * 0.38;
      const caus = Math.pow(Math.max(0, 1 - w3(mx, my) * 1.7), 3);
      const i = (y * N + x) * 4;
      d[i] = Math.min(255, f * 262);
      d[i + 1] = Math.min(255, lace * 255);
      d[i + 2] = Math.min(255, g * 268);
      d[i + 3] = Math.min(255, caus * 255);
    }
  return tex(d);
}

/* ------------------------------------------------------------ 近看的細紋 */
const F = 512;
/** R 草葉　G 岩石（層理、裂縫）　B 纖維（木紋、茅草，沿著 v 走）　A 樹葉。平均都在 0.5 左右，可以直接拿來乘 */
export function fineData() {
  const rnd = mulberry(77);
  const d = new Uint8Array(F * F * 4);
  const W = F - 1;
  const set = (x, y, c, v, k = 1) => { const i = ((y & W) * F + (x & W)) * 4 + c; d[i] += (Math.max(0, Math.min(255, v * 255)) - d[i]) * k; };
  for (let i = 0; i < F * F; i++) { d[i * 4] = 62; d[i * 4 + 2] = 110; d[i * 4 + 3] = 34; }
  // 草：一根一根疊上去，根暗尖亮，越後面畫的越上層
  for (let b = 0; b < 8200; b++) {
    const a = rnd() * 6.283, l = 16 + rnd() * 30, bend = (rnd() - 0.5) * 1.5, w = 1.1 + rnd() * 1.5;
    const tone = (0.72 + 0.5 * rnd()) * (0.66 + 0.34 * (b / 8200));
    let x = rnd() * F, y = rnd() * F;
    for (let t = 0; t < l; t++) {
      const f = t / l, g = a + bend * f, c = Math.cos(g), q = Math.sin(g), r = w * (1 - f * 0.8);
      x += c; y += q;
      for (let e = -r; e <= r; e += 0.7) set(Math.round(x - q * e), Math.round(y + c * e), 0, tone * (0.24 + 0.66 * f) * (e > 0 ? 1.1 : 0.86), 0.85);
    }
  }
  // 纖維：長長短短的細條，有深有淺
  for (let b = 0; b < 5200; b++) {
    const x0 = rnd() * F, y0 = rnd() * F, l = 50 + rnd() ** 2 * 300, w = 0.6 + rnd() * 2.1, tone = 0.24 + rnd() * 0.58, sway = (rnd() - 0.5) * 5;
    for (let t = 0; t < l; t++) {
      const f = t / l, x = x0 + sway * f + Math.sin(t * 0.03 + b) * 0.8;
      for (let e = -w; e <= w; e++) set(Math.round(x + e), Math.round(y0 + t), 2, tone * (1 - 0.3 * Math.max(0, e / w)) , 0.7 * Math.min(1, f * 8, (1 - f) * 8));
    }
  }
  // 樹葉：一片一片的橢圓，中間有葉脈，底下暗、上面亮
  for (let b = 0; b < 3600; b++) {
    const a = rnd() * 6.283, c = Math.cos(a), q = Math.sin(a), l = 13 + rnd() * 12, w = l * (0.34 + rnd() * 0.12), k = b / 3600;
    const tone = (0.34 + 0.52 * k) * (0.78 + 0.44 * rnd()), x = rnd() * F, y = rnd() * F;
    for (let u = -l; u <= l; u += 0.8) {
      const r = w * (1 - (u / l) ** 2) * (1 - 0.25 * (u / l));
      for (let v = -r; v <= r; v += 0.8) {
        const rim = Math.abs(v) > r - 1.3 || l - Math.abs(u) < 1.5 ? 0.66 : 1;
        set(Math.round(x + c * u - q * v), Math.round(y + q * u + c * v), 3, tone * rim * (Math.abs(v) < 0.8 ? 1.22 : 1) * (v > 0 ? 1.08 : 0.9) * (0.86 + 0.2 * (u / l)), 0.9);
      }
    }
  }
  // 岩石：扭曲的層理＋細小的凹凸＋裂縫，再照著高低差打一點光
  const sc = N / F;
  const nz = [4, 9, 21, 46, 97].map((c) => valueNoise(rnd, c));
  const line = (cells) => { const g = Array.from({ length: cells }, () => rnd()); return (t) => { const f = (((t / F) * cells) % cells + cells) % cells, i = f | 0; let u = f - i; u = u * u * (3 - 2 * u); return g[i] * (1 - u) + g[(i + 1) % cells] * u; }; };
  const L1 = line(17), L2 = line(43), L3 = line(110);
  const cr = worley(rnd, 7);
  const h = new Float32Array(F * F);
  const mod = (v) => ((v % N) + N) % N;
  for (let y = 0; y < F; y++)
    for (let x = 0; x < F; x++) {
      const X = x * sc, Y = y * sc;
      const n0 = nz[0](X, Y), n1 = nz[1](X, Y), n2 = nz[2](X, Y);
      const t = y + 78 * (n0 - 0.5) + 26 * (n1 - 0.5) + 6 * (n2 - 0.5);
      const e = cr(mod(X + 20 * (n1 - 0.5)), mod(Y * 1 + 34 * (n0 - 0.5)));
      h[y * F + x] = 0.42 * L1(t) + 0.30 * L2(t) + 0.13 * L3(t) + 0.14 * nz[3](X, Y) + 0.09 * nz[4](X, Y) - 0.30 * Math.max(0, 1 - e * 11) * Math.max(0, Math.min(1, (n1 - 0.5) * 5));
    }
  for (let y = 0; y < F; y++)
    for (let x = 0; x < F; x++) {
      const v = h[y * F + x];
      const s = (v - h[((y + 2) & W) * F + ((x + 1) & W)]) * 1.9 + (v - h[((y + 7) & W) * F + ((x + 3) & W)]) * 0.5;
      d[(y * F + x) * 4 + 1] = Math.max(0, Math.min(255, (0.22 + 0.52 * v + s) * 255));
    }
  return d;
}

export const makeFineTexture = (level = 2) => {
  const t = new THREE.DataTexture(fineData(), F, F, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = [2, 6, 8][level];
  t.needsUpdate = true;
  return t;
};

/** 海圖：R 浪高倍率　G 水深　B 離岸距離　A 日照高度（低於此高度就在陰影裡） */
export function makeSeaTexture(sea, columns, sunDir, stacks = []) {
  const n = sea.n;
  const H = new Float32Array(sea.height);
  const cell = sea.cell;
  const half = ((n - 1) * cell) / 2;
  for (const [x, z, r, , top] of columns) {
    const i0 = Math.round((x + half) / cell);
    const j0 = Math.round((z + half) / cell);
    if (i0 < 0 || j0 < 0 || i0 >= n || j0 >= n) continue;
    const id = j0 * n + i0;
    H[id] = Math.max(H[id], top);
  }
  // 海蝕柱：讓周圍也有拍岸的白浪和影子
  const shore = Float32Array.from(sea.shore);
  for (const k of stacks) {
    const n0 = Math.ceil(26 / cell);
    const ci = Math.round((k.x + half) / cell);
    const cj = Math.round((k.z + half) / cell);
    for (let j = Math.max(0, cj - n0); j <= Math.min(n - 1, cj + n0); j++)
      for (let i = Math.max(0, ci - n0); i <= Math.min(n - 1, ci + n0); i++) {
        const d = Math.hypot(i * cell - half - k.x, j * cell - half - k.z) - k.r;
        const id = j * n + i;
        shore[id] = Math.min(shore[id], d);
        if (d < 0) H[id] = Math.max(H[id], k.top * 0.8);
      }
  }
  const l = Math.hypot(sunDir.x, sunDir.z);
  const dx = sunDir.x / l;
  const dz = sunDir.z / l;
  const tan = Math.max(0.05, sunDir.y / l);
  const reach = Math.min(230, 26 / tan);
  const data = new Uint16Array(n * n * 4);
  const h = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const id = j * n + i;
      let s = -20;
      for (let d = 1.6; d < reach; d += d < 24 ? 1 : 2) {
        const fi = i + dx * d;
        const fj = j + dz * d;
        const ii = fi | 0;
        const jj = fj | 0;
        if (ii < 0 || jj < 0 || ii >= n - 1 || jj >= n - 1) break;
        const u = fi - ii;
        const v = fj - jj;
        const k = jj * n + ii;
        const hh = (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + n] * (1 - u) + H[k + n + 1] * u) * v;
        const e = hh - d * cell * tan;
        if (e > s) s = e;
      }
      const o = id * 4;
      data[o] = h(sea.amp[id]);
      data[o + 1] = h(Math.max(-1, -sea.height[id]));
      data[o + 2] = h(shore[id]);
      data[o + 3] = h(s);
    }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
