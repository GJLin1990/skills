// 三張陸地地圖的道具。地面 y = 0，正面朝 +Z。
// tint：會跟著每一棵（每一間）的顏色變化的部分；1 還會隨風搖，0.5 只換色。
import { ell, cap, combine, hex, mix, smooth, clamp } from './sdf.mjs';
import items from './items.mjs';
import blocks from './blocks.mjs';
import { T, S, join, scatter, kite, lathe, latheX, latheZ, cyl, ball, pill, torus, box, pad, ext, tube, sheet, oval, puffStar, star, heart, sleek, stripes } from './hard.mjs';

const { abs, hypot, atan2, sin, cos, PI, max, min, floor } = Math;
const H = hex;
const rnd = (i, k = 0) => { const s = sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - floor(s); };
const P = (c, rough = 0.55, o) => ({ c, rough, ...o });
const RED = H('#e8402e');
const CREAM = H('#fff3df');
const WHITE = H('#fffaf4');
const DARK = H('#2a2c33');
const GOLD = H('#ffc843');
const WOOD = H('#a86f42');
const WOOD2 = H('#7d4e2d');
const STEEL = { c: H('#aab1bc'), rough: 0.35, metal: 0.8 };
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * PI, i));
const down = (a, b, y0, y1) => (x, y) => mix(a, b, smooth(y0, y1, y));
/** 木頭：直向紋路 */
const grain = (a, b, f = 14) => (x, y, z) => mix(a, b, 0.5 + 0.5 * sin(atan2(z, x) * f + sin(y * 5) * 0.8) * (0.7 + 0.3 * sin(y * 9)));

/* ------------------------------------------------------------ 樹 */
/** 一團一團的樹冠：幾顆大球揉在一起，表面有葉叢的起伏 */
const crown = (balls, o = {}) => {
  const base = combine(balls.map(([x, y, z, r]) => ({ f: ell(x, y, z, r, r * 0.9, r), k: 0.22 * r })));
  const q = o.q ?? 5.2;
  const f = (x, y, z) => base(x, y, z) - 0.055 * (sin(x * q + 1.3) * sin(y * q * 1.1) * sin(z * q + 0.7) + 0.6 * sin(x * q * 1.9 + z * 3) * sin(y * q * 1.7 + x * 2));
  const R = Math.max(...balls.map(([x, , z, r]) => hypot(x, z) + r)) + 0.3;
  const y0 = Math.min(...balls.map(([, y, , r]) => y - r)) - 0.3;
  const y1 = Math.max(...balls.map(([, y, , r]) => y + r)) + 0.3;
  return { f, lo: [-R, y0, -R], hi: [R, y1, R], cell: o.cell ?? 0.15, tris: o.tris ?? 760, tint: 1, rough: 0.85, c: (x, y, z, n) => { const t = clamp(0.25 + 0.5 * smooth(y0 + 0.4, y1 - 0.4, y) + 0.3 * n[1]); return mix(o.low ?? H('#8a8a8a'), H('#ffffff'), t); } };
};
const trunk = (h, r, o = {}) => ({ g: lathe([[r * 2.1, 0], [r * 1.35, h * 0.08], [r, h * 0.24], [r * 0.86, h * 0.7], [r * 1.1, h]], 9, 2), rough: 0.9, grain: 'bark', c: grain(o.a ?? H('#8a5a3a'), o.b ?? H('#6b432a'), 9) });
/** 樹冠表面探出來的一撮一撮葉子：輪廓才不會像光滑的氣球。法線跟著樹冠走，明暗才會連在一起 */
const tufts = (c, balls, n, k = 1) => {
  const leaf = (a, t) => T(kite(0.1, 0.15, 0.38, 0.02), 0, 0, 0, -t, a, 0);
  const g = T(join(ring(4, (a, i) => leaf(a + i * 0.4, 0.5 + 0.35 * rnd(i, 2)))), 0, 0, 0, 0, 0, 0, k);
  const rays = Array.from({ length: n }, (_, i) => { const y = 1 - (1.72 * (i + 0.5)) / n; const a = i * 2.39996; const R = Math.sqrt(1 - y * y); const b = balls[i % balls.length]; const d = [cos(a) * R, y, sin(a) * R]; const far = b[3] * 1.12 + 0.2; return [[b[0] + d[0] * far, b[1] + d[1] * far, b[2] + d[2] * far], d.map((v) => -v)]; }).filter(([o]) => c.f(...o) > 0.02);
  const q = scatter(c.f, rays, g, 0.01, (i) => i * 1.7);
  return { g: q, tint: 1, rough: 0.85, lv: '0', c: c.c };
};
const tree = (h, r, balls, o = {}) => ({ lod: true, err: 0.05, low: 0.045, parts: [trunk(h, r, o), ...(o.limbs ?? []).map(([a, b, q]) => ({ g: tube([[0, a, 0], [b[0] * 0.5, a + (b[1] - a) * 0.4, b[2] * 0.5], b], q, 6, 6), rough: 0.9, grain: 'bark', c: H('#7a4e30') })), ...((c) => [c, tufts(c, balls, o.n ?? 84, o.leaf ?? 1)])(crown(balls, o))] });

/** 針葉樹：一層一層的裙襬，邊緣是圓齒 */
const pineLayer = (y, r, h, n, seed) => sheet((u, v) => {
  const a = u * 2 * PI;
  const s = 1 + 0.09 * cos(a * n + seed) * v * v;
  const R = r * (0.06 + 0.94 * v ** 0.8) * s;
  return [cos(a) * R, y + h * (1 - v) - 0.16 * r * v ** 4 * (1 + 0.5 * cos(a * n + seed)), sin(a) * R];
}, 28, 5, 0.02);
const pine = (layers, h, r) => ({
  lod: true, err: 0.05, low: 0.045,
  parts: [trunk(h, r), { g: join(layers.map(([y, R, q, n], i) => pineLayer(y, R, q, n, i * 1.7))), tint: 1, rough: 0.85, c: (x, y, z) => { const l = layers.reduce((b, k) => (y >= k[0] - 0.3 ? k : b), layers[0]); return mix(H('#6d6d6d'), H('#ffffff'), clamp(0.2 + 0.8 * (hypot(x, z) / l[1]))); } }],
});

/* ------------------------------------------------------------ 森林 */
/** 蘑菇：傘蓋、白點、菌褶、裙邊 */
const shroom = (h, R, cap1, cap2, dot, glow = 0) => {
  const top = (a, v) => { const q = v * PI * 0.5; return [cos(a) * R * sin(q) * 1.0, h + R * 0.72 * cos(q) ** 0.9 - R * 0.04, sin(a) * R * sin(q)]; };
  const dots = ring(9, (a, i) => { const v = 0.3 + 0.42 * rnd(i, 3); const p = top(a + rnd(i) * 0.4, v); const s = R * (0.1 + 0.09 * rnd(i, 7)); return T(ball(1, 12, 6), p[0], p[1], p[2], 0, 0, 0, s, s * 0.45, s); });
  return [
    { g: lathe([[0, 0], [R * 0.36, 0], [R * 0.3, h * 0.2], [R * 0.22, h * 0.62], [R * 0.26, h]], 18, 2), rough: 0.7, c: down(H('#e9d9bd'), H('#fff6e6'), 0, h) },
    { g: lathe([[R * 0.24, h * 0.72], [R * 0.44, h * 0.6], [R * 0.4, h * 0.66], [R * 0.24, h * 0.8]], 18, 2), rough: 0.7, c: H('#fff1da') },
    { g: lathe(Array.from({ length: 12 }, (_, i) => { const p = top(0, 1 - i / 11); return [p[0], p[1]]; }), 30, 3), rough: 0.35, glow, c: (x, y, z) => mix(cap1, cap2, smooth(h + R * 0.7, h, y)) },
    { g: lathe([[R * 0.24, h * 0.94], [R * 0.7, h * 0.95], [R * 0.99, h - R * 0.035], [R * 1.0, h - R * 0.02]], 30, 3), rough: 0.8, glow: glow * 0.8, c: (x, y, z) => mix(H('#d8b898'), H('#fff0d8'), 0.5 + 0.5 * sin(atan2(z, x) * 44)) },
    { g: join(T(ball(1, 14, 6), 0, h + R * 0.68, 0, 0, 0, 0, R * 0.17, R * 0.06, R * 0.17), dots), rough: 0.5, c: dot, glow: glow * 1.2 },
  ];
};
const petal = (n, r, y, c, o = {}) => ({ g: join(ring(n, (a) => T(ball(1, 8, 5), cos(a) * r, y, sin(a) * r, 0, -a, 0, r * 0.7, r * 0.18, r * 0.42))), rough: 0.6, c, ...o });
const stone = (R, seed) => {
  const f0 = ell(0, R * 0.36, 0, R, R * 0.7, R * 0.82);
  return { f: (x, y, z) => f0(x, y, z) + R * 0.09 * (sin(x * (3 / R) + seed) * sin(y * (4 / R)) + sin(z * (3.6 / R) + seed * 2) * 0.8), lo: [-R * 1.25, -R * 0.5, -R * 1.2], hi: [R * 1.25, R * 1.35, R * 1.2], cell: R * 0.09, tris: 420, rough: 0.9, grain: 'rock', c: (x, y, z, n) => mix(H('#8f8c86'), H('#7fa651'), smooth(0.45, 0.85, n[1] + 0.2 * sin(x * 7 + z * 5))) };
};
/** 圓窗、圓門 */
const roundDoor = (x, y, z, r, c, ry = 0) => {
  const put = (g) => T(g, x, y, z, 0, ry);
  return [
    { g: put(latheZ([[0, 0.02], [r * 0.94, 0.02], [r, 0]], 26)), rough: 0.5, c: (a, b) => mix(c, mix(c, H('#000000'), 0.35), 0.5 + 0.5 * cos(a * 26 / r)) },
    { g: put(torus(r, r * 0.13, 28, 8)), ...P(WOOD2, 0.7) },
    { g: put(T(ball(r * 0.1), r * 0.55, 0, 0.07)), c: GOLD, rough: 0.2, metal: 0.7 },
  ];
};
const roundWin = (x, y, z, r, ry = 0, glow = 2.2) => {
  const put = (g) => T(g, x, y, z, 0, ry);
  return [
    { g: put(latheZ([[0, 0.02], [r, 0.02]], 22)), c: H('#ffdf8c'), rough: 0.2, glow },
    { g: put(join(torus(r, r * 0.14, 24, 7), box(r * 1.9, r * 0.13, 0.05, 0.01), box(r * 0.13, r * 1.9, 0.05, 0.01))), ...P(WOOD, 0.7) },
  ];
};
/** 圓木：兩端是年輪 */
const log = (r, l) => [
  { g: latheX([[r * 0.97, -l / 2], [r, -l / 2 + 0.03], [r, l / 2 - 0.03], [r * 0.97, l / 2]], 16, 2), rough: 0.9, c: (x, y, z) => mix(H('#8a5a3a'), H('#5f3a24'), 0.5 + 0.5 * sin(atan2(z, y) * 13 + x * 2)) },
  { g: S(latheX([[r * 0.97, l / 2 + 0.001], [0, l / 2 + 0.002]], 16)), rough: 0.8, c: (x, y, z) => mix(H('#eccf9c'), H('#c2935a'), 0.5 + 0.5 * sin((hypot(y, z) / r) * 26)) },
];

const forest = {
  oak1: tree(2.3, 0.22, [[0, 3.6, 0, 1.45], [1.05, 3.1, 0.3, 1.0], [-1.0, 3.2, 0.35, 1.05], [0.2, 3.1, -1.05, 1.05], [0.1, 4.6, 0.1, 1.0]]),
  oak2: tree(2.6, 0.2, [[0, 4.2, 0, 1.2], [0.75, 3.2, 0.5, 0.95], [-0.8, 3.3, -0.4, 0.95], [0.1, 5.3, 0, 0.85]], { limbs: [[1.5, [0.8, 2.6, 0.4], 0.08]] }),
  oak3: tree(1.7, 0.24, [[0, 2.6, 0, 1.3], [1.3, 2.3, -0.2, 0.95], [-1.25, 2.4, 0.2, 0.95], [0, 2.4, 1.0, 0.9]], { limbs: [[1.0, [-0.9, 2.0, 0.2], 0.09]] }),
  pine1: pine([[1.0, 1.75, 1.7, 9], [2.2, 1.4, 1.6, 8], [3.3, 1.02, 1.5, 7], [4.3, 0.62, 1.4, 6]], 1.6, 0.2),
  pine2: pine([[0.8, 1.3, 1.5, 8], [1.8, 1.0, 1.4, 7], [2.7, 0.62, 1.4, 6]], 1.2, 0.16),
  bush: { lod: true, err: 0.04, parts: [crown([[0, 0.45, 0, 0.72], [0.62, 0.3, 0.12, 0.5], [-0.6, 0.34, -0.1, 0.54], [0.05, 0.3, 0.52, 0.46]], { cell: 0.085, tris: 420, q: 8 })] },
  fern: { parts: [{ g: join(ring(8, (a, i) => T(sheet((s, t) => { const w = 0.13 * sin(PI * clamp(t * 0.95 + 0.04)) ** 0.7 * (0.72 + 0.28 * cos(t * 42)); return [(s - 0.5) * 2 * w, 0.62 * sin(t * 2.0) * (0.8 + 0.3 * rnd(i)), t * 0.85]; }, 2, 14, 0.004), 0, 0, 0, 0, a + rnd(i) * 0.3))), tint: 1, rough: 0.8, c: down(H('#6f6f6f'), H('#ffffff'), 0, 0.6) }] },
  flower: { parts: [{ g: tube([[0, 0, 0], [0.02, 0.2, 0.01], [0, 0.38, 0.03]], 0.014, 5, 5), ...P(H('#5a9b3c')) }, petal(6, 0.085, 0.4, H('#ffffff'), { tint: 1 }), { g: T(ball(0.05, 8, 6), 0, 0.415, 0), ...P(GOLD) }] },
  shroomR: { lod: true, err: 0.03, parts: shroom(2.1, 1.7, H('#e8402e'), H('#c42a22'), WHITE) },
  shroomB: { lod: true, err: 0.02, parts: shroom(0.95, 0.72, H('#58d6e8'), H('#3f7fe0'), H('#d9fbff'), 1.7) },
  shroomS: { lod: true, err: 0.02, parts: shroom(0.4, 0.33, H('#f08a3c'), H('#d96a2a'), CREAM) },
  rock1: { lod: true, err: 0.04, parts: [stone(1.1, 1)] },
  rock2: { lod: true, err: 0.08, parts: [stone(2.4, 4)] },
  stump: { parts: [T0(log(0.42, 0.62)), { g: join(ring(5, (a) => T(pill(0.09, 0.22, 3, 7), cos(a) * 0.42, 0.07, sin(a) * 0.42, 1.2, -a + PI / 2))), ...P(H('#6b432a'), 0.9) }] },
  logpile: { parts: [[-0.46, 0.24], [0.02, 0.24], [0.5, 0.24], [-0.22, 0.65], [0.26, 0.65], [0.02, 1.06]].map(([z, y], i) => log(0.235, 2.6 + rnd(i) * 0.3).map((p) => ({ ...p, g: T(p.g, 0, y, z, i) }))) },
  // 橡果小屋：帽子屋頂、圓門圓窗、煙囪
  acornhouse: { lod: true, err: 0.03, parts: [
    { g: lathe([[0, 0], [1.7, 0], [2.0, 0.6], [2.05, 1.4], [1.8, 2.3], [1.2, 2.9], [0, 3.1]], 34, 3), rough: 0.55, c: (x, y, z) => mix(H('#c98548'), H('#a9652f'), 0.5 + 0.5 * sin(atan2(z, x) * 16)) },
    { f: (x, y, z) => { const r = hypot(x, z); const d = ell(0, 2.35, 0, 2.5, 1.75, 2.5)(x, y, z); const cut = 2.1 - y; const a = atan2(z, x); const s = 0.05 * sin(a * 18 + floor(y * 3.2) * PI) * sin(y * 10); return max(d - s * smooth(0.2, 1, r), cut); }, lo: [-2.7, 1.9, -2.7], hi: [2.7, 4.3, 2.7], cell: 0.085, tris: 3200, rough: 0.8, c: (x, y, z) => mix(H('#8a5b33'), H('#5f3c20'), 0.5 + 0.5 * sin(atan2(z, x) * 18 + floor(y * 3.2) * PI) * sin(y * 10)) },
    { g: tube([[0, 4.0, 0], [0.05, 4.5, 0.05], [0.3, 4.85, 0.1]], 0.13, 10, 8), ...P(H('#6b432a'), 0.8) },
    roundDoor(0, 0.95, 1.98, 0.72, H('#3f8f5a')), roundWin(1.42, 1.35, 1.42, 0.36, PI / 4), roundWin(-1.42, 1.35, 1.42, 0.36, -PI / 4),
    { g: T(cyl(0.95, 0.12, 22), 0, 0.05, 2.35), ...P(H('#b9b2a5'), 0.9) },
    { g: T(cyl(0.2, 1.1, 12), -1.1, 3.9, -0.7), ...P(H('#b9b2a5'), 0.9) },
  ] },
  tent: { parts: [
    { g: sheet((a, b) => { const x = (a - 0.5) * 2; return [x * 1.5, 1.85 * (1 - abs(x) ** 1.25), (b - 0.5) * 2.7]; }, 18, 4, 0.03), rough: 0.8, c: (x, y, z) => (floor((z + 5) * 1.9) % 2 ? H('#ff9f43') : H('#fff3df')) },
    { g: T(ext([[-1.36, 0], [1.36, 0], [0, 1.72]], 0.03, 0.005), 0, 0, -1.28), ...P(H('#ffb866'), 0.8) },
    { g: T(ext([[-0.42, 0], [0.42, 0], [0, 1.35]], 0.03, 0.005), 0, 0.01, -0.9), ...P(H('#ffdf9a'), 0.8, { glow: 1.2 }) },
    { g: S(T(cyl(0.035, 2.0, 8), 0.02, 0.98, 1.37)), ...P(WOOD) },
  ] },
  campfire: { parts: [
    { g: join(ring(9, (a, i) => T(ball(0.13, 9, 7), cos(a) * 0.52, 0.08, sin(a) * 0.52, 0, a, 0, 1, 0.8, 1.1))), ...P(H('#8f8c86'), 0.9) },
    { g: join(ring(5, (a) => T(pill(0.055, 0.6, 3, 7), cos(a) * 0.16, 0.24, sin(a) * 0.16, 0.75 * sin(a), 0, -0.75 * cos(a)))), ...P(WOOD2, 0.9) },
    { g: lathe([[0.2, 0.12], [0.27, 0.3], [0.17, 0.62], [0.0, 1.0]], 9, 3), c: down(H('#ffd34a'), H('#ff6a2a'), 0.2, 0.8), rough: 1, glow: 3.4 },
  ] },
  lantern: { parts: [
    { g: tube([[0, 0, 0], [0.02, 1.3, 0], [0.05, 2.1, 0], [0.32, 2.35, 0], [0.55, 2.2, 0]], 0.055, 20, 7), ...P(WOOD2, 0.9) },
    { g: T(lathe([[0, -0.32], [0.15, -0.3], [0.21, -0.1], [0.19, 0.12], [0.1, 0.2], [0, 0.2]], 14, 2), 0.55, 1.92, 0), c: H('#ffcf66'), rough: 0.3, glow: 3 },
    { g: join(T(lathe([[0.25, 0.1], [0.13, 0.27], [0, 0.32]], 14), 0.55, 1.92, 0), T(torus(0.2, 0.018, 18, 6), 0.55, 1.62, 0, PI / 2)), ...P(DARK, 0.4) },
  ] },
  // 三面指路牌
  signpost: { parts: [
    { g: T(cyl(0.075, 2.3, 9), 0, 1.15, 0), ...P(WOOD2, 0.9) },
    ...[[1.95, 0.2, '#e8a04a'], [1.55, -0.35, '#8fc45a'], [1.15, 0.1, '#5ab7c4']].map(([y, r, c], i) => ({ g: T(ext([[-0.55, -0.15], [0.5, -0.15], [0.72, 0], [0.5, 0.15], [-0.55, 0.15]], 0.07, 0.012), i % 2 ? -0.14 : 0.14, y, 0.06, 0, r + (i % 2 ? PI : 0)), ...P(H(c), 0.7) })),
  ] },
  // 大樹爺爺：樹屋、樓梯、鞦韆、燈
  bigtree: { parts: [
    { f: combine([{ f: cap([0, -1, 0], [0.4, 13, 0], 3.4, 2.1), k: 1.2 }, ...ring(7, (a, i) => ({ f: cap([cos(a) * 2, 1.2, sin(a) * 2], [cos(a) * (5.4 + rnd(i) * 1.6), -0.7, sin(a) * (5.4 + rnd(i) * 1.6)], 1.15, 0.45), k: 1.1 })), { f: cap([0, 9.5, 0], [6, 14.5, 1.5], 1.2, 0.7), k: 0.9 }, { f: cap([0, 10.5, 0], [-5.4, 15, -2], 1.2, 0.7), k: 0.9 }, { f: cap([0, 11, 0], [0.5, 16, -5], 1.1, 0.6), k: 0.9 }]), lo: [-8, -0.6, -8], hi: [8, 17, 8], cell: 0.3, tris: 3600, rough: 0.9, c: (x, y, z, n) => mix(mix(H('#8d5f3f'), H('#643f28'), 0.5 + 0.5 * sin(atan2(z, x) * 17 + sin(y * 0.8) * 1.4)), H('#7fa651'), smooth(0.45, 0.8, n[1]) * smooth(4, 0, y)) },
    crownBig([[0, 18.6, 0, 5.6], [6.6, 16.6, 1.5, 4.2], [-6.2, 17, -2, 4.4], [0.6, 17.4, -6.2, 4.2], [1.2, 17, 5.8, 4.1], [0, 23.4, 0, 3.9]]),
    roundDoor(0, 1.9, 3.05, 1.3, H('#b8402e')), roundWin(1.7, 4.8, 2.35, 0.55, 0.6), roundWin(-1.5, 6.4, 2.1, 0.5, -0.6), roundWin(0.4, 8.6, 2.3, 0.5, 0.1),
    // 繞著樹幹的樓梯與平台
    { g: join(Array.from({ length: 26 }, (_, i) => { const a = 0.9 + i * 0.235; const r = 3.7 - i * 0.022; return T(box(1.35, 0.13, 0.62, 0.02), cos(a) * r, 0.7 + i * 0.27, sin(a) * r, 0, -a); })), ...P(H('#c08a52'), 0.8) },
    { g: tube(Array.from({ length: 27 }, (_, i) => { const a = 0.9 + i * 0.235; const r = 4.3 - i * 0.022; return [cos(a) * r, 1.7 + i * 0.27, sin(a) * r]; }), 0.055, 60, 6), ...P(H('#e8d2a6'), 0.8) },
    { g: T(cyl(4.4, 0.32, 30), 0, 8.0, 0), ...P(H('#c08a52'), 0.8) },
    { g: join(T(torus(4.25, 0.07, 40, 6), 0, 9.0, 0, PI / 2), ring(16, (a) => T(cyl(0.055, 0.95, 6), cos(a) * 4.25, 8.5, sin(a) * 4.25))), ...P(H('#8a5a3a'), 0.8) },
    { g: join(ring(12, (a) => T(ball(0.17, 8, 6), cos(a) * 4.3, 8.72, sin(a) * 4.3))), c: H('#ffd36b'), rough: 0.4, glow: 3 },
    // 鞦韆
    { g: join(...[-0.5, 0.5].map((d) => tube([[6.2 + d, 14, 2], [6.2 + d, 2.4, 2]], 0.035, 3, 5))), ...P(H('#e8d2a6')) },
    { g: T(box(1.4, 0.12, 0.5, 0.03), 6.2, 2.35, 2), ...P(RED) },
  ] },
  acorn: { parts: [
    { g: lathe([[0, -0.44], [0.06, -0.4], [0.26, -0.24], [0.32, 0.02], [0.3, 0.14]], 22, 3), c: down(H('#e8963c'), H('#ffbf5a'), -0.4, 0.1), rough: 0.16, glow: 0.9 },
    { g: lathe([[0.3, 0.08], [0.39, 0.13], [0.36, 0.28], [0.2, 0.4], [0, 0.44]], 22, 3), rough: 0.7, c: (x, y, z) => mix(H('#8a5327'), H('#6a3c1a'), 0.5 + 0.5 * sin(atan2(z, x) * 14) * sin(y * 40)) },
    { g: T(pill(0.035, 0.1, 3, 7), 0.02, 0.5, 0, 0, 0, -0.3), ...P(H('#6a3c1a')) },
    { g: T(ext(star(0.12, 0.45), 0.03, 0.008), 0, -0.12, 0.3, 0.2), c: H('#fff3b0'), rough: 0.2, glow: 2.4 },
  ] },
};
function T0(parts) { return parts.map((p) => ({ ...p, g: T(p.g.rotateZ(PI / 2), 0, 0.31, 0) })); }
function crownBig(b) { const c = crown(b, { cell: 0.42, tris: 5200, q: 1.7 }); const f = c.f; const base = f; c.f = (x, y, z) => base(x, y, z) - 0.16 * sin(x * 2.3 + 1) * sin(y * 2.1) * sin(z * 2.2 + 2); return c; }

/* ------------------------------------------------------------ 城市 */
const city = {
  cone: { parts: [{ g: join(T(pad(0.44, 0.05, 0.44, 0.02, 3), 0, 0.03, 0), lathe([[0.17, 0.05], [0.045, 0.66], [0, 0.67]], 16)), ...P(H('#ff6a2a'), 0.5) }, { g: join(lathe([[0.12, 0.235], [0.139, 0.24], [0.1145, 0.36], [0.1, 0.365]], 16), lathe([[0.08, 0.455], [0.0945, 0.46], [0.078, 0.54], [0.06, 0.545]], 16)), ...P(WHITE, 0.35) }] },
  carton: { parts: [{ g: T(pad(0.62, 0.5, 0.5, 0.03, 3), 0, 0.26, 0), ...P(H('#d2a06a'), 0.85) }, { g: join(T(box(0.13, 0.012, 0.51, 0.002), 0, 0.515, 0), T(box(0.13, 0.14, 0.012, 0.002), 0, 0.44, 0.252)), ...P(H('#f0d9a8'), 0.4) }, { g: T(ext(heart(0.12), 0.01, 0.002), -0.16, 0.24, 0.25), ...P(RED) }] },
  gondola: { parts: [
    { g: lathe([[0, -2.5], [0.8, -2.45], [1.15, -2.1], [1.2, -1.5]], 18, 2), tint: 0.5, ...P(WHITE, 0.3) },
    { g: lathe([[1.2, -0.75], [1.25, -0.6], [0.8, -0.2], [0, -0.05]], 18, 2), tint: 0.5, ...P(WHITE, 0.3) },
    { g: join(ring(5, (a) => T(cyl(0.05, 0.8, 6), cos(a) * 1.13, -1.12, sin(a) * 1.13)), T(cyl(0.05, 0.5, 6), 0, 0.1, 0)), ...P(WHITE, 0.3) },
  ] },
};

/* ------------------------------------------------------------ 童話 */
/** 糖霜滴落的邊 */
const icing = (w, d, y, n = 11, o = {}) => ({ g: T(sheet((a, b) => { const x = (a - 0.5) * w; const drip = 0.16 + 0.2 * abs(sin(a * PI * n * 0.5)) ** 0.7; return [x, -b * drip, d / 2 + 0.05 * sin(b * PI)]; }, n * 8, 5, 0.07), 0, y, 0), ...P(WHITE, 0.25), ...o });
const candyDots = (list, r) => ({ g: join(list.map(([x, y, z]) => T(ball(r, 10, 7), x, y, z, 0, 0, 0, 1, 1, 0.7))), rough: 0.15, c: (x, y) => [H('#ff5a7a'), H('#ffd34a'), H('#5fd0ef'), H('#8fdc6a'), H('#c98de8')][floor(abs(x * 3.7 + y * 5.3) + 0.3) % 5] });
const ginger = (w, h, d, roof, o = {}) => {
  const pitch = h * 0.72;
  const L = hypot(w / 2 + 0.35, pitch);
  const a = atan2(pitch, w / 2 + 0.35);
  const edge = (x) => h + pitch * (1 - abs(x) / (w / 2 + 0.35));
  return { lod: true, err: 0.03, parts: [
    { g: T(ext([[-w / 2, 0], [w / 2, 0], [w / 2, h], [0, h + pitch * 0.94], [-w / 2, h]], d, 0.05), 0, 0, -d / 2), rough: 0.75, c: (x, y, z) => mix(H('#c67f3e'), H('#b06a2e'), 0.5 + 0.5 * sin(x * 9) * sin(y * 8 + z * 7)) },
    { g: S(T(pad(L + 0.2, 0.24, d + 0.8, 0.09, 4), w / 4 + 0.12, h + pitch / 2 + 0.12, 0, 0, 0, -a)), ...P(roof, 0.3) },
    // 屋頂糖豆與屋脊
    { g: S(join(Array.from({ length: 12 }, (_, i) => { const t = ((i % 3) + 0.6) / 3.2; const x = t * (w / 2 + 0.35); return T(ball(0.15, 10, 7), x + 0.13, edge(x) + 0.27, (floor(i / 3) - 1.5) * d * 0.27); }))), rough: 0.15, c: (x, y, z) => [H('#ff5a7a'), H('#ffd34a'), H('#5fd0ef'), WHITE][((floor(z * 1.3) + floor(abs(x) * 2)) % 4 + 4) % 4] },
    { g: tube(Array.from({ length: 30 }, (_, i) => [0, h + pitch + 0.3 + 0.05 * sin(i * 1.9), (i / 29 - 0.5) * (d + 0.8)]), 0.16, 60, 9), ...P(WHITE, 0.25) },
    { g: S(tube(Array.from({ length: 40 }, (_, i) => { const t = i / 39; const x = 0.05 + t * (w / 2 + 0.36); return [x, edge(x) + 0.05 - 0.07 * abs(sin(t * 16)), d / 2 + 0.44]; }), 0.1, 80, 7)), ...P(WHITE, 0.25) },
    // 門：巧克力片、棒棒糖門柱
    { g: T(ext([[-0.5, 0], [0.5, 0], [0.5, 1.2], ...Array.from({ length: 9 }, (_, i) => [0.5 * cos((i / 8) * PI), 1.2 + 0.5 * sin((i / 8) * PI)]), [-0.5, 1.2]], 0.09, 0.02), 0, 0, d / 2 + 0.02), ...P(H('#6b3a22'), 0.3) },
    { g: T(tube([[-0.6, 0, 0], [-0.6, 1.2, 0], ...Array.from({ length: 9 }, (_, i) => [-0.6 * cos((i / 8) * PI), 1.2 + 0.6 * sin((i / 8) * PI), 0]), [0.6, 1.2, 0], [0.6, 0, 0]], 0.085, 60, 8), 0, 0, d / 2 + 0.07), rough: 0.25, c: (x, y) => (floor((x * 1.2 + y) * 5.2) % 2 ? RED : WHITE) },
    { g: T(ball(0.06), 0.3, 0.85, d / 2 + 0.14), c: GOLD, rough: 0.2 },
    ...[-1, 1].flatMap((s) => [
      { g: T(box(0.62, 0.62, 0.05, 0.02), s * w * 0.32, h * 0.6, d / 2 + 0.03), c: H('#ffe08a'), rough: 0.2, glow: 2.1 },
      { g: T(join(box(0.78, 0.09, 0.09, 0.03), T(box(0.78, 0.09, 0.09, 0.03), 0, 0.35, 0), T(box(0.78, 0.09, 0.09, 0.03), 0, -0.35, 0), T(box(0.09, 0.78, 0.09, 0.03), 0.35, 0, 0), T(box(0.09, 0.78, 0.09, 0.03), -0.35, 0, 0), box(0.07, 0.7, 0.07, 0.02)), s * w * 0.32, h * 0.6, d / 2 + 0.05), ...P(WHITE, 0.3) },
    ]),
    candyDots([[-w * 0.44, 0.3, d / 2 + 0.03], [-w * 0.44, 0.75, d / 2 + 0.03], [w * 0.44, 0.3, d / 2 + 0.03], [w * 0.44, 0.75, d / 2 + 0.03], [0, h + pitch * 0.42, d / 2 + 0.03], [-0.42, h + pitch * 0.2, d / 2 + 0.03], [0.42, h + pitch * 0.2, d / 2 + 0.03]], 0.13),
    // 煙囪：糖霜頂
    { g: T(box(0.6, 1.6, 0.6, 0.05), w * 0.27, h + pitch * 0.85, -d * 0.2), ...P(H('#b06a2e'), 0.7) },
    { g: T(pad(0.78, 0.24, 0.78, 0.1, 4), w * 0.27, h + pitch * 0.85 + 0.86, -d * 0.2), ...P(WHITE, 0.25) },
    { g: S(T(ball(0.5, 14, 9), w / 2 + 0.35, 0.2, d / 2 - 0.2, 0, 0, 0, 1, 0.75, 1)), ...P(o.g ?? H('#ff8fb0'), 0.3) },
  ] };
};
const lolly = (h, r, c1, c2, s = 0.06) => {
  const swirl = tube(Array.from({ length: 60 }, (_, i) => { const t = i / 59; const a = t * 2 * PI * 2.6; const q = r * (0.05 + 0.8 * t); return [cos(a) * q, sin(a) * q, r * (0.225 - 0.06 * t ** 4)]; }), (t) => r * (0.06 + 0.045 * t), 80, 6);
  return [
    { g: T(cyl(s, h, 10), 0, h / 2, 0), ...P(WHITE, 0.4) },
    { g: T(latheZ(sleek([[0, -r * 0.24], [r * 0.7, -r * 0.23], [r * 0.95, -r * 0.13], [r, 0], [r * 0.95, r * 0.13], [r * 0.7, r * 0.23], [0, r * 0.24]], 2), 36, 3), 0, h + r * 0.75, 0), ...P(c2, 0.12, { glow: 0.3 }) },
    { g: join(T(swirl, 0, h + r * 0.75, 0), T(swirl, 0, h + r * 0.75, 0, 0, PI)), ...P(c1, 0.1, { glow: 0.3 }) },
    { g: join(T(ext(oval(0.2 * r, 0.32 * r), 0.07 * r, 0.02), 0.2 * r, h - 0.2 * r, 0.05, 0, 0, -0.9), T(ext(oval(0.2 * r, 0.32 * r), 0.07 * r, 0.02), -0.2 * r, h - 0.2 * r, 0.05, 0, 0, 0.9), T(ball(0.1 * r, 9, 7), 0, h - 0.2 * r, 0.09)), ...P(c1, 0.4) },
  ];
};
/** 拐杖糖；n 是條紋數 */
const cane = (h, r, n = 22, c1 = RED, c2 = WHITE) => {
  const pts = [[0, 0, 0], [0, h * 0.5, 0], [0, h * 0.82, 0], [r * 1.6, h * 0.97, 0], [r * 4, h, 0], [r * 6.2, h * 0.94, 0], [r * 7, h * 0.82, 0]];
  const [a, b] = stripes(pts, r, n, 12);
  return [{ g: a, ...P(c1, 0.16, { glow: 0.2 }) }, { g: join(b, T(ball(r, 12, 8), ...pts.at(-1))), ...P(c2, 0.16, { glow: 0.2 }) }];
};
const cream = (r, h, c, n = 3) => ({ f: (x, y, z) => { const t = clamp(y / h); const a = atan2(z, x); const R = r * (1 - t) ** 0.75 * (1 + 0.13 * cos(a * 6 - y * (9 / r) * 0.55)); return (hypot(x, z) - R) * 0.7; }, lo: [-r * 1.3, 0, -r * 1.3], hi: [r * 1.3, h * 1.02, r * 1.3], cell: r * 0.09, tris: 900, rough: 0.35, c });
const lift = (p, y) => (p.f ? { ...p, f: (a, b, c) => p.f(a, b - y, c), lo: [p.lo[0], p.lo[1] + y, p.lo[2]], hi: [p.hi[0], p.hi[1] + y, p.hi[2]], c: typeof p.c === 'function' ? (a, b, c, n) => p.c(a, b - y, c, n) : p.c } : { ...p, g: T(p.g, 0, y, 0) });
/** 城堡塔樓：圓柱、垛口、尖頂、旗子、窗 */
const turret = (x, z, r, h, roof, o = {}) => {
  const put = (g) => T(g, x, 0, z);
  const y = o.y ?? 0;
  return [
    { g: put(lathe([[r * 1.12, y], [r, y + r * 0.6], [r * 0.96, h - r * 0.7], [r * 1.24, h], [r * 1.24, h + r * 0.45], [r * 1.0, h + r * 0.45]], 26, 0.7)), rough: 0.7, c: (a, b, q) => { const row = floor(b * 1.15); const u = (atan2(q - z, a - x) * r * 1.1 + (row % 2) * 0.5 + 60) % 1; return mix(o.wall ?? H('#fff0f4'), H('#f2cfdc'), u < 0.06 || (b * 1.15) % 1 < 0.08 ? 0.9 : rnd(floor(u * 3 + row * 7), row) * 0.18); } },
    { g: put(join(ring(10, (a) => T(box(r * 0.42, r * 0.42, r * 0.24, 0.03), cos(a) * r * 1.13, h + r * 0.62, sin(a) * r * 1.13, 0, -a + PI / 2)))), ...P(WHITE, 0.6) },
    { g: put(lathe([[r * 1.34, h + r * 0.62], [r * 1.02, h + r * 1.25], [r * 0.5, h + r * 2.5], [0.03, h + r * 3.9]], 26, 2)), rough: 0.35, c: (a, b) => mix(roof, mix(roof, H('#ffffff'), 0.35), 0.5 + 0.5 * sin(b * 7)) },
    { g: put(join(T(cyl(0.05, r * 1.3, 6), 0, h + r * 4.4, 0), T(ball(r * 0.12, 10, 7), 0, h + r * 3.92, 0))), c: GOLD, rough: 0.25, metal: 0.5 },
    { g: put(T(sheet((a, b) => [a * r * 1.1, (b - 0.5) * r * 0.55 * (1 - a * 0.9), 0.1 * sin(a * 6)], 12, 3, 0.02), 0.04, h + r * 4.75, 0)), ...P(H('#ff5a8a'), 0.6) },
    ...(o.win ?? [0.55]).map((q) => ({ g: put(join(...[0, PI / 2, -PI / 2].map((a) => T(ext([[-0.3, -0.5], [0.3, -0.5], [0.3, 0.3], [0, 0.7], [-0.3, 0.3]].map(([p, t]) => [p * r * 0.42, t * r * 0.55]), 0.06, 0.01), sin(a) * r * 0.97, h * q, cos(a) * r * 0.97, 0, a)))), c: H('#ffdf8c'), rough: 0.2, glow: 2.2 })),
  ];
};

const pole = (h, r, c1) => { const [a, b] = stripes([[0, 0, 0], [0, h / 2, 0], [0, h, 0]], r, 14, 9); return [{ g: a, ...P(c1, 0.3) }, { g: b, ...P(WHITE, 0.3) }]; };

const tale = {
  ginger1: ginger(4.4, 2.5, 4.4, H('#ff8fb0')),
  ginger2: ginger(3.8, 2.9, 4.0, H('#6fc7e8'), { g: H('#ffd34a') }),
  ginger3: ginger(5.2, 2.3, 4.6, H('#9ad86a'), { g: H('#c98de8') }),
  lolly1: { lod: true, err: 0.02, parts: lolly(2.9, 0.95, H('#ff5a8a'), WHITE) },
  lolly2: { lod: true, err: 0.02, parts: lolly(2.2, 0.75, H('#5fc4ef'), H('#fff6c2')) },
  lolly3: { lod: true, err: 0.02, parts: lolly(3.5, 0.8, H('#ffb52e'), H('#fff1f6')) },
  cane: { lod: true, err: 0.02, parts: [cane(4.6, 0.26)] },
  // 棉花糖樹
  cotton1: { lod: true, err: 0.05, parts: [...pole(2.4, 0.16, H('#ff8fb0')), crown([[0, 3.5, 0, 1.4], [0.95, 3.0, 0.3, 0.95], [-0.9, 3.1, -0.3, 1.0], [0.1, 4.5, 0, 0.95]], { q: 3.4, low: H('#c9c0d8') })] },
  cotton2: { lod: true, err: 0.05, parts: [...pole(1.8, 0.14, H('#8fd0ff')), crown([[0, 2.6, 0, 1.1], [0.1, 3.6, 0, 0.8], [0.0, 4.3, 0.05, 0.5]], { q: 3.4, tris: 620, low: H('#c9c0d8') })] },
  cupcake: { lod: true, err: 0.03, parts: [
    { g: lathe([[0, 0], [1.05, 0], [1.4, 1.3], [0, 1.3]], 48, 0.6), rough: 0.6, c: (x, y, z) => (sin(atan2(z, x) * 24) > 0 ? H('#7fd0e8') : H('#fff6ea')) },
    lift(cream(1.55, 2.1, (x, y) => mix(H('#ff9fc0'), H('#fff0f5'), clamp(y / 2.1))), 1.25),
    { g: T(ball(0.34, 16, 11), 0, 3.42, 0), ...P(H('#e8203a'), 0.1) }, { g: tube([[0, 3.7, 0], [0.05, 3.95, 0.02], [0.22, 4.15, 0.02]], 0.03, 8, 6), ...P(H('#5a8a3a')) },
    { g: join(ring(18, (a, i) => { const y = 1.55 + rnd(i, 2) * 1.1; const r = 1.5 * (1 - clamp((y - 1.25) / 2.1)) ** 0.75; return T(pill(0.04, 0.16, 2, 6), cos(a) * r, y, sin(a) * r, rnd(i) * 3, 0, rnd(i, 1) * 3); })), rough: 0.3, c: (x, y, z) => [H('#ffd34a'), H('#5fd0ef'), H('#8fdc6a'), H('#c98de8')][floor(abs(x * 7 + z * 5 + y * 3)) % 4] },
  ] },
  icecream: { lod: true, err: 0.03, parts: [
    { g: T(lathe([[0, 0], [0.12, 0.1], [0.95, 2.3], [1.02, 2.42], [0.9, 2.5]], 30, 1), 0, 0, 0), rough: 0.7, c: (x, y, z) => { const a = atan2(z, x) * 5; return abs(sin(a + y * 4)) < 0.22 || abs(sin(a - y * 4)) < 0.22 ? H('#b8742e') : H('#e9ae62'); } },
    ...[[0, 3.0, 0.98, '#fff0c9'], [0, 4.2, 0.82, '#ff9fc0'], [0, 5.15, 0.62, '#8fdcc4']].map(([x, y, r, c]) => ({ f: (a, b, q) => ell(x, y, 0, r, r * 0.92, r)(a, b, q) - 0.04 * sin(atan2(q, a) * 9) * smooth(y, y - r * 0.6, b), lo: [-1.2, y - 1.1, -1.2], hi: [1.2, y + 1.1, 1.2], cell: 0.09, tris: 520, ...P(H(c), 0.45) })),
    { g: T(ball(0.2, 12, 9), 0, 5.86, 0), ...P(H('#e8203a'), 0.1) },
  ] },
  gumdrop: { parts: [{ g: lathe(sleek([[0, 0], [0.42, 0], [0.46, 0.1], [0.36, 0.42], [0.18, 0.6], [0, 0.64]], 3), 22, 3), tint: 0.5, rough: 0.2, c: (x, y, z) => mix(H('#e8e8e8'), H('#ffffff'), rnd(floor(x * 40) + floor(z * 40) * 7, floor(y * 40))) }] },
  gift: { parts: [{ g: T(pad(0.58, 0.46, 0.58, 0.04, 3), 0, 0.24, 0), ...P(H('#8f7ff0'), 0.4) }, { g: join(T(pad(0.63, 0.12, 0.63, 0.03, 3), 0, 0.46, 0)), ...P(H('#a99bff'), 0.4) }, { g: join(T(box(0.1, 0.54, 0.65, 0.01), 0, 0.26, 0), T(box(0.65, 0.54, 0.1, 0.01), 0, 0.26, 0)), ...P(H('#ffd34a'), 0.3) }, { g: S(T(torus(0.1, 0.032, 16, 7), 0.1, 0.6, 0, 0, 0, 0.6)), ...P(H('#ffd34a'), 0.3) }] },
  star: { parts: [{ g: T(ext(puffStar(0.46), 0.16, 0.09, [], 5), 0, 0, -0.08), c: (x, y) => mix(H('#ffb52e'), H('#fff07a'), smooth(-0.4, 0.4, y)), rough: 0.12, glow: 1.2 }, { g: S(T(ball(0.045, 9, 7), 0.11, 0.04, 0.17, 0, 0, 0, 1, 1.4, 0.5)), ...P(H('#4a2a1a'), 0.1) }, { g: T(torus(0.055, 0.014, 12, 5, PI), 0, -0.05, 0.175, 0, 0, PI), ...P(H('#4a2a1a')) }, { g: S(T(ball(0.045, 8, 6), 0.2, -0.05, 0.155, 0, 0, 0, 1.2, 0.8, 0.4)), ...P(H('#ff8f7a'), 0.4) }] },
  // 彈跳蘑菇（會壓扁再彈起）
  bouncer: { parts: shroom(0.42, 2.45, H('#ff6fa5'), H('#e8407f'), WHITE, 0.5) },
  balloon: { lod: true, err: 0.05, parts: [
    { g: lathe(sleek([[0.7, 2.6], [1.5, 3.6], [2.9, 5.4], [3.5, 7.4], [3.2, 9.3], [1.9, 10.8], [0, 11.3]], 3), 36, 3), tint: 0.5, rough: 0.4, glow: 0.25, c: (x, y, z) => (floor((atan2(z, x) / (2 * PI) + 1 + 1 / 72) * 12) % 2 ? H('#ffffff') : H('#ffd9e6')) },
    { g: T(pad(1.5, 1.1, 1.5, 0.12, 4), 0, 0.55, 0), rough: 0.8, c: (x, y, z) => (sin(x * 26 + z * 26) * sin(y * 24) > 0 ? H('#c98b4e') : H('#a96c36')) },
    { g: join(...[-1, 1].flatMap((a) => [-1, 1].map((b) => tube([[a * 0.62, 1.05, b * 0.62], [a * 0.5, 2.7, b * 0.5]], 0.03, 2, 5)))), ...P(H('#8a5a3a')) },
    { g: T(torus(0.7, 0.07, 22, 7), 0, 2.62, 0, PI / 2), ...P(H('#ff8fb0'), 0.4) },
    { g: join(ring(4, (a) => T(ext(heart(0.62), 0.12, 0.04), cos(a + 0.4) * 3.42, 7.5, sin(a + 0.4) * 3.42, 0, -a - 0.4 + PI / 2))), ...P(H('#ff5a8a'), 0.3, { glow: 0.4 }) },
  ] },
  // 主城堡
  castle: { parts: [
    { g: T(box(17, 11, 13, 0.3), 0, 5.5, 0), rough: 0.7, c: (x, y, z) => { const r = floor(y * 0.9); const u = (x + z + (r % 2) * 0.6 + 60) % 1.2; return mix(H('#fff0f4'), H('#f2cfdc'), u < 0.07 || (y * 0.9) % 1 < 0.07 ? 0.9 : rnd(floor(u * 4 + r * 5), r) * 0.15); } },
    { g: join(...Array.from({ length: 9 }, (_, i) => [T(box(1.1, 1.1, 0.6, 0.06), (i - 4) * 2, 11.5, 6.4), T(box(1.1, 1.1, 0.6, 0.06), (i - 4) * 2, 11.5, -6.4)]).flat()), ...P(WHITE, 0.6) },
    turret(8.6, 6.4, 2.3, 15, H('#ff8fb0'), { win: [0.45, 0.75] }), turret(-8.6, 6.4, 2.3, 15, H('#ff8fb0'), { win: [0.45, 0.75] }), turret(8.6, -6.4, 2.1, 17.5, H('#8fb8ff'), { win: [0.7] }), turret(-8.6, -6.4, 2.1, 17.5, H('#8fb8ff'), { win: [0.7] }),
    turret(0, -1, 3.6, 24, H('#c98de8'), { win: [0.62, 0.84] }), turret(4.6, 1.5, 1.5, 19, H('#ffc843'), { y: 9, win: [0.82] }), turret(-4.6, 1.5, 1.5, 21, H('#6fd0c4'), { y: 9, win: [0.82] }),
    { g: T(ext([[-2.1, 0], [2.1, 0], [2.1, 3.4], ...Array.from({ length: 13 }, (_, i) => [2.1 * cos((i / 12) * PI), 3.4 + 2.1 * sin((i / 12) * PI)]), [-2.1, 3.4]], 0.2, 0.04), 0, 0, 6.45), ...P(H('#9a5a34'), 0.6) },
    { g: T(ext(heart(1.5), 0.3, 0.08), 0, 8.3, 6.5), c: H('#ff5a8a'), rough: 0.2, glow: 1.4 },
  ] },
};

/* ------------------------------------------------------------ 拱門：半寬固定 13.5，遊戲依路寬左右縮放 */
const GX = 13.5;
const vine = (pts, r, n = 60, seed = 1) => ({ g: join(Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; const k = t * (pts.length - 1); const a = pts[floor(k)]; const b = pts[Math.min(pts.length - 1, floor(k) + 1)]; const f = k - floor(k); const q = r * (0.7 + 0.6 * rnd(i, seed)); return T(ball(q, 7, 5), mix2(a[0], b[0], f) + (rnd(i, seed + 1) - 0.5) * r, mix2(a[1], b[1], f) + (rnd(i, seed + 2) - 0.5) * r, mix2(a[2], b[2], f) + (rnd(i, seed + 3) - 0.5) * r); })), rough: 0.85, c: (x, y, z, n2) => mix(H('#4f8f36'), H('#a8d45c'), clamp(0.35 + 0.5 * n2[1] + 0.3 * sin(x * 5 + z * 4))) });
const mix2 = (a, b, t) => a + (b - a) * t;
const hang = (x, y, z, l, c, glow = 3) => [
  { g: T(cyl(0.018, l, 5, 0.002), x, y - l / 2, z), ...P(WOOD2, 0.8) },
  { g: T(lathe([[0, -0.42], [0.19, -0.38], [0.27, -0.12], [0.24, 0.14], [0.12, 0.26], [0, 0.26]], 14, 2), x, y - l - 0.3, z), c, rough: 0.3, glow },
  { g: T(lathe([[0.31, 0.12], [0.16, 0.34], [0, 0.4]], 14), x, y - l - 0.3, z), ...P(DARK, 0.4) },
];
const gates = {
  gateForest: { lod: true, err: 0.03, parts: [
    ...[-1, 1].map((s) => ({ f: combine([{ f: cap([s * GX, -0.6, 0], [s * (GX - 0.5), 9.6, 0], 1.15, 0.72), k: 0.5 }, ...ring(5, (a, i) => ({ f: cap([s * GX + cos(a) * 0.7, 0.7, sin(a) * 0.7], [s * GX + cos(a + 0.3) * (2.2 + rnd(i, s + 2) * 0.7), -0.35, sin(a + 0.3) * (2.0 + rnd(i, 4) * 0.6)], 0.5, 0.2), k: 0.5 })), { f: cap([s * (GX - 0.4), 7.4, 0], [s * (GX + 2.6), 10.4, 0.6], 0.42, 0.2), k: 0.4 }]), lo: [s > 0 ? 9.5 : -17.5, -0.7, -3.4], hi: [s > 0 ? 17.5 : -9.5, 11, 3.4], cell: 0.13, tris: 1500, rough: 0.9, c: (x, y, z, n) => mix(mix(H('#8f6040'), H('#5f3b25'), 0.5 + 0.5 * sin(atan2(z, x - s * GX) * 13 + sin(y * 1.4) * 1.3)), H('#86ad4f'), smooth(0.35, 0.8, n[1]) * smooth(3.2, 0, y)) })),
    { g: tube([[-GX - 1.4, 8.9, 0], [-7, 9.7, 0], [0, 10.0, 0], [7, 9.7, 0], [GX + 1.4, 8.9, 0]], 0.5, 40, 12), rough: 0.9, c: (x, y, z) => mix(H('#9a6844'), H('#6b442b'), 0.5 + 0.5 * sin(atan2(z, y - 9.6) * 11 + x)) },
    vine([[-GX - 2.6, 10.6, 0.4], [-GX, 9.9, 0], [-7, 10.2, 0], [0, 10.5, 0], [7, 10.2, 0], [GX, 9.9, 0], [GX + 2.6, 10.6, 0.4]], 0.62, 90, 3),
    vine([[-GX + 0.6, 9.2, -0.5], [-GX + 0.3, 6.8, -0.8], [-GX + 0.9, 5.2, -0.8]], 0.3, 18, 7), vine([[GX - 0.6, 9.2, -0.5], [GX - 0.2, 7.2, -0.8], [GX - 0.8, 5.6, -0.8]], 0.3, 18, 9),
    ...[[-10.6, 9.0, 0.5], [-8.4, 9.2, 0.9], [8.4, 9.2, 0.9], [10.6, 9.0, 0.5]].map(([x, y, l]) => hang(x, y, 0, l, H('#ffcf66'))),
    ...[-1, 1].flatMap((s) => [[0.6, -1.15, 2.1, 0.55, '#e8402e'], [-0.5, -1.0, 3.3, 0.4, '#f08a3c'], [0.1, -1.25, 1.1, 0.36, '#58d6e8']].flatMap(([dx, dz, y, r, c]) => shroom(0.42, r, H(c), H(c), WHITE).slice(0, 5).map((p) => ({ ...p, g: T(p.g, s * (GX + dx * 0.8), y, dz, -0.25) })))),
  ] },
  gateTale: { lod: true, err: 0.03, parts: [
    ...(() => {
      const arch = Array.from({ length: 25 }, (_, i) => { const a = PI - (i / 24) * PI; return [cos(a) * GX, i === 0 || i === 24 ? 0 : 3.2 + sin(a) * 7.4, 0]; });
      const [a, b] = stripes(arch, 0.62, 44, 16);
      const [c, d] = stripes(arch.map(([x, y]) => [x * 1.115, y * 1.09, 0]), 0.34, 60, 10);
      return [{ g: a, ...P(H('#ff5a8a'), 0.16, { glow: 0.2 }) }, { g: b, ...P(WHITE, 0.16, { glow: 0.2 }) }, { g: c, ...P(H('#6fd0ef'), 0.16, { glow: 0.2 }) }, { g: d, ...P(H('#fff1b8'), 0.16, { glow: 0.2 }) }];
    })(),
    { g: T(ext(puffStar(1.5), 0.5, 0.22, [], 5), 0, 11.5, -0.6), c: (x, y) => mix(H('#ffb52e'), H('#fff07a'), smooth(10.2, 12.8, y)), rough: 0.12, glow: 1.6 },
    ...[-1, 1].flatMap((s) => [
      { g: T(lathe(sleek([[0, 0], [1.5, 0], [1.65, 0.35], [1.3, 1.4], [0.7, 2.0], [0, 2.1]], 3), 22, 3), s * (GX + 0.3), 0, 0), ...P(s > 0 ? H('#8fdcc4') : H('#c98de8'), 0.2) },
      { g: T(lathe(sleek([[0, 0], [0.9, 0], [1.0, 0.2], [0.8, 0.9], [0.4, 1.25], [0, 1.3]], 3), 18, 3), s * (GX + 2.3), 0, -0.6), ...P(H('#ffd34a'), 0.2) },
      ...lolly(3.6, 1.1, s > 0 ? H('#ffb52e') : H('#5fc4ef'), WHITE, 0.09).map((p) => ({ ...p, g: T(p.g, s * (GX + 3.6), 0, 0.6) })),
      { g: join(...[-1, 1].map((k) => T(ext(heart(1.0), 0.24, 0.08), s * (GX - 1.1) + k * 0.36, 8.1, -0.75, 0, 0, s * 0.5 + k * 1.35, 0.8))), ...P(H('#ff3f74'), 0.2) },
    ]),
    { g: join(Array.from({ length: 21 }, (_, i) => { const a = PI * (0.06 + 0.88 * (i / 20)); return T(ball(0.21, 10, 7), cos(a) * GX * 0.945, 3.2 + sin(a) * 6.75, -0.35); })), rough: 0.2, glow: 2.6, c: (x) => [H('#ffd34a'), H('#7de0ff'), H('#ffa0c4')][floor(abs(x * 1.3)) % 3] },
  ] },
  // 城堡大門：兩座塔夾一道拱橋
  gateCastle: { lod: true, err: 0.04, parts: [
    turret(15.2, 0, 2.7, 12, H('#ff8fb0'), { win: [0.42, 0.74] }), turret(-15.2, 0, 2.7, 12, H('#ff8fb0'), { win: [0.42, 0.74] }),
    { g: T(ext([[13.2, 12.4], [-13.2, 12.4], [-13.2, 5.4], ...Array.from({ length: 17 }, (_, i) => { const a = PI - (i / 16) * PI; return [cos(a) * 12.4, 5.4 + sin(a) * 4.4]; }), [13.2, 5.4]], 2.6, 0.12), 0, 0, -1.3), rough: 0.7, c: (x, y) => { const row = floor(y * 1.1); const u = (x * 0.8 + (row % 2) * 0.5 + 60) % 1; return mix(H('#fff0f4'), H('#f2cfdc'), u < 0.07 || (y * 1.1) % 1 < 0.08 ? 0.9 : rnd(floor(u * 3 + row * 7), row) * 0.18); } },
    { g: join(Array.from({ length: 13 }, (_, i) => T(box(1.15, 1.1, 3.0, 0.08), (i - 6) * 2.0, 12.85, 0))), ...P(WHITE, 0.6) },
    { g: join(...[-1.5, 1.42].map((z) => tube(Array.from({ length: 25 }, (_, i) => { const a = PI - (i / 24) * PI; return [cos(a) * 12.4, 5.4 + sin(a) * 4.4, z]; }), 0.2, 50, 7))), ...P(H('#ffc843'), 0.25, { glow: 0.5 }) },
    { g: join(T(ext(heart(1.7), 0.4, 0.12), 0, 11.1, -1.75), T(ext(heart(1.7), 0.4, 0.12), 0, 11.1, 1.35)), c: H('#ff5a8a'), rough: 0.2, glow: 1.6 },
    { g: S(join(...[4.5, 8.5].map((x) => T(ext([[-0.6, 1.6], [0.6, 1.6], [0.6, -1.5], [0, -2.0], [-0.6, -1.5]], 0.06, 0.01), x, 10.7, -1.45)))), rough: 0.6, c: (x) => (abs(x) > 6.5 ? H('#8fb8ff') : H('#c98de8')) },
  ] },
};

/* ------------------------------------------------------------ 觀眾：一團一團會跳的小動物 */
const fan = (body, belly, prims, extra = []) => ({ lod: false, parts: [
  { f: combine([{ f: ell(0, 0.34, 0, 0.27, 0.33, 0.24), k: 0.09, c: body }, { f: ell(0, 0.82, 0.02, 0.33, 0.29, 0.29), k: 0.07, c: body }, { f: cap([0.24, 0.5, 0.05], [0.37, 0.78, 0.12], 0.075, 0.08), k: 0.05, c: body }, { f: cap([-0.24, 0.5, 0.05], [-0.37, 0.78, 0.12], 0.075, 0.08), k: 0.05, c: body }, { f: ell(0.13, 0.05, 0.08, 0.11, 0.07, 0.15), k: 0.04, c: body }, { f: ell(-0.13, 0.05, 0.08, 0.11, 0.07, 0.15), k: 0.04, c: body }, ...prims]), lo: [-0.62, -0.05, -0.45], hi: [0.62, 1.62, 0.5], cell: 0.05, tris: 640, rough: 0.8, c: (x, y, z) => mix(body, belly, smooth(0.24, 0.16, hypot(x * 1.1, (y - 0.32) * 0.85)) * (z > 0 ? 1 : 0) + (prims.muzzle ?? 0)) },
  { g: S(T(ball(0.042, 9, 7), 0.125, 0.86, 0.285, 0, 0, 0, 1, 1.25, 0.6)), ...P(H('#241c1c'), 0.08) },
  { g: S(T(ball(0.05, 8, 6), 0.215, 0.765, 0.245, 0, 0.6, 0, 1, 0.65, 0.4)), ...P(H('#ff9fae'), 0.6) },
  ...extra,
] });
const nose = (c, y = 0.785, s = 0.03) => ({ g: T(ball(s, 9, 6), 0, y, 0.32, 0, 0, 0, 1.2, 0.85, 0.7), ...P(c, 0.3) });
const W0 = H('#fffaf4');
const crowd = {
  fanRabbit: fan(W0, H('#ffe9ee'), [{ f: cap([0.12, 1.02, 0], [0.17, 1.44, -0.04], 0.075, 0.07), k: 0.03 }, { f: cap([-0.12, 1.02, 0], [-0.17, 1.44, -0.04], 0.075, 0.07), k: 0.03 }], [nose(H('#ff8fa5')), { g: S(T(ball(1, 9, 7), 0.15, 1.24, 0.045, 0, 0, -0.12, 0.03, 0.16, 0.02)), ...P(H('#ffb3c2')) }]),
  fanFrog: fan(H('#7fcf5a'), H('#f2f7c9'), [{ f: ell(0.17, 1.08, 0.08, 0.11, 0.11, 0.1), k: 0.03 }, { f: ell(-0.17, 1.08, 0.08, 0.11, 0.11, 0.1), k: 0.03 }], [{ g: S(T(ball(0.062, 10, 8), 0.17, 1.1, 0.14)), ...P(WHITE, 0.1) }, { g: S(T(ball(0.036, 9, 7), 0.17, 1.1, 0.185)), ...P(H('#241c1c'), 0.08) }]),
  fanChick: fan(H('#ffd84a'), H('#fff0a8'), [{ f: ell(0, 1.13, 0, 0.05, 0.08, 0.05), k: 0.04 }], [{ g: T(lathe([[0.055, 0], [0, 0.1]], 10), 0, 0.79, 0.3, PI / 2, 0, 0, 1.2, 1, 0.8), ...P(H('#ff8f2e'), 0.4) }]),
  fanPig: fan(H('#ffb3c2'), H('#ffd3dc'), [{ f: ell(0.21, 1.07, 0.02, 0.08, 0.1, 0.05), k: 0.02 }, { f: ell(-0.21, 1.07, 0.02, 0.08, 0.1, 0.05), k: 0.02 }], [{ g: T(latheZ([[0, 0.05], [0.075, 0.05], [0.09, 0.02], [0.09, -0.02]], 16), 0, 0.78, 0.31), ...P(H('#ff8fa5'), 0.5) }]),
};

/** forest.mjs 也用得到的零件；森林自己才有的模型搬過去，其他地圖共用的留著 */
export { crown, crownBig, grain, hang, log, pine, rnd, ring, roundDoor, roundWin, shroom, stone, tree, trunk, tufts, vine, P, H, GX };
const MOVED = ['acornhouse', 'tent', 'campfire', 'lantern', 'signpost', 'bigtree', 'logpile', 'shroomR', 'shroomB', 'gateForest'];
export const moved = Object.fromEntries([...Object.entries(forest), ...Object.entries(gates)].filter(([k]) => MOVED.includes(k)));

const out = {};
// 會湊近看或整張圖只有一個的，不需要遠景版
const single = ['spring', 'castle', 'bigtree', 'bouncer'];
for (const g of [forest, city, tale, gates, crowd, items, blocks]) for (const [k, v] of Object.entries(g)) if (!MOVED.includes(k)) out[k] = single.includes(k) ? { ...v, low: false } : v;
export default out;
