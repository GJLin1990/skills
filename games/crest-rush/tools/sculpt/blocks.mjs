// 賽道上的障礙。地面 y = 0，正面（表情）朝 +Z，占地半徑大約 1.15。會滾的東西中心在原點。
import { ell, combine, hex as H, mix, smooth } from './sdf.mjs';
import { T, S, join, lathe, latheZ, cyl, ball, pill, torus, pad, ext, tube, sheet, star, sleek } from './hard.mjs';

const { PI, sin, cos, hypot, atan2, abs, floor } = Math;
const P = (c, rough = 0.5, o) => ({ c: typeof c === 'string' ? H(c) : c, rough, ...o });
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * PI, i));
const INK = '#33211c';

/** 大表情：遠遠就看得到。o.sleepy 閉著眼睡　o.wow 圓嘴巴　o.grump 皺眉 */
export const face = (y, z, s = 1, o = {}) => {
  const w = 0.2 * s * (o.wide ?? 1);
  const eye = o.sleepy
    ? { g: S(T(torus(0.085 * s, 0.024 * s, 14, 6, PI), w, y - 0.02 * s, z, 0, o.turn ? o.turn * 0.4 : 0, PI)), ...P(INK, 0.4) }
    : { g: S(T(ball(0.085 * s, 14, 10), w, y, z, 0, o.turn ? o.turn * 0.4 : 0, 0, 1, 1.3, 0.5)), ...P(INK, 0.08) };
  return [
    eye,
    ...(o.sleepy ? [] : [{ g: S(T(ball(0.028 * s, 8, 6), w - 0.02 * s, y + 0.045 * s, z + 0.036 * s)), ...P('#ffffff', 0.1, { glow: 0.6 }) }]),
    ...(o.grump ? [{ g: S(T(pill(0.02 * s, 0.11 * s, 3, 7), w * 0.95, y + 0.16 * s, z + 0.02 * s, 0, 0, PI / 2 - 0.35)), ...P(INK, 0.5) }] : []),
    o.wow
      ? { g: T(ball(0.05 * s, 12, 8), 0, y - 0.13 * s, z + 0.02 * s, 0, 0, 0, 0.9, 1.15, 0.4), ...P('#7a2f2a', 0.4) }
      : { g: T(torus(0.07 * s, 0.021 * s, 14, 6, PI), 0, y - (o.grump ? 0.15 : 0.09) * s, z + 0.02 * s, 0, 0, o.grump ? 0 : PI), ...P(INK, 0.4) },
    { g: S(T(ball(0.075 * s, 10, 7), w * 1.75, y - 0.1 * s, z - (o.cheek ?? 0.04) * s, 0, o.turn ?? 0.4, 0, 1.2, 0.72, 0.35)), ...P(o.blush ?? '#ff9a92', 0.6) },
  ];
};
const bark = (a, b, f = 16) => (x, y, z) => mix(H(a), H(b), 0.5 + 0.5 * sin(atan2(z, x) * f + sin(y * 6) * 0.9) * (0.7 + 0.3 * sin(y * 11)));
/** 年輪：一圈一圈深淺交錯，每圈都有自己的頂點，線條才乾淨 */
const RINGS = 9;
const disc = (r, z = 0) => join(...Array.from({ length: RINGS }, (_, i) => latheZ([[(r * (RINGS - i)) / RINGS, z], [(r * (RINGS - i - 0.38)) / RINGS, z + 0.004]], 34)));
const core = (r, z = 0) => join(...Array.from({ length: RINGS }, (_, i) => latheZ([[(r * (RINGS - i - 0.38)) / RINGS, z + 0.004], [(r * (RINGS - i - 1)) / RINGS, z + 0.004]], 34)));
const mush = (x, y, z, s, c = '#ff5a3f', rz = 0) => [
  { g: T(lathe(sleek([[0, 0], [0.1, 0], [0.09, 0.2], [0, 0.22]], 3), 12, 3), x, y, z, 0, 0, rz, s), ...P('#fff2dc', 0.6) },
  { g: T(lathe(sleek([[0.05, 0.17], [0.23, 0.16], [0.25, 0.21], [0.17, 0.35], [0, 0.4]], 3), 18, 3), x, y, z, 0, 0, rz, s), ...P(c, 0.25, { glow: 0.35 }) },
  { g: join(ring(5, (a) => T(ball(0.032, 7, 5), x + (cos(a + 0.4) * 0.19 - sin(rz) * 0.3) * s, y + 0.28 * s, z + sin(a + 0.4) * 0.19 * s, 0, 0, 0, s))), ...P('#fffaf0', 0.4, { glow: 0.3 }) },
];

const forest = {
  // 睡著的大樹樁
  blkStump: { lod: true, err: 0.02, parts: [
    { f: combine([
      { f: (x, y, z) => { const a = atan2(z, x); const r = hypot(x, z) - (0.9 + 0.3 * smooth(0.55, -0.05, y) ** 2 * (0.65 + 0.35 * cos(a * 5 + 0.9)) + 0.028 * sin(a * 17) - 0.03 * smooth(0.7, 1.15, y)); return Math.max(r * 0.8, y - 1.16, -y - 0.2); }, k: 0.06, c: bark('#7b4b2c', '#a36a40') },
    ]), lo: [-1.45, -0.05, -1.45], hi: [1.45, 1.3, 1.45], cell: 0.055, tris: 2600, rough: 0.85, c: bark('#7b4b2c', '#a36a40') },
    { g: T(disc(0.86), 0, 1.17, 0, -PI / 2), ...P('#c08a50', 0.7) },
    { g: T(core(0.86), 0, 1.17, 0, -PI / 2), ...P('#f0d3a0', 0.7) },
    // 青苔：蓋在樹樁頂端垂下來一點
    { g: T(sheet((u, v) => { const a = 1.9 + u * 3.1; const d = v * (0.32 + 0.13 * sin(u * 17) + 0.07 * sin(u * 31)); const q = v < 0.3; const r = q ? 0.6 + v * 1.13 : 0.945 + 0.015 * sin(u * 40); return [cos(a) * r, q ? 1.2 : 1.21 - (d - 0.06), sin(a) * r]; }, 52, 9, 0.035)), rough: 0.95, c: (x, y, z) => mix(H('#5b9a35'), H('#9ccf55'), 0.5 + 0.5 * sin(x * 23) * sin(z * 19 + y * 17)) },
    ...mush(0.74, 1.14, -0.3, 0.95), ...mush(-0.98, 0.42, 0.42, 0.8, '#ffb43a', 0.5), ...mush(1.0, 0.36, 0.5, 0.62, '#ffb43a', -0.5),
    ...face(0.68, 0.945, 1.35, { sleepy: true, cheek: 0.1, turn: 0.5 }),
    { g: T(ball(0.1, 12, 8), 0.13, 0.5, 1.06, 0, 0, 0, 1, 1.05, 0.9), ...P('#bfe8ff', 0.05, { glow: 0.5 }) },
  ] },
  // 圓滾滾的石頭，頭上長草
  blkRock: { lod: true, err: 0.03, parts: [
    { f: (x, y, z) => combine([{ f: ell(0, 0.62, 0, 1.12, 0.82, 1.0), k: 0.2 }, { f: ell(0.62, 0.35, -0.35, 0.62, 0.5, 0.6), k: 0.2 }, { f: ell(-0.7, 0.3, 0.1, 0.55, 0.44, 0.6), k: 0.2 }])(x, y, z) - 0.03 * sin(x * 5 + 1) * sin(y * 6) * sin(z * 5 + 2), lo: [-1.4, -0.15, -1.3], hi: [1.4, 1.65, 1.3], cell: 0.07, tris: 1900, rough: 0.8, c: (x, y, z) => { const m = smooth(0.95, 1.3, y + 0.14 * sin(x * 7 + z * 4) + 0.08 * sin(z * 11)); const g = mix(H('#7f8691'), H('#b9c0c9'), smooth(0.1, 1.3, y) * 0.8 + 0.2 * sin(x * 9) * sin(z * 8 + y * 5)); return mix(g, mix(H('#5b9a35'), H('#9ccf55'), 0.5 + 0.5 * sin(x * 21) * sin(z * 23)), m); } },
    { g: join(...[[-0.12, 0.35], [0.02, 0], [0.14, -0.35], [0.02, 0.18]].map(([x, r], i) => T(lathe(sleek([[0, 0], [0.055, 0.1], [0.045, 0.28], [0, 0.5]], 3), 8, 3), x, 1.38, -0.02 * i, 0.1 * i, 0, -r))), ...P('#7cc244', 0.7) },
    { g: join(ring(5, (a) => T(ball(0.062, 9, 6), -0.42 + cos(a) * 0.075, 1.36 + sin(a) * 0.075, 0.34, 0.3, 0, 0, 1, 1, 0.5))), ...P('#ffffff', 0.5, { glow: 0.2 }) },
    { g: T(ball(0.05, 9, 6), -0.42, 1.36, 0.375), ...P('#ffd23a', 0.4) },
    ...face(0.74, 0.985, 1.45, { grump: true, cheek: 0.09, turn: 0.4, blush: '#f0a8a0' }),
  ] },
  // 滾來滾去的圓木（中心在原點，軸朝前後）
  blkLog: { lod: true, err: 0.02, parts: [
    { g: latheZ([[0.79, -1.0], [0.84, -0.94], [0.83, -0.3], [0.85, 0.3], [0.84, 0.94], [0.79, 1.0]], 30, 2), rough: 0.9, c: (x, y, z) => mix(H('#7b4b2c'), H('#a87046'), 0.5 + 0.5 * sin(atan2(y, x) * 15 + sin(z * 6)) * (0.7 + 0.3 * sin(z * 9))) },
    { g: join(disc(0.8, 1.002), T(disc(0.8, 1.002), 0, 0, 0, 0, PI)), ...P('#cf9a5c', 0.65) },
    { g: join(core(0.8, 1.002), T(core(0.8, 1.002), 0, 0, 0, 0, PI)), ...P('#f4dcae', 0.65) },
    { g: join([0.4, 2.3, 4.4].map((a, i) => T(cyl(0.11, 0.22, 10), cos(a) * 0.88, sin(a) * 0.88, [0.4, -0.35, 0.05][i], 0, 0, a - PI / 2))), ...P('#8d5a36', 0.8) },
    { g: join([1.4, 3.4].map((a, i) => T(ball(0.16, 9, 6), cos(a) * 0.9, sin(a) * 0.9, [0.5, -0.5][i], 0, 0, a, 0.3, 1, 1.7))), ...P('#78b83e', 0.9) },
    ...face(0.08, 1.02, 1.5, { wow: true, cheek: 0.0, turn: 0 }),
  ] },
};

const drum = (x, z, s = 1) => [
  { g: T(lathe([[0, 0], [0.52, 0], [0.53, 0.07], [0.45, 0.1], [0, 0.11]], 26, 1), x, 0, z, 0, 0, 0, s), ...P('#33363e', 0.6) },
  { g: join(...[[0.1, 0.3], [0.5, 0.68], [0.86, 0.97]].map(([a, b]) => T(lathe([[0.445 - a * 0.09, a], [0.445 - b * 0.09, b]], 26), x, 0, z, 0, 0, 0, s)), T(lathe([[0.358, 0.97], [0.3, 1.02], [0, 1.03]], 26, 2), x, 0, z, 0, 0, 0, s)), ...P('#ff6420', 0.35) },
  { g: join(...[[0.3, 0.5], [0.68, 0.86]].map(([a, b]) => T(lathe([[0.45 - a * 0.09, a], [0.45 - b * 0.09, b]], 26), x, 0, z, 0, 0, 0, s))), ...P('#fffaf0', 0.25, { glow: 0.35 }) },
  { g: T(ball(0.15, 14, 9), x, 1.12 * s, z, 0, 0, 0, s, s * 1.05, s), ...P('#ffb52e', 0.1, { glow: 5 }) },
  { g: T(cyl(0.17, 0.05, 16), x, 1.03 * s, z, 0, 0, 0, s), ...P('#33363e', 0.4) },
];
const crate = (w, h, x, y, z, ry, a, b, slats = 4) => [
  { g: T(pad(w, h, w, 0.045, 3), x, y + h / 2, z, 0, ry), rough: 0.55, c: (px, py) => mix(H(a), H(b), 0.5 + 0.5 * sin((py - y) * (PI * 2 * slats) / h)) },
  { g: join(...[0, 1, 2, 3].map((k) => { const q = ry + (k * PI) / 2; return T(pad(w * 0.99, 0.09, 0.05, 0.02, 2), x + sin(q) * w * 0.5, y + h - 0.045, z + cos(q) * w * 0.5, 0, q); })), ...P(b, 0.5) },
];
const orange = (x, y, z, r = 0.14, c = '#ff9a2a') => ({ g: T(ball(r, 12, 9), x, y, z), ...P(c, 0.45) });
const city = {
};

const mac = (y, c, r = 1.02) => [
  { g: T(lathe(sleek([[r * 0.985, 0], [r * 0.92, 0.09], [r * 0.6, 0.155], [0, 0.17]], 3), 36, 3), 0, y + 0.36, 0), ...P(c, 0.4) },
  { g: T(lathe(sleek([[0, -0.13], [r * 0.7, -0.13], [r * 0.95, -0.09], [r * 0.985, 0]], 3), 36, 3), 0, y + 0.14, 0), ...P(c, 0.4) },
  // 蕾絲裙邊
  { g: join(...[0.35, 0.145].map((h, k) => T(join(...ring(34, (a, i) => T(ball(0.062, 6, 5), cos(a + k * 0.1) * r * 0.965, 0.012 * (i % 3), sin(a + k * 0.1) * r * 0.965))), 0, y + h, 0))), ...P(c, 0.75) },
  { g: T(cyl(r * 0.9, 0.17, 34), 0, y + 0.25, 0), ...P('#fff6ea', 0.45) },
];
const tale = {
  // 焦糖布丁
  blkPudding: { lod: true, err: 0.02, parts: [
    { g: lathe(sleek([[0, 0.02], [1.12, 0.02], [1.15, 0.1], [1.05, 0.55], [0.88, 1.05], [0.8, 1.16], [0, 1.2]], 4), 44, 3), rough: 0.18, c: (x, y) => mix(H('#ffc94a'), H('#ffe28a'), smooth(0, 1.1, y)) },
    { g: T(sheet((u, v) => { const a = u * 2 * PI; const d = v < 0.45 ? 0 : (v - 0.45) / 0.55; const len = 0.2 + 0.11 * sin(a * 5) + 0.06 * sin(a * 8 + 1); const y = 1.225 - 0.02 * v - d * len; const r = v < 0.45 ? (v / 0.45) * 0.79 : 0.825 + (1.2 - y) * 0.27 + 0.012 * sin(d * PI); return [cos(a) * r, y, sin(a) * r]; }, 90, 9, 0.04)), rough: 0.07, c: (x, y) => mix(H('#7a3410'), H('#b9581c'), smooth(0.85, 1.25, y)) },
    { g: T(lathe(sleek([[0, 0], [0.3, 0.02], [0.34, 0.1], [0.24, 0.22], [0.12, 0.33], [0, 0.42]], 3), 20, 3), 0, 1.22, 0), rough: 0.3, c: (x, y, z) => mix(H('#fff8f0'), H('#ffe9e2'), 0.5 + 0.5 * sin(atan2(z, x) * 8 + y * 14)) },
    { g: T(ball(0.17, 16, 11), 0, 1.72, 0), ...P('#ff3f52', 0.08, { glow: 0.3 }) },
    { g: tube([[0, 1.84, 0], [0.05, 1.98, 0], [0.17, 2.06, 0.02]], 0.018, 10, 6), ...P('#5d8f3a', 0.6) },
    { g: T(lathe([[1.05, 0.05], [1.3, 0.055], [1.38, 0.11], [1.36, 0.13], [1.2, 0.07]], 44, 2)), ...P('#ffffff', 0.12) },
    ...face(0.62, 1.035, 1.4, { cheek: 0.1, turn: 0.45 }),
  ] },
  // 疊疊馬卡龍
  blkMacaron: { lod: true, err: 0.02, parts: [
    ...mac(0, '#ff9fc0'), ...mac(0.53, '#9fe0c8', 0.95), ...mac(1.05, '#c9b0ff', 0.84),
    { g: T(ext(star(0.24), 0.09, 0.03, [], 3), 0, 1.8, -0.05), ...P('#ffd23a', 0.2, { glow: 1 }) },
    ...face(0.78, 0.965, 1.05, { cheek: 0.1, turn: 0.5, wow: true }),
  ] },
  // 滾來滾去的大糖球（中心在原點）
  blkCandy: { lod: true, err: 0.02, parts: [
    ...['#ff5f8f', '#fffaf4', '#4fc6e0', '#ffe27a'].map((c, k) => ({ g: join(...[0, 1, 2].map((q) => sheet((u, v) => { const th = 0.02 + v * (PI - 0.04); const a = ((k + q * 4 + 1 - u) / 12) * 2 * PI + 1.5 * cos(th); return [sin(th) * cos(a), sin(th) * sin(a), cos(th)]; }, 5, 22, 0.015))), ...P(c, 0.08, { glow: 0.12 }) })),
    { g: T(latheZ([[0.36, 0.0], [0.34, 0.05], [0, 0.07]], 26), 0, 0, 0.94), ...P('#fffaf4', 0.15) },
    ...face(0.06, 1.0, 0.95, { wow: true, cheek: -0.01, turn: 0 }),
  ] },
};

export default { ...forest, ...city, ...tale };
