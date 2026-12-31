// 風浪頻譜：每幀把數十道依真實頻散關係前進的短波（重力波＋表面張力波）畫進可拼接的貼圖。
// 長的跑得快、短的跑得慢，海面才會「活著」，不像捲動貼圖那樣整片平移。
// RG：斜率　B：高度（公尺）　A：波峰的聚攏程度（泡沫、碎光用）
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { mulberry } from '../sim/world.js';

const COUNT = 30;
const WIND = 0.61; // 與 waves.js 的主浪大致同向（弧度）
/** 兩級：大片的風浪、腳邊的漣漪 */
export const TILES = [23.7, 5.9];
const BANDS = [
  { lo: 3.6, hi: 25, spread: 1.15, rms: 0.15 },
  { lo: 4, hi: 30, spread: 1.7, rms: 0.13 },
];

function makeBand(i) {
  const { lo, hi, spread, rms } = BANDS[i];
  const rnd = mulberry(31 + i * 7);
  const list = [];
  const seen = new Set();
  while (list.length < COUNT) {
    const m = lo * (hi / lo) ** ((list.length + rnd()) / COUNT);
    const a = WIND + (rnd() + rnd() + rnd() - 1.5) * spread * 1.3;
    const nx = Math.round(Math.cos(a) * m);
    const nz = Math.round(Math.sin(a) * m);
    const id = nx + ',' + nz;
    if (seen.has(id) || (!nx && !nz)) {
      if (rnd() < 0.5) continue;
    }
    seen.add(id);
    const n = Math.hypot(nx, nz);
    const k = (Math.PI * 2 * n) / TILES[i];
    list.push({ nx, nz, k, w: Math.sqrt(9.81 * k + 7.4e-5 * k ** 3), ph: rnd() * 6.283, a: (0.75 + 0.5 * rnd()) / k / (1 + n / hi) });
  }
  // 取樣算出整體斜率的均方根，縮到指定的粗糙度
  let sum = 0;
  for (let s = 0; s < 900; s++) {
    const [u, v] = [rnd() * 6.283, rnd() * 6.283];
    let x = 0;
    let z = 0;
    for (const q of list) {
      const th = q.nx * u + q.nz * v + q.ph;
      const d = Math.exp(Math.sin(th) - 1) * Math.cos(th) * q.a * (q.k / Math.hypot(q.nx, q.nz));
      x += d * q.nx;
      z += d * q.nz;
    }
    sum += x * x + z * z;
  }
  const g = rms / Math.sqrt(sum / 900);
  for (const q of list) q.a *= g;
  return list;
}

export class Spectrum {
  constructor(renderer, res, bands) {
    this.renderer = renderer;
    this.bands = Array.from({ length: bands }, (_, i) => makeBand(i));
    this.maps = this.bands.map(() => {
      const t = new THREE.WebGLRenderTarget(res, res, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, depthBuffer: false });
      t.texture.anisotropy = Math.min(res > 192 ? 4 : 2, renderer.capabilities.getMaxAnisotropy());
      return t;
    });
    this.waves = Array.from({ length: COUNT }, () => new THREE.Vector4());
    this.mat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { uWv: { value: this.waves }, uK: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vUv; uniform vec4 uWv[${COUNT}]; uniform float uK;
        void main() {
          vec2 p = vUv * 6.2831853; vec2 s = vec2(0.0); float h = 0.0, c = 0.0;
          for (int i = 0; i < ${COUNT}; i++) {
            vec4 w = uWv[i];
            float th = dot(w.xy, p) + w.w, sn = sin(th), cs = cos(th);
            float e = exp(sn - 1.0) * w.z;     // 峰尖谷平，比正弦波像真的水
            s += w.xy * (e * cs * uK);
            h += e - 0.4658 * w.z;
            c += e * (sn - cs * cs) * dot(w.xy, w.xy) * uK * uK;
          }
          gl_FragColor = vec4(s, h, c);
        }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  update(t) {
    const r = this.renderer;
    const old = r.getRenderTarget();
    this.bands.forEach((b, i) => {
      // 相位在 CPU 用雙精度取餘數，玩再久波紋也不會抖
      b.forEach((q, j) => this.waves[j].set(q.nx, q.nz, q.a, (q.ph - q.w * t) % (Math.PI * 2)));
      this.mat.uniforms.uK.value = (Math.PI * 2) / TILES[i];
      r.setRenderTarget(this.maps[i]);
      this.quad.render(r);
    });
    r.setRenderTarget(old);
  }

  dispose() {
    for (const m of this.maps) m.dispose();
    this.quad.dispose();
    this.mat.dispose();
  }
}
