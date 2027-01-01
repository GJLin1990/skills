// 海上溫泉：路中間三池溫泉。平常咕嘟咕嘟冒著熱氣；車子壓上去，整柱熱水把車噴上天，飛過海面落進前面的大花環。
import * as THREE from 'three';
import { mulberry } from '../sim/world.js';
import { Landing } from './buds.js';
import { U } from './env.js';
import { model, solidMaterial } from './solid.js';

/** 落點：一個編得滿滿的大花環，橘、黃、紅、白的花一朵接一朵，外圍是葉子 */
const WREATH = /* glsl */ `
  float r = length(vP), a = atan(vP.y, vP.x) + uTime * 0.10;
  float px = fwidth(r) * 1.4;
  vec3 col = vec3(0.0); float al = 0.0;
  // 葉子
  { float k = 26.0, q = abs(fract(a / 6.28318 * k) - 0.5) * 2.0;
    float o = 4.75 + 0.75 * (1.0 - q), i = 2.75 - 0.5 * (1.0 - q);
    float m = smoothstep(o + px, o - px, r) * smoothstep(i - px, i + px, r);
    col = mix(vec3(0.05, 0.30, 0.07), vec3(0.16, 0.50, 0.10), q); al = m; }
  // 三圈花
  for (int j = 0; j < 3; j++) {
    float R = 3.05 + float(j) * 0.72, n = 12.0 + float(j) * 3.0;
    float u = (a / 6.28318 + float(j) * 0.021) * n, id = floor(u);
    float t = (id + 0.5) / n * 6.28318 - float(j) * 0.021 * 6.28318 - uTime * 0.10;
    vec2 p = vP - R * vec2(cos(t), sin(t));
    float h = mod(id + float(j) * 2.0, 5.0);
    vec3 f = h < 1.0 ? vec3(1.0, 0.33, 0.01) : h < 2.0 ? vec3(1.0, 0.60, 0.03) : h < 3.0 ? vec3(0.80, 0.04, 0.11) : h < 4.0 ? vec3(1.0, 0.40, 0.02) : vec3(1.0, 0.88, 0.72);
    float pa = atan(p.y, p.x), l = length(p), s = 0.44 + 0.05 * cos(pa * 9.0);
    float m = smoothstep(s + px, s - px, l);
    col = mix(col, f * (0.72 + 0.5 * smoothstep(0.46, 0.1, l)), m);
    col = mix(col, vec3(1.0, 0.72, 0.10), smoothstep(0.14 + px, 0.14 - px, l) * m);
    al = max(al, m);
  }
  // 中間：柔柔的一圈一圈，往裡面收
  float c = smoothstep(2.5 + px, 2.5 - px, r);
  float ring = smoothstep(0.34, 0.5, fract(r / 0.86 + uTime * 0.55)) * smoothstep(1.0, 0.84, fract(r / 0.86 + uTime * 0.55));
  col = mix(col, mix(vec3(1.0, 0.46, 0.06), vec3(1.0, 0.86, 0.46), ring), c);
  al = max(al, c * (0.34 + 0.5 * ring));
  gl_FragColor = vec4(col, al * 0.94);`;

const NOISE = 'uniform sampler2D uNoise; uniform float uTime, uNight; uniform vec3 uHemi, uSunCol;';
const size = new THREE.Vector2();
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>';

export class Geyser {
  constructor(group, sim) {
    this.sim = sim;
    const { list } = sim.buds;
    this.land = new Landing(group, sim, WREATH);
    const rnd = mulberry(21);
    const uni = { uTime: U.uTime, uNoise: U.uNoise, uNight: U.uNight, uHemi: U.uHemi, uSunCol: U.uSunCol };
    // 水面：一圈一圈往外推的波紋，中間一個往上的箭頭，看得出壓上去會被頂起來
    const pool = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { ...uni, uAge: { value: 99 } },
      vertexShader: 'varying vec2 vP; varying vec3 vW; void main() { vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vP; varying vec3 vW; uniform float uAge; ${NOISE}
        void main() {
          float r = length(vP), n = texture2D(uNoise, vP * 0.13 + uTime * vec2(0.03, 0.05)).b, n2 = texture2D(uNoise, vP * 0.31 - uTime * vec2(0.06, 0.02)).r;
          vec3 lit = uSunCol * 0.16 + uHemi * 0.6 + vec3(0.30, 0.34, 0.34) * uNight;
          vec3 c = mix(vec3(0.02, 0.50, 0.50), vec3(0.36, 0.92, 0.80), smoothstep(0.6, 2.0, r + (n - 0.5) * 0.9)) * lit;
          float w = fract(r * 0.62 - uTime * 0.85);
          c += vec3(0.55, 0.85, 0.80) * lit * smoothstep(0.0, 0.10, w) * smoothstep(0.30, 0.12, w) * smoothstep(2.1, 0.8, r) * 0.55;
          float boil = smoothstep(0.50, 0.72, n2 * 0.6 + n * 0.45 + 0.35 * exp(-r * 1.3));
          c = mix(c, lit * 1.15, boil * 0.8);
          gl_FragColor = vec4(c, smoothstep(1.98, 1.86, r));${END}
        }`,
    });
    // 噴上來的水柱：高度、年紀由 uK 帶進來
    const jet = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...uni, uK: { value: new THREE.Vector3(0, 0, 0) } },
      vertexShader: `uniform vec3 uK; uniform float uTime; varying vec2 vQ; varying vec3 vN; varying vec3 vV;
        void main() { vQ = uv; float h = uK.x, y = uv.y;
          float fl = mix(0.95, 0.62, smoothstep(0.0, 0.35, y)) + 1.25 * pow(y, 3.0) * uK.y; // 出水口寬、中段收、頂端散開
          float wob = 0.10 * sin(y * 9.0 - uTime * 14.0 + uv.x * 12.566);
          vec3 p = vec3(position.x * (fl + wob), y * h - 1.1 * pow(length(position.xz), 2.0) * pow(y, 4.0) * uK.y, position.z * (fl + wob));
          vec4 w = modelViewMatrix * vec4(p, 1.0); vV = -w.xyz; vN = normalMatrix * vec3(position.x, 0.15, position.z); gl_Position = projectionMatrix * w; }`,
      fragmentShader: `uniform vec3 uK; varying vec2 vQ; varying vec3 vN, vV; ${NOISE}
        void main() {
          float y = vQ.y;
          float s = texture2D(uNoise, vec2(vQ.x * 0.9, y * 0.22 - uTime * 1.15)).r * 0.55 + texture2D(uNoise, vec2(vQ.x * 2.0 + 0.3, y * 0.5 - uTime * 1.9)).b * 0.55;
          vec3 lit = uSunCol * 0.17 + uHemi * 0.70 + vec3(0.32, 0.36, 0.40) * uNight;
          float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          vec3 c = mix(vec3(0.40, 0.86, 0.86), vec3(1.0), smoothstep(0.38, 0.66, s + y * 0.2 + rim * 0.15)) * lit;
          float a = smoothstep(0.26 + 0.34 * y, 0.60 + 0.25 * y, s + 0.18) * smoothstep(1.0, 0.82, y) * (0.60 + 0.40 * rim) * uK.z;
          gl_FragColor = vec4(c, a);${END}
        }`,
    });
    const gJet = new THREE.CylinderGeometry(1, 1, 1, 22, 16, true);
    const gPool = new THREE.CircleGeometry(2, 28).rotateX(-Math.PI / 2);
    // 水珠：噴發的時候往上、往外飛再落下；平常只有一點點小泡泡
    const nd = 110;
    const seed = Array.from({ length: nd * 4 }, () => rnd());
    const drops = new THREE.BufferGeometry();
    drops.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(nd * 3), 3)).setAttribute('aS', new THREE.Float32BufferAttribute(seed, 4));
    const mDrop = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...uni, uAge: { value: 99 }, uPx: { value: 900 } },
      vertexShader: `attribute vec4 aS; uniform float uAge, uTime, uPx; varying float vA;
        void main() {
          float idle = step(0.72, aS.w), T = mix(1.5, 0.75, idle);
          float t = mix(uAge - aS.w * 0.9, mod(uTime + aS.w * 9.0, T), idle);
          float an = aS.x * 6.2832, v = mix(8.5 + 7.5 * aS.y, 2.1 + 1.6 * aS.y, idle), o = mix(1.2 + 3.4 * aS.z, 0.5 + 0.9 * aS.z, idle);
          vec3 p = vec3(cos(an) * (0.3 + o * t), v * t - 9.0 * t * t, sin(an) * (0.3 + o * t));
          vA = step(0.0, t) * smoothstep(-0.1, 0.25, p.y) * step(t, 1.9);
          vec4 w = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * w;
          gl_PointSize = vA * uPx * mix(0.20 + 0.22 * aS.y, 0.11, idle) / max(1.0, -w.z); }`,
      fragmentShader: `varying float vA; ${NOISE} void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); vec3 lit = uSunCol * 0.16 + uHemi * 0.75 + vec3(0.30) * uNight;
          gl_FragColor = vec4(mix(vec3(0.62, 0.93, 0.95), vec3(1.0), smoothstep(0.7, 0.1, length(p - vec2(-0.25, -0.3)))) * lit, vA * smoothstep(1.0, 0.75, r) * 0.9);${END} }`,
    });
    // 熱氣：慢慢往上飄的大團白霧
    const ns = 11;
    const steam = new THREE.BufferGeometry();
    steam.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(ns * 3), 3)).setAttribute('aS', new THREE.Float32BufferAttribute(seed.slice(0, ns * 4).map((_, i) => (i % 4 === 3 ? (i >> 2) / ns : rnd())), 4));
    const mSteam = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...uni, uPx: mDrop.uniforms.uPx },
      vertexShader: `attribute vec4 aS; uniform float uTime, uPx; varying float vA, vR;
        void main() { float f = fract(uTime * 0.17 + aS.w); vR = aS.x * 6.28 + f * 1.4;
          vec3 p = vec3((aS.x - 0.5) * 2.6 + f * f * 2.6, 0.2 + f * 5.6, (aS.y - 0.5) * 2.6 + f * 0.8);
          vec4 w = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * w;
          vA = smoothstep(0.0, 0.18, f) * (1.0 - f) * smoothstep(3.0, 9.0, -w.z);
          gl_PointSize = min(uPx * (1.3 + 2.4 * f) / max(1.0, -w.z), 190.0); }`,
      fragmentShader: `varying float vA, vR; ${NOISE} void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float n = texture2D(uNoise, mat2(cos(vR), sin(vR), -sin(vR), cos(vR)) * p * 0.14 + vR).r;
          float a = smoothstep(1.0, 0.15, length(p) + (n - 0.5) * 0.9); gl_FragColor = vec4((uSunCol * 0.16 + uHemi * 0.72 + vec3(0.25) * uNight), a * vA * 0.42);${END} }`,
    });
    this.px = mDrop.uniforms.uPx;
    this.pools = list.map((b) => {
      const g = new THREE.Group();
      g.position.set(b.x, b.y + 0.02, b.z);
      const rock = new THREE.Mesh(model('spring', 0).geo, solidMaterial());
      rock.receiveShadow = true;
      const mats = [pool, jet, mDrop].map((m) => { const c = m.clone(); c.uniforms = { ...m.uniforms, uAge: { value: 99 }, uK: { value: new THREE.Vector3() } }; return c; });
      const water = new THREE.Mesh(gPool, mats[0]);
      water.position.y = 0.13;
      water.renderOrder = 2;
      const column = new THREE.Mesh(gJet, mats[1]);
      column.renderOrder = 6;
      column.frustumCulled = false;
      const dots = new THREE.Points(drops, mats[2]);
      const fog = new THREE.Points(steam, mSteam);
      dots.onBeforeRender = fog.onBeforeRender = (r, _, cam) => { this.px.value = (r.getDrawingBufferSize(size).y * cam.projectionMatrix.elements[5]) / 2; }; // 1 公尺在 1 公尺外佔幾個像素
      dots.frustumCulled = fog.frustumCulled = false;
      dots.renderOrder = 7;
      fog.renderOrder = 8;
      g.add(rock, water, column, dots, fog);
      group.add(g);
      return { b, g, column, mats, fog, dots };
    });
    this.update(0, 0, new THREE.Vector3(1e5, 0, 0));
  }

  update(t, dt, cam) {
    const { sim } = this;
    for (const { b, g, column, mats, fog, dots } of this.pools) {
      const d = Math.hypot(b.x - cam.x, b.z - cam.z);
      g.visible = d < 260;
      if (!g.visible) continue;
      fog.visible = dots.visible = d < 130;
      const a = sim.t - b.t;
      const on = a >= 0 && a < 1.9;
      // 平常是矮矮一股泉水，踩到的瞬間衝到十公尺高，再慢慢縮回去
      const up = on ? Math.min(1, a / 0.16) * Math.max(0, 1 - Math.max(0, a - 0.5) / 1.4) ** 0.7 : 0;
      const idle = 0.55 + 0.16 * Math.sin(t * 3.1 + b.id * 2.1) + 0.1 * Math.sin(t * 7.3 + b.id);
      const K = mats[1].uniforms.uK.value;
      K.set(idle + up * 10.5, up, 0.55 + 0.4 * up);
      const w = 0.42 + 0.62 * up;
      column.scale.set(w, 1, w);
      mats[2].uniforms.uAge.value = on ? a : 99;
    }
    this.land.update(dt);
  }
}
