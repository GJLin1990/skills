// 點心補給與道具。中心大約在原點，正面朝 +Z；貼地的東西（香蕉皮）地面 y = 0。
import { ell, combine, hex as H, mix, smooth, clamp } from './sdf.mjs';
import { T, S, join, lathe, latheZ, cyl, ball, torus, pad, ext, tube, sheet, heart, star, sleek, pawPrint } from './hard.mjs';

const { PI, sin, cos, hypot, atan2, abs, floor } = Math;
const P = (c, rough = 0.5, o) => ({ c: typeof c === 'string' ? H(c) : c, rough, ...o });
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * 2 * PI, i));
const INK = '#3a2420';

/** 小表情：圓眼、微笑、腮紅。s 是大小，z 是臉所在的表面 */
const face = (y, z, s = 1, o = {}) => [
  { g: S(T(ball(0.052 * s, 12, 9), 0.13 * s * (o.wide ?? 1), y, z, 0, 0, 0, 1, 1.35, 0.5)), ...P(INK, 0.08) },
  { g: S(T(ball(0.017 * s, 7, 5), 0.118 * s * (o.wide ?? 1), y + 0.03 * s, z + 0.024 * s)), ...P('#ffffff', 0.1, { glow: 0.5 }) },
  { g: T(torus(0.045 * s, 0.013 * s, 12, 5, PI), 0, y - 0.045 * s, z + 0.012 * s, 0, 0, PI), ...P(INK, 0.4) },
  { g: S(T(ball(0.05 * s, 9, 6), 0.225 * s * (o.wide ?? 1), y - 0.065 * s, z - (o.cheek ?? 0.02) * s, 0, (o.turn ?? 0.35), 0, 1.15, 0.72, 0.35)), ...P('#ff8f8a', 0.6) },
];

const strawberry = (x, y, z, s) => [
  { g: T(lathe(sleek([[0, -0.17], [0.09, -0.1], [0.15, 0.04], [0.12, 0.13], [0, 0.15]], 3), 16, 3), x, y, z, 0, 0, 0, s), ...P('#ff3f4f', 0.16) },
  { g: join(ring(12, (a, i) => { const h = -0.08 + 0.055 * (i % 3); const r = [0.118, 0.142, 0.15][i % 3] * 0.985; return T(ball(0.011, 5, 4), x + cos(a) * r * s, y + h * s, z + sin(a) * r * s, 0, 0, 0, s, s * 1.5, s); })), ...P('#ffe27a', 0.4) },
  { g: join(ring(6, (a) => T(ball(0.06, 7, 4), x + cos(a) * 0.075 * s, y + 0.145 * s, z + sin(a) * 0.075 * s, 0, -a, -0.35, s, s * 0.25, s * 0.5))), ...P('#5fae3e', 0.6) },
];

/** 切片蛋糕：尖端朝後，弧面抹了奶油朝前 */
const wedge = (r0, y0, y1, a = 0.56, bev = 0.02) => T(ext([[0, -0.52 + (0.62 - r0)], ...Array.from({ length: 13 }, (_, i) => { const t = -a + (i / 12) * 2 * a; return [sin(t) * (r0 + 0.5), -0.52 + cos(t) * (r0 + 0.5)]; })], y1 - y0, bev, [], 3), 0, y1, 0, PI / 2);

const flap = (a, i) => T(sheet((s, t) => {
  const w = 0.21 * (0.5 + 0.8 * sin(PI * clamp(t * 0.9 + 0.12)));
  const y = t < 0.32 ? 0.34 - t * 0.35 : 0.23 * (1 - smooth(0.32, 0.95, t)) + 0.02 + 0.09 * smooth(0.86, 1, t);
  return [(s - 0.5) * 2 * w, y + 0.05 * cos((s - 0.5) * PI) * (1 - t * 0.4), 0.05 + t * (0.66 + 0.06 * (i % 2))];
}, 5, 13, 0.02), 0, 0, 0, 0, a + 0.3 * (i % 2));

const cloudF = combine([[0, 0, 0, 0.5, 0.4, 0.38], [0.5, -0.06, 0, 0.36, 0.3, 0.3], [-0.5, -0.06, 0, 0.36, 0.3, 0.3], [0.22, 0.24, -0.02, 0.32, 0.28, 0.28], [-0.24, 0.2, 0.02, 0.3, 0.26, 0.28], [0, -0.16, 0, 0.72, 0.17, 0.3]].map(([x, y, z, a, b, c]) => ({ f: ell(x, y, z, a, b, c), k: 0.07 })));

const RT = [[-0.02, 0.6], [0.02, 0.6], [0.16, 0.52], [0.55, -0.2], [0.56, -0.34], [0.46, -0.44], [-0.46, -0.44], [-0.56, -0.34], [-0.55, -0.2], [-0.16, 0.52]];

export default {
  // 城市：漢堡
  burger: { lod: true, err: 0.02, parts: [
    { g: lathe(sleek([[0, -0.44], [0.4, -0.44], [0.49, -0.36], [0.5, -0.27], [0.44, -0.24], [0, -0.24]], 3), 30, 3), rough: 0.5, c: (x, y) => mix(H('#d88f42'), H('#f6c27c'), smooth(-0.3, -0.25, y)) },
    { g: T(sheet((u, v) => { const a = u * 2 * PI; const r = 0.1 + v * 0.47; return [cos(a) * r, 0.05 * v * sin(a * 13) - 0.05 * v * v, sin(a) * r]; }, 78, 3, 0.012), 0, -0.2, 0), rough: 0.5, c: (x, y, z) => mix(H('#a8dc6a'), H('#5cab34'), smooth(0.3, 0.56, hypot(x, z))) },
    { g: lathe(sleek([[0, -0.17], [0.45, -0.17], [0.53, -0.1], [0.45, -0.01], [0, -0.01]], 3), 30, 3), rough: 0.75, c: (x, y, z) => mix(H('#6b3620'), H('#8d4c2c'), 0.5 + 0.5 * sin(x * 31) * sin(z * 27 + y * 20)) },
    { g: T(sheet((u, v) => { const x = (u - 0.5) * 0.94; const z = (v - 0.5) * 0.94; const r = hypot(x, z); return [x * (r > 0.5 ? 0.93 : 1), 0.015 - 0.62 * Math.max(0, r - 0.45) ** 1.1, z * (r > 0.5 ? 0.93 : 1)]; }, 12, 12, 0.02), 0, 0, 0, 0, 0.5), ...P('#ffc02e', 0.3, { glow: 0.12 }) },
    { g: lathe(sleek([[0, 0.03], [0.44, 0.03], [0.47, 0.065], [0.44, 0.1], [0, 0.1]], 2), 28, 3), ...P('#f0432e', 0.25) },
    { g: lathe(sleek([[0, 0.1], [0.46, 0.1], [0.53, 0.17], [0.5, 0.32], [0.32, 0.49], [0, 0.55]], 4), 34, 3), rough: 0.24, c: (x, y) => mix(H('#f6c27c'), mix(H('#e8a04e'), H('#d08233'), smooth(0.3, 0.52, y)), smooth(0.11, 0.17, y)) },
    { g: join(Array.from({ length: 26 }, (_, i) => { const a = i * 2.39996; const q = 0.12 + 0.95 * ((i + 0.5) / 26) ** 0.5; const r = 0.42 * Math.min(1, q); const y = 0.55 - 0.27 * (r / 0.42) ** 2.1; if (sin(a) > 0.55 && r > 0.25) return null; return T(ball(0.02, 6, 5), cos(a) * r, y - 0.002, sin(a) * r, sin(a) * r * 1.6, a, -cos(a) * r * 1.6, 0.85, 0.5, 1.5); }).filter(Boolean)), ...P('#fff3d6', 0.4) },
    ...face(0.27, 0.515, 0.95, { cheek: 0.07, turn: 0.5 }),
  ] },
  // 森林：蘑菇
  mushy: { lod: true, err: 0.02, parts: [
    { g: lathe(sleek([[0, -0.5], [0.24, -0.5], [0.32, -0.38], [0.29, -0.18], [0.24, 0.02], [0, 0.04]], 4), 26, 3), rough: 0.6, c: (x, y) => mix(H('#f0dcbc'), H('#fff7e8'), smooth(-0.5, -0.2, y)) },
    { g: lathe(sleek([[0.2, -0.07], [0.5, -0.08], [0.585, -0.02], [0.55, 0.18], [0.36, 0.4], [0, 0.48]], 4), 34, 3), rough: 0.2, c: (x, y) => mix(H('#d8301f'), H('#ff5a3f'), smooth(-0.1, 0.42, y)) },
    { g: T(lathe([[0.2, 0], [0.5, 0.005], [0.52, 0.012]], 30, 3), 0, -0.085, 0), rough: 0.8, c: (x, y, z) => mix(H('#e2c6a2'), H('#fff1da'), 0.5 + 0.5 * sin(atan2(z, x) * 40)) },
    { g: join(T(ball(1, 14, 7), 0, 0.465, 0, 0, 0, 0, 0.13, 0.035, 0.13), ring(6, (a, i) => { const s = [0.12, 0.085][i % 2]; return T(ball(1, 12, 7), cos(a + 0.5) * [0.555, 0.445][i % 2], [0.15, 0.335][i % 2], sin(a + 0.5) * [0.555, 0.445][i % 2], 0, -(a + 0.5), [-1.22, -0.8][i % 2], s, s * 0.3, s); })), ...P('#fffaf0', 0.35) },
    ...face(-0.24, 0.305, 0.86, { wide: 0.86, cheek: 0.1, turn: 0.6 }),
  ] },
  // 童話：草莓蛋糕
  cake: { lod: true, err: 0.02, parts: [
    { g: wedge(0.46, -0.42, -0.2), rough: 0.8, c: (x, y, z) => mix(H('#f7cf86'), H('#ffe2a8'), 0.5 + 0.5 * sin(x * 60) * sin(y * 55 + z * 48)) },
    { g: wedge(0.475, -0.2, -0.13, 0.565, 0.012), ...P('#ff8fae', 0.35) },
    { g: wedge(0.46, -0.13, 0.09), rough: 0.8, c: (x, y, z) => mix(H('#f7cf86'), H('#ffe2a8'), 0.5 + 0.5 * sin(x * 60) * sin(y * 55 + z * 48)) },
    { g: wedge(0.5, 0.08, 0.2, 0.585, 0.03), ...P('#fff6f2', 0.3) },
    // 從上面流下來的奶油，高高低低
    { g: sheet((u, v) => { const t = (u - 0.5) * 1.17; const r = 0.99 + 0.02 * sin(v * PI); const d = 0.13 + 0.05 * sin(u * 21) + 0.03 * sin(u * 34 + 1); return [sin(t) * r, 0.17 - v * d, -0.52 + cos(t) * r]; }, 40, 4, 0.03), ...P('#fff6f2', 0.3) },
    { g: join(Array.from({ length: 7 }, (_, i) => { const t = -0.5 + (i / 6); return T(ball(0.068, 10, 7), sin(t) * 0.95, 0.225, -0.52 + cos(t) * 0.95, 0, 0, 0, 1, 0.9, 1); })), ...P('#ffc2d2', 0.3) },
    ...strawberry(0, 0.36, -0.02, 1.05),
    ...face(-0.12, 0.468, 1.05, { wide: 1.1, cheek: 0.05, turn: 0.3 }),
  ] },
  // 香蕉皮
  banana: { lod: true, err: 0.03, parts: [
    { g: join(ring(4, flap)), rough: 0.35, c: (x, y, z, n) => mix(H('#ffd22e'), H('#fff0b0'), (n?.[1] ?? 1) < -0.1 ? 1 : 0) },
    { g: tube([[0, 0.26, 0], [0.02, 0.4, 0.01], [0.07, 0.52, 0.03]], 0.055, 8, 8), ...P('#f2c21e', 0.4) },
    { g: T(ball(0.062, 8, 6), 0.08, 0.54, 0.035, 0, 0, 0, 1, 0.7, 1), ...P('#7a5426', 0.7) },
    { g: join(ring(4, (a, i) => T(ball(0.045, 7, 5), sin(a + 0.3 * (i % 2)) * 0.735, 0.1, cos(a + 0.3 * (i % 2)) * 0.735))), ...P('#7a5426', 0.7) },
  ] },
  // 道具箱：四面都是肉球
  itembox: { lod: true, err: 0.02, parts: [
    { g: pad(1.0, 1.0, 1.0, 0.2, 5), tint: 0.5, rough: 0.14, glow: 0.35, c: (x, y) => mix(H('#c9c9c9'), H('#ffffff'), smooth(-0.45, 0.4, y)) },
    { g: join([0, 1, 2, 3].map((k) => T(join(pawPrint(2.5).map((p) => T(ext(p, 0.04, 0.014), 0, -0.06, 0.482))), 0, 0, 0, 0, (k * PI) / 2))), ...P('#ffffff', 0.2, { glow: 1.6 }) },
    { g: join(...[0, PI / 2].map((r) => T(torus(0.1, 0.034, 16, 7), 0, 0.585, 0, 0, r))), ...P('#ffd34a', 0.2, { glow: 0.5 }) },
  ] },
  // 磁鐵
  magnet: { lod: true, err: 0.02, parts: [
    { g: T(ext([...Array.from({ length: 15 }, (_, i) => { const a = PI + (i / 14) * PI; return [cos(a) * 0.5, sin(a) * 0.5]; }), [0.5, 0.26], [0.19, 0.26], ...Array.from({ length: 11 }, (_, i) => { const a = -(i / 10) * PI; return [cos(a) * 0.19, sin(a) * 0.19]; }), [-0.19, 0.26], [-0.5, 0.26]], 0.2, 0.05, [], 3), 0, 0, -0.1), rough: 0.14, c: (x) => (x < 0 ? H('#ff4438') : H('#3f8ff0')) },
    { g: S(T(pad(0.33, 0.24, 0.3, 0.05, 3), 0.345, 0.38, 0)), c: H('#eef2f6'), rough: 0.25, metal: 0.6 },
    { g: S(T(ball(0.03, 8, 6), 0.4, -0.02, 0.145, 0, 0, 0, 1, 2.6, 0.4)), ...P('#ffffff', 0.1, { glow: 0.6 }) },
  ] },
  // 泡泡彈（道具欄圖示用）
  icoBubble: { low: false, parts: [
    { g: ball(0.5, 30, 20), rough: 0.06, c: (x, y, z) => mix(mix(H('#3fb6f2'), H('#9fe8ff'), smooth(-0.4, 0.45, y)), H('#ff9fd8'), smooth(0.25, 0.5, x - y * 0.4) * 0.55) },
    { g: T(ball(0.1, 12, 8), -0.2, 0.24, 0.385, -0.6, -0.5, 0.5, 1.5, 0.8, 0.3), ...P('#ffffff', 0.05, { glow: 2 }) },
    { g: join(T(ball(0.15, 14, 10), 0.5, 0.38, 0.05), T(ball(0.09, 12, 8), 0.62, 0.08, 0.1)), ...P('#8fe0ff', 0.06, { glow: 0.5 }) },
    ...face(-0.02, 0.485, 1.15, { cheek: 0.08, turn: 0.5 }),
  ] },
  // 泡泡盾（道具欄圖示用）
  icoShield: { low: false, parts: [
    { g: T(ext(shieldShape(0.56), 0.16, 0.05, [], 4), 0, 0, -0.08), ...P('#ffd04a', 0.2, { metal: 0.25 }) },
    { g: T(ext(shieldShape(0.45), 0.1, 0.04, [], 4), 0, 0.005, 0.03), rough: 0.12, c: (x, y) => mix(H('#23a8a0'), H('#7ff0d8'), smooth(-0.4, 0.45, y)) },
    { g: join(pawPrint(1.9).map((p) => T(ext(p, 0.04, 0.014), 0, 0.0, 0.112))), ...P('#ffffff', 0.2, { glow: 0.8 }) },
  ] },
  // 打瞌睡的烏雲
  raincloud: { lod: true, err: 0.03, parts: [
    { f: cloudF, lo: [-1, -0.45, -0.5], hi: [1, 0.65, 0.5], cell: 0.045, tris: 1100, rough: 0.85, c: (x, y) => mix(H('#6f7d9c'), H('#aeb9d2'), smooth(-0.3, 0.4, y)) },
    { g: S(T(torus(0.055, 0.016, 12, 5, PI), 0.17, 0.0, 0.392, 0.1, 0.15, PI)), ...P('#2a2f42', 0.4) },
    { g: T(ball(0.045, 10, 7), 0, -0.1, 0.395, 0, 0, 0, 1, 0.8, 0.4), ...P('#2a2f42', 0.4) },
    { g: S(T(ball(0.05, 8, 6), 0.3, -0.07, 0.35, 0, 0.4, 0, 1.15, 0.7, 0.35)), ...P('#ff9fb4', 0.6) },
  ] },
  icoCloud: { low: false, parts: [
    { f: (x, y, z) => cloudF(x / 0.66, (y - 0.14) / 0.66, z / 0.66) * 0.66, lo: [-0.68, -0.2, -0.36], hi: [0.68, 0.58, 0.36], cell: 0.032, tris: 1300, rough: 0.85, c: (x, y) => mix(H('#6f7d9c'), H('#b8c3da'), smooth(-0.1, 0.4, y)) },
    { g: S(T(torus(0.044, 0.014, 12, 5, PI), 0.12, 0.15, 0.262, 0.1, 0.15, PI)), ...P('#2a2f42', 0.4) },
    { g: T(ball(0.034, 10, 7), 0, 0.075, 0.265, 0, 0, 0, 1, 0.8, 0.4), ...P('#2a2f42', 0.4) },
    { g: join([[-0.32, -0.3], [0, -0.38], [0.32, -0.3]].map(([x, y]) => T(lathe(sleek([[0, -0.1], [0.07, -0.05], [0.062, 0.02], [0, 0.15]], 3), 12, 3), x, y, 0, 0, 0, -0.18))), ...P('#58c0ff', 0.08, { glow: 0.5 }) },
  ] },
  // 方向相反：兩支互相追著轉的箭頭。頭上轉的和道具欄圖示共用
  flip: { lod: true, err: 0.02, parts: [
    { g: T(ext(spin(0), 0.2, 0.05, [], 3), 0, 0, -0.1), ...P('#8b5cf6', 0.16, { glow: 0.35 }) },
    { g: T(ext(spin(PI), 0.2, 0.05, [], 3), 0, 0, -0.1), ...P('#ffb41f', 0.16, { glow: 0.35 }) },
  ] },
  // 變大飯糰
  onigiri: { lod: true, err: 0.02, parts: [
    { g: T(ext(roundPoly(RT, 6), 0.26, 0.12, [], 5), 0, 0, -0.13), rough: 0.7, c: (x, y, z) => mix(H('#f3f0e8'), H('#ffffff'), 0.5 + 0.5 * sin(x * 46 + y * 13) * sin(y * 42 + z * 30)) },
    { g: T(pad(0.46, 0.34, 0.5, 0.05, 3), 0, -0.285, 0), ...P('#26352c', 0.55) },
    ...face(0.1, 0.262, 1.05, { cheek: 0.02, turn: 0.1 }),
  ] },
};

/** 圓弧箭頭，從角度 a 開始逆時針 */
function spin(a) {
  const at = (r, t) => [cos(a + t) * r, sin(a + t) * r];
  const N = 12;
  const end = 1.95;
  return [...Array.from({ length: N + 1 }, (_, i) => at(0.58, 0.12 + (i / N) * (end - 0.12))), at(0.76, end - 0.04), at(0.45, end + 0.72), at(0.12, end - 0.04), ...Array.from({ length: N + 1 }, (_, i) => at(0.31, end - (i / N) * (end - 0.12)))];
}
function shieldShape(r) {
  const half = [[0, -1.05], [0.42, -0.72], [0.78, -0.2], [0.86, 0.35], [0.84, 0.72], [0.42, 0.8]];
  return roundPoly([...half, [0, 0.98], ...half.slice(1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x * r, y * r]), 4);
}
/** 把折線多邊形修圓（Chaikin） */
function roundPoly(p, n = 3) {
  for (let k = 0; k < Math.min(n, 3); k++) p = p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [mix3(a, b, 0.25), mix3(a, b, 0.75)]; });
  return p;
}
function mix3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
void [latheZ, cyl, heart, star, abs, floor];
