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

/** 可拼接的水面細波：RG 與 BA 是兩組不同方向的斜率 */
export function makeRippleTexture() {
  const rnd = mulberry(5);
  const set = (n, lo, hi, dir, spread) => {
    const list = [];
    for (let i = 0; i < n; i++) {
      const f = lo + (hi - lo) * rnd() ** 1.4;
      const a = dir + (rnd() - 0.5) * spread;
      const kx = Math.round(Math.cos(a) * f);
      const ky = Math.round(Math.sin(a) * f);
      if (!kx && !ky) continue;
      const k = Math.hypot(kx, ky);
      list.push([kx, ky, rnd() * 6.283, 1 / k ** 1.15, k]);
    }
    return list;
  };
  const A = set(26, 2, 17, 0.5, 2.6);
  const B = set(26, 3, 22, 1.9, 3.2);
  const sinT = new Float32Array(N);
  for (let i = 0; i < N; i++) sinT[i] = Math.sin((i / N) * Math.PI * 2);
  const out = new Float32Array(N * N * 4);
  const m = [0, 0, 0, 0];
  [A, B].forEach((S, ch) => {
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let sx = 0;
        let sy = 0;
        for (const [kx, ky, ph, a] of S) {
          const idx = ((kx * x + ky * y + ph * 40.7) | 0) & (N - 1);
          const c = sinT[idx] * a;
          sx += c * kx;
          sy += c * ky;
        }
        const i = (y * N + x) * 4 + ch * 2;
        out[i] = sx;
        out[i + 1] = sy;
        m[ch] = Math.max(m[ch], Math.abs(sx), Math.abs(sy));
      }
  });
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < d.length; i++) d[i] = 127.5 + (out[i] / m[(i & 3) >> 1]) * 127;
  return tex(d);
}

/** 海圖：R 浪高倍率　G 水深　B 離岸距離　A 日照高度（低於此高度就在陰影裡） */
export function makeSeaTexture(sea, columns, sunDir) {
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
      data[o + 2] = h(sea.shore[id]);
      data[o + 3] = h(s);
    }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
