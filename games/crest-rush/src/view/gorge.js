// 太魯閣峽谷：兩面大理石高牆、石窗山洞、藍綠色的溪、瀑布、吊橋、燕子。
// 石壁是沿著賽道一段一段長出來的；牆頂往外接到山坡（land.gorgeAt），看不到接縫。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GORGE, brook } from '../sim/land.js';
import { clamp, lerp, mulberry, noise2, smooth } from '../sim/world.js';
import { SKY_GLSL, U, patchMaterial } from './env.js';
import { lightAt } from './ground.js';
import { paint, solidMaterial } from './solid.js';

const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const eu = new THREE.Euler();
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();

/** 石窗山洞在賽道的哪裡、頂多高 */
export const CAVE = { from: 0.6965, to: 0.7085, h: 8.4 };
/** 吊橋 */
export const SPAN = 0.6855;
/** 瀑布：賽道比例、哪一側、寬、從離路面多高的地方流出來（0 = 牆頂） */
const FALLS = [[0.6685, -1, 3.4, 0], [0.6815, -1, 1.5, 0], [0.6925, -1, 1.5, 9.5], [0.69175, -1, 0.7, 7.2], [0.69335, -1, 0.9, 8.1], [0.7185, 1, 1.7, 0], [0.7295, 1, 1.1, 0]];

/* ------------------------------------------------------------ 石壁的材質 */
// 照著真的峽谷：靠近溪水的大理石被磨得又白又亮，紋路像在流動；往上是深灰色的岩壁，掛著白色和鏽色的水痕，石縫裡長滿樹叢。
// aR：x 明暗（大於 2 是礫石灘）、y 長了多少植物、z 離溪面多高；aU：沿著石壁攤平的座標（公尺）
const marble = () =>
  patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), {
    key: 'marble',
    vertPars: 'attribute vec3 aR; attribute vec2 aU; attribute vec3 aL; varying vec3 vR; varying vec2 vU; varying vec3 vL; varying vec3 vNW;',
    vert: 'vR = aR; vU = aU; vL = aL; vNW = normal;',
    fragPars: 'varying vec3 vR; varying vec2 vU; varying vec3 vL; varying vec3 vNW; float gFine, gRo; float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    color: /* glsl */ `{
      vec2 q = vU; vec3 wn = normalize(vNW); float hr = vR.z;
      float near = smoothstep(95.0, 14.0, length(vWPos - cameraPosition));
      float n1 = texture2D(uNoise, q * 0.017).r, n2 = texture2D(uNoise, q * 0.073 + 0.3).b, n3 = texture2D(uNoise, q * 0.33).b;
      vec3 c; gRo = 0.9;
      if (vR.x > 1.5) { // 礫石灘：灰灰白白的鵝卵石
        float e1 = texture2D(uNoise, q * 0.21).g, e2 = texture2D(uNoise, q * 0.47 + 0.4).g;
        c = mix(vec3(0.42, 0.44, 0.46), vec3(0.80, 0.79, 0.76), texture2D(uNoise, q * 0.9).r) * (0.62 + 0.5 * n2);
        c *= 1.0 - 0.62 * smoothstep(0.10, 0.45, max(e1, e2 * 0.9));
        c *= mix(0.55, 1.0, smoothstep(0.0, 0.28, hr)); // 貼著水的那一圈是濕的
        gFine = (1.0 - max(e1, e2)) * 0.05 * near;
      } else {
        float k1 = texture2D(uFine, q * 0.21).g, k2 = texture2D(uFine, q * 0.064 + 0.37).g;
        // 上半部：深灰色，一層一層的
        vec3 slate = mix(vec3(0.235, 0.262, 0.295), vec3(0.520, 0.540, 0.555), clamp(0.10 + 0.74 * k2 + 0.9 * (n1 - 0.46), 0.0, 1.0));
        slate *= 0.56 + 0.92 * k1;
        // 下半部：水磨過的大理石，灰藍色的線跟著彎
        float bend = texture2D(uNoise, q * 0.0052 + 0.13).r * 17.0 + n2 * 0.7;
        vec2 fl = vec2(q.y * 0.84 - q.x * 0.54 + bend, q.x * 0.84 + q.y * 0.54);
        float s1 = texture2D(uFine, fl * vec2(0.026, 0.0034)).b, s2 = texture2D(uFine, fl * vec2(0.105, 0.012) + 0.3).b;
        vec3 marb = mix(vec3(0.50, 0.56, 0.625), vec3(0.99, 0.99, 0.975), smoothstep(0.36, 0.56, s1 * 0.78 + n1 * 0.24));
        marb = mix(marb, vec3(0.30, 0.35, 0.42), smoothstep(0.41, 0.33, s1) * 0.70);
        marb *= 0.78 + 0.46 * s2;
        marb = mix(marb, marb * vec3(1.06, 0.93, 0.74), smoothstep(0.50, 0.66, n2) * 0.55);
        float pol = smoothstep(1.0, -1.0, (hr - 8.2 + (n1 - 0.46) * 24.0 + (n2 - 0.5) * 4.0) * 0.34);
        c = mix(slate, marb, pol);
        // 從石縫流下來的水痕：白色的鈣華，旁邊帶一點鏽色
        float dr = texture2D(uNoise, vec2(q.x * 0.26, q.y * 0.0085)).b, on = smoothstep(0.38, 0.58, texture2D(uNoise, q * vec2(0.035, 0.016) + 0.6).r) * (1.0 - abs(wn.y)) * (1.0 - 0.75 * pol);
        c = mix(c, vec3(0.50, 0.35, 0.19) * (0.7 + 0.5 * k1), smoothstep(0.52, 0.57, dr) * (1.0 - smoothstep(0.57, 0.62, dr)) * on * 0.62);
        c = mix(c, vec3(0.84, 0.845, 0.82) * (0.78 + 0.3 * k1), smoothstep(0.58, 0.68, dr) * on * 0.85);
        c = mix(c, c * 0.5, smoothstep(0.40, 0.30, dr) * on * 0.7);
        // 壺穴：燕子住的小洞
        vec2 hc = q / vec2(4.4, 3.2), id = floor(hc), hf = fract(hc) - 0.5; float r1 = h2(id);
        hf -= 0.24 * (vec2(h2(id + 3.1), h2(id + 7.7)) - 0.5) * 2.0;
        float rd = length(hf * vec2(1.0, 1.3) + (n3 - 0.5) * 0.34) / (0.17 + 0.19 * h2(id + 1.7));
        float hole = step(0.80, r1) * smoothstep(7.5, 9.5, hr) * smoothstep(24.0, 17.0, hr) * smoothstep(0.34, 0.50, n1) * step(abs(wn.y), 0.6) * step(vR.x, 1.01) * (1.0 - vR.y);
        c *= 1.0 + 0.35 * hole * smoothstep(1.35, 1.0, rd) * step(hf.y, 0.0);
        c = mix(c, c * 0.16 + marb * 0.34 * smoothstep(0.02, -0.16, hf.y), hole * smoothstep(1.04, 0.66, rd));
        // 石縫和平台上的青苔
        float ms = smoothstep(0.42, 0.80, vR.y + (n3 - 0.5) * 0.9 + max(wn.y, 0.0) * 0.55);
        float lf = texture2D(uFine, q * 0.36).a;
        c = mix(c, mix(vec3(0.045, 0.105, 0.030), vec3(0.260, 0.400, 0.105), clamp(lf * 1.1 - 0.15 + 0.3 * (n2 - 0.5), 0.0, 1.0)), ms * 0.94);
        if (wn.y < -0.35) c *= vec3(1.22, 1.14, 1.20); // 洞頂只吃得到地面反光，補回石頭的顏色
        gFine = mix(mix(k1 * 0.030 + k2 * 0.10, s2 * 0.012 + s1 * 0.05, pol), lf * 0.06, ms) * near;
        gRo = mix(0.88, 0.42, pol * (1.0 - ms));
        c *= vR.x;
      }
      diffuseColor.rgb = c; }`,
    rough: 'roughnessFactor = gRo;',
    normal: 'relief(gFine, 1.0)',
    // 峽谷裡曬不到太陽，靠對面白色石壁的反光補亮
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (vec3(0.185, 0.190, 0.185) * (1.0 - uNight) + vL * smoothstep(0.1, 0.9, uNight));',
  });

// 石壁由下到上的排數：山洞那一段，前 A 排是靠山的牆、接著 B 排是洞頂、剩下 C 排是外側的崖面
const A = 9;
const B = 12;
const C = 14;
const FACE = A + B + C;
const CAP = [1.2, 3.2, 6.5, 10.5, 15]; // 牆頂往外蓋多遠
const bell = (x, a, b, c, d) => smooth(a, b, x) * smooth(d, c, x);

/** 一邊加點一邊接面的小工具 */
const mesh = () => {
  const pos = [];
  const aR = [];
  const aU = [];
  const idx = [];
  return {
    add: (x, y, z, dark, green, hr, u, v) => { pos.push(x, y, z); aR.push(dark, green, hr); aU.push(u, v); },
    quad: (q, R, flip) => (flip ? idx.push(q, q + R, q + 1, q + 1, q + R, q + R + 1) : idx.push(q, q + 1, q + R, q + 1, q + R + 1, q + R)),
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', f32(pos, 3)).setAttribute('aR', f32(aR, 3)).setAttribute('aU', f32(aU, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    },
  };
};

export class Gorge {
  constructor(d) {
    const { sim, q } = d;
    this.sim = sim;
    this.t = sim.track;
    this.land = sim.waves;
    this.L = this.t.length;
    this.lamps = d.lamps;
    this.q = q.level;
    this.a = {};
  }

  /** 沿賽道 s、離路緣 e（sd 右正左負）的位置 */
  spot(s, sd, e, out = {}) {
    const a = this.t.at(s, 0, this.a);
    const off = sd * (a.w + e);
    out.x = a.x - a.tz * off;
    out.z = a.z + a.tx * off;
    out.y = a.y;
    return out;
  }

  /** 牆頂在這裡有多高 */
  crest(s, sd, e) {
    const p = this.spot(s, sd, e);
    return this.land.terrain(p.x, p.z);
  }

  /** 石壁凸出來多少（公尺）。hr 離溪面多高、h 離路面多高 */
  relief(s, y, sd, hr, h) {
    const fin = 1.45 - 4.2 * Math.abs(noise2(s * 0.034 + sd * 9, y * 0.016)); // 一道一道直立的稜
    const q = y * 0.40 + s * 0.085 * sd + 1.1 * noise2(s * 0.045, y * 0.05 + sd);
    const step = (q - Math.floor(q) - 0.5) * 0.62; // 斜斜的岩層，每一層往外突一點
    const fine = 0.42 * noise2(s * 0.19, y * 0.24 + sd * 5) + 0.17 * noise2(s * 0.47 + 7, y * 0.55);
    const low = smooth(12, 6, hr); // 水磨過的地方圓圓滑滑，沒有稜角
    let b = lerp(fin + step + fine, 1.25 * noise2(s * 0.07 + sd * 4, y * 0.10) + 0.55 * noise2(s * 0.16, y * 0.21 + 3), low);
    if (sd > 0) {
      const over = clamp(0.62 + 0.9 * noise2(s * 0.022, 17), 0, 1); // 路是鑿進山壁裡的：下面凹、上面的岩石罩在頭上
      b += over * (2.5 * bell(h, 5.2, 7.6, 11, 17) - 1.15 * bell(h, -1, 0.6, 3.6, 5.6));
      return Math.min(b, lerp(1.15, 2.95, smooth(4.6, 6.8, h)));
    }
    return Math.min(b - 1.3 * bell(hr, -3, -0.5, 1.6, 4), 2.3); // 對岸的底部被溪水掏空
  }

  /** 這裡長了多少植物，0～1 */
  green(s, y, sd, hr) {
    const n = 0.72 * noise2(s * 0.043 + sd * 3, y * 0.055) + 0.5 * noise2(s * 0.13 + 2, y * 0.15 + 7);
    return smooth(0, 0.34, n + lerp(-0.72, 0.30, smooth(5, 25, hr)));
  }

  /** 石壁上的一點：f 0 底 → 1 頂 */
  wall(s, sd, f, out = {}) {
    const g = this.sim.map.gorge;
    const e0 = sd < 0 ? GORGE.shelf + g.river : GORGE.wall;
    const road = this.t.at(s, 0, this.a).y;
    const river = Math.max(0.2, road - brook(s / this.L));
    const lo = sd < 0 ? Math.max(-1.8, river - 1.8) : road - 1;
    const hi = Math.max(lo + 0.5, this.crest(s, sd, e0 + 5));
    const y = lerp(lo, hi, f);
    const tall = smooth(2, 10, hi - lo);
    const b = this.relief(s, y, sd, y - river, y - road) * tall * (sd > 0 ? 1 : smooth(0, 0.05, f));
    const e = e0 + 0.35 + f * 0.9 * tall - b;
    this.spot(s, sd, e, out);
    out.y = y;
    out.hi = hi;
    out.lo = lo;
    out.e = e;
    out.b = b;
    out.hr = y - river;
    out.green = Math.max(this.green(s, y, sd, y - river), smooth(0.9, 0.99, f)) * tall;
    return out;
  }

  /** 一整面牆（含牆頂）；山洞那一段，靠山的牆往外長成石頂，跨過馬路 */
  side(sd, u0, u1) {
    const { L, t } = this;
    const n = Math.round(((u1 - u0) * L) / [1.5, 1.05, 0.8][this.q]);
    const M = mesh();
    const p = {};
    const R = FACE + CAP.length;
    // 每一圈：[賽道比例, 山洞程度]。洞口那一面是同一個位置、從 0 慢慢長到 1 的好幾圈，正面才會平整
    const rings = [];
    for (let i = 0; i <= n; i++) rings.push([lerp(u0, u1, i / n), 0]);
    if (sd > 0) {
      const mouth = [0, 0.06, 0.14, 0.24, 0.35, 0.46, 0.57, 0.68, 0.79, 0.88, 0.95, 1];
      const inside = rings.filter(([u]) => u > CAVE.from && u < CAVE.to).map(([u]) => [u, 1]);
      const rest = rings.filter(([u]) => u < CAVE.from - 0.0002);
      const tail = rings.filter(([u]) => u > CAVE.to + 0.0002);
      rings.splice(0, rings.length, ...rest, ...mouth.map((k) => [CAVE.from, k]), ...inside, ...mouth.map((k) => [CAVE.to, 1 - k]), ...tail);
    }
    const c = {};
    let mouthU = 0; // 洞口那一面是攤平的，紋路的橫座標要另外往前推
    rings.forEach(([u, cave], i) => {
      const s = u * L;
      const a = t.at(s, 0, {});
      const full = this.wall(s, sd, 1, {});
      const river = Math.max(0.2, a.y - brook(u));
      if (i && Math.abs(rings[i - 1][0] - u) < 1e-7) mouthU += 1.1;
      // 靠近洞口時，牆上的格線先對齊洞頂的高度
      const snap = sd > 0 ? smooth(0.007, 0.0015, Math.max(CAVE.from - u, u - CAVE.to, 0)) : 0;
      const fc = clamp((a.y + CAVE.h - full.lo) / (full.hi - full.lo), 0.1, 0.9);
      let arc = 0;
      let px = 0;
      let py = 0;
      for (let k = 0; k < FACE; k++) {
        const f0 = (k / (FACE - 1)) ** 1.15; // 低的地方離眼睛近，切細一點
        const f = lerp(f0, k < A ? (k / (A - 1)) * fc * 0.96 : k < A + B ? fc * (0.96 + (0.04 * (k - A + 1)) / B) : lerp(fc, 1, (k - A - B) / (C - 1)), snap);
        this.wall(s, sd, f, p);
        let dark = lerp(sd < 0 ? 0.72 : 0.86, 1, smooth(0, 0.16, f));
        dark *= lerp(0.60, 1.10, smooth(-1.9, 1.5, p.b)); // 凹進去的地方比較暗，輪廓才出得來
        if (sd > 0) dark *= 1 - 0.34 * bell(p.y - a.y, -1, 0.5, 4.2, 6.6); // 罩在頭上的岩石擋住了天光
        let { green } = p;
        if (cave > 0) {
          let off;
          if (k < A) { const v = k / (A - 1); off = a.w + GORGE.wall + 0.3 - 0.9 * v ** 2 - 0.45 * noise2(s * 0.21, v * 2.1) - 0.16 * noise2(s * 0.6, v * 6); c.y = a.y - 1 + (v * 3) / 3.4 * (CAVE.h + 0.2); }
          else if (k < A + B) { const v = (k - A) / (B - 1); off = lerp(a.w + 2.2, -(a.w + 3.4), v); c.y = a.y + CAVE.h + 1.1 * Math.sin(Math.PI * clamp(v * 0.9 + 0.08, 0, 1)) + 0.7 * noise2(s * 0.17, v * 3.1) + 0.28 * noise2(s * 0.5, v * 9); }
          else { const v = (k - A - B) / (C - 1); off = lerp(-(a.w + 4.3), -(a.w + 1.6), v ** 1.6) - (1.3 * noise2(s * 0.09, v * 2.4 + 3) + 0.4 * noise2(s * 0.3, v * 7)) * (1 - v * 0.5); c.y = lerp(a.y + CAVE.h - 0.3, full.hi, v); }
          p.x = lerp(p.x, a.x - a.tz * off, cave);
          p.z = lerp(p.z, a.z + a.tx * off, cave);
          p.y = lerp(p.y, c.y, cave);
          if (cave < 1 && k >= A) { const j = 1.0 * noise2(cave * 5 + k * 0.5, k * 0.3) * Math.sin(cave * Math.PI) * (u < (CAVE.from + CAVE.to) / 2 ? -1 : 1); p.x += a.tx * j; p.z += a.tz * j; }
          dark = lerp(dark, k < A ? lerp(0.56, 0.68, k / A) : k < A + B ? 0.62 : 0.98, cave);
          green = k < A + B ? green * (1 - cave) : this.green(s + cave * 11, p.y, sd, p.y - river + 3);
        }
        const lx = p.x - a.x, lz = p.z - a.z;
        const off = -lx * a.tz + lz * a.tx;
        if (k) arc += Math.hypot(off - px, p.y - py);
        else arc = p.y;
        px = off;
        py = p.y;
        M.add(p.x, p.y, p.z, dark, green, p.y - river, s + mouthU, arc);
      }
      const e0 = full.e;
      CAP.forEach((q, k) => {
        const b = this.spot(s, sd, e0 + q, {});
        const h = this.land.terrain(b.x, b.z);
        M.add(b.x, k === CAP.length - 1 ? h - 2.6 : Math.max(h, k ? h : full.hi) + [0.5, 0.45, 0.25, 0.12, 0][k] + 0.5 * noise2(s * 0.2, q), b.z, 1, 1, 30, s + mouthU, arc + q);
      });
      if (i < rings.length - 1) for (let k = 0; k < R - 1; k++) M.quad(i * R + k, R, sd < 0);
    });
    return M.build();
  }

  /** 對岸腳下的礫石灘：溪流轉彎的內側比較寬 */
  gravel(u0, u1) {
    const { L } = this;
    const g = this.sim.map.gorge;
    const n = Math.round(((u1 - u0) * L) / 1.7);
    const M = mesh();
    for (let i = 0; i <= n; i++) {
      const u = lerp(u0, u1, i / n);
      const s = u * L;
      const y = Math.max(0.3, this.t.at(s, 0, {}).y - brook(u));
      const w = clamp(2.5 + 4.4 * noise2(s * 0.026, 11), 0.2, 5.6);
      for (let k = 0; k < 6; k++) {
        const v = k / 5;
        const p = this.spot(s, -1, GORGE.shelf + g.river + 1.6 - (w + 1.6) * (1 - v), {});
        const h = -0.3 + 0.95 * v ** 0.8 + 0.12 * noise2(s * 0.3, v * 5);
        M.add(p.x, y + h, p.z, 2, 0, h, s, v * w);
      }
      if (i < n) for (let k = 0; k < 5; k++) M.quad(i * 6 + k, 6, true);
    }
    return M.build();
  }

  /** 路邊往溪裡下去的石坡：被水磨白的大理石 */
  bank(u0, u1) {
    const { L, t } = this;
    const n = Math.round(((u1 - u0) * L) / 1.5);
    const M = mesh();
    const P = [[2.2, -0.35], [GORGE.shelf, -0.5], [GORGE.shelf + 0.35, 0.1], [GORGE.shelf + 0.42, 0.28], [GORGE.shelf + 0.75, 0.5], [GORGE.shelf + 1.3, 0.75], [GORGE.shelf + 2.1, 1.15]];
    for (let i = 0; i <= n; i++) {
      const s = lerp(u0, u1, i / n) * L;
      const a = t.at(s, 0, {});
      const river = Math.max(0.2, a.y - brook(s / L));
      const deep = brook(s / L) + 0.9;
      P.forEach(([e, y0], k) => {
        const j = k > 1 ? 0.75 * noise2(s * 0.13, k * 0.9) + 0.3 * noise2(s * 0.4, k) : 0;
        const q = this.spot(s, -1, e + j, {});
        const y = Math.max(a.y + (k > 1 ? -0.5 - y0 * deep : y0), -2.2);
        M.add(q.x, y, q.z, [1, 1, 0.98, 0.94, 0.9, 0.84, 0.7][k], k < 2 ? 1 : k === 2 ? 0.45 : 0, y - river, s, y + e);
      });
      if (i < n) for (let k = 0; k < P.length - 1; k++) M.quad(i * P.length + k, P.length, true);
    }
    return M.build();
  }

  /** 山洞靠溪那側的石柱：柱子之間就是一扇一扇的石窗 */
  pillars() {
    const { L, t } = this;
    const out = [];
    const s0 = CAVE.from * L;
    const s1 = CAVE.to * L;
    const n = Math.round((s1 - s0) / 7.2);
    const S = 14;
    const H = 14;
    for (let i = 0; i <= n; i++) {
      const s = lerp(s0 + 1.1, s1 - 1.1, i / n);
      const a = t.at(s, 0, {});
      const off = -(a.w + 3.5);
      const M = mesh();
      for (let j = 0; j <= H; j++)
        for (let k = 0; k <= S; k++) {
          const v = j / H;
          const an = (k / S) * Math.PI * 2;
          const r = (1.05 + 3.3 * Math.abs(v - 0.42) ** 1.7) * (1 + 0.2 * noise2(Math.cos(an) * 1.3 + i * 4, v * 3 + Math.sin(an)) + 0.07 * noise2(Math.cos(an) * 4 + i, v * 11 + Math.sin(an) * 4));
          const along = Math.cos(an) * r * 1.15;
          const lat = off + Math.sin(an) * r * 0.62;
          const y = a.y - 1.4 + v * (CAVE.h + 2.6);
          M.add(a.x + a.tx * along - a.tz * lat, y, a.z + a.tz * along + a.tx * lat, 0.86, 0, 6 + v * 9, s + an * 1.3, y);
          if (j < H && k < S) M.quad(j * (S + 1) + k, S + 1, true);
        }
      out.push(M.build());
    }
    return out;
  }

  /* ---------------------------------------------------------- 溪 */
  /** 溪流的中線：峽谷裡貼著石壁走，出了峽谷就彎進海裡 */
  stream() {
    const { L, sim } = this;
    const g = sim.map.gorge;
    const pts = [];
    for (let u = g.left[0] - 0.0005; u < 0.7085; u += 0.0022) {
      const p = this.spot(u * L, -1, GORGE.shelf + g.river / 2 + 0.6, {});
      pts.push([p.x, p.z, g.river / 2 + 1.6, Math.max(0.3, p.y - brook(u))]);
    }
    const [x, z] = pts.at(-1);
    for (const [dx, dz, w, y] of [[11, -3, 6.5, 5], [22, -4, 8, 2.2], [34, -3, 11, 0.5], [56, 0, 15, 0.12], [80, 4, 20, -0.3]]) pts.push([x + dx, z + dz, w, y]);
    return pts;
  }

  water(pts) {
    const cv = new THREE.CatmullRomCurve3(pts.map(([x, z, , y]) => new THREE.Vector3(x, y, z)), false, 'centripetal');
    const wide = (f) => { const k = clamp(f, 0, 0.9999) * (pts.length - 1); const i = k | 0; return lerp(pts[i][2], pts[i + 1][2], k - i); };
    const pos = [];
    const aW = [];
    const idx = [];
    const len = cv.getLength();
    const n = Math.round(len / 1.7);
    const K = [-1, -0.7, -0.3, 0.3, 0.7, 1];
    for (let i = 0; i <= n; i++) {
      const c = cv.getPoint(i / n);
      const t = cv.getTangent(i / n);
      const l = Math.hypot(t.x, t.z);
      const w = wide(i / n);
      // 瀑布底下一片白
      let churn = 0;
      for (const [u, sd] of FALLS) if (sd < 0) { const p = this.spot(u * this.L, -1, GORGE.shelf + this.sim.map.gorge.river - 0.5, {}); churn = Math.max(churn, smooth(5.5, 1, Math.hypot(p.x - c.x, p.z - c.z))); }
      for (const k of K) {
        pos.push(c.x + (-t.z / l) * w * k, c.y, c.z + (t.x / l) * w * k);
        aW.push((1 - Math.abs(k)) * w, (i / n) * len, churn, smooth(1, 0.86, i / n));
      }
      if (i < n) for (let k = 0; k < K.length - 1; k++) { const a = i * K.length + k; idx.push(a, a + 1, a + K.length, a + 1, a + K.length + 1, a + K.length); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(pos, 3)).setAttribute('aW', f32(aW, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, uniforms: { ...U },
      vertexShader: 'attribute vec4 aW; varying vec4 vQ; varying vec3 vW; void main() { vQ = aW; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec4 vQ; varying vec3 vW; uniform sampler2D uNoise; uniform vec3 uHemi;
        ${SKY_GLSL}
        void main() {
          vec3 toF = vW - cameraPosition; float dist = length(toF); vec3 d = toF / dist;
          float run = uTime * 2.6;
          vec2 f1 = texture2D(uNoise, vec2(vQ.x * 0.075, (vQ.y - run) * 0.028)).rg, f2 = texture2D(uNoise, vec2(vQ.x * 0.17 + 0.3, (vQ.y - run * 1.5) * 0.055)).gb;
          float calm = smoothstep(160.0, 30.0, dist);
          vec3 N = normalize(vec3((f1.x - 0.5) * 0.42 + (f2.x - 0.5) * 0.3 * calm, 1.0, (f1.y - 0.5) * 0.42 + (f2.y - 0.5) * 0.3 * calm));
          // 大理石粉讓溪水變成牛奶一樣的藍綠色
          vec3 body = mix(vec3(0.34, 0.80, 0.80), vec3(0.045, 0.42, 0.56), smoothstep(0.2, 3.6, vQ.x + (f1.x - 0.5) * 1.6));
          vec3 lit = uSunCol * 0.17 + uHemi * 0.56;
          vec3 col = body * lit * (0.88 + 0.28 * f1.x);
          vec3 r = reflect(d, N); r.y = abs(r.y) + 0.03;
          col = mix(col, skyBase(normalize(r)), 0.03 + 0.62 * pow(1.0 - max(dot(N, -d), 0.0), 5.0));
          float foam = smoothstep(0.60, 0.78, f1.y * 0.5 + f2.x * 0.5 + 0.30 * smoothstep(1.5, 0.0, vQ.x) + 0.16 * (1.0 - vQ.w));
          foam = max(foam * 0.8, vQ.z * smoothstep(0.25, 0.62, f2.y * 0.55 + f1.x * 0.45 + vQ.z * 0.3));
          col = mix(col, lit * vec3(1.04, 1.08, 1.08), clamp(foam, 0.0, 1.0) * 0.9);
          gl_FragColor = vec4(aerial(col, d, dist), vQ.w);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.name = 'stream';
    return m;
  }

  /** 瀑布：貼著石壁往下掉，底下一團水霧 */
  falls() {
    const pos = [];
    const aW = [];
    const idx = [];
    this.mist = [];
    for (const [u, sd, w, from] of FALLS) {
      const s = u * this.L;
      const p = this.wall(s, sd, 1, {});
      const road = this.t.at(s, 0, {}).y;
      const top = from ? road + from : p.hi + 0.25;
      const bot = sd < 0 ? Math.max(0.3, road - brook(u)) : road - 0.9;
      const H = top - bot;
      if (H < 4) continue;
      const nv = 24;
      const nu = 8;
      const v0 = pos.length / 3;
      const out = new Array(nu + 1).fill(99); // 水只會越拋越外面，不會跟著石頭凹回去
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const v = j / nv;
          const x = (i / nu - 0.5) * 2;
          const y = top - H * v;
          const ss = s + w * (x * (0.74 + 0.42 * v) + 0.16 * noise2(v * 1.1 + u * 90, x * 0.3));
          const k = this.wall(ss, sd, clamp((y - p.lo) / (p.hi - p.lo), 0, 1), {});
          out[i] = Math.min(out[i], k.e, p.e) - (sd < 0 ? 0.05 : 0.015);
          const P = this.spot(ss, sd, out[i] - 0.35 - 0.3 * Math.cos(x * 1.5) * (0.5 + v), {});
          pos.push(P.x, y, P.z);
          aW.push((i / nu) * w * 2 + u * 700, v * H, x, Math.min(1, v * 14) * smooth(1, 0.9, v));
          if (i < nu && j < nv) { const a = v0 + j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); }
        }
      const q = this.spot(s, sd, this.wall(s, sd, 0.1, {}).e - (sd < 0 ? 2 : 0.9), {});
      for (let i = 0; i < (sd < 0 ? 5 : 2); i++) this.mist.push({ x: q.x, y: bot + 0.5, z: q.z, w, p: i * 1.3 + u * 50, k: sd < 0 ? 1 : 0.5 });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(pos, 3)).setAttribute('aW', f32(aW, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { ...U },
      vertexShader: 'attribute vec4 aW; varying vec4 vQ; varying vec3 vW; void main() { vQ = aW; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec4 vQ; varying vec3 vW; uniform sampler2D uNoise; uniform vec3 uHemi;
        ${SKY_GLSL}
        void main() {
          vec3 toF = vW - cameraPosition; float dist = length(toF); vec3 d = toF / dist;
          // 一股一股的細水絲：橫的很密、直的拉得很長，越往下掉得越快
          float y = sqrt(vQ.y + 0.6) * 4.2;
          float big = texture2D(uNoise, vec2(vQ.x * 0.11, y * 0.020 - uTime * 0.16)).b;
          float mid = texture2D(uNoise, vec2(vQ.x * 0.42 + 0.4, y * 0.034 - uTime * 0.34)).r;
          float fine = texture2D(uNoise, vec2(vQ.x * 1.30 + 0.7, y * 0.045 - uTime * 0.50)).b;
          float s = big * 0.34 + mid * 0.38 + mix(0.5, fine, smoothstep(70.0, 25.0, dist)) * 0.28;
          vec3 lit = uSunCol * 0.17 + uHemi * 0.72;
          vec3 col = lit * mix(vec3(0.50, 0.76, 0.84), vec3(1.06), smoothstep(0.40, 0.62, s));
          float edge = 1.0 - vQ.z * vQ.z;
          float a = smoothstep(0.30, 0.62, s + edge * 0.42 - 0.20) * (0.45 + 0.55 * smoothstep(0.40, 0.60, s)) * vQ.w;
          a *= smoothstep(0.0, 0.25, edge);
          gl_FragColor = vec4(aerial(col, d, dist), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.renderOrder = 3;
    m.name = 'falls';
    return m;
  }

  /* ---------------------------------------------------------- 吊橋 */
  bridge() {
    const { L } = this;
    const s = SPAN * L;
    const r = this.wall(s, 1, 1, {});
    const l = this.wall(s, -1, 1, {});
    const y = Math.min(r.hi, l.hi) + 0.5;
    const A = new THREE.Vector3(r.x - (l.x - r.x) * 0.06, y, r.z - (l.z - r.z) * 0.06);
    const B = new THREE.Vector3(l.x + (l.x - r.x) * 0.06, y, l.z + (l.z - r.z) * 0.06);
    const span = A.distanceTo(B);
    const yaw = Math.atan2(B.x - A.x, B.z - A.z);
    const deck = (f) => v3.lerpVectors(A, B, f).setY(y - 2.1 * (1 - (2 * f - 1) ** 2));
    const out = [];
    const n = Math.round(span / 0.62);
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const p = deck(f).clone();
      const g = new THREE.BoxGeometry(2.1, 0.12, 0.46).rotateX(Math.asin(clamp((-8.4 * (2 * f - 1)) / span, -0.6, 0.6)) * -1).rotateY(yaw).translate(p.x, p.y, p.z);
      out.push(paint(g, i % 2 ? '#7fa39b' : '#6f958d', { rough: 0.9 }));
    }
    // 兩條主纜、扶手與垂下來的吊索
    const tube = (pts, rr, col, seg) => out.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, rr, 6), col, { rough: 0.45 }));
    const [nx, nz] = [Math.cos(yaw), -Math.sin(yaw)];
    for (const e of [-1, 1]) {
      const rail = [];
      const main = [];
      for (let i = 0; i <= 12; i++) {
        const f = i / 12;
        const p = deck(f);
        rail.push(new THREE.Vector3(p.x + nx * e * 1.05, p.y + 1.0, p.z + nz * e * 1.05));
        main.push(new THREE.Vector3(p.x + nx * e * 1.15, lerp(p.y + 1.15, y + 4.1, (2 * f - 1) ** 2), p.z + nz * e * 1.15));
      }
      tube(rail, 0.05, '#2f8f86', 24);
      tube(main, 0.085, '#2f8f86', 30);
      for (let i = 1; i < 24; i++) {
        const f = i / 24;
        const p = deck(f);
        const hi = lerp(p.y + 1.15, y + 4.1, (2 * f - 1) ** 2);
        out.push(paint(new THREE.CylinderGeometry(0.025, 0.025, hi - p.y, 4).translate(p.x + nx * e * 1.12, (hi + p.y) / 2, p.z + nz * e * 1.12), '#58aea4', { rough: 0.5 }));
      }
    }
    for (const P of [A, B])
      for (const e of [-1, 1]) {
        out.push(paint(new THREE.BoxGeometry(0.5, 6.2, 0.5).translate(P.x + nx * e * 1.3, P.y + 1.5, P.z + nz * e * 1.3), '#2a7f78', { rough: 0.5 }));
        if (e > 0) out.push(paint(new THREE.BoxGeometry(3.3, 0.42, 0.42).rotateY(yaw).translate(P.x, P.y + 4.1, P.z), '#2a7f78', { rough: 0.5 }));
      }
    const m = new THREE.Mesh(mergeGeometries(out.map((g) => g.index ? g.toNonIndexed() : g)), solidMaterial());
    m.castShadow = m.receiveShadow = true;
    m.name = 'span';
    return { m, at: (f) => deck(f).clone(), yaw };
  }
}

/* ------------------------------------------------------------ 石縫裡的樹叢和芒草 */
/** 一叢灌木：一片一片的葉子往外、往下垂；法線朝外，受光才會蓬蓬的 */
function shrub(n, { seed = 5, long = 0.42, wide = 0.2, droop = 0.35, flat = 0.75 } = {}) {
  const rnd = mulberry(seed);
  const pos = [];
  const nor = [];
  const col = [];
  const put = (p, N, k) => { pos.push(...p); nor.push(N.x, N.y, N.z); col.push(k, k, k); };
  const D = new THREE.Vector3();
  const X = new THREE.Vector3();
  const N = new THREE.Vector3();
  const tip = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283;
    const e = Math.asin(rnd() * 1.5 - 0.5);
    D.set(Math.cos(e) * Math.cos(a), Math.sin(e) * flat, Math.cos(e) * Math.sin(a));
    const r = 0.30 + 0.38 * rnd();
    const b = D.clone().multiplyScalar(r);
    tip.copy(D).setY(D.y - droop * (0.4 + rnd())).normalize();
    X.set(rnd() - 0.5, rnd() * 0.5, rnd() - 0.5).cross(tip).normalize();
    const l = long * (0.7 + rnd() * 0.7);
    const w = wide * (0.7 + rnd() * 0.6);
    N.copy(D).setY(D.y + 0.55).normalize();
    const k = (0.42 + 0.62 * r) * (0.74 + 0.26 * (D.y + 0.5)) * (0.85 + 0.3 * rnd());
    const at = (u, v) => [b.x + tip.x * l * u + X.x * w * v, b.y + tip.y * l * u + X.y * w * v, b.z + tip.z * l * u + X.z * w * v];
    for (const [u, v, m] of [[-0.2, 0, 0.62], [0.42, 1, 0.95], [0.42, -1, 0.9], [0.42, 1, 0.95], [1, 0, 1.25], [0.42, -1, 0.9]]) put(at(u, v), N, k * m);
  }
  return leafGeo(pos, nor, col);
}
/** 一叢芒草：細細長長的葉子，往外彎 */
function tuft(n, seed = 9) {
  const rnd = mulberry(seed);
  const pos = [];
  const nor = [];
  const col = [];
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283;
    const c = Math.cos(a);
    const q = Math.sin(a);
    const l = 0.7 + rnd() * 0.7;
    const out = 0.35 + rnd() * 0.55;
    const w = 0.035 + rnd() * 0.02;
    const P = [0, 0.4, 0.75, 1].map((t) => [out * t * l, (t * 1.5 - 1.05 * t * t) * l, w * (1 - t * 0.9)]);
    for (let k = 0; k < 3; k++) {
      const [x0, y0, w0] = P[k];
      const [x1, y1, w1] = P[k + 1];
      const v = [[x0, y0, w0], [x0, y0, -w0], [x1, y1, w1], [x1, y1, w1], [x0, y0, -w0], [x1, y1, -w1]];
      v.forEach(([x, y, e], j) => { pos.push(c * x - q * e, y, q * x + c * e); nor.push(c * 0.4, 0.9, q * 0.4); const m = (0.55 + 0.6 * ((k + (j === 2 || j === 3 || j === 5 ? 1 : 0)) / 3)) * (0.85 + rnd() * 0.05); col.push(m, m, m); });
    }
  }
  return leafGeo(pos, nor, col);
}
const leafGeo = (pos, nor, col) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', f32(pos, 3)).setAttribute('normal', f32(nor, 3)).setAttribute('color', f32(col, 3));
  return g;
};
const foliage = () => {
  const m = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), {
    key: 'scrub',
    vertPars: 'uniform float uTime; varying float vT;',
    begin: 'transformed.xz += vec2(sin(uTime * 1.5 + instanceMatrix[3].x), cos(uTime * 1.2 + instanceMatrix[3].z)) * 0.035 * length(position);',
    fragPars: '',
    // 兩面都照朝外的法線打光，背面才不會黑成一片
    normal: 'normal = normalize(vNormal);',
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * mix(0.10, 0.16, uNight);',
  });
  return m;
};
const LEAF = ['#4f8a34', '#67a23c', '#3f7a38', '#86b548', '#578f3a'].map((c) => new THREE.Color(c));
const DRY = ['#c9b36a', '#b5a558', '#9fae55', '#d3bd7e'].map((c) => new THREE.Color(c));

function scrub(G, map) {
  const rnd = mulberry(77);
  const { L, q } = G;
  const mat = foliage();
  const kinds = [shrub([30, 42, 60][q]), shrub([26, 36, 50][q], { seed: 8, long: 0.6, wide: 0.15, droop: 0.9, flat: 0.5 }), tuft([11, 15, 20][q])];
  const CH = 5;
  const out = [];
  const bins = {};
  const c = new THREE.Color();
  const e = new THREE.Euler();
  const add = (k, u, p, yaw, size, color) => {
    const b = Math.min(CH - 1, Math.floor(((u - 0.655) / 0.095) * CH));
    (bins[`${b}.${k}`] ??= []).push([p.x, p.y, p.z, yaw, size, color]);
  };
  const N = [620, 1050, 1700][q];
  for (let i = 0; i < N; i++) {
    const sd = rnd() < 0.48 ? -1 : 1;
    const [a, b] = sd < 0 ? map.left : map.right;
    const u = lerp(a - 0.002, b + 0.001, rnd());
    const top = rnd() < 0.24; // 牆頂那一圈往下掛
    const f = top ? 0.97 + rnd() * 0.03 : rnd() ** 0.8;
    const cave = sd > 0 && u > CAVE.from - 0.0025 && u < CAVE.to + 0.0025;
    const p = G.wall(u * L, sd, f, {});
    if (p.hi - p.lo < 6 || (cave && !top)) continue;
    if (!top && p.green < 0.35 + rnd() * 0.5) continue;
    const road = G.t.at(u * L, 0, {});
    if (cave) { const r = G.spot(u * L, -1, 1.2, {}); p.x = r.x; p.z = r.z; p.y += 0.3; }
    const yaw = Math.atan2(road.x - p.x, road.z - p.z) + (rnd() - 0.5) * 1.2;
    const t = rnd();
    const k = t < 0.5 ? 0 : t < 0.74 ? 1 : 2;
    const size = (k === 2 ? 1.0 + rnd() * 1.1 : 1.15 + rnd() * 1.5) * (top ? 1.3 : 1);
    add(k, u, p, yaw, size, c.copy(k === 2 && rnd() < 0.6 ? DRY[(rnd() * 4) | 0] : LEAF[(rnd() * 5) | 0]).multiplyScalar(0.85 + rnd() * 0.35).clone());
  }
  // 山洞正面那一大片岩壁
  for (let i = 0; i < N * 0.13; i++) {
    const end = rnd() < 0.7 ? 0 : 1;
    const u = end ? CAVE.to : CAVE.from;
    const a = G.t.at(u * L, 0, {});
    const off = lerp(-(a.w + 2.5), a.w + 2, rnd());
    const hi = G.wall(u * L, 1, 1, {}).hi;
    const y = lerp(a.y + CAVE.h + 0.9, hi, rnd() ** 0.85);
    const k = rnd() < 0.55 ? 0 : rnd() < 0.5 ? 1 : 2;
    const o = end ? 0.5 : -0.5;
    add(k, u, { x: a.x - a.tz * off + a.tx * o, y, z: a.z + a.tx * off + a.tz * o }, Math.atan2(a.tx * o, a.tz * o) + (rnd() - 0.5), 1.1 + rnd() * 1.4, c.copy(k === 2 && rnd() < 0.6 ? DRY[(rnd() * 4) | 0] : LEAF[(rnd() * 5) | 0]).multiplyScalar(0.85 + rnd() * 0.35).clone());
  }
  for (const [key, list] of Object.entries(bins)) {
    const m = new THREE.InstancedMesh(kinds[+key.split('.')[1]], mat, list.length);
    list.forEach(([x, y, z, yaw, s, col], i) => { m.setMatrixAt(i, m4.compose(v3.set(x, y - 0.1, z), q4.setFromEuler(e.set(0.25, yaw, 0, 'YXZ')), s3.setScalar(s))); m.setColorAt(i, col); });
    m.computeBoundingSphere();
    m.castShadow = q > 0;
    m.receiveShadow = true;
    m.name = 'scrub';
    out.push(m);
  }
  return out;
}

/** 峽谷的全部；回傳 Group，userData.tick 每幀呼叫 */
export function gorge(d) {
  const G = new Gorge(d);
  const { map } = d.sim;
  const { left, right } = map.gorge;
  const rnd = mulberry(31);
  const group = new THREE.Group();
  const parts = [G.side(-1, left[0] - 0.005, left[1] + 0.005), G.side(1, right[0] - 0.005, right[1] + 0.004), G.bank(left[0] - 0.003, 0.7145), G.gravel(left[0] + 0.002, left[1] - 0.001), ...G.pillars()];
  const g = mergeGeometries(parts);
  const P = g.attributes.position;
  const lit = [];
  for (let i = 0; i < P.count; i++) lightAt(d.lamps, P.getX(i), P.getY(i), P.getZ(i), lit);
  g.setAttribute('aL', f32(lit, 3));
  const rock = new THREE.Mesh(g, marble());
  rock.castShadow = rock.receiveShadow = true;
  rock.name = 'gorge';
  const falls = G.falls();
  const span = d.span ?? G.bridge();
  group.add(rock, G.water(G.stream()), falls, span.m, ...scrub(G, map.gorge));
  // 水霧
  const mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uHemi: U.uHemi },
    vertexShader: 'varying vec2 vP; varying float vA; void main() { vP = uv - 0.5; vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = length(instanceMatrix[0].xyz); vA = instanceMatrix[1].w; vA = length(instanceMatrix[1].xyz) / k - 0.5; vec4 v = viewMatrix * vec4(c.xyz, 1.0); v.xy += position.xy * k; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'varying vec2 vP; varying float vA; uniform vec3 uHemi; void main() { float r = length(vP) * 2.0; gl_FragColor = vec4(vec3(0.72) + uHemi * 0.30, vA * smoothstep(1.0, 0.1, r)); }',
  }), G.mist.length);
  mist.frustumCulled = false;
  mist.renderOrder = 4;
  // 燕子：兩片翅膀一直拍
  const N = [7, 11, 15][d.q.level];
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', f32([0, 0, 0.30, 0.10, 0, -0.06, 0, 0, -0.30, /* 身體 */ 0, 0, 0.30, -0.10, 0, -0.06, 0, 0, -0.30, 0.05, 0, 0.12, 0.62, 0.02, -0.10, 0.06, 0, -0.08, -0.05, 0, 0.12, -0.62, 0.02, -0.10, -0.06, 0, -0.08, 0.02, 0, -0.26, 0.13, 0, -0.56, 0, 0, -0.34, -0.02, 0, -0.26, -0.13, 0, -0.56, 0, 0, -0.34], 3));
  const swift = new THREE.InstancedMesh(wing, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...U },
    vertexShader: 'uniform float uTime; varying float vK; void main() { vec3 p = position; float w = abs(p.x); vK = step(0.2, w); p.y += w * 0.9 * sin(uTime * 15.0 + float(gl_InstanceID) * 1.9) * step(0.2, w); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.0); }',
    fragmentShader: 'varying float vK; uniform vec3 uHemi; void main() { gl_FragColor = vec4(mix(vec3(0.07, 0.10, 0.20), vec3(0.05, 0.07, 0.15), vK) * (0.5 + uHemi), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }), N);
  swift.frustumCulled = false;
  const birds = Array.from({ length: N }, () => {
    const u = lerp(0.668, 0.728, rnd());
    const p = G.spot(u * G.L, -1, -2 + rnd() * 9, {});
    return { x: p.x, z: p.z, y: p.y + 5 + rnd() * 9, r: 5 + rnd() * 8, w: (0.55 + rnd() * 0.5) * (rnd() < 0.5 ? -1 : 1), p: rnd() * 7 };
  });
  group.add(mist, swift);
  const mid = G.spot(0.695 * G.L, 0, 0, {});
  group.userData.tick = (t, cam) => {
    const close = (cam.x - mid.x) ** 2 + (cam.z - mid.z) ** 2 < 190 ** 2;
    mist.visible = swift.visible = falls.visible = close;
    if (!close) return;
    G.mist.forEach((m, i) => {
      const k = (t * 0.24 + m.p) % 1;
      const r = (1.8 + k * 3.6) * (0.6 + m.w * 0.28) * m.k;
      const a = 0.26 * Math.sin(Math.PI * k);
      // 透明度藏在第二軸的長度裡，省一個屬性
      mist.setMatrixAt(i, m4.makeScale(r, r * (a + 0.5), r).setPosition(m.x + Math.sin(m.p * 7) * m.w * 0.9, m.y + k * 3.2 * m.k, m.z + Math.cos(m.p * 9) * m.w * 0.9));
    });
    mist.instanceMatrix.needsUpdate = true;
    birds.forEach((b, i) => {
      const an = t * b.w + b.p;
      swift.setMatrixAt(i, m4.compose(v3.set(b.x + Math.cos(an) * b.r, b.y + Math.sin(t * 0.9 + b.p) * 1.6, b.z + Math.sin(an) * b.r * 0.7), q4.setFromEuler(eu.set(0.15 * Math.sin(t + b.p), Math.atan2(-Math.sin(an) * Math.sign(b.w), Math.cos(an) * 0.7 * Math.sign(b.w)), 0.5 * Math.sign(b.w), 'YXZ')), s3.setScalar(1.25)));
    });
    swift.instanceMatrix.needsUpdate = true;
  };
  return group;
}
