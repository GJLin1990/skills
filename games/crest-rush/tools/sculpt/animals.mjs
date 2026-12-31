// 六隻小動物的雕塑。單位公尺，面向 +Z，左側 +X，坐姿（手往前扶方向盤）。
import { ell, cap, tube, curve, torus, sym, inter, box, noise, hex, mix, smooth, clamp, lerp } from './sdf.mjs';

export const BONES = ['body', 'head', 'earL', 'earR', 'armL', 'armR', 'tail', 'legL', 'legR', 'trunk'];
const LEG = ['legL', 'legR'];
const EAR = ['earL', 'earR'];
const ARM = ['armL', 'armR'];
const C = Object.fromEntries(
  Object.entries({
    tan: '#e8944a', tanD: '#cf7230', cream: '#fff3e2', black: '#25262c', white: '#fdfbf7', pink: '#f6a9ae', nose: '#241d1f',
    green: '#7ecb4a', greenD: '#4fa53a', belly: '#f6f3b8', milk: '#eac39b', milkD: '#cf9c6e', grey: '#99a2b3', greyD: '#5f687b', brown: '#8d5f45', beak: '#2c2624', honey: '#c9905c',
  }).map(([k, v]) => [k, hex(v)]),
);
const pal = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, hex(v)]));
const R = pal({ cap: '#a35a34', capD: '#7d3f24', brown: '#b07c50', brownD: '#6a4227', white: '#fff7ec', cream: '#f6e4c8', spot: '#3b2b26', beak: '#ff9f1c', beakL: '#ffc24a', beakD: '#d9780f', leg: '#e08a5a' });
const P = pal({ white: '#fff6ea', caramel: '#e09a4e', choco: '#6b4632', ear: '#c98a74' });
const G = pal({ grey: '#a7b5cc', light: '#c9d3e4', dark: '#7f8ca6', pink: '#f7b3c0', nail: '#fff1dc' });
/** 毛邊：讓花色交界呈現不規則的毛尖 */
const fuzz = (x, y, z, s = 26, a = 1) => (noise(x * s + 9, y * s + 3, z * s + 5) - 0.5) * a;

const body = (rx, ry, rz, y = 0.22, z = -0.03) => ell(0, y, z, rx, ry, rz);
const arms = (r = 0.066, paw = 0.08, c = null, sh = [0.17, 0.33, 0.04], hand = [0.185, 0.355, 0.315]) => [
  { f: sym(cap(sh, hand, r * 1.12, r)), k: 0.05, bone: ARM, c },
  { f: sym(ell(hand[0], hand[1] - 0.004, hand[2] + 0.02, paw, paw * 0.86, paw)), k: 0.03, bone: ARM, c },
  // 三根圓圓的手指
  ...[-1, 0, 1].map((i) => ({ f: sym(ell(hand[0] + i * paw * 0.5, hand[1] - paw * 0.12 - Math.abs(i) * paw * 0.08, hand[2] + paw * (0.88 - Math.abs(i) * 0.13), paw * 0.32, paw * 0.4, paw * 0.4)), k: 0.007, bone: ARM, c })),
];

/** 坐姿的短腿：腳底朝前，骨頭轉 90 度就變成站姿 */
const legs = (r, foot, c, hip = [0.115, 0.075, 0.03], reach = 0.27, toes = [-1, 0, 1]) => [
  { f: sym(cap(hip, [hip[0] + 0.022, hip[1], reach - 0.02], r * 1.18, r)), k: 0.045, bone: LEG, tag: 'leg', c },
  { f: sym(ell(hip[0] + 0.024, hip[1] + foot[1] * 0.38, reach + 0.012, foot[0], foot[1], foot[2])), k: 0.03, bone: LEG, tag: 'leg', c },
  ...toes.map((i) => ({ f: sym(ell(hip[0] + 0.024 + i * foot[0] * 0.5, hip[1] + foot[1] * (1.12 - Math.abs(i) * 0.14), reach + 0.004, foot[0] * 0.34, foot[1] * 0.36, foot[2] * 0.95)), k: 0.008, bone: LEG, tag: 'leg', c })),
];
/** 肉球：畫在腳底 */
const beans = (x, y, z, n, c, a, foot, hip = [0.115, 0.075]) => {
  if (n[2] < 0.35 || z < 0.27) return c;
  const X = Math.abs(x) - hip[0] - 0.024;
  const Y = y - hip[1] - foot[1] * 0.38;
  let d = Math.hypot(X / 1.25, Y + foot[1] * 0.3) - foot[0] * 0.36;
  for (const q of [-1, -0.34, 0.34, 1]) d = Math.min(d, Math.hypot(X - q * foot[0] * 0.56, (Y - foot[1] * (0.52 - 0.2 * q * q)) / 1.2) - foot[0] * 0.165);
  return mix(c, a, smooth(0.006, -0.004, d) * smooth(0.35, 0.6, n[2]));
};
export const FEET = { shiba: [0.075, 0.088, 0.055], cavy: [0.062, 0.076, 0.048], elephant: [0.092, 0.092, 0.07], bear: [0.094, 0.098, 0.062], cat: [0.07, 0.086, 0.052] };

export const ANIMALS = {
  /* ---------------------------------------------------------------- 柴犬 */
  shiba: {
    prims: [
      { f: body(0.235, 0.27, 0.215), bone: 'body', c: C.tan },
      { f: ell(0, 0.3, 0.1, 0.17, 0.17, 0.13), k: 0.06, bone: 'body', c: C.cream },
      ...arms(0.068, 0.082, C.tan),
      ...legs(0.064, FEET.shiba, C.tan),
      { f: ell(0, 0.69, 0, 0.36, 0.305, 0.31), k: 0.05, bone: 'head', c: C.tan },
      { f: sym(ell(0.19, 0.6, 0.07, 0.205, 0.165, 0.205)), k: 0.09, bone: 'head', c: C.tan },
      { f: ell(0, 0.603, 0.27, 0.135, 0.098, 0.135), k: 0.075, bone: 'head', c: C.cream },
      { f: sym(ell(0.052, 0.588, 0.345, 0.062, 0.05, 0.055)), k: 0.045, bone: 'head', c: C.cream },
      { f: sym(cap([0.198, 0.85, 0.0], [0.268, 1.045, 0.02], 0.132, 0.022, 0.5)), k: 0.05, bone: EAR, c: C.tan },
      { f: sym(cap([0.206, 0.87, 0.085], [0.26, 1.0, 0.07], 0.07, 0.014, 0.5)), k: 0.02, sub: true, c: C.cream },
      { f: ell(0, 0.644, 0.408, 0.046, 0.034, 0.03), k: 0.006, bone: 'head', c: C.nose },
      { f: tube(curve([[0, 0.16, -0.17], [0.02, 0.36, -0.315], [0.05, 0.54, -0.31], [0.075, 0.54, -0.2], [0.08, 0.44, -0.19]], 18), (t) => 0.062 + 0.03 * Math.sin(Math.min(1, t * 1.15) * Math.PI)), k: 0.04, bone: 'tail', c: C.tan },
    ],
    color(x, y, z, n, base, tag) {
      if (tag === 'leg') return beans(x, y, z, n, mix(C.tan, C.cream, smooth(0.16, 0.22, z + fuzz(x, y, z, 30, 0.03))), C.pink, FEET.shiba);
      const ax = Math.abs(x);
      const f = fuzz(x, y, z, 30, 0.035);
      let c = base;
      if (tag === 'ear') return mix(mix(C.tan, C.tanD, 0.35 * smooth(0.95, 1.03, y)), C.cream, smooth(-0.05, 0.4, n[2]) * smooth(1.06, 1.0, y) * smooth(0.84, 0.88, y));
      if (base !== C.nose && tag === 'head' && z > -0.12) {
        // 裏白：兩頰、嘴、下巴是白的，額頭的棕色往下收成一道鼻樑
        const line = 0.6 + 0.115 * smooth(0.06, 0.25, ax) - 0.12 * smooth(0.31, 0.4, ax);
        const w = smooth(0.016, -0.016, y - line + f) * smooth(-0.1, 0.0, z);
        c = mix(c, C.cream, w * (y < 0.9 ? 1 : 0));
        const brow = Math.hypot((ax - 0.112) / 1.25, y - 0.838);
        c = mix(c, C.cream, smooth(0.04, 0.022, brow + f * 0.3) * smooth(0, 0.1, z));
      }
      // 尾巴內側與身體前面是白的，背上深一點
      if (tag === 'tail') return mix(C.tanD, C.cream, smooth(-0.02, 0.04, x - 0.03 + (y > 0.5 ? -0.02 : 0.02) + f));
      if (c === base && base[0] < 0.95) c = mix(c, C.tanD, 0.55 * smooth(0.72, 1.0, y) + 0.4 * smooth(0, -0.25, z));
      return c;
    },
    fur: (x, y, z) => (y < 0.2 && z > 0.2 ? smooth(0.29, 0.25, z) * 0.6 : z > 0.33 && y < 0.72 && y > 0.5 ? 0.25 : y > 0.95 ? 0.5 : 1),
    blush: hex('#f0826a'),
    mouth: 0.552,
    furLen: 0.026,
    pivots: { leg: [0.115, 0.075, 0.05], head: [0, 0.44, -0.02], ear: [0.2, 0.87, -0.01], arm: [0.17, 0.33, 0.04], tail: [0.01, 0.2, -0.22] },
    eyes: { x: 0.15, y: 0.69, rx: 0.046, ry: 0.053 },
  },

  /* ---------------------------------------------------------------- 知更鳥 */
  sparrow: {
    prims: [
      // 冬天蓬蓬的小麻雀：大圓頭、小圓肚
      { f: ell(0, 0.25, -0.025, 0.285, 0.27, 0.265), bone: 'body', c: R.cream },
      { f: ell(0, 0.69, 0, 0.352, 0.305, 0.318), k: 0.07, bone: 'head', c: R.white },
      { f: sym(ell(0.185, 0.605, 0.09, 0.2, 0.165, 0.2)), k: 0.09, bone: 'head', c: R.white },
      { f: ell(0, 0.612, 0.262, 0.09, 0.066, 0.05), k: 0.06, bone: 'head', c: R.white },
      // 頭頂兩根呆毛
      { f: cap([0.0, 0.97, -0.01], [-0.02, 1.075, -0.06], 0.026, 0.008), k: 0.02, bone: 'head', tag: 'tuft', c: R.cap },
      { f: cap([0.01, 0.97, -0.03], [0.045, 1.045, -0.085], 0.022, 0.007), k: 0.02, bone: 'head', tag: 'tuft', c: R.cap },
      // 短短胖胖的小嘴
      { f: (x, y, z) => cap([0, 0.638, 0.3], [0, 0.612, 0.398], 0.044, 0.01)(x * 0.8, y, z), k: 0.006, bone: 'head', tag: 'beak', c: R.beak },
      { f: (x, y, z) => cap([0, 0.606, 0.3], [0, 0.59, 0.36], 0.029, 0.009)(x * 0.8, y, z), k: 0.004, bone: 'head', tag: 'beak2', c: R.beak },
      // 翅膀：扁扁的，尖端分成三片羽毛
      { f: sym(cap([0.235, 0.365, -0.05], [0.195, 0.35, 0.25], 0.105, 0.068, 0.74)), k: 0.04, bone: ARM, tag: 'wing', c: R.brown },
      ...[[0.232, 0.396, 0.335], [0.2, 0.352, 0.352], [0.182, 0.306, 0.33]].map((e) => ({ f: sym(cap([0.202, 0.35, 0.23], e, 0.042, 0.026)), k: 0.009, bone: ARM, tag: 'wing', c: R.brown })),
      // 細細的小鳥腳
      { f: sym(ell(0.115, 0.05, 0.15, 0.08, 0.072, 0.1)), k: 0.05, bone: LEG, tag: 'thigh', c: R.cream },
      { f: sym(cap([0.12, 0.05, 0.2], [0.125, 0.045, 0.31], 0.025, 0.022)), k: 0.015, bone: LEG, tag: 'leg', c: R.leg },
      ...[-0.42, 0, 0.42].map((a) => ({ f: sym(cap([0.125, 0.04, 0.312], [0.125 + Math.sin(a) * 0.1, 0.045 + Math.cos(a) * 0.105, 0.322], 0.024, 0.017)), k: 0.012, bone: LEG, tag: 'leg', c: R.leg })),
      { f: sym(cap([0.125, 0.045, 0.312], [0.125, -0.03, 0.318], 0.022, 0.015)), k: 0.012, bone: LEG, tag: 'leg', c: R.leg },
      // 往上翹的短尾巴
      ...[-0.22, 0, 0.22].map((a) => ({ f: ell(a * 0.22, 0.31 - Math.abs(a) * 0.05, -0.335, 0.042, 0.024, 0.14, [-0.85, a, 0]), k: 0.012, bone: 'tail', c: R.brownD })),
    ],
    color(x, y, z, n, base, tag) {
      const ax = Math.abs(x);
      const f = fuzz(x, y, z, 28, 0.03);
      if (tag === 'beak') return mix(R.beak, R.beakL, smooth(0.6, 0.66, y));
      if (tag === 'beak2') return R.beakD;
      if (tag === 'leg') return R.leg;
      if (tag === 'tuft') return R.cap;
      if (tag === 'tail') return mix(R.brownD, R.brown, 0.4 * smooth(0.3, 0.42, y));
      // 背與翅膀的深色縱紋
      const streak = smooth(0.35, 0.8, Math.sin(ax * 62 + 5 * noise(x * 9, y * 9, z * 9)) * 0.5 + noise(x * 16, y * 7, z * 7));
      if (tag === 'wing') {
        const bar = smooth(0.018, 0.008, Math.abs(z - 0.115 - 0.12 * (y - 0.35))) + smooth(0.014, 0.006, Math.abs(z - 0.19 - 0.12 * (y - 0.35)));
        const c = mix(mix(R.brown, R.brownD, 0.75 * smooth(0.45, 0.75, Math.sin((y - 0.2) * 88) * 0.5 + 0.5) * smooth(0.1, 0.02, z)), R.brownD, smooth(0.2, 0.3, z));
        return mix(c, R.white, Math.min(1, bar) * 0.95);
      }
      if (tag === 'head') {
        // 栗色的帽子從眼睛上緣戴下來，後腦整片包住；白臉頰上一顆黑斑，這是麻雀的記號
        const line = 0.742 - 0.03 * smooth(0.12, 0.3, ax) - 0.055 * smooth(0.075, 0, ax) - 0.36 * smooth(0.06, -0.2, z);
        let c = mix(R.white, mix(R.cap, R.capD, 0.4 * smooth(0.85, 1.0, y)), smooth(-0.014, 0.014, y - line + f));
        c = mix(c, R.spot, smooth(0.058, 0.042, Math.hypot((ax - 0.298) * 1.0, (y - 0.585) * 0.95, (z - 0.2) * 0.7) + f * 0.35));
        return c;
      }
      // 身體：前面奶油白，背後棕色帶條紋
      const back = smooth(0.02, -0.08, z + f * 1.5);
      const c = mix(mix(R.white, R.cream, smooth(0.36, 0.12, y)), mix(R.brown, R.brownD, streak * 0.8), back);
      return tag === 'thigh' ? R.cream : c;
    },
    fur: (x, y, z) => (y < 0.16 && z > 0.18 ? smooth(0.25, 0.2, z) : z < -0.3 && y < 0.5 ? 0.3 : 1),
    furLen: 0.03,
    blush: hex('#ff9c8a'),
    blushK: 0.75,
    blushX: 0.012,
    blushY: 0.098,
    pivots: { leg: [0.12, 0.07, 0.08], head: [0, 0.42, -0.02], ear: [0.2, 0.9, 0], arm: [0.235, 0.365, -0.03], tail: [0, 0.23, -0.26] },
    eyes: { x: 0.152, y: 0.678, rx: 0.045, ry: 0.052 },
  },

  /* -------------------------------------------------------------- 天竺鼠 */
  cavy: {
    prims: [
      { f: ell(0, 0.24, -0.03, 0.285, 0.275, 0.255), bone: 'body', c: P.white },
      ...arms(0.055, 0.064, P.white),
      ...legs(0.052, FEET.cavy, P.white),
      // 馬鈴薯一樣圓的頭，兩頰塞滿食物
      { f: ell(0, 0.65, -0.005, 0.355, 0.295, 0.325), k: 0.1, bone: 'head', c: P.white },
      { f: sym(ell(0.19, 0.575, 0.08, 0.2, 0.165, 0.2)), k: 0.09, bone: 'head', c: P.white },
      { f: ell(0, 0.6, 0.235, 0.14, 0.1, 0.125), k: 0.08, bone: 'head', c: P.white },
      { f: sym(ell(0.045, 0.588, 0.33, 0.062, 0.05, 0.045)), k: 0.045, bone: 'head', c: P.white },
      { f: ell(0, 0.628, 0.372, 0.027, 0.018, 0.018), k: 0.01, bone: 'head', c: C.pink },
      // 花瓣一樣垂著的小耳朵
      { f: sym(ell(0.325, 0.82, -0.02, 0.095, 0.03, 0.075, [0.15, 0.1, -0.55])), k: 0.03, bone: EAR, c: P.ear },
    ],
    color(x, y, z, n, base, tag) {
      const f = fuzz(x, y, z, 22, 0.05);
      if (tag === 'leg') return beans(x, y, z, n, mix(P.white, C.pink, 0.35), C.pink, FEET.cavy);
      if (tag === 'arm') return mix(P.white, C.pink, 0.45 * smooth(0.3, 0.36, z));
      if (tag === 'ear') return mix(x > 0 ? P.caramel : P.choco, C.pink, 0.55 * smooth(0.35, -0.4, n[1]) + 0.2);
      if (base === C.pink) return base;
      let c = P.white;
      if (tag === 'head') {
        // 三色花：左臉焦糖、右臉可可，中間一道白
        const line = 0.05 + 0.055 * smooth(0.74, 0.58, y) + 0.06 * smooth(0.6, 0.5, y) + 0.03 * smooth(0.0, -0.3, z);
        const w = smooth(-0.012, 0.018, Math.abs(x) - line + f) * smooth(0.46, 0.52, y + f);
        c = mix(c, x > 0 ? P.caramel : P.choco, w);
      } else {
        const back = smooth(0.06, -0.05, z + f) * smooth(0.14, 0.2, y + f);
        c = mix(c, y > 0.3 + f ? P.caramel : P.choco, back * (x > -0.1 + f ? 1 : 0.0));
      }
      return c;
    },
    fur: (x, y, z) => (y < 0.2 && z > 0.2 ? smooth(0.29, 0.25, z) * 0.6 : z > 0.34 ? 0.25 : Math.abs(x) > 0.36 && y > 0.74 ? 0.25 : 1),
    furLen: 0.036,
    blush: hex('#f8929c'),
    mouth: 0.566,
    pivots: { leg: [0.115, 0.075, 0.05], head: [0, 0.42, -0.02], ear: [0.27, 0.85, -0.02], arm: [0.17, 0.33, 0.04], tail: [0, 0.18, -0.24] },
    eyes: { x: 0.168, y: 0.688, rx: 0.045, ry: 0.052 },
  },

  /* ---------------------------------------------------------------- 大象 */
  elephant: {
    prims: [
      { f: ell(0, 0.24, -0.03, 0.28, 0.28, 0.25), bone: 'body', c: G.grey },
      { f: ell(0, 0.27, 0.09, 0.2, 0.2, 0.15), k: 0.06, bone: 'body', c: G.light },
      ...arms(0.074, 0.084, G.grey, [0.19, 0.34, 0.04], [0.195, 0.36, 0.31]),
      ...legs(0.08, FEET.elephant, G.grey, [0.135, 0.075, 0.03], 0.28, []),
      { f: ell(0, 0.68, -0.01, 0.335, 0.31, 0.305), k: 0.06, bone: 'head', c: G.grey },
      { f: ell(0, 0.8, 0.07, 0.235, 0.185, 0.215), k: 0.1, bone: 'head', c: G.grey },
      { f: sym(ell(0.17, 0.585, 0.1, 0.18, 0.145, 0.185)), k: 0.09, bone: 'head', c: G.grey },
      // 往上捲的長鼻子
      { f: tube(curve([[0, 0.625, 0.2], [0, 0.6, 0.36], [0, 0.565, 0.47], [0, 0.6, 0.575], [0, 0.69, 0.605], [0, 0.745, 0.575]], 22), (t) => 0.092 - 0.04 * t), k: 0.05, bone: 'trunk', tag: 'trunk', c: G.grey },
      { f: ell(0, 0.763, 0.553, 0.03, 0.022, 0.026, [0.5, 0, 0]), k: 0.012, sub: true, c: G.pink },
      // 大耳朵
      { f: sym(ell(0.49, 0.7, -0.06, 0.235, 0.265, 0.032, [0, -0.3, 0.12])), k: 0.035, bone: EAR, c: G.grey },
      { f: sym(ell(0.5, 0.69, -0.015, 0.165, 0.19, 0.03, [0, -0.3, 0.12])), k: 0.02, sub: true, c: G.pink },
      // 頭頂一小撮胎毛
      ...[[-0.05, 0.03], [0, 0.0], [0.05, 0.03]].map(([a, b]) => ({ f: cap([a * 0.4, 0.96, 0.04], [a * 1.6, 1.055 - b, 0.055], 0.02, 0.006), k: 0.012, bone: 'head', tag: 'tuft', c: G.dark })),
      { f: tube([[0, 0.2, -0.26], [0.02, 0.16, -0.36], [0.03, 0.08, -0.4]], (t) => 0.022 + 0.012 * smooth(0.7, 1, t)), k: 0.02, bone: 'tail', c: G.grey },
    ],
    color(x, y, z, n, base, tag) {
      const ax = Math.abs(x);
      if (tag === 'tuft') return G.dark;
      if (tag === 'trunk' && base !== G.pink) {
        // 鼻子的皺摺
        const t = Math.atan2(y - 0.68, 0.47 - z);
        return mix(G.grey, G.dark, 0.32 * smooth(0.72, 1, Math.cos(t * 15)) * smooth(0.36, 0.42, z));
      }
      if (tag === 'ear') return mix(G.grey, G.pink, smooth(0.35, 0.6, n[2]) * smooth(1.0, 0.86, Math.hypot((ax - 0.51) / 0.2, (y - 0.69) / 0.225)));
      if (tag === 'leg' || tag === 'arm') {
        // 米色的腳趾甲
        const nail = tag === 'leg' ? [-0.045, 0, 0.045].map((d) => Math.hypot(ax - 0.159 - d, (y - 0.165 + Math.abs(d) * 0.35) * 1.1, z - 0.275)) : [9];
        const c = tag === 'leg' ? mix(G.grey, G.light, 0.8 * smooth(0.6, 0.85, n[2]) * smooth(0.26, 0.29, z)) : G.grey;
        return mix(c, G.nail, smooth(0.027, 0.019, Math.min(...nail)));
      }
      return base === G.light ? G.light : mix(G.grey, G.dark, 0.22 * smooth(0.0, -0.3, z));
    },
    fur: () => 0.25,
    furLen: 0,
    tris: 20000,
    lo: [-0.86, -0.08, -0.6],
    hi: [0.86, 1.14, 0.76],
    blush: hex('#f59aa8'),
    mouth: 0.5,
    pivots: { leg: [0.135, 0.075, 0.05], head: [0, 0.43, -0.02], ear: [0.29, 0.73, -0.05], arm: [0.19, 0.34, 0.04], tail: [0, 0.2, -0.25], trunk: [0, 0.615, 0.27] },
    eyes: { x: 0.172, y: 0.7, rx: 0.044, ry: 0.052 },
  },

  /* ------------------------------------------------------------ 台灣黑熊 */
  bear: {
    prims: [
      { f: body(0.28, 0.29, 0.25, 0.22), bone: 'body', c: C.black },
      ...arms(0.082, 0.1, C.black, [0.2, 0.35, 0.03], [0.2, 0.375, 0.31]),
      ...legs(0.082, FEET.bear, C.black, [0.14, 0.075, 0.03], 0.29),
      { f: ell(0, 0.7, -0.005, 0.37, 0.315, 0.32), k: 0.06, bone: 'head', c: C.black },
      // 台灣黑熊兩頰的蓬毛
      { f: sym(ell(0.235, 0.61, 0.0, 0.19, 0.18, 0.18)), k: 0.09, bone: 'head', c: C.black },
      { f: ell(0, 0.615, 0.26, 0.142, 0.108, 0.14), k: 0.06, bone: 'head', c: C.honey },
      { f: ell(0, 0.665, 0.395, 0.05, 0.036, 0.03), k: 0.006, bone: 'head', c: C.nose },
      { f: sym(ell(0.265, 0.965, -0.02, 0.112, 0.112, 0.062)), k: 0.035, bone: EAR, c: C.black },
      { f: sym(ell(0.265, 0.965, 0.052, 0.064, 0.064, 0.034)), k: 0.02, sub: true, c: C.brown },
      { f: ell(0, 0.17, -0.28, 0.07, 0.07, 0.06), k: 0.03, bone: 'tail', c: C.black },
    ],
    color(x, y, z, n, base, tag) {
      if (tag === 'leg') return beans(x, y, z, n, C.black, hex('#9a6a4c'), FEET.bear, [0.14, 0.075]);
      const ax = Math.abs(x);
      const f = fuzz(x, y, z, 30, 0.02);
      let c = base;
      if (tag === 'ear') return mix(C.black, C.brown, 0.8 * smooth(0.6, 0.85, n[2]));
      if (tag === 'body' && z > 0.02) {
        // 胸前的 V
        const line = 0.235 + ax * 0.86;
        c = mix(c, C.cream, smooth(0.014, -0.01, Math.abs(y - line) - 0.036 + f) * smooth(0.235, 0.2, ax));
      }
      if (tag === 'head' && y < 0.56 && z > 0.18) c = mix(c, C.cream, smooth(0.02, -0.02, Math.hypot(ax * 0.8, y - 0.5) - 0.06 + f));
      if (tag === 'head' && y > 0.8 && z > 0.1) {
        const brow = Math.hypot((ax - 0.115) / 1.3, y - 0.845);
        c = mix(c, C.honey, 0.9 * smooth(0.032, 0.016, brow + f * 0.3));
      }
      return c;
    },
    fur: (x, y, z) => (y < 0.21 && z > 0.2 ? smooth(0.31, 0.27, z) * 0.6 : z > 0.3 && y > 0.55 ? 0.25 : y > 0.92 ? 0.6 : 1),
    blush: hex('#a85a3a'),
    blushK: 0.4,
    mouth: 0.57,
    furLen: 0.032,
    pivots: { leg: [0.14, 0.085, 0.05], head: [0, 0.45, -0.02], ear: [0.25, 0.9, -0.02], arm: [0.2, 0.34, 0.03], tail: [0, 0.18, -0.24] },
    eyes: { x: 0.152, y: 0.71, rx: 0.04, ry: 0.046 },
  },

  /* ---------------------------------------------------------------- 貓咪 */
  cat: {
    prims: [
      { f: body(0.22, 0.26, 0.2, 0.21), bone: 'body', c: C.grey },
      { f: ell(0, 0.3, 0.09, 0.15, 0.17, 0.12), k: 0.05, bone: 'body', c: C.white },
      ...arms(0.06, 0.074, C.grey),
      ...legs(0.058, FEET.cat, C.grey),
      { f: ell(0, 0.68, 0, 0.36, 0.285, 0.3), k: 0.05, bone: 'head', c: C.grey },
      { f: sym(ell(0.185, 0.605, 0.07, 0.19, 0.15, 0.19)), k: 0.08, bone: 'head', c: C.grey },
      { f: sym(ell(0.05, 0.6, 0.285, 0.068, 0.052, 0.055)), k: 0.045, bone: 'head', c: C.white },
      { f: ell(0, 0.632, 0.342, 0.026, 0.018, 0.018), k: 0.01, bone: 'head', c: C.pink },
      { f: sym(cap([0.198, 0.84, 0.0], [0.288, 1.055, 0.015], 0.14, 0.014, 0.45)), k: 0.04, bone: EAR, c: C.grey },
      { f: sym(cap([0.206, 0.86, 0.08], [0.276, 1.005, 0.062], 0.078, 0.01, 0.45)), k: 0.018, sub: true, c: C.pink },
      { f: tube(curve([[0, 0.12, -0.18], [0.02, 0.16, -0.36], [0.03, 0.42, -0.42], [-0.03, 0.66, -0.36], [-0.12, 0.8, -0.42]], 20), (t) => 0.052 + 0.012 * t), k: 0.035, bone: 'tail', c: C.grey },
    ],
    color(x, y, z, n, base, tag) {
      if (tag === 'leg') return beans(x, y, z, n, mix(C.grey, C.white, smooth(0.16, 0.2, z + fuzz(x, y, z, 26, 0.03))), C.pink, FEET.cat);
      const ax = Math.abs(x);
      const f = fuzz(x, y, z, 26, 0.03);
      let c = base;
      if (tag === 'ear') return mix(C.grey, C.pink, 0.9 * smooth(0.5, 0.78, n[2]) * smooth(1.06, 0.99, y));
      const grey = base[0] < 0.75 && base[0] > 0.5;
      if (grey || (y > 0.42 && z > 0.1 && base !== C.pink && base !== C.white)) {
        let s = 0;
        // 額頭的 M、頭頂直紋、臉頰橫紋、背上橫紋、尾巴環紋
        if (tag === 'head' && y > 0.76 && z > -0.3) s = Math.max(s, smooth(0.35, 0.7, Math.cos(ax * 62)) * smooth(0.76, 0.82, y + f) * smooth(0.2, 0.13, ax));
        if (y > 0.5 && y < 0.78 && ax > 0.24) s = Math.max(s, smooth(0.3, 0.75, Math.cos((y - 0.02 + (0.33 - z) * 0.18) * 70)) * smooth(0.24, 0.3, ax));
        if (z < -0.2 && y > 0.45 && y < 1 && ax < 0.24) s = Math.max(s, smooth(0.2, 0.7, Math.cos(ax * 50)) * 0.9);
        if (y < 0.46 && z < 0.02 && z > -0.26) s = Math.max(s, smooth(0.2, 0.7, Math.cos(y * 62)));
        if (z < -0.28 || (z < -0.3 && y < 0.5)) s = Math.max(s, y > 0.1 && z < -0.3 ? smooth(0.0, 0.5, Math.cos((y * 0.9 - z * 0.5) * 48)) : 0);
        c = mix(c, C.greyD, s * 0.85);
        if (tag === 'tail') c = mix(c, C.white, smooth(0.7, 0.74, y + f));
      }
      if (tag === 'head' && z > 0.12 && base !== C.pink) {
        const w = smooth(0.02, -0.02, Math.hypot(ax * 0.72, (y - 0.56) * 1.0) - 0.115 + f);
        const blaze = smooth(0.012, -0.012, ax - 0.018 - 0.05 * smooth(0.8, 0.66, y) + f * 0.4) * smooth(0.82, 0.76, y) * smooth(0.6, 0.64, y);
        if (!(ax < 0.034 && Math.abs(y - 0.632) < 0.022)) c = mix(c, C.white, Math.max(w, blaze));
      }
      if (tag === 'arm') c = mix(c, C.white, smooth(0.23, 0.29, z + f)); // 白手套
      return c;
    },
    fur: (x, y, z) => (y < 0.2 && z > 0.2 ? smooth(0.29, 0.25, z) * 0.6 : z > 0.3 ? 0.3 : y > 0.93 ? 0.45 : 1),
    blush: hex('#f0a0ac'),
    mouth: 0.576,
    furLen: 0.024,
    pivots: { leg: [0.115, 0.075, 0.05], head: [0, 0.43, -0.02], ear: [0.2, 0.86, -0.01], arm: [0.17, 0.33, 0.04], tail: [0.01, 0.14, -0.2] },
    eyes: { x: 0.15, y: 0.69, rx: 0.05, ry: 0.056 },
  },
};
export { inter, box, torus, clamp, lerp };
