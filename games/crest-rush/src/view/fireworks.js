// 煙火：菊、牡丹、柳、冠、千輪、椰子，還有愛心、肉球、小狗臉。
// 每一顆火星飛到哪裡都是用公式直接算的（炸開時衝得快、被空氣擋下來、最後慢慢往下掉），
// 全部的煙火只要畫兩次：一次畫有尾巴的光絲、一次畫光點。亮起來和暗下去都是慢慢的，不會整個畫面閃。
import * as THREE from 'three';
import { mulberry } from '../sim/world.js';
import { U } from './env.js';

export const KIND = { kiku: 0, botan: 1, yanagi: 2, kamuro: 3, heart: 4, paw: 5, dog: 6, senrin: 7, yashi: 8 };
/** 從地上升到最高點要幾秒 */
export const RISE = 1.55;
const LIFE = [3.5, 2.9, 5.6, 5.0, 3.6, 3.6, 3.6, 3.7, 3.6];
const lin = (h) => { const c = new THREE.Color(h); const m = Math.max(c.r, c.g, c.b); return c.setRGB(...[c.r, c.g, c.b].map((v) => m * (v / m) ** 1.5)); }; // 顏色再濃一點，夜空裡才不會發白
/** 兩色一組：先亮的、後來變成的 */
export const PALS = [
  ['#ff4f68', '#ffd24a'], ['#3fb4ff', '#ff9ad8'], ['#57e08c', '#fff0b0'], ['#a884ff', '#7ff0ff'], ['#ff8a3a', '#ff5a9a'],
  ['#ffd24a', '#5fd8ff'], ['#ff7ac0', '#fff4de'], ['#5f8cff', '#ffe27a'], ['#40e0d0', '#ff8f6a'], ['#ff5a4a', '#8fd4ff'],
].map((p) => p.map(lin));
const GOLD = [lin('#ffc24a'), lin('#ffe2a0')];

/* ------------------------------------------------------------ 圖案：沿著線條平均取點 */
const arc = (cx, cy, rx, ry, a0 = 0, a1 = 6.2832, n = 40) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(a0 + ((a1 - a0) * i) / n) * rx, cy + Math.sin(a0 + ((a1 - a0) * i) / n) * ry]);
const heart = Array.from({ length: 61 }, (_, i) => { const t = (i / 60) * 6.2832; return [Math.sin(t) ** 3 * 0.98, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + 0.1]; });
const inner = heart.map(([x, y]) => [x * 0.55, y * 0.55 + 0.02]);
const SHAPES = [
  [[heart, 0], [inner, 1]],
  [[arc(0, -0.34, 0.5, 0.42), 0], [arc(-0.72, 0.16, 0.2, 0.27), 1], [arc(-0.27, 0.56, 0.2, 0.29), 1], [arc(0.27, 0.56, 0.2, 0.29), 1], [arc(0.72, 0.16, 0.2, 0.27), 1]],
  [
    [arc(0, -0.08, 0.78, 0.68), 0],
    [[[-0.74, 0.14], [-0.86, 0.84], [-0.3, 0.56]], 0], [[[0.74, 0.14], [0.86, 0.84], [0.3, 0.56]], 0],
    [arc(-0.3, 0.06, 0.09, 0.12, 0, 6.2832, 12), 1], [arc(0.3, 0.06, 0.09, 0.12, 0, 6.2832, 12), 1],
    [arc(0, -0.2, 0.11, 0.07, 0, 6.2832, 12), 1], [arc(-0.13, -0.3, 0.13, 0.13, 3.3, 6.2832, 10), 1], [arc(0.13, -0.3, 0.13, 0.13, 3.1416, 6.12, 10), 1],
  ],
];
const sample = (shape, n) => {
  const segs = [];
  let L = 0;
  for (const [line, c] of shape) for (let i = 0; i < line.length - 1; i++) { const l = Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]); segs.push([line[i], line[i + 1], L, l, c]); L += l; }
  return Array.from({ length: n }, (_, k) => {
    const at = ((k + 0.5) / n) * L;
    const s = segs.find((q) => at <= q[2] + q[3]) ?? segs.at(-1);
    const f = (at - s[2]) / (s[3] || 1);
    return [s[0][0] + (s[1][0] - s[0][0]) * f, s[0][1] + (s[1][1] - s[0][1]) * f, s[4]];
  });
};

const COMMON = (N) => /* glsl */ `
  uniform float uT; uniform vec4 uA[${N}], uB[${N}]; uniform vec3 uC1[${N}], uC2[${N}];
  float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  // 空氣阻力 k、重力 g：t 秒後離炸開的地方多遠。v 是完全不掉的話最後會到的位置
  vec3 fly(vec3 v, float k, float g, float t) { float e = 1.0 - exp(-k * t); return v * e - vec3(0.0, g / k * (t - e / k), 0.0); }
  // 慢慢亮、慢慢暗
  // 剛炸開時全部擠在一起，先壓暗一點，散開了才亮起來，才不會閃一下
  float lit(float t, float life) { return smoothstep(0.0, 0.14, t) * mix(0.10, 1.0, smoothstep(0.05, 0.62, t)) * (1.0 - smoothstep(0.52, 1.0, t / life)); }`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

export class Fireworks {
  constructor(level) {
    this.n = [4, 6, 7][level];
    this.group = new THREE.Group();
    this.t = 0;
    this.slot = Array.from({ length: this.n }, () => -99);
    const V4 = () => Array.from({ length: this.n }, () => new THREE.Vector4(0, 0, 0, -99));
    const V3 = () => Array.from({ length: this.n }, () => new THREE.Color());
    this.u = { uT: { value: 0 }, uA: { value: V4() }, uB: { value: V4() }, uC1: { value: V3() }, uC2: { value: V3() }, uNight: U.uNight };
    this.#trails([46, 76, 104][level], [7, 9, 11][level]);
    this.#dots([72, 120, 168][level]);
  }

  #add(geo, vert, frag, order) {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: COMMON(this.n) + vert, fragmentShader: frag, side: THREE.DoubleSide, ...BLEND }));
    m.frustumCulled = false;
    m.renderOrder = order;
    m.visible = false;
    this.group.add(m);
    return m;
  }

  /** 平均分布在球面上的方向 */
  #sphere(n, rnd) {
    return Array.from({ length: n }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996 + rnd() * 0.25;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    });
  }

  /** 光絲：每顆星一條尾巴。第 0 條是升空時的那一道 */
  #trails(stars, seg) {
    const rnd = mulberry(31);
    const g = new THREE.InstancedBufferGeometry();
    const pos = [];
    const idx = [];
    for (let i = 0; i <= seg; i++) {
      pos.push(i / seg, -1, 0, i / seg, 1, 0);
      if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const I = [];
    const D = [];
    const dirs = this.#sphere(stars, rnd);
    for (let s = 0; s < this.n; s++) for (let i = 0; i <= stars; i++) {
      I.push(s, i ? (i - 1) / stars : -1, rnd(), rnd());
      D.push(...(i ? dirs[i - 1] : [0, 1, 0]));
    }
    g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(I), 4));
    g.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(D), 3));
    g.instanceCount = I.length / 4;
    this.trail = this.#add(g, /* glsl */ `
      attribute vec4 aI; attribute vec3 aD; varying vec4 vC; varying float vS;
      void main() {
        int s = int(aI.x + 0.5); vec4 A = uA[s], B = uB[s];
        float t = uT - A.w, q = position.x, kind = B.x, R = B.y, life = B.w;
        vec3 p0, p1, col; float w, a;
        if (aI.y < 0.0) { // 升空
          float tq = t - q * 0.42, on = step(-${RISE.toFixed(2)}, t) * step(t, 0.55);
          #define UP(x) (A.xyz - vec3(0.0, A.y * pow(clamp(-(x) / ${RISE.toFixed(2)}, 0.0, 1.0), 2.0) * 0.96, 0.0) + vec3(sin((x) * 9.0), 0.0, cos((x) * 8.0)) * 0.55 * smoothstep(0.0, -0.5, (x)))
          p0 = UP(tq); p1 = UP(tq + 0.03) + vec3(0.0, 0.02, 0.0);
          w = 0.34 * (1.0 - q * 0.7); a = on * (1.0 - q) * smoothstep(-${RISE.toFixed(2)}, -${(RISE - 0.35).toFixed(2)}, t) * (1.0 - smoothstep(-0.42, -0.02, t)) * 0.8; // 到頂之前先暗下去，不然整條疊成一顆大光球
          col = vec3(1.0, 0.66, 0.30);
        } else {
          // 柳和冠：又長又密，像瀑布一樣垂下來；椰子：只有十幾道粗粗的
          float willow = step(1.5, kind) * step(kind, 3.5), palm = step(7.5, kind);
          float on = step(0.0, t) * step(t, life) * (1.0 - step(0.5, kind) * (1.0 - willow) * (1.0 - palm));
          on *= 1.0 - palm * step(0.5, mod(floor(aI.y * ${stars.toFixed(1)} + 0.5), ${Math.round(stars / 15).toFixed(1)}));
          float k = mix(1.75, kind < 2.5 ? 1.15 : 1.4, willow), g = mix(3.6, kind < 2.5 ? 9.5 : 6.5, willow);
          vec3 v = aD * R * (0.94 + 0.12 * aI.z);
          v = mix(v, vec3(v.x, v.y * 0.86 + R * 0.10, v.z), willow);
          v = mix(v, normalize(vec3(aD.x, abs(aD.y) * 0.8 + 0.15, aD.z)) * R * (0.85 + 0.25 * aI.z), palm);
          float tail = mix(0.78, 1.75, willow) * (0.82 + 0.36 * aI.w), tq = max(0.0, t - q * tail);
          p0 = A.xyz + fly(v, k, g, tq); p1 = A.xyz + fly(v, k, g, tq + 0.03);
          float head = 1.0 - q, age = t / life;
          vec3 c1 = mix(uC1[s], uC2[s], smoothstep(0.34, 0.46, age)); // 變化菊：飛到一半換顏色
          vec3 gold = vec3(1.0, 0.60, 0.22);
          col = mix(mix(c1, gold, smoothstep(0.30, 0.95, q) * 0.8), mix(gold, uC1[s], 0.35 + 0.4 * head), willow);
          // 尾巴的火星細細碎碎的；每一顆的節奏都不一樣，整體亮度是穩的
          float gl = 0.72 + 0.28 * sin(aI.z * 40.0 + q * 34.0 - t * 5.0);
          a = on * lit(t, life) * pow(head, mix(1.5, 0.85, willow)) * mix(1.0, gl, smoothstep(0.1, 0.4, q));
          a *= mix(1.0, 0.62 + 0.38 * sin(aI.w * 50.0 + t * 7.0), willow * smoothstep(0.5, 0.8, age));
          w = mix(0.66, 0.50, willow) * (1.0 + palm * 1.3) * (0.40 + 0.60 * head) * (0.7 + R / 130.0);
        }
        vec4 c0 = projectionMatrix * viewMatrix * vec4(p0, 1.0), cc = projectionMatrix * viewMatrix * vec4(p1, 1.0);
        float as = projectionMatrix[1][1] / projectionMatrix[0][0];
        vec2 d = (cc.xy / cc.w - c0.xy / c0.w) * vec2(as, 1.0);
        d = length(d) > 1e-6 ? normalize(d) : vec2(0.0, 1.0);
        float px = w * projectionMatrix[1][1] / max(c0.w, 1.0), m = max(px, 0.0021);
        vC = vec4(col, a * min(1.0, 0.45 + 0.55 * px / m)); vS = position.y;
        c0.xy += vec2(-d.y / as, d.x) * position.y * m * c0.w;
        gl_Position = a < 0.004 || c0.w < 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : c0;
      }`, /* glsl */ `varying vec4 vC; varying float vS; uniform float uNight;
      void main() { // 很細的三角形邊緣，內插出來的數字會爆掉變成一顆大光球，所以都夾住
        float e = max(0.0, 1.0 - vS * vS), a = clamp(vC.a, 0.0, 1.0) * e; gl_FragColor = vec4(mix(clamp(vC.rgb, 0.0, 1.2), vec3(1.0, 0.95, 0.86), 0.14 * a) * a * mix(0.9, 1.9, uNight), a * (1.0 - uNight)); ${OUT} }`, 6);
  }

  /** 光點：牡丹、千輪、圖案，還有中間一團柔柔的光 */
  #dots(stars) {
    const rnd = mulberry(57);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const pts = SHAPES.map((s) => sample(s, stars));
    const dirs = this.#sphere(stars, rnd);
    const [I, D, S1, S2] = [[], [], [], []];
    for (let s = 0; s < this.n; s++) for (let i = 0; i <= stars; i++) {
      const j = Math.max(0, i - 1);
      I.push(s, i ? j / stars : -1, rnd(), rnd());
      D.push(...dirs[j]);
      S1.push(pts[0][j][0], pts[0][j][1], pts[1][j][0], pts[1][j][1]);
      S2.push(pts[2][j][0], pts[2][j][1], pts[0][j][2] + pts[1][j][2] * 2 + pts[2][j][2] * 4);
    }
    const IA = (a, k) => new THREE.InstancedBufferAttribute(new Float32Array(a), k);
    g.setAttribute('aI', IA(I, 4)).setAttribute('aD', IA(D, 3)).setAttribute('aS1', IA(S1, 4)).setAttribute('aS2', IA(S2, 3));
    g.instanceCount = I.length / 4;
    this.dot = this.#add(g, /* glsl */ `
      attribute vec4 aI, aS1; attribute vec3 aD, aS2; varying vec4 vC; varying vec3 vP;
      void main() {
        int s = int(aI.x + 0.5); vec4 A = uA[s], B = uB[s];
        float t = uT - A.w, kind = B.x, R = B.y, life = B.w, age = t / life;
        float on = step(0.0, t) * step(t, life), w, a; vec3 p, col; vP = vec3(position.xy, 0.0);
        if (aI.y < 0.0) { // 炸開的中心：一團柔柔的光，慢慢散掉
          p = A.xyz; w = R * (0.55 + 0.45 * min(1.0, t)); col = mix(uC1[s], vec3(1.0, 0.72, 0.42), 0.15); vP.z = 1.0;
          a = on * 0.30 * smoothstep(0.0, 0.28, t) * exp(-t * 1.5);
        } else if (kind > 0.5 && kind < 1.5) { // 牡丹：外面一圈、裡面一個不同色的芯
          float core = step(0.70, aI.y), y = core > 0.5 ? (aI.y - 0.70) / 0.30 : aI.y / 0.70;
          float h = 1.0 - 2.0 * y, r = sqrt(max(0.0, 1.0 - h * h)), g = aI.x * 7.0 + aI.y * ${stars.toFixed(1)} * 2.39996;
          p = A.xyz + fly(vec3(cos(g) * r, h, sin(g) * r) * R * mix(0.95 + 0.06 * aI.z, 0.44, core), 2.0, 2.6, t);
          col = mix(uC1[s], uC2[s], core); w = mix(1.05, 0.9, core); a = on * lit(t, life) * mix(0.25, 1.0, smoothstep(0.1, 0.7, t)); w *= mix(0.4, 1.0, smoothstep(0.0, 0.7, t));
        } else if (kind > 3.5 && kind < 6.5) { // 愛心、肉球、小狗臉：永遠正對著放的時候看的人
          vec2 q = kind < 4.5 ? aS1.xy : kind < 5.5 ? aS1.zw : aS2.xy;
          float m = kind < 4.5 ? mod(aS2.z, 2.0) : kind < 5.5 ? mod(floor(aS2.z * 0.5), 2.0) : floor(aS2.z * 0.25);
          vec3 rt = vec3(cos(B.z), 0.0, -sin(B.z));
          p = A.xyz + fly((rt * q.x + vec3(0.0, q.y, 0.0)) * R * 0.92 + aD * 0.9, 2.6, 2.0, t);
          col = mix(uC1[s], uC2[s], m); w = 1.05; a = on * lit(t, life);
        } else if (kind > 6.5 && kind < 7.5) { // 千輪：先散開，再一朵一朵小花綻放
          float c = floor(aI.y * 14.0), h = h1(c + aI.x * 3.0 + B.z), f = fract(aI.y * 14.0), t2 = t - 0.62 - 0.75 * h;
          vec3 cd = normalize(vec3(h1(c * 1.7 + B.z) - 0.5, h1(c * 2.3 + B.z + 3.0) - 0.45, h1(c * 3.1 + B.z + 7.0) - 0.5)) * R * (0.45 + 0.5 * h1(c + 9.0));
          p = A.xyz + fly(cd, 2.2, 2.4, t); float y = 1.0 - 2.0 * f, r = sqrt(max(0.0, 1.0 - y * y)), g = f * 37.0;
          p += fly(vec3(cos(g) * r, y, sin(g) * r) * R * 0.25, 2.8, 0.6, max(0.0, t2));
          float k = h1(c * 5.1 + B.z); col = k < 0.34 ? uC1[s] : k < 0.67 ? uC2[s] : mix(uC1[s].gbr, vec3(1.0, 0.9, 0.7), 0.25);
          w = 0.82; a = on * mix(0.22 * step(f, 0.14) * smoothstep(0.0, 0.1, t), lit(t2, life - 1.1), step(0.0, t2));
        } else { p = A.xyz; w = 0.0; a = 0.0; col = vec3(0.0); on = 0.0; }
        if (vP.z < 0.5) a *= 1.0 - 0.45 * smoothstep(0.45, 0.8, age) * (0.5 + 0.5 * sin(aI.w * 60.0 + t * 6.0));
        vec4 c = projectionMatrix * viewMatrix * vec4(p, 1.0);
        float as = projectionMatrix[1][1] / projectionMatrix[0][0], px = w * (vP.z > 0.5 ? 1.0 : 3.0) * projectionMatrix[1][1] / max(c.w, 1.0), m = vP.z > 0.5 ? px : max(px, 0.0062);
        vC = vec4(col, a * min(1.0, 0.5 + 0.5 * px / m));
        c.xy += position.xy * vec2(1.0 / as, 1.0) * m * c.w;
        gl_Position = a < 0.004 || c.w < 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : c;
      }`, /* glsl */ `varying vec4 vC; varying vec3 vP; uniform float uNight;
      void main() {
        float r = length(vP.xy), a; vec3 c = vC.rgb;
        if (vP.z > 0.5) a = pow(max(0.0, 1.0 - r), 2.2) * vC.a * uNight;
        else { float k = smoothstep(0.52, 0.22, r); a = vC.a * (k + 0.35 * pow(max(0.0, 1.0 - r), 2.0)); c = mix(c, vec3(1.0, 0.96, 0.90), 0.20 * k * k); }
        gl_FragColor = vec4(c * a * mix(0.85, 1.9, uNight), a * (1.0 - uNight)); ${OUT} }`, 7);
  }

  /** 放一顆。x、y、z 是炸開的地方，yaw 是看的人在哪個方向，wait 幾秒後才升空 */
  launch(kind, x, y, z, R, pal, yaw = 0, wait = 0) {
    let k = 0;
    for (let i = 1; i < this.n; i++) if (this.slot[i] < this.slot[k]) k = i;
    if (this.slot[k] > this.t) return false; // 全部都還在天上
    const id = KIND[kind];
    const at = this.t + wait + RISE;
    const life = LIFE[id] * (0.94 + (R - 80) * 0.002);
    this.slot[k] = at + life;
    this.u.uA.value[k].set(x, y, z, at);
    this.u.uB.value[k].set(id, R, yaw, life);
    const [a, b] = id === 2 || id === 3 ? GOLD : pal;
    this.u.uC1.value[k].copy(a);
    this.u.uC2.value[k].copy(b);
    this.pop?.({ x, y, z, at, kind, R });
    return true;
  }

  update(t) {
    this.t = this.u.uT.value = t;
    this.trail.visible = this.dot.visible = this.slot.some((e) => e > t);
  }
}
