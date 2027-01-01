// 花東的遠山：西邊一層一層的中央山脈，往北一路連到海邊，變成直直插進海裡的斷崖。
import * as THREE from 'three';
import { clamp, lerp, noise2, smooth } from '../sim/world.js';
import { patchMaterial } from './env.js';

const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
// 每一層：離中心多遠、多高、多厚、從哪個角度到哪個角度（度；0 是東邊的海，90 南、180 西、270 北）
const LAYERS = [
  { r: 385, h: 118, d: 130, a: [118, 292], k: 1 },
  { r: 500, h: 225, d: 190, a: [104, 296], k: 5 },
  { r: 690, h: 365, d: 290, a: [96, 299], k: 9 },
];

export function range() {
  const pos = [];
  const aM = [];
  const idx = [];
  const ROW = 9;
  for (const { r, h, d, a: [a0, a1], k } of LAYERS) {
    const n = 132;
    const v0 = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = (lerp(a0, a1, t) * Math.PI) / 180;
      const c = Math.cos(a);
      const q = Math.sin(a);
      const at = a * 7.5;
      // 山頂線：大山頭加上小山頭；南邊慢慢低下去，北邊到海邊才一下子斷掉
      const top = h * (0.78 + 0.34 * noise2(at * 0.38 + k, k) + 0.13 * noise2(at * 1.2, k + 3) + 0.05 * noise2(at * 4.1, k)) * smooth(0, 0.2, t) * smooth(1, 0.975, t);
      for (let j = 0; j < ROW; j++) {
        const v = j / (ROW - 1);
        // 一道一道往下伸的山稜
        const spur = (1 - Math.abs(noise2(at * 2.6 + k * 3, v * 0.9)) * 2) * 26 * (1 - v) * v * 4 * (r / 560);
        const rr = r + d * v - spur + 14 * noise2(at * 4, v * 3 + k);
        pos.push(c * rr, -6 + (top + 6) * clamp(v ** 1.15 + 0.10 * noise2(at * 3.3 + 2, v * 4 + k) * (1 - v) * 2, 0, 1), q * rr);
        aM.push(a * r, v * Math.hypot(d, h), v);
        if (i < n && j < ROW - 1) { const p = v0 + i * ROW + j; idx.push(p, p + ROW, p + 1, p + 1, p + ROW, p + ROW + 1); }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', f32(pos, 3)).setAttribute('aM', f32(aM, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), {
    key: 'range',
    vertPars: 'attribute vec3 aM; varying vec3 vM;',
    vert: 'vM = aM;',
    fragPars: 'varying vec3 vM;',
    color: /* glsl */ `{
      // 滿山的樹，中間露出幾道灰白的岩壁和崩塌地
      float l = texture2D(uFine, vM.xy * 0.011).a, l2 = texture2D(uFine, vM.xy * 0.0031 + 0.3).a, n = texture2D(uNoise, vM.xy * 0.0042).r;
      vec3 c = mix(vec3(0.055, 0.135, 0.045), vec3(0.235, 0.370, 0.115), clamp(l * 0.75 + (n - 0.46) * 1.3 + 0.05, 0.0, 1.0)) * (0.55 + 0.75 * l2);
      float k = texture2D(uNoise, vec2(vM.x * 0.011, vM.y * 0.0034) + 0.4).b;
      c = mix(c, mix(vec3(0.36, 0.37, 0.37), vec3(0.66, 0.66, 0.63), texture2D(uFine, vM.xy * 0.012).g), smoothstep(0.64, 0.70, k + 0.10 * (n - 0.46)) * smoothstep(0.02, 0.2, vM.z) * 0.9);
      diffuseColor.rgb = c; }`,
  }));
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.name = 'range';
  return m;
}
