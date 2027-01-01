// 廢墟城市地圖的道具。地面 y = 0，正面朝 +Z。氣氛陰森、造型圓滾滾：喪屍和怪物都是傻呼呼的，不血腥。
import * as THREE from 'three';
import { ell, cap, combine, hex as H, mix, smooth, clamp, box as rbox } from './sdf.mjs';
import { T, S, join, lathe, latheX, cyl, ball, torus, pad, box, ext, tube, sheet, oval, star, sleek } from './hard.mjs';

const { PI, sin, cos, atan2, abs, floor, max, min, hypot } = Math;
const P = (c, rough = 0.6, o) => ({ c: typeof c === 'string' ? H(c) : c, rough, ...o });
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const ring = (n, f) => many(n, (i) => f((i / n) * 2 * PI, i));
const rnd = (i, k = 0) => { const s = sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - floor(s); };
const INK = '#241b2b';
/** 從中心朝某個方向走到表面的距離；aim 回傳那一點（方位 0 是正前方） */
const reach = (F, [cx, cy, cz], d, far = 3) => { let [a, b] = [0, far]; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; F(cx + d[0] * m, cy + d[1] * m, cz + d[2] * m) < 0 ? (a = m) : (b = m); } return a; };
const aim = (F, c, az, el, out = 0) => { const d = [sin(az) * cos(el), sin(el), cos(az) * cos(el)]; const q = reach(F, c, d) + out; return [c[0] + d[0] * q, c[1] + d[1] * q, c[2] + d[2] * q]; };
/** 貼在表面上的一塊，[方位, 仰角] 的中心與半寬半高 */
const patchOn = (F, c, az, el, w, h, up, n = 2.4, nu = 16, nv = 10) => sheet((u, v) => { const b = (v * 2 - 1) * 0.995; const a = (u * 2 - 1) * w * max(0.1, 1 - abs(b) ** n) ** (1 / n); return aim(F, c, az + a, el + b * h, up); }, nu, nv, 0, 1);
/** 三角波，做破破爛爛的下襬 */
const rag = (a, n, k = 0) => abs(((a * n) / (2 * PI) + k) % 1 - 0.5) * 2 * (0.6 + 0.4 * sin(a * 3 + k * 9));

/* ------------------------------------------------------------ 大喪屍：和木乃伊同一副骨架（頭、眼睛、手分開），衣服顏色由遊戲決定 */
const SKIN = (x, y, z) => mix(H('#4f6a55'), H('#a3b58c'), clamp(0.55 + 0.25 * sin(x * 2.3 + y * 1.7) + 0.2 * sin(z * 3.1 - y * 2.1)));
const zC = [0, 1.45, 0];
const zF = combine([{ f: ell(0, 1.42, 0, 0.66, 0.74, 0.52), k: 0.1 }, { f: ell(0, 1.78, 0, 0.7, 0.36, 0.44), k: 0.2 }]);
const legF = combine([-1, 1].flatMap((q) => [{ f: cap([q * 0.32, 0.95, 0], [q * 0.35, 0.22, 0.02], 0.25, 0.2), k: 0.06 }, { f: ell(q * 0.37, 0.14, 0.2, 0.26, 0.17, 0.42), k: 0.1 }, ...[-0.14, 0, 0.14].map((d) => ({ f: ell(q * 0.37 + d, 0.12, 0.58 - abs(d) * 0.3, 0.085, 0.1, 0.1), k: 0.05 }))]));
const hC = [0, 0.84, 0.05];
const hF = combine([{ f: ell(0, 0.96, 0.02, 0.96, 0.86, 0.88), k: 0.1 }, { f: ell(0, 0.5, 0.14, 0.82, 0.5, 0.72), k: 0.24 }, { f: ell(0.98, 0.72, 0, 0.2, 0.26, 0.13), k: 0.08 }, { f: ell(-0.98, 0.72, 0, 0.2, 0.26, 0.13), k: 0.08 }, { f: ell(0, 0.66, 0.92, 0.13, 0.11, 0.12), k: 0.08 }]);
const zArm = combine([{ f: cap([0, 0, 0], [0, -0.98, 0], 0.2, 0.17), k: 0.1 }, { f: ell(0, -1.16, 0.02, 0.24, 0.24, 0.17), k: 0.1 }, ...[-0.15, 0, 0.15].map((d) => ({ f: cap([d, -1.28, 0.03], [d * 1.35, -1.52 + abs(d) * 0.4, 0.06], 0.085, 0.07), k: 0.04 })), { f: cap([0.1, -1.1, 0.14], [0.12, -1.26, 0.3], 0.075, 0.065), k: 0.05 }]);
const CLOTH = { rough: 0.95, tint: 0.5, grain: 'plaster' };
const lock = (x, y, z, rx, rz, l, r) => T(tube([[0, 0, 0], [0.05 * l, 0.45 * l, 0], [0.2 * l, 0.82 * l, 0.02], [0.42 * l, 1.02 * l, 0.03]], (t) => r * (1 - t * 0.92), 9, 7), x, y, z, rx, 0, rz);
const zombie = {
  zomBody: { lod: true, err: 0.02, parts: [
    { f: (x, y, z) => min(zF(x, y, z), legF(x, y, z)), lo: [-0.9, -0.08, -0.7], hi: [0.9, 2.3, 0.85], cell: 0.07, tris: 1900, rough: 0.8, c: SKIN },
    // 破掉的上衣：下襬一角一角的，領口歪歪的
    { g: sheet((u, v) => { const a = u * 2 * PI; const y0 = 0.5 + 0.1 * sin(a); const y1 = -1.05 + 0.3 * rag(a, 11, 0.2); return aim(zF, zC, a, y0 + (1 - v) * 0 + (y1 - y0) * v + 0.28 * (1 - v), 0.055); }, 66, 12, 0, -1), ...CLOTH, c: H('#ffffff') },
    // 衣服上的兩道條紋
    { g: join(...[0.24, -0.16].map((e) => sheet((u, v) => aim(zF, zC, u * 2 * PI, e + (v - 0.5) * 0.17, 0.066), 40, 2, 0, 1))), ...CLOTH, tint: 0, c: H('#8f8672') },
    // 補丁
    { g: patchOn(zF, zC, 0.5, -0.5, 0.2, 0.17, 0.075, 8, 6, 5), ...P('#6e5236', 0.95, { grain: 'plaster' }) },
    // 短褲
    { g: join(...[-1, 1].map((q) => sheet((u, v) => { const a = u * 2 * PI; const r = 0.315 + 0.05 * v; const y = 1.02 - v * (0.46 - 0.12 * rag(a, 7, q * 0.3)); return [q * (0.31 + 0.02 * v) + sin(a) * r, y, cos(a) * r]; }, 28, 5, 0.02))), ...P('#2a2c3e', 0.95, { grain: 'plaster' }) },
    { g: T(lathe(sleek([[0.3, 0.84], [0.62, 0.9], [0.66, 1.06], [0.5, 1.14]], 2), 26, 1), 0, 0, 0, 0, 0, 0, 1, 1, 0.8), ...P('#2a2c3e', 0.95, { grain: 'plaster' }) },
  ] },
  zomHead: { lod: true, err: 0.02, parts: [
    { f: (x, y, z) => hF(x, y, z), lo: [-1.3, -0.15, -1], hi: [1.3, 1.95, 1.2], cell: 0.07, tris: 1900, rough: 0.8, c: SKIN },
    // 凹進去的黑眼窩：一大一小
    { g: join(patchOn(hF, hC, 0.38, 0.13, 0.35, 0.36, 0.012, 2.1, 20, 14), patchOn(hF, hC, -0.38, 0.13, 0.30, 0.30, 0.012, 2.1, 20, 14)), ...P('#130d1c', 0.95) },
    // 眼窩外面一圈瘀青
    { g: join(patchOn(hF, hC, 0.38, 0.10, 0.43, 0.46, 0.006, 2.1, 20, 14), patchOn(hF, hC, -0.38, 0.10, 0.38, 0.40, 0.006, 2.1, 20, 14)), ...P('#5b4a66', 0.9) },
    // 垮下來的大嘴：裡面黑黑的，牙齒東倒西歪
    { g: sheet((u, v) => { const a = u * 2 - 1; const top = -0.19 + 0.07 * a + 0.05 * a * a; const low = top - 0.1 - 0.50 * max(0.02, 1 - a * a) ** 0.5; return aim(hF, hC, a * 0.43 + 0.04, top + (low - top) * v, 0.016); }, 26, 9, 0, -1), ...P('#1a0a16', 0.9) },
    { g: join(...[[-0.28, 0.16, 0.12], [-0.1, 0.24, -0.1], [0.08, 0.15, 0.06], [0.27, 0.26, -0.16]].map(([a, h, r]) => { const p = aim(hF, hC, a, -0.235 + 0.07 * a, 0.01); return T(lathe([[0, -h], [0.045, -h * 0.9], [0.07, 0.02], [0, 0.04]], 7, 1), p[0], p[1], p[2], 0.1, a, r, 1, 1, 0.6); }), ...[[-0.17, 0.17, 0.15], [0.03, 0.12, 0], [0.2, 0.2, -0.1]].map(([a, h, r]) => { const p = aim(hF, hC, a, -0.68 + 0.5 * a * a, 0.0); return T(lathe([[0.07, -0.05], [0.06, h * 0.5], [0, h]], 7, 1), p[0], p[1], p[2], -0.35, a, r, 1, 1, 0.6); })), ...P('#d8cfa8', 0.5) },
    // 額頭上縫過的地方
    { g: join(tube(many(7, (i) => aim(hF, hC, -0.62 + i * 0.13, 0.56 + 0.05 * sin(i * 1.7), 0.01)), 0.018, 14, 5), ...many(5, (i) => tube([aim(hF, hC, -0.56 + i * 0.16, 0.48, 0.012), aim(hF, hC, -0.54 + i * 0.16, 0.66, 0.012)], 0.016, 3, 5))), ...P('#2c1a2c', 0.8) },
    // 亂翹的頭髮
    { f: (x, y, z) => max(hF(x, y, z) - 0.06, 0.92 + 0.66 * smooth(-0.45, 0.7, z) + 0.06 * sin(atan2(x, z) * 9) - y) * 0.8, lo: [-1.15, 0.7, -1.05], hi: [1.15, 2.0, 1.05], cell: 0.06, tris: 900, ...P('#231d2b', 0.95) },
    { g: join(...[[0, 1.74, 0.16, 0.5, 0.25, 0.62], [-0.3, 1.7, 0.05, 0.2, 0.7, 0.56], [0.34, 1.68, 0.05, 0.3, -0.5, 0.5], [0.1, 1.76, -0.2, -0.4, -0.1, 0.56], [-0.55, 1.5, -0.1, -0.1, 1.1, 0.46], [0.6, 1.46, -0.15, -0.2, -1.0, 0.44], [-0.2, 1.62, -0.45, -0.9, 0.4, 0.5]].map(([x, y, z, rx, rz, l]) => lock(x, y - 0.08, z, rx, rz, l, 0.2))), ...P('#231d2b', 0.95) },
  ] },
  // 眼窩深處兩點冷冷的光，一大一小；中心在兩眼之間，壓扁就是眨眼
  zomEyes: { lod: false, parts: [[1, 0.165, 0.02, 0], [-1, 0.115, 0.01, 0.03]].flatMap(([q, r, dx, dy]) => {
    const p = aim(hF, hC, q * 0.38, 0.13, 0.0);
    const at = [p[0], p[1] - 0.94, p[2]];
    return [
      { g: T(ball(r, 16, 11), ...at, 0, q * 0.3, 0, 1, 1, 0.55), rough: 0.3, glow: 1.5, c: H('#e9f59a') },
      { g: T(ball(r * 0.36, 10, 7), at[0] + dx, at[1] + dy - r * 0.1, at[2] + r * 0.5, 0, q * 0.3, 0, 1, 1, 0.35), ...P('#10080f', 0.3) },
    ];
  }) },
  zomArm: { lod: true, err: 0.02, parts: [
    { g: join(...[-0.15, 0, 0.15].map((d) => T(lathe([[0.055, 0], [0.045, 0.1], [0, 0.22]], 7, 1), d * 1.4, -1.56 + abs(d) * 0.4, 0.07, PI - 0.3))), ...P('#3a2f36', 0.5) },
    { f: (x, y, z) => zArm(x, y, z), lo: [-0.45, -1.75, -0.35], hi: [0.45, 0.35, 0.5], cell: 0.055, tris: 900, rough: 0.8, c: SKIN },
    { g: sheet((u, v) => { const a = u * 2 * PI; const y = 0.14 - v * (0.74 - 0.2 * rag(a, 6)); const r = 0.27 - 0.03 * v; return [sin(a) * r, y, cos(a) * r]; }, 24, 5, 0.02), ...CLOTH, c: H('#ffffff') },
    { g: T(lathe([[0.2, 0.22], [0.27, 0.12], [0.27, 0.06]], 18, 1), 0, 0, 0), ...CLOTH, c: H('#ffffff') },
  ] },
};

/** 站在霧裡不動的喪屍：整隻合成一個，頭歪到一邊，手垂著 */
const stander = () => {
  const k = 0.84;
  const H1 = (g, rz = 0.42) => T(g, 0, 2.02, 0.05, 0.16, 0, rz, k);
  const inv = new THREE.Matrix4().compose(new THREE.Vector3(0, 2.02, 0.05), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16, 0, 0.42, 'YXZ')), new THREE.Vector3(k, k, k)).invert();
  const v = new THREE.Vector3();
  const arm = (q, rx) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(q * 0.72, 1.82, 0.08), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, q * 0.14, 'YXZ')), new THREE.Vector3(1, 1.08, 1)).invert(); return (x, y, z) => { v.set(x, y, z).applyMatrix4(m); return zArm(v.x, v.y, v.z); }; };
  const [a1, a2] = [arm(1, -0.16), arm(-1, -0.5)];
  return { lod: true, err: 0.03, parts: [
    { f: (x, y, z) => { v.set(x, y, z).applyMatrix4(inv); const h = hF(v.x, v.y, v.z) * k; return min(h, zF(x, y, z), legF(x, y, z), a1(x, y, z), a2(x, y, z)); }, lo: [-1.7, -0.08, -1], hi: [1.5, 3.9, 1.5], cell: 0.1, tris: 1500, rough: 0.85, c: SKIN },
    { g: sheet((u, w) => { const a = u * 2 * PI; const y1 = -1.05 + 0.3 * rag(a, 11, 0.2); return aim(zF, zC, a, 0.78 + (y1 - 0.5) * w - 0.28 * w, 0.055); }, 40, 6, 0, -1), ...CLOTH, c: H('#ffffff') },
    { g: H1(join(patchOn(hF, hC, 0.38, 0.13, 0.35, 0.36, 0.03, 2.1, 10, 7), patchOn(hF, hC, -0.38, 0.13, 0.30, 0.30, 0.03, 2.1, 10, 7), sheet((u, w) => { const a = u * 2 - 1; const top = -0.19; const low = top - 0.1 - 0.5 * max(0.02, 1 - a * a) ** 0.5; return aim(hF, hC, a * 0.43, top + (low - top) * w, 0.03); }, 12, 4, 0, -1))), ...P('#130d1c', 0.95) },
    { g: H1(join(...[[1, 0.15], [-1, 0.11]].map(([q, r]) => T(ball(r, 9, 6), ...aim(hF, hC, q * 0.38, 0.13, 0.02), 0, q * 0.3, 0, 1, 1, 0.55)))), rough: 0.3, glow: 2.0, c: H('#e9f59a') },
  ] };
};

/* ------------------------------------------------------------ 追人的大怪物：一顆毛茸茸的大圓球，兩支小角、兩顆下排牙 */
const FUR = (x, y, z) => mix(H('#1b1330'), H('#6a55b0'), clamp(smooth(0.2, 3.0, y) * 0.75 + 0.2 + 0.16 * sin(x * 5 + y * 3) * sin(z * 4 - y * 5)));
/** 一撮一撮往下垂的毛 */
const shag = (x, y, z, k = 1) => { const a = atan2(x, z); const row = y * 3.1; const r = floor(row); const t = row - r; return -0.1 * k * (1 - t) * max(0, cos(a * 13 + r * 1.9)) ** 0.7; };
const mC = [0, 1.75, 0];
const mSoft = combine([{ f: ell(0, 1.78, 0, 1.42, 1.42, 1.28), k: 0.1 }, { f: ell(0, 1.2, 0.05, 1.5, 1.0, 1.3), k: 0.3 }]);
const mF = (x, y, z) => mSoft(x, y, z) + shag(x, y, z);
const mArm = combine([{ f: cap([0, 0, 0], [0, -1.55, 0], 0.3, 0.24), k: 0.1 }, { f: ell(0, -1.85, 0.03, 0.44, 0.40, 0.32), k: 0.14 }]);
const mLeg = combine([{ f: cap([0, 0, 0], [0, -0.42, 0], 0.4, 0.36), k: 0.1 }, { f: ell(0, -0.62, 0.16, 0.46, 0.26, 0.62), k: 0.14 }]);
const claw = (x, y, z, rx, l = 0.24) => T(lathe([[0.1, 0], [0.095, l * 0.35], [0.05, l * 0.8], [0, l]], 9, 1), x, y, z, rx);
const monster = {
  monBody: { lod: true, err: 0.03, parts: [
    { f: mF, lo: [-1.8, -0.1, -1.65], hi: [1.8, 3.5, 1.65], cell: 0.085, tris: 6200, rough: 0.95, grain: 'fur', c: FUR },
    // 裂到兩邊的大嘴：裡面黑的，喉嚨深處紅紅的
    { g: sheet((u, v) => { const a = u * 2 - 1; const top = 0.02 + 0.22 * a * a; const low = top - 0.84 * max(0.02, 1 - a * a) ** 0.5; return aim(mSoft, mC, a * 0.98, top + (low - top) * v, 0.085); }, 40, 12, 0, -1), ...P('#12060f', 0.9) },
    { g: sheet((u, v) => { const a = u * 2 - 1; const top = -0.2 + 0.12 * a * a; const low = top - 0.48 * max(0.02, 1 - a * a) ** 0.5; return aim(mSoft, mC, a * 0.55, top + (low - top) * v, 0.1); }, 24, 8, 0, -1), rough: 0.8, glow: 0.7, c: (x, y) => mix(H('#6e1020'), H('#c8303c'), clamp((1.5 - y) * 1.4)) },
    // 上下兩排尖牙：大小不一
    { g: join(...many(9, (i) => { const a = (i - 4) * 0.205; const h = 0.34 + 0.3 * rnd(i, 3) + (i === 2 || i === 6 ? 0.34 : 0); const p = aim(mSoft, mC, a, 0.07 + 0.22 * (a / 0.98) ** 2, 0.1); return T(lathe([[0, -h], [0.055, -h * 0.55], [0.13, 0], [0, 0.06]], 8, 1), p[0], p[1], p[2], -0.02, a, (rnd(i, 5) - 0.5) * 0.3, 1, 1, 0.7); }), ...many(8, (i) => { const a = (i - 3.5) * 0.205; const h = 0.36 + 0.3 * rnd(i, 7); const e = 0.02 + 0.22 * (a / 0.98) ** 2 - 0.84 * max(0.02, 1 - (a / 0.98) ** 2) ** 0.5; const p = aim(mSoft, mC, a, e - 0.02, 0.07); return T(lathe([[0.125, -0.06], [0.07, h * 0.5], [0, h]], 8, 1), p[0] * 1.03, p[1], p[2] * 1.03 + 0.04, -0.12, a, (rnd(i, 9) - 0.5) * 0.3, 1, 1, 0.7); })), ...P('#e6dcb8', 0.35) },
    // 壓低的眉骨
    { g: join(...[-1, 1].map((q) => { const p = aim(mSoft, mC, q * 0.34, 0.74, 0.0); return T(ball(0.4, 14, 10), p[0], p[1], p[2], -0.5, q * 0.3, q * 0.42, 1.25, 0.34, 0.62); })), rough: 0.95, grain: 'fur', c: (x, y, z) => mix(FUR(x, y, z), H('#1b1330'), 0.55) },
    // 角：一支尖的，一支斷掉
    { g: join(tube([[0.66, 2.8, 0.1], [1.0, 3.2, 0.12], [1.16, 3.66, 0.1], [1.02, 4.12, 0.02]], (t) => 0.25 * (1 - t) ** 0.7 + 0.012, 14, 10), tube([[-0.66, 2.8, 0.1], [-0.96, 3.14, 0.12], [-1.1, 3.46, 0.1]], (t) => 0.25 * (1 - 0.42 * t), 9, 10)), rough: 0.6, c: (x, y) => mix(H('#3c2f38'), H('#cdbd98'), clamp((y - 2.9) / 1.0 + 0.2 * sin(y * 24))) },
    // 背上一排刺
    { g: join(...many(7, (i) => { const e = 1.35 - i * 0.3; const p = aim(mSoft, mC, PI, e, -0.06); const h = 0.62 - 0.05 * abs(i - 2); return T(lathe([[0.17, 0], [0.11, h * 0.45], [0, h]], 8, 1), p[0], p[1], p[2], -(PI / 2 - e) - 0.2, 0, 0, 1, 1, 0.8); })), rough: 0.6, c: (x, y) => H('#8d7f88') },
    // 小尾巴
    { f: combine([{ f: cap([0, 0.7, -1.2], [0.1, 0.95, -1.8], 0.3, 0.2), k: 0.1 }, { f: ell(0.12, 1.15, -1.98, 0.3, 0.34, 0.3), k: 0.15 }]), lo: [-0.5, 0.3, -2.4], hi: [0.6, 1.6, -0.9], cell: 0.08, tris: 500, rough: 0.95, grain: 'fur', c: FUR },
  ] },
  monEyes: { lod: false, parts: [-1, 1].flatMap((q) => {
    const at = (o, da = 0, de = 0) => { const p = aim(mSoft, mC, q * 0.33 + da, 0.5 + de, o); return [p[0], p[1] - 2.36, p[2]]; };
    return [
      { g: T(ball(0.35, 22, 16), ...at(0.0), -0.35, q * 0.3, 0, 1, 0.94, 0.5), rough: 0.3, glow: 0.62, c: (x, y) => mix(H('#f0721c'), H('#ffd84a'), clamp(0.5 + y * 1.6)) },
      { g: T(ball(0.11, 12, 10), ...at(0.17, q * -0.04, -0.02), -0.35, q * 0.3, 0, 0.8, 2.3, 0.5), ...P('#12060f', 0.1) },
    ];
  }) },
  monArm: { lod: true, err: 0.03, parts: [
    { f: (x, y, z) => mArm(x, y, z) + shag(x, y + 3, z, 0.55), lo: [-0.7, -2.45, -0.6], hi: [0.7, 0.45, 0.65], cell: 0.075, tris: 1500, rough: 0.95, grain: 'fur', c: (x, y, z) => FUR(x, y + 2.3, z) },
    { g: join(...[-0.3, -0.1, 0.1, 0.3].map((d, i) => claw(d, -2.1 + abs(d) * 0.3, 0.12, PI - 0.3, 0.62 - 0.1 * (i % 2)))), ...P('#d9cfae', 0.35) },
  ] },
  monLeg: { lod: true, err: 0.03, parts: [
    { f: (x, y, z) => mLeg(x, y, z) + shag(x, y + 3, z, 0.5) * smooth(-0.62, -0.3, y), lo: [-0.65, -0.95, -0.65], hi: [0.65, 0.5, 0.95], cell: 0.075, tris: 1000, rough: 0.95, grain: 'fur', c: (x, y, z) => FUR(x, y + 1.1, z) },
    { g: join(...[-0.25, 0, 0.25].map((d) => claw(d, -0.66, 0.66 - abs(d) * 0.4, PI / 2, 0.36))), ...P('#d9cfae', 0.4) },
  ] },
};

/* ------------------------------------------------------------ 障礙：燒焦的小車、長了鋼筋的水泥塊 */
const SOOT = (a, b) => (x, y, z) => mix(H(a), H(b), smooth(0.35, 0.75, 0.5 + 0.3 * sin(x * 3.1 + z * 2.3) + 0.3 * sin(y * 4.3 - z * 1.9)));
const wheelAt = (x, y, z, rz = 0, r = 0.34) => [
  { g: T(latheX([[r * 0.45, -0.12], [r * 0.95, -0.12], [r, -0.06], [r, 0.06], [r * 0.95, 0.12], [r * 0.45, 0.12]], 18), x, y, z, 0, 0, rz), ...P('#2c2a30', 0.95) },
  { g: T(latheX([[0.02, -0.07], [r * 0.5, -0.1], [r * 0.5, 0.1], [0.02, 0.07]], 12), x, y, z, 0, 0, rz), ...P('#8b8f99', 0.5) },
];
const rebar = (pts, r = 0.03) => tube(pts, r, 8, 5);
const blocks = {
  // 燒焦的小車：前面兩顆燈歪歪的，像在打瞌睡
  // 大水泥塊：一角被啃掉，漆著黃黑斜紋，鋼筋彎彎地翹出來
  // 會左右滾的舊輪胎：沾著小花
};


/* ------------------------------------------------------------ 廢棄的房子 */
const RU = { rough: 0.95, grain: 'ruin', tint: 0.5 };
const WARM = { c: H('#d8d07a'), rough: 0.3, glow: 1.35 };
const LEAF = { rough: 0.9, tint: 1 };
const green = (x, y, z) => mix(H('#26382a'), H('#62713f'), clamp(0.5 + 0.5 * sin(x * 3.7 + y * 2.9) * cos(z * 3.1 - y * 1.7)));
/** 一串往下垂的藤蔓：一團一團扁扁的葉子；dir 是牆面的外側方向 */
const ivy = (x, y, z, len, w, seed, ry = 0) => {
  const n = max(8, (len * 3.3) | 0);
  const strand = max(2, (w / 0.8) | 0);
  return many(n, (i) => {
    // 分成幾股往下垂，每一股長短不同，越往下葉子越小
    const k = i % strand;
    const l = len * (0.42 + 0.58 * rnd(k, seed + 2));
    const t = ((i / strand) | 0) / max(1, ((n - 1) / strand) | 0);
    const a = ((k + 0.5) / strand - 0.5) * w + 0.3 * sin(t * 6 + k * 2 + seed) + (rnd(i, seed) - 0.5) * 0.3;
    const r = (0.47 + 0.3 * rnd(i, seed + 3)) * (1 - 0.5 * t);
    return T(ball(r, 6, 4), x + cos(ry) * a, y - t * l, z - sin(ry) * a, 0.5 * (rnd(i, 5) - 0.5), ry, rnd(i, 7) * 3, 1.15, 0.8, 0.42);
  });
};
const bush = (x, y, z, r, seed, n = 5) => many(n, (i) => T(ball(r * (0.62 + 0.4 * rnd(i, seed)), 8, 6), x + (rnd(i, seed + 1) - 0.5) * r * 1.9, y + r * 0.4 * rnd(i, seed + 2), z + (rnd(i, seed + 4) - 0.5) * r * 1.7, 0, 0, 0, 1, 0.75, 1));
const rod = (x, y, z, l, rx, rz, seed = 0) => T(rebar([[0, 0, 0], [0.03, l * 0.5, 0.02], [0.18 * sin(seed * 7), l, 0.12 * cos(seed * 5)]], 0.045), x, y, z, rx, 0, rz);
/** 一棟廢棄的樓：樓板、柱子、缺了幾面牆、頂樓參差不齊，黑黑的窗戶裡偶爾有一雙眼睛 */
const ruin = (w, floors, d, { seed = 1, cols = 2, gone = 0.16, hole = 1, tree = true }) => {
  const fh = 3.2;
  const g0 = 3.6;
  const H0 = g0 + floors * fh;
  const [walls, slabs, dark, warm, eyes, bars, iv, bits, who] = [[], [], [], [], [], [], [], [], []];
  dark.push(T(box(w - 1.1, H0 - 1.5, d - 1.1, 0.05), 0, (H0 - 1.5) / 2, 0));
  const faces = [[0, w, d / 2, cols], [PI, w, d / 2, cols], [PI / 2, d, w / 2, 2], [-PI / 2, d, w / 2, 2]];
  const on = (ry, a, out) => [sin(ry) * out + cos(ry) * a, cos(ry) * out - sin(ry) * a];
  for (let f = 0; f < floors; f++) {
    const y = g0 + f * fh;
    const top = f === floors - 1;
    slabs.push(top && hole ? T(box(w * 0.72, 0.3, d + 0.24, 0.04), -w * 0.15, y, 0) : T(box(w + 0.24, 0.3, d + 0.24, 0.04), 0, y, 0));
    faces.forEach(([ry, W, out, n], k) => {
      for (let i = 0; i < n; i++) {
        const bw = (W - 0.5) / n;
        const a = (i - (n - 1) / 2) * bw;
        const r = rnd(f * 5 + i * 3 + k * 11, seed);
        const east = (k === 0 && i === n - 1) || (k === 1 && i === 0) || k === 2;
        if (top && hole && east) continue;
        if (f && r < gone) { bars.push(...[-0.3, 0.1, 0.4].map((q, j) => { const [x, z] = on(ry, a + q * bw, out); return rod(x, y + 0.1, z, 0.9 + 0.5 * rnd(j, r * 9), 0.3 * cos(ry), 0.3 * sin(ry), r + j); })); continue; }
        const cut = top ? 0.5 + 0.5 * rnd(i + k * 3, seed + 8) : 1;
        const [x, z] = on(ry, a, out - 0.16);
        const pier = (q, pw, ph) => { const [px, pz] = on(ry, a + q, out - 0.16); return T(box(pw, ph, 0.3, 0.03), px, y + 0.15 + ph / 2, pz, 0, ry); };
        walls.push(T(box(bw, 1.0, 0.3, 0.03), x, y + 0.65, z, 0, ry));
        walls.push(pier(-bw / 2 + 0.24, 0.5, fh * cut - 0.3), pier(bw / 2 - 0.24, 0.5, fh * (top ? 0.45 + 0.5 * rnd(i, seed + 2) : 1) - 0.3));
        if (cut > 0.95) walls.push(T(box(bw, 0.42, 0.3, 0.03), x, y + fh - 0.36, z, 0, ry));
        const ww = bw - 0.95;
        if (!top && r > 0.9) { const [gx, gz] = on(ry, a, out - 0.34); warm.push(T(box(ww, 1.6, 0.06, 0.01), gx, y + 1.9, gz, 0, ry)); if (f < 4) { const at = (g, a2, h) => { const [px, pz] = on(ry, a + a2, out - 0.3); return T(g, px, y + h, pz, 0, ry); }; const e = r > 0.95 ? 1 : -1; who.push(at(ext(oval(0.34, 0.36, 12), 0.02, 0.004), e * 0.3, 1.95), at(box(0.72, 0.9, 0.02, 0.004), e * 0.3, 1.3), at(box(0.13, 0.9, 0.02, 0.004), e * 0.78, 1.7), at(ext(oval(0.17, 0.2, 8), 0.02, 0.004), e * 0.78, 2.22)); } bits.push(T(box(0.1, 1.6, 0.1, 0.01), ...(() => { const [q0, q1] = on(ry, a, out - 0.28); return [q0, y + 1.9, q1]; })(), 0, ry)); }
        else if (!top && r > 0.62) for (const q of [-0.19, 0.19]) { const [ex, ez] = on(ry, a + q + (r - 0.8) * 2, out - 0.5); eyes.push(T(ball(0.13, 9, 7), ex, y + 1.55 + (r - 0.8), ez, 0, ry, 0, 0.8, 1.15, 0.5)); }
      }
    });
  }
  // 塌掉的那一角：斜斜掛著的樓板
  if (hole) {
    const y = H0 - fh;
    slabs.push(T(box(w * 0.34, 0.26, d * 0.7, 0.04), w * 0.36, y - 0.75, -d * 0.05, 0.08, 0, -0.5));
    bars.push(...many(5, (i) => rod(w * 0.21, y + 0.05, (i / 4 - 0.5) * d * 0.8, 1.0 + 0.5 * rnd(i, seed), 0, -0.9 - 0.4 * rnd(i, 3), i)));
  }
  // 一樓：騎樓柱子、半開的鐵捲門、歪掉的遮雨棚
  walls.push(...[-1, 1].map((q) => T(box(0.6, g0, 0.6, 0.05), q * (w / 2 - 0.34), g0 / 2, d / 2 - 0.36)), T(box(w - 0.4, 0.8, 0.3, 0.03), 0, g0 - 0.5, d / 2 - 0.2), T(box(0.3, g0, d - 0.4, 0.03), -w / 2 + 0.16, g0 / 2, 0), T(box(0.3, g0, d - 0.4, 0.03), w / 2 - 0.16, g0 / 2, 0), T(box(w - 0.4, g0, 0.3, 0.03), 0, g0 / 2, -d / 2 + 0.16));
  const sh = 0.55 + 0.3 * rnd(seed, 2);
  const roll = many(7, (i) => T(box(w - 1.6, (2.7 * sh) / 7 - 0.03, 0.1, 0.03), 0, 3.0 - ((i + 0.5) * 2.7 * sh) / 7, d / 2 - 0.5));
  // 藤蔓：從屋頂和缺口垂下來
  const sides = [[-w * 0.3, H0 - fh + 1, d / 2 + 0.12, H0 * 0.62, 2.6, 1, 0], [w * 0.12, H0 - fh * 1.4, d / 2 + 0.12, H0 * 0.3, 1.8, 2, 0], [-w / 2 - 0.12, H0 - fh * 0.8, d * 0.2, H0 * 0.55, 3.0, 3, PI / 2], [w / 2 + 0.12, H0 - fh * 1.3, -d * 0.1, H0 * 0.45, 2.6, 4, PI / 2], [w * 0.1, H0 - fh, -d / 2 - 0.12, H0 * 0.5, 3, 5, 0]];
  for (const [x, y, z, l, ww, k, ry] of sides) iv.push(...ivy(x, y, z, l, ww, seed * 3 + k, ry));
  iv.push(...bush(-w * 0.28, H0 - fh + 0.5, d * 0.1, 1.1, seed, 6), ...bush(w * 0.3, g0 + 0.3, d / 2 + 0.1, 0.55, seed + 2, 4));
  if (tree) iv.push(...bush(-w * 0.15, H0 + 1.7, -d * 0.15, 1.5, seed + 5, 7));
  return { lod: true, err: floors > 7 ? 0.16 : 0.1, parts: [
    { g: join(...dark), ...P('#2b2438', 0.95) },
    { g: join(...walls), ...RU, c: (x, y) => mix(H('#b9b4b0'), H('#ffffff'), smooth(0, H0, y)) },
    { g: join(...slabs), ...RU, c: H('#b4b0ae') },
    { g: join(...roll), ...P('#8a93a0', 0.7), c: (x, y) => mix(H('#9a6a4c'), H('#8f9aa8'), smooth(0.3, 0.6, 0.5 + 0.5 * sin(x * 1.9 + y * 3.7))) },
    ...[0, 1].map((q) => ({ g: join(...many(5, (i) => { const n = (w - 0.7) / 10; return T(T(box(n - 0.01, 0.09, 1.3, 0.02), (i * 2 + q - 4.5) * n, 0, 0), 0.1, 3.0, d / 2 + 0.45, 0.34, 0, 0.05); })), ...P(q ? '#a59a86' : ['#7c3a38', '#3b5a5c', '#7a5a34'][seed % 3], 0.9) })),
    ...(bars.length ? [{ g: join(...bars), ...P('#a5583a', 0.8), far: false }] : []),
    ...(warm.length ? [{ g: join(...warm), ...WARM }, { g: join(...bits), ...P('#4a4250', 0.7) }] : []),
    ...(who.length ? [{ g: join(...who), ...P('#120c18', 0.95), far: false }] : []),
    ...(eyes.length ? [{ g: join(...eyes), c: (x, y) => (rnd(floor(y / 3.2), seed) > 0.6 ? H('#ff5a3c') : H('#eaff9a')), rough: 0.3, glow: 2.2 }] : []),
    ...(tree ? [{ g: tube([[-w * 0.15, H0 - fh, -d * 0.15], [-w * 0.19, H0 - 0.8, -d * 0.12], [-w * 0.13, H0 + 1, -d * 0.16]], (t) => 0.24 - 0.1 * t, 6, 7), ...P('#7a5a42', 0.9, { grain: 'wood' }) }] : []),
    { g: join(...iv), ...LEAF, c: green },
  ] };
};
const spin = (g, x, y, z, rx, ry, rz) => T(g, x, y, z, rx, ry, rz);
/** 一層一層疊在地上的樓板，像被壓扁的三明治 */
const pancake = () => {
  const s = many(6, (i) => spin(box(9 - i * 0.55, 0.42, 7.6 - i * 0.5, 0.06), (rnd(i, 2) - 0.5) * 1.6, 0.5 + i * 0.84, (rnd(i, 4) - 0.5) * 1.4, 0.05 + 0.09 * (rnd(i, 6) - 0.3), 0.25 * (rnd(i, 7) - 0.5), 0.1 * (rnd(i, 8) - 0.2)));
  const chunk = many(22, (i) => { const a = i * 2.4; const r = 4.4 + 2.4 * rnd(i, 1); return T(box(0.6 + rnd(i, 2), 0.5 + 0.6 * rnd(i, 3), 0.6 + rnd(i, 4), 0.07), cos(a) * r, 0.25, sin(a) * r * 0.85, rnd(i, 5), a, rnd(i, 6)); });
  const mid = many(16, (i) => T(box(0.7 + rnd(i, 3), 0.55, 0.7 + rnd(i, 9), 0.07), (rnd(i, 1) - 0.5) * 7, 0.8 + 0.84 * (i % 5), (rnd(i, 2) - 0.5) * 6.2, 0, rnd(i, 4) * 3, 0.2));
  return { lod: true, err: 0.04, parts: [
    { g: join(...s), ...RU, c: H('#cfcac6') }, { g: join(...chunk, ...mid), ...RU, c: H('#a9a4a2') },
    { g: join(...many(14, (i) => { const a = i * 2.1; return rod(cos(a) * 4.1, 0.9 + (i % 5) * 0.84, sin(a) * 3.5, 1.2, sin(a) * 1.1, -cos(a) * 1.1, i); })), ...P('#a5583a', 0.8), far: false },
    { g: join(...ivy(-2, 5.4, 3.7, 4.2, 3.4, 4), ...ivy(4.1, 4.6, 0.4, 3.4, 3, 9, PI / 2), ...bush(0.4, 5.6, 0, 1.5, 3, 8), ...bush(-4.6, 0.3, 2.4, 0.9, 6, 5)), ...LEAF, c: green },
  ] };
};
/** 歪歪大樓：整棟斜斜地靠過來，窗戶一格一格，頂端缺一角 */
const leaner = () => {
  const [w, h, tilt] = [13, 44, 0.27];
  const tl = (g) => g.translate(0, 0, 0).rotateZ(-tilt);
  const [pane, lit, band, iv] = [[], [], [], []];
  for (let y = 3.4; y < h - 1.5; y += 3.1) {
    band.push(T(box(w + 0.5, 0.5, w + 0.5, 0.06), 0, y - 1.35, 0));
    for (const [ry, k] of [[0, 1], [PI, 2], [PI / 2, 3], [-PI / 2, 4]]) for (let i = 0; i < 5; i++) {
      const r = rnd(i + y * 3.3, k);
      if (r < 0.24) continue;
      const a = (i - 2) * 2.45;
      const o = w / 2 + 0.02;
      (r > 0.88 ? lit : pane).push(T(box(1.95, 2.0, 0.1, 0.02), sin(ry) * o + cos(ry) * a, y + 0.35, cos(ry) * o - sin(ry) * a, 0, ry));
    }
  }
  for (const [x, y, z, l, ww, k, ry] of [[-3, 40, 6.75, 21, 6, 1, 0], [3, 24, 6.75, 15, 5, 2, 0], [-6.75, 42, 1, 26, 6, 3, PI / 2], [6.75, 30, -1, 18, 6, 4, PI / 2], [1, 36, -6.75, 18, 7, 5, 0]]) iv.push(...ivy(x, y, z, l, ww, k, ry).map((g) => g));
  const body = (x, y, z) => max(rbox(0, h / 2, 0, w / 2, h / 2, w / 2, 0.15)(x, y, z), -(hypot(x - 7, y - h - 1, z - 4) - 8 - 0.5 * sin(x * 2 + y) - 0.4 * sin(z * 3)), -(hypot(x + 8, y - 20, z - 7) - 4.2 - 0.4 * sin(y * 3)));
  return { lod: true, err: 0.1, parts: [
    { f: (x, y, z) => { const [c, s] = [cos(tilt), sin(tilt)]; return body(x * c - y * s, x * s + y * c, z); }, lo: [-8, -2, -7.5], hi: [20, 46, 7.5], cell: 0.55, tris: 2600, ...RU, c: H('#d6d2d0') },
    { g: tl(join(...band)), ...RU, c: H('#a8a3a4') },
    { g: tl(join(...pane)), ...P('#3c4a5e', 0.15, { metal: 0.3 }) }, { g: tl(join(...lit)), ...WARM },
    { g: tl(join(...iv)), ...LEAF, c: green },
    { g: join(...many(18, (i) => { const a = i * 2.4; const r = 7.6 + 3 * rnd(i, 1); return T(box(1 + 1.6 * rnd(i, 2), 1 + rnd(i, 3), 1 + 1.5 * rnd(i, 4), 0.1), cos(a) * r - 0.4, 0.4, sin(a) * r, rnd(i, 5), a, rnd(i, 6)); })), ...RU, c: H('#aaa5a3') },
  ] };
};
/** 打瞌睡的鐘樓 */
const clock = () => {
  const [w, h] = [5.4, 21];
  const face = [];
  const at = (ry, x, y, o = 0) => [sin(ry) * (w / 2 + 0.5 + o) + cos(ry) * x, 17.4 + y, cos(ry) * (w / 2 + 0.5 + o) - sin(ry) * x];
  const put = (g, ry, x, y, o, rz = 0) => T(T(g, 0, 0, 0, 0, 0, rz), ...at(ry, x, y, o), 0, ry);
  for (const ry of [0, PI / 2, PI, -PI / 2]) {
    face.push({ g: put(ext(oval(2.25, 2.25, 36), 0.24, 0.07), ry, 0, 0, 0), ...P('#dfe6b0', 0.5, { glow: 0.6 }) }, { g: put(torus(2.25, 0.2, 36, 8), ry, 0, 0, 0.1), ...P('#b5814a', 0.5) },
      { g: join(...ring(12, (a) => put(box(0.12, 0.34, 0.06, 0.02), ry, sin(a) * 1.9, cos(a) * 1.9, 0.18, -a)), ...[-0.74, 0.74].map((x) => put(ext(oval(0.42, 0.5, 14), 0.05, 0.01), ry, x, 0.3, 0.16)), put(ext(oval(0.5, 0.72, 16), 0.05, 0.01), ry, 0, -0.95, 0.16)), ...P('#3d2b3f', 0.5) },
      { g: join(put(box(0.13, 1.25, 0.06, 0.03), ry, 0.5, 0.36, 0.24, -0.95), put(box(0.1, 1.7, 0.06, 0.03), ry, 0, 0.84, 0.28, 0)), ...P('#7b4a3a', 0.5) },
      );
  }
  return { lod: true, err: 0.05, parts: [
    { f: (x, y, z) => max(rbox(0, h / 2, 0, w / 2, h / 2, w / 2, 0.12)(x, y, z), -(hypot(x - 2.9, y - 9.4, z - 1.2) - 1.9 - 0.25 * sin(y * 5) - 0.2 * sin(z * 6))), lo: [-3, -0.2, -3], hi: [3, h + 0.3, 3], cell: 0.3, tris: 1300, ...RU, tint: 0, c: (x, y) => mix(H('#6a4440'), H('#94705f'), 0.5 + 0.5 * sin(floor(y / 0.55) * 2.3)) },
    { g: join(...[0.5, 6.4, 13.6, 20.9].map((y, i) => T(box(w + 0.9, i ? 0.55 : 1, w + 0.9, 0.08), 0, y, 0))), ...RU, tint: 0, c: H('#d9cdbd') },
    { g: join(...[[2.2, 0], [3.9, 0], [10, 0]].flatMap(([y]) => [0, PI / 2, PI, -PI / 2].map((ry) => T(ext([[-0.55, 0], [0.55, 0], [0.55, 1.2], [0.3, 1.66], [0, 1.8], [-0.3, 1.66], [-0.55, 1.2]], 0.1, 0.01), sin(ry) * (w / 2 + 0.03), y + (y > 9 ? 0 : 0), cos(ry) * (w / 2 + 0.03), 0, ry)))), ...P('#2b2438', 0.9) },
    ...face,
    { g: T(lathe([[4.0, 0], [3.3, 0.5], [0.12, 6.4], [0, 6.5]], 4, 0.3), 0, 21.1, 0, 0, PI / 4, 0), ...P('#353c56', 0.7, { grain: 'thatch' }) },
    { g: T(join(tube([[0, 0, 0], [0, 1.6, 0], [0.5, 2.1, 0]], 0.07, 8, 6), T(ball(0.2, 9, 7), 0.6, 2.15, 0)), 0, 27.4, 0), ...P('#e8b04a', 0.4, { glow: 0.3 }) },
    { g: join(...ivy(-1.2, 15, w / 2 + 0.3, 13, 2.6, 2), ...ivy(-w / 2 - 0.3, 20, 0.4, 16, 2.8, 5, PI / 2), ...ivy(w / 2 + 0.3, 12, -0.6, 10, 2.4, 7, PI / 2), ...ivy(0.6, 18, -w / 2 - 0.3, 14, 2.6, 8), ...bush(-2.6, 0.2, 3.2, 1.1, 1, 6), ...bush(3, 0.2, 2.6, 0.9, 4, 5)), ...LEAF, tint: 1, c: green },
  ] };
};

/* ------------------------------------------------------------ 街上的東西 */
const RUST = (a = '#8f9aa6', b = '#a8603c') => (x, y, z) => mix(H(a), H(b), smooth(0.42, 0.62, 0.5 + 0.28 * sin(x * 2.3 + y * 3.1) + 0.28 * sin(z * 2.9 - y * 2.2)));
const lampHead = (x, y, z, rz = 0) => [
  { g: T(join(T(pad(1.1, 0.24, 0.46, 0.1, 4), 0, 0.06, 0)), x, y, z, 0, 0, rz), rough: 0.6, c: RUST() },
  { g: T(pad(0.82, 0.12, 0.34, 0.05, 3), x + sin(rz) * 0.1, y - 0.1, z, 0, 0, rz), c: H('#d6efb4'), rough: 0.3, glow: 3.4 },
];
const petals = (x, y, z, r, rx = 0) => join(...ring(6, (a) => T(ball(r, 7, 5), x + cos(a) * r * 1.35, y + sin(a) * r * 1.35 * cos(rx), z + sin(a) * r * 1.35 * sin(rx), rx, 0, 0, 1, 1, 0.45)));
const street = {
  // 歪掉的路燈，還亮著；桿子上爬著藤
  lampRu: { lod: false, parts: [
    { g: join(tube([[0, 0, 0], [0.06, 2.4, 0], [0.02, 4.4, 0], [0.36, 5.5, 0], [1.3, 5.85, 0], [2.0, 5.6, 0]], (t) => 0.13 - 0.05 * t, 22, 8), T(lathe([[0.3, 0], [0.26, 0.35], [0.16, 0.6], [0.13, 0.7]], 12, 0.8), 0, 0, 0)), rough: 0.7, c: RUST('#4f5f63', '#7a4630') },
    ...lampHead(2.3, 5.5, 0, -0.34),
    { g: join(...many(11, (i) => T(ball(0.19, 6, 5), 0.17 * sin(i * 1.9), 0.3 + i * 0.27, 0.17 * cos(i * 1.9), 0, i, 0, 1, 0.8, 1))), ...LEAF, c: green },
  ] },
  lampRu2: { lod: false, parts: [
    { g: join(tube([[0, 0, 0], [0, 1.6, 0], [0.1, 2.5, 0], [0.8, 3.3, 0], [1.9, 3.3, 0], [2.5, 2.7, 0]], (t) => 0.13 - 0.05 * t, 22, 8), T(lathe([[0.3, 0], [0.26, 0.35], [0.16, 0.6], [0.13, 0.7]], 12, 0.8), 0, 0, 0)), rough: 0.7, c: RUST('#4f5f63', '#7a4630') },
    ...lampHead(2.66, 2.42, 0, -0.9),
    { g: join(...many(8, (i) => T(ball(0.2, 6, 5), 0.17 * sin(i * 1.9), 0.3 + i * 0.26, 0.17 * cos(i * 1.9), 0, i, 0, 1, 0.8, 1))), ...LEAF, c: green },
  ] },
  // 翻掉的紅綠燈
  sigRu: { lod: false, parts: [
    { g: tube([[0, 0, 0], [0.3, 1.8, 0], [0.9, 3.5, 0]], 0.1, 12, 8), rough: 0.7, c: RUST('#8a8f98') },
    { g: T(pad(0.62, 1.7, 0.5, 0.12, 4), 1.0, 3.9, 0.06, 0, 0, -0.34), ...P('#3a3f48', 0.6) },
    ...[['#ff6a5a', 0.5], ['#ffc845', 0], ['#58d08a', -0.5]].map(([c, o], i) => ({ g: T(ball(0.19, 12, 8), 1.0 + o * 0.33, 3.9 + o * 0.94, 0.32, 0, 0, 0, 1, 1, 0.5), c: H(c), rough: 0.3, glow: i === 1 ? 2.4 : 0.25 })),
  ] },
  // 長滿花的公車
  busRu: { lod: true, err: 0.03, parts: [
    { f: combine([{ f: rbox(0, 1.75, 0, 1.28, 1.2, 4.3, 0.3), k: 0.05 }]), lo: [-1.5, 0.4, -4.5], hi: [1.5, 3.2, 4.5], cell: 0.15, tris: 1200, rough: 0.8, grain: 'plaster', c: (x, y, z) => mix(y > 1.35 && y < 1.62 ? H('#9a917e') : H('#3f5f60'), H('#6b3f2e'), smooth(0.5, 0.72, 0.5 + 0.26 * sin(z * 1.7 + y * 2.1) + 0.26 * sin(z * 3.1 - y * 3.7))) },
    { g: join(...[-1, 1].flatMap((q) => many(5, (i) => T(box(0.06, 0.82, 1.25, 0.05), q * 1.27, 2.2, (i - 2) * 1.52))), T(box(2.1, 1.05, 0.06, 0.08), 0, 2.1, 4.3), T(box(1.9, 0.8, 0.06, 0.08), 0, 2.2, -4.3)), ...P('#2a2f3c', 0.2, { metal: 0.2 }) },
    ...[-1, 1].flatMap((q) => [2.7, -2.6].flatMap((z) => wheelAt(q * 1.18, 0.46, z, q * 0.08, 0.5))),
    { g: join(...[-0.78, 0.78].map((x) => T(ball(0.24, 12, 9), x, 1.0, 4.3, 0, 0, 0, 1, 1, 0.4))), ...P('#ffe9a0', 0.2, { glow: 0.9 }) },
    { g: join(...ivy(-1.34, 3.0, 1.6, 1.9, 2.6, 3, PI / 2), ...ivy(1.34, 3.0, -1.4, 2.1, 3, 6, PI / 2), ...bush(0, 2.9, -1.6, 0.8, 4, 7), ...bush(0.2, 2.9, 2.2, 0.66, 8, 5)), ...LEAF, c: green },
  ] },
  // 瓦礫堆
  rubA: { lod: true, err: 0.03, parts: [
    { g: join(...many(17, (i) => { const a = i * 2.4; const r = 1.75 * (i / 17) ** 0.5; const k = 1.25 - 0.55 * (i / 17); return T(box(k * (0.7 + 0.6 * rnd(i, 1)), k * 0.62, k * (0.7 + 0.5 * rnd(i, 2)), 0.06), cos(a) * r, 0.75 - 0.5 * (r / 1.75), sin(a) * r, rnd(i, 3) * 0.7, a, rnd(i, 4) * 0.7); })), ...RU, c: H('#d2ccc6') },
    { g: join(...many(6, (i) => rod((rnd(i, 1) - 0.5) * 1.6, 0.7, (rnd(i, 2) - 0.5) * 1.6, 1.1 + 0.5 * rnd(i, 3), (rnd(i, 4) - 0.5) * 1.4, (rnd(i, 5) - 0.5) * 1.4, i))), ...P('#a5583a', 0.8), far: false },
    { g: join(...bush(-0.9, 0.35, 0.9, 0.5, 3, 5), ...bush(1.1, 0.25, -0.5, 0.42, 7, 4)), ...LEAF, c: green },
  ] },
  rubB: { lod: true, err: 0.03, parts: [
    { f: (x, y, z) => rbox(0, 0.85, 0, 1.3, 0.3, 1.9, 0.06, [0.2, 0.2, 0.52])(x, y, z) + 0.03 * sin(x * 7) * sin(z * 6), lo: [-1.9, -0.3, -2.2], hi: [1.9, 2, 2.2], cell: 0.13, tris: 380, ...RU, c: H('#d2ccc6') },
    { g: join(...many(9, (i) => T(box(0.5 + 0.5 * rnd(i, 1), 0.5, 0.5 + 0.4 * rnd(i, 2), 0.05), cos(i * 2.4) * 1.5, 0.2, sin(i * 2.4) * 1.5, rnd(i, 3), i, rnd(i, 4)))), ...RU, c: H('#b6b0ac') },
    { g: join(...bush(0.6, 1.25, 0.4, 0.5, 5, 5), ...bush(-1.3, 0.2, -0.9, 0.5, 8, 5)), ...LEAF, c: green },
  ] },
  // 丟在路邊的大玩具熊：少一顆鈕扣眼，頭上停一朵花
  teddy: { lod: true, err: 0.015, parts: [
    { f: combine([{ f: ell(0, 0.86, 0, 0.72, 0.8, 0.62), k: 0.1 }, { f: ell(0, 1.95, 0.06, 0.66, 0.6, 0.58), k: 0.12 }, { f: ell(-0.5, 2.42, 0, 0.24, 0.24, 0.14), k: 0.08 }, { f: ell(0.5, 2.42, 0, 0.24, 0.24, 0.14), k: 0.08 }, { f: cap([-0.62, 1.2, 0.1], [-0.95, 0.62, 0.4], 0.25, 0.25), k: 0.08 }, { f: cap([0.62, 1.2, 0.1], [0.98, 0.5, 0.3], 0.25, 0.25), k: 0.08 }, { f: cap([-0.4, 0.3, 0.3], [-0.55, 0.28, 1.0], 0.28, 0.3), k: 0.1 }, { f: cap([0.4, 0.3, 0.3], [0.6, 0.28, 0.95], 0.28, 0.3), k: 0.1 }]), lo: [-1.4, -0.1, -0.8], hi: [1.4, 2.8, 1.5], cell: 0.085, tris: 1700, rough: 0.95, grain: 'plaster', c: (x, y, z) => mix(H('#c98f55'), H('#e8bd83'), 0.5 + 0.5 * sin(x * 3 + y * 2.2)) },
    { f: ell(0, 1.8, 0.56, 0.3, 0.24, 0.2), lo: [-0.4, 1.5, 0.3], hi: [0.4, 2.1, 0.85], cell: 0.05, tris: 200, ...P('#f8e4c2', 0.95) },
    { g: join(T(ball(0.1, 10, 7), -0.27, 2.08, 0.57, 0, 0, 0, 1, 1, 0.5), T(ball(0.1, 10, 7), 0, 1.89, 0.76, 0, 0, 0, 1.2, 0.85, 0.7), T(box(0.24, 0.045, 0.05, 0.01), 0.27, 2.08, 0.6, 0, 0, 0.75), T(box(0.24, 0.045, 0.05, 0.01), 0.27, 2.08, 0.6, 0, 0, -0.75)), ...P(INK, 0.3) },
    { g: T(box(0.44, 0.4, 0.05, 0.02), 0.2, 0.95, 0.6, -0.1, 0.2, 0.15), ...P('#8fb7d8', 0.95) },
    { g: petals(-0.38, 2.68, 0.2, 0.1), ...P('#ffd0e2', 0.7) }, { g: T(ball(0.07, 8, 6), -0.38, 2.68, 0.25), ...P('#ffc93c', 0.5) },
  ] },
  // 輪胎堆
  tyres: { lod: true, err: 0.02, parts: [
    { g: join(...[[0, 0.3, 0, 0, 0], [0.12, 0.86, -0.08, 0, 0.06], [-0.1, 1.42, 0.05, 0.05, 0], [1.35, 0.62, 0.4, 0.3, 1.25]].map(([x, y, z, a, b]) => T(lathe([[0.42, -0.26], [0.78, -0.28], [0.88, -0.18], [0.88, 0.18], [0.78, 0.28], [0.42, 0.26], [0.42, -0.26]], 22, 0.8), x, y, z, a, 0, b))), ...P('#4a4652', 0.95) },
    { g: join(...bush(-0.1, 1.55, 0.05, 0.36, 3, 5), ...bush(-0.9, 0.15, 0.6, 0.36, 6, 4)), ...LEAF, c: green },
    { g: join(petals(0.1, 1.95, 0.2, 0.09, -0.6), petals(-0.3, 1.88, -0.1, 0.08, -0.9)), ...P('#fff6d8', 0.7) },
  ] },
  // 電話亭、投幣搖搖馬（小鯨魚）
  phone: { lod: true, err: 0.02, parts: [
    { g: join(...[-1, 1].flatMap((a) => [-1, 1].map((b) => T(box(0.12, 2.6, 0.12, 0.02), a * 0.55, 1.4, b * 0.55))), T(box(1.3, 0.34, 1.3, 0.06), 0, 2.78, 0), T(box(1.3, 0.16, 1.3, 0.04), 0, 0.1, 0), ...[0.9, 1.7].flatMap((y) => [T(box(1.1, 0.07, 0.07, 0.01), 0, y, -0.55), T(box(0.07, 0.07, 1.1, 0.01), 0.55, y, 0), T(box(0.07, 0.07, 1.1, 0.01), -0.55, y, 0)])), rough: 0.6, c: RUST('#d9574a', '#8a4a34') },
    { g: join(T(box(1.0, 2.3, 0.03, 0.005), 0, 1.4, -0.55), T(box(0.03, 2.3, 1.0, 0.005), 0.55, 1.4, 0)), ...P('#6f96a4', 0.15) },
    { g: T(pad(0.5, 0.7, 0.2, 0.06, 3), 0, 1.5, -0.42), ...P('#e8c85a', 0.5) },
    { g: join(...ivy(-0.62, 2.9, 0, 2.4, 1.0, 2, PI / 2), ...bush(0.1, 2.95, 0, 0.42, 3, 5)), ...LEAF, c: green },
  ] },
  // 野花與高草（顏色由遊戲決定）
  wild: { lod: false, parts: [
    { g: join(...many(9, (i) => sheet((u, v) => { const a = i * 2.4; const l = 0.75 + 0.5 * rnd(i, 3); const w = 0.045 * max(0.08, 1 - v ** 2); const o = 0.12 + 0.34 * v * v; return [cos(a) * o + (u - 0.5) * 2 * w * sin(a), l * v, sin(a) * o - (u - 0.5) * 2 * w * cos(a)]; }, 1, 4, 0.008))), ...P('#86b455', 0.9), c: (x, y) => mix(H('#3a4a30'), H('#8a8f5c'), clamp(y)) },
    ...[0, 1, 2, 3, 4].map((i) => ({ g: petals(cos(i * 2.4 + 1) * 0.36, 0.85 + 0.35 * rnd(i, 2), sin(i * 2.4 + 1) * 0.36, 0.085, -0.9), rough: 0.7, tint: 1, c: H('#ffffff') })),
    { g: join(...[0, 1, 2, 3, 4].map((i) => T(ball(0.055, 6, 5), cos(i * 2.4 + 1) * 0.36, 0.89 + 0.35 * rnd(i, 2), sin(i * 2.4 + 1) * 0.36))), ...P('#ffd24a', 0.6) },
  ] },
  reed: { lod: false, parts: [{ g: join(...many(15, (i) => sheet((u, v) => { const a = i * 2.4; const l = 1.0 + 0.9 * rnd(i, 3); const w = 0.05 * max(0.08, 1 - v ** 2); const o = 0.1 + 0.55 * v * v * (0.6 + rnd(i, 5)); return [cos(a) * o + (u - 0.5) * 2 * w * sin(a), l * v, sin(a) * o - (u - 0.5) * 2 * w * cos(a)]; }, 1, 5, 0.008))), rough: 0.9, tint: 1, c: (x, y) => mix(H('#4a4a34'), H('#a79a74'), clamp(y / 1.6)) }] },
  // 會發光的小蘑菇：夜裡的小燈
  glowcap: { lod: false, parts: [[0, 0, 1, 0], [0.34, 0.16, 0.7, 0.2], [-0.3, 0.2, 0.62, -0.25], [0.05, -0.34, 0.5, 0.1]].flatMap(([x, z, k, r]) => [
    { g: T(lathe([[0.1, 0], [0.075, 0.3], [0.065, 0.6]], 9, 1), x, 0, z, 0, 0, -r, k), ...P('#f2ead8', 0.7) },
    { g: T(lathe(sleek([[0.05, 0.52], [0.36, 0.54], [0.33, 0.72], [0.17, 0.9], [0, 0.95]], 3), 16, 1), x, 0, z, 0, 0, -r, k), rough: 0.5, glow: 1.5, c: (a, y) => mix(H('#36c9b4'), H('#b9ffe4'), smooth(0.5 * k, 0.95 * k, y)) },
  ]) },
  bulb: { lod: false, parts: [{ g: T(lathe([[0.075, 0.3], [0.08, 0.16], [0.03, 0.14]], 8)), ...P('#5a4a42', 0.6) }, { g: lathe(sleek([[0, -0.2], [0.1, -0.15], [0.15, -0.02], [0.08, 0.15]], 2), 10, 1), rough: 0.3, glow: 2.0, c: H('#ff5a3a') }] },
  // 廢棄的電車：停在高架旁邊的那一軌
  tram: { lod: true, err: 0.04, parts: [
    { f: rbox(0, 2.05, 0, 1.4, 1.35, 6.6, 0.35), lo: [-1.6, 0.5, -6.9], hi: [1.6, 3.6, 6.9], cell: 0.2, tris: 1300, rough: 0.75, grain: 'plaster', c: (x, y, z) => mix(y < 1.5 ? H('#7e3530') : H('#9c927c'), H('#5d3a2c'), smooth(0.52, 0.74, 0.5 + 0.26 * sin(z * 1.3 + y * 2.1) + 0.26 * sin(z * 2.7 - y * 3.7))) },
    { g: join(...[-1, 1].flatMap((q) => many(7, (i) => T(box(0.06, 0.95, 1.2, 0.05), q * 1.39, 2.5, (i - 3) * 1.72))), ...[-1, 1].map((q) => T(box(2.0, 1.0, 0.06, 0.1), 0, 2.5, q * 6.58))), ...P('#2a2f3c', 0.2, { metal: 0.2 }) },
    { g: join(...[-1, 1].flatMap((q) => [-4.6, -3, 3, 4.6].map((z) => T(latheX([[0, -0.1], [0.42, -0.1], [0.42, 0.1], [0, 0.1]], 16), q * 0.95, 0.42, z))), T(box(2.0, 0.35, 11.6, 0.05), 0, 0.72, 0)), ...P('#4a4250', 0.7) },
    { g: join(...[-0.75, 0.75].map((x) => T(ball(0.24, 12, 9), x, 1.35, 6.62, 0, 0, 0, 1, 1, 0.4))), ...P('#ffe9a0', 0.2, { glow: 1.2 }) },
    { g: join(...ivy(-1.48, 3.3, 2.6, 2.3, 4, 3, PI / 2), ...ivy(1.48, 3.3, -2.4, 2.4, 4, 6, PI / 2), ...bush(0, 3.3, -2.6, 0.85, 4, 8), ...bush(0.2, 3.3, 3.2, 0.75, 8, 6)), ...LEAF, c: green },
  ] },
};

/* ------------------------------------------------------------ 枯樹、烏鴉、沒有人在玩的遊樂設施、從地裡伸出來的手 */
/** 枯樹：扭來扭去的樹幹，樹枝像爪子；樹幹上的樹洞剛好像一張在喊叫的臉 */
const dead = (seed, h, lean) => {
  const out = [];
  const grow = (x, y, z, dx, dy, dz, l, r, lv) => {
    const pts = [[x, y, z]];
    const n = lv ? 4 : 7;
    let [px, py, pz] = [x, y, z];
    for (let i = 1; i <= n; i++) {
      const k = seed * 7 + lv * 13 + i * 3 + x * 5 + z * 3;
      dx += (rnd(k, 1) - 0.5) * (lv ? 0.9 : 0.5); dz += (rnd(k, 2) - 0.5) * (lv ? 0.9 : 0.5); dy += lv ? 0.16 - 0.34 * (i === n) : 0;
      const q = l / n / hypot(dx, dy, dz);
      px += dx * q; py += dy * q; pz += dz * q;
      pts.push([px, py, pz]);
    }
    out.push(tube(pts, (t) => r * (1 - t * (lv ? 0.93 : 0.62)) + (lv ? 0 : 0.34 * r * max(0, 1 - t * 6)), n * 2, lv ? 5 : 9));
    if (lv > 1) return;
    const m = lv ? 3 : 7;
    for (let i = 0; i < m; i++) {
      const t = lv ? 0.35 + 0.22 * i : 0.42 + 0.095 * i;
      const q = pts[min(n, max(1, Math.round(t * n)))];
      const a = i * 2.4 + seed + lv;
      grow(q[0], q[1], q[2], cos(a) * 0.95, 0.42 + 0.3 * rnd(i, seed), sin(a) * 0.95, l * (lv ? 0.55 : 0.46) * (0.75 + 0.5 * rnd(i, seed + 4)), r * (lv ? 0.5 : 0.42), lv + 1);
    }
  };
  grow(0, -0.2, 0, lean, 1, 0.05, h, 0.44, 0);
  const hole = (x, y, w, hh, rz = 0) => T(ball(1, 10, 8), x + lean * y * 0.55, y, 0.36, 0, 0, rz, w, hh, 0.16);
  return { lod: true, err: 0.04, parts: [
    { g: join(...out), rough: 0.95, grain: 'wood', tint: 0.4, c: (x, y) => mix(H('#3a3038'), H('#6f6268'), clamp(y / h + 0.2 * sin(y * 5 + x * 7))) },
    { g: join(hole(-0.15, 2.0, 0.085, 0.13, 0.3), hole(0.16, 2.06, 0.1, 0.15, -0.3), hole(0.02, 1.5, 0.13, 0.26, 0.06)), ...P('#0d0812', 0.95), far: false },
  ] };
};
const creepy = {
  deadA: dead(3, 6.2, 0.16),
  deadB: dead(8, 7.4, -0.12),
  // 烏鴉：圓圓一團，眼睛亮亮的
  crow: { lod: false, parts: [
    { g: join(T(ball(0.3, 12, 9), 0, 0.34, 0, 0.5, 0, 0, 0.85, 0.85, 1.25), T(ball(0.2, 11, 8), 0, 0.68, 0.24), T(ext([[-0.13, 0], [0.13, 0], [0.19, -0.5], [0, -0.58], [-0.19, -0.5]], 0.05, 0.01), 0, 0.28, -0.3, 1.05)), rough: 0.55, c: (x, y) => mix(H('#15121e'), H('#3a3550'), clamp(y * 1.1)) },
    { g: join(T(lathe([[0.075, 0], [0.05, 0.12], [0, 0.27]], 7, 1), 0, 0.66, 0.4, PI / 2 + 0.15), ...[-0.08, 0.08].map((x) => T(box(0.03, 0.2, 0.03, 0.005), x, 0.06, 0.02))), ...P('#4a4450', 0.5) },
    { g: join(...[-1, 1].map((q) => T(ball(0.042, 7, 5), q * 0.135, 0.73, 0.36))), rough: 0.3, glow: 1.6, c: H('#ffcf4a') },
  ] },
  // 鞦韆的架子；座位另外算，會自己盪
  swing: { lod: true, err: 0.02, parts: [
    { g: join(...[-1, 1].flatMap((q) => [-1, 1].map((e) => tube([[q * 2.5, 0, e * 1.3], [q * 2.15, 3.5, 0]], 0.09, 4, 8))), tube([[-2.3, 3.5, 0], [0, 3.42, 0], [2.3, 3.5, 0]], 0.1, 6, 8), ...[-1, 1].map((q) => tube([[q * 2.42, 0.9, -1.0], [q * 2.42, 0.9, 1.0]], 0.06, 3, 7))), rough: 0.7, c: RUST('#5a6a70', '#7d4630') },
  ] },
  swingSeat: { lod: false, parts: [
    { g: join(...[-0.42, 0.42].map((x) => tube([[x, 0, 0], [x * 1.03, -1.3, 0.02], [x, -2.55, 0]], 0.03, 6, 5))), ...P('#4a4a55', 0.5) },
    { g: T(box(1.05, 0.1, 0.42, 0.03), 0, -2.58, 0), ...P('#7a4a38', 0.9, { grain: 'wood' }) },
  ] },
  // 轉盤：自己慢慢轉
  spinner: { lod: true, err: 0.02, parts: [
    { g: lathe([[0, 0.3], [1.9, 0.3], [2.0, 0.36], [2.0, 0.46], [1.9, 0.52], [0, 0.54]], 28, 0.6), rough: 0.7, c: (x, y, z) => mix(floor((atan2(x, z) / (2 * PI) + 0.5) * 8) % 2 ? H('#7a3a38') : H('#8c8468'), H('#5d3a2c'), smooth(0.45, 0.7, 0.5 + 0.3 * sin(x * 3 + z * 2) + 0.2 * sin(z * 5))) },
    { g: join(T(lathe([[0.5, 0], [0.4, 0.3], [0, 0.3]], 14, 0.8)), ...ring(4, (a) => T(torus(0.5, 0.05, 14, 6, PI), sin(a) * 1.35, 0.95, cos(a) * 1.35, 0, a + PI / 2)), ...ring(4, (a) => join(...[-0.5, 0.5].map((q) => T(box(0.09, 0.5, 0.09, 0.02), sin(a) * 1.35 + sin(a) * q, 0.72, cos(a) * 1.35 + cos(a) * q))))), ...P('#5a6068', 0.5) },
  ] },
  // 手從這裡鑽出來：往外翻開的柏油塊
  burst: { lod: true, err: 0.02, parts: [
    { g: join(...ring(9, (a, i) => T(box(0.5 + 0.2 * rnd(i, 1), 0.16, 0.56 + 0.2 * rnd(i, 2), 0.03), sin(a) * 0.72, 0.1 + 0.1 * rnd(i, 3), cos(a) * 0.72, -0.6 - 0.3 * rnd(i, 4), a))), ...RU, tint: 0, c: H('#5d5a68') },
    { g: T(lathe([[0.66, 0.0], [0.4, 0.07], [0, 0.1]], 14, 1)), ...P('#1c161e', 1) },
  ] },
};

/* ------------------------------------------------------------ 高架鐵軌 */
const STEEL = RUST('#5f8f8c', '#a05a38');
const iron = (g) => ({ g, rough: 0.7, c: STEEL });
const lattice = (x0, x1, y0, y1, z, r = 0.08) => [tube([[x0, y0, z], [x1, y1, z]], r, 1, 5), tube([[x1, y0, z], [x0, y1, z]], r, 1, 5)];
const rail1 = {
  // 鋼橋墩：兩支鉚釘柱、交叉的斜撐；高 12 公尺，遊戲裡依地面拉長縮短
  vPier: { lod: true, err: 0.05, parts: [
    iron(join(...[-1, 1].flatMap((q) => [T(box(0.95, 12, 0.18, 0.02), q * 6.2, 6, 0.4), T(box(0.95, 12, 0.18, 0.02), q * 6.2, 6, -0.4), T(box(0.2, 12, 0.8, 0.02), q * 6.2, 6, 0), T(box(1.7, 0.5, 1.7, 0.05), q * 6.2, 11.7, 0)]), ...lattice(-6, 6, 1, 6.2, 0, 0.13), ...lattice(-6, 6, 6.2, 11.4, 0, 0.13), T(box(12.4, 0.3, 0.3, 0.03), 0, 6.2, 0), T(box(17.6, 0.9, 1.0, 0.05), 0, 12, 0))),
    { g: join(...[-1, 1].map((q) => T(box(2.2, 1.5, 2.2, 0.12), q * 6.2, 0.5, 0))), ...RU, tint: 0, c: H('#c4beba') },
    { g: join(...ivy(-6.2, 11.6, 0.6, 8.5, 1.7, 3), ...ivy(6.2, 11.9, 0.6, 10, 1.6, 5), ...ivy(6.2, 11, -0.6, 7, 1.5, 9), ...bush(-6.2, 1.1, 0.6, 0.8, 4, 6), ...bush(6.4, 1.1, -0.4, 0.8, 7, 5)), ...LEAF, c: green },
  ] },
  // 鋼梁側面的加勁板，一片 3 公尺；原點在路面高度、梁的外側
  vRib: { lod: false, parts: [iron(join(T(box(0.16, 2.0, 0.34, 0.02), 0.1, -1.25, 0), T(box(0.34, 0.14, 3.02, 0.02), 0.12, -0.26, 0), T(box(0.34, 0.14, 3.02, 0.02), 0.12, -2.28, 0)))] },
  // 垂在鋼梁外面的藤（z 是沿路方向）
  vIvy: { lod: true, err: 0.05, parts: [{ g: join(...ivy(0.25, 0.5, 0, 3.6, 3.4, 4, PI / 2), ...bush(0, 0.45, 0, 0.55, 2, 6)), ...LEAF, c: green }] },
  vIvy2: { lod: true, err: 0.05, parts: [{ g: join(...ivy(0.25, 0.5, 0, 6.2, 2.6, 8, PI / 2), ...bush(0, 0.45, 0.5, 0.5, 6, 5)), ...LEAF, c: green }] },
  // 斷口：扭曲的鐵軌、撕開的鋼梁、露出來的鋼筋。z+ 是往前（空的那一側），只長在路面下面和兩邊
  vTear: { lod: false, parts: [
    { g: join(...[-1, 1].flatMap((q) => [tube([[q * 9.3, 0.1, -4], [q * 9.4, 0.2, 0.3], [q * 9.9, 1.3, 2.9], [q * 10.6, 3.4, 3.7], [q * 11.9, 5.0, 3.1]], 0.16, 18, 6), tube([[q * 9.9, 0.1, -3], [q * 10.1, 0.2, 0.6], [q * 11.0, 1.0, 2.6], [q * 12.6, 2.3, 3.0]], 0.14, 14, 6), tube([[q * 10.0, -0.1, -3], [q * 10.2, -0.1, 0.4], [q * 10.6, -0.9, 2.4], [q * 10.3, -2.6, 3.6]], 0.13, 14, 6)])), ...P('#b0785a', 0.5) },
    { g: join(...many(17, (i) => rod((i - 8) * 1.2, -0.75 - 0.5 * (i % 2), 0, 1.0 + 1.1 * rnd(i, 2), 1.35 + 0.5 * rnd(i, 4), (rnd(i, 3) - 0.5) * 0.7, i))), ...P('#a5583a', 0.8) },
    { g: join(...many(11, (i) => T(box(1.5 + rnd(i, 1), 0.5 + 0.3 * rnd(i, 2), 0.9 + 1.3 * rnd(i, 3), 0.06), (i - 5) * 1.75, -0.72, 0.15 + 0.3 * rnd(i, 5), 0.25 * rnd(i, 6), 0.4 * (rnd(i, 7) - 0.5), 0.1 * (rnd(i, 8) - 0.5)))), ...RU, tint: 0, c: H('#c9c3be') },
    iron(join(...[-1, 1].flatMap((q) => [T(box(0.24, 1.9, 1.5, 0.03), q * 10.0, -1.35, 0.5, 0.25, q * 0.35, 0), T(box(0.24, 1.1, 1.3, 0.03), q * 10.35, -1.9, 1.5, 0.7, q * 0.7, 0)]))),
  ] },
  // 月台：歪掉的雨棚、長椅、停在三點的時鐘
  station: { lod: true, err: 0.05, parts: [
    { g: join(T(box(4.6, 0.6, 19, 0.06), 0, 0.1, 0), ...[-6.5, 0, 6.5].map((z) => T(box(4.2, 0.5, 0.6, 0.04), 0, -0.45, z))), ...RU, tint: 0, c: H('#cdc7c2') },
    { g: join(...many(13, (i) => T(box(0.34, 0.04, 1.1, 0.01), -1.95, 0.42, (i - 6) * 1.45))), ...P('#f2c744', 0.8) },
    iron(join(...[-7, -2.4, 2.4, 7].flatMap((z) => [T(box(0.24, 3.9, 0.24, 0.03), 1.3, 2.2, z), T(box(3.6, 0.2, 0.2, 0.02), 0.3, 4.1, z, 0, 0, 0.09), tube([[1.3, 3.0, z], [0.2, 3.95, z]], 0.07, 2, 5)]), ...[-6.5, 0, 6.5].flatMap((z) => [T(box(0.3, 12.5, 0.3, 0.02), -1.2, -6.6, z), T(box(0.3, 12.5, 0.3, 0.02), 1.2, -6.6, z), tube([[-1.2, -2, z], [1.2, -7, z]], 0.07, 2, 5), tube([[1.2, -2, z], [-1.2, -7, z]], 0.07, 2, 5)]))),
    { g: join(T(box(4.1, 0.12, 12.4, 0.03), 0.3, 4.28, -2.1, 0, 0, 0.09), T(box(4.1, 0.12, 4.4, 0.03), 0.5, 3.8, 6.9, -0.2, 0.04, 0.16)), rough: 0.7, c: RUST('#c97a62', '#8a5a44') },
    { g: join(T(box(0.6, 0.1, 2.4, 0.03), 0.9, 0.95, -4.7), T(box(0.1, 0.6, 2.4, 0.03), 1.2, 1.35, -4.7), ...[-0.9, 0.9].map((z) => T(box(0.5, 0.5, 0.1, 0.02), 0.95, 0.66, -4.7 + z)), T(box(0.6, 0.1, 2.4, 0.03), 0.9, 0.95, 4.6), T(box(0.1, 0.6, 2.4, 0.03), 1.2, 1.35, 4.6), ...[-0.9, 0.9].map((z) => T(box(0.5, 0.5, 0.1, 0.02), 0.95, 0.66, 4.6 + z))), ...P('#c98a52', 0.9, { grain: 'wood' }) },
    { g: T(latheX([[0, -0.12], [0.5, -0.12], [0.5, 0.12], [0, 0.12]], 24), -0.9, 3.5, 0, 0, PI / 2, 0), ...P('#fff0cf', 0.5, { glow: 0.7 }) },
    { g: join(T(torus(0.5, 0.06, 24, 6), -0.9, 3.5, 0.02), ...[-1, 1].flatMap((q) => [T(box(0.05, 0.32, 0.03, 0.01), -0.9, 3.62, q * 0.14), T(box(0.24, 0.05, 0.03, 0.01), -0.8, 3.48, q * 0.14)]), T(cyl(0.04, 0.6, 6), -0.9, 4.1, 0)), ...P('#4a3a44', 0.6) },
    { g: join(...ivy(2.3, 4.5, -3, 3.2, 7, 3, PI / 2), ...ivy(-1.7, 4.1, -6.5, 1.5, 2.6, 6, PI / 2), ...ivy(-1.7, 4.0, 3.2, 1.3, 2.4, 9, PI / 2), ...bush(1.6, 0.4, 0.4, 0.55, 2, 5), ...bush(1.5, 0.4, 8.6, 0.7, 4, 6), ...bush(0.8, 4.5, -5.4, 0.8, 7, 6), ...ivy(-2.3, 0.3, 5, 4, 4, 12, PI / 2), ...ivy(-2.3, 0.3, -5, 5, 4, 14, PI / 2)), ...LEAF, c: green },
  ] },
  // 草地上冒出來的裂縫石板、三趾大腳印旁邊用得到的碎路面
  slabUp: { lod: true, err: 0.03, parts: [
    { g: join(...[[0, 0.5, 0, 0.5, 0.2, 0.15, 2.4, 1.9], [1.7, 0.35, 0.7, -0.4, 0.9, -0.3, 1.8, 1.5], [-1.6, 0.4, 0.5, 0.35, -0.5, 0.42, 1.9, 1.4], [0.4, 0.3, 1.7, 0.6, 0.1, -0.1, 1.6, 1.2]].map(([x, y, z, a, b, c, w, d]) => T(box(w, 0.34, d, 0.06), x, y, z, a, b, c))), rough: 0.95, grain: 'ruin', c: H('#6f6c7c') },
    { g: join(...bush(0.9, 0.3, -0.4, 0.45, 3, 5), ...bush(-0.8, 0.25, 1.2, 0.4, 6, 4)), ...LEAF, c: green },
  ] },
};

/* ------------------------------------------------------------ 拱門 */
const GX = 13.5;
const gates = {
  // 生鏽的路標門架：牌子歪一邊，吊著還在閃黃燈的紅綠燈
  gateSign: { lod: true, err: 0.07, parts: [
    { g: join(...[-1, 1].flatMap((q) => [T(cyl(0.34, 10.2, 14, 0.03), q * GX, 5.1, 0, 0, 0, q * 0.025), T(cyl(0.62, 0.7, 14, 0.05), q * GX, 0.35, 0)]), ...[8.9, 9.9].map((y) => T(latheX([[0.15, -GX], [0.15, GX]], 8), 0, y, 0.5, 0, 0, -0.018)), ...many(15, (i) => T(cyl(0.06, 1.35, 6, 0.01), (i - 7) * 1.72, 9.4 - (i - 7) * 0.03, 0.5, 0, 0, i % 2 ? 0.85 : -0.85))), rough: 0.7, c: RUST('#7d8f9a') },
    ...[-10.4, 9.6].flatMap((x, k) => [
      { g: T(pad(0.72, 2.0, 0.56, 0.12, 4), x, 7.3, 0, 0, 0, k ? 0.14 : -0.1), ...P('#3a3f48', 0.6) },
      { g: T(cyl(0.05, 1.5, 6), x, 8.7, 0.2), ...P('#3a3f48', 0.6) },
      ...[['#ff6a5a', 0.6], ['#ffc845', 0], ['#58d08a', -0.6]].map(([c, o], i) => ({ g: T(ball(0.22, 12, 8), x - o * (k ? 0.14 : -0.1), 7.3 + o, -0.3, 0, 0, 0, 1, 1, 0.5), c: H(c), rough: 0.3, glow: i === 1 ? 2.6 : 0.2 })),
    ]),
    { g: join(...ivy(-GX + 0.1, 10.1, -0.1, 6.5, 1.9, 2), ...ivy(GX - 0.1, 10.1, -0.1, 7.5, 1.9, 4), ...ivy(-7.6, 9.9, 0.3, 2.3, 3.4, 7), ...ivy(7.3, 9.6, 0.3, 2.0, 3, 9), ...bush(-GX, 0.3, 0.3, 0.9, 1, 6), ...bush(GX, 0.3, 0.3, 0.9, 5, 6)), ...LEAF, c: green },
  ] },
  // 爬滿藤蔓的天橋：欄杆缺一段，藤像簾子一樣垂下來
  gateBridge: { lod: true, err: 0.07, parts: [
    { g: join(...[-1, 1].flatMap((q) => [T(box(1.5, 7.6, 2.3, 0.1), q * (GX + 0.3), 3.8, 0), T(box(2.3, 0.9, 3.4, 0.1), q * (GX + 0.3), 0.4, 0)]), T(box(GX * 2 + 5.5, 1.15, 3.7, 0.1), 0, 8.1, 0)), ...RU, tint: 0, c: H('#c9c2bc') },
    { g: join(...[-1, 1].flatMap((z) => many(26, (i) => { const x = (i - 12.5) * 1.22; return abs(x - 5) < 1.9 && z < 0 ? T(box(0.09, 0.9, 0.09, 0.01), x, 9.0, z * 1.7, 0.7, 0, 0.5) : T(box(0.09, 1.25, 0.09, 0.01), x, 9.25, z * 1.7); })), T(box(GX * 2 + 4, 0.12, 0.14, 0.02), 0, 9.9, 1.7), T(box(17, 0.12, 0.14, 0.02), -7, 9.9, -1.7), T(box(8.4, 0.12, 0.14, 0.02), 11.4, 9.9, -1.7)), rough: 0.7, c: RUST('#6fa0a4') },
    { g: join(...[-12, -9.2, 9.0, 11.8].flatMap((x, i) => ivy(x, 8.8, -2.0, 3.6 + 1.6 * rnd(i, 3), 2.6, i + 3)), ...[-5.5, 0, 5.2].flatMap((x, i) => ivy(x, 9.3, -1.95, 1.0, 3.6, i + 11)), ...[-10, -3, 4, 10.5].flatMap((x, i) => ivy(x, 9.0, 1.95, 3 + 2 * rnd(i, 5), 3, i + 21)), ...bush(-8, 8.9, 0.4, 0.9, 3, 7), ...bush(6, 8.9, 0.6, 0.8, 8, 6), ...bush(-GX - 1, 0.3, -1.4, 1.1, 1, 6), ...bush(GX + 1, 0.3, -1.4, 1.1, 5, 6)), ...LEAF, c: green },
  ] },
};

const homes = {
  ruA: ruin(8.4, 4, 9, { seed: 1 }),
  ruB: ruin(7.2, 3, 9, { seed: 5, gone: 0.22 }),
  ruC: ruin(10, 5, 9.5, { seed: 9, cols: 3, gone: 0.2 }),
  ruD: ruin(9.4, 2, 8, { seed: 14, cols: 3, hole: 0, tree: false, gone: 0.3 }),
  ruTall: ruin(11, 10, 11, { seed: 23, cols: 3, gone: 0.22, tree: false }),
  ruFlat: pancake(),
  ruLean: leaner(),
  ruClock: clock(),
};

export { reach, aim, patchOn, many, ring, rnd, P, INK, rag };
export default { ...zombie, zomStand: stander(), ...creepy, ...monster, ...blocks, ...homes, ...street, ...rail1, ...gates };
