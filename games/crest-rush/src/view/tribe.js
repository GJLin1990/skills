// 花東的圖紋：起點的圖騰板、圖騰柱上的木雕、觀眾身上的織布。
// 全部是自己畫的幾何紋（太陽、山、海浪、菱形、階梯紋、手牽手跳舞的人），配色和穿法參考各族公開的介紹，沒有照抄任何部落登記的圖紋。
import * as THREE from 'three';
import { patchMaterial } from './env.js';
import { canvasTexture } from './kit.js';
import { CHEER } from './solid.js';

const RED = '#b5241c';
const INK = '#231a1c';
const MILK = '#fbf0da';
const GOLD = '#f6b93a';
const SEA = '#1f8a94';
const LEAF = '#3f8f4a';

const poly = (g, c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); };
const dia = (g, c, x, y, w, h) => poly(g, c, [[x - w, y], [x, y - h], [x + w, y], [x, y + h]]);
/** 一層包一層的菱形 */
const nest = (g, x, y, w, h, cs) => cs.forEach((c, i) => dia(g, c, x, y, w * (1 - i / cs.length), h * (1 - i / cs.length)));
/** 一格一格的階梯菱形，像十字繡 */
const stair = (g, c, x, y, n, k) => { g.fillStyle = c; for (let i = -n; i <= n; i++) { const r = n - Math.abs(i); g.fillRect(x - (r + 0.5) * k, y + (i - 0.5) * k, (2 * r + 1) * k + 0.5, k + 0.5); } };
const teeth = (g, c, x0, x1, y0, y1, n) => { const w = (x1 - x0) / n; for (let i = 0; i < n; i++) poly(g, c, [[x0 + i * w, y0], [x0 + (i + 0.5) * w, y1], [x0 + (i + 1) * w, y0]]); };
const zig = (g, c, x0, x1, y, amp, w, n) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'miter'; g.beginPath(); for (let i = 0; i <= n * 2; i++) g.lineTo(x0 + ((x1 - x0) * i) / (n * 2), y + (i % 2 ? -amp : amp)); g.stroke(); };
const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const bar = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

/** 手牽手跳舞的人：一整排連在一起 */
function dancers(g, x0, x1, y, k, n) {
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * w;
    const c = [MILK, GOLD][i % 2];
    poly(g, c, [[x - k * 0.62, y + k * 1.5], [x, y - k * 0.55], [x + k * 0.62, y + k * 1.5]]); // 裙子
    bar(g, RED, x - k * 0.42, y + k * 0.82, k * 0.84, k * 0.16);
    disc(g, c, x, y - k * 0.95, k * 0.36);
    teeth(g, GOLD, x - k * 0.4, x + k * 0.4, y - k * 1.2, y - k * 1.72, 3); // 頭上的花冠
    g.strokeStyle = c; g.lineWidth = k * 0.22; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - w / 2, y + k * 0.42); g.lineTo(x, y - k * 0.28); g.lineTo(x + w / 2, y + k * 0.42); g.stroke();
    g.beginPath(); g.moveTo(x - k * 0.24, y + k * 1.45); g.lineTo(x - k * 0.3, y + k * 1.95); g.moveTo(x + k * 0.24, y + k * 1.45); g.lineTo(x + k * 0.3, y + k * 1.95); g.stroke();
  }
}

/** 起點的圖騰板：中間一顆太陽，兩邊是跳舞的人、菱形、山和海浪 */
export function board(g, w, h) {
  bar(g, INK, 0, 0, w, h);
  const e = h * 0.17;
  const n = Math.round(w / (h * 0.16));
  teeth(g, MILK, 0, w, 0, e * 0.86, n);
  teeth(g, MILK, 0, w, h, h - e * 0.86, n);
  bar(g, GOLD, 0, e, w, h * 0.025);
  bar(g, GOLD, 0, h - e - h * 0.025, w, h * 0.025);
  bar(g, RED, 0, e + h * 0.025, w, h - 2 * e - h * 0.05);
  const y = h / 2;
  const H = h / 2 - e - h * 0.045;
  const half = (f) => { g.save(); f(); g.translate(w, 0); g.scale(-1, 1); f(); g.restore(); };
  half(() => {
    // 海浪接著山
    const x1 = w * 0.165;
    g.save(); g.beginPath(); g.rect(0, y - H, x1, H * 2); g.clip();
    bar(g, INK, 0, y - H, x1, H * 2);
    teeth(g, LEAF, 0, x1, y + H * 0.2, y - H * 0.92, 3);
    teeth(g, MILK, x1 * 0.083, x1 * 0.917, y - H * 0.28, y - H * 0.92, 1);
    for (let i = 0; i < 3; i++) { const a = x1 * (i + 0.5) / 3; poly(g, LEAF, [[a - x1 * 0.17, y + H * 0.22], [a, y - H * 0.92], [a + x1 * 0.17, y + H * 0.22]]); poly(g, MILK, [[a - x1 * 0.052, y - H * 0.57], [a, y - H * 0.92], [a + x1 * 0.052, y - H * 0.57]]); }
    bar(g, SEA, 0, y + H * 0.22, x1, H);
    for (let r = 0; r < 2; r++) { g.strokeStyle = MILK; g.lineWidth = h * 0.028; g.beginPath(); for (let i = 0; i <= 80; i++) { const t = i / 80; g.lineTo(t * x1, y + H * (0.47 + r * 0.32) + Math.sin(t * Math.PI * 12 + r * 2) * H * 0.085); } g.stroke(); }
    g.restore();
    bar(g, GOLD, x1, y - H, h * 0.03, H * 2);
    nest(g, w * 0.218, y, w * 0.040, H * 0.94, [INK, GOLD, RED, MILK, INK]);
    dancers(g, w * 0.266, w * 0.392, y - H * 0.06, H * 0.47, 5);
  });
  // 太陽
  const R = H * 0.60;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; const [c, q] = [Math.cos(a), Math.sin(a)]; const o = R * (i % 2 ? 1.5 : 1.74); const t = R * 0.13; poly(g, i % 2 ? MILK : GOLD, [[w / 2 + c * R * 1.08 - q * t, y + q * R * 1.08 + c * t], [w / 2 + c * o, y + q * o], [w / 2 + c * R * 1.08 + q * t, y + q * R * 1.08 - c * t]]); }
  disc(g, GOLD, w / 2, y, R);
  disc(g, INK, w / 2, y, R * 0.8);
  disc(g, RED, w / 2, y, R * 0.7);
  nest(g, w / 2, y, R * 0.6, R * 0.6, [MILK, INK, GOLD]);
  for (const s of [-1, 1]) { nest(g, w / 2 + s * w * 0.082, y, w * 0.0155, H * 0.6, [INK, GOLD, RED]); }
}

/* ------------------------------------------------------------ 織布：一族一列，寬是繞身體一圈（正中間是胸前），上面是領口 */
const ROWS = 5;
const CW = 1024;
const CH = 128;
const cloth = [
  // 花蓮的阿美族：整身鮮紅，胸前垂著一條一條的彩色流蘇
  (g, x, w, h) => {
    bar(g, '#d3202a', x, 0, w, h);
    bar(g, '#fff6ea', x, h * 0.02, w, h * 0.05); bar(g, '#1f9a5c', x, h * 0.075, w, h * 0.035); bar(g, '#ffd23e', x, h * 0.112, w, h * 0.035);
    const cs = ['#ffffff', '#ffd23e', '#e8305a', '#2fae62', '#ffffff', '#2f7fd0', '#ffd23e'];
    for (let i = 0; i < 26; i++) { const u = x + w * (0.30 + (0.40 * i) / 26); bar(g, cs[i % 7], u, h * 0.17, w * 0.0092, h * (0.33 + 0.05 * (i % 2))); disc(g, cs[(i + 2) % 7], u + w * 0.0046, h * (0.53 + 0.05 * (i % 2)), w * 0.006); }
    bar(g, '#20181c', x, h * 0.60, w, h * 0.085); for (let i = 0; i < 32; i++) dia(g, i % 2 ? '#ffd23e' : '#fff6ea', x + (w * (i + 0.5)) / 32, h * 0.643, w * 0.010, h * 0.032);
    bar(g, '#fff6ea', x, h * 0.80, w, h * 0.03); bar(g, '#ffd23e', x, h * 0.845, w, h * 0.04); bar(g, '#1f9a5c', x, h * 0.90, w, h * 0.04); bar(g, '#20181c', x, h * 0.955, w, h * 0.045);
  },
  // 台東的阿美族：黑底配桃紅和水藍，褲腳一截一截的彩色
  (g, x, w, h) => {
    bar(g, '#241d2a', x, 0, w, h);
    bar(g, '#ff5f9e', x, 0, w, h * 0.06); bar(g, '#35b6dc', x, h * 0.075, w, h * 0.05);
    for (const s of [-1, 1]) for (const [q, c] of [[0.085, '#ff5f9e'], [0.108, '#ffffff'], [0.131, '#35b6dc']]) bar(g, c, x + w * (0.5 + s * q) - w * 0.008, h * 0.12, w * 0.016, h * 0.44);
    for (let i = 0; i < 4; i++) nest(g, x + w / 2, h * (0.19 + i * 0.105), w * 0.030, h * 0.05, ['#ff5f9e', '#ffffff', '#35b6dc']);
    bar(g, '#ff5f9e', x, h * 0.57, w, h * 0.10); zig(g, '#ffffff', x, x + w, h * 0.62, h * 0.022, h * 0.022, 30);
    ['#35b6dc', '#ffd23e', '#ff5f9e', '#4fc27a', '#ffffff', '#35b6dc'].forEach((c, i) => bar(g, c, x, h * (0.69 + i * 0.052), w, h * 0.045));
  },
  // 卑南族：黑底上滿滿的十字繡，菱形一顆接一顆
  (g, x, w, h) => {
    bar(g, '#1d1a22', x, 0, w, h);
    bar(g, '#e03038', x, 0, w, h * 0.05); bar(g, '#f6c63a', x, h * 0.06, w, h * 0.03);
    const k = w / 512;
    for (let i = 0; i < 16; i++) { const u = x + (w * (i + 0.5)) / 16; const c = [['#e03038', '#f6c63a', '#ffffff'], ['#2f9a5a', '#ffffff', '#e03038']][i % 2]; stair(g, c[0], u, h * 0.30, 6, k * 2.3); stair(g, c[1], u, h * 0.30, 4, k * 2.3); stair(g, c[2], u, h * 0.30, 2, k * 2.3); stair(g, '#1d1a22', u, h * 0.30, 0, k * 2.3); }
    bar(g, '#e03038', x, h * 0.50, w, h * 0.11); for (let i = 0; i < 32; i++) stair(g, i % 2 ? '#f6c63a' : '#ffffff', x + (w * (i + 0.5)) / 32, h * 0.555, 2, k * 1.9);
    for (let i = 0; i < 16; i++) { stair(g, '#f6c63a', x + (w * i) / 16, h * 0.76, 3, k * 2.3); stair(g, '#e03038', x + (w * i) / 16, h * 0.76, 1, k * 2.3); stair(g, '#ffffff', x + (w * (i + 0.5)) / 16, h * 0.76, 1, k * 2.3); }
    bar(g, '#2f9a5a', x, h * 0.90, w, h * 0.035); bar(g, '#e03038', x, h * 0.945, w, h * 0.055);
  },
  // 布農族：白色長背心，邊上一道一道彩色菱形織帶；胸前一塊深色的胸兜
  (g, x, w, h) => {
    bar(g, '#f7f1e4', x, 0, w, h);
    const band = (u, bw) => { bar(g, '#2b2440', x + u - bw / 2, 0, bw, h); for (let i = 0; i < 9; i++) { nest(g, x + u, h * (i + 0.5) / 9, bw * 0.46, h * 0.055, [['#e8405a', '#ffd23e'], ['#7a4fc0', '#ffffff'], ['#2fa39a', '#ffd23e']][i % 3]); } };
    for (const s of [-1, 1]) band(w * (0.5 + s * 0.105), w * 0.045);
    for (const q of [0.07, 0.17, 0.83, 0.93]) band(w * q, w * 0.045);
    poly(g, '#2b2440', [[x + w * 0.435, 0], [x + w * 0.565, 0], [x + w * 0.565, h * 0.26], [x + w * 0.5, h * 0.46], [x + w * 0.435, h * 0.26]]);
    for (let r = 0; r < 3; r++) for (let i = -2 + r; i <= 2 - r; i++) dia(g, ['#e8405a', '#ffd23e', '#2fa39a'][(i + r + 6) % 3], x + w * (0.5 + i * 0.022), h * (0.09 + r * 0.11), w * 0.0105, h * 0.05);
    bar(g, '#2b2440', x, h * 0.58, w, h * 0.06); for (let i = 0; i < 40; i++) dia(g, i % 2 ? '#e8405a' : '#ffd23e', x + (w * (i + 0.5)) / 40, h * 0.61, w * 0.008, h * 0.025);
    bar(g, '#2b2440', x, h * 0.86, w, h * 0.14); for (let i = 0; i < 24; i++) nest(g, x + (w * (i + 0.5)) / 24, h * 0.93, w * 0.018, h * 0.055, [['#e8405a', '#ffffff'], ['#ffd23e', '#7a4fc0']][i % 2]);
  },
  // 太魯閣族：白色苧麻布，紅黑兩色的細橫紋和菱形
  (g, x, w, h) => {
    bar(g, '#fbf7ec', x, 0, w, h);
    bar(g, '#b81f2c', x, h * 0.03, w, h * 0.05);
    for (const y of [0.16, 0.46]) { bar(g, '#b81f2c', x, h * y, w, h * 0.022); bar(g, '#2a2226', x, h * (y + 0.034), w, h * 0.014); bar(g, '#b81f2c', x, h * (y + 0.235), w, h * 0.022); bar(g, '#2a2226', x, h * (y + 0.212), w, h * 0.014); }
    for (let i = 0; i < 20; i++) { const u = x + (w * (i + 0.5)) / 20; nest(g, u, h * 0.288, w * 0.022, h * 0.075, ['#b81f2c', '#fbf7ec', '#b81f2c']); nest(g, u, h * 0.588, w * 0.022, h * 0.075, ['#2a2226', '#fbf7ec', '#b81f2c']); dia(g, '#2a2226', x + (w * i) / 20, h * 0.288, w * 0.005, h * 0.02); dia(g, '#b81f2c', x + (w * i) / 20, h * 0.588, w * 0.005, h * 0.02); }
    for (let i = 0; i < 4; i++) bar(g, i % 2 ? '#2a2226' : '#b81f2c', x, h * (0.80 + i * 0.045), w, h * 0.022);
  },
];

let robe = null;
/** 觀眾的衣服：哪一族寫在顏色的紅色那一格，一次就畫完 */
export function robeMaterial() {
  if (robe) return robe;
  const tex = canvasTexture(CW, CH * ROWS, (g) => cloth.forEach((f, i) => { g.save(); g.translate(0, CH * i); g.beginPath(); g.rect(0, 0, CW, CH); g.clip(); f(g, 0, CW, CH); g.restore(); }));
  tex.anisotropy = 4;
  robe = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), {
    key: 'robe',
    vertPars: 'uniform float uTime, uCheer; varying vec3 vCl; varying float vRow;',
    begin: `vCl = position; vRow = 0.0;
      #ifdef USE_INSTANCING_COLOR
        vRow = floor(instanceColor.r * 10.0 + 0.5); vColor.rgb = vec3(1.0);
      #endif
      #ifdef USE_INSTANCING
      { float ph = instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 1.3; float j = abs(sin(uTime * (4.4 + fract(ph) * 1.6) + ph)); float h = j * 0.22 * (1.0 + uCheer);
        transformed.xz *= 1.0 + 0.10 * (1.0 - j); transformed.y *= 0.92 + 0.10 * j; transformed.y += h; transformed.x += sin(uTime * 3.0 + ph) * 0.05 * transformed.y; }
      #endif`,
    fragPars: 'varying vec3 vCl; varying float vRow; uniform sampler2D uCloth;',
    color: `{ float a = atan(vCl.x, vCl.z) / 6.28318; vec2 t = vec2(a + 0.5, clamp((vCl.y - 0.10) / 0.49, 0.03, 0.97));
      vec2 dx = vec2(dFdx(fract(t.x + 0.5)), dFdx(t.x)), dy = vec2(dFdy(fract(t.x + 0.5)), dFdy(t.x)); // 背後接縫的地方挑不會跳的那一個
      float ux = abs(dx.x) < abs(dx.y) ? dx.x : dx.y, uy = abs(dy.x) < abs(dy.y) ? dy.x : dy.y;
      float row = (${ROWS}.0 - 1.0 - vRow + t.y) / ${ROWS}.0;
      diffuseColor.rgb = textureGrad(uCloth, vec2(t.x, row), vec2(ux, dFdx(t.y) / ${ROWS}.0), vec2(uy, dFdy(t.y) / ${ROWS}.0)).rgb; diffuseColor.rgb *= 0.80 + 0.28 * smoothstep(0.0, 0.5, t.y); }`,
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.05 + 0.25 * uNight);',
    uniforms: { uCheer: CHEER, uCloth: { value: tex } },
  });
  return robe;
}
/** 同一個部落的人站在一起：每一小段換一族。頭上戴的也跟著換 */
export const HATS = ['hatAmis', 'crownF', 'hatPuyuma', 'hatBunun', 'hatTruku'];
export const ROBE = [0, 1, 2, 3, 4].map((i) => new THREE.Color().setRGB(i / 10, 1, 1, THREE.LinearSRGBColorSpace));
export const tribeOf = (i) => [0, 2, 1, 3, 4][Math.floor(i / 9) % 5];
