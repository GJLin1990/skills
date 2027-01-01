// 花火夏祭的道具：町家、旅館、天守、五重塔、鳥居、攤車和車頂上的大招牌、燈籠、太鼓台。地面 y = 0，正面朝 +Z。
import * as THREE from 'three';
import { ell, cap, combine, hex as H, mix, smooth, clamp, box as rbox } from './sdf.mjs';
import { T, S, join, lathe, latheZ, cyl, ball, torus, pad, box, ext, tube, sheet, star, sleek, poly, oval } from './hard.mjs';
import { face } from './blocks.mjs';

const { PI, sin, cos, atan2, abs, floor, max, min, hypot, sign } = Math;
const P = (c, rough = 0.6, o) => ({ c: typeof c === 'string' ? H(c) : c, rough, ...o });
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const ring = (n, f) => many(n, (i) => f((i / n) * 2 * PI, i));
const rnd = (i, k = 0) => { const s = sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - floor(s); };
const plain = (g) => { g.deleteAttribute('uv'); return g; };
const slab = (w, h, d) => plain(new THREE.BoxGeometry(w, h, d));
const at = (x, y, z, w, h, d, ry = 0) => T(slab(w, h, d), x, y, z, 0, ry, 0);
const WOOD = { rough: 0.85, grain: 'wood' };
const INK = '#2a2026';
const RED = '#d8402c';
const GOLD = { c: H('#f2b740'), rough: 0.3, metal: 0.35, glow: 0.12 };
/** 一片朝 +Z 的長方形（只有正面） */
const quad = (x, y, z, w, h, ry = 0) => T(plain(new THREE.PlaneGeometry(w, h)), x, y, z, 0, ry, 0);
const SHOJI = (x, y) => mix(H('#ffb45e'), H('#ffe3a6'), 0.5 + 0.5 * sin(x * 2.1 + y * 1.3));
const LIT = { c: SHOJI, rough: 0.4, glow: 1.5 };

/* ------------------------------------------------------------ 瓦片屋頂 */
const KAWARA = (x, y, z, n) => mix(H('#333d55'), H('#6b7a9c'), clamp(0.1 + 0.9 * n[1]));
/** 一片屋坡：瓦片由材質畫（grain: tile），往屋簷微微翹起。dir ±1 前後 */
const slope = (w, d, y0, rise, dir, n, { z0 = 0, curve = 0.16, flare = 0 } = {}) => sheet((u, v) => {
  const x = (u - 0.5) * w * (1 + flare * v);
  return [x, y0 + rise * (1 - v) - curve * rise * sin(v * PI) + flare * 2.2 * abs(u * 2 - 1) ** 4 * v, z0 + dir * d * v];
}, flare ? 8 : 1, 5, 0, -dir);
const bend = (d, y0, rise, dir, { curve = 0.16 } = {}) => (e) => [0, y0 + rise * (1 - e) - curve * rise * sin(e * PI), dir * d * e];
/** 兩坡屋頂：屋脊沿著 x */
const gable = (w, d, y, rise, o = {}) => {
  const n = Math.round(w / 0.34);
  const end = many(n + 1, (i) => (i / n - 0.5) * (w - 0.1));
  return [
    { g: join(slope(w, d / 2, y, rise, 1, n, o), slope(w, d / 2, y, rise, -1, n, o)), rough: 0.5, grain: 'tile', keep: 1, c: KAWARA },
    // 屋脊、兩端的鬼瓦、屋簷一顆一顆的圓瓦
    { g: join(T(pad(w + 0.24, 0.3, 0.42, 0.1, 2), 0, y + rise + 0.1, 0), T(pad(w + 0.36, 0.14, 0.24, 0.06, 2), 0, y + rise + 0.3, 0), ...[-1, 1].map((s) => T(pad(0.3, 0.66, 0.66, 0.12, 2), s * (w / 2 + 0.06), y + rise + 0.16, 0))), ...P('#4b5874', 0.5), lv: '0' },
    { g: at(0, y + rise + 0.16, 0, w + 0.3, 0.46, 0.4), ...P('#4b5874', 0.5), lv: '12' },
    { g: join(...[-1, 1].flatMap((s) => end.map((x) => T(cyl(0.085, 0.1, 7, 0.01), x, y + 0.05, s * (d / 2 + 0.01), PI / 2)))), ...P('#8c9bb8', 0.5), lv: '0' },
    // 底下的木板、兩端的封板：跟著屋坡一起彎
    { g: join(...[-1, 1].map((q) => sheet((u, v) => { const k = bend(d / 2, y, rise, q, o)(v); return [(u - 0.5) * (w - 0.06), k[1] - 0.13, k[2]]; }, 1, 5, 0, q))), ...P('#6b4630', 0.9), lv: '01' },
    { g: join(...[-1, 1].flatMap((q) => [-1, 1].map((e) => tube(many(7, (i) => { const k = bend(d / 2, y, rise, q, o)(i / 6); return [e * (w / 2 - 0.04), k[1] - 0.1, k[2]]; }), 0.12, 6, 5)))), ...P('#5a3a28', 0.85, { grain: 'wood' }), lv: '0' },
  ];
};
/** 一面斜斜伸出去的小屋簷（z 是牆面） */
const awning = (w, out, y, drop, z, dir = 1) => {
  const n = Math.round(w / 0.34);
  return [
    { g: slope(w, out, y, drop, dir, n, { z0: z, curve: 0.08 }), rough: 0.5, grain: 'tile', keep: 1, c: KAWARA },
    { g: join(...many(n + 1, (i) => T(cyl(0.08, 0.1, 7, 0.01), (i / n - 0.5) * (w - 0.1), y + 0.05, z + dir * (out + 0.01), PI / 2))), ...P('#8c9bb8', 0.5), lv: '0' },
    { g: T(slab(w - 0.05, 0.08, hypot(out, drop)), 0, y + drop / 2 - 0.1, z + (dir * out) / 2, dir * atan2(drop, out)), ...P('#6b4630', 0.9), lv: '01' },
    { g: join(...many(Math.round(w / 1.1) + 1, (i) => T(slab(0.09, 0.13, hypot(out, drop)), (i / Math.round(w / 1.1) - 0.5) * (w - 0.2), y + drop / 2 - 0.19, z + (dir * out) / 2, dir * atan2(drop, out)))), ...P('#6b4630', 0.9), lv: '0' },
  ];
};
/** 四坡屋頂（塔和天守）：從 a×b 的屋簷收到 c×e，四個角翹起來 */
const hip = (a, b, c, e, y, rise, up = 0.5, n = 15) => {
  const f = (k) => (u, v) => {
    const q = (u - 0.5) * 2; // 沿著這一邊
    const w = 1 - (1 - v) ** 1.5; // 先陡後緩
    const [hx, hz] = [(a / 2) * (1 - v) + (c / 2) * v, (b / 2) * (1 - v) + (e / 2) * v];
    const lift = up * abs(q) ** 3.2 * (1 - v) ** 2;
    const yy = y + rise * (0.35 * v + 0.65 * (1 - w < 0 ? 1 : v ** 1.6)) + lift;
    const [lx, lz] = k % 2 ? [q * hz, hx] : [q * hx, hz];
    const g = (k * PI) / 2;
    return [lx * cos(g) + lz * sin(g), yy, -lx * sin(g) + lz * cos(g)];
  };
  const eave = many(4, (k) => many(n + 1, (i) => f(k)(i / n, 0))).flat();
  return [
    { g: join(...many(4, (k) => sheet(f(k), 10, 4, 0, 1))), rough: 0.5, grain: 'tile', keep: 1, lv: '01', c: KAWARA },
    { g: join(...many(4, (k) => sheet(f(k), 4, 2, 0, 1))), rough: 0.5, grain: 'tile', keep: 1, lv: '2', c: KAWARA },
    { g: join(...eave.map(([x, yy, z]) => T(ball(0.1, 6, 4), x, yy - 0.01, z))), ...P('#8c9bb8', 0.5), lv: '0' },
    { g: join(...many(4, (k) => tube(many(8, (i) => { const p = f(k)(1, i / 7); return [p[0], p[1] + 0.12, p[2]]; }), (t) => 0.2 - 0.06 * t, 7, 5))), ...P('#4b5874', 0.5), lv: '01' },
    // 屋簷底下：朱紅色的椽子，被燈照得暖暖的
    { g: join(...many(4, (k) => sheet((u, v) => { const p = f(k)(u, v * 0.62); return [p[0], min(p[1] - 0.14, y + rise * 0.3 + up * abs(u * 2 - 1) ** 3.2 * (1 - v)) - 0.03, p[2]]; }, 8, 1, 0, -1))), ...P('#b8503a', 0.8, { glow: 0.16 }), lv: '01' },
  ];
};
/** 一整面的格子窗：亮亮的紙、細細的木條 */
const lattice = (w, h, x, y, z, ry, nx, ny, t = 0.055) => {
  const g = (q) => T(q, x, y, z, 0, ry, 0);
  return {
    pane: g(quad(0, 0, 0.035, w, h)),
    bar: g(join(...many(nx + 1, (i) => quad((i / nx - 0.5) * w, 0, 0.065, t, h)), ...many(ny + 1, (i) => quad(0, (i / ny - 0.5) * h, 0.07, w, t)))),
  };
};
/** 小燈籠一排 */
const lans = (xs, y, z, r = 0.2, seg = 8) => xs.map((x) => T(ball(r, seg, 6), x, y, z, 0, 0, 0, 1, 1.18, 1));
const lanCaps = (xs, y, z, r = 0.2) => xs.flatMap((x) => [T(cyl(r * 0.55, r * 0.3, 8, 0.01), x, y + r * 1.16, z), T(cyl(r * 0.55, r * 0.3, 8, 0.01), x, y - r * 1.16, z)]);
/** 門簾：一片一片，底下微微飄開（顏色由遊戲決定） */
const noren = (w, h, x, y, z, n = 4) => join(...many(n, (i) => sheet((u, v) => [x + ((i + 0.03 + u * 0.94) / n - 0.5) * w, y - v * h, z + 0.05 * v * sin(u * PI * 2 + i * 1.7) + 0.06 * v * v], 4, 3, 0.02)));

/* ------------------------------------------------------------ 町家：兩層樓的木造老房子 */
const machiya = (w, d, o = {}) => {
  const h1 = 3.05;
  const h2 = o.h2 ?? 2.45;
  const top = h1 + h2 + 0.35;
  const f = d / 2;
  const wall = o.wall ?? '#efe3cc';
  const shop = lattice(w - 1.0, 2.05, 0, 1.35, f - 0.34, 0, Math.round(w * 1.5), 3);
  const nx = o.bay ?? 3;
  const ups = many(nx, (i) => lattice((w - 1.1) / nx - 0.26, 1.45, ((i + 0.5) / nx - 0.5) * (w - 0.9), h1 + 1.55, f + 0.02, 0, o.fine ? 9 : 4, o.fine ? 1 : 3, 0.05));
  const side = [-1, 1].flatMap((s) => [lattice(1.5, 1.1, s * (w / 2 + 0.01), h1 + 1.5, -d * 0.12, (s * PI) / 2, 3, 2), lattice(1.2, 1.2, s * (w / 2 + 0.01), 1.6, d * 0.1, (s * PI) / 2, 3, 3)]);
  const back = [lattice(1.6, 1.1, -w * 0.2, h1 + 1.5, -f - 0.01, PI, 3, 2)];
  const all = [shop, ...ups, ...side, ...back];
  const px = many(nx + 1, (i) => (i / nx - 0.5) * (w - 0.24));
  return { lod: true, err: 0.05, low: 0.03, parts: [
    { g: T(pad(w + 0.3, 0.5, d + 0.3, 0.08, 2), 0, -0.06, 0), ...P('#8b8792', 0.95, { grain: 'rock' }) },
    // 牆：二樓是抹灰，一樓是深色木板
    { g: join(at(0, h1 + h2 / 2 + 0.2, 0, w, h2 + 0.5, d), ...[-1, 1].map((s) => T(ext([[-d / 2, 0], [d / 2, 0], [0, o.rise ?? 1.7]], 0.1, 0), s * (w / 2 - 0.05), top - 0.1, 0, 0, PI / 2, 0, 1, 1, s))), ...P(wall, 0.9, { grain: 'plaster', tint: 0.5 }) },
    { g: join(at(0, h1 / 2 + 0.06, -0.35, w + 0.05, h1 + 0.06, d - 0.66), at(0, h1 - 0.02, f - 0.3, w, 0.5, 0.5)), c: (x, y, z, n) => mix(H('#4a3026'), H('#7a5238'), 0.5 + 0.5 * sin(floor((abs(n[2]) > 0.5 ? x : z) / 0.3) * 2.7)), ...WOOD },
    // 柱子和橫樑
    { g: join(...px.flatMap((x) => [at(x, h1 / 2 + 0.1, f - 0.1, 0.2, h1, 0.2), at(x, h1 + h2 / 2 + 0.25, f + 0.02, 0.17, h2 + 0.3, 0.12)]), ...[h1 + 0.32, h1 + 0.72, h1 + 2.36, top - 0.1].map((y) => at(0, y, f + 0.03, w + 0.06, 0.15, 0.14)), ...[-1, 1].flatMap((s) => [-f + 0.1, 0, f - 0.1].map((z) => at(s * (w / 2 + 0.01), h1 + h2 / 2 + 0.25, z, 0.1, h2 + 0.3, 0.17))), ...[-1, 1].map((s) => at(s * (w / 2 + 0.01), h1 + 2.36, 0, 0.1, 0.15, d))), ...P('#4d3226', 0.85, { grain: 'wood' }), lv: '01' },
    { g: join(...px.map((x) => quad(x, h1 + h2 / 2 + 0.25, f + 0.09, 0.2, h2 + 0.3)), ...[h1 + 0.5, top - 0.1].map((y) => quad(0, y, f + 0.1, w, 0.24))), ...P('#4d3226', 0.85), keep: 1, lv: '2' },
    { g: join(...all.map((q) => q.pane)), ...LIT, keep: 1 },
    { g: join(...all.map((q) => q.bar)), ...P('#3d2820', 0.8), keep: 1, lv: '01' },
    { g: noren(w * 0.56, 0.95, o.nx ?? 0, 2.42, f + 0.06, 5), c: H('#ffffff'), rough: 0.9, tint: 0.5, glow: 0.12 },
    { g: T(cyl(0.035, w * 0.6, 6, 0), o.nx ?? 0, 2.45, f + 0.06, 0, 0, PI / 2), ...P('#c9a06a', 0.7), lv: '0' },
    ...awning(w + 0.5, 1.35, h1 - 0.02, 0.62, f - 0.1),
    ...gable(w + 0.9, d + 1.7, top, o.rise ?? 1.7),
    // 屋簷下一排燈籠
    { g: join(...lans(many(o.lan ?? 4, (i) => ((i + 0.5) / (o.lan ?? 4) - 0.5) * (w - 0.3)), h1 - 0.42, f + 1.02)), c: (x) => (floor(((x + w / 2) / w) * (o.lan ?? 4)) % 2 ? H('#fff0cf') : H('#ff5a34')), rough: 0.5, glow: 2.1 },
    { g: join(...lanCaps(many(o.lan ?? 4, (i) => ((i + 0.5) / (o.lan ?? 4) - 0.5) * (w - 0.3)), h1 - 0.42, f + 1.02)), ...P(INK, 0.5), lv: '0' },
    ...(o.more ?? []),
  ] };
};
/** 二樓外面的朱紅欄杆 */
const balcony = (w, y, z, out = 0.75) => [
  { g: at(0, y, z + out / 2, w, 0.14, out), ...P('#6b4630', 0.85, { grain: 'wood' }) },
  { g: join(...[0.28, 0.72].map((h) => at(0, y + h, z + out - 0.06, w, 0.09, 0.09)), ...many(Math.round(w / 0.9) + 1, (i) => at((i / Math.round(w / 0.9) - 0.5) * (w - 0.1), y + 0.42, z + out - 0.06, 0.09, 0.84, 0.09))), ...P('#c8402e', 0.5), lv: '01' },
  { g: join(...[0.28, 0.72].map((h) => quad(0, y + h, z + out, w, 0.12))), ...P('#c8402e', 0.5), keep: 1, lv: '2' },
];
const homes = {
  macA: machiya(7.4, 7.2, { bay: 3 }),
  macB: machiya(6.2, 7.4, { bay: 2, fine: true, lan: 3, rise: 1.9, more: balcony(5.6, 3.72, 3.7) }),
  /** 藏造：白牆黑格，窗很小，屋頂厚厚的 */
  macC: machiya(8.4, 7.6, { bay: 4, lan: 5, h2: 2.7, rise: 2.0 }),
  /** 三層樓的溫泉旅館：一層一層的欄杆和屋簷 */
  ryokan: (() => {
    const [w, d] = [10.4, 8.4];
    const f = d / 2;
    const fl = [3.4, 6.5, 9.6];
    const pan = [];
    for (const [i, y] of [[0, 1.55], [1, 4.75], [2, 7.85]]) {
      for (const k of many(5, (j) => j)) pan.push(lattice(1.62, i ? 1.75 : 2.1, (k - 2) * 2.02, y, f + 0.03, 0, 4, 3));
      for (const s of [-1, 1]) for (const z of [-2.2, 0, 2.2]) pan.push(lattice(1.5, 1.5, s * (w / 2 + 0.03), y + 0.1, z, (s * PI) / 2, 3, 3));
      for (const k of [-3, 0, 3]) pan.push(lattice(1.5, 1.3, k, y + 0.1, -f - 0.03, PI, 3, 2));
    }
    return { lod: true, err: 0.06, low: 0.03, parts: [
      { g: T(pad(w + 0.5, 0.6, d + 0.5, 0.1, 2), 0, -0.05, 0), ...P('#8b8792', 0.95, { grain: 'rock' }) },
      { g: join(at(0, 5, 0, w, 9.9, d), ...[-1, 1].map((s) => T(ext([[-d / 2, 0], [d / 2, 0], [0, 2.5]], 0.1, 0), s * (w / 2 - 0.05), 9.8, 0, 0, PI / 2, 0, 1, 1, s))), ...P('#f0e2c8', 0.9, { grain: 'plaster', tint: 0.5 }) },
      { g: join(...many(6, (i) => at((i - 2.5) * 2.02, 5, f + 0.03, 0.24, 9.8, 0.16)), ...[3.05, 4.0, 6.15, 7.1, 9.4].map((y) => at(0, y, f + 0.04, w + 0.1, 0.18, 0.18)), ...[-1, 1].flatMap((s) => [-f, -1.1, 1.1, f].map((z) => at(s * (w / 2 + 0.02), 5, z * 0.98, 0.14, 9.8, 0.22)))), ...P('#57362a', 0.85, { grain: 'wood' }), lv: '01' },
      { g: join(...many(6, (i) => quad((i - 2.5) * 2.02, 5, f + 0.12, 0.26, 9.8)), ...[3.5, 6.6, 9.4].map((y) => quad(0, y, f + 0.13, w, 0.4))), ...P('#57362a', 0.85), keep: 1, lv: '2' },
      { g: join(...pan.map((q) => q.pane)), ...LIT, keep: 1 },
      { g: join(...pan.map((q) => q.bar)), ...P('#3d2820', 0.8), keep: 1, lv: '01' },
      ...fl.slice(0, 2).flatMap((y) => [...awning(w + 0.7, 1.3, y - 0.25, 0.6, f - 0.1), ...balcony(w - 0.2, y + 0.42, f, 0.8)]),
      ...gable(w + 1.4, d + 2.2, 9.85, 2.5, { flare: 0.05 }),
      // 大門：唐破風的圓弧屋簷
      { g: sheet((u, v) => { const x = (u - 0.5) * 4.6; return [x, 3.0 + 0.95 * cos(clamp(x / 1.9, -1, 1) * PI * 0.5) ** 1.3 + 0.12 * (abs(x) / 2.3) ** 4, f + 0.2 + v * 2.1]; }, 16, 1, 0.16, 0), rough: 0.5, c: KAWARA },
      { g: join(...[-1.7, 1.7].map((x) => T(cyl(0.15, 3, 10, 0.02), x, 1.5, f + 2.0))), ...P('#c8402e', 0.5) },
      { g: noren(3.1, 1.1, 0, 2.75, f + 1.95, 5), c: H('#ffffff'), rough: 0.9, tint: 0.5, glow: 0.15 },
      { g: join(...lans(many(8, (i) => (i - 3.5) * 1.3), 2.75, f + 1.05, 0.23), ...lans(many(8, (i) => (i - 3.5) * 1.3), 5.85, f + 1.05, 0.2)), c: H('#ff5a34'), rough: 0.5, glow: 2.1 },
      { g: join(...lanCaps(many(8, (i) => (i - 3.5) * 1.3), 2.75, f + 1.05, 0.23)), ...P(INK, 0.5), lv: '0' },
    ] };
  })(),
};

/* ------------------------------------------------------------ 高高的：五重塔、天守閣 */
const tower = (() => {
  const parts = [{ g: T(pad(9.6, 1.4, 9.6, 0.12, 2), 0, 0.4, 0), ...P('#9a94a0', 0.95, { grain: 'rock' }) }];
  let y = 1.1;
  for (let i = 0; i < 5; i++) {
    const w = 6.0 - i * 0.62;
    const h = i ? 2.2 : 3.1;
    const e = w + 3.9 - i * 0.18;
    const wins = many(4, (k) => lattice(w * 0.36, h * 0.52, sin((k * PI) / 2) * (w / 2 + 0.03), y + h * 0.48, cos((k * PI) / 2) * (w / 2 + 0.03), (k * PI) / 2, 4, 2));
    parts.push(
      { g: at(0, y + h / 2, 0, w, h, w), ...P('#f3e6cf', 0.9) },
      { g: join(...many(4, (k) => T(join(...[-0.5, -0.19, 0.19, 0.5].map((x) => T(cyl(0.16, h, 8, 0), x * (w - 0.2), y + h / 2, w / 2)), ...[0.16, h - 0.14].map((q) => at(0, y + q, w / 2 + 0.02, w + 0.2, 0.24, 0.2))), 0, 0, 0, 0, (k * PI) / 2, 0))), ...P('#d2412c', 0.5, { glow: 0.14 }) },
      { g: join(...wins.map((q) => q.pane)), ...LIT, keep: 1 },
      { g: join(...wins.map((q) => q.bar)), ...P('#7a2c20', 0.7), keep: 1, lv: '01' },
      // 斗拱：一層一層往外托
      { g: join(at(0, y + h + 0.16, 0, w + 0.9, 0.32, w + 0.9), at(0, y + h + 0.44, 0, w + 1.7, 0.3, w + 1.7)), ...P('#b8402c', 0.6, { glow: 0.12 }) },
      ...hip(e, e, w - 0.5, w - 0.5, y + h + 0.5, 1.7, 0.75, 15 - i),
    );
    if (i) parts.push({ g: join(...many(4, (k) => T(join(at(0, y + 0.62, w / 2 + 0.42, w + 0.9, 0.1, 0.1), ...many(6, (q) => at((q / 5 - 0.5) * (w + 0.8), y + 0.34, w / 2 + 0.42, 0.1, 0.66, 0.1))), 0, 0, 0, 0, (k * PI) / 2, 0))), ...P('#d2412c', 0.5, { glow: 0.14 }) });
    parts.push({ g: join(...many(4, (k) => { const a = (k * PI) / 2 + PI / 4; const r = (e / 2) * 1.414; return T(lathe([[0.12, -0.5], [0.15, -0.24], [0.06, 0]], 7), sin(a) * r, y + h + 1.1, cos(a) * r); })), ...GOLD });
    y += h + 1.95;
  }
  parts.push({ g: join(T(cyl(0.12, 6.4, 8, 0), 0, y + 3.2, 0), ...many(9, (i) => T(torus(0.72 - i * 0.045, 0.085, 16, 6), 0, y + 1.2 + i * 0.42, 0, PI / 2)), T(ball(0.34, 10, 8), 0, y + 5.5, 0), T(ball(0.26, 10, 8), 0, y + 6.3, 0), T(lathe([[0.9, 0], [0.5, 0.5], [0.2, 0.8]], 14), 0, y - 0.1, 0)), ...GOLD });
  return { lod: true, err: 0.06, low: 0.02, parts };
})();
/** 三角形的裝飾屋頂，貼在天守的屋坡上 */
const dormer = (w, h, y, z, ry, out = 1.5) => [
  { g: T(join(...[-1, 1].map((s) => sheet((u, v) => [s * (w / 2) * v * 1.12, h * (1 - v) + 0.1 * h * sin(v * PI) * -1 + 0.16 * v ** 4, (u - 0.5) * out * 2], 1, 6, 0.16, 0))), 0, y, 0, 0, ry, 0).applyMatrix4(new THREE.Matrix4().makeTranslation(sin(ry) * z, 0, cos(ry) * z)), rough: 0.5, c: KAWARA },
  { g: T(ext([[-w * 0.42, 0], [w * 0.42, 0], [0, h * 0.84]], 0.12, 0), sin(ry) * (z + out * 0.6), y + 0.02, cos(ry) * (z + out * 0.6), 0, ry, 0), ...P('#fbf4e6', 0.85, { glow: 0.2 }) },
];
const castle = (() => {
  const wall = (w, d, y0, h) => [
    { g: at(0, y0 + h / 2, 0, w, h, d), ...P('#fbf3e4', 0.85, { glow: 0.16, grain: 'plaster' }) },
    { g: join(...many(4, (k) => { const [a, b] = k % 2 ? [d, w] : [w, d]; const n = Math.round(a / 1.7); return T(join(...many(n, (i) => at(((i + 0.5) / n - 0.5) * (a - 0.8), y0 + h * 0.55, b / 2 + 0.03, 0.62, h * 0.4, 0.08))), 0, 0, 0, 0, (k * PI) / 2, 0); })), c: H('#ffc46e'), rough: 0.4, glow: 1.5 },
    { g: join(...many(4, (k) => { const [a, b] = k % 2 ? [d, w] : [w, d]; return T(join(at(0, y0 + 0.14, b / 2 + 0.05, a + 0.1, 0.3, 0.1), at(0, y0 + h - 0.1, b / 2 + 0.05, a + 0.1, 0.24, 0.1)), 0, 0, 0, 0, (k * PI) / 2, 0); })), ...P('#5a4038', 0.8) },
  ];
  // 石垣：往上收、微微內彎，一塊一塊的大石頭
  const R = (t) => 9.35 - 2.55 * t ** 0.62;
  const stone = many(4, (k) => many(8, (r) => { const [t0, t1] = [r / 8, (r + 1) / 8]; const n = 10 - (r >> 2); const long = k % 2 ? 0.86 : 1; const deep = k % 2 ? 1 : 0.86; const m = R((t0 + t1) / 2);
    return many(n, (i) => { const x = (((i + 0.5 + (r % 2 ? 0.16 : -0.16)) / n) * 2 - 1) * m * long; return T(slab((2 * m * long) / n + 0.1 + (i === 0 || i === n - 1 ? 0.5 : 0), 7.5 / 8 + 0.03, 1.3 + 0.24 * rnd(i, r + k)), x, ((r + 0.5) / 8) * 7.5, m * deep - 0.5, -0.3 * (1 - t0) ** 1.2).rotateY((k * PI) / 2); }); })).flat(2);
  const tiers = [[13.0, 11.0, 7.4, 3.4], [11.0, 9.2, 12.5, 2.8], [8.8, 7.4, 16.9, 2.6], [6.6, 5.6, 21.0, 2.7]];
  const parts = [
    ...[0, 1, 2].map((q) => ({ g: join(...stone.filter((_, i) => floor(rnd(i, 9) * 3) === q)), ...P(['#8d8794', '#a69fa8', '#bdb4b6'][q], 0.95, { grain: 'rock' }) })),
    { g: at(0, 7.2, 0, 13.4, 0.6, 11.4), ...P('#a69fa8', 0.95) },
    ...tiers.flatMap(([w, d, y, h], i) => {
      const nx = tiers[i + 1];
      return [...wall(w, d, y, h), ...(nx ? hip(w + 3, d + 3, nx[0] - 0.3, nx[1] - 0.3, y + h - 0.1, 2.0, 0.6, 18 - i * 3) : [])];
    }),
    ...gable(8.6, 7.8, 23.6, 3.0, { flare: 0.05 }).map((p) => p),
    ...dormer(5.2, 2.7, 10.9, 5.7, 0), ...dormer(5.2, 2.7, 10.9, 5.7, PI), ...dormer(4.2, 2.3, 15.4, 4.6, PI / 2), ...dormer(4.2, 2.3, 15.4, 4.6, -PI / 2), ...dormer(3.4, 1.8, 19.6, 3.9, 0), ...dormer(3.4, 1.8, 19.6, 3.9, PI),
    { g: join(...[-1, 1].map((s) => T(ext([[-3.3, 0], [3.3, 0], [0, 2.7]], 0.14, 0), s * 3.25, 23.5, 0, 0, PI / 2, 0, 1, 1, s))), ...P('#fbf3e4', 0.85, { glow: 0.2 }) },
    // 屋脊兩端的金鯱
    { g: join(...[-1, 1].map((s) => T(join(tube([[0, 0, 0], [0.1, 0.7, 0], [-0.35, 1.5, 0], [-0.9, 1.9, 0]], (t) => 0.42 * (1 - 0.72 * t), 12, 8), T(ext(star(0.62, 0.45, 5), 0.16, 0.03), -1.1, 1.95, -0.08)), s * 4.0, 26.9, 0, 0, s > 0 ? 0 : PI, 0))), ...GOLD, glow: 0.9 },
    // 最上面那層的欄杆
    { g: join(...many(4, (k) => { const [a, b] = k % 2 ? [5.6, 6.6] : [6.6, 5.6]; return T(join(at(0, 21.9, b / 2 + 0.7, a + 1.5, 0.12, 0.12), at(0, 21.5, b / 2 + 0.7, a + 1.5, 0.1, 0.1), ...many(8, (i) => at((i / 7 - 0.5) * (a + 1.4), 21.4, b / 2 + 0.7, 0.12, 1, 0.12))), 0, 0, 0, 0, (k * PI) / 2, 0); })), ...P('#d2412c', 0.5, { glow: 0.2 }) },
  ];
  return { lod: true, err: 0.06, low: 0.016, parts };
})();

/* ------------------------------------------------------------ 鳥居 */
/** 左右柱子在 ±X，橫樑高 Y。起點那座有兩層屋簷和一整排燈籠 */
const torii = (X, Y, r = 0.55, k = 1) => [
  { g: join(...[-1, 1].map((s) => T(lathe([[r * 1.08, 0], [r, Y * 0.5], [r * 0.9, Y]], 16, 1), s * X, 0, 0, 0, 0, s * 0.035))), ...P('#df4426', 0.4, { glow: 0.16 }) },
  { g: join(...[-1, 1].map((s) => T(lathe([[r * 1.55, 0], [r * 1.6, 0.5], [r * 1.25, 0.8], [r * 1.16, 1.5], [r * 1.1, 1.52]], 16, 0.6), s * X, 0, 0))), ...P('#2f2a33', 0.5) },
  // 笠木：兩端往上翹，上面蓋一層黑瓦
  { g: sheet((u, v) => { const x = (u - 0.5) * 2 * (X + 2.5); const q = v * 2 * PI; return [x, Y + 0.55 + 0.9 * (x / (X + 2.5)) ** 4 + 0.46 * k * sign(sin(q)) * abs(sin(q)) ** 0.4, 0.5 * k * sign(cos(q)) * abs(cos(q)) ** 0.4]; }, 36, 16, 0, 1), ...P('#df4426', 0.4, { glow: 0.16 }) },
  { g: sheet((u, v) => { const x = (u - 0.5) * 2 * (X + 2.8); const q = v * 2 * PI; return [x, Y + 1.2 * 0.95 + 0.96 * (x / (X + 2.8)) ** 4 + 0.17 * sign(sin(q)) * abs(sin(q)) ** 0.5, 0.74 * k * sign(cos(q)) * abs(cos(q)) ** 0.4]; }, 36, 12, 0, 1), ...P('#332c38', 0.45) },
  { g: join(at(0, Y - 1.35, 0, X * 2 + 2.6, 0.66 * k, 0.42), ...[-1, 1].map((s) => at(s * X, Y - 0.05, 0, r * 2.9, 0.3, r * 2.7))), ...P('#df4426', 0.4, { glow: 0.16 }) },
  { g: join(...[-1, 1].flatMap((s) => [-1, 1].map((q) => at(s * (X + q * r * 1.35), Y - 1.35, 0, 0.3, 0.96 * k, 0.5))), at(0, Y - 0.48, 0, 0.9, 1.1, 0.36)), ...P('#332c38', 0.5) },
];
const GX = 13.6;
const gates = {
  toriiB: { lod: true, err: 0.05, low: 0.012, parts: torii(11.4, 8.6, 0.56) },
  gateMatsu: { lod: true, err: 0.04, low: 0.01, parts: [
    ...torii(GX, 10.6, 0.66, 1.1),
    // 兩邊一串一串往下掛的大燈籠
    ...(() => {
      const list = [-1, 1].flatMap((s) => [...many(4, (i) => [s * (GX + 2.15), 8.1 - i * 1.5, 0.05, 0.62]), ...many(4, (i) => [s * (8.3 + i * 1.18), 8.2 - 0.06 * i, 0.5, 0.46])]);
      return [
        { g: join(...list.map(([x, y, z, r]) => T(lathe(sleek([[r * 0.5, -r * 1.05], [r * 0.9, -r * 0.62], [r, 0], [r * 0.9, r * 0.62], [r * 0.5, r * 1.05]], 3).map(([a, b], i) => [a * (1 + 0.025 * (i % 2)), b]), 16, 1), x, y, z))), c: (x, y) => (abs(x) > GX + 1 ? mix(H('#ff4a2a'), H('#ff8a4a'), 0.5 + 0.5 * sin(y * 4)) : floor(abs(x) / 1.18) % 2 ? H('#fff0cf') : H('#ff4a2a')), rough: 0.5, glow: 2.3 },
        { g: join(...list.flatMap(([x, y, z, r]) => [-1, 1].map((q) => T(cyl(r * 0.56, r * 0.28, 12, 0.02), x, y + q * r * 1.12, z)))), ...P(INK, 0.5) },
        { g: join(...[-1, 1].flatMap((s) => [T(cyl(0.05, 7.2, 6, 0), s * (GX + 2.15), 6.2, 0.05), at(s * (GX + 1.3), 9.25, 0, 2.2, 0.16, 0.16)])), ...P('#4d3226', 0.7) },
      ];
    })(),
    // 注連繩和白色紙垂
    { g: tube(many(15, (i) => { const x = (i / 14 - 0.5) * 2 * 7.4; return [x, 8.62 - 0.55 * (1 - (x / 7.4) ** 2), 0.62]; }), (t) => 0.15 + 0.16 * sin(t * PI), 46, 8), ...P('#e9cf8c', 0.9, { glow: 0.1 }) },
  ] },
  gateMat2: { lod: true, err: 0.04, low: 0.01, parts: [
    ...torii(GX, 10.2, 0.62, 1.05),
    { g: join(...many(10, (i) => T(ball(0.44, 14, 9), (i - 4.5) * 2.45, 8.05, 0.5, 0, 0, 0, 1, 1.15, 1))), c: (x) => (floor(x / 2.45 + 20) % 2 ? H('#ffdf9a') : H('#ff5a7a')), rough: 0.5, glow: 2.2 },
    { g: join(...many(10, (i) => i).flatMap((i) => [-1, 1].map((q) => T(cyl(0.24, 0.12, 10, 0.01), (i - 4.5) * 2.45, 8.05 + q * 0.52, 0.5)))), ...P(INK, 0.5) },
  ] },
};

/* ------------------------------------------------------------ 攤車：布棚是條紋（顏色由遊戲決定），檯面下的布也是 */
const SW = 3.3;
const stall = { lod: true, err: 0.03, low: 0.035, parts: [
  { g: join(...[-1, 1].flatMap((s) => [0.86, -0.86].map((z) => at(s * (SW / 2 - 0.1), 1.32, z, 0.1, 2.64, 0.1))), at(0, 2.58, 0.86, SW - 0.1, 0.09, 0.09), at(0, 2.58, -0.86, SW - 0.1, 0.09, 0.09)), ...P('#b98a58', 0.8, { grain: 'wood' }) },
  { g: join(at(0, 0.98, 0.34, SW + 0.1, 0.1, 1.2), at(0, 0.5, -0.1, SW - 0.2, 0.9, 0.1)), ...P('#d8a468', 0.75, { grain: 'wood' }) },
  // 檯子前面的布：一條顏色一條白
  ...[0, 1].map((k) => ({ g: join(...many(10, (i) => i).filter((i) => i % 2 === k).map((i) => sheet((u, v) => [((i + u) / 10 - 0.5) * (SW + 0.06), 0.96 - v * 0.9, 0.95 + 0.03 * sin((i + u) * 3) * v], 2, 2, 0.015))), c: H('#ffffff'), rough: 0.9, glow: 0.1, tint: k ? 0.5 : 0 })),
  // 棚頂：兩坡，前緣垂下一圈波浪
  ...[0, 1].map((k) => ({ g: join(...many(10, (i) => i).filter((i) => i % 2 === k).flatMap((i) => [
    sheet((u, v) => { const z = (v - 0.5) * 2; return [((i + u) / 10 - 0.5) * (SW + 0.7), 3.25 - 0.62 * abs(z) ** 1.25 - 0.05 * (1 - abs(z)) * sin(u * PI), z * 1.5]; }, 2, 12, 0.03),
    ...[1, -1].map((q) => sheet((u, v) => [((i + u) / 10 - 0.5) * (SW + 0.7), 2.63 - v * (0.24 + 0.12 * sin(u * PI)), q * (1.5 + 0.02 * v)], 4, 2, 0.02)),
  ])), c: H('#ffffff'), rough: 0.85, glow: 0.2, tint: k ? 0.5 : 0 })),
  // 裡面亮亮的
  { g: at(0, 1.75, -0.8, SW - 0.3, 1.5, 0.05), c: (x, y) => mix(H('#ff9a4a'), H('#ffe0a0'), smooth(1.0, 2.4, y)), rough: 0.5, glow: 1.3 },
  { g: join(...many(6, (i) => T(ball(0.09, 8, 6), (i - 2.5) * 0.6, 2.36, 0.92))), c: H('#ffe6a8'), rough: 0.3, glow: 4.5 },
  // 檯面上一盤一盤的東西
  { g: join(...many(4, (i) => T(cyl(0.27, 0.07, 12, 0.01), (i - 1.5) * 0.76, 1.07, 0.55))), ...P('#fff6e6', 0.5) },
  { g: join(...many(4, (i) => i).flatMap((i) => ring(4, (a, j) => T(ball(0.1, 7, 5), (i - 1.5) * 0.76 + cos(a) * 0.12, 1.17 + (j % 2) * 0.03, 0.55 + sin(a) * 0.12)))), c: (x) => [H('#e8803a'), H('#d8402c'), H('#f0b84a'), H('#ff8fae')][clamp(floor(x / 0.76 + 2), 0, 3)], rough: 0.4, glow: 0.15 },
] };

/* ------------------------------------------------------------ 攤車頂上的大招牌：遠遠就看得出在賣什麼。底部 y = 0 */
const BROWN = (x, y, z) => mix(H('#a85a20'), H('#eda94e'), smooth(-0.5, 0.6, y) * 0.6 + 0.4 * (0.5 + 0.5 * sin(x * 5 + y * 3)));
/** 鯛魚燒：側面的魚，鱗片是一格一格的半圓、尾巴有溝 */
const taiBody = combine([{ f: ell(0.1, 0.95, 0, 1.12, 0.78, 0.36), k: 0.1 }, { f: ell(0.95, 0.9, 0, 0.5, 0.5, 0.3), k: 0.2 }, { f: cap([-0.9, 0.95, 0], [-1.32, 0.96, 0], 0.3, 0.26, 0.9), k: 0.12 }, { f: ell(-1.56, 1.34, 0, 0.5, 0.3, 0.2, [0, 0, -0.75]), k: 0.12 }, { f: ell(-1.56, 0.54, 0, 0.5, 0.3, 0.2, [0, 0, 0.75]), k: 0.12 }, { f: ell(0.1, 1.66, 0, 0.72, 0.22, 0.16, [0, 0, 0.06]), k: 0.1 }, { f: ell(0.2, 0.26, 0, 0.4, 0.18, 0.15), k: 0.1 }]);
const scale = (x, y) => { const r = floor(y / 0.22); const u = (x + (r % 2 ? 0.14 : 0)) / 0.28; const fx = u - floor(u) - 0.5; const fy = y / 0.22 - r; return abs(hypot(fx * 1.0, fy * 0.78) - 0.5) < 0.1 ? 1 : 0; };
const tai = { lod: true, err: 0.02, parts: [
  { f: (x, y, z) => { const d = taiBody(x, y, z); const on = smooth(0.66, 0.5, x) * smooth(-1.1, -0.9, x) * smooth(0.3, 0.42, y) * smooth(1.62, 1.5, y); const fin = smooth(-1.3, -1.45, x) * 0.05 * (0.5 + 0.5 * cos(atan2(y - 0.95, -x - 1.1) * 15)); return d + 0.042 * on * scale(x, y) + fin + 0.035 * smooth(0.045, 0.0, abs(hypot(x - 1.5 + 0.9, y - 0.95) - 0.78) ) * smooth(0.45, 0.6, x) * smooth(0.5, 0.56, y); }, lo: [-2.2, -0.05, -0.5], hi: [1.6, 2.0, 0.5], cell: 0.036, tris: 5200, rough: 0.55, grain: 'plaster', c: (x, y, z) => { const on = smooth(0.66, 0.5, x) * smooth(-1.1, -0.9, x) * smooth(0.3, 0.42, y) * smooth(1.62, 1.5, y); return mix(BROWN(x, y - 0.9, z), H('#7a3c14'), 0.72 * on * scale(x, y) + 0.5 * smooth(0.30, 0.36, abs(z)) * 0); } },
  { g: join(...[-1, 1].flatMap((s) => [T(torus(0.17, 0.045, 18, 6), 1.02, 1.12, s * 0.3, 0, 0.25 * s, 0), T(ball(0.1, 10, 7), 1.02, 1.12, s * 0.29, 0, 0, 0, 1, 1, 0.6)])), ...P('#6a3210', 0.5) },
  { g: join(...[-1, 1].map((s) => tube([[1.43, 0.86, s * 0.07], [1.34, 0.77, s * 0.18], [1.2, 0.78, s * 0.245]], 0.032, 8, 5))), ...P('#6a3210', 0.5) },
] };
/** 刨冰：玻璃杯、尖尖的雪山、淋上糖漿 */
const cone = (x, y, z) => { const r = hypot(x, z); return r; };
const ice = { lod: true, err: 0.02, parts: [
  { g: lathe(sleek([[0.42, 0], [0.45, 0.07], [0.14, 0.16], [0.12, 0.34], [0.5, 0.5], [0.78, 0.82], [0.9, 1.12], [0.84, 1.14]], 3), 22, 1), ...P('#dff1f6', 0.08, { glow: 0.3 }) },
  { g: T(torus(0.89, 0.045, 24, 6), 0, 1.12, 0, PI / 2), ...P('#ff8fae', 0.2, { glow: 0.3 }) },
  { f: (x, y, z) => { const r = cone(x, y, z); const h = (y - 1.0) / 1.5; const R = 0.92 * max(0, 1 - h) ** 0.72 + 0.02; return max((r - R) * 0.62, 0.95 - y, y - 2.56) + 0.045 * sin(x * 11 + y * 5) * sin(y * 12) * sin(z * 11 + 1); }, lo: [-1.15, 0.9, -1.15], hi: [1.15, 2.65, 1.15], cell: 0.05, tris: 2600, rough: 0.8, grain: 'snow', c: (x, y, z) => { const a = atan2(z, x); const drip = 1.62 + 0.24 * sin(a * 3 + 0.5) + 0.14 * sin(a * 7 + 2); return y > drip ? mix(H('#e0243e'), H('#ff6a72'), smooth(0.25, 0.9, sin(x * 9) * sin(y * 9 + z * 7))) : mix(H('#c6dcf4'), H('#ffffff'), 0.5 + 0.5 * sin(y * 9 + a * 2)); } },
  { g: join(T(ball(0.19, 12, 9), 0.05, 2.56, 0)), ...P('#d81f34', 0.12, { glow: 0.2 }) },
  { g: tube([[0.05, 2.7, 0], [0.12, 2.95, 0], [0.28, 3.08, 0]], 0.022, 6, 5), ...P('#5f8a3a', 0.6) },
  { g: join(tube([[0.5, 1.5, 0.45], [0.95, 2.35, 0.75]], 0.05, 4, 7), T(ball(0.15, 10, 7), 0.46, 1.44, 0.43, 0, 0, 0, 1, 0.5, 1)), ...P('#ffd24a', 0.25, { glow: 0.2 }) },
  ...face(0.78, 0.74, 1.15, { cheek: 0.1, turn: 0.4 }),
] };
/** 章魚：頭上綁著毛巾，一手一支章魚燒 */
const tako = { lod: true, err: 0.02, parts: [
  { f: combine([{ f: ell(0, 1.15, 0, 0.82, 0.86, 0.76), k: 0.1 }, { f: ell(0, 0.42, 0, 0.66, 0.4, 0.6), k: 0.2 }, ...ring(7, (a, i) => ({ f: cap([cos(a) * 0.42, 0.34, sin(a) * 0.4], [cos(a) * 1.06, 0.12 + 0.05 * (i % 2), sin(a) * 1.0], 0.24, 0.13), k: 0.12 })), { f: cap([0.6, 0.66, 0.2], [1.2, 1.2, 0.35], 0.17, 0.11), k: 0.1 }, { f: cap([-0.6, 0.66, 0.2], [-1.2, 1.2, 0.35], 0.17, 0.11), k: 0.1 }, { f: ell(0, 0.86, 0.78, 0.17, 0.14, 0.2), k: 0.05 }]), lo: [-1.5, -0.1, -1.3], hi: [1.5, 2.15, 1.35], cell: 0.055, tris: 3000, rough: 0.35, c: (x, y) => mix(H('#c8301e'), H('#ff6a48'), smooth(0.2, 1.9, y)) },
  { g: T(sheet((u, v) => { const a = u * 2 * PI; return [cos(a) * (0.79 + 0.02 * sin(a * 12)), 1.5 + v * 0.22 + 0.07 * sin(a), sin(a) * (0.735 + 0.02 * sin(a * 12))]; }, 40, 2, 0.05), 0, 0, 0), c: (x, y, z) => (sin(atan2(z, x) * 16) > 0.5 ? H('#4a7ac8') : H('#ffffff')), rough: 0.9 },
  { g: join(T(ball(0.15, 9, 7), 0.7, 1.63, 0.35), T(lathe([[0.04, 0], [0.16, 0.34], [0, 0.36]], 7), 0.74, 1.66, 0.36, 0, 0, -0.9), T(lathe([[0.04, 0], [0.16, 0.34], [0, 0.36]], 7), 0.72, 1.66, 0.38, 0, 0, -0.1)), ...P('#ffffff', 0.9) },
  { g: S(T(ball(0.15, 12, 9), 0.3, 1.22, 0.66, 0, 0.4, 0, 1, 1.2, 0.5)), ...P('#ffffff', 0.2, { glow: 0.3 }) },
  { g: S(T(ball(0.085, 10, 8), 0.29, 1.21, 0.735, 0, 0.4, 0, 1, 1.25, 0.5)), ...P('#1c1420', 0.1) },
  { g: T(torus(0.085, 0.04, 14, 6), 0, 0.87, 0.97), ...P('#ff9a7a', 0.4) },
  { g: join(...[-1, 1].map((s) => T(cyl(0.03, 1.3, 6, 0), s * 1.2, 1.55, 0.36, 0, 0, -s * 0.12))), ...P('#e8c68a', 0.7) },
  { g: join(...[-1, 1].flatMap((s) => many(3, (i) => T(ball(0.22, 12, 9), s * (1.2 + i * 0.045), 1.5 + i * 0.38, 0.36)))), ...P('#c87a32', 0.45) },
  { g: join(...[-1, 1].flatMap((s) => many(3, (i) => T(ball(0.215, 12, 6), s * (1.2 + i * 0.045), 1.56 + i * 0.38, 0.36, 0, 0, 0, 1, 0.75, 1)))), ...P('#5a2414', 0.15) },
] };
/** 金魚：撈金魚的招牌，胖胖的、尾巴像裙子 */
const goldfish = (k = 1, o = {}) => [
  { f: combine([{ f: ell(0, 0.9, 0.15, 0.56, 0.58, 0.74), k: 0.1 }, { f: ell(0, 1.02, -0.5, 0.26, 0.3, 0.36), k: 0.2 }, { f: ell(0, 1.5, 0.0, 0.07, 0.3, 0.42, [0.35, 0, 0]), k: 0.1 }]), lo: [-0.8, 0.1, -1.0], hi: [0.8, 2.0, 1.05], cell: 0.05, tris: 1600, rough: 0.55, glow: o.glow ?? 0.15, c: (x, y, z) => mix(H('#fff3e2'), mix(H('#ff3a1e'), H('#ff7a2c'), 0.5 + 0.5 * sin(z * 5)), smooth(0.55, 0.86, y + 0.12 * sin(z * 6 + x * 4))) },
  { g: join(...[[0.5, 0.3], [-0.5, 0.3], [0.32, -0.5], [-0.32, -0.5]].map(([sx, q]) => sheet((u, v) => { const a = (u - 0.5) * 1.5 + q * 0.9; const r = 0.07 + v * 1.1; return [sx * (0.2 + v * 1.1), 1.02 + sin(a) * r + 0.07 * sin(u * PI * 5) * v, -0.66 - cos(a) * r]; }, 12, 5, 0.03))), c: (x, y, z) => mix(H('#f2421e'), H('#ffc9a6'), smooth(-1.25, -1.95, z)), rough: 0.5, glow: o.glow ?? 0.2 },
  { g: S(sheet((u, v) => [0.48 + v * 0.55, 0.62 - v * 0.35 + 0.05 * sin(u * 12) * v, 0.3 - u * 0.5 * (0.4 + v) - v * 0.2], 6, 4, 0.03)), ...P('#ff6a3a', 0.5, { glow: o.glow ?? 0.15 }) },
  { g: S(T(ball(0.2, 14, 10), 0.46, 1.08, 0.5, 0, 0.9, 0, 1, 1, 0.55)), ...P('#ffffff', 0.5, { glow: 0.25 }) },
  { g: S(T(ball(0.125, 12, 9), 0.535, 1.08, 0.555, 0, 0.9, 0, 1, 1, 0.5)), ...P('#1c1420', 0.35) },
  { g: T(torus(0.09, 0.035, 12, 6), 0, 0.82, 0.88, 0.1), ...P('#ff8a5a', 0.4) },
];
/** 蘋果糖：三支，亮晶晶的 */
const apple = { lod: true, err: 0.02, parts: [
  ...[[0, 1.75, 0, 0.62, 0], [-0.82, 1.3, 0.1, 0.52, 0.28], [0.82, 1.35, 0.1, 0.52, -0.28]].flatMap(([x, y, z, r, a]) => [
    { g: T(lathe(sleek([[0, -r * 0.8], [r * 0.5, -r * 0.9], [r, -r * 0.1], [r * 0.9, r * 0.55], [r * 0.42, r * 0.82], [0, r * 0.62]], 4), 22, 2), x, y, z), ...P(x ? '#e8243a' : '#d8142c', 0.28, { glow: 0.28 }) },
    { g: T(cyl(0.05, 1.7, 7, 0), x * 0.86, y - 0.95, z, 0, 0, a), ...P('#e8c68a', 0.7) },
    { g: T(ball(0.13, 8, 6), x - r * 0.42, y + r * 0.34, z + r * 0.72, 0, 0, 0.6, 0.7, 1.5, 0.4), ...P('#ffffff', 0.1, { glow: 0.8 }) },
    { g: T(ball(r * 0.34, 9, 5), x, y - r * 0.86, z, 0, 0, 0, 1.3, 0.35, 1.3), ...P('#ff6a6a', 0.1, { glow: 0.3 }) },
  ]),
  { g: T(pad(2.5, 0.22, 0.8, 0.08, 2), 0, 0.1, 0), ...P('#d8a468', 0.8, { grain: 'wood' }) },
] };
/** 棉花糖 */
const cotton = { lod: true, err: 0.03, parts: [
  { f: (x, y, z) => combine([{ f: ell(0, 1.65, 0, 0.9, 0.82, 0.82) }, ...ring(6, (a, i) => ({ f: ell(cos(a) * 0.55, 1.5 + 0.3 * sin(i * 2.1), sin(a) * 0.5, 0.5, 0.48, 0.48), k: 0.14 })), { f: ell(0, 2.35, 0, 0.52, 0.42, 0.5), k: 0.14 }])(x, y, z) - 0.05 * sin(x * 7 + y * 3) * sin(y * 8) * sin(z * 7), lo: [-1.3, 0.6, -1.2], hi: [1.3, 2.95, 1.2], cell: 0.07, tris: 1900, rough: 1, grain: 'snow', glow: 0.14, c: (x, y) => mix(H('#ff9ac4'), H('#ffe6f2'), 0.5 + 0.5 * sin(y * 4 + x * 2)) },
  { g: T(lathe([[0.05, 0], [0.16, 1.05], [0.1, 1.1]], 9), 0, 0, 0), ...P('#fff6e6', 0.8) },
  ...face(1.55, 0.94, 1.25, { cheek: 0.1, turn: 0.4, blush: '#ff6a9a' }),
] };
/** 狐狸面具 */
const mask = { lod: true, err: 0.02, parts: [
  { f: combine([{ f: ell(0, 1.0, 0, 0.78, 0.74, 0.34), k: 0.1 }, { f: ell(0, 0.68, 0.16, 0.3, 0.3, 0.42), k: 0.16 }, { f: cap([0.46, 1.5, 0], [0.66, 2.12, 0], 0.27, 0.06), k: 0.1 }, { f: cap([-0.46, 1.5, 0], [-0.66, 2.12, 0], 0.27, 0.06), k: 0.1 }]), lo: [-1, 0.1, -0.45], hi: [1, 2.3, 0.75], cell: 0.045, tris: 1700, rough: 0.35, glow: 0.2, c: H('#fffaf2') },
  { g: S(T(lathe([[0.16, 0], [0, 0.42]], 4, 1), 0.545, 1.62, 0.13, 0.05, 0.3, -0.3, 1, 1, 0.5)), ...P('#e0352a', 0.5) },
  { g: S(T(ball(0.19, 14, 7), 0.32, 1.1, 0.31, 0, 0.35, 0.38, 1.15, 0.3, 0.35)), ...P('#1c1420', 0.3) },
  { g: join(S(T(ball(0.2, 12, 6), 0.34, 1.24, 0.28, 0, 0.35, 0.4, 1.25, 0.24, 0.35)), S(T(ball(0.17, 10, 6), 0.5, 0.78, 0.25, 0, 0.7, 0.3, 1.2, 0.3, 0.35)), S(T(ball(0.15, 10, 6), 0.48, 0.66, 0.24, 0, 0.7, 0.3, 1.1, 0.28, 0.35)), T(ball(0.13, 10, 7), 0, 1.45, 0.27, 0, 0, 0, 0.55, 1.35, 0.4)), ...P('#e0352a', 0.4) },
  { g: T(ball(0.085, 10, 7), 0, 0.76, 0.58, 0, 0, 0, 1.2, 0.85, 0.7), ...P('#1c1420', 0.3) },
  { g: join(...[-1, 1].map((s) => T(torus(0.11, 0.022, 12, 5, PI), s * 0.1, 0.6, 0.52, 0, s * 0.3, PI))), ...P('#e0352a', 0.4) },
] };
/** 水球（溜溜球） */
const yoyoG = (r, y, c, c2) => [
  { g: T(ball(r, 20, 14), 0, y, 0, 0, 0, 0, 1, 1.04, 1), ...P(c, 0.1, { glow: 0.14 }) },
  { g: join(...[[0.3, 0.06], [-0.12, 0.045]].map(([h, w]) => sheet((u, v) => { const a = u * 2 * PI; const e = h + (v - 0.5) * w * 4 + 0.13 * sin(a * 3 + h * 9); const R = r * 1.012 * Math.sqrt(max(0, 1 - e * e)); return [cos(a) * R, y + e * r * 1.05, -sin(a) * R]; }, 24, 2, 0, 1))), ...P('#ffffff', 0.15, { glow: 0.2 }) },
  { g: T(torus(r * 0.84, r * 0.045, 24, 6), 0, y - r * 0.53, 0, PI / 2), ...P(c2, 0.2, { glow: 0.2 }) },
  { g: T(lathe([[0.05, 0], [0.09, 0.07], [0.03, 0.13]], 8), 0, y + r * 1.02, 0), ...P(c, 0.3) },
];
const tops = {
  topTai: tai,
  topIce: ice,
  topTako: tako,
  topFish: { lod: true, err: 0.02, parts: goldfish() },
  topApple: apple,
  topWata: cotton,
  topMask: mask,
  /** 隧道裡在空中游來游去的金魚：自己微微發光 */
  kingyo: { lod: true, err: 0.03, low: 0.02, parts: goldfish(1, { glow: 0.5 }) },
};

/* ------------------------------------------------------------ 燈 */
const ribs = (r, h, n = 9) => lathe(many(n * 2 + 1, (i) => { const t = i / (n * 2); const e = (t * 2 - 1); return [r * (0.52 + 0.48 * (1 - abs(e) ** 2.6) ** 0.7) * (1 - 0.035 * (i % 2)), (t - 0.5) * h]; }), 16, 1);
const lights = {
  /** 掛在繩子上的燈籠（原點在中心上方） */
  chochin: { lod: true, err: 0.03, low: 0.06, parts: [
    { g: ribs(0.5, 1.12), c: H('#ffffff'), tint: 0.5, rough: 0.55, glow: 2.2 },
    { g: join(...[-1, 1].map((s) => T(cyl(0.29, 0.15, 14, 0.02), 0, s * 0.6, 0)), T(cyl(0.02, 0.34, 5, 0), 0, 0.8, 0)), ...P(INK, 0.5) },
    { g: T(lathe([[0.02, 0], [0.07, -0.42], [0, -0.43]], 7), 0, -0.68, 0), ...P('#f2b740', 0.6) },
  ] },
  /** 大大的紅燈籠 */
  bigLan: { lod: true, err: 0.03, parts: [
    { g: ribs(1.35, 3.3, 15), c: (x, y) => mix(H('#f0341c'), H('#ff6a3a'), 0.5 + 0.5 * cos(y * 1.4)), rough: 0.55, glow: 1.25 },
    { g: join(...[-1, 1].map((s) => T(cyl(0.84, 0.4, 20, 0.04), 0, s * 1.76, 0)), T(cyl(0.05, 0.9, 6, 0), 0, 2.3, 0)), ...P(INK, 0.45) },
    { g: join(...[-1, 1].map((s) => T(torus(0.85, 0.05, 20, 6), 0, s * 1.6, 0, PI / 2))), ...GOLD },
  ] },
  /** 石燈籠 */
  toro: { lod: true, err: 0.03, parts: [
    { g: join(T(lathe([[0.62, 0], [0.62, 0.2], [0.46, 0.34], [0.24, 0.44], [0.2, 1.15], [0.3, 1.3], [0.56, 1.42], [0.56, 1.56]], 6, 0.4), 0, 0, 0), T(lathe([[0.86, 2.14], [0.84, 2.24], [0.34, 2.6], [0.16, 2.66], [0.2, 2.8], [0.13, 2.96], [0, 3.06]], 6, 0.4), 0, 0, 0), ...ring(6, (a) => T(slab(0.09, 0.64, 0.09), cos(a) * 0.42, 1.86, sin(a) * 0.42))), ...P('#a39eac', 0.95, { grain: 'rock' }) },
    { g: T(lathe([[0.37, 1.56], [0.37, 2.16]], 6, 0.3), 0, 0, 0), c: H('#ffc46e'), rough: 0.5, glow: 2.6 },
  ] },
  /** 路邊的紙燈：木架、亮亮的紙 */
  andon: { lod: true, err: 0.02, parts: [
    { g: at(0, 0.86, 0, 0.46, 0.84, 0.46), c: (x, y) => mix(H('#ff9a3e'), H('#ffe6ac'), smooth(0.45, 1.3, y)), rough: 0.6, glow: 1.9 },
    { g: join(...[-1, 1].flatMap((a) => [-1, 1].map((b) => at(a * 0.25, 0.68, b * 0.25, 0.06, 1.36, 0.06))), ...[0.42, 0.86, 1.3].flatMap((y) => [-1, 1].flatMap((s) => [at(0, y, s * 0.25, 0.5, 0.05, 0.05), at(s * 0.25, y, 0, 0.05, 0.05, 0.5)])), T(lathe([[0.48, 0], [0.5, 0.05], [0.12, 0.26], [0, 0.27]], 4, 0.4), 0, 1.36, 0, 0, PI / 4, 0)), ...P('#5a3426', 0.7) },
  ] },
  /** 竿燈：一根長長的竹竿，掛著四十幾顆燈籠 */
  kanto: (() => {
    const rows = [[10.9, 2], [9.95, 4], [8.95, 6], [7.95, 6], [6.95, 6], [5.95, 6], [4.95, 6], [3.95, 4]];
    const l = rows.flatMap(([y, n]) => many(n, (i) => [(i - (n - 1) / 2) * 0.86, y]));
    return { lod: true, err: 0.04, low: 0.03, parts: [
      ...[['0', 8, 6], ['1', 6, 4], ['2', 4, 3]].map(([lv, a, b]) => ({ g: join(...l.map(([x, y]) => T(ball(0.34, a, b), x, y - 0.42, 0, 0, 0, 0, 1, 1.22, 1))), c: (x, y) => mix(H('#ff7a2c'), H('#ffd98a'), 0.5 + 0.5 * sin(y * 7 + x)), rough: 0.5, glow: 2.1, lv, keep: 1 })),
      { g: join(...l.flatMap(([x, y]) => [T(cyl(0.16, 0.09, 8, 0), x, y - 0.02, 0), T(cyl(0.16, 0.09, 8, 0), x, y - 0.83, 0)])), ...P(INK, 0.5), lv: '0' },
      { g: join(T(lathe([[0.1, 0], [0.08, 6], [0.05, 12.4]], 8, 1), 0, 0, 0), ...rows.map(([y, n]) => T(cyl(0.045, n * 0.86 + 0.1, 6, 0), 0, y + 0.06, 0, 0, 0, PI / 2))), ...P('#c9b05a', 0.6) },
      { g: join(...[-1, 1].map((s) => T(ext([[0, 0], [0.5, -0.16], [0.42, -0.62], [0.62, -0.66], [0.5, -1.1], [0.2, -0.7], [0.1, -0.3]], 0.02, 0), 0, 12.3, 0, 0, s > 0 ? 0 : PI, 0))), ...P('#ffffff', 0.9, { glow: 0.3 }) },
      { g: T(pad(1.5, 0.5, 1.5, 0.1, 2), 0, 0.2, 0), ...P('#7a5238', 0.85, { grain: 'wood' }) },
    ] };
  })(),
  /** 七夕彩球：一顆紙花球，底下一圈長長的彩帶（顏色由遊戲決定）。原點是掛的地方 */
  fuki7: { lod: true, err: 0.03, low: 0.03, parts: [
    { g: T(sheet((u, v) => { const a = u * 2 * PI; const b = (v - 0.5) * PI; const r = 0.92 * (1 + 0.07 * sin(a * 9) * sin(b * 9)); return [cos(a) * cos(b) * r, sin(b) * r, sin(a) * cos(b) * r]; }, 40, 18, 0, 1), 0, -1.15, 0), c: (x, y, z) => mix(H('#ffffff'), H('#ffe2a0'), smooth(-0.3, 0.9, sin(atan2(z, x) * 9) * sin((y + 1.15) * 11))), tint: 0.5, rough: 0.7, glow: 0.5 },
    { g: join(...ring(14, (a, i) => { const l = 3.3 + 0.5 * (i % 3); return T(sheet((u, v) => [(u - 0.5) * 0.3, -1.75 - l * v, 0.62 + 0.10 * sin(v * 7 + i) * v + 0.12 * v], 1, 7, 0.02), 0, 0, 0, 0, a, 0); })), c: (x, y, z) => (floor(-y * 1.15) % 3 === 2 ? H('#fff2c0') : H('#ffffff')), tint: 0.5, rough: 0.7, glow: 0.45 },
    { g: T(cyl(0.03, 0.5, 5, 0), 0, -0.1, 0), ...P(INK, 0.5) },
  ] },
  /** 路邊的燈籠柱：一支朱紅小柱子，伸出來的手臂掛一顆燈籠 */
  pole: { lod: true, err: 0.02, low: 0.02, parts: [
    { g: join(T(lathe([[0.1, 0], [0.085, 1.4], [0.075, 2.75], [0, 2.8]], 10, 1), 0, 0, 0), tube([[0, 2.6, 0], [0, 2.86, 0.2], [0, 2.84, 0.62]], 0.05, 8, 6)), ...P('#c8331c', 0.5) },
    { g: T(ribs(0.36, 0.86, 7), 0, 2.28, 0.6), c: (x, y, z) => mix(H('#ff5a30'), H('#ffb060'), smooth(0.2, 0.0, abs(y - 2.28))), rough: 0.55, glow: 1.9 },
    { g: join(...[-1, 1].map((q) => T(cyl(0.2, 0.1, 10, 0.02), 0, 2.28 + q * 0.45, 0.6))), ...P(INK, 0.5), lv: '01' },
  ] },
  /** 扇燈籠的台車：木輪、紅白布幕、一排小燈籠。扇面在 neputa.js */
  dais: { lod: true, err: 0.03, low: 0.03, parts: [
    { g: join(T(pad(6.0, 0.34, 2.3, 0.08, 2), 0, 1.5, 0), T(pad(5.2, 0.2, 1.9, 0.08, 2), 0, 0.62, 0), at(0, 2.0, 0, 1.5, 0.8, 0.5), ...[-1, 1].map((q) => at(q * 2.3, 2.0, 0, 0.24, 0.9, 0.24))), ...P('#8a4a26', 0.8, { grain: 'wood' }) },
    { g: join(...[-1, 1].map((q) => sheet((u, v) => [(u - 0.5) * 5.9, 1.36 - v * 0.95 + 0.0, q * (1.16 + 0.05 * sin(u * 50) * v)], 40, 1, 0, -q))), c: (x) => (floor(x * 1.35 + 40) % 2 ? H('#fff4e0') : H('#d8301f')), rough: 0.9, glow: 0.25 },
    { g: join(...[-1, 1].flatMap((q) => [-1.9, 1.9].map((x) => T(torus(0.46, 0.11, 18, 7), x, 0.5, q * 0.98))), ...[-1.9, 1.9].map((x) => T(cyl(0.1, 2.2, 8, 0), x, 0.5, 0, PI / 2))), ...P('#4a2c1c', 0.7) },
    { g: join(...many(8, (i) => T(ribs(0.24, 0.52, 5), (i - 3.5) * 0.74, 1.98, 1.02))), c: (x) => (floor(x / 0.74 + 20) % 2 ? H('#ffdf9a') : H('#ff6a3a')), rough: 0.5, glow: 1.9 },
  ] },
  /** 風鈴：玻璃鐘，底下一張紙條（顏色由遊戲決定）。原點在頂端 */
  furin: { lod: true, err: 0.02, parts: [
    { g: T(lathe(sleek([[0, 0], [0.16, -0.03], [0.27, -0.16], [0.29, -0.34], [0.24, -0.42]], 3), 14, 2), 0, 0, 0), ...P('#d4f0f4', 0.06, { glow: 0.55 }) },
    { g: T(torus(0.25, 0.028, 14, 5), 0, -0.4, 0, PI / 2), c: H('#ffffff'), tint: 0.5, rough: 0.2, glow: 0.6 },
    { g: at(0, -0.92, 0, 0.17, 0.62, 0.012), c: H('#ffffff'), tint: 0.5, rough: 0.8, glow: 0.5 },
    { g: T(cyl(0.008, 0.5, 4, 0), 0, -0.4, 0), ...P('#ffffff', 0.8) },
  ] },
};

/* ------------------------------------------------------------ 廣場：太鼓台、大太鼓、神轎、放煙火的筒子 */
const maku = (w, h, x, y, z, ry, n) => [0, 1].map((k) => ({ g: T(join(...many(n, (i) => i).filter((i) => i % 2 === k).map((i) => sheet((u, v) => [((i + u) / n - 0.5) * w, -v * h, 0.06 * sin((i + u) * PI) * v], 3, 2, 0.02))), x, y, z, 0, ry, 0), ...P(k ? '#ffffff' : '#d8301f', 0.9, { glow: 0.16 }) }));
const drum = (R, l, y, z = 0, rx = 0, dot = '#d8402c') => [
  { g: T(latheZ(sleek([[R * 0.86, -l / 2], [R * 1.05, -l * 0.25], [R * 1.1, 0], [R * 1.05, l * 0.25], [R * 0.86, l / 2]], 3), 26, 1), 0, y, z, rx), ...P('#a8401f', 0.3, { grain: 'wood' }) },
  { g: join(...[-1, 1].map((s) => T(latheZ([[R * 0.88, 0], [R * 0.86, 0.02], [R * 0.44, 0.03], [R * 0.36, 0.03], [R * 0.3, 0.03], [0, 0.03]], 26, 1), 0, y, z + (s * l) / 2, rx + (s < 0 ? PI : 0)))), rough: 0.6, c: (x, yy, zz) => { const r = hypot(x, yy - y) / R; return r < 0.31 ? H(dot) : H('#fbf0d8'); } },
  { g: join(...[-1, 1].flatMap((s) => ring(22, (a) => T(ball(R * 0.05, 6, 4), cos(a) * R * 0.94, y + sin(a) * R * 0.94, z + s * (l / 2 - 0.07 * R))))), ...P('#2a2026', 0.4) },
];
const plaza = {
  yagura: { lod: true, err: 0.05, low: 0.02, parts: [
    { g: join(...[-1, 1].flatMap((a) => [-1, 1].map((b) => at(a * 2.5, 4.4, b * 2.5, 0.3, 8.8, 0.3))), ...[3.1, 6.0].map((y) => at(0, y, 0, 5.9, 0.24, 5.9)), ...many(4, (k) => T(join(T(slab(0.16, 6.4, 0.14), 0, 1.5, 2.5, 0, 0, PI / 2 - 0.55), T(slab(0.16, 6.4, 0.14), 0, 1.5, 2.5, 0, 0, -PI / 2 + 0.55)), 0, 0, 0, 0, (k * PI) / 2, 0))), ...P('#a8683e', 0.85, { grain: 'wood' }) },
    ...many(4, (k) => k).flatMap((k) => { const g = (k * PI) / 2; return [...maku(5.6, 1.15, sin(g) * 2.95, 3.0, cos(g) * 2.95, g, 10), ...maku(5.6, 1.2, sin(g) * 2.95, 5.9, cos(g) * 2.95, g, 10)]; }),
    { g: join(...many(4, (k) => T(join(...[3.72, 6.62].map((y) => at(0, y, 2.85, 5.8, 0.12, 0.12)), ...[3.45, 6.35].flatMap((y) => many(7, (i) => at((i - 3) * 0.95, y, 2.85, 0.11, 0.7, 0.11)))), 0, 0, 0, 0, (k * PI) / 2, 0))), ...P('#d2412c', 0.5, { glow: 0.12 }) },
    ...drum(1.05, 1.9, 7.45, 0.3),
    { g: join(...[-1, 1].map((s) => T(slab(0.2, 1.7, 0.2), s * 0.75, 6.7, 0.3, 0, 0, s * 0.4))), ...P('#5a3426', 0.8) },
    ...hip(7.6, 7.6, 1.2, 1.2, 8.75, 1.9, 0.7, 13),
    { g: T(lathe([[0.3, 0], [0.42, 0.24], [0.2, 0.5], [0.26, 0.72], [0, 1.1]], 12), 0, 10.6, 0), ...GOLD },
    { g: join(...many(4, (k) => T(join(...lans(many(6, (i) => (i - 2.5) * 1.05), 8.3, 3.2, 0.3)), 0, 0, 0, 0, (k * PI) / 2, 0))), c: (x, y, z) => (floor((x + z) * 0.95 + 40) % 2 ? H('#fff0cf') : H('#ff5a34')), rough: 0.5, glow: 2.3 },
  ] },
  taiko: { lod: true, err: 0.03, parts: [
    ...drum(1.25, 2.1, 1.95, 0, -0.12),
    { g: join(...[-1, 1].flatMap((s) => [T(slab(0.2, 2.3, 0.24), s * 0.9, 0.85, 0.35, 0.25, 0, -s * 0.42), T(slab(0.2, 2.3, 0.24), s * 0.9, 0.85, -0.35, -0.25, 0, -s * 0.42)]), at(0, 0.34, 0, 2.2, 0.16, 0.2)), ...P('#5a3426', 0.85, { grain: 'wood' }) },
  ] },
  mikoshi: { lod: true, err: 0.03, low: 0.02, parts: [
    { g: join(...[-0.62, 0.62].map((x) => T(cyl(0.12, 5.6, 10, 0.03), x, 1.15, 0, PI / 2)), ...[-1.9, 1.9].map((z) => T(cyl(0.11, 3.4, 10, 0.03), 0, 1.3, z, 0, 0, PI / 2))), ...P('#e8c68a', 0.6, { grain: 'wood' }) },
    { g: join(at(0, 1.5, 0, 2.0, 0.4, 2.0), at(0, 2.5, 0, 1.3, 1.5, 1.3)), ...P('#2a2026', 0.25) },
    { g: join(...many(4, (k) => T(join(at(0, 1.5, 1.01, 1.9, 0.12, 0.05), at(0, 2.5, 0.68, 0.9, 1.1, 0.06), ...[-0.62, 0.62].map((x) => T(cyl(0.07, 1.5, 8, 0), x, 2.5, 0.66))), 0, 0, 0, 0, (k * PI) / 2, 0)), T(lathe([[0.1, 0], [0.24, 0.2], [0.12, 0.44], [0.2, 0.6], [0, 0.72]], 12), 0, 4.35, 0), T(tube([[0, 5.0, -0.3], [0, 5.35, 0], [0, 5.6, 0.34], [0, 5.5, 0.52]], (t) => 0.15 * (1 - 0.6 * t), 10, 7), 0, 0, 0), ...[-1, 1].map((s) => T(ext([[0, 0], [0.9, 0.55], [0.76, 0.16], [0.94, 0.06], [0.6, -0.12]], 0.05, 0.01), s * 0.08, 5.3, 0, 0, s > 0 ? -0.5 : PI + 0.5, 0))), ...GOLD, glow: 0.5 },
    { g: sheet((u, v) => { const a = u * 2 * PI + PI / 4; const q = (k) => sign(k) * min(1, abs(k) * 1.35); const r = 1.55 * (1 - v) + 0.2 * v; return [q(cos(a)) * r, 3.3 + 1.05 * v ** 0.7 + 0.42 * (1 - v) ** 2 * abs(sin(a * 2 + PI / 2)) ** 0 * max(0, abs(q(cos(a))) + abs(q(sin(a))) - 1.5) * 2, q(sin(a)) * r]; }, 48, 6, 0.06), ...P('#c8302a', 0.3, { glow: 0.2 }) },
    { g: join(...[-1, 1].flatMap((a) => [-1, 1].map((b) => T(lathe([[0.03, 0], [0.13, -0.7], [0.15, -0.95], [0, -0.96]], 8), a * 1.4, 3.55, b * 1.4)))), ...P('#a84ac8', 0.7, { glow: 0.2 }) },
  ] },
  mortar: { lod: true, err: 0.03, parts: [
    { g: join(...many(6, (i) => T(lathe([[0.3, 0], [0.3, 1.7 + 0.25 * (i % 3)], [0.24, 1.7 + 0.25 * (i % 3)], [0.24, 1.2]], 14, 0.5), (i % 3 - 1) * 0.86, 0.1, i < 3 ? 0.45 : -0.45))), ...P('#4a4656', 0.45, { metal: 0.4 }) },
    { g: join(...[0.5, 1.25].flatMap((y) => [0.85, -0.85, 0].map((z) => at(0, y, z, 2.9, 0.16, 0.14)))), ...P('#c9905a', 0.8, { grain: 'wood' }) },
    { g: join(...many(6, (i) => T(torus(0.3, 0.05, 14, 6), (i % 3 - 1) * 0.86, 1.78 + 0.25 * (i % 3), i < 3 ? 0.45 : -0.45, PI / 2))), ...P('#d8301f', 0.5) },
  ] },
  /** 紅傘和鋪著紅布的長椅 */
  kasa: { lod: true, err: 0.03, parts: [
    { g: sheet((u, v) => { const a = u * 2 * PI; const r = 1.95 * v; return [cos(a) * r, 3.5 - 0.95 * v ** 1.5 - 0.05 * abs(sin(a * 12)) * v, sin(a) * r]; }, 48, 6, 0.04), c: (x, y, z) => (abs(hypot(x, z) - 1.3) < 0.14 ? H('#fff3dc') : H('#d8301f')), rough: 0.7, glow: 0.3 },
    { g: join(T(cyl(0.06, 3.7, 8, 0), 0, 1.85, 0), T(lathe([[0.14, 0], [0.1, 0.2], [0, 0.25]], 8), 0, 3.5, 0)), ...P('#5a3426', 0.7) },
    { g: T(pad(2.4, 0.16, 0.9, 0.05, 2), 1.0, 0.55, 0.6), ...P('#d8301f', 0.9) },
    { g: join(...[-0.9, 0.9].flatMap((x) => [0.3, -0.3].map((z) => at(1.0 + x, 0.25, 0.6 + z, 0.1, 0.5, 0.1)))), ...P('#7a5238', 0.85) },
    { g: join(...many(3, (i) => T(ball(0.1, 9, 7), 0.6 + i * 0.16, 0.76, 0.6)), T(cyl(0.16, 0.05, 12, 0.01), 0.76, 0.66, 0.6)), c: (x) => [H('#ff9ab4'), H('#ffffff'), H('#9fc870')][clamp(Math.round((x - 0.6) / 0.16), 0, 2)], rough: 0.5 },
  ] },
};

/* ------------------------------------------------------------ 草木 */
const pads = [[0.2, 3.1, 0.1, 1.5, 0.5, 1.3], [-1.3, 2.4, 0.4, 1.15, 0.42, 1.0], [1.35, 2.2, -0.3, 1.2, 0.42, 1.05], [0.6, 4.1, -0.1, 1.15, 0.46, 1.0], [-0.5, 4.9, 0.1, 0.85, 0.42, 0.8]];
const nature = {
  /** 松樹：彎彎的樹幹、一朵一朵平平的葉子 */
  matsu: { lod: true, err: 0.05, low: 0.07, parts: [
    { g: join(tube([[0, -0.2, 0], [0.25, 0.9, 0.05], [-0.15, 1.9, 0], [0.3, 2.9, 0], [0.1, 3.9, 0], [-0.3, 4.7, 0]], (t) => 0.3 - 0.2 * t, 20, 8), tube([[0, 1.7, 0], [-0.7, 2.0, 0.2], [-1.3, 2.25, 0.4]], (t) => 0.12 - 0.06 * t, 8, 6), tube([[0.1, 1.6, 0], [0.8, 1.8, -0.15], [1.35, 2.05, -0.3]], (t) => 0.12 - 0.06 * t, 8, 6)), ...P('#6b4636', 0.95, { grain: 'wood' }) },
    { f: (x, y, z) => combine(pads.map(([a, b, c, r, h, q], i) => ({ f: ell(a, b, c, r, h, q), k: i ? 0.05 : 0 })))(x, y, z) - 0.05 * sin(x * 7) * sin(y * 6) * sin(z * 7), lo: [-2.7, 1.6, -1.6], hi: [2.8, 5.6, 1.7], cell: 0.1, tris: 1900, tint: 1, rough: 0.9, c: (x, y, z, n) => mix(H('#6a7468'), H('#ffffff'), clamp(0.3 + 0.7 * n[1])) },
  ] },
  /** 櫻花樹：深色的樹幹分成三股，撐開一把蓬蓬的粉紅色大傘 */
  sakura: { lod: true, err: 0.05, low: 0.085, parts: [
    { g: join(tube([[0, -0.3, 0], [0.08, 0.7, 0.04], [-0.06, 1.5, 0], [0.1, 2.5, 0.05], [0.05, 3.6, 0]], (t) => 0.3 - 0.17 * t, 12, 8), ...[[-1.5, 3.3, 0.5], [1.55, 3.2, -0.35], [0.2, 3.3, 1.5]].map(([a, b, c]) => tube([[0, 1.35, 0], [a * 0.42, 1.95, c * 0.42], [a * 0.78, 2.6, c * 0.78], [a, b, c]], (t) => 0.17 - 0.1 * t, 7, 6))), ...P('#4d3530', 0.95, { grain: 'wood' }) },
    { f: (x, y, z) => combine([{ f: ell(0, 4.15, 0, 1.85, 1.15, 1.8) }, { f: ell(0.25, 4.95, -0.1, 1.15, 0.85, 1.1), k: 0.1 }, ...ring(6, (a, i) => ({ f: ell(cos(a) * 1.75, 3.55 + 0.34 * sin(i * 2.3), sin(a) * 1.7, 1.08 + 0.14 * cos(i * 1.7), 0.82, 1.05), k: 0.08 }))])(x, y, z) - 0.13 * sin(x * 4.6 + 1) * sin(y * 5.1) * sin(z * 4.3) - 0.05 * sin(x * 8.2) * sin(y * 7.4 + 2) * sin(z * 8.6), lo: [-3.3, 2.3, -3.3], hi: [3.3, 6.1, 3.3], cell: 0.14, tris: 1700, tint: 0.5, rough: 0.95, grain: 'bloom', c: (x, y, z, n) => mix(H('#f2b4cb'), H('#ffffff'), clamp(0.46 + 0.36 * n[1] + 0.24 * smooth(3, 5.4, y))) },
  ] },
  /** 竹子一叢 */
  takeG: { lod: true, err: 0.04, low: 0.04, parts: [
    { g: join(...many(7, (i) => { const [a, r] = [i * 2.4, 0.25 + 0.16 * i]; const h = 7.2 + 1.9 * rnd(i, 1); const l = 0.5 + 0.9 * rnd(i, 2); return tube([[cos(a) * r, -0.2, sin(a) * r], [cos(a) * (r + l * 0.2), h * 0.5, sin(a) * (r + l * 0.2)], [cos(a) * (r + l), h, sin(a) * (r + l)]], (t) => 0.085 - 0.05 * t, 10, 6); })), rough: 0.45, c: (x, y) => mix(H('#5f9a4a'), H('#a6cf6a'), (y * 1.7) % 1 > 0.9 ? 1 : 0.35) },
    { g: join(...many(64, (i) => { const k = i % 7; const [a, r] = [k * 2.4, 0.25 + 0.16 * k]; const h = 7.2 + 1.9 * rnd(k, 1); const l = 0.5 + 0.9 * rnd(k, 2); const t = 0.42 + 0.58 * rnd(i, 4); const b = i * 1.9; const R = r + l * t * t; return T(ball(0.5, 7, 4), cos(a) * R + cos(b) * 0.55, h * t + 0.1, sin(a) * R + sin(b) * 0.55, 0.3 * sin(i), -b, -0.35, 1.25, 0.16, 0.5); })), tint: 1, rough: 0.8, c: (x, y) => mix(H('#8a9a80'), H('#ffffff'), smooth(3, 8.5, y)) },
  ] },
  /** 繡球花 */
  ajisai: { lod: true, err: 0.03, parts: [
    { f: (x, y, z) => combine([{ f: ell(0, 0.34, 0, 0.85, 0.5, 0.75) }, { f: ell(0.5, 0.26, 0.2, 0.5, 0.4, 0.5), k: 0.1 }, { f: ell(-0.5, 0.26, 0.1, 0.5, 0.4, 0.5), k: 0.1 }])(x, y, z) - 0.04 * sin(x * 9) * sin(y * 8) * sin(z * 9), lo: [-1.2, -0.05, -1], hi: [1.2, 1, 1], cell: 0.09, tris: 420, rough: 0.9, c: (x, y) => mix(H('#2f6a3c'), H('#6fae52'), smooth(0, 0.8, y)) },
    { f: (x, y, z) => min(...[[0, 0.82, 0.1, 0.34], [0.58, 0.6, 0.34, 0.3], [-0.56, 0.62, 0.3, 0.31], [0.16, 0.52, 0.72, 0.28], [-0.3, 0.72, -0.4, 0.3], [0.5, 0.7, -0.34, 0.28]].map(([a, b, c, r]) => hypot(x - a, (y - b) * 1.15, z - c) - r)) - 0.032 * sin(x * 21) * sin(y * 21) * sin(z * 21), lo: [-1.1, 0.1, -0.9], hi: [1.1, 1.3, 1.15], cell: 0.05, tris: 1500, tint: 0.5, rough: 0.85, glow: 0.1, c: (x, y, z) => mix(H('#b8b4c8'), H('#ffffff'), 0.5 + 0.5 * sin(x * 21) * sin(z * 21)) },
  ] },
  /** 七夕的竹枝：掛滿彩色紙條 */
  tanaba: { lod: true, err: 0.03, parts: [
    { g: join(tube([[0, -0.2, 0], [0.1, 2.4, 0], [0.5, 4.4, 0], [1.3, 5.6, 0]], (t) => 0.1 - 0.06 * t, 14, 7), ...many(7, (i) => { const t = 0.36 + i * 0.09; const s = i % 2 ? 1 : -1; return tube([[0.12 + t * t * 0.9, t * 5.9, 0], [0.12 + t * t * 0.9 + s * 0.7, t * 5.9 + 0.35, 0.3 * s], [0.12 + t * t * 0.9 + s * 1.2, t * 5.9 + 0.1, 0.45 * s]], 0.03, 6, 5); })), ...P('#7fb256', 0.5) },
    { g: join(...many(34, (i) => { const t = 0.36 + 0.6 * rnd(i, 1); const s = i % 2 ? 1 : -1; const r = 0.3 + rnd(i, 2); return T(ball(0.34, 6, 4), 0.12 + t * t * 0.9 + s * r, t * 5.9 + 0.25, 0.4 * s * r + 0.3 * (rnd(i, 3) - 0.5), 0, i, -0.4, 1.3, 0.14, 0.42); })), ...P('#8fc862', 0.8) },
    { g: join(...many(22, (i) => { const t = 0.34 + 0.6 * rnd(i, 5); const s = i % 2 ? 1 : -1; const r = 0.3 + 0.85 * rnd(i, 6); return T(slab(0.2, 0.66, 0.015), 0.12 + t * t * 0.9 + s * r, t * 5.9 - 0.3, 0.42 * s * r, 0, rnd(i, 7) * 2 - 1, 0.1 * sin(i)); })), c: (x, y, z) => [H('#ff6a8a'), H('#ffd24a'), H('#b08aff'), H('#ffffff'), H('#ff9a4a')][floor(abs(sin(x * 31 + y * 17 + z * 13)) * 4.99)], rough: 0.8, glow: 0.4 },
  ] },
};

/* ------------------------------------------------------------ 觀眾穿的：背心（法被）、頭上綁的布條、手上的圓扇 */
const wear = {
  happi: { lod: false, parts: [
    { g: sheet((u, v) => { const a = (u - 0.5) * 2 * PI * 0.93 + PI * 1.5; const r = 1.1 - 0.06 * v; const y = 0.14 + v * 0.44; const w = 0.285 + 0.045 * sin(v * PI * 0.8); return [cos(a) * w * r, y, -sin(a) * w * 0.9 * r - 0.0]; }, 22, 4, 0.03), tint: 0.5, rough: 0.9, c: (x, y, z) => (y < 0.2 || (abs(x) < 0.07 && z > 0) ? H('#ffffff') : mix(H('#dcdce6'), H('#ffffff'), 0.5)) },
    { g: T(torus(0.325, 0.036, 22, 6), 0, 0.97, 0.01, PI / 2 + 0.06, 0, 0, 1, 0.9, 1.3), c: (x, y, z) => (sin(atan2(z, x) * 9) > 0.3 ? H('#ffffff') : H('#e0352a')), rough: 0.9 },
    { g: join(T(cyl(0.2, 0.02, 16, 0.004), 0.44, 1.06, 0.18, PI / 2 - 0.1), T(cyl(0.018, 0.3, 5, 0), 0.41, 0.84, 0.17)), ...P('#fff3dc', 0.8, { glow: 0.1 }) },
    { g: T(cyl(0.1, 0.026, 14, 0.004), 0.44, 1.06, 0.18, PI / 2 - 0.1), ...P('#e0352a', 0.8, { glow: 0.1 }) },
  ] },
};

/* ------------------------------------------------------------ 賽道上：障礙和小東西 */
const suikaC = (y0) => (x, y, z) => { const a = atan2(z, x); return cos(a * 8) > 0.4 ? H('#1f5a30') : H('#6fb350'); };
const melon = (x, y, z, r) => [
  { g: T(ball(r, 32, 12), x, y, z, 0, 0, 0, 1, 0.96, 1), rough: 0.25, c: (a, b, c) => suikaC(0)(a - x, b - y, c - z) },
  { g: T(tube([[0, r * 0.9, 0], [0.03, r * 1.14, 0], [0.12, r * 1.24, 0.02]], 0.03, 6, 5), x, y, z), ...P('#5f7a34', 0.7) },
];
const daruma = combine([{ f: ell(0, -0.1, 0, 1.12, 0.98, 1.0), k: 0.1 }, { f: ell(0, 0.42, 0, 0.94, 0.7, 0.88), k: 0.2 }]);
/** 達摩身上的一點：從正前方貼過去 */
const skin = (x, y, out = 0) => { let z = 1.5; for (let i = 0; i < 40; i++) z -= max(0.0005, daruma(x, y, z) * 0.8); return [x, y, z + out]; };
const on = (pts, out = 0) => pts.map(([x, y]) => skin(x, y, out));
const blocks = {
  blkTaiko: { lod: true, err: 0.02, parts: [
    ...drum(0.98, 1.7, 1.12, 0, 0, '#fbf0d8'),
    { g: join(...[-1, 1].flatMap((s) => [0.5, -0.5].map((z) => T(slab(0.22, 0.34, 0.24), s * 0.66, 0.12, z, 0, 0, s * 0.5))), ...[0.5, -0.5].map((z) => at(0, 0.1, z, 1.7, 0.16, 0.2))), ...P('#5a3426', 0.85, { grain: 'wood' }) },
    ...face(1.3, 0.93, 1.5, { cheek: 0.02, turn: 0.1 }),
  ] },
  blkSuika: { lod: true, err: 0.02, parts: [
    { g: join(...[0.16, 0.5].flatMap((y) => [...[-1, 1].map((s) => at(0, y, s * 0.86, 2.0, 0.24, 0.1)), ...[-1, 1].map((s) => at(s * 0.96, y, 0, 0.1, 0.24, 1.8))]), at(0, 0.08, 0, 1.9, 0.1, 1.7), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => at(a * 0.92, 0.36, b * 0.82, 0.16, 0.72, 0.16)))), ...P('#d09a5c', 0.8, { grain: 'wood' }) },
    ...melon(-0.46, 0.78, 0.36, 0.5), ...melon(0.48, 0.76, 0.34, 0.48), ...melon(0.05, 0.76, -0.4, 0.5), ...melon(0.02, 1.48, 0.06, 0.56),
    { g: S(T(ball(0.085, 12, 9), 0.19, 1.55, 0.58, -0.05, 0.35, 0, 1, 1.3, 0.5)), ...P('#1c1420', 0.1) },
    { g: S(T(ball(0.028, 7, 5), 0.17, 1.6, 0.625)), ...P('#ffffff', 0.1, { glow: 0.6 }) },
    { g: T(torus(0.08, 0.024, 12, 6, PI), 0, 1.44, 0.615, 0, 0, PI), ...P('#1c1420', 0.4) },
    { g: S(T(ball(0.08, 9, 6), 0.34, 1.43, 0.52, 0, 0.6, 0, 1.2, 0.7, 0.3)), ...P('#ff8f8f', 0.6) },
  ] },
  /** 大達摩：滾過馬路，中心在原點、軸朝前後 */
  blkDaruma: { lod: true, err: 0.02, parts: [
    { f: daruma, lo: [-1.25, -1.2, -1.15], hi: [1.25, 1.25, 1.15], cell: 0.06, tris: 1900, rough: 0.3, c: (x, y) => mix(H('#c8281c'), H('#ee4a30'), smooth(-0.9, 0.9, y)) },
    { g: sheet((u, v) => { const a = u * 2 * PI; const w = 0.04 + 0.96 * v; return skin(cos(a) * 0.66 * w, 0.24 + sin(a) * 0.56 * w, 0.02); }, 32, 6, 0, -1), ...P('#ffe9cf', 0.5) },
    { g: tube(many(33, (i) => { const a = (i / 32) * 2 * PI; return skin(cos(a) * 0.68, 0.24 + sin(a) * 0.58, 0.01); }), 0.05, 48, 6), ...GOLD, glow: 0.3 },
    { g: S(T(ball(0.19, 14, 10), ...skin(0.27, 0.34), -0.1, 0.25, 0, 1, 1.05, 0.4)), ...P('#ffffff', 0.15, { glow: 0.3 }) },
    { g: S(T(ball(0.1, 12, 9), ...skin(0.25, 0.33, 0.06), -0.1, 0.25, 0, 1, 1.1, 0.4)), ...P('#1c1420', 0.1) },
    { g: S(tube(on([[0.1, 0.55], [0.3, 0.68], [0.5, 0.58]], 0.02), (t) => 0.07 - 0.03 * t, 10, 7)), ...P('#1c1420', 0.6) },
    { g: S(tube(on([[0.05, 0.1], [0.22, 0.06], [0.38, -0.06]], 0.02), (t) => 0.055 - 0.03 * t, 10, 6)), ...P('#1c1420', 0.6) },
    { g: T(torus(0.08, 0.026, 12, 6, PI), ...skin(0, -0.03, 0.01), 0, 0, PI), ...P('#c8281c', 0.4) },
    { g: join(...[-0.5, 0, 0.5].map((x) => tube([[x, -0.42, 0.95 - abs(x) * 0.3], [x * 1.1, -0.66, 0.86 - abs(x) * 0.3], [x * 1.05, -0.86, 0.66 - abs(x) * 0.25]], 0.045, 8, 6)), S(tube([[0.72, -0.1, 0.68], [0.86, -0.3, 0.5], [0.8, -0.55, 0.45]], 0.045, 8, 6))), ...GOLD, glow: 0.3 },
  ] },
  suika: { lod: false, parts: melon(0, 0.42, 0, 0.42) },
  yoyo: { lod: false, parts: [...yoyoG(0.4, 0.4, '#ff6a9a', '#ffd24a')] },
  oke: { lod: false, parts: [
    { g: lathe([[0, 0.05], [0.36, 0.05], [0.44, 0.56], [0.39, 0.56], [0.34, 0.16], [0, 0.16]], 16, 0.5), ...P('#dfae6c', 0.8, { grain: 'wood' }) },
    { g: join(...[0.16, 0.42].map((y) => T(torus(0.39 + (y - 0.16) * 0.15, 0.03, 18, 6), 0, y, 0, PI / 2))), ...P('#d8402c', 0.4) },
    { g: join(...many(5, (i) => T(ball(0.13, 9, 7), cos(i * 1.3) * 0.2, 0.56 + 0.04 * (i % 2), sin(i * 1.3) * 0.2))), ...P('#ff8f3a', 0.4) },
  ] },
};

/* ------------------------------------------------------------ 神社 */
const rope = (x0, x1, y, sag, z, r, n = 40) => tube(many(17, (i) => { const t = i / 16; return [x0 + (x1 - x0) * t, y - sag * (1 - (2 * t - 1) ** 2), z]; }), (t) => r * (0.42 + 0.58 * sin(t * PI)) * (1 + 0.07 * sin(t * 90)), n, 10);
/** 白色的紙垂：一折一折的 */
const shide = (x, y, z, k = 1) => T(ext([[0, 0], [0.3, 0], [0.3, -0.34], [0.5, -0.34], [0.5, -0.7], [0.72, -0.7], [0.72, -1.1], [0.42, -1.1], [0.42, -0.78], [0.2, -0.78], [0.2, -0.42], [0, -0.42]].map(([a, b]) => [(a - 0.36) * k, b * k]), 0.02, 0), x, y, z);
const dog = combine([
  { f: ell(0, 1.02, -0.1, 0.5, 0.62, 0.5), k: 0.1 }, { f: ell(0, 0.72, -0.32, 0.56, 0.5, 0.52), k: 0.2 }, // 身體、屁股
  { f: ell(0, 1.78, 0.14, 0.52, 0.47, 0.47), k: 0.14 }, { f: ell(0, 1.64, 0.52, 0.25, 0.19, 0.24), k: 0.1 }, // 頭、嘴
  ...[-1, 1].flatMap((q) => [
    { f: cap([q * 0.27, 1.1, 0.24], [q * 0.27, 0.42, 0.38], 0.17, 0.15), k: 0.1 }, { f: ell(q * 0.27, 0.36, 0.46, 0.18, 0.12, 0.24), k: 0.06 },
    { f: ell(q * 0.46, 0.5, 0.02, 0.22, 0.28, 0.42), k: 0.1 }, { f: ell(q * 0.48, 0.34, 0.32, 0.17, 0.1, 0.24), k: 0.06 },
    { f: cap([q * 0.3, 2.08, 0.1], [q * 0.4, 2.42, 0.04], 0.16, 0.05), k: 0.07 },
  ]),
  { f: cap([0, 0.9, -0.62], [0, 1.42, -0.72], 0.16, 0.2), k: 0.1 }, { f: cap([0, 1.42, -0.72], [0, 1.52, -0.44], 0.2, 0.13), k: 0.08 }, // 捲捲的尾巴
]);
const STONE = (x, y, z, n) => mix(H('#8d93a0'), H('#c9ccd2'), clamp(0.45 + 0.5 * n[1] + 0.1 * sin(x * 5 + z * 7)));
const shrine = {
  /** 拜殿：朱紅柱子、白牆、亮亮的格子門、層層往上翹的大屋頂，門前一條好粗的注連繩。寬 19、深 13，門朝 +Z */
  haiden: (() => {
    const [W, D, F] = [15, 9, 1.5];
    const px = many(6, (i) => (i / 5 - 0.5) * W);
    const doors = many(5, (i) => lattice(2.5, 3.4, (i - 2) * 3, F + 2.1, D / 2 - 1.55, 0, 6, 7));
    const sides = [-1, 1].flatMap((q) => many(3, (i) => lattice(2.0, 2.2, q * (W / 2 - 0.12), F + 2.7, (i - 1) * 2.7 - 0.6, q * PI / 2, 5, 5)));
    return { lod: true, err: 0.05, low: 0.012, parts: [
      // 石頭台基和階梯
      { g: join(at(0, 0.62, 0, W + 3, 1.24, D + 3), at(0, 1.32, 0, W + 2.2, 0.36, D + 2.2), ...many(5, (i) => at(0, 0.14 + i * 0.27, D / 2 + 3.3 - i * 0.42, 7.2, 0.3, 0.9))), ...P('#a9a5a2', 0.85, { grain: 'rock' }) },
      { g: join(...[-1, 1].map((q) => at(q * 3.95, 0.72, D / 2 + 2.4, 0.5, 1.44, 2.5))), ...P('#8f8b8c', 0.85, { grain: 'rock' }) },
      { g: at(0, F + 2.2, -0.75, W - 0.4, 4.4, D - 1.9), ...P('#fdf4e2', 0.85, { glow: 0.18, grain: 'plaster' }) },
      { g: join(...[...doors, ...sides].map((q) => q.pane)), ...LIT, keep: 1 },
      { g: join(...[...doors, ...sides].map((q) => q.bar)), ...P('#7a2c20', 0.7), keep: 1, lv: '01' },
      { g: join(...px.flatMap((x) => [T(cyl(0.23, 4.7, 12, 0.02), x, F + 2.35, D / 2 - 0.1), T(cyl(0.2, 4.7, 10, 0.02), x, F + 2.35, D / 2 - 1.6)])), ...P('#dc4226', 0.4, { glow: 0.14 }) },
      { g: join(at(0, F + 4.55, D / 2 - 0.1, W + 1.2, 0.42, 0.4), at(0, F + 4.05, D / 2 - 0.1, W + 0.4, 0.24, 0.26), at(0, F + 0.24, D / 2 - 1.5, W, 0.24, 0.24), ...[-1, 1].flatMap((q) => [at(q * (W / 2 - 0.1), F + 4.5, -0.6, 0.34, 0.4, D - 1.2), at(q * (W / 2 - 0.1), F + 1.3, -0.6, 0.2, 0.2, D - 1.9)])), ...P('#dc4226', 0.4, { glow: 0.14 }) },
      // 柱頭的金飾、斗拱
      { g: join(...px.flatMap((x) => [at(x, F + 4.55, D / 2 + 0.12, 0.36, 0.3, 0.06), at(x, F + 3.9, D / 2 + 0.14, 0.3, 0.2, 0.05)])), ...GOLD, glow: 0.4, lv: '01' },
      { g: join(...px.flatMap((x) => [at(x, F + 4.94, D / 2 - 0.1, 0.9, 0.24, 0.5), at(x, F + 5.16, D / 2 - 0.1, 1.3, 0.22, 0.7)])), ...P('#2f8a78', 0.6), lv: '01' },
      // 迴廊的紅欄杆（正中間留給階梯）
      { g: join(...[-1, 1].flatMap((q) => [0.34, 0.86].map((h) => at(q * (W / 4 + 2.1), F + h, D / 2 + 0.9, W / 2 - 3.1, 0.12, 0.12)).concat(many(5, (i) => at(q * (3.9 + i * 1.15), F + 0.46, D / 2 + 0.9, 0.14, 0.92, 0.14))))), ...P('#dc4226', 0.45) },
      // 大屋頂：下面四坡、上面兩坡，正面再一個小山形
      ...hip(W + 6.4, D + 6.2, W - 1.2, D - 3.6, F + 4.7, 3.0, 1.15, 26),
      ...gable(W - 0.6, D - 2.6, F + 7.5, 3.1, { curve: 0.13 }),
      { g: join(...[-1, 1].map((q) => T(ext([[-(D - 3.2) / 2, 0], [(D - 3.2) / 2, 0], [0, 2.9]], 0.1, 0), q * (W / 2 - 0.95), F + 7.45, 0, 0, PI / 2))), ...P('#fdf4e2', 0.8, { glow: 0.15 }) },
      { g: join(...[-1, 1].flatMap((q) => many(3, (i) => T(T(cyl(0.3, 0.16, 12, 0.02), 0, 0, 0, 0, 0, PI / 2), q * (W / 2 - 0.84), F + 8.0 + i * 0.75, 0)))), ...GOLD, glow: 0.4, lv: '01' },
      // 屋脊上交叉的千木和圓圓的鰹木
      { g: join(...[-1, 1].flatMap((q) => [-1, 1].map((e) => T(slab(0.26, 3.1, 0.3), q * (W / 2 - 0.9), F + 11.7, 0, e * 0.62)))), ...P('#dc4226', 0.45) },
      { g: join(...many(5, (i) => T(cyl(0.24, 1.9, 12, 0.03), (i - 2) * 2.1, F + 11.2, 0, PI / 2))), ...P('#6b3a2a', 0.6) },
      { g: join(...many(5, (i) => i).flatMap((i) => [-1, 1].map((e) => T(cyl(0.26, 0.12, 12, 0.02), (i - 2) * 2.1, F + 11.2, e * 0.95, PI / 2)))), ...GOLD, glow: 0.4, lv: '01' },
      // 注連繩、紙垂、大鈴鐺和五色布、賽錢箱
      { g: rope(-5.4, 5.4, F + 3.95, 0.72, D / 2 + 0.42, 0.52), c: (x) => mix(H('#c9a45c'), H('#f2dd9c'), 0.5 + 0.5 * sin(x * 9)), rough: 0.9, glow: 0.12, grain: 'weave' },
      { g: join(...[-3, -1, 1, 3].map((x) => shide(x, F + 3.42 - 0.5 * (1 - (x / 5.4) ** 2), D / 2 + 0.66, 1.15))), ...P('#ffffff', 0.7, { glow: 0.3 }) },
      { g: T(ball(0.36, 16, 12), 0, F + 3.5, D / 2 + 1.3), ...GOLD, glow: 0.5 },
      ...['#d8402c', '#fffdf4', '#e8b02e'].map((c, i) => ({ g: T(cyl(0.085, 2.3, 7, 0.02), (i - 1) * 0.16, F + 2.1, D / 2 + 1.3 + (i % 2) * 0.1), ...P(c, 0.7) })),
      { g: at(0, F + 0.5, D / 2 + 0.55, 2.6, 0.9, 0.9), ...P('#8a5430', 0.8, { grain: 'wood' }) },
      { g: join(...many(9, (i) => at((i - 4) * 0.27, F + 0.98, D / 2 + 0.55, 0.1, 0.08, 0.86))), ...P('#5a3420', 0.8), lv: '01' },
      // 屋簷下一排大燈籠
      { g: join(...[-6, -4.5, 4.5, 6].map((x) => T(ball(0.52, 14, 9), x, F + 3.2, D / 2 + 0.55, 0, 0, 0, 1, 1.25, 1))), c: (x, y) => mix(H('#ff5a34'), H('#ffb070'), 0.5 + 0.5 * sin(y * 12)), rough: 0.5, glow: 1.7 },
      { g: join(...[-6, -4.5, 4.5, 6].flatMap((x) => [-1, 1].map((q) => T(cyl(0.27, 0.14, 10, 0.01), x, F + 3.2 + q * 0.64, D / 2 + 0.55)))), ...P(INK, 0.5) },
    ] };
  })(),
  /** 石頭狛犬：像小狗一樣坐著，圍紅圍兜、掛金鈴鐺。臉朝 +Z */
  koma: { lod: true, err: 0.02, parts: [
    { g: join(T(pad(2.1, 0.5, 2.3, 0.08, 2), 0, 0.25, 0), T(pad(1.5, 1.0, 1.7, 0.07, 2), 0, 0.95, 0), T(pad(1.85, 0.3, 2.05, 0.08, 2), 0, 1.55, 0)), ...P('#8f8d92', 0.85, { grain: 'rock' }) },
    { f: (x, y, z) => dog(x, y - 1.45, z), lo: [-0.95, 1.5, -1.15], hi: [0.95, 4.1, 0.95], cell: 0.045, tris: 2300, rough: 0.85, grain: 'plaster', c: STONE },
    ...face(3.3, 0.585, 1.25, { wide: 0.98, cheek: 0.1, turn: 0.35 }),
    { g: T(ball(0.085, 12, 9), 0, 3.16, 0.755, 0, 0, 0, 1.25, 0.9, 0.7), ...P(INK, 0.15) },
    { g: sheet((u, v) => { const a = (u - 0.5) * 2.3; const r = 0.42 + 0.17 * v; return [sin(a) * r * (1 - 0.25 * v * v), 2.74 - v * 0.62 * (1 - 0.35 * abs(u - 0.5) * 2), 0.14 + cos(a) * r]; }, 14, 5, 0.04), ...P('#e23a28', 0.75, { glow: 0.14 }) },
    { g: T(torus(0.44, 0.065, 22, 7), 0, 2.76, 0.12, PI / 2 - 0.12), ...P('#fff2d8', 0.6) },
    { g: T(ball(0.13, 12, 9), 0, 2.62, 0.6), ...GOLD, glow: 0.5 },
  ] },
  /** 繪馬架：掛滿寫了願望的小木牌 */
  ema: (() => {
    const list = many(27, (i) => [((i % 9) - 4) * 0.46, 1.98 - floor(i / 9) * 0.58, rnd(i, 3) * 0.24 - 0.12]);
    return { lod: true, err: 0.02, parts: [
      { g: join(...[-1, 1].map((q) => at(q * 2.25, 1.25, 0, 0.16, 2.5, 0.16)), ...[0.55, 1.14, 1.72, 2.3].map((y) => at(0, y, 0, 4.7, 0.09, 0.1))), ...P('#c23c24', 0.5) },
      ...gable(5.1, 1.5, 2.42, 0.5, { curve: 0.1 }),
      { g: join(...list.map(([x, y, r]) => T(ext([[-0.19, -0.15], [0.19, -0.15], [0.19, 0.09], [0, 0.2], [-0.19, 0.09]], 0.03, 0), x, y - 0.1, 0.12, 0.08, 0, r))), c: (x, y) => mix(H('#e0b070'), H('#f6d6a0'), 0.5 + 0.5 * sin(x * 13 + y * 9)), rough: 0.8 },
      { g: join(...list.map(([x, y], i) => T(i % 3 ? ball(0.055, 8, 6) : ext(star(0.035, 0.08), 0.01, 0), x, y - 0.1, 0.16, 0.08, 0, 0, 1, 1, i % 3 ? 0.3 : 1))), c: (x, y) => [H('#e8402e'), H('#3a8fd0'), H('#f0a02c')][floor(abs(x * 7 + y * 5)) % 3], rough: 0.6, lv: '0' },
    ] };
  })(),
  /** 洗手的手水舍：四根柱子一個屋頂，石頭水盆，竹管一直流 */
  temizu: { lod: true, err: 0.02, parts: [
    { g: join(...[-1, 1].flatMap((a) => [-1, 1].map((b) => T(cyl(0.13, 2.9, 10, 0.01), a * 1.6, 1.45, b * 1.25))), at(0, 2.72, 1.25, 3.7, 0.2, 0.2), at(0, 2.72, -1.25, 3.7, 0.2, 0.2)), ...P('#dc4226', 0.45, { glow: 0.1 }) },
    ...hip(5.3, 4.6, 1.5, 0.5, 2.75, 1.35, 0.42, 9),
    { g: join(T(pad(2.5, 0.85, 1.25, 0.1, 2), 0, 0.5, 0), T(pad(3.7, 0.16, 3.2, 0.05, 1), 0, 0.06, 0)), ...P('#9a9ca4', 0.85, { grain: 'rock' }) },
    { g: at(0, 0.94, 0, 2.2, 0.03, 0.95), c: (x, y, z) => mix(H('#5fd0e8'), H('#d8fbff'), 0.5 + 0.5 * sin(x * 6 + z * 9)), rough: 0.05, glow: 0.5 },
    { g: join(T(cyl(0.07, 1.2, 8, 0), -0.55, 1.5, 0, 0, 0, 1.25), T(cyl(0.08, 1.5, 8, 0), -1.12, 1.05, 0)), ...P('#7fae52', 0.5) },
    { g: T(cyl(0.035, 0.45, 7, 0), 0.02, 1.12, 0), ...P('#e6fcff', 0.1, { glow: 0.6 }) },
    { g: join(...many(4, (i) => T(join(T(cyl(0.11, 0.14, 9, 0.01), 0, 0, 0.45), T(cyl(0.02, 0.8, 5, 0), 0, 0.05, 0, PI / 2)), 0.3 + i * 0.26, 1.03, 0.1))), ...P('#e0b474', 0.7), lv: '01' },
  ] },
};

/* ------------------------------------------------------------ 旗竿 */
const poles = {
  /** 鯉魚旗的竿子：頂端一顆金球，下面有橫桿（矢車是另外會轉的） */
  koiPole: { lod: true, err: 0.03, low: 0.03, parts: [
    { g: lathe([[0.14, 0], [0.12, 6], [0.075, 13]], 9, 1), ...P('#d9b36a', 0.6, { grain: 'wood' }) },
    { g: join(...many(6, (i) => T(torus(0.135 - i * 0.008, 0.03, 10, 5), 0, 1.6 + i * 2, 0, PI / 2))), ...P('#8a5a34', 0.7), lv: '0' },
    { g: T(ball(0.26, 14, 10), 0, 13.5, 0), ...GOLD, glow: 0.5 },
    { g: T(pad(1.0, 0.5, 1.0, 0.12, 2), 0, 0.2, 0), ...P('#8b8f9c', 0.85, { grain: 'rock' }) },
  ] },
  /** 矢車：八支箭羽圍成一圈，軸朝 Z */
  yagu: { lod: true, err: 0.02, parts: [
    { g: join(T(cyl(0.16, 0.36, 12), 0, 0, 0, PI / 2), T(torus(0.62, 0.035, 24, 6), 0, 0, 0)), ...GOLD, glow: 0.5 },
    { g: join(...ring(8, (a) => T(cyl(0.03, 1.15, 5, 0), cos(a) * 0.62, sin(a) * 0.62, 0, 0, 0, a - PI / 2))), ...P('#fff4de', 0.5) },
    { g: join(...ring(8, (a) => T(ext([[-0.02, -0.3], [0.17, -0.2], [0.17, 0.2], [-0.02, 0.3], [-0.17, 0.2], [-0.17, -0.2]], 0.03, 0), cos(a) * 1.0, sin(a) * 1.0, 0, 0, 0, a - PI / 2))), c: (x, y) => (floor((atan2(y, x) / (2 * PI)) * 8 + 8.5) % 2 ? H('#e8402e') : H('#ffd24a')), rough: 0.5, glow: 0.2 },
  ] },
  /** 直布條的竿子：布面另外貼（寬 0.9、高 3、中心在 2.35） */
  nobori: { lod: false, parts: [
    { g: join(lathe([[0.04, 0], [0.035, 4.1]], 7, 1), T(cyl(0.022, 1.05, 6, 0), 0.5, 3.9, 0, 0, 0, PI / 2)), ...P('#f4f4f2', 0.5) },
    { g: T(ball(0.075, 9, 7), 0, 4.14, 0), ...GOLD },
    { g: T(pad(0.5, 0.22, 0.5, 0.06, 2), 0, 0.1, 0), ...P('#4f5c7a', 0.7) },
  ] },
};

const out = { ...shrine, ...poles, ...homes, pagoda: tower, tenshu: castle, ...gates, yatai: stall, ...tops, ...lights, ...plaza, ...nature, ...wear, ...blocks };
export default out;
