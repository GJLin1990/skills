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
const FALLS = [[0.6685, -1, 3.4, 0], [0.6815, -1, 1.5, 0], [0.6925, -1, 2.3, 9.5], [0.7185, 1, 1.7, 0], [0.7295, 1, 1.1, 0]];

/* ------------------------------------------------------------ 大理石 */
const marble = () =>
  patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.72, side: THREE.DoubleSide }), {
    key: 'marble',
    vertPars: 'attribute vec2 aR; attribute vec3 aL; varying vec2 vR; varying vec3 vL; varying vec3 vNW;',
    vert: 'vR = aR; vL = aL; vNW = normal;',
    fragPars: 'varying vec2 vR; varying vec3 vL; varying vec3 vNW;',
    color: /* glsl */ `{
      vec3 p = vWPos; vec3 wn = normalize(vNW);
      vec2 uvw = abs(wn.y) > 0.72 ? p.xz : vec2(abs(wn.x) > abs(wn.z) ? p.z : p.x, p.y);
      float w1 = texture2D(uNoise, uvw * 0.016).r, w2 = texture2D(uNoise, uvw * vec2(0.055, 0.085) + 0.3).g, w3 = texture2D(uNoise, uvw * 0.21).b;
      float near = smoothstep(120.0, 24.0, length(p - cameraPosition));
      // 層理：斜斜的、像水波一樣彎的深淺帶。橫向拉得很長，才像一層一層疊起來的大理石
      vec2 st = vec2(uvw.x * 0.011, uvw.y * 0.075 + uvw.x * 0.016 + w1 * 0.30);
      float s1 = texture2D(uNoise, st).r, s2 = texture2D(uNoise, st * vec2(2.3, 2.7) + 0.4).g;
      float band = smoothstep(0.30, 0.68, s1), fine = s2;
      vec3 c = mix(vec3(0.50, 0.53, 0.56), vec3(0.83, 0.82, 0.79), smoothstep(0.12, 0.85, band));
      c = mix(c, vec3(0.90, 0.885, 0.85), smoothstep(0.58, 0.82, w1) * 0.55);
      c *= 0.88 + 0.22 * fine;
      if (wn.y < -0.35) c *= vec3(1.26, 1.14, 1.27); // 洞頂只吃得到地面反光，補回石頭的顏色
      // 深灰色的細紋，還有鐵鏽色的水痕
      float vein = smoothstep(0.030, 0.0, abs(s2 - 0.52)) * 0.7 + smoothstep(0.022, 0.0, abs(s1 - 0.46));
      c = mix(c, vec3(0.30, 0.34, 0.39), clamp(vein, 0.0, 1.0) * 0.55 * mix(0.4, 1.0, near));
      c = mix(c, vec3(0.62, 0.50, 0.36), smoothstep(0.60, 0.80, texture2D(uNoise, vec2(uvw.x * 0.06, uvw.y * 0.010)).g) * 0.42 * (1.0 - abs(wn.y)));
      // 平台和牆頂長滿青苔、草
      float moss = smoothstep(0.42, 0.74, wn.y + (w3 - 0.5) * 0.35) + smoothstep(0.60, 0.78, w2 * 0.6 + w1 * 0.5) * smoothstep(0.35, 0.9, vR.y) * 0.75;
      c = mix(c, mix(vec3(0.13, 0.27, 0.06), vec3(0.34, 0.48, 0.14), w3), clamp(moss, 0.0, 1.0));
      diffuseColor.rgb = c * vR.x; }`,
    // 峽谷裡曬不到太陽，靠對面白色石壁的反光補亮
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (vec3(0.115, 0.108, 0.095) * (1.0 - uNight) + vL * smoothstep(0.1, 0.9, uNight));',
  });

const FACE = 17; // 石壁由下到上幾排
const CAP = [1.6, 5, 9.5, 15]; // 牆頂往外蓋多遠
/** 石壁的鼓脹與凹洞 */
const bulge = (s, y, sd) => 1.15 * noise2(s * 0.045 + sd * 9, y * 0.05) + 0.62 * noise2(s * 0.13, y * 0.17 + sd * 5) + 0.3 * noise2(s * 0.33 + 7, y * 0.5);

export class Gorge {
  constructor(d) {
    const { sim, q } = d;
    this.sim = sim;
    this.t = sim.track;
    this.land = sim.waves;
    this.L = this.t.length;
    this.lamps = d.lamps;
    this.o = {};
    this.g = {};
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

  /** 石壁上的一點：f 0 底 → 1 頂 */
  wall(s, sd, f, out = {}) {
    const g = this.sim.map.gorge;
    const e0 = sd < 0 ? GORGE.shelf + g.river : GORGE.wall;
    const road = this.t.at(s, 0, this.a).y;
    const lo = sd < 0 ? Math.max(-1.8, road - brook(s / this.L) - 1.8) : road - 1;
    const hi = Math.max(lo + 0.5, this.crest(s, sd, e0 + 5));
    const y = lerp(lo, hi, f);
    const tall = smooth(2, 10, hi - lo);
    // 越往上稍微往後退，中間有幾段內凹；底部被溪水淘空
    const b = bulge(s, y, sd) * tall * smooth(0, 0.12, f) * (sd > 0 ? smooth(-0.5, 5, y - road) : 1);
    const e = e0 + 0.35 + f * 1.5 * tall - Math.min(b, 0.9) + (sd < 0 ? 0.9 * smooth(0.22, 0.02, f) : 0);
    this.spot(s, sd, e, out);
    out.y = y;
    out.hi = hi;
    out.lo = lo;
    out.e = e;
    return out;
  }

  /** 一整面牆（含牆頂）；山洞那一段，靠山的牆往外長成石頂，跨過馬路 */
  side(sd, u0, u1) {
    const { L, t } = this;
    const n = Math.round(((u1 - u0) * L) / 1.55);
    const pos = [];
    const aR = [];
    const idx = [];
    const p = {};
    const R = FACE + CAP.length;
    // 每一圈：[賽道比例, 山洞程度]。洞口那一面是同一個位置、從 0 慢慢長到 1 的好幾圈，正面才會平整
    const rings = [];
    for (let i = 0; i <= n; i++) rings.push([lerp(u0, u1, i / n), 0]);
    if (sd > 0) {
      const mouth = [0, 0.08, 0.2, 0.36, 0.52, 0.68, 0.84, 0.94, 1];
      const inside = rings.filter(([u]) => u > CAVE.from && u < CAVE.to).map(([u]) => [u, 1]);
      const rest = rings.filter(([u]) => u < CAVE.from - 0.0002);
      const tail = rings.filter(([u]) => u > CAVE.to + 0.0002);
      rings.splice(0, rings.length, ...rest, ...mouth.map((k) => [CAVE.from, k]), ...inside, ...mouth.map((k) => [CAVE.to, 1 - k]), ...tail);
    }
    const c = {};
    rings.forEach(([u, cave], i) => {
      const s = u * L;
      const a = t.at(s, 0, {});
      const full = this.wall(s, sd, 1, {});
      // 靠近洞口時，牆上的格線先對齊洞頂的高度
      const snap = sd > 0 ? smooth(0.007, 0.0015, Math.max(CAVE.from - u, u - CAVE.to, 0)) : 0;
      const fc = clamp((a.y + CAVE.h - full.lo) / (full.hi - full.lo), 0.1, 0.9);
      for (let k = 0; k < FACE; k++) {
        const f0 = k / (FACE - 1);
        const f = lerp(f0, k < 4 ? (k / 3) * fc * 0.97 : k < 10 ? fc * (0.97 + 0.005 * (k - 3)) : lerp(fc, 1, (k - 10) / 6), snap);
        this.wall(s, sd, f, p);
        let dark = lerp(sd < 0 ? 0.66 : 0.74, 1, smooth(0, 0.3, f));
        let green = f;
        if (cave > 0) {
          // 0..3 右壁、4..9 洞頂、10..16 外側的崖面
          let off;
          if (k < 4) { off = a.w + GORGE.wall + 0.3 - 0.5 * (k / 3) ** 2 - 0.25 * noise2(s * 0.21, k * 0.7); c.y = a.y - 1 + (k / 3.4) * (CAVE.h + 0.2); }
          else if (k < 10) { const v = (k - 4) / 5; off = lerp(a.w + 2.5, -(a.w + 3.4), v); c.y = a.y + CAVE.h + 1.1 * Math.sin(Math.PI * clamp(v * 0.9 + 0.08, 0, 1)) + 0.55 * noise2(s * 0.17, v * 3.1); }
          else { const v = (k - 10) / 6; off = lerp(-(a.w + 4.3), -(a.w + 1.6), v ** 1.6) - 0.9 * noise2(s * 0.11, v * 2.4 + 3) * (1 - v * 0.5); c.y = lerp(a.y + CAVE.h - 0.3, full.hi, v); }
          p.x = lerp(p.x, a.x - a.tz * off, cave);
          p.z = lerp(p.z, a.z + a.tx * off, cave);
          p.y = lerp(p.y, c.y, cave);
          if (cave < 1 && k > 3) { const j = 0.7 * noise2(cave * 5 + k, k * 0.4) * Math.sin(cave * Math.PI) * (u < (CAVE.from + CAVE.to) / 2 ? -1 : 1); p.x += a.tx * j; p.z += a.tz * j; }
          dark = lerp(dark, k < 4 ? lerp(0.5, 0.62, k / 3) : k < 10 ? 0.55 : 0.98, cave);
          green = k < 10 ? 0 : (k - 10) / 6;
        }
        pos.push(p.x, p.y, p.z);
        aR.push(dark, green);
      }
      const e0 = full.e;
      const y1 = full.hi;
      CAP.forEach((q, k) => {
        const b = this.spot(s, sd, e0 + q, {});
        const h = this.land.terrain(b.x, b.z);
        pos.push(b.x, k === CAP.length - 1 ? h - 2.6 : Math.max(h, k ? h : y1) + [0.35, 0.3, 0.15, 0][k], b.z);
        aR.push(1, 1);
      });
      if (i < rings.length - 1) for (let k = 0; k < R - 1; k++) { const q = i * R + k; if (sd > 0) idx.push(q, q + 1, q + R, q + 1, q + R + 1, q + R); else idx.push(q, q + R, q + 1, q + 1, q + R, q + R + 1); }
    });
    return this.#rock(pos, aR, idx);
  }

  /** 石頭的幾何：硬一點的折面，才有岩石的樣子 */
  #rock(pos, aR, idx) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(pos, 3)).setAttribute('aR', f32(aR, 2));
    g.setIndex(idx);
    const smoothN = g.clone();
    smoothN.computeVertexNormals();
    const g2 = g.toNonIndexed();
    g2.computeVertexNormals();
    // 折面與圓滑各一半：看得出稜角，又不會一格一格的
    const N = g2.attributes.normal;
    const S = smoothN.attributes.normal;
    for (let i = 0; i < idx.length; i++) {
      v3.set(N.getX(i) * 0.5 + S.getX(idx[i]) * 0.5, N.getY(i) * 0.5 + S.getY(idx[i]) * 0.5, N.getZ(i) * 0.5 + S.getZ(idx[i]) * 0.5).normalize();
      N.setXYZ(i, v3.x, v3.y, v3.z);
    }
    return g2;
  }

  /** 路邊往溪裡下去的石坡 */
  bank(u0, u1) {
    const { L, t } = this;
    const n = Math.round(((u1 - u0) * L) / 1.8);
    const pos = [];
    const aR = [];
    const idx = [];
    const P = [[2.2, -0.35], [GORGE.shelf, -0.55], [GORGE.shelf + 0.45, 0.2], [GORGE.shelf + 0.5, 0.45], [GORGE.shelf + 1.0, 0.75], [GORGE.shelf + 1.7, 1.15]];
    for (let i = 0; i <= n; i++) {
      const s = lerp(u0, u1, i / n) * L;
      const a = t.at(s, 0, {});
      const deep = brook(s / L) + 0.9;
      P.forEach(([e, y0], k) => {
        const y = k > 1 ? -0.6 - y0 * deep : y0;
        const j = k > 1 ? 0.55 * noise2(s * 0.19, k * 1.3) : 0;
        const q = this.spot(s, -1, e + j, {});
        pos.push(q.x, Math.max(a.y + y, -2.2), q.z);
        aR.push([1, 0.95, 0.86, 0.78, 0.7, 0.6][k], 0);
      });
      if (i < n) for (let k = 0; k < P.length - 1; k++) { const q = i * P.length + k; idx.push(q, q + P.length, q + 1, q + 1, q + P.length, q + P.length + 1); }
    }
    return this.#rock(pos, aR, idx);
  }

  /** 山洞靠溪那側的石柱：柱子之間就是一扇一扇的石窗 */
  pillars() {
    const { L, t } = this;
    const out = [];
    const s0 = CAVE.from * L;
    const s1 = CAVE.to * L;
    const n = Math.round((s1 - s0) / 7.2);
    for (let i = 0; i <= n; i++) {
      const s = lerp(s0 + 1.1, s1 - 1.1, i / n);
      const a = t.at(s, 0, {});
      const off = -(a.w + 3.5);
      const pos = [];
      const aR = [];
      const idx = [];
      const S = 9;
      const H = 9;
      for (let j = 0; j <= H; j++)
        for (let k = 0; k <= S; k++) {
          const v = j / H;
          const an = (k / S) * Math.PI * 2;
          const r = (1.05 + 1.5 * Math.abs(v - 0.42) ** 1.7 * 2.2) * (1 + 0.16 * noise2(Math.cos(an) * 1.3 + i * 4, v * 3 + Math.sin(an)));
          const along = Math.cos(an) * r * 1.15;
          const lat = off + Math.sin(an) * r * 0.62;
          pos.push(a.x + a.tx * along - a.tz * lat, a.y - 1.4 + v * (CAVE.h + 2.6), a.z + a.tz * along + a.tx * lat);
          aR.push(0.82, 0);
          if (j < H && k < S) { const q = j * (S + 1) + k; idx.push(q, q + S + 1, q + 1, q + 1, q + S + 1, q + S + 2); }
        }
      out.push(this.#rock(pos, aR, idx));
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
      for (const [u, sd] of FALLS) if (sd < 0) { const p = this.spot(u * this.L, -1, GORGE.shelf + this.sim.map.gorge.river - 0.5, {}); churn = Math.max(churn, smooth(8.5, 1, Math.hypot(p.x - c.x, p.z - c.z))); }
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
      const nv = 18;
      const nu = 6;
      const v0 = pos.length / 3;
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const v = j / nv;
          const x = (i / nu - 0.5) * 2;
          const y = top - H * v;
          const ss = s + x * w * (0.72 + 0.34 * v + 0.1 * noise2(v * 3 + u * 90, 1));
          const f = clamp((y - p.lo) / (p.hi - p.lo), 0, 1);
          const k = this.wall(ss, sd, f, {});
          // 離石壁一點點，越往下拋得越開
          const e = Math.min(k.e, p.e) - 0.45 - (sd < 0 ? 1.5 : 0.5) * Math.sqrt(v) - 0.25 * Math.cos(x * 5);
          const P = this.spot(ss, sd, e, {});
          pos.push(P.x, y, P.z);
          aW.push((i / nu) * w * 2, v * H, x, Math.min(1, v * 9) * (v > 0.93 ? 1 - (v - 0.93) * 6 : 1));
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
          float s = texture2D(uNoise, vec2(vQ.x * 0.10, vQ.y * 0.016 - uTime * 0.30)).b * 0.55 + texture2D(uNoise, vec2(vQ.x * 0.24 + 0.4, vQ.y * 0.030 - uTime * 0.52)).r * 0.55;
          vec3 lit = uSunCol * 0.17 + uHemi * 0.72;
          vec3 col = lit * mix(vec3(0.60, 0.84, 0.90), vec3(1.05), smoothstep(0.38, 0.72, s));
          float edge = 1.0 - abs(vQ.z);
          float a = smoothstep(0.0, 0.5, edge + (s - 0.55) * 0.9) * (0.62 + 0.38 * smoothstep(0.35, 0.7, s)) * vQ.w;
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
      out.push(paint(g, i % 2 ? '#b98a54' : '#a87a48', { rough: 0.9 }));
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
      tube(rail, 0.05, '#e4573d', 24);
      tube(main, 0.085, '#e4573d', 30);
      for (let i = 1; i < 24; i++) {
        const f = i / 24;
        const p = deck(f);
        const hi = lerp(p.y + 1.15, y + 4.1, (2 * f - 1) ** 2);
        out.push(paint(new THREE.CylinderGeometry(0.025, 0.025, hi - p.y, 4).translate(p.x + nx * e * 1.12, (hi + p.y) / 2, p.z + nz * e * 1.12), '#f0d9c0', { rough: 0.5 }));
      }
    }
    for (const P of [A, B])
      for (const e of [-1, 1]) {
        out.push(paint(new THREE.BoxGeometry(0.5, 6.2, 0.5).translate(P.x + nx * e * 1.3, P.y + 1.5, P.z + nz * e * 1.3), '#d9482f', { rough: 0.5 }));
        if (e > 0) out.push(paint(new THREE.BoxGeometry(3.3, 0.42, 0.42).rotateY(yaw).translate(P.x, P.y + 4.1, P.z), '#d9482f', { rough: 0.5 }));
      }
    const m = new THREE.Mesh(mergeGeometries(out.map((g) => g.index ? g.toNonIndexed() : g)), solidMaterial());
    m.castShadow = m.receiveShadow = true;
    m.name = 'span';
    return { m, at: (f) => deck(f).clone(), yaw };
  }
}

/** 峽谷的全部；回傳 Group，userData.tick 每幀呼叫 */
export function gorge(d) {
  const G = new Gorge(d);
  const { map } = d.sim;
  const { left, right } = map.gorge;
  const rnd = mulberry(31);
  const group = new THREE.Group();
  const parts = [G.side(-1, left[0] - 0.005, left[1] + 0.005), G.side(1, right[0] - 0.005, right[1] + 0.004), G.bank(left[0] - 0.003, 0.7145), ...G.pillars()];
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
  group.add(rock, G.water(G.stream()), falls, span.m);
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
