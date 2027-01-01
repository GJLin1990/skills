// 田：一塊一塊的稻田、小米田、紅藜田，還有山坡上的金針花。
// 一整片作物是一張浮起來的「冠層」，靠近路邊時往地面斜下去；路邊再種一排真的作物，近看才有細節。
import * as THREE from 'three';
import { clamp, noise2, smooth } from '../sim/world.js';
import { patchMaterial } from './env.js';

const PLOT = { a: 0.32, w: 30, d: 19, gap: 2.2 }; // 整片田轉多少、每塊多大、田埂多寬
const CA = Math.cos(PLOT.a);
const SA = Math.sin(PLOT.a);
const KIND = { rice: { h: 0.72, id: 0 }, millet: { h: 0.98, id: 1 }, djulis: { h: 1.16, id: 2 } };

/** 這個位置種什麼 */
export function cropAt(x, z) {
  if (z < -4 || z > 262 || x > 60 || x < -262) return null;
  if (x < -118 - 14 * noise2(z * 0.02, 3) || (z > 150 && x < -62)) return z < 176 || x < -96 ? 'rice' : null;
  if (z > 158) return null; // 部落
  return noise2(x * 0.021 + 11, z * 0.021) > 0 ? 'djulis' : 'millet';
}
/** 金針花開得多滿（0～1）：髮夾彎那片山坡和高台邊 */
export function lilyAt(x, z) {
  const a = smooth(-92, -106, x) * smooth(-262, -236, x) * smooth(-30, -44, z) * smooth(-212, -192, z);
  const b = smooth(-60, -90, x) * smooth(-250, -225, x) * smooth(-200, -222, z) * smooth(-290, -272, z);
  return Math.max(a, b * 0.8) * clamp(0.62 + 0.6 * noise2(x * 0.045, z * 0.045 + 31), 0, 1);
}

const near = (d, x, z, o) => {
  const r = d.land.road(x, z, o);
  return r.dist - r.w;
};

/** 冠層 */
export function fields(d) {
  const pos = [];
  const tint = [];
  const idx = [];
  const o = {};
  const cell = [3.2, 2.6, 2.2][d.q.level];
  const line = (len) => {
    const n = Math.max(2, Math.round((len - 0.9) / cell));
    return [0, ...Array.from({ length: n + 1 }, (_, i) => 0.45 + ((len - 0.9) * i) / n), len];
  };
  const U = line(PLOT.w - PLOT.gap);
  const V = line(PLOT.d - PLOT.gap);
  const n = Math.ceil(300 / PLOT.d);
  d.plots = [];
  for (let j = -n; j <= n; j++)
    for (let i = -n; i <= n; i++) {
      const [pu, pv] = [i * PLOT.w, j * PLOT.d];
      const world = (u, v) => [-80 + CA * (pu + u) - SA * (pv + v), 100 + SA * (pu + u) + CA * (pv + v)];
      const c = world(PLOT.w / 2, PLOT.d / 2);
      const kind = cropAt(...c);
      if (!kind) continue;
      const K = KIND[kind];
      const base = pos.length / 3;
      const keep = [];
      for (const v of V)
        for (const u of U) {
          const [x, z] = world(u, v);
          const e = near(d, x, z, o);
          const rim = u === 0 || v === 0 || u === U.at(-1) || v === V.at(-1);
          const zone = Math.min(...d.zones.map(([a, b, r]) => Math.hypot(a - x, b - z) - r), 9);
          const f = rim ? 0 : smooth(4.5, 5.9, e) * smooth(0, 1.4, zone) * smooth(1.2, 2, d.y(x, z)) * smooth(17, 14, d.y(x, z));
          keep.push(f > 0.02);
          pos.push(x, d.y(x, z) - 0.35 + f * (K.h + 0.35 + 0.1 * (noise2(x * 0.5, z * 0.5) - 0.5)), z);
          tint.push(K.id, u, v, f);
        }
      const W = U.length;
      let any = 0;
      for (let b = 0; b < V.length - 1; b++)
        for (let a = 0; a < W - 1; a++) {
          const q = b * W + a;
          if (!(keep[q] || keep[q + 1] || keep[q + W] || keep[q + W + 1])) continue;
          any++;
          idx.push(base + q, base + q + W, base + q + 1, base + q + 1, base + q + W, base + q + W + 1);
        }
      if (any) d.plots.push({ kind, world, w: PLOT.w - PLOT.gap, d: PLOT.d - PLOT.gap });
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('aC', new THREE.Float32BufferAttribute(tint, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: 'crops',
    vertPars: 'attribute vec4 aC; varying vec4 vC4; uniform float uTime;',
    begin: 'vC4 = aC; transformed.y += 0.07 * aC.w * sin(position.x * 0.22 + position.z * 0.13 + uTime * 1.5);',
    fragPars: 'varying vec4 vC4; float gFine;',
    normal: 'relief(gFine, 1.0)',
    color: /* glsl */ `{
      float far = smoothstep(95.0, 30.0, length(vWPos - cameraPosition));
      float n1 = texture2D(uNoise, vWPos.xz * 0.02).r, n2 = texture2D(uNoise, vWPos.xz * 0.21).b, n3 = texture2D(uNoise, vWPos.xz * 0.66).b;
      // 一行一行的作物；風吹過去時整片亮一道
      float row = 0.5 + 0.5 * sin(vC4.z * 8.4 + (n2 - 0.5) * 2.0);
      float gust = smoothstep(0.50, 0.68, texture2D(uNoise, vWPos.xz * 0.011 - uTime * vec2(0.016, 0.006)).r);
      vec3 a, b, hi;
      if (vC4.x < 0.5) { a = vec3(0.46, 0.34, 0.055); b = vec3(0.86, 0.66, 0.16); hi = vec3(1.0, 0.86, 0.38); }
      else if (vC4.x < 1.5) { a = vec3(0.34, 0.27, 0.07); b = vec3(0.80, 0.52, 0.16); hi = vec3(0.98, 0.78, 0.40); }
      else { a = vec3(0.34, 0.07, 0.08); b = vec3(0.86, 0.13, 0.17); hi = vec3(1.0, 0.44, 0.16); }
      float b1 = texture2D(uFine, vWPos.xz * 0.22, 0.8).r, b2 = texture2D(uFine, vWPos.xz * 0.12 + 0.4).r;
      float t = mix(0.55, row * 0.42 + n3 * 0.30 + b1 * 0.62, far) * (0.62 + 0.3 * n2 + 0.5 * b2);
      vec3 c = mix(a, b, clamp(t, 0.0, 1.0));
      c = mix(c, hi, smoothstep(0.55, 0.85, n3 * 0.6 + n1 * 0.5) * 0.5 + gust * 0.22);
      c *= mix(1.0, 0.52 + 1.15 * b1, far);
      gFine = b1 * 0.02 * far;
      c = mix(mix(a, vec3(0.20, 0.30, 0.07), 0.5), c, smoothstep(0.15, 0.95, vC4.w)); // 側面看到的是莖和葉
      diffuseColor.rgb = c; }`,
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.05 + 0.10 * uNight);',
  });
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  m.name = 'crops';
  return m;
}

/** 田邊與花坡：真的一叢一叢 */
export function plants(d) {
  const { s, rnd, q } = d;
  const o = {};
  const more = [0.55, 0.85, 1.15][q.level];
  for (const P of d.plots) {
    const n = Math.round(P.w * P.d * 0.42 * more);
    for (let i = 0; i < n; i++) {
      const [x, z] = P.world(0.5 + rnd() * (P.w - 1), 0.5 + rnd() * (P.d - 1));
      const e = near(d, x, z, o);
      if (e < 4.3 || e > 19 || (e > 7.5 && rnd() < 0.72) || !d.free(x, z, 0.3, 4)) continue;
      const f = smooth(4.5, 5.9, e);
      s.add(P.kind, x, d.y(x, z) - 0.05 + f * 0.14, z, rnd() * 6.3, 0.92 + rnd() * 0.28, null, { tiny: 74 });
    }
  }
  const step = [2.3, 1.75, 1.45][q.level];
  for (let z = -292; z < -28; z += step)
    for (let x = -262; x < -58; x += step) {
      const px = x + (rnd() - 0.5) * step;
      const pz = z + (rnd() - 0.5) * step;
      const k = lilyAt(px, pz);
      if (k < 0.1 || rnd() > k * 1.25) continue;
      const e = near(d, px, pz, o);
      if (e < 3.9 || e > 30 || (e > 14 && rnd() < 0.6)) continue;
      if (!d.free(px, pz, 0, 3.7)) continue;
      s.add('lily', px, d.y(px, pz) - 0.06, pz, rnd() * 6.3, 1.0 + rnd() * 0.5, null, { tiny: 78 });
    }
}
