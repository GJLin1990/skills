// 海上的生氣：海蝕柱、棕櫚、刀旗、熱氣球、燕鷗、海豚、風帆、箱網漁場、摩天輪、渡輪、跟拍直升機、水燈與夜空煙火。
// 每一種都合成一次繪製，會動的盡量放在頂點著色器裡算。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry, lerp, clamp, noise2, smooth } from '../sim/world.js';
import { makeSurface } from '../sim/waves.js';
import { RAIL } from '../sim/ski.js';
import { patchMaterial, U } from './env.js';
import { Builder, mat4 } from './kit.js';
import { seaVert } from './rails.js';
import { KIND } from './spray.js';

const RED = '#f0431d';
const YEL = '#ffb81f';
const TEAL = '#0b8f9c';
const CREAM = '#f4eddc';
const PINK = '#e8447f';
const BLUE = '#2467c9';
const col = (c) => new THREE.Color(c);

/** 幾何標記：glow -1／-2 代表「塗實例的第一色／第二色」 */
const A = -1;
const B2 = -2;
const paint = (key, extra = {}) => ({
  key: 'paint' + key,
  vertPars: `attribute float glow; attribute vec3 aC1, aC2; varying float vGlow; varying vec3 vC1, vC2; uniform float uTimeV; ${extra.vertPars ?? ''}`,
  vert: `vGlow = glow; vC1 = aC1; vC2 = aC2; ${extra.vert ?? ''}`,
  fragPars: 'varying float vGlow; varying vec3 vC1, vC2;',
  color: 'if (vGlow < -1.5) diffuseColor.rgb = vC2; else if (vGlow < -0.5) diffuseColor.rgb = vC1;',
  emissive: `totalEmissiveRadiance += diffuseColor.rgb * (max(vGlow, 0.0) * mix(0.12, 2.6, smoothstep(0.15, 1.0, uNight)) + step(vGlow, -0.5) * ${(extra.lit ?? 0.12).toFixed(2)} * (0.4 + uNight * ${(extra.night ?? 1).toFixed(2)}));`,
  uniforms: { uTimeV: U.uTime },
});
const rideVert = () => seaVert().replace('uniform float uTime;', '');

const tag = (g, name, size, vals) => {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * size);
  for (let i = 0; i < n; i++) a.set(vals, i * size);
  g.setAttribute(name, new THREE.BufferAttribute(a, size));
  return g;
};

/* ---------------------------------------------------------------- 海蝕柱 */
const cache = new WeakMap();

/** 開闊海面兩側的玄武岩小礁。離浮欄至少 9 公尺，玩家碰不到，所以只需要畫面 */
export function seaStacks(sim) {
  if (cache.has(sim)) return cache.get(sim);
  const tr = sim.track;
  const rnd = mulberry(63);
  const out = [];
  const nb = {};
  const add = (s, off, r, top) => {
    const a = tr.at(s, 0);
    const d = off < 0 ? off - a.w - r : off + a.w + r;
    const x = a.x - a.tz * d;
    const z = a.z + a.tx * d;
    tr.nearest(x, z, -1, 0, nb);
    if (nb.dist < nb.w + r + 8.5 || sim.sea.heightAt(x, z) > -3) return;
    if (out.some((k) => Math.hypot(k.x - x, k.z - z) < k.r + r + 5)) return;
    const cols = [];
    const R = 1.5;
    const px = R * Math.sqrt(3);
    const pz = R * 1.5;
    const n = Math.ceil(r / pz) + 1;
    const el = 0.65 + rnd() * 0.35;
    const yaw = rnd() * 3;
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        const u = i * px + (j & 1 ? px / 2 : 0);
        const v = j * pz;
        const e = Math.hypot(u, v / el) / r + noise2(u * 0.2 + x, v * 0.2 + z) * 0.22;
        if (e > 1) continue;
        const h = top * smooth(1.05, 0.25, e + (rnd() - 0.5) * 0.24) + rnd() * 0.7 + 0.3;
        cols.push([x + u * Math.cos(yaw) + v * Math.sin(yaw), z - u * Math.sin(yaw) + v * Math.cos(yaw), R * 0.985, -7, h, rnd(), yaw]);
      }
    out.push({ x, z, r, top, cols });
  };
  // 沿程距離、離航道邊（正 = 右側外海）、半徑、高
  for (const k of [
    [232, 26, 4.5, 6], [618, 14, 6, 13], [650, 30, 8, 19], [690, -26, 4.5, 7], [742, 20, 5, 9], [792, 34, 8.5, 22], [842, 15, 4, 6],
    [884, -30, 5.5, 10], [930, 24, 7, 15], [985, 13, 4, 7], [1036, 34, 8, 18], [1176, 20, 6, 12], [1214, 38, 9, 21], [1262, 15, 4.5, 8],
    [1318, 28, 6.5, 14], [1392, -24, 4.5, 8], [1440, 22, 5.5, 10], [1702, -16, 4, 7],
  ]) add(...k);
  cache.set(sim, out);
  return out;
}

/* ---------------------------------------------------------------- 模型 */
function palmGeometry() {
  const b = new Builder();
  const H = 5.4;
  const at = (t) => [1.1 * t * t, H * t, 0.18 * Math.sin(t * 3)];
  for (let i = 0; i < 4; i++) b.rod(at(i / 4), at((i + 1) / 4), 0.2 - i * 0.026, i % 2 ? '#8a6f4e' : '#7a6143', 5, 0, 0.175 - i * 0.026);
  const [cx, cy, cz] = at(1);
  const pos = [];
  const color = [];
  const quad = (a, c, d, e, k) => {
    pos.push(...a, ...c, ...d, ...c, ...e, ...d);
    for (let i = 0; i < 6; i++) color.push(k.r, k.g, k.b);
  };
  const tones = ['#4f7a22', '#66912c', '#3f681f', '#7da23a'].map(col);
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * Math.PI * 2 + (f % 2) * 0.2;
    const up = f % 3 === 0 ? 0.75 : 0.42;
    const [sx, sz] = [Math.cos(a), Math.sin(a)];
    const P = (i, side) => {
      const r = i * 0.73;
      const w = side * 0.46 * Math.sin(Math.PI * (0.12 + 0.84 * (i / 4)));
      return [cx + sx * r - sz * w, cy + up * r - 0.21 * r * r - Math.abs(w) * 0.55, cz + sz * r + sx * w];
    };
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) quad(P(i, 0), P(i + 1, 0), P(i, s), P(i + 1, s), tones[(f + i) % 4]);
  }
  for (let i = 0; i < 3; i++) b.ball(0.17, mat4(cx + Math.cos(i * 2.1) * 0.24, cy - 0.22, cz + Math.sin(i * 2.1) * 0.24), '#6d4a26', 0, 5, 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // 葉面法線往上偏，才不會一片黑
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.35, 0.85, n.getZ(i) * 0.35);
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  b.add(g, null, undefined);
  return b.build();
}

function treeGeometry() {
  const b = new Builder();
  b.rod([0, -0.3, 0], [0.12, 1.7, 0], 0.17, '#5d4a35', 5, 0, 0.12);
  const blob = (r, d, x, y, z, sy, c) => b.add(new THREE.IcosahedronGeometry(r, d), mat4(x, y, z, 0.3, y, 0, 1, sy, 1), c, 0, true);
  blob(1.25, 1, 0.1, 2.5, 0, 0.95, '#3f5f26');
  blob(0.95, 0, 0.85, 2.1, 0.35, 0.85, '#4f7030');
  blob(0.9, 0, -0.75, 2.25, -0.3, 0.9, '#36541f');
  blob(0.75, 0, 0.1, 3.45, -0.1, 1, '#5b7d36');
  return b.build();
}

function balloonGeometry() {
  const b = new Builder();
  const prof = [[0.9, -8.6], [1.6, -7.6], [3.3, -5.2], [5.0, -2.4], [6.0, 0.6], [6.2, 2.6], [5.5, 5.0], [3.9, 6.8], [1.9, 7.8], [0.02, 8.1]];
  const G = 14;
  for (let k = 0; k < G; k++) {
    const g = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 2, (k / G) * Math.PI * 2, (Math.PI * 2) / G);
    b.add(g, null, '#ffffff', k % 2 ? A : B2);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.283 + 0.785;
    b.rod([Math.cos(a) * 0.9, -8.6, Math.sin(a) * 0.9], [Math.cos(a) * 0.75, -10.6, Math.sin(a) * 0.75], 0.04, '#3b3026', 4);
  }
  b.box(1.5, 1.1, 1.5, mat4(0, -11.1, 0), '#8a5f35');
  b.box(1.62, 0.18, 1.62, mat4(0, -10.55, 0), '#5f3f22');
  b.ball(0.35, mat4(0, -9.2, 0), '#ffc46b', 2, 6, 5);
  return b.build();
}

function birdGeometry() {
  const b = new Builder();
  b.add(new THREE.SphereGeometry(0.1, 6, 4), mat4(0, 0, 0, 0, 0, 0, 0.8, 0.7, 2.9), '#eef1f2');
  b.add(new THREE.ConeGeometry(0.035, 0.16, 4), mat4(0, 0, 0.34, Math.PI / 2), '#e8642a');
  const w = new THREE.BufferGeometry();
  const p = [];
  for (const s of [-1, 1]) p.push(0, 0.02, 0.13, s * 0.42, 0.02, 0.1, 0, 0.02, -0.1, s * 0.42, 0.02, 0.1, s * 0.4, 0.02, -0.07, 0, 0.02, -0.1, s * 0.42, 0.02, 0.1, s * 0.95, 0.02, -0.1, s * 0.4, 0.02, -0.07);
  w.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  w.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  b.add(w, null, '#dfe5e8');
  return b.build();
}

function dolphinGeometry() {
  const b = new Builder();
  const prof = [[0.01, -1.25], [0.07, -1.05], [0.17, -0.6], [0.27, -0.05], [0.29, 0.35], [0.22, 0.75], [0.12, 0.95], [0.075, 1.02], [0.055, 1.22], [0.01, 1.28]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(prof, 10).rotateX(Math.PI / 2);
  const n = g.attributes.position;
  const c = new Float32Array(n.count * 3);
  const top = col('#4d6879');
  const bot = col('#dfe8ea');
  for (let i = 0; i < n.count; i++) {
    const k = top.clone().lerp(bot, smooth(0.06, -0.12, n.getY(i)));
    c.set([k.r, k.g, k.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  b.add(g, null, undefined);
  const fin = (pts, cc) => {
    const f = new THREE.BufferGeometry();
    f.setAttribute('position', new THREE.Float32BufferAttribute([...pts, ...pts.slice(3, 6), ...pts.slice(0, 3), ...pts.slice(6)], 3));
    f.computeVertexNormals();
    b.add(f, null, cc);
  };
  fin([0, 0.24, 0.2, 0, 0.58, -0.28, 0, 0.2, -0.32], '#43596a');
  for (const s of [-1, 1]) {
    fin([s * 0.2, -0.06, 0.42, s * 0.62, -0.26, 0.02, s * 0.2, -0.08, 0.12], '#43596a');
    fin([0, 0.02, -1.1, s * 0.42, 0.02, -1.5, 0, 0.02, -1.32], '#43596a');
  }
  return b.build();
}

function surferGeometry() {
  const b = new Builder();
  b.add(new THREE.SphereGeometry(1, 12, 6), mat4(0, 0.05, 0, 0, 0, 0, 0.36, 0.09, 1.45), '#fbfaf4');
  b.rod([0, 0.1, 0.1], [0.12, 4.5, -0.28], 0.035, '#2b2f33', 5);
  // 帆：往下風鼓起的曲面，上下兩色
  const N = 6;
  for (let j = 0; j < N; j++) {
    const pos = [];
    const P = (u, v) => {
      const y = lerp(0.7, 4.45, v);
      const l = 2.35 * Math.pow(Math.sin(Math.PI * (0.16 + 0.8 * v)), 0.8) * (1 - v * 0.35);
      return [0.02 + 0.026 * y + Math.sin(u * Math.PI * 0.85) * 0.42 * (1 - v * 0.5), y, 0.05 - 0.085 * (y - 0.1) - u * l];
    };
    for (let i = 0; i < 4; i++) {
      const [a, c, d, e] = [P(i / 4, j / N), P((i + 1) / 4, j / N), P(i / 4, (j + 1) / N), P((i + 1) / 4, (j + 1) / N)];
      pos.push(...a, ...c, ...d, ...c, ...e, ...d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(g, null, '#ffffff', j === 1 || j === 4 ? B2 : A);
  }
  // 人往後坐著拉帆
  b.rod([-0.12, 0.12, -0.25], [-0.62, 0.95, -0.45], 0.085, '#1f2a33', 6);
  b.rod([-0.12, 0.12, -0.7], [-0.62, 0.95, -0.5], 0.085, '#1f2a33', 6);
  b.rod([-0.6, 0.9, -0.47], [-0.78, 1.55, -0.45], 0.16, RED, 7, 0, 0.18);
  b.ball(0.14, mat4(-0.82, 1.82, -0.45), '#d9a27c', 0, 8, 6);
  for (const s of [-0.25, -0.65]) b.rod([-0.74, 1.45, -0.45], [0.18, 1.45, s], 0.05, '#d9a27c', 5);
  return b.build();
}

function yachtGeometry() {
  const b = new Builder();
  b.add(new THREE.SphereGeometry(1, 14, 7, 0, 6.3, Math.PI / 2, Math.PI / 2), mat4(0, 0.85, 0.2, 0, 0, 0, 1.55, 1.25, 5.2), '#fbfaf5');
  b.add(new THREE.CylinderGeometry(1, 1, 0.1, 18), mat4(0, 0.87, 0.2, 0, 0, 0, 1.52, 1, 5.15), '#c39a66');
  b.box(3.12, 0.16, 5.4, mat4(0, 0.62, 0), '#ffffff', A);
  b.box(1.5, 0.75, 2.9, mat4(0, 1.2, 0.3), '#f6f4ec');
  b.rod([0, 0.9, 0.7], [0, 13, 0.5], 0.075, '#e9e6dc', 6);
  b.rod([0, 2.1, 0.7], [0.5, 2.1, -4.0], 0.06, '#e9e6dc', 5);
  const sail = (a, c, d, bulge, k) => {
    const pos = [];
    const M = 5;
    const P = (u, v) => a.map((_, i) => lerp(lerp(a[i], c[i], u), d[i], v) + (i === 0 ? Math.sin(Math.PI * u) * (1 - v) * bulge : 0));
    for (let j = 0; j < M; j++)
      for (let i = 0; i < 4; i++) {
        const [p, q, r, s] = [P(i / 4, j / M), P((i + 1) / 4, j / M), P(i / 4, (j + 1) / M), P((i + 1) / 4, (j + 1) / M)];
        pos.push(...p, ...q, ...r, ...q, ...s, ...r);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(g, null, '#fdfbf4', k);
  };
  sail([0, 2.2, 0.55], [0.5, 2.2, -3.9], [0, 12.6, 0.45], 0.7, 0);
  sail([0, 1.5, 5.0], [0.55, 1.7, 1.1], [0, 11.2, 0.75], 0.8, A);
  return b.build();
}

function heliGeometry() {
  const b = new Builder();
  b.add(new THREE.SphereGeometry(1, 16, 10), mat4(0, 0, 0.35, 0, 0, 0, 0.98, 0.98, 1.75), '#f5f6f4');
  b.add(new THREE.SphereGeometry(1, 14, 8), mat4(0, 0.12, 0.95, 0, 0, 0, 0.88, 0.8, 1.35), '#16242e');
  b.box(2.02, 0.3, 2.4, mat4(0, -0.3, 0.1), RED);
  b.rod([0, 0.3, -1.0], [0, 0.62, -5.0], 0.32, '#f5f6f4', 8, 0, 0.13);
  b.box(0.1, 1.5, 0.75, mat4(0, 1.05, -5.0, -0.3), RED);
  b.box(1.5, 0.07, 0.42, mat4(0, 0.62, -4.5), '#f5f6f4');
  b.rod([0, 0.9, 0.1], [0, 1.45, 0.1], 0.13, '#30363b', 6);
  for (const s of [-1, 1]) {
    b.rod([s * 0.95, -1.35, -1.1], [s * 0.95, -1.35, 1.9], 0.06, '#30363b', 5);
    for (const z of [-0.5, 1.0]) b.rod([s * 0.6, -0.7, z], [s * 0.95, -1.35, z], 0.05, '#30363b', 5);
  }
  b.ball(0.26, mat4(0, -0.95, 1.55), '#20262b', 0, 8, 6); // 攝影機雲台
  b.ball(0.12, mat4(0, -0.75, -0.9), '#ff4a3a', 2.4, 6, 5);
  return b.build();
}

function ferryGeometry() {
  const b = new Builder();
  const hull = new THREE.BoxGeometry(11, 5, 58, 1, 1, 6);
  const p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const f = z > 18 ? 1 - ((z - 18) / 11) ** 1.6 * 0.94 : 1;
    p.setX(i, p.getX(i) * f * (p.getY(i) < 0 ? 0.8 : 1));
    if (z > 18 && p.getY(i) > 0) p.setY(i, p.getY(i) + (z - 18) * 0.13);
  }
  b.add(hull, mat4(0, 1.6, 0), '#1c4d86', 0, true);
  b.box(10.6, 0.7, 47, mat4(0, 4.2, -5), CREAM);
  b.box(9.6, 2.7, 41, mat4(0, 5.9, -6), '#fbfaf5');
  b.box(8.6, 2.5, 33, mat4(0, 8.5, -7), '#fbfaf5');
  b.box(7.4, 2.4, 9, mat4(0, 10.9, 5), '#fbfaf5');
  b.box(9.66, 0.8, 37, mat4(0, 6.2, -6), '#28414f', 0.5);
  b.box(8.66, 0.8, 30, mat4(0, 8.8, -7), '#28414f', 0.5);
  b.box(7.46, 0.9, 6.6, mat4(0, 11.2, 6.4), '#28414f', 0.4);
  b.cyl(1.9, 1.6, 4.6, 14, mat4(0, 12, -13), RED);
  b.cyl(1.68, 1.62, 0.9, 14, mat4(0, 14.2, -13), '#20262b');
  b.rod([0, 12, 4], [0, 17.5, 4], 0.12, '#dddddd', 5);
  return b.build();
}

/* ---------------------------------------------------------------- 佈置 */
export class Life {
  constructor(sc) {
    const { sim, q, group } = sc;
    Object.assign(this, { sim, q, group, sc });
    this.full = q.level > 0;
    this.srf = makeSurface();
    this.#stacks();
    this.#palms();
    this.#flags();
    this.#balloons();
    this.#birds();
    this.#dolphins();
    this.#sailing();
    this.#floating();
    this.#wheel();
    this.#ferry();
    this.#heli();
    this.#lanterns();
    this.#nightworks();
    this.#surfPoints();
  }

  #inst(geo, mat, list, colors) {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((x, i) => m.setMatrixAt(i, x));
    m.count = list.length;
    if (colors)
      ['aC1', 'aC2'].forEach((k, j) => geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(colors.flatMap((c) => col(c[j]).toArray())), 3)));
    this.group.add(m);
    return m;
  }

  /** 離整條賽道多遠（扣掉航道半寬） */
  #gap(x, z) {
    const n = this.sim.track.nearest(x, z, -1, 0, {});
    return n.dist - n.w;
  }

  #pt(s, off) {
    const a = this.sim.track.at(s, 0, {});
    const o = off < 0 ? off - a.w : off + a.w;
    return { x: a.x - a.tz * o, z: a.z + a.tx * o, yaw: a.yaw, a };
  }

  #stacks() {
    this.stacks = seaStacks(this.sim);
    this.sc.columnsOf(this.stacks.flatMap((k) => k.cols));
  }

  #palms() {
    const rnd = mulberry(52);
    const { sim } = this;
    const h = (x, z) => sim.sea.heightAt(x, z);
    const palms = [];
    const trees = [];
    const seen = [];
    const far = (x, z, d) => {
      if (seen.some((p) => Math.hypot(p[0] - x, p[1] - z) < d)) return false;
      seen.push([x, z]);
      return true;
    };
    const put = (list, x, z, sc) => {
      const y = h(x, z);
      if (y < 1.1 || this.#gap(x, z) < 7) return;
      list.push(mat4(x, y - 0.15, z, 0, rnd() * 6.283, 0, sc));
    };
    // 碼頭後方一整排、沙洲與沙灘上
    for (let x = -168; x < 82; x += 8.5) put(palms, x + rnd() * 3, 303.5 + rnd() * 4, 1.15 + rnd() * 0.4);
    const L = sim.track.length;
    const nP = [40, 75, 130][this.q.level];
    const nT = [50, 100, 210][this.q.level];
    for (let i = 0; i < 6000 && palms.length < nP; i++) {
      const p = this.#pt(rnd() * L, (rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 75));
      const y = h(p.x, p.z);
      if (y > 1.2 && y < 4.6 && far(p.x, p.z, 4.5)) put(palms, p.x, p.z, 0.85 + rnd() * 0.65);
    }
    for (let i = 0; i < 9000 && trees.length < nT; i++) {
      const p = this.#pt(rnd() * L, (rnd() < 0.5 ? -1 : 1) * (8 + rnd() * 110));
      const y = h(p.x, p.z);
      if (y > 3.2 && noise2(p.x * 0.02, p.z * 0.02) > -0.25 && far(p.x, p.z, 3.2)) put(trees, p.x, p.z, 0.8 + rnd() * 0.9);
    }
    const sway = (k) => ({
      key: 'sway' + k,
      vertPars: 'uniform float uTimeV;',
      vert: `{ float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4; float hh = max(position.y, 0.0); transformed.x += (sin(uTimeV * 1.5 + ph) + 0.4 * sin(uTimeV * 3.7 + ph * 2.0 + position.z)) * hh * hh * ${k}; transformed.z += cos(uTimeV * 1.2 + ph) * hh * hh * ${k} * 0.6; }`,
      uniforms: { uTimeV: U.uTime },
    });
    const mk = (k) => patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), sway(k));
    // 分區塊，看不到的整批略過
    for (const [geo, mat, list, mirror] of [[palmGeometry(), mk('0.0052'), palms, true], [treeGeometry(), mk('0.0035'), trees, false]]) {
      const cells = new Map();
      for (const m of list) {
        const k = `${Math.floor(m.elements[12] / 240)},${Math.floor(m.elements[14] / 240)}`;
        cells.has(k) ? cells.get(k).push(m) : cells.set(k, [m]);
      }
      for (const l of cells.values()) {
        const m = this.#inst(geo, mat, l);
        m.computeBoundingSphere();
        m.userData.noMirror = !mirror || this.q.level < 2;
      }
    }
  }

  #flags() {
    const { sim } = this;
    const b = new Builder();
    b.cyl(0.42, 0.42, 0.35, 8, mat4(0, 0.05, 0), '#20262b');
    b.rod([0, 0, 0], [0, 4.6, 0], 0.045, '#e9ecee', 5, 0, 0.03);
    // 刀旗：沿旗桿彎出去的長布條
    const N = 8;
    for (let j = 0; j < N; j++) {
      const P = (u, v) => [0, lerp(1.0, 4.95, v), -u * 1.05 * (v > 0.86 ? Math.cos(((v - 0.86) / 0.14) * 1.4) : lerp(0.86, 1, v))];
      const pos = [];
      for (let i = 0; i < 2; i++) {
        const [a, c, d, e] = [P(i / 2, j / N), P((i + 1) / 2, j / N), P(i / 2, (j + 1) / N), P((i + 1) / 2, (j + 1) / N)];
        pos.push(...a, ...c, ...d, ...c, ...e, ...d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      b.add(g, null, '#ffffff', j === 2 || j === 5 ? B2 : A);
    }
    const mat = patchMaterial(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }),
      paint('flag', {
        vertPars: `uniform float uTime; ${rideVert()}`,
        vert: `{ vec2 o = instanceMatrix[3].xz; float ph = o.x * 0.9 + o.y * 0.7; transformed.x += sin(uTimeV * 6.5 + position.z * 3.4 + ph) * 0.2 * -position.z; transformed.z *= 0.93 + 0.07 * sin(uTimeV * 5.0 + ph); transformed.y += ride(o).y * step(instanceMatrix[3].y, 0.5); }`,
        lit: 0.22,
        night: 1.6,
      }),
    );
    const sets = [[RED, '#ffffff'], [YEL, '#14181c'], [TEAL, '#ffffff'], [PINK, YEL], [BLUE, '#ffffff']];
    const at = [];
    const cc = [];
    const L = sim.track.length;
    // 起跑直線、每座拱門前後、跳台前：密集插旗，飛過去才有速度感
    const near = (s) => {
      const d = (u) => Math.abs(((s - u + L * 1.5) % L) - L / 2);
      return s < 190 || s > L - 90 || sim.gates.some((g) => d(g.s) < 46) || sim.ramps.some((r) => d(r.s - 26) < 32) || (s > 1470 && s < 1600);
    };
    const step = this.full ? 7.5 : 15;
    for (let s = 4, i = 0; s < L; s += step, i++) {
      if (!near(s)) continue;
      for (const side of [-1, 1]) {
        const p = this.#pt(s, side * (RAIL.at + 1.5));
        if (sim.sea.heightAt(p.x, p.z) > -0.6) continue;
        if (sim.gates.some((g) => Math.abs(g.s - s) < 7) || sim.boats.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < 7)) continue;
        at.push(mat4(p.x, 0, p.z, 0, p.yaw + side * 1.2, 0, 1.05));
        cc.push(sets[Math.floor(i / 5) % sets.length]);
      }
    }
    this.#inst(b.build(), mat, at, cc).frustumCulled = false;
  }

  #balloons() {
    const mat = patchMaterial(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }),
      paint('ball', { vert: '{ float ph = instanceMatrix[3].x; transformed.y += sin(uTimeV * 0.45 + ph) * 0.35; transformed.x += sin(uTimeV * 0.21 + ph) * 0.5; }', lit: 0.16, night: 5 }),
    );
    const sets = [[RED, YEL], [TEAL, '#ffffff'], [PINK, '#ffd9e6'], [BLUE, YEL], ['#ffffff', RED], [YEL, '#7a3fa8'], ['#46a35a', '#fff2c4']];
    // 沿程、右偏、高、大小：擺在彎道外側的正前方，直線上一抬頭就看得到
    const spots = [[150, 78, 46, 1.25], [215, 150, 70, 1.5], [330, 128, 60, 1.2], [420, -96, 78, 1.35], [560, 84, 58, 1.2], [700, 104, 62, 1.45], [850, -88, 48, 1.2], [905, 120, 84, 1.6], [1085, 92, 54, 1.25], [1240, 120, 74, 1.5], [1345, -84, 50, 1.2], [1500, 104, 62, 1.35], [1625, -78, 56, 1.25], [1805, 86, 66, 1.45], [1900, -96, 52, 1.2], [2010, 128, 80, 1.55]];
    const list = this.full ? spots : spots.filter((_, i) => i % 2 === 0);
    this.#inst(balloonGeometry(), mat, list.map(([s, o, y, k]) => { const p = this.#pt(s, o); return mat4(p.x, y, p.z, 0, s, 0, k); }), list.map((_, i) => sets[i % sets.length])).frustumCulled = false;
  }

  #birds() {
    const rnd = mulberry(17);
    const g = birdGeometry();
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), {
      key: 'bird',
      vertPars: 'attribute vec4 aB; uniform float uTimeV;',
      vert: `{
        float t = uTimeV * aB.y + aB.z;
        float glide = smoothstep(-0.2, 0.5, sin(uTimeV * 0.6 + aB.z * 3.0));
        transformed.y += abs(position.x) * sin(uTimeV * 9.0 + aB.z * 9.0) * 0.55 * glide + abs(position.x) * 0.18;
        float s = sin(t), c = cos(t); float dir = sign(aB.y);
        // 沿圓周飛，身體朝切線、往圓心傾
        transformed.y += transformed.x * 0.35 * dir;
        transformed = vec3(transformed.x * c * dir + transformed.z * -s * dir, transformed.y, -transformed.x * s * dir * -1.0 * -1.0 + transformed.z * c * dir);
        transformed += vec3(c, 0.0, s) * aB.x + vec3(0.0, sin(uTimeV * 0.7 + aB.z * 5.0) * aB.w, 0.0);
      }`,
      uniforms: { uTimeV: U.uTime },
    });
    const list = [];
    const ab = [];
    for (const [s, off, y, n] of [[90, -26, 13, 7], [300, 20, 17, 8], [450, 4, 19, 12], [520, -6, 22, 10], [800, 26, 16, 8], [1050, 22, 20, 8], [1220, 30, 17, 9], [1560, -30, 14, 7], [1735, 10, 26, 10]]) {
      const p = this.#pt(s, off);
      const spin = rnd() < 0.5 ? -1 : 1;
      for (let i = 0; i < (this.full ? n : n >> 1); i++) {
        const r = 7 + rnd() * 17;
        list.push(mat4(p.x + rnd() * 8, y + rnd() * 9, p.z + rnd() * 8, 0, 0, 0, 1.25 + rnd() * 0.5));
        ab.push(r / 1.4, (spin * (6.5 + rnd() * 2)) / r, rnd() * 6.283, 0.8 + rnd());
      }
    }
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(ab), 4));
    const m = this.#inst(g, mat, list);
    m.frustumCulled = false;
    m.userData.noMirror = true;
  }

  /* 海豚：每隻固定週期躍出水面；入水、出水時由 CPU 補水花 */
  #dolphins() {
    const rnd = mulberry(23);
    const g = dolphinGeometry();
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28 }), {
      key: 'dolphin',
      vertPars: 'attribute vec2 aD; uniform float uTimeV;',
      vert: `{
        float u = fract(uTimeV / aD.x + aD.y) * aD.x / 1.25;
        float v = clamp(u, 0.0, 1.0);
        float pitch = (0.5 - v) * 2.3;
        transformed.y += sin(v * 3.14159) * 0.1 * position.z * position.z * -1.0;
        float sp = sin(pitch), cp = cos(pitch);
        transformed = vec3(transformed.x, transformed.y * cp + transformed.z * sp, -transformed.y * sp + transformed.z * cp);
        transformed += vec3(0.0, sin(v * 3.14159) * 2.5 - 0.95 - step(1.0, u) * 6.0, (v - 0.5) * 6.4);
      }`,
      uniforms: { uTimeV: U.uTime },
    });
    this.pod = [];
    for (const [s, off] of [[236, -12], [640, -13], [716, 12], [866, -12], [1010, -13], [1196, -12], [1352, 12], [1420, -13], [1860, -12]]) {
      const ph = rnd();
      for (let i = 0; i < 3; i++) {
        const p = this.#pt(s + i * 3.4, off + Math.sign(off) * i * 1.7);
        if (this.sim.sea.heightAt(p.x, p.z) > -2.2) continue;
        this.pod.push({ x: p.x, z: p.z, fx: Math.sin(p.yaw), fz: Math.cos(p.yaw), yaw: p.yaw, T: 4.6, ph: ph - i * 0.045, k: 1.15 - i * 0.1 });
      }
    }
    g.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(this.pod.flatMap((d) => [d.T, d.ph + 4])), 2));
    const m = this.#inst(g, mat, this.pod.map((d) => mat4(d.x, 0, d.z, 0, d.yaw, 0, d.k)));
    m.frustumCulled = false;
    m.userData.noMirror = true;
  }

  /* 風浪板與帆船：在航道外側來回，跟著真的浪起伏 */
  #sailing() {
    const sets = [[PINK, YEL], [TEAL, '#ffffff'], [YEL, RED], [BLUE, '#ffffff'], ['#7a3fa8', PINK], [RED, '#ffffff'], ['#46a35a', YEL]];
    const mk = (geo, spec, key, cc) => {
      const mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), paint(key, { lit: 0.2, night: 0.7 }));
      const items = [];
      spec.forEach(([s, off, v], i) => {
        const p = this.#pt(s, off);
        // 試著往兩頭走，找出水夠深、離航道夠遠的一段
        const [fx, fz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
        const ok = (d) => this.sim.sea.heightAt(p.x + fx * d, p.z + fz * d) < -2 && this.#gap(p.x + fx * d, p.z + fz * d) > 9 && !this.stacks.some((k) => Math.hypot(k.x - p.x - fx * d, k.z - p.z - fz * d) < k.r + 5);
        if (!ok(0)) return;
        let a = 0;
        let b = 0;
        while (b < 90 && ok(b + 6)) b += 6;
        while (a > -90 && ok(a - 6)) a -= 6;
        if (b - a < 24) return;
        items.push({ x: p.x, z: p.z, fx, fz, yaw: p.yaw, a, b, v, ph: i * 13.7, cc: cc[i % cc.length] });
      });
      const m = this.#inst(geo, mat, items.map(() => mat4()), items.map((k) => k.cc));
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.userData.items = items;
      return m;
    };
    const surf = [[40, -20, 8], [120, -30, 7.5], [185, 24, 8], [262, -18, 8], [668, -18, 9], [770, -24, 9], [905, -20, 8.5], [960, 22, 9], [1090, -22, 8], [1290, -16, 9], [1470, 18, 8], [1545, 20, 7], [1640, -20, 7], [1850, 20, 7], [1950, -22, 8]];
    const yacht = [[70, -62, 3], [170, -90, 2.6], [600, 70, 3.2], [735, 60, 3], [880, 70, 2.8], [1130, 78, 3], [1300, 74, 3.2], [1520, 70, 2.6], [1930, -60, 2.8]];
    this.sails = [mk(surferGeometry(), this.full ? surf : surf.filter((_, i) => i % 2 === 0), 'surf', sets), mk(yachtGeometry(), yacht, 'yacht', [[RED, RED], [TEAL, TEAL], [YEL, YEL], [BLUE, BLUE]])];
  }

  /* 漂在水上的靜物：箱網漁場、觀賽平臺、充氣海龜。每件各自跟著腳下的浪走 */
  #floating() {
    const parts = [];
    const put = (b, x, z, yaw, k = 1, join = false) => {
      const g = b.build();
      g.applyMatrix4(mat4(x, 0, z, 0, yaw, 0, k));
      const t = tag(g, 'aRoot', 2, [x, z]);
      join && parts.length ? parts.at(-1).push(t) : parts.push([t]);
    };
    // 箱網漁場：六個網圈和一間管理小屋
    const cage = () => {
      const b = new Builder();
      for (const [r, y, c] of [[5.6, 0.18, '#15191d'], [5.1, 0.18, '#15191d'], [5.35, 1.15, YEL]]) b.add(new THREE.TorusGeometry(r, y > 1 ? 0.07 : 0.2, 5, 26), mat4(0, y, 0, Math.PI / 2), c);
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * 6.283;
        b.rod([Math.cos(a) * 5.35, 0.2, Math.sin(a) * 5.35], [Math.cos(a) * 5.35, 1.15, Math.sin(a) * 5.35], 0.05, YEL, 4);
        if (i % 3 === 0) b.ball(0.42, mat4(Math.cos(a) * 6.1, 0.15, Math.sin(a) * 6.1), RED, 0, 8, 6);
      }
      return b;
    };
    const hut = () => {
      const b = new Builder();
      b.box(9, 0.5, 9, mat4(0, 0.55, 0), '#8d7048');
      for (const x of [-3.6, 0, 3.6]) for (const z of [-3.6, 3.6]) b.add(new THREE.CylinderGeometry(0.55, 0.55, 2, 9), mat4(x, 0.1, z, Math.PI / 2), '#1f62a8');
      b.box(4.4, 2.5, 4, mat4(-1, 2.05, -1), '#f2ead6');
      b.box(5.2, 0.2, 4.9, mat4(-1, 3.45, -1, 0.09), RED);
      b.box(1.2, 0.8, 0.1, mat4(-1.8, 2.3, 1.03), '#ffd98a', 1.4);
      b.box(0.9, 1.8, 0.1, mat4(0.2, 1.7, 1.03), '#4c6b78');
      b.rod([3.6, 0.8, 3.6], [3.6, 5, 3.6], 0.06, '#e8e6dd', 5);
      b.box(0.06, 0.8, 1.3, mat4(3.6, 4.5, 2.9), YEL);
      for (const [x, z, c] of [[2.6, 0, '#1a7f86'], [2.9, 1.3, RED], [2.5, -2.4, '#1a7f86']]) b.cyl(0.42, 0.42, 1.0, 8, mat4(x, 1.3, z), c);
      return b;
    };
    const F = this.#pt(1362, 34);
    const fy = F.yaw;
    const loc = (u, v) => [F.x + Math.cos(fy) * -u + Math.sin(fy) * v, F.z + Math.sin(fy) * u + Math.cos(fy) * v];
    for (let i = 0; i < 6; i++) {
      const [x, z] = loc((i % 2) * 14, Math.floor(i / 2) * 14 - 14);
      if (this.#gap(x, z) > 9 && this.sim.sea.heightAt(x, z) < -1.5) put(cage(), x, z, 0, 1, true);
    }
    {
      const [x, z] = loc(7, 26);
      if (this.#gap(x, z) > 9) put(hut(), x, z, fy + 0.4, 1, true);
    }
    // 觀賽平臺：跳台旁的大螢幕、遮陽傘和一船觀眾
    const rnd = mulberry(5);
    const barge = () => {
      const b = new Builder();
      b.box(22, 1.3, 8, mat4(0, 0.35, 0), '#2b343b');
      b.box(22.1, 0.35, 8.1, mat4(0, 0.85, 0), YEL);
      b.box(21.4, 0.2, 7.4, mat4(0, 1.08, 0), '#c7a873');
      b.box(20, 0.7, 1.5, mat4(0, 1.5, -2.6), '#e7dfcb');
      b.box(20, 1.4, 1.5, mat4(0, 1.85, -1.1), '#d9d0ba');
      const tones = [RED, YEL, TEAL, PINK, BLUE, '#ffffff', '#46a35a'];
      for (let i = 0; i < 42; i++) {
        const row = i % 3;
        const x = -9.4 + (i / 42) * 18.8 + rnd() * 0.5;
        const y = [1.18, 1.85, 2.55][row];
        const z = [-4 + 0.7, -2.6, -1.1][row];
        const c = tones[(rnd() * tones.length) | 0];
        b.add(new THREE.CapsuleGeometry(0.24, 0.45, 2, 6), mat4(x, y + 0.5, z), c);
        b.ball(0.2, mat4(x, y + 1.08, z), '#dba883', 0, 6, 5);
        if (rnd() < 0.5) b.rod([x + 0.2, y + 0.7, z], [x + 0.35, y + 1.35, z - 0.1], 0.06, '#dba883', 4);
      }
      // 大螢幕
      for (const x of [-4.6, 4.6]) b.rod([x, 1, 2.6], [x, 9.4, 2.6], 0.2, '#20272d', 6);
      b.box(10.6, 5.2, 0.5, mat4(0, 7, 2.6), '#0c1115');
      b.box(10, 4.6, 0.06, mat4(0, 7, 2.31), '#10384a', 1.2);
      for (let i = 0; i < 4; i++) b.box(1.7, 0.75, 0.05, mat4(-3.6 + i * 2.4, 5.9 + (i % 2) * 0.5 + i * 0.35, 2.26), [RED, YEL, '#ffffff', '#29d9ff'][i], 1.6);
      b.box(7.5, 0.24, 0.05, mat4(-0.4, 8.75, 2.26), '#ffffff', 1.4);
      for (const [x, c] of [[-8.6, RED], [8.6, TEAL]]) {
        b.rod([x, 1.1, 1.6], [x, 4, 1.6], 0.06, '#f0eee6', 5);
        b.cyl(2.1, 0.05, 0.9, 8, mat4(x, 4.2, 1.6), c, 0.1, true);
      }
      return b;
    };
    for (const [s, off] of [[868, 15], [1006, -16], [206, 17]]) {
      const p = this.#pt(s, off);
      if (this.#gap(p.x, p.z) < 8 || this.sim.sea.heightAt(p.x, p.z) > -1.2) continue;
      put(barge(), p.x, p.z, p.yaw + (off > 0 ? -Math.PI / 2 : Math.PI / 2));
    }
    // 充氣海龜（澎湖綠蠵龜）
    const turtle = () => {
      const b = new Builder();
      b.add(new THREE.SphereGeometry(1, 18, 9, 0, 6.3, 0, 1.7), mat4(0, 0.7, 0, 0, 0, 0, 4.4, 3.0, 5.2), '#3f8f4e');
      for (let i = 0; i < 7; i++) {
        const a = (i / 6) * 6.283;
        const r = i === 6 ? 0 : 0.6;
        b.add(new THREE.SphereGeometry(1, 8, 5), mat4(Math.cos(a) * r * 3.7, i === 6 ? 3.62 : 3.0, Math.sin(a) * r * 4.4, Math.sin(a) * r * 0.75, 0, -Math.cos(a) * r * 0.75, 1.2, 0.3, 1.3), '#a5d86a');
      }
      b.add(new THREE.TorusGeometry(1, 0.13, 7, 24), mat4(0, 0.55, 0, Math.PI / 2, 0, 0, 4.6, 5.4, 3.4), '#e8dfa8');
      b.ball(1.55, mat4(0, 1.8, 6.6), '#9ed36a', 0, 14, 10);
      for (const s of [-1, 1]) {
        b.ball(0.36, mat4(s * 0.85, 2.4, 7.65), '#ffffff', 0, 8, 6);
        b.ball(0.2, mat4(s * 0.92, 2.44, 7.95), '#10161a', 0, 8, 6);
        b.add(new THREE.SphereGeometry(1, 10, 6), mat4(s * 5.2, 0.55, 2.6, 0, s * 0.6, 0, 2.6, 0.45, 1.15), '#9ed36a');
        b.add(new THREE.SphereGeometry(1, 10, 6), mat4(s * 4.2, 0.5, -4.2, 0, s * -0.7, 0, 1.7, 0.4, 0.95), '#9ed36a');
      }
      return b;
    };
    {
      const p = this.#pt(1592, 17);
      put(turtle(), p.x, p.z, p.yaw + Math.PI + 0.5, 1.05);
    }
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }), {
      key: 'floaty',
      vertPars: `attribute float glow; attribute vec2 aRoot; varying float vGlow; ${seaVert()}`,
      vert: 'vGlow = glow; { float a = ride(aRoot).y, bx = ride(aRoot + vec2(4.0, 0.0)).y - a, bz = ride(aRoot + vec2(0.0, 4.0)).y - a; vec2 d = transformed.xz - aRoot; transformed.y += a + (d.x * bx + d.y * bz) * 0.16; }',
      fragPars: 'varying float vGlow;',
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * mix(0.25, 2.2, smoothstep(0.15, 1.0, uNight));',
    });
    for (const list of parts) {
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      m.geometry.computeBoundingSphere();
      m.geometry.boundingSphere.radius += 2; // 浪會把它抬高
      this.group.add(m);
    }
  }

  /* 漁港摩天輪：輪子自轉，車廂永遠朝下 */
  #wheel() {
    const R = 17;
    const b = new Builder();
    for (const z of [-1.5, 1.5]) {
      b.add(new THREE.TorusGeometry(R, 0.24, 6, 48), mat4(0, 0, z), '#f4f1e8', 0.5);
      b.add(new THREE.TorusGeometry(R * 0.62, 0.13, 5, 36), mat4(0, 0, z), '#f4f1e8', 0.2);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 6.283;
        b.rod([0, 0, z], [Math.cos(a) * R, Math.sin(a) * R, z], 0.08, i % 2 ? RED : '#f4f1e8', 4);
        b.ball(0.34, mat4(Math.cos(a) * R, Math.sin(a) * R, z * 1.25), [YEL, '#ff5a7a', '#29d9ff'][i % 3], 2.6, 6, 5);
      }
    }
    b.rod([0, 0, -2.4], [0, 0, 2.4], 0.6, '#2b343b', 10);
    const parts = [tag(b.build(), 'aCab', 3, [0, 0, 1])];
    const cc = [RED, YEL, TEAL, PINK, BLUE, '#46a35a', '#ffffff', '#7a3fa8'];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283 + 0.196;
      const c = new Builder();
      c.rod([0, 0, -1.4], [0, 0, 1.4], 0.1, '#2b343b', 5);
      c.box(2.2, 1.0, 2.1, mat4(0, -2.3, 0), cc[i % 8], 0.15);
      c.box(2.0, 1.0, 1.9, mat4(0, -1.35, 0), '#2a4654', 0.6);
      c.box(2.3, 0.22, 2.2, mat4(0, -0.75, 0), cc[i % 8], 0.15);
      parts.push(tag(c.build(), 'aCab', 3, [Math.cos(a) * R, Math.sin(a) * R, 0]));
    }
    const s = new Builder(); // 支架（不轉）
    for (const z of [-2.9, 2.9]) for (const x of [-8, 8]) s.rod([x, -R - 4.5, z * 1.5], [0, 0, z * 0.8], 0.42, '#f4f1e8', 7);
    s.box(22, 1.2, 12, mat4(0, -R - 4, 0), '#c9c2b2');
    s.box(5, 2.6, 4, mat4(8, -R - 2.4, 6), TEAL, 0.1);
    parts.push(tag(s.build(), 'aCab', 3, [0, 0, 2]));
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), {
      key: 'wheel',
      vertPars: 'attribute float glow; attribute vec3 aCab; varying float vGlow; uniform float uTimeV;',
      vert: '{ vGlow = glow; float a = uTimeV * 0.16, s = sin(a), c = cos(a); if (aCab.z < 0.5) transformed.xy += vec2(aCab.x * c - aCab.y * s, aCab.x * s + aCab.y * c); else if (aCab.z < 1.5) transformed.xy = vec2(transformed.x * c - transformed.y * s, transformed.x * s + transformed.y * c); }',
      fragPars: 'varying float vGlow;',
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * mix(0.12, 2.8, smoothstep(0.15, 1.0, uNight));',
      uniforms: { uTimeV: U.uTime },
    });
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    const [x, z] = [104, 322];
    m.position.set(x, Math.max(2, this.sim.sea.heightAt(x, z)) + R + 4, z);
    m.rotation.y = 0.42;
    this.group.add(m);
  }

  #ferry() {
    const g = ferryGeometry();
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), {
      key: 'ferry',
      vertPars: 'attribute float glow; varying float vGlow;',
      vert: 'vGlow = glow;',
      fragPars: 'varying float vGlow;',
      emissive: 'totalEmissiveRadiance += mix(vec3(0.0), vec3(1.0, 0.78, 0.42), step(0.01, vGlow)) * vGlow * 1.6 * smoothstep(0.15, 1.0, uNight);',
    });
    this.ferry = new THREE.Mesh(g, mat);
    this.group.add(this.ferry);
  }

  #heli() {
    this.heli = new THREE.Group();
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }), {
      key: 'heli',
      vertPars: 'attribute float glow; varying float vGlow;',
      vert: 'vGlow = glow;',
      fragPars: 'varying float vGlow;',
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.08 + vGlow * (0.6 + 2.0 * uNight) * step(0.5, fract(uTime * 1.3)));',
    });
    const disc = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime },
      vertexShader: 'varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uTime; void main(){ float r = length(vP); if (r > 1.0) discard; float a = atan(vP.y, vP.x) * 2.0 + uTime * 31.0; float bl = pow(0.5 + 0.5 * cos(a), 6.0); gl_FragColor = vec4(vec3(0.09, 0.10, 0.11), (0.1 + 0.5 * bl) * smoothstep(1.0, 0.93, r) * smoothstep(0.03, 0.08, r)); }`,
    });
    const rot = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 10.6).rotateX(-Math.PI / 2), disc);
    rot.position.set(0, 1.5, 0.1);
    rot.renderOrder = 8;
    rot.userData.noMirror = true;
    this.heli.add(new THREE.Mesh(heliGeometry(), mat), rot);
    this.group.add(this.heli);
  }

  /* 水燈：只有晚上才點亮 */
  #lanterns() {
    const rnd = mulberry(71);
    const b = new Builder();
    b.cyl(0.5, 0.5, 0.14, 8, mat4(0, 0.1, 0), '#7a5a34');
    b.cyl(0.3, 0.38, 0.62, 6, mat4(0, 0.5, 0), '#ffffff', A);
    const at = [];
    const cc = [];
    const L = this.sim.track.length;
    for (let i = 0; i < 2600 && at.length < (this.full ? 190 : 80); i++) {
      const s = rnd() * L;
      const p = this.#pt(s, (rnd() < 0.5 ? -1 : 1) * (RAIL.at + 2.4 + rnd() * rnd() * 34));
      if (noise2(s * 0.012, 3) < -0.1 || this.sim.sea.heightAt(p.x, p.z) > -0.9 || this.#gap(p.x, p.z) < 3.5) continue;
      at.push(mat4(p.x, 0, p.z, 0, rnd() * 3, 0, 1 + rnd() * 0.6));
      cc.push([['#ff9a3c', '#ffb457', '#ff6f4a', '#ffd27a'][(rnd() * 4) | 0], '#ffffff']);
    }
    const mat = patchMaterial(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      paint('lamp', { vertPars: `uniform float uTime; uniform float uNightV; ${rideVert()}`, vert: '{ vec2 o = instanceMatrix[3].xz; transformed *= step(0.5, uNightV); transformed.y += ride(o).y; }', lit: 0.5, night: 4.2 }),
    );
    const hook = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh) => {
      hook(sh);
      sh.uniforms.uNightV = U.uNight;
    };
    this.lantern = this.#inst(b.build(), mat, at, cc);
    this.lantern.frustumCulled = false;
  }

  /* 花火夜：遠處輪流升空的煙火，全部在頂點著色器裡算 */
  #nightworks() {
    const S = this.full ? 6 : 3;
    const n = this.full ? 170 : 90;
    const g = new THREE.BufferGeometry();
    const a = [];
    const rnd = mulberry(99);
    const spots = [[-10, 372], [66, 400], [-190, 380], [-40, -420], [330, 110], [-420, -30]];
    const o = [];
    for (let k = 0; k < S; k++)
      for (let i = 0; i < n; i++) {
        const y = 1 - (2 * (i + 0.5)) / n;
        const r = Math.sqrt(1 - y * y);
        a.push(Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r);
        o.push(spots[k][0], spots[k][1], k / S + rnd() * 0.04, rnd());
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    g.setAttribute('aO', new THREE.Float32BufferAttribute(o, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime },
      vertexShader: /* glsl */ `
        attribute vec4 aO; uniform float uTime; varying vec3 vC;
        float h(float n) { return fract(sin(n * 91.7) * 43758.5); }
        void main() {
          float T = 5.2, x = uTime / T + aO.z; float id = floor(x) + floor(aO.z * 97.0) * 13.0; float t = fract(x) * T;
          vec3 c = vec3(aO.x + (h(id) - 0.5) * 70.0, 74.0 + h(id + 3.0) * 46.0, aO.y + (h(id + 7.0) - 0.5) * 50.0);
          float R = 24.0 + 20.0 * h(id + 11.0);
          float rise = 1.3; vec3 p; float a;
          if (t < rise) { float u = t / rise; p = vec3(c.x, c.y * (1.0 - (1.0 - u) * (1.0 - u)) - aO.w * 3.0, c.z); a = step(0.93, aO.w) * 0.8; }
          else { float u = t - rise; float e = 1.0 - exp(-u * 2.2); p = c + position * R * e * (0.9 + 0.2 * aO.w); p.y -= u * u * 2.6; a = pow(max(0.0, 1.0 - u / 3.3), 1.6) * (0.65 + 0.35 * sin(u * 40.0 + aO.w * 60.0) * smoothstep(1.2, 2.4, u)); }
          float m = h(id + 5.0);
          vec3 k = m < 0.25 ? vec3(1.0, 0.36, 0.2) : m < 0.5 ? vec3(1.0, 0.76, 0.25) : m < 0.75 ? vec3(0.25, 0.8, 1.0) : vec3(1.0, 0.32, 0.72);
          vC = mix(k, vec3(1.0, 0.93, 0.8), step(0.72, aO.w)) * a * 5.0;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = a < 0.01 ? 0.0 : clamp(projectionMatrix[1][1] * 620.0 / -mv.z, 1.5, 9.0);
        }`,
      fragmentShader: `varying vec3 vC; void main(){ vec2 q = gl_PointCoord - 0.5; float f = max(0.0, 1.0 - dot(q, q) * 4.0); gl_FragColor = vec4(vC * f * f, f * f);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    this.nightFx = new THREE.Points(g, mat);
    this.nightFx.frustumCulled = false;
    this.nightFx.renderOrder = 8;
    this.group.add(this.nightFx);
  }

  /** 浪會拍上去的石頭位置：崖腳、海蝕柱、橋墩 */
  #surfPoints() {
    const pts = [];
    const nb = {};
    const { sim } = this;
    for (const c of sim.columns) {
      const sh = sim.sea.shoreAt(c[0], c[1]);
      if (sh < -1.6 || sh > 0.7) continue;
      sim.track.nearest(c[0], c[1], -1, 0, nb);
      if (nb.dist < nb.w + 34) pts.push([c[0], c[1], 1.6, Math.min(1.5, c[4] / 4)]);
    }
    for (const k of this.stacks) for (let i = 0; i < 9; i++) pts.push([k.x + Math.cos(i * 0.7) * k.r, k.z + Math.sin(i * 0.7) * k.r, 1.5, 1.6]);
    for (const [x, z] of sim.piers) for (let i = 0; i < 4; i++) pts.push([x + Math.cos(i * 1.57) * 2.6, z + Math.sin(i * 1.57) * 2.6, 0.6, 1]);
    this.surf = pts;
    this.surfT = 0;
  }

  #splash(spray, x, y, z, power, dx, dz) {
    const n = Math.round((10 + power * 14) * this.q.sprayGain);
    for (let i = 0; i < n; i++) {
      const mist = Math.random() < 0.6;
      const o = Math.random() * 2.2;
      const j = () => (Math.random() - 0.5) * 2.4;
      spray.emit(x + j() * 0.7, y + 0.1, z + j() * 0.7, dx * o + j(), (2.6 + Math.random() * 5) * power * (mist ? 0.9 : 1.25), dz * o + j(), mist ? 0.9 + Math.random() * 0.7 : 0.9 + Math.random() * 0.6, mist ? 0.7 + Math.random() * 0.9 * power : 0.03 + Math.random() * 0.04, mist ? KIND.MIST : KIND.DROP);
    }
  }

  update(t, dt, cam, spray) {
    const { sim } = this;
    const night = U.uNight.value;
    this.nightFx.visible = this.lantern.visible = night > 0.5;
    const time = U.uTime.value;
    for (const m of this.sails) {
      const big = m === this.sails[1];
      m.userData.items.forEach((k, i) => {
        const len = k.b - k.a;
        const f = (((time * k.v) / len + k.ph) % 2 + 2) % 2;
        const fwd = f < 1;
        const d = k.a + (fwd ? f : 2 - f) * len;
        const x = k.x + k.fx * d;
        const z = k.z + k.fz * d;
        const s = sim.waves.surface(x, z, sim.t, this.srf);
        // 掉頭：在兩端轉身
        const edge = Math.min(1, Math.min(f % 1, 1 - (f % 1)) * len / 7);
        const yaw = k.yaw + (fwd ? 0 : Math.PI) + (1 - edge) * (f % 1 < 0.5 ? -1.57 : 1.57);
        m4.compose(v3.set(x, s.h + (big ? -0.1 : 0.05), z), q4.setFromEuler(eu.set((-s.nz * k.fz - s.nx * k.fx) * (fwd ? -0.7 : 0.7), yaw, (big ? 0.12 : 0.2) + Math.sin(time * 1.3 + i) * 0.05, 'YXZ')), sc3.setScalar(big ? 1.25 : 1.2));
        m.setMatrixAt(i, m4);
      });
      m.instanceMatrix.needsUpdate = true;
    }
    // 渡輪沿外海慢慢開
    const f = ((time * 5.5) / 900) % 1;
    this.ferry.position.set(lerp(470, 330, f), Math.sin(time * 0.5) * 0.25, lerp(-430, 420, f));
    this.ferry.rotation.set(Math.sin(time * 0.6) * 0.012, Math.atan2(-140, 850), Math.sin(time * 0.43) * 0.015);
    this.#follow(time, dt, cam);
    if (!spray || dt <= 0) return;
    // 海豚的水花
    for (const d of this.pod) {
      const u = ((((time / d.T + d.ph) % 1) + 1) % 1) * d.T / 1.25;
      const v = u < 0.1 ? 0 : u < 0.93 ? 1 : 2;
      if (v !== d.v) {
        if (d.v !== undefined && v !== 0 && Math.hypot(d.x - cam.x, d.z - cam.z) < 75) {
          const o = (v === 1 ? -2.6 : 2.7) * d.k;
          this.#splash(spray, d.x + d.fx * o, sim.waves.height(d.x, d.z, sim.t), d.z + d.fz * o, v === 1 ? 0.45 : 0.75, d.fx * 1.5, d.fz * 1.5);
        }
        d.v = v;
      }
    }
    // 浪拍礁石：水面正在往上湧的地方才會爆
    this.surfT -= dt;
    if (this.surfT > 0) return;
    this.surfT = 0.11 + Math.random() * 0.12;
    for (let i = 0; i < 26; i++) {
      const p = this.surf[(Math.random() * this.surf.length) | 0];
      const dx = p[0] - cam.x;
      const dz = p[1] - cam.z;
      const d = Math.hypot(dx, dz);
      if (d < 10 || d > 85) continue;
      const s = sim.waves.surface(p[0], p[1], sim.t, this.srf);
      if (s.vy < 0.12) continue;
      this.#splash(spray, p[0], s.h, p[1], clamp(p[3] * (0.7 + s.vy * 0.5), 0.5, 1.6), -dx / d, -dz / d);
      break;
    }
  }

  /** 直升機跟拍目前的領先者 */
  #follow(time, dt, cam) {
    const { sim, heli } = this;
    const lead = sim.order?.[0] ?? sim.list?.[0] ?? sim.skis?.[0];
    heli.visible = !!lead && !!sim.racing;
    if (!heli.visible) {
      this.hx = null;
      return;
    }
    const a = sim.track.at(lead.s + 26, 0, tmpA);
    const o = Math.sin(time * 0.13) * 10 + (a.k > 0 ? -a.w - 9 : a.w + 9);
    const x = a.x - a.tz * o;
    const z = a.z + a.tx * o;
    const y = 20 + Math.sin(time * 0.5) * 1.6 + Math.max(0, sim.sea.heightAt(x, z));
    if (!this.hx || Math.hypot(this.hx.x - x, this.hx.z - z) > 180) this.hx = new THREE.Vector3(x, y, z);
    const px = this.hx.x;
    const pz = this.hx.z;
    const k = 1 - Math.exp(-dt * 1.1);
    this.hx.x += (x - px) * k;
    this.hx.z += (z - pz) * k;
    this.hx.y += (y - this.hx.y) * k;
    // 飛得太靠近鏡頭就拉高，不擋視線
    const near = Math.hypot(this.hx.x - cam.x, this.hx.z - cam.z);
    heli.position.set(this.hx.x, this.hx.y + 12 * smooth(30, 8, near), this.hx.z);
    const vx = (this.hx.x - px) / Math.max(dt, 1e-3);
    const vz = (this.hx.z - pz) / Math.max(dt, 1e-3);
    const sp = Math.hypot(vx, vz);
    if (sp > 2) this.hyaw = Math.atan2(vx, vz);
    const want = this.hyaw ?? 0;
    const dy = Math.atan2(Math.sin(want - (this.hr ?? want)), Math.cos(want - (this.hr ?? want)));
    this.hr = (this.hr ?? want) + dy * (1 - Math.exp(-dt * 2.2));
    heli.rotation.set(clamp(sp * 0.009, 0, 0.34), this.hr, clamp(-dy * 0.6, -0.4, 0.4), 'YXZ');
  }
}
const tmpA = {};
const m4 = new THREE.Matrix4();
const v3 = new THREE.Vector3();
const q4 = new THREE.Quaternion();
const eu = new THREE.Euler();
const sc3 = new THREE.Vector3();
