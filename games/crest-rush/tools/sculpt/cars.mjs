// 六台主題賽車。地面 y = 0，車頭 +Z，左側 +X。
// f = 雕塑（圓潤、一體成形），g = 硬表面（銳利、有零件感）。
import { ell, cap, box as sbox, torus as storus, cyl as scyl, tube as stube, curve, sym, minus, combine, noise, hex, mix, smooth, clamp } from './sdf.mjs';
import { T, S, join, lathe, latheZ, latheB, latheX, cyl, ball, pill, torus, box, pad, ext, tube, helix, sheet, decal, band, trim, scatter, oval, puffStar, poly, heart, rrect, pawPrint, boneShape, fishShape, round } from './hard.mjs';

const { abs, hypot, atan2, sin, cos, PI, max, min, floor, sqrt } = Math;
const H = hex;
const u = (...prims) => combine(prims.map((p) => (typeof p === 'function' ? { f: p } : p)));
const at = (f, lo, hi, o) => ({ f, lo, hi, ...o });
const rnd = (i, k = 0) => { const s = sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - floor(s); };
const rotZ = (f, a, px = 0, py = 0) => { const [c, s] = [cos(a), sin(a)]; return (x, y, z) => f(px + (x - px) * c + (y - py) * s, py - (x - px) * s + (y - py) * c, z); };
const rotX = (f, a, py = 0, pz = 0) => { const [c, s] = [cos(a), sin(a)]; return (x, y, z) => f(x, py + c * (y - py) + s * (z - pz), pz - s * (y - py) + c * (z - pz)); };

/* ------------------------------------------------------------------ 材質 */
const DARK = H('#26282f');
const CREAM = H('#fff3df');
const WHITE = H('#fffaf4');
const GOLD = H('#ffc843');
const RED = H('#ff3b30');
const chrome = { c: H('#d9dee6'), rough: 0.14, metal: 0.92 };
const steel = { c: H('#aab1bc'), rough: 0.32, metal: 0.85 };
const brass = { c: H('#f2b93c'), rough: 0.2, metal: 0.7 };
const rubber = { c: H('#2d2f36'), rough: 0.86 };
const black = { c: H('#1c1d22'), rough: 0.6 };
const leather = (c) => ({ c, rough: 0.52 });
const paint = (c, rough = 0.18) => ({ c, rough });

/* ------------------------------------------------------------------ 共用零件 */
const down = (x, z, y = 2) => [[x, y, z], [0, -1, 0]];
const side = (s, y, z) => [[s * 2, y, z], [-s, 0, 0]];
const front = (x, y) => [[x, y, 2.4], [0, 0, -1]];
const back = (x, y) => [[x, y, -2.4], [0, 0, 1]];

/** 圓車燈：鍍鉻燈框、反光碗、帶紋路的玻璃 */
const lamp = (x, y, z, r, o = {}) => {
  const { c = H('#fff0b8'), edge = H('#e9b65a'), glow = 1.5, ry = 0, rx = 0, shell = null, rim = chrome, rear = false } = o;
  const Z = rear ? latheB : latheZ;
  const put = (g) => S(T(g, x, y, z, rx, ry, 0));
  return [
    shell && { g: put(Z([[0, -r * 1.25], [r * 0.5, -r * 1.12], [r * 0.9, -r * 0.6], [r * 1.02, 0]], 26)), ...paint(shell) },
    { g: put(Z([[r * 0.98, -r * 0.16], [r * 1.16, -r * 0.08], [r * 1.2, r * 0.08], [r * 1.12, r * 0.22], [r * 0.98, r * 0.24], [r * 0.9, r * 0.12]], 30, 0.9)), ...rim },
    { g: put(Z([[r * 0.93, r * 0.12], [r * 0.86, r * 0.26], [r * 0.7, r * 0.38], [r * 0.5, r * 0.46], [r * 0.26, r * 0.51], [0, r * 0.53]], 30, 1.2)), c: (a, b, q) => { const d = hypot(abs(a) - x, b - y) / r; return mix(mix(H('#ffffff'), c, smooth(0.1, 0.5, d)), edge, smooth(0.55, 0.95, d) * 0.9); }, glow, rough: 0.08 },
    { g: put(T(torus(r * 0.56, r * 0.035, 26, 6), 0, 0, (rear ? -1 : 1) * r * 0.42)), c: edge, rough: 0.1, glow: glow * 0.4 },
  ].filter(Boolean);
};
const tail = (x, y, z, r, o = {}) => lamp(x, y, z, r, { c: H('#ff5a48'), edge: H('#c3121c'), glow: 1.2, rear: true, ...o });
/** 排氣管：雙層管口、固定束環 */
const pipes = (x, y, z, r = 0.07, m = chrome, len = 0.4) => [
  { g: S(T(latheB([[r * 0.8, -len], [r * 0.84, -len * 0.4], [r, -len * 0.18], [r * 1.12, 0], [r * 1.08, 0.012], [r * 0.9, 0.006], [r * 0.82, -len * 0.2], [0, -len * 0.24]], 24), x, y, z, 0.08)), ...m },
  { g: S(T(latheZ([[0, 0], [r * 0.86, 0]], 20), x, y, z + r * 0.7, 0.08, PI)), ...black },
  { g: S(T(torus(r * 1.0, r * 0.13, 22, 7), x, y, z + r * 1.9, 0.08)), ...steel },
];
/** 後視鏡 */
const mirror = (x, y, z, c, s = 1) => [
  { g: S(tube([[x, y, z], [x + 0.07 * s, y + 0.07 * s, z], [x + 0.13 * s, y + 0.12 * s, z - 0.01]], 0.011, 10, 6)), ...chrome },
  { g: S(T(latheB([[0, -0.05], [0.05, -0.038], [0.07, -0.004], [0.071, 0.014], [0.06, 0.018]], 24), x + 0.16 * s, y + 0.15 * s, z, 0.05, 0.15, 0, s, s * 0.8, s)), ...paint(c) },
  { g: S(T(latheB([[0.06, 0.016], [0, 0.017]], 22), x + 0.16 * s, y + 0.15 * s, z, 0.05, 0.15, 0, s, s * 0.8, s)), c: H('#cfe6f5'), rough: 0.05, metal: 0.95 },
];
/** 座椅：拉扣皮墊 */
const seat = (y, z, c, w = 0.56, h = 0.34, stitch = CREAM) => {
  const g = [];
  for (let i = -1; i <= 1; i++) g.push(T(pad(w / 3 + 0.012, h, 0.12, 0.05, 4), (i * w) / 3, y + h / 2, z, -0.14));
  return [
    { g: join(g), ...leather(c) },
    { g: tube([[-w / 2 - 0.02, y + 0.02, z - 0.03], [-w / 2 - 0.02, y + h - 0.02, z - 0.075], [-w / 2 + 0.07, y + h + 0.035, z - 0.08], [w / 2 - 0.07, y + h + 0.035, z - 0.08], [w / 2 + 0.02, y + h - 0.02, z - 0.075], [w / 2 + 0.02, y + 0.02, z - 0.03]], 0.022, 44, 8), ...leather(stitch) },
  ];
};
/** 儀表板：兩個指針錶 */
const gauges = (y, z, c, tilt = -0.5) => {
  const parts = [{ g: T(pad(0.42, 0.13, 0.09, 0.04, 4), 0, y, z, tilt), ...leather(c) }];
  for (const s of [-1, 1]) {
    const P = (g) => T(T(g, s * 0.085, 0, 0, 0, PI), 0, y + 0.004, z - 0.045, tilt);
    parts.push({ g: P(latheZ([[0.05, 0], [0.058, 0.006], [0.056, 0.016], [0.047, 0.014]], 24)), ...chrome });
    parts.push({ g: P(latheZ([[0.047, 0.006], [0, 0.007]], 24)), c: H('#fffdf4'), rough: 0.4, glow: 0.15 });
    parts.push({ g: P(join(...Array.from({ length: 9 }, (_, i) => { const a = -0.7 + (i / 8) * (PI + 1.4); return T(box(0.0035, 0.009, 0.002, 0.0005), cos(a) * 0.039, sin(a) * 0.039, 0.0085, 0, 0, a + PI / 2); }))), ...black });
    parts.push({ g: P(T(box(0.005, 0.042, 0.003, 0.001), 0.011, 0.009, 0.012, 0, 0, -0.9)), c: RED, rough: 0.4 });
  }
  return parts;
};
/** 底盤：大樑、橫樑、懸吊臂、避震彈簧 */
const chassis = (zf, zr, w, wheel, c = H('#3a3d46'), y = 0.27) => {
  const g = [];
  for (const s of [-1, 1]) g.push(T(box(0.07, 0.08, zf - zr + 0.5, 0.015), s * 0.26, y, (zf + zr) / 2));
  for (const z of [zf, zr, (zf + zr) / 2]) g.push(T(box(0.6, 0.05, 0.08, 0.012), 0, y, z));
  const arms = [];
  const spr = [];
  const rod = [];
  for (const [z, R] of [[zf, wheel.r], [zr, wheel.rr]]) {
    const o = wheel.x - 0.12;
    arms.push(S(tube([[0.24, y - 0.02, z + 0.13], [o, R - 0.05, z]], 0.02, 6, 7)), S(tube([[0.24, y - 0.02, z - 0.13], [o, R - 0.05, z]], 0.02, 6, 7)), S(T(cyl(0.05, 0.16, 16), o + 0.04, R, z, 0, 0, PI / 2)));
    const a = [0.3, y + 0.2, z];
    const b = [o - 0.08, R - 0.03, z];
    const l = hypot(b[0] - a[0], b[1] - a[1]);
    const t = atan2(a[0] - b[0], a[1] - b[1]);
    spr.push(S(T(helix(0.042, l * 0.62, 5, 0.0105, 48), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, 0, 0, -t)));
    rod.push(S(tube([a, b], 0.017, 4, 8)));
  }
  return [{ g: join(g), c, rough: 0.55, metal: 0.3 }, { g: join(arms), ...steel }, { g: join(rod), ...chrome }, { g: join(spr), c: H('#ffcf3f'), rough: 0.3, far: false }];
};
/** 螺絲 */
const bolts = (pts, r = 0.014, m = chrome) => ({ g: join(...pts.map(([x, y, z, rx = 0, ry = 0]) => T(latheZ([[r, 0], [r, r * 0.5], [r * 0.7, r * 0.85], [0, r * 0.95]], 8, 0.5), x, y, z, rx, ry))), ...m });

/* ------------------------------------------------------------------ 輪子 */
/** 輪胎有胎肩、胎溝、一塊塊胎紋；輪框有深唇、螺帽、煞車碟。deco(R) 傳回輪框造型零件（面向 +X 外側） */
function wheel(R, w, { band: bc = null, lip = chrome, face = WHITE, tread = 22, block = 1, deco = () => [], nuts = 5, tyre = rubber, wall = 0.8 } = {}) {
  const r = R * 0.62;
  const o = w / 2;
  const P = [];
  const prof = [[r, -o * 0.78], [r * 1.04, -o * 0.94], [R * 0.78, -o], [R * 0.88, -o * 0.985], [R * 0.945, -o * 0.86], [R * 0.962, -o * 0.66], [R * 0.962, -o * 0.34], [R * 0.93, -o * 0.3], [R * 0.93, -o * 0.22], [R * 0.965, -o * 0.18]];
  P.push({ g: latheX([...prof, ...prof.map(([a, b]) => [a, -b]).reverse()], 44, 0.75), ...tyre });
  const blocks = [];
  const bw = o * 0.4;
  for (let i = 0; i < tread; i++)
    for (const [x, off, len] of [[-o * 0.56, 0, 1], [o * 0.56, 0, 1], [0, 0.5, 0.62]]) {
      const a = ((i + off) / tread) * 2 * PI;
      const d = ((2 * PI * R) / tread) * 0.62;
      blocks.push(T(T(box(bw * (len < 1 ? 0.8 : 1.15), R * 0.05 * block, d * (len < 1 ? 0.8 : 1), 0.006), x, R * (0.972 + 0.012 * block), 0, 0, len < 1 ? 0.5 : 0, x ? -Math.sign(x) * 0.14 : 0), 0, 0, 0, a));
    }
  P.push({ g: join(blocks), ...tyre, c: tyre.c.map((v) => v * 1.12), far: false });
  if (bc) P.push({ g: S(latheX([[R * (wall + 0.012), o * 0.96], [R * wall, o * 1.03], [R * 0.71, o * 1.03], [R * 0.665, o * 0.94]], 48)), c: bc, rough: 0.55 });
  // 輪框
  P.push({ g: S(latheX([[r * 1.03, o * 0.5], [r * 1.05, o * 0.9], [r * 1.0, o * 0.99], [r * 0.93, o * 0.94], [r * 0.9, o * 0.62]], 40, 0.7)), ...lip });
  P.push({ g: S(latheX([[r * 0.92, o * 0.44], [r * 0.88, o * 0.5], [r * 0.3, o * 0.6], [0, o * 0.62]], 36, 0.7)), c: face, rough: 0.3 });
  if (nuts) {
    const g = [];
    for (let i = 0; i < nuts; i++) { const a = ((i + 0.5) / nuts) * 2 * PI; g.push(T(latheX([[r * 0.075, 0], [r * 0.075, r * 0.07], [r * 0.05, r * 0.1], [0, r * 0.11]], 6, 0.4), o * 0.58, cos(a) * r * 0.36, sin(a) * r * 0.36)); }
    P.push({ g: S(join(g)), ...chrome });
  }
  P.push(...deco(r, o).map((d) => ({ ...d, g: S(d.g) })));
  // 氣嘴
  P.push({ g: S(T(cyl(r * 0.03, r * 0.2, 8, 0.002), o * 0.66, r * 0.8 * cos(0.4), r * 0.8 * sin(0.4), 0, 0, -PI / 2)), ...brass, far: false });
  return { parts: P, lod: 1000 };
}
/** 把正面朝 +Z 的零件轉成朝 +X，擺在輪框上半徑 d、角度 a 的地方 */
const onRim = (g, x, d = 0, a = 0) => T(T(g, 0, d, 0), x, 0, 0, 0, PI / 2, a);
const spin = (n, f) => join(...Array.from({ length: n }, (_, i) => f((i / n) * 2 * PI, i)));

/* ============================================================ 柴犬：漢堡小貨卡 */
const R1 = H('#e5382a');
const cockpit = sbox(0, 0.98, -0.155, 0.385, 0.52, 0.475, 0.14);
/** 老爺車的掃尾擋泥板：沿著側面曲線走，橫切面是圓背往外捲。path = [z, y] */
const fender = (path, xi, xo, c) => {
  const P = curve(path.map(([z, y]) => [0, y, z]), 60);
  const at = (t) => { const f = clamp(t) * (P.length - 1); const i = min(P.length - 2, floor(f)); return P[i].map((v, k) => mix([v], [P[i + 1][k]], f - i)[0]); };
  const S3 = (a, b, drop = 0) => {
    const p = at(b);
    const [q0, q1] = [at(b - 0.012), at(b + 0.012)];
    const l = hypot(q1[1] - q0[1], q1[2] - q0[2]) || 1;
    const n = [-(q1[2] - q0[2]) / l, (q1[1] - q0[1]) / l]; // 車輪外側方向（y, z）
    const e = sin(PI * clamp(0.1 + b * 0.8)) ** 0.35;
    const X = mix([xi], [xi + (xo - xi) * (0.8 + 0.2 * e)], sin((a * PI) / 2) ** 1.15)[0];
    const h = 0.05 * sin(clamp(a / 0.62) * PI * 0.5) - 0.1 * smooth(0.52, 1, a) ** 1.6 - drop;
    return [X, p[1] + n[0] * h, p[2] + n[1] * h];
  };
  return [
    { g: S(sheet((a, b) => S3(a, b), 16, 46, 0.018)), ...paint(c, 0.16) },
    { g: S(tube(Array.from({ length: 34 }, (_, i) => S3(1, i / 33)), 0.0125, 70, 8)), ...chrome },
    { g: S(tube(Array.from({ length: 34 }, (_, i) => S3(0.62, i / 33, -0.012)), 0.006, 60, 6)), ...paint(CREAM, 0.25) },
  ];
};
const truckBase = u(
  sbox(0, 0.52, -0.14, 0.47, 0.24, 0.58, 0.09),
  { f: ell(0, 0.5, 0.62, 0.4, 0.26, 0.52), k: 0.12 },
  { f: sbox(0, 0.42, 0.72, 0.36, 0.16, 0.38, 0.1), k: 0.1 },
  { f: cap([0, 0.72, 0.36], [0, 0.6, 1.02], 0.05, 0.03), k: 0.12 },
  { f: sbox(0, 0.39, -1.05, 0.44, 0.085, 0.46, 0.06), k: 0.05 },
);
const truck = (x, y, z) => max(truckBase(x, y, z), -cockpit(x, y, z), 0.2 - y);
const WOOD = [H('#e7b679'), H('#dca566'), H('#efc48b'), H('#d59a58')];
/** 漢堡 */
const BX = 0.165;
const BZ = -1.2;
const BY = 0.58;
const bunTop = (x, y, z) => { const r = hypot(x - BX, z - BZ); const Y = y - (BY + 0.225); return max(ell(0, 0, 0, 0.27, 0.205, 0.27)(r, Y, 0), 0.02 - Y) - 0.018; };
const bunBot = (x, y, z) => { const r = hypot(x - BX, z - BZ); return hypot(max(r - 0.215, 0), max(abs(y - BY - 0.045) - 0.016, 0)) - 0.034; };
const patty = (x, y, z) => { const r = hypot(x - BX, z - BZ); return hypot(max(r - 0.235, 0), max(abs(y - BY - 0.115) - 0.012, 0)) - 0.03 - 0.012 * noise(x * 26, y * 26, z * 26); };
const MT = [-0.225, 0.82, -0.975];
const mz = (f) => rotX(rotZ(f, 0.42, MT[0], MT[1]), -0.18, MT[1], MT[2]);
const meat = mz((x, y, z) => { const t = (y - MT[1]) / 0.27; const w = 0.205 + 0.018 * cos(t * 5.2) - 0.035 * t * t; return ell(MT[0], MT[1], MT[2], w, 0.27, w)(x, y, z) + 0.006 * cos(atan2(x - MT[0], z - MT[2]) * 5 + t * 6) * (1 - t * t); });
const bone = mz(u(cap([MT[0], MT[1] - 0.3, MT[2]], [MT[0], MT[1] + 0.38, MT[2]], 0.043), { f: (x, y, z) => ell(0.044, 0.41, 0, 0.06, 0.058, 0.052)(abs(x - MT[0]), y - MT[1], z - MT[2]), k: 0.022 }));
const burgerParts = [
  at(bunBot, [BX - 0.29, 0.5, BZ - 0.29], [BX + 0.29, 0.72, BZ + 0.29], { c: (x, y) => mix(H('#d88f42'), H('#f3bd74'), smooth(BY + 0.05, BY + 0.085, y)), rough: 0.55, tris: 700, cell: 0.012 }),
  at(patty, [BX - 0.31, 0.6, BZ - 0.31], [BX + 0.31, 0.78, BZ + 0.31], { c: (x, y, z) => mix(H('#5b2f1a'), H('#8f5230'), smooth(0.25, 0.75, noise(x * 26, y * 26, z * 26))), rough: 0.62, tris: 1500, cell: 0.011 }),
  // 起司：四個角軟軟垂下來
  { g: sheet((a, b) => { const [p, q] = [(a - 0.5) * 0.47, (b - 0.5) * 0.47]; const r = hypot(p, q); const c = max(0, r - 0.225); return [BX + (p * 0.82 + q * 0.57) * (1 - c * 0.5), BY + 0.166 - c * 0.95 + 0.004 * sin(a * 9), BZ + (q * 0.82 - p * 0.57) * (1 - c * 0.5)]; }, 18, 18, 0.014), c: H('#ffc02b'), rough: 0.3 },
  ...[[-0.07, 0.03, 0.05], [0.075, -0.02, 0], [0.0, -0.08, 0.02]].map(([x, z, t]) => ({ g: T(lathe([[0, -0.011], [0.145, -0.011], [0.153, 0], [0.145, 0.011], [0, 0.011]], 30, 0.7), BX + x, BY + 0.186 + t * 0.12, BZ + z, 0, 0, t), c: (a, b, q) => mix(H('#ff6a4c'), H('#e22d22'), smooth(0.11, 0.14, hypot(a - BX - x, q - BZ - z))), rough: 0.18 })),
  // 生菜：荷葉邊
  { g: sheet((a, b) => { const A = a * 2 * PI; const r = 0.06 + 0.225 * b; const k = b ** 3; return [BX + cos(A) * (r + 0.012 * k * cos(A * 13)), BY + 0.214 + k * (0.026 * sin(A * 13) + 0.012 * sin(A * 5 + 1) - 0.014), BZ + sin(A) * (r + 0.012 * k * cos(A * 13))]; }, 130, 7, 0.006), c: (x, y, z) => mix(H('#cdea86'), H('#5fb232'), smooth(0.12, 0.27, hypot(x - BX, z - BZ))), rough: 0.48 },
  at(bunTop, [BX - 0.31, 0.78, BZ - 0.31], [BX + 0.31, 1.06, BZ + 0.31], { c: (x, y) => mix(H('#f3bd74'), mix(H('#e39a48'), H('#cf7f31'), smooth(0.9, 1.03, y)), smooth(BY + 0.235, BY + 0.27, y)), rough: 0.26, tris: 1300, cell: 0.012 }),
  { g: scatter(bunTop, Array.from({ length: 44 }, (_, i) => { const a = i * 2.39996; const r = 0.235 * sqrt((i + 0.6) / 44); return down(BX + cos(a) * r, BZ + sin(a) * r); }), T(ball(1, 8, 6), 0, 0, 0, 0, 0, 0, 0.009, 0.006, 0.015), 0.002, (i) => i * 1.7), c: H('#fff1cd'), rough: 0.4 },
  // 小旗子
  { g: tube([[BX, 1.02, BZ], [BX, 1.33, BZ]], 0.008, 4, 6), c: WOOD[0], rough: 0.6 },
  { g: T(ball(0.017, 10, 8), BX, 1.335, BZ), c: GOLD, rough: 0.25 },
  { g: sheet((a, b) => [BX + 0.006 + 0.004 * sin(a * 7), 1.315 - 0.13 * b, BZ - 0.006 - a * 0.19 * (1 - 0.0 * b)].map((v, k) => (k === 0 ? v + 0.016 * sin(a * 6.5) * a : k === 1 ? v - 0.012 * a : v)), 14, 6, 0.004), c: CREAM, rough: 0.7 },
  ...[1, -1].flatMap((s) => pawPrint(0.42).map((o) => ({ g: T(ext(o, 0.003, 0.001, [], 1), BX + 0.006 + s * 0.011 + 0.006, 1.248, BZ - 0.096, 0, (s * PI) / 2), c: R1, rough: 0.6 }))),
];
const meatParts = [
  at(meat, [-0.56, 0.48, -1.32], [0.06, 1.14, -0.64], { c: (x, y, z) => { const v = (x - MT[0]) * -0.408 + (y - MT[1]) * 0.913; const s = 0.5 + 0.5 * cos(v * 52 + 2.2 * noise(x * 7, y * 7, z * 7)); return mix(mix(H('#8f3f1e'), H('#d47a40'), smooth(0.3, 0.85, s)), H('#f0b27a'), smooth(0.2, 0.27, abs(v)) * 0.55); }, rough: 0.2, tris: 2600, cell: 0.011 }),
  at(bone, [-0.66, 0.44, -1.2], [0.1, 1.36, -0.74], { c: H('#fff4df'), rough: 0.32, tris: 1300, cell: 0.011 }),
];
const planks = () => {
  const l = [];
  const [x0, z0, z1, y0] = [0.45, -0.755, -1.505, 0.5];
  let i = 0;
  const add = (g) => l.push({ g, c: WOOD[i++ % 4], rough: 0.62 });
  for (let k = -3; k <= 3; k++) add(T(box(0.12, 0.03, 0.72, 0.008), k * 0.127, y0, (z0 + z1) / 2));
  for (let r = 0; r < 2; r++) {
    for (const s of [-1, 1]) add(T(box(0.034, 0.095, 0.77, 0.01), s * x0, y0 + 0.075 + r * 0.108, (z0 + z1) / 2));
    add(T(box(0.9, 0.095, 0.034, 0.01), 0, y0 + 0.075 + r * 0.108, z1 - 0.005));
    add(T(box(0.9, 0.095, 0.034, 0.01), 0, y0 + 0.075 + r * 0.108, z0));
  }
  // 立柱與鐵角
  for (const s of [-1, 1]) for (const z of [z0, (z0 + z1) / 2, z1]) add(T(box(0.05, 0.27, 0.05, 0.012), s * (x0 + 0.03), y0 + 0.11, z));
  const iron = [];
  const nut = [];
  for (const s of [-1, 1]) {
    for (const y of [0.578, 0.686]) {
      iron.push(T(box(0.17, 0.034, 0.012, 0.004), s * 0.385, y, z1 - 0.027), T(box(0.012, 0.034, 0.17, 0.004), s * (x0 + 0.06), y, z1 + 0.06));
      nut.push([s * 0.33, y, z1 - 0.033, 0, PI], [s * 0.41, y, z1 - 0.033, 0, PI], [s * (x0 + 0.066), y, z1 + 0.11, 0, (s * PI) / 2]);
    }
  }
  l.push({ g: join(iron), c: H('#3b3d46'), rough: 0.4, metal: 0.6 }, bolts(nut, 0.011));
  return l;
};
const shiba = {
  lod: 6500,
  lo: [-0.92, 0.16, -1.54],
  hi: [0.92, 0.84, 1.28],
  occ: u(truck, sbox(0, 0.5, -1.12, 0.46, 0.03, 0.38, 0.01), meat, bunTop, bunBot),
  parts: [
    { f: truck, c: (x, y, z) => (cockpit(x, y, z) < 0.01 ? H('#5b3a2a') : R1), rough: 0.16, tris: 9500, cell: 0.0115 },
    // 引擎蓋上的掌印、腰線、飾條
    pawPrint(1.35).map((o) => ({ g: decal(truck, o, (a, b) => down(-a, 0.79 - b), { rings: 6, lift: 0.009 }), ...paint(CREAM, 0.25) })),
    ...[1, -1].map((s) => ({ g: band(truckBase, 14, 3, (a, b) => side(s, 0.6 + 0.045 * b, 0.2 - 0.48 * a), 0.006), ...paint(CREAM, 0.25) })),
    // 擋泥板（面朝外的曲線由前往後）
    fender([[1.17, 0.36], [1.165, 0.5], [1.05, 0.66], [0.8, 0.735], [0.52, 0.67], [0.33, 0.48], [0.16, 0.315]], 0.36, 0.925, R1),
    fender([[-0.24, 0.315], [-0.42, 0.47], [-0.6, 0.67], [-0.85, 0.765], [-1.1, 0.7], [-1.27, 0.52], [-1.3, 0.34]], 0.5, 0.935, R1),
    // 側踏板：防滑條、鍍鉻收邊
    { g: S(T(box(0.4, 0.035, 0.56, 0.012), 0.66, 0.285, -0.04)), ...paint(R1, 0.2) },
    { g: S(join(...Array.from({ length: 6 }, (_, i) => T(box(0.022, 0.012, 0.46, 0.004), 0.56 + i * 0.05, 0.306, -0.04)))), ...rubber },
    { g: S(tube([[0.87, 0.285, 0.23], [0.87, 0.285, -0.31]], 0.012, 4, 8)), ...chrome },
    // 座艙滾邊
    { g: trim(truckBase, Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * 2 * PI; const f = (v) => Math.sign(v) * abs(v) ** 0.55; return down(f(cos(a)) * 0.4, -0.155 + f(sin(a)) * 0.49); }), 0.026, { closed: true, seg: 90 }), ...leather(H('#7a4a30')) },
    // 門縫與門把
    { g: S(trim(truckBase, [side(1, 0.73, 0.23), side(1, 0.55, 0.23), side(1, 0.4, 0.21), side(1, 0.375, 0.12), side(1, 0.37, -0.06), side(1, 0.375, -0.22), side(1, 0.42, -0.3), side(1, 0.55, -0.31), side(1, 0.73, -0.31)], 0.006, { sink: 0.003 })), c: H('#7a1712'), rough: 0.5 },
    { g: S(join(T(box(0.02, 0.02, 0.1, 0.007), 0.5, 0.68, -0.21), T(box(0.03, 0.016, 0.016, 0.004), 0.486, 0.68, -0.175), T(box(0.03, 0.016, 0.016, 0.004), 0.486, 0.68, -0.245))), ...chrome },
    // 水箱罩
    { g: T(ext(rrect(0.46, 0.2, 0.075, 6), 0.03, 0.012, [rrect(0.4, 0.14, 0.05, 6).reverse()], 2), 0, 0.46, 1.143, 0.04), ...chrome },
    { g: T(ext(rrect(0.42, 0.16, 0.055, 6), 0.012, 0.004), 0, 0.46, 1.146, 0.04), ...black },
    { g: join(...Array.from({ length: 9 }, (_, i) => T(box(0.016, 0.142, 0.02, 0.006), (i - 4) * 0.044, 0.46, 1.164, 0.04))), ...chrome },
    // 大骨頭保險桿
    { g: T(ext(boneShape(0.4, 0.075), 0.11, 0.045, [], 5), 0, 0.27, 1.16), c: H('#fff6e6'), rough: 0.25 },
    { g: S(T(box(0.05, 0.05, 0.16, 0.01), 0.24, 0.27, 1.06)), ...steel },
    lamp(0.63, 0.6, 1.2, 0.105, { shell: R1 }),
    lamp(0.35, 0.4, 1.135, 0.03, { c: H('#ffb03a'), edge: H('#e67a12'), glow: 0.8 }),
    mirror(0.45, 0.74, 0.36, R1),
    gauges(0.73, 0.36, H('#7a4a30')),
    planks(),
    burgerParts,
    meatParts,
    // 門牌（字由遊戲畫上去）
    { g: T(ext(boneShape(0.19, 0.046), 0.03, 0.01, [], 3), 0, 0.63, -1.527, 0, PI), c: H('#fffaf0'), rough: 0.35 },
    tail(0.74, 0.55, -1.335, 0.062),
    ...pipes(0.24, 0.3, -1.54, 0.058),
    chassis(0.76, -0.86, 0.6, { x: 0.76, r: 0.31, rr: 0.33 }),
  ],
  meta: { seat: [0, 0.455, -0.165], wheel: { x: 0.76, zf: 0.76, zr: -0.86, r: 0.31, rr: 0.33 }, exhaust: [0.24, 0.3, -1.55], ring: [1.04, 1.48], plate: [0, 0.63, -1.5595, 0.31, 0.099] },
};

/* ============================================================ 知更鳥：雲朵飛機 */
const nest = ell(0, 1.02, -0.27, 0.435, 0.56, 0.54);
const fuse0 = u(ell(0, 0.54, 0.06, 0.55, 0.36, 1.0), { f: cap([0, 0.58, -0.7], [0, 0.7, -1.22], 0.26, 0.1), k: 0.25 }, { f: cap([0, 0.8, 0.28], [0, 0.72, 0.62], 0.1, 0.05), k: 0.14 });
const fuse = minus(fuse0, nest);
const BLUE = H('#3f86ee');
const NAVY = H('#2857ae');
const ORG2 = H('#ff7d3c');
const wingF = (x, y, z) => { const X = abs(x); const t = clamp((X - 0.3) / 1.0); const c = 0.31 - 0.09 * t; const Y = y - 0.46 - 0.075 * t; const Z = z - 0.1 + 0.05 * t; const e = X > 1.18 ? hypot((X - 1.18) / 0.17, Z / c) : abs(Z) / c; const h = 0.05 * sqrt(max(0, 1 - min(1, e) ** 2.4)) + 0.002; return max((abs(Y) - h) * 0.75, (e - 1) * 0.16, 0.2 - X); };
const wingAt = (s) => (a, b) => [[s * (0.9 + a), 1.6, 0.075 + b], [0, -1, 0]];
const finShape = [[-0.02, 0], [0.34, 0.0], [0.3, 0.12], [0.2, 0.34], [0.1, 0.43], [0.0, 0.44], [-0.06, 0.38], [-0.07, 0.2]];
const sparrow = {
  lod: 6000,
  lo: [-0.66, 0.12, -1.42],
  hi: [0.66, 1.0, 1.14],
  occ: u(fuse, wingF),
  parts: [
    { f: fuse, c: (x, y, z) => (nest(x, y, z) < 0.012 ? H('#e9c39c') : BLUE), rough: 0.16, tris: 5200, cell: 0.0135 },
    // 奶油色肚子＋金線
    ...[1, -1].map((s) => ({ g: band(fuse0, 64, 10, (a, b) => { const y = 0.45 - 0.24 * b - 0.06 * (a - 0.5); return side(s, y, 0.86 - 1.78 * a); }, 0.003), ...paint(WHITE, 0.22) })),
    { g: S(trim(fuse0, Array.from({ length: 30 }, (_, i) => side(1, 0.455 - 0.06 * (i / 29 - 0.5), 0.88 - (i / 29) * 1.82)), 0.0085)), ...brass },
    ...[1, -1].map((s) => ({ g: decal(fuse0, puffStar(0.125), (a, b) => side(s, 0.63 + b, -0.74 + a * s), { rings: 5 }), ...paint(GOLD, 0.25) })),
    // 蒙皮接縫與鉚釘
    ...[0.4, -0.9].map((z) => ({ g: trim(fuse0, Array.from({ length: 24 }, (_, i) => { const a = -1.25 + (2.5 * i) / 23; return [[sin(a) * 1.6, 0.52 + cos(a) * 1.6, z], [-sin(a), -cos(a), 0]]; }), 0.0045, { sink: 0.002 }), ...paint(NAVY, 0.4) })),
    { g: scatter(fuse0, [0.37, -0.87].flatMap((z) => Array.from({ length: 13 }, (_, i) => { const a = -1.15 + (2.3 * i) / 12; return [[sin(a) * 1.6, 0.52 + cos(a) * 1.6, z], [-sin(a), -cos(a), 0]]; })), T(ball(0.0085, 7, 4), 0, 0, 0, 0, 0, 0, 1, 0.6, 1)), ...chrome },
    { g: trim(fuse0, Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * 2 * PI; return down(cos(a) * 0.412, -0.27 + sin(a) * 0.51); }), 0.028, { closed: true, seg: 80 }), ...leather(H('#8a5638')) },
    // 機翼
    at(wingF, [-1.38, 0.36, -0.3], [1.38, 0.62, 0.46], { ...paint(BLUE, 0.16), tris: 2200, cell: 0.013 }),
    ...[1, -1].flatMap((s) => [
      { g: decal(wingF, puffStar(0.15), wingAt(s), { rings: 4 }), ...paint(GOLD, 0.25) },
      { g: band(wingF, 5, 16, (a, b) => [[s * (1.17 + 0.05 * a), 1.6, 0.255 - 0.43 * b], [0, -1, 0]]), ...paint(WHITE, 0.22) },
      { g: band(wingF, 3, 16, (a, b) => [[s * (1.245 + 0.03 * a), 1.6, 0.225 - 0.39 * b], [0, -1, 0]]), ...paint(ORG2, 0.22) },
      { g: trim(wingF, [[0.62, -0.17], [0.62, -0.1], [0.85, -0.095], [1.1, -0.09], [1.1, -0.15]].map(([x, z]) => [[s * x, 1.6, z], [0, -1, 0]]), 0.004, { sink: 0.002 }), ...paint(NAVY, 0.4) },
      { g: scatter(wingF, Array.from({ length: 16 }, (_, i) => [[s * (0.6 + i * 0.045), 1.6, 0.24 - i * 0.0045], [0, -1, 0]]), T(ball(0.008, 7, 4), 0, 0, 0, 0, 0, 0, 1, 0.6, 1)), ...chrome },
    ]),
    { g: S(join(tube([[0.44, 0.7, 0.16], [0.86, 0.535, 0.16]], 0.015, 4, 8), tube([[0.44, 0.7, 0.02], [0.86, 0.535, 0.02]], 0.015, 4, 8))), ...paint(ORG2, 0.3) },
    { g: S(T(ball(0.034, 14, 10), 1.35, 0.535, 0.03, 0, 0, 0, 1, 0.8, 1.6)), c: (x) => (x > 0 ? H('#ff4538') : H('#35e07a')), glow: 1.4, rough: 0.1 },
    // 尾翼
    { g: T(ext(finShape, 0.062, 0.026, [], 4), -0.031, 0.72, -0.96, 0, PI / 2), ...paint(BLUE) },
    { g: join(...[1, -1].map((s) => decal((x, y, z) => abs(x) - 0.0312, [[-0.07, 0.31], [0.21, 0.31], [0.168, 0.375], [-0.062, 0.375]], (a, b) => side(s, 0.72 + b, -0.96 - a), { rings: 2 }))), ...paint(WHITE, 0.22) },
    { g: join(...[1, -1].map((s) => decal((x, y, z) => abs(x) - 0.0312, [[-0.065, 0.385], [0.158, 0.385], [0.112, 0.418], [0.0, 0.428], [-0.05, 0.4]], (a, b) => side(s, 0.72 + b, -0.96 - a), { rings: 2 }))), ...paint(ORG2, 0.22) },
    { g: S(T(ext([[0, -0.13], [0.3, -0.1], [0.44, -0.04], [0.45, 0.05], [0.38, 0.1], [0, 0.13]], 0.05, 0.02, [], 4), 0.06, 0.76, -1.12, -PI / 2)), ...paint(BLUE) },
    { g: S(T(ext([[0, -0.118], [0.09, -0.103], [0.102, 0], [0.09, 0.07], [0, 0.095]], 0.052, 0.018, [], 3), 0.4, 0.759, -1.12, -PI / 2, 0, 0, 1, 0.8, 1)), ...paint(ORG2) },
    // 機頭：一圈雲，裡面露出星形引擎
    at((x, y, z) => { let d = 9; for (let i = 0; i < 11; i++) { const a = (i / 11) * PI * 2 + 0.2; const r = 0.1 + 0.024 * sin(i * 2.4); const e = hypot(x - cos(a) * 0.29, y - 0.55 - sin(a) * 0.27, z - 0.9 - 0.02 * sin(i * 1.7)) - r; const k = max(0.03 - abs(d - e), 0) / 0.03; d = min(d, e) - k * k * 0.0075; } return d; }, [-0.48, 0.1, 0.72], [0.48, 1.0, 1.1], { c: (x, y) => mix(H('#d4e4ff'), WHITE, smooth(0.2, 0.62, y + 0.25 * x)), rough: 0.6, tris: 2600, cell: 0.013 }),
    { g: T(latheZ([[0, 0], [0.24, 0], [0.24, 0.02], [0, 0.02]], 30), 0, 0.55, 0.9), ...black },
    { g: spin(7, (a) => T(T(lathe([[0.032, 0.05], [0.032, 0.08], [0.043, 0.084], [0.043, 0.094], [0.032, 0.098], [0.032, 0.112], [0.043, 0.116], [0.043, 0.126], [0.032, 0.13], [0.032, 0.144], [0.043, 0.148], [0.043, 0.158], [0.034, 0.164], [0.03, 0.19], [0, 0.194]], 14, 0.5), 0, 0, 0.945), 0, 0.55, 0, 0, 0, a)), ...steel },
    { g: T(latheZ([[0.085, 0.9], [0.085, 0.965], [0.06, 1.0], [0.035, 1.03], [0, 1.03]], 24), 0, 0.55, 0), ...brass },
    // 小風擋
    { g: tube([[-0.25, 0.83, 0.36], [-0.24, 0.94, 0.33], [-0.14, 1.0, 0.32], [0, 1.015, 0.32], [0.14, 1.0, 0.32], [0.24, 0.94, 0.33], [0.25, 0.83, 0.36]], 0.012, 40, 8), ...chrome },
    gauges(0.87, 0.27, H('#8a5638')),
    lamp(0.36, 0.38, 0.84, 0.062),
    { g: S(join(...[0, 1, 2].map((i) => tube([[0.4, 0.5 - i * 0.02, 0.7 - i * 0.11], [0.52, 0.45, 0.62 - i * 0.11], [0.55, 0.42, 0.5 - i * 0.11]], 0.022, 10, 8)))), ...brass },
    tail(0.17, 0.62, -1.18, 0.04),
    ...pipes(0.3, 0.36, -0.94, 0.056),
    { g: T(ext(rrect(0.27, 0.1, 0.03, 4), 0.014, 0.005), 0, 0.5, -1.165, 0.12, PI), c: WHITE, rough: 0.35 },
    chassis(0.6, -0.62, 0.6, { x: 0.68, r: 0.27, rr: 0.28 }, NAVY, 0.24),
    // 輪子上方的擋泥板：外緣有一圈鍍鉻收邊
    ...[[0.6, 0.27], [-0.62, 0.28]].flatMap(([z, r]) => [
      { g: S(sheet((a, b) => { const t = 0.2 + b * 2.35; const w = 0.125 * sin(clamp(0.12 + 0.88 * sin(b * PI)) * PI * 0.5); const q = (a - 0.5) * 2; const R = r + 0.05 + 0.022 * (1 - q * q); return [0.68 + q * w, r + sin(t) * R, z + cos(t) * R]; }, 10, 30, 0.016)), ...paint(ORG2) },
      { g: S(tube([[0.5, 0.36, z - 0.05], [0.6, r * 2.05, z], [0.68, r * 2.18, z]], 0.014, 10, 7)), ...steel },
    ]),
  ],
  meta: { seat: [0, 0.6, -0.27], wheel: { x: 0.68, zf: 0.6, zr: -0.62, r: 0.27, rr: 0.28 }, exhaust: [0.3, 0.36, -0.95], ring: [0.9, 1.3], prop: [0, 0.55, 1.05], plate: [0, 0.5, -1.182, 0.26, 0.083] },
};

/* ============================================================ 天竺鼠：紅蘿蔔火箭 */
const HOLE = ell(0, 1.0, -0.37, 0.4, 0.6, 0.47);
const carrotR = (z) => { const t = clamp((z + 0.95) / 2.35); return 0.5 * Math.pow(1 - t, 0.5) * (0.92 + 0.08 * cos(t * 9)) + 0.03; };
const groove = (x, y, z) => {
  const w = noise(3, z * 2, 1) * 0.1 + 0.05 * x;
  const c = cos((z + w) * 15);
  return 0.02 * smooth(0.88, 1, c) * smooth(0.1, -0.35, sin(atan2(y - 0.55, x) * 3 + floor((z + w) * 2.4) * 2.1));
};
const carrot0 = (x, y, z) => {
  const r = carrotR(z);
  const e = z < -0.95 ? hypot(max(hypot(x * 0.94, y - 0.55) - 0.3, 0), z + 0.95) - 0.2 : z > 1.38 ? hypot(x, y - 0.55, z - 1.38) - 0.03 : (hypot(x * 0.94, (y - 0.55) * 1.04) - r) * 0.82;
  const b = ell(0, 0.55, -0.9, 0.5, 0.48, 0.26)(x, y, z);
  const h = max(0.2 - abs(e - b), 0) / 0.2;
  return min(e, b) - h * h * 0.05 + groove(x, y, z);
};
const carrot = minus(carrot0, HOLE);
const ORG = H('#ff8420');
/** 蘿蔔葉：一根梗、兩排小葉 */
const frond = (base, tip, w, n = 9) => {
  const mid = base.map((v, i) => (v + tip[i]) / 2 + (i === 1 ? 0.1 : i === 2 ? 0.05 : 0));
  const P = (t) => base.map((v, i) => v * (1 - t) ** 2 + 2 * mid[i] * t * (1 - t) + tip[i] * t * t);
  const leaves = [];
  for (let k = 0; k < n; k++)
    for (const s of k === n - 1 ? [0] : [-1, 1]) {
      const t = 0.3 + (0.7 * k) / (n - 1);
      const p = P(t);
      const q = P(min(1, t + 0.02)).map((v, i) => v - P(t - 0.02)[i]);
      const l = w * (0.55 + 0.75 * sin(PI * (0.2 + 0.72 * (k / n))));
      const a = s * 0.95;
      const L = hypot(...q);
      const d = q.map((v) => v / L);
      // 葉片往兩側張開
      const o = [d[0] * cos(a) + d[1] * sin(a), d[1] * cos(a) - d[0] * sin(a), d[2]];
      leaves.push(tube([p, p.map((v, i) => v + o[i] * l * 0.5), p.map((v, i) => v + o[i] * l + (i === 1 ? -0.012 : 0))], (f) => 0.008 + 0.03 * sin(PI * clamp(0.12 + f * 0.8)) * (w / 0.13), 8, 7));
    }
  return [
    { g: tube(Array.from({ length: 7 }, (_, i) => P(i / 6)), (t) => 0.026 - 0.014 * t, 14, 8), c: H('#a8d86a'), rough: 0.5 },
    { g: join(leaves), c: (x, y, z) => mix(H('#3a9a3c'), H('#8ed653'), clamp(smooth(0.75, 1.4, y) + 0.35 * (noise(x * 14, y * 14, z * 14) - 0.5))), rough: 0.5 },
  ];
};
const daisy = (r) => [
  { g: spin(9, (a) => T(T(ball(1, 10, 6), 0, r * 0.62, 0.004, 0, 0, 0, r * 0.2, r * 0.42, 0.009), 0, 0, 0, 0, 0, a)), c: WHITE },
  { g: T(ball(1, 14, 8), 0, 0, 0.007, 0, 0, 0, r * 0.3, r * 0.3, 0.018), c: GOLD },
];
const cavy = {
  lod: 6000,
  lo: [-0.6, 0.02, -1.24],
  hi: [0.6, 1.08, 1.44],
  occ: carrot,
  parts: [
    { f: carrot, c: (x, y, z) => (HOLE(x, y, z) < 0.012 ? H('#ffcf96') : mix(mix(ORG, H('#ff9d3e'), smooth(0.7, 1.0, y) * 0.6), H('#d9560f'), clamp(groove(x, y, z) * 42 + 0.3 * smooth(0.45, 0.15, y)))), rough: 0.3, tris: 6400, cell: 0.0135 },
    frond([0, 0.74, -1.08], [0, 1.52, -1.3], 0.14),
    frond([0.05, 0.72, -1.1], [0.34, 1.36, -1.36], 0.13),
    frond([-0.05, 0.72, -1.1], [-0.34, 1.36, -1.36], 0.13),
    frond([0.08, 0.68, -1.1], [0.56, 1.02, -1.36], 0.11, 8),
    frond([-0.08, 0.68, -1.1], [-0.56, 1.02, -1.36], 0.11, 8),
    frond([0, 0.7, -1.14], [0.02, 1.18, -1.62], 0.12, 8),
    { g: trim(carrot0, Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * 2 * PI; return down(cos(a) * 0.385, -0.37 + sin(a) * 0.455); }), 0.028, { closed: true, seg: 80 }), ...leather(H('#7c9f3d')) },
    // 蘿蔔鬚
    { g: join(...Array.from({ length: 12 }, (_, i) => { const s = i % 2 ? 1 : -1; const z = 0.35 + (i >> 1) * 0.17; const p = [s * carrotR(z) * 0.98, 0.5 - 0.06 * rnd(i), z]; return tube([p, [p[0] + s * 0.05, p[1] - 0.02, p[2] + 0.03], [p[0] + s * 0.08, p[1] - 0.05, p[2] + 0.08]], (t) => 0.006 * (1.1 - t), 6, 5); })), c: H('#ffc98a'), rough: 0.6 },
    // 小雛菊貼飾
    ...[[1, 0.66, 0.36, 0.085], [-1, 0.66, 0.36, 0.085], [1, 0.5, 0.52, 0.055], [-1, 0.5, 0.52, 0.055]].flatMap(([s, y, z, r]) => { const X = carrotR(z) * 1.02; const a = Math.asin(clamp((y - 0.55) / X, -1, 1)); return daisy(r).map((d) => ({ g: T(d.g, s * (cos(a) * X + 0.004), y + 0.004, z, -a * 0.9, s * (PI / 2 - 0.2)), ...paint(d.c, 0.35) })); }),
    // 前保險桿與水箱罩
    { g: tube([[-0.46, 0.33, 0.72], [-0.34, 0.3, 1.02], [0, 0.29, 1.16], [0.34, 0.3, 1.02], [0.46, 0.33, 0.72]], 0.036, 44, 12), ...paint(WHITE, 0.22) },
    { g: S(join(T(torus(0.036, 0.008, 18, 7), 0.3, 0.301, 1.05, 0, -0.45 + PI / 2), T(torus(0.036, 0.008, 18, 7), 0.42, 0.316, 0.86, 0, -0.35))), ...chrome },
    { g: S(tube([[0.2, 0.3, 1.1], [0.16, 0.36, 0.9], [0.14, 0.4, 0.7]], 0.018, 8, 7)), ...steel },
    lamp(0.27, 0.6, 0.84, 0.094, { shell: ORG }),
    mirror(0.4, 0.78, 0.14, H('#7cc04a')),
    gauges(0.885, 0.13, H('#7c9f3d')),
    // 側邊木箱踏板
    ...[1, -1].map((s) => ({ g: join(...[0, 1, 2].map((i) => T(box(0.045, 0.03, 0.6, 0.008), s * (0.45 + i * 0.05), 0.27, -0.03))), c: WOOD[1], rough: 0.6 })),
    tail(0.27, 0.56, -1.165, 0.066),
    { g: T(ext(rrect(0.27, 0.1, 0.03, 4), 0.06, 0.006), 0, 0.42, -1.165, 0, PI), c: WHITE, rough: 0.35 },
    ...pipes(0.2, 0.27, -1.26, 0.066, brass, 0.6),
    chassis(0.68, -0.72, 0.6, { x: 0.68, r: 0.27, rr: 0.36 }, H('#7a4a22'), 0.25),
  ],
  meta: { seat: [0, 0.565, -0.41], wheel: { x: 0.68, zf: 0.68, zr: -0.72, r: 0.27, rr: 0.36 }, exhaust: [0.2, 0.27, -1.27], ring: [0.92, 1.36], plate: [0, 0.42, -1.2265, 0.26, 0.083] },
};

/* ============================================================ 大象：泡泡浴缸 */
const tubR = (y) => 0.585 + 0.13 * smooth(0.24, 0.86, y);
const ov = (x, z, r) => { const Z = max(abs(z + 0.04) - 0.36, 0); return hypot(x, Z * 0.92) - r; };
const tubOut = (x, y, z) => { const a = ov(x, z, tubR(y)); const b = max(0.24 - y, y - 0.86); return hypot(max(a + 0.09, 0), max(b + 0.09, 0)) + min(max(a, b) + 0.09, 0) - 0.09; };
const tubIn = (x, y, z) => max(ov(x, z, tubR(y) - 0.085), 0.42 - y);
const tub = minus(tubOut, tubIn);
const rimF = (x, y, z) => hypot(ov(x, z, 0.7), y - 0.86) - 0.06;
const BUBBLES = (() => {
  const l = [];
  for (let i = 0; i < 110; i++) {
    const a = i < 74 ? -1.05 + 2.1 * rnd(i, 1) : PI + (rnd(i, 1) - 0.5) * 1.6;
    const rr = 0.44 + 0.33 * rnd(i, 2);
    const out = rr > 0.67;
    l.push([sin(a) * rr, out ? 0.86 - 0.22 * rnd(i, 3) : 0.85 + 0.07 * rnd(i, 3), -0.04 + cos(a) * (rr + 0.36), i % 3 ? 0.045 + 0.04 * rnd(i, 4) : 0.085 + 0.05 * rnd(i, 4)]);
  }
  return l;
})();
const foam = (x, y, z) => { let d = 9; for (const [a, b, c, r] of BUBBLES) { if (abs(x - a) > 0.3 || abs(z - c) > 0.3) continue; const e = hypot(x - a, y - b, z - c) - r; const h = max(0.018 - abs(d - e), 0) / 0.018; d = min(d, e) - h * h * 0.0045; } return max(d, 0.37 - hypot(x, z + 0.24)); };
const duck = u(ell(0, 0.98, 0.86, 0.105, 0.085, 0.13), { f: ell(0, 1.115, 0.905, 0.08, 0.076, 0.077), k: 0.03 }, { f: cap([0, 1.01, 0.76], [0, 1.075, 0.7], 0.042, 0.012), k: 0.04 }, { f: sym(ell(0.098, 0.995, 0.845, 0.022, 0.048, 0.08, [0.25, 0, 0])), k: 0.012 });
const TUB = H('#ff9db8');
const claw = u(cap([0.5, 0.42, 0.42], [0.62, 0.24, 0.5], 0.05, 0.035), { f: ell(0.645, 0.225, 0.52, 0.065, 0.05, 0.075), k: 0.03 }, ...[-0.03, 0.005, 0.04].map((d) => ({ f: ell(0.66 + d * 0.4, 0.2, 0.575 + abs(d) * -0.4, 0.02, 0.024, 0.026), k: 0.008 })));
const elephant = {
  lod: 6800,
  lo: [-0.84, 0.14, -1.22],
  hi: [0.84, 0.94, 1.16],
  occ: u(tub, foam),
  parts: [
    { f: tub, c: (x, y, z) => (ov(x, z, tubR(y) - 0.05) < 0 ? WHITE : TUB), rough: 0.1, tris: 4200, cell: 0.0145 },
    { f: rimF, c: WHITE, rough: 0.08, tris: 2000, lo: [-0.84, 0.74, -1.2], hi: [0.84, 0.98, 1.14], cell: 0.014 },
    // 波浪花邊與小愛心
    { g: band(tubOut, 220, 2, (a, b) => { const A = a * 2 * PI; const y = 0.4 + 0.026 * cos(A * 16) + 0.05 * b; const r = 1.6; return [[sin(A) * r, y, -0.04 + cos(A) * r], [-sin(A), 0, -cos(A)]]; }, 0.003), ...paint(WHITE, 0.15) },
    { g: band(tubOut, 200, 1, (a, b) => { const A = a * 2 * PI; return [[sin(A) * 1.6, 0.345 + 0.014 * b, -0.04 + cos(A) * 1.6], [-sin(A), 0, -cos(A)]]; }, 0.003), ...paint(H('#8fd0ff'), 0.15) },
    ...Array.from({ length: 10 }, (_, i) => { const A = ((i + 0.5) / 10) * 2 * PI; const [s, c] = [sin(A), cos(A)]; return { g: decal(tubOut, heart(0.052), (a, b) => [[s * 1.6 + c * a, 0.63 + b, -0.04 + c * 1.6 - s * a], [-s, 0, -c]], { rings: 3 }), ...paint(i % 2 ? H('#fff3f6') : H('#ff6f95'), 0.15) }; }),
    { f: foam, c: (x, y) => mix(H('#cfe6ff'), H('#ffffff'), smooth(0.7, 0.94, y)), rough: 0.12, tris: 6200, lo: [-0.9, 0.52, -1.26], hi: [0.9, 1.06, 1.2], cell: 0.0135 },
    // 金色獅爪腳
    at(sym((x, y, z) => claw(x, y, abs(z + 0.02))), [-0.76, 0.14, -0.68], [0.76, 0.5, 0.66], { ...brass, tris: 1500, cell: 0.0125 }),
    // 黃色小鴨
    at(duck, [-0.14, 0.88, 0.62], [0.14, 1.22, 1.02], { c: H('#ffcf24'), rough: 0.2, tris: 1500, cell: 0.0095 }),
    at((x, y, z) => ell(0, 1.103, 0.99, 0.036, 0.013, 0.038)(x, y + 0.006 * cos(x * 60) - 0.006, z), [-0.06, 1.07, 0.93], [0.06, 1.14, 1.05], { c: H('#ff7f22'), rough: 0.25, tris: 260, cell: 0.007 }),
    { g: S(T(ball(1, 12, 8), 0.036, 1.133, 0.968, 0, 0.35, 0, 0.012, 0.0155, 0.009)), c: H('#1c1a20'), rough: 0.05 },
    { g: S(T(ball(1, 8, 6), 0.0385, 1.139, 0.976, 0, 0.35, 0, 0.0042, 0.0045, 0.004)), c: [1, 1, 1], glow: 0.6 },
    // 蓮蓬頭、軟管、冷熱水龍頭
    { g: tube([[0, 0.5, -1.03], [0, 0.98, -1.1], [0, 1.36, -1.08], [0, 1.52, -0.98], [0, 1.545, -0.86]], 0.025, 40, 12), ...brass },
    { g: T(lathe([[0, 0.05], [0.03, 0.048], [0.045, 0.02], [0.13, -0.012], [0.142, -0.026], [0.136, -0.036], [0, -0.034]], 32, 0.7), 0, 1.52, -0.83, 0.5), ...brass },
    { g: join(...[0.035, 0.075, 0.11].flatMap((r, k) => Array.from({ length: 6 + k * 5 }, (_, i) => { const a = (i / (6 + k * 5)) * 2 * PI; return T(T(ball(0.0065, 6, 4), cos(a) * r, -0.036, sin(a) * r), 0, 1.52, -0.83, 0.5); }))), ...black },
    { g: tube(Array.from({ length: 60 }, (_, i) => { const t = i / 59; const a = t * 34; return [0.06 + 0.1 * sin(t * PI) + 0.016 * cos(a), 0.9 + 0.44 * t, -1.13 - 0.05 * sin(t * PI) + 0.016 * sin(a)]; }), 0.0085, 200, 5), ...chrome, far: false },
    ...[1, -1].flatMap((s) => [
      { g: T(lathe([[0.034, 0], [0.03, 0.05], [0.022, 0.07], [0.022, 0.1], [0, 0.1]], 18), s * 0.21, 0.9, -1.1), ...brass },
      { g: join(...[0, PI / 2].map((a) => T(pill(0.015, 0.1, 5, 9), s * 0.21, 1.005, -1.1, 0, a + 0.4, PI / 2)), T(ball(0.026, 14, 8), s * 0.21, 1.008, -1.1)), ...brass },
      { g: T(lathe([[0.016, 0], [0.014, 0.006], [0, 0.007]], 16), s * 0.21, 1.03, -1.1), c: s > 0 ? H('#ff4d4d') : H('#3f9bff'), rough: 0.2 },
    ]),
    // 掛在缸邊的條紋毛巾
    { g: sheet((a, b) => { const z = -0.3 + 0.36 * a; const t = b * 0.62; const w = 0.012 * sin(a * 11); return t < 0.16 ? [0.56 + t * 1.05 + w * 0.3, 0.93 + 0.012 * sin((t / 0.16) * PI), z] : [0.765 + 0.012 * sin((t - 0.16) * 7) + w, 0.93 - (t - 0.16), z + 0.006 * sin(t * 20)]; }, 22, 30, 0.02), c: (x, y) => { const b = floor(y * 22); return x > 0.74 && y < 0.88 ? (b % 3 === 0 ? H('#ff7fa3') : b % 3 === 1 ? H('#fff8ee') : H('#8fd0ff')) : H('#fff8ee'); }, rough: 0.92 },
    { g: join(...Array.from({ length: 15 }, (_, i) => tube([[0.772, 0.47, -0.29 + i * 0.024], [0.775, 0.43, -0.29 + i * 0.024 + 0.004 * sin(i * 3)]], 0.006, 3, 5))), c: H('#ff7fa3'), rough: 0.9 },
    lamp(0.34, 0.6, 0.97, 0.088, { rim: brass, shell: WHITE }),
    tail(0.4, 0.62, -1.02, 0.062, { rim: brass }),
    gauges(0.93, 0.36, H('#ff7fa3')),
    { g: T(ext(rrect(0.27, 0.1, 0.03, 4), 0.016, 0.006), 0, 0.55, -1.118, 0.12, PI), c: WHITE, rough: 0.35 },
    ...pipes(0.2, 0.31, -1.1, 0.062, brass),
    chassis(0.72, -0.76, 0.66, { x: 0.78, r: 0.31, rr: 0.34 }, H('#a85f7c'), 0.24),
  ],
  meta: { seat: [0, 0.48, -0.24], wheel: { x: 0.78, zf: 0.72, zr: -0.76, r: 0.31, rr: 0.34 }, exhaust: [0.2, 0.31, -1.11], ring: [1.02, 1.36], plate: [0, 0.55, -1.136, 0.26, 0.083] },
};

/* ============================================================ 黑熊：蜂蜜大腳車 */
const potHole = sbox(0, 0.98, -0.185, 0.425, 0.41, 0.505, 0.24);
const pot0 = (x, y, z) => {
  const r = hypot(x, (z + 0.2) * 0.86);
  const h = y - 0.28;
  const p = 0.56 + 0.13 * sin(clamp(h / 0.62) * PI) ** 0.8;
  return hypot(max(r - p + 0.08, 0), max(abs(y - 0.6) - 0.34 + 0.08, 0)) + min(max(r - p + 0.08, abs(y - 0.6) - 0.26), 0) - 0.08;
};
const pot = minus(pot0, potHole);
const honeyF = (x, y, z) => {
  const a = atan2(x, z + 0.2);
  const r = hypot(x, (z + 0.2) * 0.86);
  const bk = smooth(2.45, 2.75, abs(a)); // 背面留給標籤
  const drip = 0.1 + (0.17 * max(0, sin(a * 5 + 0.6)) ** 1.6 + 0.09 * max(0, sin(a * 3 + 2)) ** 3) * (1 - bk * 0.7);
  const top = storus(0, 0.93, -0.2, 0.545, 0.062, 'y', 1)(x, y, z * 0.86 - 0.028);
  const skin = abs(pot0(x, y, z) - 0.012) - 0.024;
  const d = max(skin, 0.93 - drip - y, r < 0.46 ? 0.46 - r : -1);
  const h = max(0.05 - abs(top - d), 0) / 0.05;
  return min(top, d) - h * h * 0.0125;
};
const POT = H('#c8671c');
const hood = ell(0, 0.44, 0.7, 0.5, 0.25, 0.42);
const BROWN = H('#6b3f22');
const rad = (A, y, w = 0) => [[sin(A) * 1.8, y, -0.2 - cos(A) * 1.8 * 1.16], [-sin(A), 0, cos(A) * 1.16].map((v) => v / hypot(sin(A), cos(A) * 1.16))];
const beeAt = (a, b) => rad(a / 0.72, 0.555 + b);
const miniBee = (x, y, z, s, ry) => {
  const P = (g) => T(g, x, y, z, 0, ry, 0, s);
  return [
    { g: P(T(ball(1, 18, 12), 0, 0, 0, 0, 0, 0, 0.075, 0.068, 0.1)), c: (a, b, q) => { const L = ((a - x) * sin(ry) + (q - z) * cos(ry)) / s; return floor((L + 0.1) / 0.04) % 2 ? H('#3a2418') : H('#ffc52e'); }, rough: 0.5 },
    { g: P(T(ball(0.062, 16, 12), 0, 0.022, 0.095)), c: H('#ffd75e'), rough: 0.45 },
    { g: P(S(T(ball(0.012, 8, 6), 0.03, 0.036, 0.148))), c: H('#1c1a20'), rough: 0.1 },
    { g: P(S(T(ball(1, 14, 8), 0.06, 0.095, -0.01, 0, 0.2, 0.7, 0.026, 0.075, 0.045))), c: H('#e2f3ff'), rough: 0.12 },
    { g: P(S(join(tube([[0.018, 0.07, 0.11], [0.03, 0.12, 0.14]], 0.005, 4, 5), T(ball(0.011, 8, 6), 0.03, 0.125, 0.143)))), c: H('#3a2418'), rough: 0.5 },
  ];
};
const bear = {
  lod: 6500,
  lo: [-0.76, 0.18, -1.08],
  hi: [0.76, 1.04, 0.66],
  occ: u(pot, sbox(0, 0.3, 0.1, 0.5, 0.1, 1.1, 0.08), hood),
  parts: [
    { f: pot, c: (x, y, z, n) => (potHole(x, y, z) < 0.012 ? H('#8a4d18') : mix(POT, H('#9c4a12'), smooth(0.5, 0.28, y))), rough: 0.14, tris: 3600, cell: 0.0145 },
    { f: honeyF, c: (x, y) => mix(H('#ff9200'), H('#ffb21a'), smooth(0.7, 0.98, y)), rough: 0.05, tris: 6200, lo: [-0.76, 0.58, -1.04], hi: [0.76, 1.04, 0.6], cell: 0.0105 },
    // 背後的標籤：米色底、金框、蜜蜂
    { g: decal(pot0, rrect(0.62, 0.34, 0.07, 6), beeAt, { rings: 9, lift: 0.007 }), ...paint(H('#fff3d6'), 0.45) },
    { g: trim(pot0, rrect(0.57, 0.29, 0.055, 5).map(([a, b]) => beeAt(a, b)), 0.0055, { closed: true, seg: 90 }), ...paint(H('#c97a22'), 0.35) },
    ...[1, -1].map((s) => ({ g: decal(pot0, oval(0.05, 0.064, 24, s * 0.048, 0.078), beeAt, { rings: 3, lift: 0.0095 }), ...paint(H('#bfe3fa'), 0.2) })),
    { g: decal(pot0, oval(0.115, 0.076, 34, 0, -0.012), beeAt, { rings: 5, lift: 0.012 }), ...paint(H('#ffc52e'), 0.3) },
    ...[-0.045, 0.01, 0.062].map((x) => { const h = 0.073 * sqrt(1 - (x / 0.115) ** 2); return { g: band(pot0, 3, 8, (a, b) => beeAt(x - 0.011 + 0.022 * a, -0.012 - h + 2 * h * b), 0.0145), ...paint(H('#3a2418'), 0.4) }; }),
    { g: decal(pot0, oval(0.009, 0.012, 12, -0.085, 0.006), beeAt, { rings: 1, lift: 0.0145 }), ...paint(H('#3a2418'), 0.2) },
    // 陶罐環紋
    ...[0.35, 0.385].map((y) => ({ g: trim(pot0, Array.from({ length: 70 }, (_, i) => rad((i / 70) * 2 * PI, y)), 0.009, { closed: true, seg: 120 }), ...paint(H('#9c4a12'), 0.2) })),
    // 木桶色引擎蓋、鉚釘、中央飾條
    at(hood, [-0.54, 0.16, 0.26], [0.54, 0.72, 1.16], { c: BROWN, rough: 0.26, tris: 1700, cell: 0.014 }),
    ...[-0.24, 0.24].map((x) => ({ g: band(hood, 4, 26, (a, b) => down(x - 0.035 + 0.07 * a, 0.42 + 0.56 * b), 0.007), ...paint(H('#ffb62e'), 0.25) })),
    { g: scatter(hood, [-0.4, -0.15, 0.15, 0.4].flatMap((x) => [0.44, 0.62, 0.8].map((z) => down(x, z))), T(ball(0.014, 10, 6), 0, 0, 0, 0, 0, 0, 1, 0.6, 1)), ...brass },
    // 蜂巢水箱罩：一格一格都是真的
    ...[[0.045, 0.006, 0.043, H('#ffa916'), 0.22, -0.012], [0.012, 0.002, 0, H('#5a2406'), 0.3, 0.002]].map(([d, b, h, c, rough, l]) => ({
      g: scatter(hood, [-2, -1, 0, 1, 2].flatMap((i) => [-1, 0, 1].map((j) => [i, j])).filter(([i, j]) => !(i % 2 && j === 1)).map(([i, j]) => front(i * 0.082, 0.4 + j * 0.094 + (i % 2 ? 0.047 : 0))), T(ext(poly(h ? 0.053 : 0.045, 6, 0), d, b, h ? [poly(h - 0.003, 6, 0).reverse()] : [], 1), 0, 0, 0, -PI / 2), l),
      c, rough,
    })),
    // 粗獷保險桿、拖車鉤、絞盤
    { g: tube([[-0.52, 0.36, 0.96], [-0.44, 0.34, 1.19], [0, 0.34, 1.22], [0.44, 0.34, 1.19], [0.52, 0.36, 0.96]], 0.05, 40, 14), c: H('#33353d'), rough: 0.3, metal: 0.65 },
    { g: S(tube([[0.3, 0.36, 1.2], [0.27, 0.5, 1.2], [0.2, 0.56, 1.19], [0, 0.575, 1.19]], 0.026, 16, 10)), c: H('#33353d'), rough: 0.3, metal: 0.65 },
    { g: S(T(torus(0.04, 0.012, 18, 8), 0.36, 0.28, 1.235, 0, PI / 2)), c: RED, rough: 0.3 },
    // 蜂蜜棒
    { g: tube([[0.4, 0.9, -0.82], [0.56, 1.32, -1.06]], 0.024, 4, 12), c: H('#c98f52'), rough: 0.5 },
    { g: T(lathe([[0, -0.17], [0.05, -0.165], ...Array.from({ length: 7 }, (_, i) => { const y = -0.15 + i * 0.046; const r = 0.058 + 0.052 * sin(PI * clamp((i + 0.7) / 7.4)); return [[r * 0.62, y], [r, y + 0.007], [r + 0.004, y + 0.018], [r, y + 0.029], [r * 0.62, y + 0.036]]; }).flat(), [0.03, 0.185], [0, 0.19]], 26, 0.8), 0.6, 1.43, -1.123, -0.51, 0, -0.33), c: (x, y) => mix(H('#e2a35c'), H('#ffb62e'), smooth(1.42, 1.3, y)), rough: 0.28 },
    ...miniBee(-0.05, 0.79, 0.62, 1.0, 0.25),
    lamp(0.38, 0.62, 1.0, 0.1, { shell: BROWN, rim: brass }),
    { g: S(tube([[0.5, 0.9, 0.18], [0.52, 1.0, 0.12]], 0.012, 6, 6)), ...brass },
    mirror(0.53, 0.86, 0.16, POT),
    gauges(1.0, 0.37, BROWN),
    tail(0.47, 0.42, -1.12, 0.06, { rim: brass }),
    { g: T(box(1.0, 0.09, 0.09, 0.02), 0, 0.36, -1.08), c: H('#33353d'), rough: 0.35, metal: 0.6 },
    { g: T(ext(rrect(0.27, 0.1, 0.03, 4), 0.016, 0.006), 0, 0.36, -1.122, 0, PI), c: WHITE, rough: 0.35 },
    ...pipes(0.27, 0.27, -1.12, 0.066),
    chassis(0.76, -0.76, 0.74, { x: 0.86, r: 0.43, rr: 0.46 }, H('#4a2c1a'), 0.34),
  ],
  meta: { seat: [0, 0.64, -0.27], wheel: { x: 0.86, zf: 0.76, zr: -0.76, r: 0.43, rr: 0.46 }, exhaust: [0.27, 0.27, -1.13], ring: [1.12, 1.42], plate: [0, 0.36, -1.1395, 0.26, 0.083] },
};

/* ============================================================ 貓咪：鮪魚罐頭 */
const TEAL = H('#22aebc');
const Zc = (z) => (z + 0.08) * 0.76;
const canOut = (x, y, z) => scyl(0, 0.55, 0, 0.78, 0.31, 0.03, 'y')(x, y, Zc(z));
const can = minus(
  u(canOut, { f: (x, y, z) => storus(0, 0.855, 0, 0.768, 0.036, 'y')(x, y, Zc(z)), k: 0.016 }, { f: (x, y, z) => storus(0, 0.255, 0, 0.768, 0.036, 'y')(x, y, Zc(z)), k: 0.016 }, ...[0.32, 0.79].map((y0) => ({ f: (x, y, z) => storus(0, y0, 0, 0.775, 0.014, 'y')(x, y, Zc(z)), k: 0.012 }))),
  u((x, y, z) => scyl(0, 0.98, 0, 0.7, 0.16, 0.04, 'y')(x, y, Zc(z)), { f: ell(0, 0.92, -0.28, 0.41, 0.6, 0.54), k: 0.05 }),
);
const canAt = (A, y) => { const d = [-sin(A), 0, -cos(A) / 0.76]; const l = hypot(...d); return [[sin(A) * 1.5, y, -0.08 + (cos(A) * 1.5) / 0.76], d.map((v) => v / l)]; };
const lid = (g) => T(g, 0, 1.245, -1.205, -0.36, PI, 0, 1, 0.82, 1);
const cat = {
  lod: 6500,
  lo: [-0.86, 0.18, -1.18],
  hi: [0.86, 0.92, 1.02],
  occ: can,
  parts: [
    { f: can, c: (x, y, z) => (y > 0.42 && y < 0.8 && hypot(x, Zc(z)) < 0.62 ? H('#ef8272') : H('#dfe4ea')), rough: 0.2, metal: 0.55, tris: 5200, cell: 0.0135 },
    // 鮪魚肉紋理
    { g: scatter(can, Array.from({ length: 54 }, (_, i) => { const a = -2.3 + (4.6 * (i % 27)) / 26 + (i > 26 ? 0.08 : 0); const r = (i > 26 ? 0.62 : 0.47) + 0.06 * rnd(i); return down(sin(a) * r, -0.08 + (cos(a) * r) / 0.76); }), T(pad(0.13, 0.04, 0.075, 0.018, 2), 0, 0.006, 0), 0, (i) => rnd(i, 5) * 6), c: (x, y, z) => mix(H('#f6a08d'), H('#e06a5c'), noise(x * 12, y * 12, z * 12)), rough: 0.35 },
    // 標籤紙：分層色帶與一圈小魚
    { g: band(canOut, 200, 1, (a, b) => canAt(a * 2 * PI, 0.375 + 0.36 * b), 0.004), ...paint(TEAL, 0.22) },
    { g: band(canOut, 200, 1, (a, b) => canAt(a * 2 * PI, 0.405 + 0.3 * b), 0.007), ...paint(CREAM, 0.3) },
    ...[0.405, 0.693].map((y) => ({ g: band(canOut, 200, 1, (a, b) => canAt(a * 2 * PI, y + 0.012 * b), 0.0095), ...paint(GOLD, 0.25) })),
    { g: band(canOut, 260, 2, (a, b) => { const A = a * 2 * PI; return canAt(A, 0.418 + (0.034 + 0.014 * sin(A * 26)) * b); }, 0.0095), ...paint(H('#8fdce4'), 0.25) },
    ...Array.from({ length: 9 }, (_, i) => { const A = (i / 9) * 2 * PI + 0.2; const c = i % 3 === 1 ? H('#ffb52e') : H('#ff6b4a'); const P = (a, b) => canAt(A - a / 0.86, 0.575 + b); return [
      { g: decal(canOut, fishShape(1.05).map(([a, b]) => [-a, b]), P, { rings: 5, lift: 0.0105 }), ...paint(c, 0.25) },
      { g: decal(canOut, oval(0.024, 0.024, 16, -0.092, 0.018), P, { rings: 2, lift: 0.0125 }), ...paint([1, 1, 1], 0.2) },
      { g: decal(canOut, oval(0.012, 0.013, 12, -0.096, 0.018), P, { rings: 1, lift: 0.0145 }), ...paint(H('#26282f'), 0.2) },
      ...[0.0, 0.05].map((q) => ({ g: band(canOut, 2, 8, (a, b) => { const t = (b - 0.5) * 2; return P(q - 0.006 + 0.012 * a - 0.02 * (1 - t * t) * 1, t * 0.05); }, 0.0125), ...paint(H('#fff0dc'), 0.25) })),
    ]; }),
    // 掀起來的罐頭蓋：一圈圈壓紋、捲邊、拉環
    { g: lid(latheZ([[0, 0.012], [0.2, 0.012], [0.215, 0.024], [0.235, 0.024], [0.25, 0.012], [0.33, 0.012], [0.345, 0.026], [0.37, 0.026], [0.385, 0.012], [0.46, 0.012], [0.48, 0.03], [0.51, 0.034], [0.525, 0.016], [0.52, -0.012], [0.5, -0.02], [0.48, -0.004], [0, -0.004]], 56, 0.5)), c: H('#e6eaef'), rough: 0.16, metal: 0.88 },
    { g: lid(T(ext(rrect(0.17, 0.24, 0.08, 8), 0.022, 0.008, [rrect(0.105, 0.115, 0.05, 8).map(([a, b]) => [a, b - 0.035]).reverse()], 2), 0, 0.02, 0.03, -0.12)), ...steel },
    { g: lid(T(latheZ([[0.03, 0.02], [0.03, 0.05], [0.02, 0.06], [0, 0.062]], 16), 0, 0.105, 0)), ...chrome },
    // 毛線球
    { g: T(ball(0.155, 24, 18), -0.4, 0.96, -0.66), c: H('#ff7a9c'), rough: 0.85 },
    { g: join(...Array.from({ length: 13 }, (_, i) => T(torus(0.156 * (i % 3 === 2 ? 0.9 : 1), 0.0085, 40, 5), -0.4, 0.96, -0.66, rnd(i, 1) * PI, rnd(i, 2) * PI, 0))), c: H('#ff9ab5'), rough: 0.85 },
    { g: tube([[-0.3, 0.88, -0.56], [-0.42, 0.85, -0.38], [-0.56, 0.87, -0.3], [-0.72, 0.91, -0.24], [-0.84, 0.84, -0.18], [-0.83, 0.66, -0.1], [-0.86, 0.5, -0.12]], 0.0095, 60, 6), c: H('#ff9ab5'), rough: 0.85 },
    // 車頭的烤小魚
    { g: T(ext(fishShape(1.35).map(([a, b]) => [a, b]), 0.075, 0.034, [], 5), -0.0375 + 0.075, 0.97, 0.7, 0, -PI / 2), c: (x, y) => mix(H('#ffd9a0'), H('#f58b45'), smooth(0.93, 1.02, y)), rough: 0.3 },
    { g: S(T(ball(1, 12, 8), 0.036, 0.985, 0.825, 0, 0, 0, 0.012, 0.022, 0.022)), c: [1, 1, 1], rough: 0.2 },
    { g: S(T(ball(1, 10, 6), 0.045, 0.985, 0.828, 0, 0, 0, 0.006, 0.013, 0.013)), c: DARK, rough: 0.05 },
    { g: join(...[0.64, 0.7, 0.76].map((z) => T(box(0.086, 0.012, 0.012, 0.003), 0, 1.03 - abs(z - 0.7) * 0.2, z))), c: H('#8a4218'), rough: 0.5 },
    // 貓眼頭燈
    lamp(0.36, 0.6, 0.875, 0.1, { c: H('#d8ff7a'), edge: H('#7fc832') }),
    { g: S(T(ball(1, 12, 8), 0.36, 0.6, 0.925, 0, 0, 0, 0.018, 0.07, 0.012)), c: DARK, rough: 0.1 },
    // 粉紅鼻子＋鬍鬚保險桿
    { g: T(ext(heart(0.055), 0.04, 0.014, [], 3), 0, 0.42, 0.98), c: H('#ff8fa6'), rough: 0.2 },
    { g: S(join(...[0.03, -0.005, -0.04].map((d) => tube([[0.08, 0.41 + d * 0.6, 1.0], [0.26, 0.41 + d * 1.6, 1.03], [0.46, 0.42 + d * 3.4, 0.95]], (t) => 0.014 - 0.007 * t, 14, 7)))), ...chrome },
    gauges(0.9, 0.4, TEAL),
    tail(0.5, 0.33, -0.98, 0.055, { ry: -0.45 }),
    { g: T(ext(rrect(0.27, 0.1, 0.03, 4), 0.016, 0.006), 0, 0.315, -1.115, 0, PI), c: WHITE, rough: 0.35 },
    ...pipes(0.26, 0.24, -1.06, 0.058),
    chassis(0.7, -0.74, 0.66, { x: 0.8, r: 0.29, rr: 0.32 }, H('#1f4a54'), 0.23),
  ],
  meta: { seat: [0, 0.53, -0.27], wheel: { x: 0.8, zf: 0.7, zr: -0.74, r: 0.29, rr: 0.32 }, exhaust: [0.26, 0.24, -1.07], ring: [1.04, 1.36], plate: [0, 0.315, -1.1325, 0.26, 0.083] },
};

/** 輪蓋的圓頂（貼掌印用） */
const latheDome = (r, o) => (x, y, z) => { const q = hypot(y, z) / r; return x - o * mix([0.99], [0.9], smooth(0, 0.42, q) * (q / 0.42))[0]; };

export default {
  shiba,
  sparrow,
  cavy,
  elephant,
  bear,
  cat,
  // 復古白框：鍍鉻輪蓋上有紅掌印
  'shiba.w': wheel(0.31, 0.23, { band: H('#fffdf6'), wall: 0.865, face: R1, nuts: 0, tread: 26, block: 0.75, deco: (r, o) => [
    // 鋼圈上的奶油色細線與散熱孔的壓紋
    { g: T(torus(r * 0.8, r * 0.016, 48, 6), o * 0.545, 0, 0, 0, PI / 2), ...paint(CREAM, 0.25) },
    { g: spin(8, (a) => onRim(T(ext(rrect(r * 0.24, r * 0.075, r * 0.036, 4), 0.006, 0.002, [], 1), 0, 0, 0), o * 0.545, r * 0.69, a)), ...black },
    // 鍍鉻圓輪蓋，壓一圈階梯
    { g: latheX([[r * 0.6, o * 0.52], [r * 0.6, o * 0.66], [r * 0.565, o * 0.72], [r * 0.53, o * 0.72], [r * 0.5, o * 0.8], [r * 0.4, o * 0.91], [r * 0.22, o * 0.975], [0, o * 0.99]], 40, 0.55), ...chrome },
    ...pawPrint(r * 3.3).map((p) => ({ g: decal(latheDome(r, o), p, (a, b) => [[1, b - r * 0.03, -a], [-1, 0, 0]], { rings: 3, lift: 0.004 }), ...paint(R1, 0.2) })),
  ] }),
  // 白輪圈、藍花瓣、橘花心
  'sparrow.w': wheel(0.27, 0.19, { band: H('#ff7d3c'), face: WHITE, nuts: 0, deco: (r, o) => [
    { g: spin(6, (a) => onRim(ext(oval(r * 0.17, r * 0.29, 22), o * 0.2, o * 0.08, [], 3), o * 0.55, r * 0.5, a)), ...paint(BLUE) },
    { g: latheX([[r * 0.24, o * 0.5], [r * 0.24, o * 0.8], [r * 0.16, o * 0.92], [0, o * 0.96]], 26, 0.8), ...paint(ORG2) },
  ] }),
  // 紅蘿蔔切片
  'cavy.w': wheel(0.3, 0.23, { face: H('#ff9a35'), lip: { c: WHITE, rough: 0.25 }, nuts: 0, deco: (r, o) => [
    { g: spin(10, (a) => onRim(ext([[-r * 0.022, r * 0.3], [r * 0.022, r * 0.3], [r * 0.045, r * 0.8], [-r * 0.045, r * 0.8]], 0.008, 0.002, [], 1), o * 0.55, 0, a)), ...paint(H('#ffd08a'), 0.35) },
    { g: latheX([[r * 0.34, o * 0.5], [r * 0.33, o * 0.68], [r * 0.24, o * 0.74], [0, o * 0.76]], 26, 0.8), ...paint(H('#ffc06a'), 0.35) },
    { g: spin(5, (a) => onRim(ext(oval(r * 0.08, r * 0.15, 16), o * 0.12, 0.003, [], 2), o * 0.72, r * 0.13, a)), ...paint(H('#5fbf47'), 0.4) },
  ] }),
  // 雛菊
  'elephant.w': wheel(0.31, 0.25, { band: H('#ffb3c7'), face: H('#8fd0ff'), lip: brass, nuts: 0, deco: (r, o) => [
    { g: spin(10, (a) => onRim(ext(oval(r * 0.115, r * 0.29, 22), o * 0.18, o * 0.07, [], 3), o * 0.54, r * 0.53, a)), ...paint(WHITE, 0.25) },
    { g: latheX([[r * 0.27, o * 0.5], [r * 0.27, o * 0.76], [r * 0.18, o * 0.9], [0, o * 0.95]], 26, 0.8), ...paint(GOLD, 0.25) },
  ] }),
  // 大腳：粗胎塊、蜂巢輪框
  'bear.w': wheel(0.43, 0.38, { tread: 18, block: 2.1, face: H('#6b3a12'), lip: { c: H('#ffb01e'), rough: 0.2 }, nuts: 0, deco: (r, o) => [
    { g: join(...[[0, 0], ...Array.from({ length: 6 }, (_, i) => [cos((i * PI) / 3) * r * 0.52, sin((i * PI) / 3) * r * 0.52])].map(([a, b]) => onRim(T(ext(poly(r * 0.31, 6, PI / 6), o * 0.2, 0.008, [poly(r * 0.24, 6, PI / 6).reverse()], 1), a, b, 0), o * 0.56))), ...paint(H('#ffb01e'), 0.2) },
    { g: join(...Array.from({ length: 6 }, (_, i) => T(ball(1, 14, 8), o * 0.6, sin((i * PI) / 3) * r * 0.52, cos((i * PI) / 3) * r * 0.52, 0, 0, 0, o * 0.1, r * 0.17, r * 0.17))), ...paint(H('#ffc94d'), 0.06) },
    { g: latheX([[r * 0.22, o * 0.55], [r * 0.22, o * 0.8], [r * 0.14, o * 0.9], [0, o * 0.93]], 6, 0.4), ...chrome },
  ] }),
  // 肉球
  'cat.w': wheel(0.29, 0.23, { face: WHITE, band: H('#22aebc'), nuts: 0, deco: (r, o) => pawPrint(r * 5.6).map((p) => ({ g: onRim(T(ext(p, o * 0.24, o * 0.1, [], 4), 0, -r * 0.1, 0), o * 0.52), ...paint(H('#ff8fa6'), 0.25) })) }),
  prop: {
    parts: [
      { g: spin(2, (a) => T(sheet((q, v) => { const t = q; const w = 0.045 + 0.04 * sin(PI * clamp(t * 0.92 + 0.08)) ** 0.7 * (1 - 0.35 * t); const s = (v - 0.5) * 2; const tw = 0.75 - 0.5 * t; const y = 0.06 + t * 0.46; const e = t > 0.9 ? sqrt(max(0, 1 - ((t - 0.9) / 0.1) ** 2)) : 1; return [s * w * e * cos(tw), y, s * w * e * sin(tw)]; }, 24, 6, 0.022), 0, 0, 0, 0, 0, a)), c: (x, y) => (abs(y) > 0.43 ? H('#ff7d3c') : abs(y) > 0.4 ? WHITE : H('#c98a4e')), rough: 0.3 },
      { g: latheZ([[0.1, -0.03], [0.104, 0.0], [0.1, 0.05], [0.078, 0.11], [0.045, 0.155], [0, 0.175]], 30, 1.1), ...paint(ORG2) },
      { g: latheZ([[0.106, 0.0], [0.108, 0.012], [0.105, 0.024]], 30), ...chrome },
    ],
  },
  /** 方向盤（盤面朝 -Z） */
  steer: {
    parts: [
      { g: torus(0.19, 0.0255, 48, 14), c: H('#2a2c33'), rough: 0.55 },
      { g: join(...Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * 2 * PI; return T(torus(0.0262, 0.0028, 14, 5), cos(a) * 0.19, sin(a) * 0.19, 0, 0, 0, a).applyMatrix4 ? T(T(torus(0.0262, 0.0028, 14, 5), 0, 0, 0, PI / 2), cos(a) * 0.19, sin(a) * 0.19, 0, 0, 0, a) : null; })), c: H('#5b5f6b'), rough: 0.5 },
      { g: join(...[0, PI, -PI / 2].map((a) => T(ext([[0, -0.022], [0.17, -0.014], [0.17, 0.014], [0, 0.022]], 0.014, 0.004, [oval(0.007, 0.007, 10, 0.075, 0).reverse(), oval(0.006, 0.006, 10, 0.11, 0).reverse()], 1), 0, 0, 0.0, 0, 0, a))), ...chrome },
      { g: T(latheB([[0.055, -0.02], [0.056, 0.01], [0.045, 0.03], [0, 0.036]], 28), 0, 0, 0), ...paint(H('#e5382a'), 0.2) },
      ...pawPrint(0.28).map((p) => ({ g: T(ext(p, 0.005, 0.0015, [], 1), 0, 0, -0.033, 0, PI), c: CREAM, rough: 0.3 })),
      { g: T(cyl(0.024, 0.17, 14), 0, -0.01, 0.09, PI / 2), ...steel },
    ],
  },
  /** 水上地圖用的泳圈（單位半徑，遊戲裡再縮放） */
  ring: {
    lo: [-1.3, -0.3, -1.3],
    hi: [1.3, 0.3, 1.3],
    parts: [{ f: storus(0, 0, 0, 1, 0.225, 'y'), c: (x, y, z) => (cos(atan2(x, z) * 8) > 0 ? [1, 1, 1] : [0, 0, 0]), rough: 0.2, tris: 3600, cell: 0.032 }],
  },
};
void [scyl, stube, curve, latheX, floor, round, sheet];
