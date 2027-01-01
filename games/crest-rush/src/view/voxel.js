// 像素地圖的積木：給一個「這一格是什麼顏色」的函式，就疊出一個方塊模型。相鄰同色的面會合併，角落自動變暗，看起來才厚實。
import * as THREE from 'three';
import { register } from './solid.js';

const PIX = 22 / 255; // solid.js 裡像素細紋的代號
const AO = [1, 0.8, 0.66, 0.54];
const lin = new Map();
const rgb = (h) => { let c = lin.get(h); if (!c) { const k = new THREE.Color(h); lin.set(h, (c = [k.r, k.g, k.b])); } return c; };
export const rnd3 = (x, y, z = 0) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };

/**
 * at(x, y, z)：空的回傳 null，不然是顏色，或 [顏色, 發光, 染色（0.5 = 吃每一個自己的顏色）]
 * u 一格幾公尺；ox、oz 原點放在哪（0.5 = 正中間），oy 往下移幾格；ao 角落要不要變暗
 */
export function vox([W, H, D], at, { u = 0.25, ox = 0.5, oz = 0.5, oy = 0, ao = true, rough = 0.78 } = {}) {
  const mats = [];
  const keys = new Map();
  const g = new Uint16Array((W + 2) * (H + 2) * (D + 2));
  const [sx, sy] = [W + 2, (W + 2) * (D + 2)];
  const id = (x, y, z) => (y + 1) * sy + (z + 1) * sx + x + 1;
  for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const c = at(x, y, z);
    if (!c) continue;
    const k = Array.isArray(c) ? c.join() : c;
    let m = keys.get(k);
    if (!m) { mats.push(Array.isArray(c) ? c : [c, 0, 0]); keys.set(k, (m = mats.length)); }
    g[id(x, y, z)] = m;
  }
  const pos = [], nor = [], col = [], surf = [], idx = [];
  const dims = [W, H, D];
  const off = [-W * ox, -oy, -D * oz];
  const q = [0, 0, 0];
  const solid = (a, i, b, j, c, k) => { q[a] = i; q[b] = j; q[c] = k; return g[id(q[0], q[1], q[2])]; };
  for (let a = 0; a < 3; a++) {
    const [b, c] = [(a + 1) % 3, (a + 2) % 3];
    const [B, C] = [dims[b], dims[c]];
    const mask = new Int32Array(B * C);
    for (const s of [1, -1])
      for (let i = 0; i < dims[a]; i++) {
        let any = false;
        for (let k = 0; k < C; k++) for (let j = 0; j < B; j++) {
          const m = solid(a, i, b, j, c, k);
          if (!m || solid(a, i + s, b, j, c, k) || (a === 1 && s < 0 && i === 0)) { mask[k * B + j] = 0; continue; } // 貼地的底面看不到
          let o = 0;
          if (ao) {
            const e = (dj, dk) => (solid(a, i + s, b, j + dj, c, k + dk) ? 1 : 0);
            const [l, r, d, t] = [e(-1, 0), e(1, 0), e(0, -1), e(0, 1)];
            const n = (p, v, w) => (p && v ? 3 : p + v + w);
            o = n(l, d, e(-1, -1)) | (n(r, d, e(1, -1)) << 2) | (n(r, t, e(1, 1)) << 4) | (n(l, t, e(-1, 1)) << 6);
          }
          mask[k * B + j] = (m << 8) | o;
          any = true;
        }
        if (!any) continue;
        for (let k = 0; k < C; k++) for (let j = 0; j < B; ) {
          const v = mask[k * B + j];
          if (!v) { j++; continue; }
          const o = v & 255;
          const flat = o === 0 || o === 0x55 || o === 0xaa || o === 0xff; // 四個角一樣暗才能合併
          let w = 1, h = 1;
          // 只有一個方向有明暗變化的，順著沒變的方向也能合併
          const alongJ = flat || ((o & 3) === ((o >> 2) & 3) && ((o >> 4) & 3) === ((o >> 6) & 3));
          const alongK = flat || ((o & 3) === ((o >> 6) & 3) && ((o >> 2) & 3) === ((o >> 4) & 3));
          if (alongJ) while (j + w < B && mask[k * B + j + w] === v) w++;
          if (alongK && (w === 1 || flat)) scan: while (k + h < C) { for (let t = 0; t < w; t++) if (mask[(k + h) * B + j + t] !== v) break scan; h++; }
          for (let y = 0; y < h; y++) for (let t = 0; t < w; t++) mask[(k + y) * B + j + t] = 0;
          const n0 = pos.length / 3;
          const [hex, glow = 0, tint = 0] = mats[(v >> 8) - 1];
          const base = rgb(hex);
          for (const [cj, ck, sh] of [[0, 0, o & 3], [w, 0, (o >> 2) & 3], [w, h, (o >> 4) & 3], [0, h, (o >> 6) & 3]]) {
            q[a] = i + (s > 0 ? 1 : 0); q[b] = j + cj; q[c] = k + ck;
            pos.push((q[0] + off[0]) * u, (q[1] + off[1]) * u, (q[2] + off[2]) * u);
            nor.push(a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0);
            const f = glow ? 1 : AO[sh];
            col.push(base[0] * f, base[1] * f, base[2] * f);
            surf.push(rough, PIX, glow / 8, tint);
          }
          const turn = (o & 3) + ((o >> 4) & 3) > ((o >> 2) & 3) + ((o >> 6) & 3); // 對角線挑亮的那一條，明暗才順
          const t = turn ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
          if (s > 0) for (const e of t) idx.push(n0 + e);
          else for (let e = 0; e < 6; e += 3) idx.push(n0 + t[e], n0 + t[e + 2], n0 + t[e + 1]);
          j += w;
        }
      }
  }
  const geo = new THREE.BufferGeometry();
  const f = (arr, k) => new THREE.Float32BufferAttribute(arr, k);
  geo.setAttribute('position', f(pos, 3)).setAttribute('normal', f(nor, 3)).setAttribute('color', f(col, 3)).setAttribute('surf', f(surf, 4));
  geo.setIndex(idx);
  return geo;
}

/** 三級精緻度：近看有明暗、中景合併、遠景把兩格併成一格 */
function model3(name, dims, at, o = {}) {
  register(name, vox(dims, at, o));
  if (o.one) return;
  register(`${name}~1`, vox(dims, at, { ...o, ao: false }));
  const half = dims.map((d) => Math.ceil(d / 2));
  const big = (x, y, z) => {
    let best = null, n = 0;
    for (let i = 0; i < 8; i++) { const c = at(x * 2 + (i & 1), y * 2 + ((i >> 1) & 1), z * 2 + (i >> 2)); if (c) { n++; if (!best || Array.isArray(c)) best = c; } }
    return n >= (o.keep ?? 3) ? best : null;
  };
  register(`${name}~2`, vox(half, big, { ...o, u: (o.u ?? 0.25) * 2, ao: false, oy: (o.oy ?? 0) / 2, ox: (o.ox ?? 0.5) * (dims[0] / 2 / half[0]), oz: (o.oz ?? 0.5) * (dims[2] / 2 / half[2]) }));
}

const T = (c, glow = 0) => [c, glow, 0.5]; // 染色的格子
const { abs, max, min, hypot, floor } = Math;
/** 切掉尖角的方形，像素圖裡的「圓」 */
const round = (x, z, r, k = 1.55) => max(abs(x), abs(z)) <= r && abs(x) + abs(z) <= r * k;
const leaf = (x, y, z, lo = 0.25) => { const r = rnd3(x, y, z); return T(r < lo ? '#d2d2d2' : r > 0.86 ? '#ffffff' : '#ececec'); };
const TRUNK = ['#5a3626', '#6b4230'];
const bark = (x, y, z) => TRUNK[rnd3(x, floor(y / 2), z) > 0.5 ? 1 : 0];

let done = false;
export function voxels() {
  if (done) return;
  done = true;
  /* ---------------------------------------------- 草原 */
  model3('pxTree', [13, 17, 13], (x, y, z) => {
    const [a, b] = [x - 6, z - 6];
    if (y < 7 && abs(a) <= 1 && abs(b) <= 1 && abs(a) + abs(b) < 2 - (y > 1 ? 0 : -1)) return bark(x, y, z);
    const r = [4, 5.5, 6, 6, 6, 5.5, 5, 4, 3, 1.5][y - 6];
    return r && round(a, b, r, 1.5) ? leaf(x, y, z) : null;
  }, { u: 0.52 });
  model3('pxTree2', [11, 21, 11], (x, y, z) => {
    const [a, b] = [x - 5, z - 5];
    if (y < 5 && abs(a) + abs(b) < 2) return bark(x, y, z);
    if (y < 4) return null;
    const k = (y - 4) % 5;
    const t = floor((y - 4) / 5);
    const r = 5 - t * 1.25 - k * 0.72;
    return r >= 0 && round(a, b, r, 1.6) ? leaf(x, y, z, k === 0 ? 0.9 : 0.2) : null;
  }, { u: 0.52 });
  model3('pxBush', [7, 4, 7], (x, y, z) => (round(x - 3, z - 3, [3, 3, 2.5, 1.5][y], 1.5) ? leaf(x, y, z) : null), { u: 0.36 });
  model3('pxFlower', [5, 6, 5], (x, y, z) => {
    const [a, b] = [x - 2, z - 2];
    if (y < 3) return a === 0 && b === 0 ? '#3c9a4a' : y === 1 && abs(a) + abs(b) === 1 && a ? '#55b85a' : null;
    if (y === 4 && !a && !b) return '#ffe27a';
    return y === 3 && abs(a) + abs(b) <= 1 ? (a || b ? T('#ffffff') : '#ffd24a') : null;
  }, { u: 0.14, one: true });
  model3('pxRock', [8, 5, 7], (x, y, z) => (round(x - 3.5, z - 3, [3.6, 3.6, 3, 2, 1][y], 1.5) ? ['#8d8aa6', '#9f9cb8', '#7b7896'][floor(rnd3(x, y, z) * 3)] : null), { u: 0.34 });
  /* ---------------------------------------------- 雲、浮島 */
  const cloud = (name, balls, W, D) => model3(name, [W, 5, D], (x, y, z) => (balls.some(([a, b, r]) => round(x - a, z - b, r - [0.6, 0, 0, 1, 2][y], 1.6)) ? (y === 0 ? '#d9e4ff' : y === 1 ? '#f0f4ff' : '#ffffff') : null), { u: 2.1 });
  cloud('pxCloudA', [[5, 4, 4], [10, 5, 4.4], [15, 4, 3.4]], 20, 11);
  cloud('pxCloudB', [[4, 4, 3.4], [9, 4, 4]], 14, 9);
  model3('pxIsle', [19, 26, 19], (x, y, z) => {
    const [a, b] = [x - 9, z - 9];
    if (y < 12) { const r = [1, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7, 8, 8.5, 9, 9][y] - (rnd3(x, 1, z) > 0.8 && y < 9 ? 1 : 0); return round(a, b, r, 1.5) ? (y > 10 ? (rnd3(x, y, z) > 0.3 ? '#62d06c' : '#4dbb62') : y === 10 && rnd3(x, 7, z) > 0.45 ? '#4dbb62' : ['#8a5470', '#79475f', '#9b6480'][floor(rnd3(x >> 1, y, z >> 1) * 3)]) : null; }
    const [c, d] = [x - 7, z - 8];
    if (y < 17) return abs(c) < 1 && abs(d) < 1 ? bark(x, y, z) : null;
    const r = [3, 4, 4, 4, 3.4, 2.4, 1.4][y - 17];
    return r && round(c, d, r, 1.5) ? T(rnd3(x, y, z) > 0.3 ? '#ffffff' : '#dcdcdc') : null;
  }, { u: 1, oy: 11 });
  // 關卡的門：兩根積木柱子，中間一塊看板（字另外貼）
  const gate = (name, main, light, trim) => model3(name, [66, 24, 5], (x, y, z) => {
    const e = min(x, 65 - x);
    if (e < 4) return y > 21 ? null : y === 21 || y === 0 ? trim : (floor(y / 3) + floor(e / 2)) % 2 ? main : light;
    if (y >= 15 && y < 21) return z === 0 || z === 4 ? (y === 15 || y === 20 ? trim : '#1f1a38') : main;
    if (y >= 21 && y < 23 && z > 0 && z < 4) return (x + 1) % 6 < 3 ? trim : null;
    return null;
  }, { u: 0.45, keep: 2 });
  gate('pxGate', '#4fb04e', '#7cd06a', '#ffe27a');
  gate('pxGate2', '#6a3a56', '#8a4f66', '#ff9a4a');
  /* ---------------------------------------------- 觀眾：方塊小動物 */
  const fan = (name, skin, belly, extra) => model3(name, [9, 15, 7], (x, y, z) => {
    const a = x - 4;
    const e = extra(a, y, z, abs(a));
    if (e !== undefined) return e;
    if (y < 1) return abs(a) === 2 && z > 1 && z < 6 ? belly : null;
    if (y < 5) return abs(a) < 3 && z > 1 && z < 6 ? (z === 5 && abs(a) < 2 && y < 4 ? belly : skin) : abs(a) === 3 && z === 3 && y > 2 ? skin : null;
    if (y < 11) {
      if (abs(a) > 3 || z < 1 || (abs(a) === 3 && (y === 5 || y === 10))) return abs(a) === 4 && y > 4 && y < 8 && z === 3 ? skin : null;
      if (z === 6) { if (abs(a) === 2 && (y === 8 || y === 7)) return '#2a1c2c'; if (abs(a) === 3 && y === 6) return '#ff9fb4'; return y > 5 && y < 10 ? skin : null; }
      return skin;
    }
    return null;
  }, { u: 0.135, one: true });
  fan('pxRabbit', '#fff6f2', '#ffe0e8', (a, y, z, m) => (y > 10 ? (m === 2 && z === 3 && y < 15 ? '#fff6f2' : m === 2 && z === 4 && y < 14 ? '#ffb4c6' : null) : y === 7 && !a && z === 6 ? '#ff8fa8' : undefined));
  fan('pxFrog', '#74cf5c', '#eaf7c4', (a, y, z, m) => (y > 10 ? (m === 2 && z > 2 && z < 6 && y < 13 ? (z === 5 && y === 11 ? '#2a1c2c' : '#8fe074') : null) : z === 6 && m === 2 && (y === 7 || y === 8) ? '#74cf5c' : undefined));
  fan('pxChick', '#ffd84e', '#fff0a8', (a, y, z, m) => (y > 10 ? (!m && z === 3 && y < 13 ? '#ff9a3c' : null) : y === 7 && m < 1 && z === 6 ? '#ff8f2e' : undefined));
  fan('pxPig', '#ffaec2', '#ffd0dc', (a, y, z, m) => (y > 10 ? (m === 3 && z === 3 && y < 12 ? '#ff97b0' : null) : z === 6 && m < 2 && (y === 7 || y === 6) ? (m && y === 7 ? '#c65a7a' : '#ff8fae') : undefined));
  /* ---------------------------------------------- 迷宮、魔王城 */
  const STONE = ['#6d6a92', '#7b78a2', '#625f86'];
  const brick = (a, y, k = 4) => (y % 3 === 0 || (a + (floor(y / 3) % 2) * (k / 2)) % k === 0 ? '#4b4870' : STONE[floor(rnd3(floor((a + (floor(y / 3) % 2) * (k / 2)) / k), floor(y / 3)) * 3)]);
  model3('pxTower', [11, 32, 11], (x, y, z) => {
    const [a, b] = [x - 5, z - 5];
    const r = y > 20 && y < 24 ? 5 : 4;
    if (y < 24) { if (!round(a, b, r, 1.6) || round(a, b, r - 1, 1.6)) return null; if (y === 23 && (x + z) % 2) return null; if (y > 11 && y < 16 && (abs(a) < 1 || abs(b) < 1) && r === 4) return ['#ffcf6a', 1.5, 0]; return y === 21 ? '#8f8cb8' : brick(abs(a) === r ? z : x, y); }
    const k = 4 - (y - 24) * 0.55;
    return k >= 0 && round(a, b, k, 1.6) ? ((y % 2) ? '#c23a5e' : '#d94b6c') : null;
  }, { u: 0.92 });
  model3('pxWall', [14, 12, 4], (x, y, z) => (y === 11 && x % 4 > 1 ? null : z === 0 || z === 3 || y > 9 ? brick(x, y) : null), { u: 0.92 });
  model3('pxTorch', [3, 8, 3], (x, y, z) => { const c = x === 1 && z === 1; return y < 4 ? (c ? '#6b4230' : null) : y === 4 ? '#3a3260' : y < 7 && (c || y === 5) ? [y === 5 ? '#ff8a2e' : '#ffe07a', 3, 0] : null; }, { u: 0.2, one: true });
  // 晚上路邊的大火把：石頭腳、木柱、金箍、鐵盆；火焰另外一塊，才能自己晃
  model3('pxBrazier', [7, 17, 7], (x, y, z) => {
    const r = Math.max(abs(x - 3), abs(z - 3));
    if (y < 2) return r < 3 - y ? '#6a6484' : null;
    if (y < 12) return r < 2 && !(r === 1 && abs(x - 3) === abs(z - 3)) ? (y === 4 || y === 10 ? '#ffc843' : rnd3(x, y >> 1, z) > 0.6 ? '#4a2c1a' : '#5a3722') : null;
    if (y === 12) return r < 2 ? '#3a3352' : null;
    if (y === 13) return r < 3 ? '#3a3352' : null;
    return r === 3 && !(abs(x - 3) === 3 && abs(z - 3) === 3) ? (y === 16 ? '#ffc843' : y === 14 || (x + z) % 2 ? '#4a4266' : ['#ff8a2e', 1.2, 0]) : y === 14 ? ['#ff6a1e', 1.4, 0] : null;
  }, { u: 0.2 });
  const FL = [2.5, 3.1, 3.2, 3.0, 2.6, 2.3, 1.9, 1.5, 1.1, 0.7, 0.5];
  model3('pxBlaze', [7, 11, 7], (x, y, z) => {
    const r = FL[y];
    if (!round(x - 3 - (y > 7 ? 0.6 : 0), z - 3 + (y > 5 ? 0.4 : 0), r, 1.35)) return null;
    const k = y / 10 + (rnd3(x, y, z) - 0.5) * 0.3;
    return [k < 0.24 ? '#ffd868' : k < 0.5 ? '#ffc043' : k < 0.78 ? '#ff8f2a' : '#ff5a22', 0.95, 0];
  }, { u: 0.25 });
  model3('pxGem', [7, 11, 7], (x, y, z) => { const r = [1, 2, 3, 3, 3, 3, 3, 2, 2, 1, 0][y]; return round(x - 3, z - 3, r, 1.35) ? T(rnd3(x, y >> 1, z) > 0.5 ? '#ffffff' : '#c6c6c6', 1.1) : null; }, { u: 0.22 });
  model3('pxChest', [10, 8, 7], (x, y, z) => (y === 4 || x === 0 || x === 9 ? '#ffc843' : (x === 4 || x === 5) && z === 6 && y > 2 && y < 6 ? '#ffe9a0' : y === 7 && (z === 0 || z === 6) ? null : '#a3593a'), { u: 0.24 });
  /* ---------------------------------------------- 草原的小東西 */
  const ROOF = { a: ['#ff7d6a', '#e8604f'], b: ['#5aa2f0', '#4588d8'], c: ['#ffb84a', '#eb9a2e'] };
  for (const [k, [r1, r2]] of Object.entries(ROOF)) model3(`pxHouse${k}`, [15, 17, 13], (x, y, z) => {
    const [a, b] = [x - 7, z - 6];
    if (x === 11 && z === 4 && y > 8 && y < 16) return y === 15 ? '#8a5a48' : '#b87a62';
    if (y < 8) {
      if (abs(a) > 5 || abs(b) > 4) return y === 0 && abs(a) < 2 && b === 5 ? '#c9b8a0' : null;
      if (b === 4) {
        if (abs(a) < 2 && y < 5) return a === 1 && y === 2 ? '#ffd24a' : '#8a5636';
        if (abs(a) > 2 && abs(a) < 5 && y > 2 && y < 6) return y === 2 ? '#8a5636' : ['#fff0a8', 0.5, 0];
      }
      if (abs(a) === 5 && abs(b) < 2 && y > 2 && y < 6) return ['#fff0a8', 0.5, 0];
      return y === 0 ? '#b8a48c' : (abs(a) === 5 && abs(b) === 4) ? '#a8714a' : '#fff1d8';
    }
    const k = 6.5 - (y - 8) * 0.95;
    return abs(b) <= k && abs(a) <= 7 - (y > 13 ? 1 : 0) && y < 15 ? (abs(b) > k - 1.2 || abs(a) > 5 ? ((floor(y / 2) + (x >> 1)) % 2 ? r1 : r2) : '#fff1d8') : null;
  }, { u: 0.56 });
  model3('pxFlag', [10, 20, 3], (x, y, z) => (x === 0 && z === 1 ? (y === 19 ? ['#ffe07a', 0.4, 0] : '#f4ead8') : z === 1 && x > 0 && y > 12 && y < 19 && x < 9 - abs(y - 15.5) * 0.9 ? (y > 13 && y < 18 && x > 2 && x < 5 ? '#fffaf0' : T('#ffffff')) : null), { u: 0.3, ox: 0.05, one: true });
  // 路牌：一支往前的箭頭
  model3('pxSign', [13, 11, 3], (x, y, z) => (z === 0 && x === 6 && y < 6 ? '#8a5636' : z === 1 && y > 4 && y < 10 ? (x < 10 - abs(y - 7) ? (x > 1 && x < 8 - abs(y - 7) && y > 5 && y < 9 ? '#fff6e0' : '#c98a54') : null) : null), { u: 0.24, one: true });
  /* ---------------------------------------------- 火山 */
  // 小火苗：從岩漿裡探出頭來看大家
  model3('pxFlame', [11, 14, 9], (x, y, z) => {
    const [a, b] = [x - 5, z - 4];
    const r = [3, 4, 4.4, 4.4, 4.4, 4, 4, 3.4, 3, 2.4, 2, 1, 0.5, 0][y];
    const s = a - (y > 8 ? (y - 8) * 0.4 : 0);
    if (!round(s, b * 1.15, r, 1.45)) return null;
    if (b > 2 && y > 2 && y < 6 && abs(a) === 2) return y === 5 ? '#ffffff' : '#3a1420';
    if (b > 2 && y === 2 && abs(a) < 2) return '#8a2a1a';
    return y > 8 || rnd3(x, y, z) > 0.9 ? ['#ff6a2a', 1.3, 0] : b > 1 && abs(a) < 3 && y < 7 ? ['#ffe07a', 1.3, 0] : ['#ff9a34', 1.3, 0];
  }, { u: 0.3 });
  model3('pxSpike', [9, 15, 9], (x, y, z) => { const r = 4.2 - y * 0.29; return r > 0 && round(x - 4 - (y > 8 ? 0.5 : 0), z - 4, r, 1.5) ? ['#4a3854', '#5a4464', '#3e2f48'][floor(rnd3(x, y >> 1, z) * 3)] : null; }, { u: 0.5 });
  /* ---------------------------------------------- 魔王城：大廳一段一段接起來 */
  const WALLC = ['#7a6da6', '#857ab2', '#6f6399'];
  const wall = (a, y) => (y % 4 === 0 || (a + (floor(y / 4) % 2) * 3 + 600) % 6 === 0 ? '#5d5288' : WALLC[floor(rnd3(floor((a + (floor(y / 4) % 2) * 3 + 600) / 6), floor(y / 4)) * 3)]);
  const LOW = 12; // 地板底下還有幾格城牆
  const glass = (d, y) => (d === 0 || y % 3 === 0 ? '#3a2f60' : [['#ff8a6a', '#ffc65a', '#ff6f9a', '#b48aff'][floor(rnd3(d, floor(y / 3), 3) * 4)], 1.1, 0]);
  model3('pxHall', [38, 36 + LOW, 14], (x, yy, z) => {
    const y = yy - LOW;
    const a = x - 18.5;
    const m = abs(a);
    const c = abs(z - 6.5); // 離這一段的中間多遠：窗戶在中間，柱子在兩頭
    if (y < 0) return m > 15.5 && m < 18 ? wall(z, yy) : y === -1 && m > 9 && m <= 15.5 ? ((floor(x / 2) + floor(z / 2)) % 2 ? '#9a8fc0' : '#8b80b2') : null;
    if (y >= 32) return y < 34 ? (m < 18 ? (y === 32 ? (c > 5 ? '#5a4f8a' : '#665a98') : '#6a3f86') : null) : m > 16 && m < 18 && z % 4 < 2 ? '#857ab2' : null;
    if (m > 15.5 && m < 18) {
      if (c < 2.6 && y > 8 && y < 25 - c * 1.2) return m < 17.2 ? glass(z - 6, y) : null;
      return wall(z, yy);
    }
    if (m > 12.5 && m < 15.6 && c > 4.6) return y < 2 || y > 29 ? '#a99ed0' : c > 5.6 || m > 13.5 ? (y % 6 === 0 ? '#8378b0' : '#978cc2') : null;
    return y > 30 && c > 5.4 && m < 12.6 ? '#5a4f8a' : null;
  }, { u: 1, oy: LOW, keep: 2 });
  // 城門：一張大大的魔王臉，開進他的嘴巴裡
  const front = (name, face) => model3(name, [58, 46 + LOW, 7], (x, yy, z) => {
    const y = yy - LOW;
    const a = x - 28.5;
    const m = abs(a);
    const t = m > 20 && m < 29; // 兩邊的塔
    if (!t && (z < 1 || z > 4)) { if (!(face && z === 0)) return null; }
    const arch = m < 12 && y >= 0 && y < 12 - max(0, m - 8.5) * 0.9;
    if (arch) return face && y > 9.4 - (m > 8 ? 1 : 0) && floor(m / 2) % 2 === 0 && z > 1 && z < 4 ? '#fff6e4' : null; // 牙齒
    if (y < 0 && m < 12) return z > 0 && z < 5 && face ? wall(x, yy) : null;
    if (t) {
      const r = abs(m - 24.5);
      if (y > 37) return y < 39 && (r > 3.4 || z < 1 || z > 5) && floor((x + z) / 2) % 2 ? '#8f84bc' : null;
      if (r > 4 || (r > 3.4 && (z === 0 || z === 6))) return null;
      return y > 34 ? '#8f84bc' : z === 0 && r < 1.2 && y > 17 && y < 22 ? ['#ffc65a', 1.4, 0] : wall(x + z, yy);
    }
    const crown = 33 + (m < 4 ? 6 : m < 9 ? 3 : 0);
    if (y > crown) return y === crown + 1 && x % 4 < 2 && z > 0 && z < 5 ? '#8f84bc' : null;
    if (z === 0) { // 凸出來的五官
      if (m > 4.4 && m < 11 && y > 16 && y < 22) { const q = m > 5.4 && m < 10 && y > 17 && y < 21; return q ? (m > 6.4 && m < 8.6 && y < 20 ? '#2a1838' : ['#ffdc6a', 1.3, 0]) : '#4a3f74'; }
      if (m > 3.4 && m < 12 && y >= 22 && y < 25 && abs(y - 21.6 - (m - 4) * 0.3) < 1.1) return '#3a2f60'; // 眉毛
      if (m < 14 && y >= 12 - max(0, m - 8.5) * 0.9 && y < 13.6 - max(0, m - 8.5) * 0.9 && m < 13) return '#c2476a'; // 嘴唇
      if (m < 2 && y > 14 && y < 17) return '#4a3f74';
      return null;
    }
    if (!face && z === 4 && abs(m - 15) < 2.6 && y > 15 && y < 26 - abs(m - 15) * 1.2) return glass(floor(m) - 13, y);
    if (!face && z === 4 && m < 4.6 && y > 17 && y < 31 - m) return m > 3.4 || y > 29.4 - m ? '#ffcb3f' : '#c2385a';
    return wall(x, yy);
  }, { u: 1, oy: LOW, keep: 2 });
  // 魔王的火球
  model3('pxBall', [9, 9, 9], (x, y, z) => {
    const r = Math.hypot(x - 4, y - 4, z - 4);
    return r > 4.5 ? null : rnd3(x >> 1, y >> 1, z >> 1) > 0.66 ? ['#fff0a0', 1.5, 0] : rnd3(y >> 1, z >> 1, x >> 1) > 0.4 ? ['#ff9a2a', 1.4, 0] : ['#ff5a26', 1.3, 0];
  }, { u: 0.27 });
  front('pxFront', true);
  front('pxBack', false);
  boss();
}

/** 大魔王：坐在出口上面的大椅子，抱著手把打電動，兩隻腳丫晃啊晃 */
function boss() {
  const P = ['#8a5ae0', '#9466ea', '#8152d4'];
  const fur = (x, y, z) => P[floor(rnd3(x >> 1, y >> 1, z >> 1) * 3)];
  const u = 0.52;
  register('bossHead', vox([38, 29, 22], (x, y, z) => {
    const a = x - 18.5;
    const m = abs(a);
    const c = z - 10.5;
    // 皇冠
    if (y >= 20) { if (m < 5 && abs(c) < 4 && y < 26 && (y < 23 || floor((x + 1) / 3) % 2 === 0) && (m > 3.6 || abs(c) > 2.6)) return c > 2.6 && m < 1 && y < 23 ? ['#ff5a7a', 1, 0] : '#ffcb3f'; }
    // 角：往外長再往上彎
    const hx = m - 13;
    if (abs(c) < 2.2 && y > 13 && ((y < 18 && hx > 0 && hx < 4.5) || (y >= 16 && y < 27 - (hx > 4.6 ? 0 : 0) && hx > 2 + (y > 23 ? -1 : 0) && hx < 5.4 - max(0, y - 21) * 0.5))) return y > 23 ? '#fff6dc' : y % 3 ? '#f0dcb4' : '#d8bd8e';
    if (y >= 20) return null;
    const r = [10, 12, 13, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 13.5, 13, 12, 11, 9, 6][y];
    if (m > r || abs(c) > r * 0.7 || m + abs(c) > r * 1.42) return null;
    if (c > 6) {
      const f = c > r * 0.7 - 1.1 || m + c > r * 1.42 - 1.2;
      if (f) {
        if (m > 3.4 && m < 9 && y > 7 && y < 14) { if (y === 13 && m > 7.4) return fur(x, y, z); return m > 4.4 && m < 7.6 && y < 12 && y > 7.6 ? (m < 5.6 && y > 9.5 ? '#ffffff' : '#2a1640') : '#fffaf0'; }
        if (m > 2.6 && m < 10 && y >= 13 && y < 17 && abs(y - 13.6 - (m - 3) * 0.28) < 0.9) return '#4a2a90';
        if (m > 9 && m < 12.4 && y > 4 && y < 7.5) return '#ff9ac0';
        if (y > 2 && y < 6 && m < 6.6 - (5 - y) * 0.8) return (m > 3.4 && m < 5 && y > 3) ? '#ffffff' : y < 4 && m < 3 ? '#ff7a8e' : '#47163a';
        if (m < 1 && y > 6 && y < 8) return '#4a2a90';
      }
    }
    return fur(x, y, z);
  }, { u, oy: 0 }));
  register('bossBody', vox([32, 17, 18], (x, y, z) => {
    const m = abs(x - 15.5);
    const c = z - 8.5;
    const r = [13, 14, 14, 14, 14, 13.5, 13, 12.5, 12, 11.5, 11, 10.5, 10, 9, 8, 7, 6][y];
    if (c < -6) return m < r + 2 ? (rnd3(x >> 1, y >> 2, 1) > 0.5 ? '#d63a58' : '#c22f4c') : null; // 披風
    if (m > r || c > r * 0.62 || m + abs(c) > r * 1.4) return null;
    return c > r * 0.62 - 1.3 && m < r * 0.62 && y < 14 ? '#f4e2ff' : y > 13 ? '#ffcb3f' : fur(x, y, z);
  }, { u }));
  // 手把和兩隻手
  register('bossPad', vox([26, 9, 8], (x, y, z) => {
    const m = abs(x - 12.5);
    if (m > 7.4) return m < 12 && y > 0 && y < 8 && z < 7 && !(m > 11 && (y < 2 || y > 6)) ? (z === 6 && y > 2 && y < 6 ? '#b48cf6' : '#8a5ae0') : null;
    if (y < 1 || y > 6 || z < 3 || z > 6) return null;
    if (z === 6) { const a = x - 12.5; if (a < 0) return (abs(a + 4) < 1.6 && abs(y - 3.5) < 0.9) || (abs(a + 4) < 0.9 && abs(y - 3.5) < 1.9) ? '#3a3260' : null; return abs(a - 2.5) < 0.9 && y > 1 && y < 4 ? ['#ffcf3a', 0.8, 0] : abs(a - 5) < 0.9 && y > 3 && y < 6 ? ['#ff5a7a', 0.8, 0] : null; }
    return '#f6f2ff';
  }, { u }));
  // 腳丫：對著路的那一面有肉球
  register('bossFoot', vox([11, 12, 8], (x, y, z) => {
    const a = abs(x - 5);
    const b = y - 5.5;
    if (a > 5 || abs(b) > 5.5 || a + abs(b) > 8.2) return null;
    if (z === 7) return (a < 2.6 && b > -3.6 && b < 0.6) || (y === 8 && (a === 1 || a === 4)) || (y === 9 && (a === 1 || a === 0)) || (y === 7 && a === 4) ? '#ff9ac0' : a + abs(b) > 7 ? null : '#b48cf6';
    return fur(x, y, z);
  }, { u }));
  register('bossShelf', vox([38, 3, 14], (x, y, z) => (y === 0 && (z < 2 || z > 11) ? null : z === 13 || y === 2 ? '#8f84bc' : '#6f6399'), { u: 1, oy: 3, ox: 0.5, oz: 0.55 }));
  register('bossSeat', vox([46, 44, 9], (x, y, z) => {
    const m = abs(x - 22.5);
    if (z > 3) return m > 17 && m < 22 && y < 15 ? (y > 12 ? '#ffcb3f' : '#4c3f7c') : null;
    const top = 41 - max(0, m - 12) * 0.9;
    if (m > 21 || y > top) return m > 18 && m < 21 && y < 37 && y > 30 ? ['#ff5a7a', 0.8, 0] : null;
    return m > 19 || y > top - 2 ? '#ffcb3f' : z === 3 && m < 15 && y > 12 && y < top - 5 ? ((x + y) % 6 === 0 ? '#a82844' : '#c8385a') : '#4c3f7c';
  }, { u }));
}
