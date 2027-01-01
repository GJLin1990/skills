// 像素地圖的地面：一格一格疊起來的方塊地形。草原、火山迷宮的石牆、岩漿河、魔王城的護城河都在這裡。
import * as THREE from 'three';
import { clamp, lerp, noise2, smooth } from '../sim/world.js';
import { LAND_SIZE } from '../sim/land.js';
import { patchMaterial } from './env.js';

const HALF = LAND_SIZE / 2;
const C = 4; // 一塊多寬
const STEP = 1.2; // 一階多高
const GRASS = 0, ROCK = 1, LAVA = 2, WALL = 3, CONE = 4, FAR = 5, FLOW = 6;
const q = (h, s = STEP) => Math.round(h / s) * s;
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** 像素花紋共用的小工具：每一格一個亂數，遠到一格比一個像素還小就融成一色，才不會閃 */
export const PIXEL_GLSL = /* glsl */ `
  float pxh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  /** 像素深淺：大塊的深淺加上小塊的，分成四階 */
  float pxv(vec2 p, float k) { vec2 a = floor(p / k), b = floor(p / (k * 2.0)) + 31.0, c = floor(p / (k * 6.0)) + 77.0; return floor((pxh(a) * 0.46 + pxh(b) * 0.30 + pxh(c) * 0.24) * 4.0) / 3.0; }
  float pxf(vec2 p, float k) { vec2 w = fwidth(p) / k; return smoothstep(0.95, 0.35, max(w.x, w.y)); }
  /** 岩漿：慢慢流的像素，深紅的皮、亮橘的縫 */
  vec3 pxLava(vec2 p, float t) {
    float k = 0.8, f = pxf(p, k); vec2 a = (floor(p / k) + 0.5) * k;
    float n = texture2D(uNoise, a * 0.021 + vec2(t * 0.0035, t * 0.0016)).r * 0.62 + texture2D(uNoise, a * 0.063 - vec2(t * 0.005, 0.0)).b * 0.38;
    float v = smoothstep(0.34, 0.62, n); v = mix(0.46, mix(v, floor(v * 4.99) / 4.0, 0.85), 0.35 + 0.65 * f);
    return mix(mix(vec3(0.30, 0.030, 0.022), vec3(0.92, 0.150, 0.025), smoothstep(0.0, 0.5, v)), vec3(1.0, 0.62, 0.13), smoothstep(0.5, 1.0, v));
  }`;

/** 每一格疊多高、是什麼 */
export function field(sim) {
  const { map, waves: land, track } = sim;
  const L = track.length;
  const n = Math.round(LAND_SIZE / C);
  const H = new Float32Array(n * n);
  const K = new Uint8Array(n * n);
  const V = map.volcano;
  const B = map.hall;
  const o = {};
  const e = {};
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [x, z] = [(i + 0.5) * C - HALF, (j + 0.5) * C - HALF];
    land.road(x, z, o);
    let near = o.dist - o.w;
    let low = o.y;
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
      land.road(x + a * C, z + b * C, e);
      near = Math.min(near, e.dist - e.w);
      if (e.dist - e.w < 9) low = Math.min(low, e.y);
    }
    const u = o.s / L;
    const k = j * n + i;
    const r = hash(i, j);
    let h = q(land.terrain(x, z));
    let t = GRASS;
    const fire = u + (r - 0.5) * 0.012 > 0.2835 && u < 0.704;
    const dv = Math.hypot(x - V.x, z - V.z) + (r - 0.5) * 2.5;
    // 城堡外面一圈護城河
    const moat = Math.max(Math.abs(x - B.x) - 24, B.z0 - 8 - z, z - B.z1 - 3);
    if (fire) {
      t = ROCK;
      const seg = Math.floor(o.s / 11);
      const turn = Math.abs(o.off) > 0 && Math.sign(o.off) !== Math.sign(track.at(o.s, 0, e).k) && Math.abs(e.k) > 0.012; // 彎道外側一定有牆，看得出路往哪裡轉
      if (dv < V.r && near > 7) {
        // 火山：一階一階往上，頂上是岩漿口
        h = Math.max(o.y - 2, lerp(3, V.h, (1 - dv / V.r) ** 1.35));
        t = CONE;
        if (dv < 7.5) { h = V.h * 0.72; t = LAVA; } else {
          h = q(h, 2.4);
          // 岩漿從山頂一道一道流下來，左彎右拐
          const a = Math.atan2(z - V.z, x - V.x);
          for (let i = 0; i < 6; i++) { const c = i * 1.047 + 0.35 + 0.16 * Math.sin(dv * 0.16 + i * 2.1); if (Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) * dv < 2.7 && dv < 30 + 14 * hash(i, 5)) t = FLOW; }
        }
      } else if (near >= 4 && near < 8 && moat > 8) {
        const a = hash(seg, o.off > 0 ? 1 : 2);
        if (turn || a < 0.42) { h = q(low, 0.6) + (turn ? 3.6 : [1.2, 2.4, 3.6][Math.floor(hash(seg, 9) * 3)]); t = WALL; } else h = low - 0.5;
      } else if (near >= 8 || o.deck > 0.3) {
        const isle = noise2(x * 0.045 + 3, z * 0.045) + 0.35 * noise2(x * 0.13, z * 0.13 + 5);
        const edge = smooth(30, 74, near) * smooth(150, 230, Math.max(Math.abs(x - 20) * 0.72, Math.abs(z + 160) * 1.5)); // 迷宮最外圈是岩山
        if (isle > 0.46 && o.deck < 0.3) h = q(map.lava + 1 + (isle - 0.42) * 15);
        else { h = map.lava; t = LAVA; }
        if (edge > 0.05 && near > 24) { h = Math.max(h, q(map.lava + edge * (20 + 16 * noise2(x * 0.02, z * 0.02 + 8)))); if (h > map.lava + 1) t = ROCK; }
      }
      if (moat > 0 && moat < 16 && near > 3.4) { h = map.lava; t = LAVA; }
    }
    if (moat <= 0) { h = Math.min(B.y - 3, low - 3); t = ROCK; } // 城堡自己有地板
    if (t === GRASS) { const rise = h - o.y; h = q(o.y + clamp(rise, -7, 3.6 + 0.10 * Math.max(0, near - 8))); } // 草原的山坡不要變成一面大牆
    if (near < 3.4 && !(o.deck > 0.3)) h = low - 0.55;
    else if (near < 8 && t === GRASS) h = clamp(h, low - 0.9, low - 0.12);
    H[k] = h;
    K[k] = t;
  }
  return { H, K, n, C, at: (x, z) => H[clamp(Math.floor((z + HALF) / C), 0, n - 1) * n + clamp(Math.floor((x + HALF) / C), 0, n - 1)], kind: (x, z) => K[clamp(Math.floor((z + HALF) / C), 0, n - 1) * n + clamp(Math.floor((x + HALF) / C), 0, n - 1)] };
}

/** 火把照在地上的光：整張地圖烘成一張小圖，晚上才亮 */
function glow(fires = []) {
  const M = 340;
  const c = (HALF * 2) / M;
  const a = new Uint8Array(M * M);
  const R = 16;
  for (const f of fires) {
    const [i0, j0] = [Math.round((f.x + HALF) / c), Math.round((f.z + HALF) / c)];
    for (let j = Math.max(0, j0 - 9); j < Math.min(M, j0 + 10); j++) for (let i = Math.max(0, i0 - 9); i < Math.min(M, i0 + 10); i++) {
      const k = Math.max(0, 1 - Math.hypot((i + 0.5) * c - HALF - f.x, (j + 0.5) * c - HALF - f.z) / R);
      a[j * M + i] = Math.min(255, a[j * M + i] + 230 * k * k);
    }
  }
  const t = new THREE.DataTexture(a, M, M, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const groundMaterial = (map, light) => patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.92 }), {
  key: 'blockland',
  vertPars: 'attribute vec3 aK; varying vec3 vK;',
  vert: 'vK = aK;',
  uniforms: { uGlowMap: { value: light } },
  fragPars: `varying vec3 vK; uniform sampler2D uGlowMap; vec3 gEm = vec3(0.0); ${PIXEL_GLSL}`,
  color: /* glsl */ `{
    vec3 an = abs(normalize(cross(dFdx(vWPos), dFdy(vWPos))));
    bool top = an.y > 0.6; float kind = floor(vK.x + 0.5), k = 0.5;
    vec2 p = top ? vWPos.xz : vec2(an.x > an.z ? vWPos.z : vWPos.x, vWPos.y) + 0.001;
    float f = pxf(p, k), v = mix(0.5, pxv(p, k), f), d = vK.y - vWPos.y; vec2 id = floor(p / k);
    vec3 c;
    if (kind < 0.5) { // 草地：上面是草，側面是土，草從邊邊垂下來
      vec3 g = mix(vec3(0.085, 0.330, 0.060), vec3(0.185, 0.490, 0.085), v);
      float big = texture2D(uNoise, (floor(vWPos.xz / 2.0) + 0.5) * 2.0 * 0.011).r; g = mix(g, g * vec3(1.32, 1.06, 0.72), smoothstep(0.44, 0.60, big) * 0.6);
      if (top) { float r = pxh(id + 3.0); g = mix(g, vec3(0.96, 0.92, 0.70), step(0.988, r) * f); g = mix(g, vec3(1.0, 0.52, 0.56), step(r, 0.007) * f); c = g; }
      else { float hang = 0.5 + 0.5 * step(0.5, pxh(vec2(id.x, 7.0))) + 0.5 * step(0.8, pxh(vec2(id.x, 19.0))); hang = mix(0.85, hang, f);
        vec3 s = mix(vec3(0.440, 0.225, 0.115), vec3(0.620, 0.350, 0.185), v); s = mix(s, vec3(0.74, 0.52, 0.32), step(0.93, pxh(id + 11.0)) * f);
        c = mix(s, g * 1.12, smoothstep(hang + 0.06, hang - 0.06, d)); }
    } else if (kind > 5.5) { c = pxLava(top ? vWPos.xz : vec2(p.x, p.y * 0.7 + uTime * 0.9), uTime) * 1.05; gEm = c; c *= 0.25;
    } else if (kind > 4.5) { // 遠山：大塊大塊的綠，側面深一點
      vec2 a = floor(p / 4.0); float r = mix(0.5, pxh(a) * 0.6 + pxh(floor(p / 8.0)) * 0.4, pxf(p, 4.0)); c = mix(vec3(0.090, 0.330, 0.110), vec3(0.170, 0.440, 0.120), r); if (!top) c = mix(c * 0.86, vec3(0.330, 0.230, 0.150), smoothstep(3.0, 3.3, d) * 0.75);
    } else if (kind < 1.5) { // 火山的岩石
      c = mix(vec3(0.070, 0.058, 0.130), vec3(0.135, 0.112, 0.215), v); if (top) c *= 1.18;
    } else if (kind < 2.5) { c = pxLava(vWPos.xz, uTime); gEm = c * 1.05; c *= 0.25; }
    else if (kind < 3.5) { // 迷宮的磚牆：一塊一塊的石磚，最上面一排比較亮
      vec2 bk = vec2(2.0, 1.2), bq = vec2(p.x / bk.x + 0.5 * mod(floor(p.y / bk.y), 2.0), p.y / bk.y); if (top) bq = p / 2.0;
      vec2 ff = fract(bq), w = fwidth(bq) * 0.7 + 0.001; float far = smoothstep(0.5, 0.12, max(w.x, w.y)), id2 = pxh(floor(bq));
      vec2 ln = smoothstep(vec2(0.10, 0.17) + w, vec2(0.10, 0.17) - w, ff); float m = max(ln.x, ln.y) * far;
      c = mix(vec3(0.135, 0.105, 0.235), vec3(0.205, 0.160, 0.325), mix(0.5, id2, far) * 0.7 + 0.3 * v) * (1.0 - 0.42 * m);
      if (!top) c = mix(c, vec3(0.400, 0.300, 0.520), smoothstep(0.66, 0.54, d)); else c = mix(c, vec3(0.400, 0.300, 0.520), 0.6);
    } else { // 火山：黑紫色的岩石，岩漿從山頂一道一道流下來
      c = mix(vec3(0.085, 0.060, 0.135), vec3(0.175, 0.125, 0.225), v); if (top) c *= 1.2;
    }
    c *= mix(1.0, vK.z, 0.9);
    // 靠近岩漿的石頭被照得紅紅的
    if (kind > 0.5 && kind < 4.5 && (kind < 1.5 || kind > 2.5)) gEm += c * vec3(5.0, 1.5, 0.4) * exp(-max(vWPos.y - ${map.lava.toFixed(1)}, 0.0) * 0.75) * (top ? 0.16 : 0.6);
    // 晚上的火把：一格一格的暖光
    if (kind < 0.5 || (kind > 0.5 && kind < 1.5) || (kind > 2.5 && kind < 3.5)) gEm += c * vec3(1.0, 0.54, 0.19) * (kind > 2.0 ? 1.7 : 3.9) * texture2D(uGlowMap, (floor(vWPos.xz - an.xz * 0.01) + 0.5) / ${(HALF * 2).toFixed(1)} + 0.5).r * smoothstep(0.1, 0.9, uNight);
    diffuseColor.rgb = c; }`,
  emissive: 'totalEmissiveRadiance += gEm;',
});

export function blockland(sim, F) {
  const { map, waves: land } = sim;
  const light = glow(F.fires);
  const mat = groundMaterial(map, light);
  mat.addEventListener('dispose', () => light.dispose());
  const group = new THREE.Group();
  const { H, K, n } = F;
  const o = {};
  const build = (g, cast = true) => {
    const b = new THREE.BufferGeometry();
    const f = (a, k) => new THREE.Float32BufferAttribute(a, k);
    b.setAttribute('position', f(g.p, 3)).setAttribute('normal', f(g.n, 3)).setAttribute('aK', f(g.k, 3));
    b.setIndex(g.i);
    const m = new THREE.Mesh(b, mat);
    m.receiveShadow = true;
    m.castShadow = cast;
    m.matrixAutoUpdate = false;
    group.add(m);
  };
  const fresh = () => ({ p: [], n: [], k: [], i: [] });
  const quad = (g, vs, nx, ny, nz, kind, top, ao) => {
    const b = g.p.length / 3;
    vs.forEach((v, i) => { g.p.push(...v); g.n.push(nx, ny, nz); g.k.push(kind, top, ao[i]); });
    if (ao[0] + ao[2] > ao[1] + ao[3]) g.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    else g.i.push(b + 1, b + 2, b + 3, b + 1, b + 3, b);
  };
  const h = (i, j) => (i < 0 || j < 0 || i >= n || j >= n ? null : H[j * n + i]);
  const T = 5;
  const size = Math.ceil(n / T);
  for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) {
    const g = fresh();
    const [i0, i1, j0, j1] = [ti * size, Math.min(n, (ti + 1) * size), tj * size, Math.min(n, (tj + 1) * size)];
    const ao = new Map();
    const done = new Uint8Array(size * size);
    const at = (i, j) => (j - j0) * size + i - i0;
    const shade = (i, j) => {
      const c = H[j * n + i];
      const up = (a, b) => ((h(i + a, j + b) ?? c) > c + 0.9 ? 1 : 0);
      const s = (a, b) => 1 - 0.17 * (up(a, 0) + up(0, b) + up(a, b));
      return K[j * n + i] === LAVA ? [1, 1, 1, 1] : [s(-1, -1), s(-1, 1), s(1, 1), s(1, -1)];
    };
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) ao.set(at(i, j), shade(i, j));
    const flat = (k) => ao.get(k).every((v) => v === 1);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const c = H[j * n + i];
      const t = K[j * n + i];
      const k = at(i, j);
      const [x, z] = [i * C - HALF, j * C - HALF];
      // 側面
      for (const [a, b, vs] of [[1, 0, [[C, 0], [C, C]]], [-1, 0, [[0, C], [0, 0]]], [0, 1, [[C, C], [0, C]]], [0, -1, [[0, 0], [C, 0]]]]) {
        const l = h(i + a, j + b) ?? c - 12;
        if (l >= c - 0.01 || t === LAVA) continue;
        const [[ax, az], [bx, bz]] = vs;
        quad(g, [[x + bx, l, z + bz], [x + ax, l, z + az], [x + ax, c, z + az], [x + bx, c, z + bz]], a, 0, b, t, c, c - l > 1 ? [0.76, 0.76, 1, 1] : [0.88, 0.88, 1, 1]);
      }
      if (done[k]) continue;
      let [w, d] = [1, 1];
      if (flat(k)) {
        const same = (a, b) => a < i1 && b < j1 && !done[at(a, b)] && H[b * n + a] === c && K[b * n + a] === t && flat(at(a, b));
        while (same(i + w, j)) w++;
        grow: while (j + d < j1) { for (let a = 0; a < w; a++) if (!same(i + a, j + d)) break grow; d++; }
      }
      for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) done[at(i + a, j + b)] = 1;
      quad(g, [[x, c, z], [x, c, z + d * C], [x + w * C, c, z + d * C], [x + w * C, c, z]], 0, 1, 0, t, c, ao.get(k));
    }
    build(g);
  }
  // 地圖外面：大塊大塊的遠山，一路疊到天邊
  const D = 20;
  const R = Math.round((HALF * 2.9) / D);
  const M = new Map();
  const far = (i, j) => {
    const key = i * 1000 + j;
    if (M.has(key)) return M.get(key);
    const [x, z] = [(i + 0.5) * D, (j + 0.5) * D];
    const m = Math.max(Math.abs(x), Math.abs(z));
    let y = null;
    if (m > HALF) {
      land.road(clamp(x, -HALF, HALF), clamp(z, -HALF, HALF), o);
      const r = smooth(HALF - 20, HALF + 190, m) * smooth(HALF * 2.9, HALF * 2, m);
      y = q(8 + r * (26 + 46 * Math.max(0, noise2(x * 0.0062 + 2, z * 0.0062)) + 26 * noise2(x * 0.016, z * 0.016 + 4)), 4);
    }
    M.set(key, y);
    return y;
  };
  const g = fresh();
  for (let j = -R; j < R; j++) for (let i = -R; i < R; i++) {
    const c = far(i, j);
    if (c === null) continue;
    const [x, z] = [i * D, j * D];
    const t = z < -40 && x > -170 && x < 300 && hash(i, j) < smooth(-40, -120, z) ? ROCK : z < -120 && x > -360 ? ROCK : FAR;
    quad(g, [[x, c, z], [x, c, z + D], [x + D, c, z + D], [x + D, c, z]], 0, 1, 0, t, c, [1, 1, 1, 1]);
    for (const [a, b, vs] of [[1, 0, [[D, 0], [D, D]]], [-1, 0, [[0, D], [0, 0]]], [0, 1, [[D, D], [0, D]]], [0, -1, [[0, 0], [D, 0]]]]) {
      const l = Math.abs(i + a + 0.5) > R || Math.abs(j + b + 0.5) > R ? -20 : far(i + a, j + b) ?? -6;
      if (l >= c || a * x + b * z > HALF) continue; // 背對地圖的那一面看不到
      const [[ax, az], [bx, bz]] = vs;
      quad(g, [[x + bx, l, z + bz], [x + ax, l, z + az], [x + ax, c, z + az], [x + bx, c, z + bz]], a, 0, b, t, c, [0.8, 0.8, 1, 1]);
    }
  }
  build(g, false);
  return group;
}
