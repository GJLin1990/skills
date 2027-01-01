// 地下水道的水：清澈的藍綠色，看得到水底的磁磚和晃動的光紋，水面倒映著燈。
// 折射、反射都是算出來的：往下找到磁磚在哪裡、往上找到燈在哪裡，被波紋打散就成了水光。
import * as THREE from 'three';
import { SKY_GLSL, U } from './env.js';

/** 水底晃動的網狀光紋 */
export const CAUSTIC = /* glsl */ `
  float caustic(vec2 p, float t) {
    vec2 u = p * 1.25;
    for (int i = 0; i < 3; i++) { float k = float(i); u += 0.62 * sin(u.yx * (1.15 + 0.22 * k) + vec2(t * 0.85 + k * 2.1, 1.7 - t * 0.72 + k * 1.3)); }
    vec2 a = abs(sin(u * vec2(1.0, 1.13)));
    float e = 1.0 - min(a.x, a.y);
    return e * e * e * (0.35 + 0.65 * smoothstep(0.55, 1.0, e)) * (0.55 + 0.75 * (1.0 - a.x * a.y));
  }`;

const HEAD = /* glsl */ `
  varying vec4 vA; varying vec3 vW, vL; varying vec2 vT; uniform sampler2D uNoise;
  ${SKY_GLSL}
  ${CAUSTIC}
  float sq(float x) { return x * x; }
  // 一道小波的斜率：水流得多快跟波長有關
  vec2 ripple(vec2 p, vec2 d, float k, float a, float t, float px) { return d * a * cos(dot(p, d) * k - t * sqrt(9.8 * k) * 0.55) * smoothstep(1.6, 0.5, k * px); }`;

/** lamps：[第一盞燈的位置, 間隔, 離中線多遠, 離水面多高]；pool：{ x, z, r, rings: [離水面多高, 顏色], falls: [[x, z]] } */
export function clear({ lamps, pool }) {
  const vec = (c) => `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
  const f = (x) => x.toFixed(3);
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...U },
    vertexShader: 'attribute vec4 aA; attribute vec3 aL; attribute vec2 aT; varying vec4 vA; varying vec3 vW, vL; varying vec2 vT; void main() { vA = aA; vL = aL; vT = aT; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `${HEAD}
      void main() {
        vec3 toF = vW - cameraPosition; float dist = length(toF); vec3 d = toF / dist;
        vec2 T = normalize(vT), S = vec2(-T.y, T.x);
        // 波紋：八道方向、長短都不同的小波疊起來，順著水流走。太遠、比一個像素還細的就收掉，才不會閃
        vec2 p = vA.xy; float t = uTime;
        vec2 slow = texture2D(uNoise, p * 0.011 + vec2(-t * 0.006, 0.0)).rb - 0.5;
        float px = max(length(fwidth(p)), 1e-4);
        vec2 q0 = p + slow * 5.0 - vec2(t * 1.1, 0.0);
        vec2 w = vec2(0.0);
        w += ripple(q0, vec2(0.95, 0.31), 1.7, 0.040, t, px) + ripple(q0, vec2(0.42, -0.91), 2.6, 0.045, t, px);
        w += ripple(q0, vec2(-0.71, 0.70), 3.9, 0.040, t, px) + ripple(q0, vec2(0.86, -0.51), 5.3, 0.040, t, px);
        w += ripple(q0 + slow.yx * 2.0, vec2(0.17, 0.98), 7.4, 0.036, t, px) + ripple(q0 - slow * 3.0, vec2(-0.98, -0.18), 9.7, 0.032, t, px);
        w += ripple(q0 + slow * 4.0, vec2(0.59, 0.81), 13.1, 0.026, t, px) + ripple(q0 - slow.yx * 4.0, vec2(0.64, -0.77), 17.9, 0.020, t, px);
        w *= 0.65 + 1.5 * smoothstep(0.35, 0.65, slow.x + 0.5); // 有些地方平、有些地方皺
        float white = vA.w;
        ${pool ? pool.falls.map(([x, z]) => `{ vec2 q = vW.xz - vec2(${f(x)}, ${f(z)}); float r = length(q); float k = exp(-r * 0.34); vec2 o = q / max(r, 0.05) * (sin(r * 4.4 - t * 8.0) * 0.30 + sin(r * 7.9 - t * 12.0 + slow.x * 6.0) * 0.16) * k; w += vec2(dot(o, T), dot(o, S)); white = max(white, smoothstep(3.3, 0.6, r + slow.y * 2.0)); }`).join('\n        ') : ''}
        vec3 N = normalize(vec3(-(T.x * w.x + S.x * w.y), 1.0, -(T.y * w.x + S.y * w.y)));
        float F = 0.05 + 0.95 * pow(1.0 - max(dot(N, -d), 0.0), 5.0);
        vec3 R = reflect(d, N); R.y = abs(R.y) + 0.03;
        vec2 Rl = vec2(dot(R.xz, T), dot(R.xz, S));
        vec3 lamp = vec3(0.0);
        ${pool ? pool.rings.map(([h, col], i) => `{ vec2 q = vW.xz + R.xz * (${f(h)} / R.y) - vec2(${f(pool.x)}, ${f(pool.z)}); float r = length(q); r = r > ${f(pool.r)} ? max(0.0, ${f(pool.r * 2)} - r) : r; float k = pow(max(0.0, 1.0 - fract(t * 1.1 - ${f(i / 5)}) * 1.5), 2.0); lamp += ${vec(col)} * exp(-sq(r - ${f(pool.r - 0.6)}) * 0.55) * (0.8 + 1.6 * k); }`).join('\n        ') : `
        // 燈在頭頂偏內側；打到牆的就折回來
        vec2 h = p + Rl * (${f(lamps[3])} / R.y);
        h.y = abs(h.y); h.y = h.y > 12.5 ? abs(25.0 - h.y) : h.y;
        float ds = (fract((h.x - ${f(lamps[0])}) / ${f(lamps[1])} + 0.5) - 0.5) * ${f(lamps[1])};
        lamp = vec3(1.0, 0.62, 0.26) * exp(-ds * ds * 0.30 - sq(h.y - ${f(lamps[2])}) * 0.10) * 1.3;`}
        // 倒映的牆：上面有光、靠近水的地方暗
        vec3 wall = mix(vec3(0.050, 0.120, 0.145), vec3(0.150, 0.200, 0.210), smoothstep(0.03, 0.7, R.y)) * (0.6 + 1.6 * vL);
        vec3 lum = mix(vec3(dot(vL, vec3(0.3, 0.55, 0.15))), vL, 0.45);
        // 往水底看：折射後打到哪一塊磁磚。靠岸淺、中間深
        float ed = 1.0 - abs(vA.z);
        float deep = mix(0.35, 1.7, smoothstep(0.0, 0.5, ed));
        vec3 B = refract(d, N, 0.75);
        float len = deep / max(-B.y, 0.25);
        vec2 q = p + vec2(dot(B.xz, T), dot(B.xz, S)) * len;
        float tp = max(px * 1.4, 0.02);
        vec2 cell = fract(q / 0.62);
        float grout = smoothstep(0.0, 0.05 + tp, min(min(cell.x, 1.0 - cell.x), min(cell.y, 1.0 - cell.y)));
        grout = mix(grout, 0.8, smoothstep(0.10, 0.45, px));
        vec2 at = floor(q / 0.62);
        float id = mix(fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453), 0.5, smoothstep(0.10, 0.45, px));
        vec3 tile = mix(vec3(0.36, 0.66, 0.70), vec3(0.62, 0.84, 0.85), id);
        // 每隔幾公尺一條深藍色的磁磚，像游泳池
        tile = mix(tile, vec3(0.05, 0.24, 0.48), smoothstep(0.62 + tp, 0.62, abs(mod(q.x, 9.92) - 4.96)) * 0.85);
        tile *= 0.72 + 0.28 * grout;
        float net = caustic(q * 0.92, t * 1.15) * smoothstep(0.55, 0.12, px);
        // 光從水底隱隱透上來：中間深的地方亮一點，慢慢地一明一暗，靠岸就暗下去
        float seat = smoothstep(0.0, 0.75, ed) * (0.72 + 0.28 * sin(q.x * 0.16 - t * 0.5 + slow.x * 5.0));
        vec3 glow = vec3(0.020, 0.150, 0.200) + vec3(0.015, 0.270, 0.340) * seat + 0.30 * lum;
        vec3 bed = tile * glow * (0.80 + 0.42 * net);
        vec3 clearness = exp(-(len + deep) * vec3(0.52, 0.085, 0.055));
        vec3 body = bed * clearness + vec3(0.004, 0.075, 0.105) * (1.0 - clearness.r) * (0.5 + lum);
        vec3 col = body * (1.0 - F) + wall * F + lamp * (F * 1.5 + 0.012);
        // 泡沫：岸邊細細一條，水沖下來的地方一片白
        float fine = texture2D(uNoise, q0 * 0.16).b * 0.55 + texture2D(uNoise, q0 * 0.37 + slow).r * 0.45;
        float foam = smoothstep(0.10, 0.01, ed + slow.x * 0.08) * smoothstep(0.47, 0.60, fine) * 0.5;
        foam = max(foam, white * smoothstep(0.70 - 0.45 * white, 0.92 - 0.45 * white, fine));
        col = mix(col, vec3(0.80, 0.92, 0.95) * (0.16 + 0.95 * lum), foam);
        gl_FragColor = vec4(aerial(col, d, dist), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** 從水管沖下來的水：上面是一整片透亮的水，越往下越散，最後碎成水絲。aA：[落下比例 0～1, 橫向 −1～1, 落多高, 亂數] */
export const pour = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  transparent: true,
  depthWrite: false,
  uniforms: { ...U },
  vertexShader: 'attribute vec4 aA; attribute vec3 aL; varying vec4 vA; varying vec3 vW, vL; varying vec2 vT; void main() { vA = aA; vL = aL; vT = vec2(0.0); vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `${HEAD}
    void main() {
      vec3 toF = vW - cameraPosition; float dist = length(toF); vec3 d = toF / dist;
      float f = vA.x, x = vA.y, H = vA.z;
      // 越掉越快：紋路跟著拉長
      float s = sqrt(f + 0.02) * H * 0.55;
      float t = uTime;
      float n1 = texture2D(uNoise, vec2(x * 0.075 + vA.w, s * 0.035 - t * 0.30)).r;
      float n2 = texture2D(uNoise, vec2(x * 0.16 + vA.w * 3.0, s * 0.055 - t * 0.47)).b;
      float n3 = texture2D(uNoise, vec2(x * 0.34 - vA.w, s * 0.085 - t * 0.70)).b;
      float str = n1 * 0.40 + n2 * 0.36 + n3 * 0.30;
      float body = smoothstep(1.0, 0.62, abs(x) + (n1 - 0.5) * (0.2 + 1.3 * f) + (n2 - 0.5) * 0.7 * f); // 邊緣越往下越破碎
      float tear = smoothstep(0.30 + 0.12 * f, 0.56 + 0.10 * f, str); // 水絲之間透出後面的牆
      float gloss = smoothstep(0.46, 0.70, str);
      vec3 lum = mix(vec3(dot(vL, vec3(0.3, 0.55, 0.15))), vL, 0.35);
      vec3 lit = vec3(0.18, 0.22, 0.24) + 1.25 * lum;
      // 剛流出來是透亮的水，掉得越快打進越多空氣，越來越白
      vec3 col = mix(vec3(0.12, 0.36, 0.44), vec3(0.84, 0.95, 0.98), clamp(gloss * (0.55 + 0.45 * f) + 0.42 * f, 0.0, 1.0)) * lit;
      float a = body * mix(0.80, 0.30 + 0.62 * tear, smoothstep(0.02, 0.45, f)) * smoothstep(1.0, 0.93, f);
      gl_FragColor = vec4(aerial(col, d, dist), a * smoothstep(1.2, 3.5, dist));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** 把整理好的頂點變成幾何。at(i, k) 回傳 { p, a: [4], t: [2] }，light 回傳烘焙好的光 */
export class Sheet {
  constructor() {
    this.v = { position: [], aA: [], aT: [], aL: [] };
    this.idx = [];
  }

  grid(n, m, at, light) {
    const { v } = this;
    const b = v.position.length / 3;
    for (let i = 0; i <= n; i++)
      for (let k = 0; k <= m; k++) {
        const { p, a, t = [0, 1] } = at(i, k);
        v.position.push(...p);
        v.aA.push(...a);
        v.aT.push(...t);
        light(p[0], p[1], p[2], v.aL);
        if (i < n && k < m) { const q = b + i * (m + 1) + k; this.idx.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); }
      }
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    for (const [k, n] of [['position', 3], ['aA', 4], ['aT', 2], ['aL', 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(this.v[k], n));
    g.setIndex(this.idx);
    return g;
  }
}

/** 從上面照下來的光：一束一束往下散開，邊緣柔和，靠近鏡頭就淡掉。list：[x, 頂, z, 底, 上面半徑, 下面半徑] */
export function beams(list, color, power) {
  if (!list.length) return null;
  const [pos, nor, dep, idx] = [[], [], [], []];
  for (const [x, y1, z, y0, r1, r0] of list) {
    const at = pos.length / 3;
    for (let i = 0; i <= 20; i++) {
      const g = (i / 20) * Math.PI * 2;
      const [cx, cz] = [Math.cos(g), Math.sin(g)];
      pos.push(x + cx * r1, y1, z + cz * r1, x + cx * r0, y0, z + cz * r0);
      nor.push(cx, 0, cz, cx, 0, cz);
      dep.push(0, 1);
      if (i < 20) idx.push(at + i * 2, at + i * 2 + 1, at + i * 2 + 2, at + i * 2 + 1, at + i * 2 + 3, at + i * 2 + 2);
    }
  }
  const f = (a, n) => new THREE.Float32BufferAttribute(a, n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', f(pos, 3)).setAttribute('normal', f(nor, 3)).setAttribute('aD', f(dep, 1));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color(color).multiplyScalar(power) } },
    vertexShader: 'attribute float aD; varying float vD; varying vec3 vN, vW; void main() { vD = aD; vN = normal; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uCol; varying float vD; varying vec3 vN, vW; void main() { vec3 v = vW - cameraPosition; float d = length(v.xz); float e = abs(dot(normalize(vN.xz), v.xz / max(d, 0.01)));
      gl_FragColor = vec4(uCol * e * e * pow(1.0 - vD, 1.4) * smoothstep(5.0, 16.0, d) * smoothstep(120.0, 60.0, d), 1.0); }`,
  }));
  m.renderOrder = 7;
  return m;
}
