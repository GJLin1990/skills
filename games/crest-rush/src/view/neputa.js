// 大扇燈籠：紙糊的大扇子，從裡面亮起來，扇面畫著我們的小動物。底下的台車是 city.mjs 的 dais。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, mat4 } from './kit.js';
import { patchMaterial } from './env.js';
import { paint, solidMaterial } from './solid.js';

const [W, H] = [7.4, 4.9]; // 扇面的寬高，原點在底邊中間
const [CW, CH] = [512, 339]; // 一格畫布
const SPAN = 1.24; // 扇子張開的角度（一半）
const TAU = Math.PI * 2;

/** 扇形：外緣是大圓弧，底下窄窄的 */
function fan(n = 22) {
  const pos = [];
  const uv = [];
  const idx = [];
  const R = H + 0.55;
  const r = 1.15;
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2 * SPAN;
    for (const q of [r, R]) {
      const x = Math.sin(a) * q * 0.72 * (q > 2 ? 1 : 1.1);
      const y = Math.cos(a) * q - 0.55;
      pos.push(x, y, 0);
      uv.push(x / W + 0.5, y / H);
    }
    if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { g, rim: pos };
}

/* ------------------------------------------------------------ 扇面上的畫 */
const el = (g, x, y, a, b, c, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, rot, 0, TAU); g.fill(); };
const eyes = (g, dx, y, r = 11) => { for (const s of [-1, 1]) { el(g, s * dx, y, r, r * 1.12, '#241a1c'); el(g, s * dx + 3.5, y - 4.5, r * 0.34, r * 0.34, '#ffffff'); } };
const blush = (g, dx, y, c = '#ff9c8a') => { for (const s of [-1, 1]) el(g, s * dx, y, 15, 9, c); };
const tri = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
const FACE = [
  // 狗狗
  (g) => {
    for (const s of [-1, 1]) { tri(g, '#e2913f', s * 92, -30, s * 84, -112, s * 26, -78); tri(g, '#ffd9b8', s * 80, -46, s * 76, -92, s * 42, -74); }
    el(g, 0, 0, 98, 88, '#eb9f4c');
    for (const s of [-1, 1]) { el(g, s * 48, 30, 50, 46, '#fff6e8'); el(g, s * 36, -36, 13, 8, '#fff6e8', s * 0.3); }
    el(g, 0, 40, 50, 42, '#fff6e8');
    eyes(g, 38, -4); blush(g, 66, 26);
    el(g, 0, 20, 14, 10, '#2b1e1e');
    el(g, 0, 52, 11, 12, '#ff7f86'); el(g, -11, 38, 12, 8, '#fff6e8'); el(g, 11, 38, 12, 8, '#fff6e8');
  },
  // 麻雀
  (g) => {
    el(g, 0, 0, 94, 88, '#fff3df');
    g.save(); g.beginPath(); g.ellipse(0, 0, 94, 88, 0, 0, TAU); g.clip(); el(g, 0, -62, 104, 62, '#9a5a34'); el(g, 0, 74, 30, 26, '#3a2a28'); g.restore();
    for (const s of [-1, 1]) el(g, s * 60, 22, 17, 15, '#3a2a28');
    eyes(g, 36, -2, 12); blush(g, 40, 34);
    tri(g, '#4a3a38', -15, 14, 15, 14, 0, 38);
  },
  // 天竺鼠
  (g) => {
    for (const s of [-1, 1]) el(g, s * 88, -34, 24, 20, '#e8a58c', s * 0.5);
    el(g, 0, 6, 104, 86, '#fff3e0');
    g.save(); g.beginPath(); g.ellipse(0, 6, 104, 86, 0, 0, TAU); g.clip(); el(g, -74, -14, 54, 78, '#c9793a'); el(g, 76, -22, 50, 76, '#5a3a30'); g.restore();
    eyes(g, 50, -4, 12); blush(g, 64, 30);
    el(g, 0, 22, 12, 8, '#d8746c'); el(g, 0, 44, 15, 10, '#ffffff'); g.fillStyle = '#e8d8c8'; g.fillRect(-1, 36, 2, 17);
  },
  // 大象
  (g) => {
    for (const s of [-1, 1]) { el(g, s * 104, -8, 52, 60, '#8fa6c8', s * 0.2); el(g, s * 104, -4, 34, 42, '#f4b8c0', s * 0.2); }
    el(g, 0, -6, 84, 80, '#a5badb');
    el(g, 0, 50, 24, 56, '#a5badb'); for (const k of [26, 46, 66]) el(g, 0, k, 21, 3, '#8fa6c8');
    eyes(g, 40, -8); blush(g, 56, 22);
  },
  // 黑熊
  (g) => {
    for (const s of [-1, 1]) { el(g, s * 72, -68, 30, 30, '#2e2a34'); el(g, s * 72, -66, 16, 16, '#8a6a5c'); }
    el(g, 0, 0, 98, 88, '#38333f');
    el(g, 0, 32, 42, 32, '#e8cfae');
    eyes(g, 40, -8); blush(g, 64, 20, '#c86a5c');
    for (const s of [-1, 1]) el(g, s * 41, -13, 3.6, 3.6, '#ffffff');
    el(g, 0, 20, 14, 9, '#241a1c'); el(g, 0, 42, 12, 5, '#8a5248');
  },
  // 貓咪
  (g) => {
    for (const s of [-1, 1]) { tri(g, '#f4b45c', s * 90, -20, s * 82, -112, s * 24, -76); tri(g, '#ffc8c0', s * 78, -42, s * 74, -90, s * 42, -72); }
    el(g, 0, 0, 98, 84, '#f9c271');
    for (const k of [-1, 0, 1]) el(g, k * 22, -64, 6, 17, '#dd8a35', k * 0.25);
    el(g, 0, 34, 46, 32, '#fff6e8');
    eyes(g, 42, -4, 12); blush(g, 68, 26);
    tri(g, '#ef7f80', -9, 17, 9, 17, 0, 28);
    for (const s of [-1, 1]) for (const k of [0, 1]) { g.save(); g.translate(s * 86, 24 + k * 15); g.rotate(s * (0.08 + k * 0.16)); g.fillStyle = '#fff6e8'; g.fillRect(-20, -1.6, 40, 3.2); g.restore(); }
  },
];
const SKY = [['#c8201c', '#ffb23c'], ['#1f3c9c', '#58b8ea'], ['#0f6e62', '#8fd46a'], ['#5a2a9a', '#f080b8'], ['#c84a14', '#ffd45a'], ['#173a78', '#e86a8a']];

function picture(g, i) {
  const [a, b] = SKY[i];
  const bg = g.createLinearGradient(0, 0, 0, CH);
  bg.addColorStop(0, a);
  bg.addColorStop(1, b);
  g.fillStyle = bg;
  g.fillRect(0, 0, CW, CH);
  // 背後一朵一朵的煙火
  for (const [x, y, r, n] of [[92, 104, 64, 16], [420, 104, 64, 16], [256, 40, 70, 20], [176, 52, 30, 12], [338, 52, 30, 12]])
    for (let k = 0; k < n; k++) for (const [q, s] of [[0.5, 2.6], [0.75, 3.6], [1, 4.8]]) el(g, x + Math.cos((k / n) * TAU) * r * q, y + Math.sin((k / n) * TAU) * r * q, s, s, q > 0.9 ? '#fff3c8' : '#ffd070');
  // 腳邊的浪
  for (let k = 0; k < 3; k++) {
    g.fillStyle = ['#bfe6f6', '#4f9fdc', '#1d4fa4'][k];
    g.beginPath();
    g.moveTo(0, CH);
    for (let x = 0; x <= CW; x += 8) g.lineTo(x, CH - 92 + k * 27 - 13 * Math.abs(Math.sin(x * 0.026 + k * 1.1)));
    g.lineTo(CW, CH);
    g.fill();
  }
  g.save();
  g.translate(CW / 2, CH * 0.47);
  g.scale(1.12, 1.12);
  FACE[i](g);
  g.restore();
}

export class Neputa {
  constructor() {
    this.list = [];
    this.posts = [];
  }

  /** 底邊中間的位置、朝向、大小、第幾隻動物 */
  add(x, y, z, yaw, k, i) {
    this.list.push([x, y, z, yaw, k, i % 6]);
  }

  build() {
    const tex = canvasTexture(CW * 3, CH * 2, (g) => {
      for (let i = 0; i < 6; i++) {
        g.save();
        g.translate((i % 3) * CW, (i > 2 ? 1 : 0) * CH);
        g.beginPath();
        g.rect(0, 0, CW, CH);
        g.clip();
        picture(g, i);
        g.restore();
      }
    });
    const { g, rim } = fan();
    const faces = [];
    const wood = [];
    const edge = [];
    for (let i = 0; i < rim.length; i += 6) edge.push(new THREE.Vector3(rim[i + 3], rim[i + 4], 0));
    const last = rim.length - 6;
    const path = [new THREE.Vector3(rim[0], rim[1], 0), ...edge, new THREE.Vector3(rim[last], rim[last + 1], 0)];
    const loop = new THREE.CatmullRomCurve3(path, false, 'catmullrom', 0.08);
    const frame = mergeGeometries([
      paint(new THREE.TubeGeometry(loop, 24, 0.14, 4), '#c8331c', { rough: 0.5, glow: 0.3 }),
      paint(new THREE.BoxGeometry(2.6, 0.55, 0.5).translate(0, -0.18, 0), '#e8b04a', { rough: 0.5, glow: 0.2 }),
    ]);
    for (const [x, y, z, yaw, k, i] of this.list) {
      for (const [turn, dz] of [[0, 0.2], [Math.PI, 0.2]]) {
        const f = g.clone();
        const uv = f.attributes.uv;
        for (let j = 0; j < uv.count; j++) uv.setXY(j, ((i % 3) + uv.getX(j)) / 3, ((i > 2 ? 0 : 1) + uv.getY(j)) / 2);
        faces.push(f.translate(0, 0, dz).applyMatrix4(mat4(x, y, z, 0, yaw + turn, 0, k)));
      }
      wood.push(frame.clone().applyMatrix4(mat4(x, y, z, 0, yaw, 0, k)));
    }
    const out = new THREE.Group();
    if (!faces.length) return out;
    out.add(new THREE.Mesh(mergeGeometries(faces), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.95, roughness: 0.8 }), { key: 'neputa', emissive: 'totalEmissiveRadiance *= mix(0.25, 0.62, uNight);' })));
    out.add(new THREE.Mesh(mergeGeometries([...wood, ...this.posts]), solidMaterial(true)));
    return out;
  }

  /** 高架旁邊的：兩根朱紅柱子從地面撐上來 */
  stilts(x, y, z, yaw, k, ground) {
    for (const s of [-1, 1]) {
      const px = x + Math.cos(yaw) * s * 1.5 * k;
      const pz = z - Math.sin(yaw) * s * 1.5 * k;
      const h = y - ground + 0.4;
      this.posts.push(paint(new THREE.CylinderGeometry(0.2, 0.26, h, 8).translate(px, ground + h / 2 - 0.4, pz), '#c8331c', { rough: 0.5 }));
    }
  }
}
