// 陸地的地面：賽道路面、地形、橋、河與瀑布、跳台、加速帶。夜間路燈的光直接烘焙在頂點上。
import * as THREE from 'three';
import { PIXEL_GLSL } from './blockland.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAND_SIZE } from '../sim/land.js';
import { clamp, lerp, noise2, smooth } from '../sim/world.js';
import { U, SKY_GLSL, AURORA_GLSL, patchMaterial } from './env.js';
import { canvasTexture } from './kit.js';
import { paint, solidMaterial } from './solid.js';
import { lids, mouths } from './setpiece.js';
import { span } from './sewer.js';
import { CAUSTIC } from './wet.js';
import { ocean } from './coast.js';
import { cropAt, lilyAt } from './fields.js';
import { duneAt } from './dunes.js';

const HALF = LAND_SIZE / 2;
const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);

/* ------------------------------------------------------------ 水域與地形雕刻 */
/** 結冰的湖：到岸邊還有幾公尺，正的是湖面上 */
export const lakeIn = ({ x, z, r }, px, pz) => {
  const a = Math.atan2(pz - z, px - x);
  return r * (1 + 0.045 * Math.sin(a * 3 + 0.6) + 0.03 * Math.sin(a * 5 + 2) + 0.012 * Math.sin(a * 11)) - Math.hypot(px - x, pz - z);
};

/** 每張地圖的水：path 是中線 [x, z, 半寬]，y 是水面 */
export function waters(sim) {
  const { map, track, waves: land } = sim;
  const L = track.length;
  if (map.id === 'tale') {
    const [x, z] = [176, -146];
    return [{ kind: 'lake', path: [[x - 1, z, 40], [x + 1, z, 40]], y: land.baseAt(x, z) - 1.6, depth: 6, col: ['#8f5fb0', '#e79ac4'] }];
  }
  if (map.coast) return [{ kind: 'sea', path: [] }]; // 太平洋：地形本來就沉到海平面（y = 0）底下
  if (map.nile) {
    const { pond: [x, z, r], ...n } = map.nile;
    return [
      { kind: 'river', ...n, col: ['#0d5f78', '#43b3a8'], bank: true, calm: true },
      { kind: 'lake', path: [[x - 1, z, r], [x + 1, z, r]], y: land.baseAt(x, z) - 1.5, depth: 5, col: ['#157a80', '#7fd6c0'], calm: true },
    ];
  }
  if (map.river === undefined) return [];
  const p = track.at(map.river * L, 0);
  const o = [-p.tz, p.tx]; // 往賽道右側
  const e = o[0] > 0 ? 1 : -1; // 一律往東流到地圖外
  const at = (d, bend = 0) => [p.x + o[0] * e * d + p.tx * bend, p.z + o[1] * e * d + p.tz * bend];
  const y = land.baseAt(p.x, p.z);
  if (map.id === 'forest') {
    // 山崖 → 瀑布 → 木橋下 → 內側小湖
    const fall = at(64, 6);
    return [
      { kind: 'river', path: [[...at(-62, -6), 15], [...at(-46, -4), 11], [...at(-20), 7], [...at(0), 7], [...at(30, 3), 7.5], [...at(56, 6), 10], [...at(63, 6), 10]], y: y - 2.6, depth: 5.5, col: ['#1f6f73', '#6fc3b2'], fall: { x: fall[0], z: fall[1], dx: -o[0] * e, dz: -o[1] * e, w: 8, h: 13 } },
    ];
  }
  return [{ kind: 'river', path: [[...at(-30), 14], [...at(-8), 15], [...at(30), 17], [...at(80, 10), 24], [...at(190, 20), 40]], y: y - 3.4, depth: 7, col: ['#123f5c', '#4fa3b0'], bank: true }];
}

const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), lerp(a[2], b[2], t)];
};
/** 離水邊多遠（負值＝在水裡） */
export const shore = (ws, x, z) => {
  let best = 1e9;
  for (const w of ws) for (let i = 1; i < w.path.length; i++) { const [d, r] = segDist(x, z, w.path[i - 1], w.path[i]); best = Math.min(best, d - r); }
  return best;
};
export function carver(ws, land, map) {
  const { lake } = land.map;
  if (lake) return (x, z) => -1.7 * smooth(1, 7, lakeIn(lake, x, z)) + 1.1 * smooth(1.5, -7, lakeIn(lake, x, z)) * smooth(-34, -12, lakeIn(lake, x, z)); // 湖面底下壓低，岸邊堆一圈雪
  if (!ws.length || ws[0].kind === 'sea') return null;
  const o = {};
  return (x, z) => {
    let c = 0;
    if (map === 'tale') {
      // 彩虹橋下是山谷，橋才像架在半空中
      land.road(x, z, o);
      if (o.deck > 0) c -= Math.max(0, land.baseAt(x, z) - (o.y - 11)) * o.deck * smooth(200, 90, o.dist);
    }
    if (map === 'egypt') {
      c += duneAt(x, z);
      const [w] = ws;
      const d = shore([w], x, z);
      if (d < 18) c = lerp(w.y - 4.5 - land.baseAt(x, z), c, smooth(-7, 18, d) ** 0.8); // 尼羅河：岸邊緩緩走下水
    }
    for (const w of map === 'egypt' ? ws.slice(1) : ws) {
      const d = shore([w], x, z);
      if (d < 9) c = Math.min(c, -w.depth * smooth(w.bank ? 1.5 : 7, w.bank ? -1.5 : -5, d));
      if (w.fall) {
        // 瀑布後面是山崖
        const f = w.fall;
        const back = -((x - f.x) * f.dx + (z - f.z) * f.dz);
        const side = Math.abs(-(x - f.x) * f.dz + (z - f.z) * f.dx);
        c += (f.h + 2.5 + 2.5 * noise2(x * 0.08, z * 0.08)) * smooth(-1, 3.5, back) * smooth(46, 24, side) * smooth(60, 30, back);
        if (back > -1 && side < f.w + 1) c = Math.min(c, f.h - 0.6);
      }
    }
    return c;
  };
}

/* ------------------------------------------------------------ 光：路燈烘焙到頂點 */
export function lightAt(lamps, x, y, z, out) {
  let r = 0;
  let g = 0;
  let b = 0;
  for (const l of lamps) {
    const dx = l.x - x;
    const dz = l.z - z;
    if (dx > l.r || dx < -l.r || dz > l.r || dz < -l.r) continue;
    const d = Math.sqrt(dx * dx + dz * dz + (l.y - y) ** 2 * 0.4);
    if (d >= l.r) continue;
    const k = (1 - d / l.r) ** 2;
    r += l.c[0] * k;
    g += l.c[1] * k;
    b += l.c[2] * k;
  }
  out.push(r, g, b);
}

/* ------------------------------------------------------------ 路面 */
const ROAD = {
  forest: /* glsl */ `
    // 林間的泥土路：壓實的土、兩道車痕、嵌在土裡的小石子，路邊慢慢長出草和青苔，積著落葉。楓葉坡的落葉是紅的
    float u = vR.x / uLen, dist = length(vWPos - cameraPosition), near = smoothstep(46.0, 8.0, dist);
    float n3 = texture2D(uNoise, vWPos.xz * 0.62).b, big = texture2D(uNoise, vWPos.xz * 0.018 + 0.2).r, soil = texture2D(uNoise, vWPos.xz * 1.35 + 0.37).b;
    float clod = texture2D(uNoise, vWPos.xz * 2.9 + 0.1).b, strk = texture2D(uNoise, vec2(vR.y * 0.34, vR.x * 0.016)).b;
    vec3 c = mix(vec3(0.215, 0.128, 0.066), vec3(0.455, 0.300, 0.165), clamp(0.02 + n1 * 0.42 + big * 0.50 + 0.16 * n2, 0.0, 1.0));
    c *= mix(1.0, 0.76 + 0.48 * soil, near) * (0.80 + 0.38 * n3) * mix(1.0, 0.84 + 0.32 * clod, near) * (0.86 + 0.28 * strk);
    // 車痕：被輪胎壓得比較平、比較深
    float wob = (texture2D(uNoise, vec2(vR.x * 0.004, 0.3)).r - 0.5) * 1.6, ly = vR.y + wob;
    float lane = max(smoothstep(0.66, 0.16, abs(abs(ly) - 0.95)), 0.75 * smoothstep(0.66, 0.16, abs(abs(ly - sign(ly) * 3.3) - 0.95)));
    c = mix(c, c * vec3(0.70, 0.66, 0.62), lane * (0.45 + 0.35 * n2));
    gFine = (soil * 0.012 + clod * 0.006 + n3 * 0.02 - lane * 0.010) * near;
    // 小石子：一顆一顆有亮面和暗面
    float pw = length(fwidth(vWPos.xz)) * 1.6, pv = smoothstep(0.34, 0.10, pw);
    { vec2 pq = vWPos.xz / 0.58, pc = floor(pq); float h0 = hash(dot(pc, vec2(1.0, 113.0))), h9 = hash(h0 * 91.7 + 2.0);
      vec2 pf = fract(pq) - 0.5 - 0.5 * (vec2(h9, hash(h0 * 37.0)) - 0.5); float pr = 0.07 + 0.11 * hash(h0 * 11.0);
      float pb = smoothstep(pr + pw * 0.3, pr * 0.72 - pw * 0.3, length(pf * vec2(1.0, 1.25 + 0.3 * h9))) * step(h0, 0.20 - 0.10 * lane + 0.16 * smoothstep(0.5, 0.7, n2)) * pv;
      c = mix(c, mix(vec3(0.34, 0.31, 0.27), vec3(0.62, 0.57, 0.49), h9) * (0.74 + 1.5 * dot(pf, vec2(-0.5, 0.9))), pb * 0.9); gFine += pb * 0.012 * near; }
    // 路中間稀稀落落的草、路邊的草和青苔
    float blade = texture2D(uFine, vWPos.xz * 0.25).r;
    vec3 grass = mix(vec3(0.105, 0.225, 0.045), vec3(0.330, 0.490, 0.125), n2 * 0.6 + n3 * 0.3) * (0.46 + 1.10 * blade);
    float gk = smoothstep(-1.9, 0.5, e + (n2 - 0.5) * 2.6 + (blade - 0.5) * 1.1), mid = smoothstep(0.50, 0.10, abs(ly)) * smoothstep(0.50, 0.66, n1 * 0.5 + n2 * 0.5);
    gk = max(gk * 0.97, mid * 0.62 * step(0.42, blade)); c = mix(c, grass, gk); gFine = mix(gFine, blade * 0.016 * near, gk);
    ro = mix(0.95, 0.80, lane * 0.5);
    // 落葉：一片一片有尖尖的頭和葉脈，路邊積得多
    float fall = smoothstep(0.235, 0.275, u) * smoothstep(0.64, 0.585, u), ps = (0.05 + 0.13 * fall + (0.16 + 0.22 * fall) * smoothstep(-3.6, 0.2, e)) * (1.0 - 0.55 * lane);
    for (int k = 0; k < 2; k++) {
      vec2 pq = vWPos.xz / (0.78 + 0.22 * float(k)) + float(k) * 7.3, pc = floor(pq); float h0 = hash(dot(pc, vec2(1.0, 113.0)) + float(k) * 3.0 + 5.0), h9 = hash(h0 * 91.7 + 2.0);
      vec2 pf = fract(pq) - 0.5 - 0.34 * (vec2(h9, hash(h0 * 37.0)) - 0.5); float pa = h9 * 6.28; pf = mat2(cos(pa), sin(pa), -sin(pa), cos(pa)) * pf;
      float lw = 0.105 * (1.0 - pow(min(abs(pf.x) / 0.235, 1.0), 1.7)) * (0.85 + 0.15 * sign(pf.x) * smoothstep(0.0, 0.2, abs(pf.x)));
      float pt = smoothstep(pw * 0.30, -pw * 0.30, abs(pf.y) - lw) * step(abs(pf.x), 0.235) * step(h0, ps) * pv;
      vec3 lc = mix(mix(vec3(0.42, 0.44, 0.09), vec3(0.66, 0.44, 0.10), h9), mix(vec3(0.72, 0.16, 0.05), vec3(0.90, 0.50, 0.08), h9), fall);
      c = mix(c, lc * (0.72 + 0.36 * hash(h0 * 7.0)) * (1.0 - 0.30 * smoothstep(0.016, 0.0, abs(pf.y))), pt * 0.94); ro = mix(ro, 0.85, pt);
    }
    c = mix(c, mix(vec3(0.44, 0.36, 0.09), vec3(0.66, 0.25, 0.06), fall), ps * 0.20 * (1.0 - pv));
    // 路緣石：一顆一顆圓圓的淺色石頭，頂上有一點青苔，彎道一眼就看得出邊界
    { float sx = vR.x / 1.9, si = hash(floor(sx)), fw = fwidth(sx); vec2 q = vec2((fract(sx) - 0.5) * 1.9, e + 0.40);
      vec2 b = vec2(0.82 + 0.07 * si, 0.29 + 0.05 * hash(si * 9.0)); vec2 d = abs(q) - b + 0.20; float sd = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.20;
      float aa = length(fwidth(q)) * 0.7, st = smoothstep(aa, -aa, sd), far = smoothstep(0.25, 0.6, fw); st = mix(st, 0.84 * smoothstep(0.34 + aa, 0.24, abs(q.y)), far);
      float dome = smoothstep(0.02, -0.24, sd);
      vec3 stone = mix(vec3(0.82, 0.77, 0.67), vec3(0.98, 0.94, 0.85), mix(si, 0.6, far)) * (0.74 + 0.42 * texture2D(uNoise, vWPos.xz * 0.9 + si).b) * (0.80 + 0.28 * dome);
      stone = mix(stone, vec3(0.30, 0.42, 0.14), smoothstep(0.60, 0.76, n2 * 0.7 + si * 0.35) * 0.42);
      c = mix(c * (1.0 - 0.35 * smoothstep(0.14, 0.0, sd) * (1.0 - far)), stone, st); ro = mix(ro, 0.75, st); gFine = mix(gFine, dome * 0.05 * near, st * (1.0 - far)); }
    if (vR.w > 0.5) { // 橋和螺旋坡的木板：木紋、釘子、縫，邊邊長一點青苔
      float bx = vR.x / 0.62, id = floor(bx), bf = abs(fract(bx) - 0.5), fw = fwidth(bx), far = smoothstep(0.05, 0.16, fw); // 縫比一個像素細就淡掉，開過去才不會閃
      float fib = texture2D(uFine, vec2(bx * 0.34 + hash(id) * 3.0, vR.y * 0.10)).b, fib2 = texture2D(uNoise, vec2(vR.y * 0.045, id * 0.37)).r;
      vec3 w = mix(vec3(0.285, 0.155, 0.075), vec3(0.560, 0.345, 0.175), mix(hash(id), 0.5, far) * 0.72 + 0.28 * fib2) * (0.52 + 0.92 * mix(0.55, fib, 0.4 + 0.6 * near));
      float gap = smoothstep(0.50, 0.445, bf); w *= mix(0.58 + 0.42 * gap, 0.95, far);
      float nail = smoothstep(0.055, 0.030, length(vec2(bf - 0.22, abs(abs(e) - 0.62)) * vec2(0.62, 1.0))) * (1.0 - far); w = mix(w, vec3(0.16, 0.14, 0.13), nail * 0.8);
      float ms = smoothstep(-1.2, -0.1, e + (n2 - 0.5) * 2.0) * 0.45; w = mix(w, mix(vec3(0.11, 0.20, 0.045), vec3(0.30, 0.44, 0.12), fib), ms * (0.45 + 0.55 * mix(gap, 1.0, far)));
      w = mix(w, vec3(0.93, 0.86, 0.70) * (0.72 + 0.4 * fib), smoothstep(0.17, 0.13, abs(e + 0.42)));
      c = w; ro = 0.72; gFine = (fib * 0.008 + gap * 0.020 * (1.0 - far)) * near;
    }`,
  tale: /* glsl */ `
    // 素面深紫：一個顏色，只有很淡、很大片的深淺，眼睛才不會累；夠霧才不會被太陽照成灰的
    vec3 c = vec3(0.140, 0.076, 0.270) * (0.93 + 0.10 * n1 + 0.045 * n2) * mix(1.0, 0.74, uNight);
    ro = 0.95;
    if (vR.w > 0.5) {
      float k = clamp((vR.y / vR.z) * 0.5 + 0.5, 0.0, 0.999) * 7.0;
      vec3 bow[7]; bow[0] = vec3(1.0, 0.20, 0.27); bow[1] = vec3(1.0, 0.46, 0.14); bow[2] = vec3(1.0, 0.80, 0.18); bow[3] = vec3(0.30, 0.80, 0.33); bow[4] = vec3(0.18, 0.66, 0.95); bow[5] = vec3(0.33, 0.40, 0.95); bow[6] = vec3(0.70, 0.34, 0.92);
      int i = int(floor(k));
      vec3 a = bow[i], z = bow[i < 6 ? i + 1 : 6];
      c = mix(a, z, smoothstep(0.93, 1.0, fract(k)));
      c = mix(c, vec3(1.0), 0.03 + 0.07 * sin(vR.x * 0.7) * sin(vR.x * 0.7)); c = pow(c, vec3(1.5)) * 0.82;
      ro = 0.85; gl += c * (0.05 + 0.45 * uNight);
    }
    // 糖霜邊：長長緩緩的奶油色波浪
    float cr = e + 0.42 + 0.10 * sin(vR.x * 0.8);
    c = mix(c, vec3(0.86, 0.78, 0.72), smoothstep(0.34, 0.28, abs(cr)));
    c = mix(c, vec3(0.50, 0.25, 0.33), smoothstep(-0.1, 0.0, e));
    ro = mix(ro, 0.4, step(-0.8, e));`,
};
ROAD.huadong = /* glsl */ `
    // 柏油路：看得到一顆一顆的石子、車輪磨亮的兩道、補過的細縫；村子裡是壓實的土路，橋上是石板。
    // 花紋都不規則、對比不高，高速開過去才不會閃
    float vil = smoothstep(0.055, 0.045, abs(fract(vR.x / uLen + 0.5) - 0.5));
    float near = smoothstep(46.0, 8.0, length(vWPos - cameraPosition));
    float n3 = texture2D(uNoise, vWPos.xz * 0.62).b;
    vec2 ag = vec2(texture2D(uNoise, vWPos.xz * 1.45).g, texture2D(uNoise, vWPos.xz * 2.3 + 0.37).b);
    float lane = smoothstep(1.25, 0.25, abs(abs(vR.y) - 2.1)) * 0.6 + smoothstep(1.1, 0.2, abs(abs(vR.y) - 4.9)) * 0.4;
    vec3 c = vec3(0.158, 0.162, 0.172) * (0.78 + 0.30 * n1 + 0.26 * n2);
    c *= mix(1.0, 0.72 + 0.34 * n3 + 0.52 * ag.y * (1.0 - 0.75 * ag.x), near);
    c += vec3(0.085, 0.082, 0.076) * smoothstep(0.62, 0.80, ag.y) * (1.0 - ag.x) * near;
    c *= 1.0 - 0.13 * lane * (0.6 + 0.8 * n2);
    float seam = abs(texture2D(uNoise, vWPos.xz * 0.019 + 0.21).r - 0.5) + 0.012 * n3;
    c = mix(c, c * 0.52, smoothstep(0.0095, 0.0035, seam) * smoothstep(0.45, 0.62, texture2D(uNoise, vWPos.xz * 0.008 + 0.6).r) * 0.85);
    c = mix(c, vec3(0.34, 0.30, 0.235), smoothstep(-1.9, -0.45, e + (n2 - 0.5) * 2.4) * (0.30 + 0.35 * n3)); // 路邊積了一點沙土
    gFine = ag.y * 0.006 * near;
    // 村子的土路：壓出來的車轍、小石子、掉落的稻草
    float gs = texture2D(uFine, vWPos.xz * 0.30).r;
    vec3 earth = mix(vec3(0.37, 0.235, 0.130), vec3(0.58, 0.400, 0.245), n1 * 0.5 + n2 * 0.5) * (0.74 + 0.32 * n3 + 0.24 * ag.y * near);
    earth *= 1.0 - 0.16 * lane;
    earth = mix(earth, vec3(0.70, 0.62, 0.50), smoothstep(0.66, 0.80, ag.y) * (1.0 - ag.x) * near * 0.55);
    earth = mix(earth, vec3(0.86, 0.70, 0.36), smoothstep(0.58, 0.82, gs) * smoothstep(0.46, 0.66, n2) * near * 0.75);
    c = mix(c, earth, vil);
    ro = mix(0.86 - 0.12 * lane, 0.95, vil);
    if (vR.w > 0.5) {
      float id = floor(vR.x / 1.5); vec2 sp = vec2(vR.x / 1.5, vR.y / 2.2 + 0.5 * mod(id, 2.0)), sf = fract(sp);
      float jn = smoothstep(0.0, 0.07, min(min(sf.x, 1.0 - sf.x) * 1.5, min(sf.y, 1.0 - sf.y) * 2.2) + (n3 - 0.5) * 0.03);
      float rk = texture2D(uFine, vWPos.xz * 0.19 + hash(id + floor(sp.y) * 7.0)).g;
      c = mix(vec3(0.290, 0.255, 0.225), vec3(0.385, 0.342, 0.300), hash(id + 31.0 * floor(sp.y))) * (0.74 + 0.52 * rk);
      c *= mix(1.0, 0.58 + 0.42 * jn, near);
      gFine = (rk * 0.006 + jn * 0.012) * near;
      ro = 0.8;
    }
    float worn = 0.72 + 0.28 * smoothstep(0.24, 0.44, n3 * 0.6 + ag.y * 0.4);
    float dash = step(abs(vR.y), 0.085) * step(fract(vR.x / 10.0), 0.45) * (1.0 - vil) * step(vR.w, 0.5);
    c = mix(c, vec3(0.90, 0.66, 0.16) * (0.8 + 0.3 * n3), dash * 0.9 * worn);
    // 邊線：平地白色、村子裡是一顆一顆小石頭
    float ln = smoothstep(0.15, 0.12, abs(e + 0.42));
    float peb = smoothstep(0.50, 0.38, max(abs(fract(vR.x / 1.1) - 0.5) * 1.1, abs((e + 0.42) / 0.62)));
    c = mix(c, vec3(0.88) * (0.86 + 0.16 * n3), ln * (1.0 - vil) * worn);
    c = mix(c, vec3(0.86, 0.80, 0.68) * (0.62 + 0.35 * hash(floor(vR.x / 1.1)) + 0.30 * texture2D(uFine, vWPos.xz * 0.5).g), peb * vil);
    // 路肩：草，靠海的那幾段換成沙
    float sandy = smoothstep(7.5, 5.5, vWPos.y) * smoothstep(100.0, 130.0, vWPos.x);
    vec3 side = mix(MEADOW(vWPos.xz, n1, n2), mix(vec3(0.66, 0.54, 0.36), vec3(0.80, 0.69, 0.49), n2) * (0.80 + 0.4 * n3), sandy);
    float sh = smoothstep(-0.12, 0.35, e + (n2 - 0.5) * 0.9 + (gs - 0.4) * 0.5) * step(vR.w, 0.5);
    c = mix(c, side, sh);
    gFine = mix(gFine, gs * 0.007 * near, sh);
    ro = mix(ro, 0.95, step(0.2, e));`;
ROAD.city = /* glsl */ `
    // 神社的路：參道和廣場是打磨過的石板，正中間一道長條石；橋、高台是木頭地板；千本鳥居和竹林是細砂土路。
    // 花紋不規則、對比不高，高速開過去才不會閃；路面中間留乾淨，兩邊固定一道米白的邊線
    float u = vR.x / uLen;
    float near = smoothstep(46.0, 8.0, length(vWPos - cameraPosition));
    float n3 = texture2D(uNoise, vWPos.xz * 0.62).b, ag = texture2D(uNoise, vWPos.xz * 2.1 + 0.37).b;
    float lane = smoothstep(1.25, 0.25, abs(abs(vR.y) - 2.1)) * 0.6 + smoothstep(1.1, 0.2, abs(abs(vR.y) - 4.9)) * 0.4;
    // 石板：每一列寬度、錯縫都不同；中間那一道是參道的正中，石頭比較長、顏色比較淺
    float mid = smoothstep(1.30, 1.26, abs(vR.y));
    float rl = mix(2.1, 3.4, step(0.5, mid));
    float row = floor(vR.x / rl), rh = hash(row * 1.7 + 3.0);
    vec2 sp = mid > 0.5 ? vec2(vR.x / rl, vR.y / 1.3 + 0.5) : vec2(vR.x / rl, vR.y / mix(1.5, 2.5, rh) + rh * 7.0), sf = fract(sp);
    float id = hash(row + 31.0 * floor(sp.y) + 5.0 * mid);
    float jn = smoothstep(0.012, 0.075, min(min(sf.x, 1.0 - sf.x) * rl, min(sf.y, 1.0 - sf.y) * 1.7) + (n3 - 0.5) * 0.05);
    float rk = 0.42 * n3 + 0.30 * ag + 0.28 * texture2D(uFine, vWPos.xz * 0.13 + id).g;
    vec3 st = mix(mix(vec3(0.200, 0.186, 0.184), vec3(0.232, 0.216, 0.212), id), vec3(0.262, 0.243, 0.232), mid * 0.7);
    st *= (0.78 + 0.44 * rk) * mix(1.0, 0.72 + 0.28 * jn, 0.20 + 0.60 * near) * (0.90 + 0.20 * n2);
    st = mix(st, vec3(0.120, 0.170, 0.075), smoothstep(0.60, 0.78, n2 * 0.6 + n3 * 0.4 + 0.10 * smoothstep(-3.5, -0.4, e)) * (1.0 - 0.5 * jn) * (1.0 - mid) * 0.55); // 石縫的青苔
    st *= 1.0 - 0.09 * lane;
    float stf = (rk * 0.005 + jn * 0.012) * near;
    // 細砂土：掃出來淡淡的痕、小石子、落葉
    float rake = texture2D(uFine, vec2(vR.y * 0.42, vR.x * 0.030)).b;
    vec3 sand = mix(vec3(0.330, 0.225, 0.140), vec3(0.480, 0.350, 0.225), n1 * 0.45 + n2 * 0.55) * (0.74 + 0.30 * n3 + 0.22 * ag * near) * (0.82 + 0.34 * rake);
    sand *= 1.0 - 0.13 * lane;
    sand = mix(sand, vec3(0.52, 0.49, 0.45), smoothstep(0.66, 0.80, ag) * near * 0.5);
    float soft = smoothstep(0.4405, 0.4450, u + 0.002 * (n2 - 0.5)) * smoothstep(0.5520, 0.5475, u + 0.002 * (n2 - 0.5)) + smoothstep(0.8845, 0.8875, u + 0.002 * (n2 - 0.5)) * smoothstep(0.9275, 0.9245, u + 0.002 * (n2 - 0.5)) + smoothstep(0.0925, 0.0955, u + 0.002 * (n2 - 0.5)) * smoothstep(0.1585, 0.1560, u);
    vec3 c = mix(st, sand, soft);
    gFine = mix(stf, (ag * 0.006 + rake * 0.007) * near, soft);
    ro = mix(0.80, 0.95, soft); // 整片一樣的霧面：有的地方亮有的地方暗會像髒髒的斑
    gl += c * vec3(0.060, 0.056, 0.085) * uNight; // 沒有燈的地方也看得到路
    if (vR.w > 0.5) { // 木頭地板
      float pid = floor(vR.x / 0.74), pf = fract(vR.x / 0.74), pk = smoothstep(0.34, 0.07, fwidth(vR.x)); // 遠處一塊板子剩不到幾個像素，縫就淡掉
      float gr = texture2D(uFine, vec2(vR.x * 0.8 + hash(pid) * 3.0, vR.y * 0.11)).b;
      c = mix(vec3(0.215, 0.118, 0.066), vec3(0.330, 0.198, 0.114), mix(0.5, hash(pid * 3.1), pk) * 0.5 + 0.5 * n2) * (0.60 + 0.76 * gr);
      c *= mix(0.94, 0.52 + 0.48 * smoothstep(0.0, 0.09, min(pf, 1.0 - pf)), pk) * (1.0 - 0.08 * lane);
      gFine = gr * 0.008 * near; ro = 0.74; gl += c * vec3(0.10, 0.085, 0.09) * uNight;
    }
    // 兩側一道連續的米白邊線，晚上自己帶一點暖光：整張圖最清楚的就是路的兩邊
    float gl1 = smoothstep(0.215, 0.185, abs(e + 0.44));
    vec3 tile = vec3(0.860, 0.770, 0.610) * (0.88 + 0.18 * n3);
    c = mix(c, tile, gl1 * 0.97); ro = mix(ro, 0.5, gl1); gFine *= 1.0 - gl1;
    gl = mix(gl, tile * mix(vec3(0.03), vec3(0.34, 0.26, 0.17), uNight), gl1);
    // 路肩：小圓石，再過去是青苔和草
    vec2 cb = vWPos.xz / 0.44; vec2 ci = floor(cb), cf = fract(cb) - 0.5; float ch0 = hash(dot(ci, vec2(1.0, 57.0))); cf += 0.20 * vec2(ch0 - 0.5, hash(ch0 * 31.0) - 0.5);
    float cob = smoothstep(0.50, 0.30, length(cf));
    vec3 cs = mix(vec3(0.140, 0.128, 0.118), mix(vec3(0.225, 0.212, 0.205), vec3(0.330, 0.305, 0.280), ch0) * (0.75 + 0.4 * n3), mix(0.70, cob, near));
    cs = mix(cs, MEADOW(vWPos.xz, n1, n2) * 0.82, smoothstep(1.6, 2.7, e + (n3 - 0.5) * 1.2) * (1.0 - smoothstep(0.0, 0.3, -vR.w))); // 隧道裡不長草
    float sh = smoothstep(-0.16, -0.10, e) * (1.0 - step(0.5, vR.w));
    c = mix(c, cs, sh); ro = mix(ro, 0.9, sh); gl *= 1.0 - sh; gFine = mix(gFine, cob * 0.020 * near, sh);
    if (vR.w > 0.5 && e > -0.1) { c *= 0.86; }
    // 落在路上的櫻花瓣：路邊積得多，車輪常經過的地方少
    float ps = (0.015 + 0.24 * smoothstep(-2.6, -0.2, e)) * smoothstep(0.35, 0.65, n1) * (1.0 - 0.45 * lane) * (1.0 - smoothstep(0.0, 0.2, -vR.w));
    float pw = length(fwidth(vWPos.xz)) * 1.6, pv = smoothstep(0.34, 0.10, pw); // 一片花瓣小於一個像素就暈開，遠處才不會閃
    for (int k = 0; k < 2; k++) {
      vec2 pq = vWPos.xz / (0.46 + 0.17 * float(k)) + float(k) * 7.3, pc = floor(pq); float h0 = hash(dot(pc, vec2(1.0, 113.0)) + float(k) * 3.0), h9 = hash(h0 * 91.7 + 2.0);
      vec2 pf = fract(pq) - 0.5 - 0.30 * (vec2(h9, hash(h0 * 37.0)) - 0.5); float pa = h9 * 6.28; pf = mat2(cos(pa), sin(pa), -sin(pa), cos(pa)) * pf;
      float pt = smoothstep(0.145 + pw * 0.35, 0.115 - pw * 0.35, length(pf * vec2(1.0, 1.55)) + 0.10 * max(0.0, pf.x) * step(abs(pf.y), 0.02)) * step(h0, ps) * pv;
      c = mix(c, mix(vec3(0.90, 0.46, 0.60), vec3(0.98, 0.74, 0.82), h9), pt * 0.92); gl = mix(gl, vec3(0.05, 0.03, 0.04) * uNight, pt); ro = mix(ro, 0.9, pt);
    }
    c = mix(c, vec3(0.90, 0.56, 0.68), ps * 0.13 * (1.0 - pv));`;
ROAD.egypt = /* glsl */ `
    // 一段一段不一樣的路：小鎮的石板、沙漠裡壓實的紅土、神道和石坡的大石板、河上的木棧橋。
    // 花紋不規則、對比不高，高速開過去才不會閃；兩邊固定一道藍綠色琉璃磚，遠遠就看得到路在哪裡
    float u = vR.x / uLen;
    float near = smoothstep(46.0, 8.0, length(vWPos - cameraPosition));
    float n3 = texture2D(uNoise, vWPos.xz * 0.62).b, ag = texture2D(uNoise, vWPos.xz * 2.1 + 0.37).b;
    float fib = texture2D(uFine, vec2(vR.y * 0.55, vR.x * 0.045)).b;
    float lane = smoothstep(1.25, 0.25, abs(abs(vR.y) - 2.1)) * 0.6 + smoothstep(1.1, 0.2, abs(abs(vR.y) - 4.9)) * 0.4;
    // 石板：每一列的寬度、錯縫都不同
    float town = smoothstep(0.072, 0.066, abs(fract(u + 0.5) - 0.5)), rl = mix(2.6, 1.7, step(0.5, town));
    float row = floor(vR.x / rl), rh = hash(row * 1.7 + 3.0);
    vec2 sp = vec2(vR.x / rl, vR.y / (mix(1.9, 3.1, rh) * rl / 2.6) + rh * 7.0), sf = fract(sp);
    float id = hash(row + 31.0 * floor(sp.y));
    float jn = smoothstep(0.015, 0.085, min(min(sf.x, 1.0 - sf.x), min(sf.y, 1.0 - sf.y)) * rl + (n3 - 0.5) * 0.08);
    float rk = 0.42 * n3 + 0.33 * ag + 0.25 * texture2D(uFine, vWPos.xz * 0.11 + id).g;
    float desert = smoothstep(0.3735, 0.3765, u) * smoothstep(0.7385, 0.7355, u);
    float royal = smoothstep(0.172, 0.178, u) * smoothstep(0.376, 0.373, u) + smoothstep(0.806, 0.812, u) * smoothstep(0.910, 0.904, u);
    vec3 st = mix(mix(vec3(0.285, 0.215, 0.150), vec3(0.375, 0.290, 0.205), id), mix(vec3(0.400, 0.325, 0.235), vec3(0.500, 0.420, 0.315), id), royal);
    st = mix(st, mix(mix(vec3(0.335, 0.225, 0.175), vec3(0.430, 0.330, 0.255), id), vec3(0.285, 0.245, 0.225), step(0.72, hash(id * 91.0)) * 0.7), town * 0.9);
    st *= 0.70 + 0.60 * rk;
    st *= mix(1.0, 0.56 + 0.44 * jn, 0.35 + 0.65 * near) * (0.90 + 0.20 * n2);
    st *= 1.0 - 0.10 * lane;
    float stf = (rk * 0.005 + jn * 0.012) * near;
    // 紅土：壓出來的車轍、小石子、被風帶過來的金沙
    vec3 earth = mix(vec3(0.285, 0.155, 0.080), vec3(0.430, 0.255, 0.140), n1 * 0.5 + n2 * 0.5) * (0.72 + 0.34 * n3 + 0.24 * ag * near) * (0.78 + 0.44 * fib);
    earth *= 1.0 - 0.17 * lane;
    earth = mix(earth, vec3(0.66, 0.53, 0.38), smoothstep(0.66, 0.80, ag) * near * 0.5);
    earth = mix(earth, vec3(0.70, 0.50, 0.26) * (0.78 + 0.4 * fib), smoothstep(0.56, 0.74, n2 * 0.55 + n1 * 0.3 + 0.30 * smoothstep(-3.0, -0.4, e)) * 0.75);
    vec3 c = mix(st, earth, desert);
    gFine = mix(stf, (ag * 0.006 + fib * 0.008) * near, desert);
    ro = mix(0.82, 0.95, desert);
    // 河上的木棧橋
    float wood = smoothstep(0.7515, 0.7525, u) * smoothstep(0.8025, 0.8015, u);
    if (wood > 0.5) {
      float pid = floor(vR.x / 0.62), pf = fract(vR.x / 0.62);
      float gr = texture2D(uFine, vec2(vR.x * 0.9 + hash(pid) * 3.0, vR.y * 0.10)).b;
      c = mix(vec3(0.255, 0.155, 0.085), vec3(0.430, 0.285, 0.165), hash(pid * 3.1) * 0.55 + 0.45 * n2) * (0.58 + 0.80 * gr);
      c *= mix(1.0, 0.50 + 0.50 * smoothstep(0.0, 0.10, min(pf, 1.0 - pf)), near);
      gFine = gr * 0.008 * near; ro = 0.8;
    }
    // 兩側的琉璃磚：藍綠色，隔一段鑲一塊金色
    float gl1 = smoothstep(0.255, 0.225, abs(e + 0.44)), tl = fract(vR.x / 4.0);
    vec3 tile = mix(vec3(0.020, 0.300, 0.370), vec3(0.055, 0.470, 0.500), hash(floor(vR.x / 1.0)) * 0.6 + 0.4 * n3);
    tile = mix(tile, vec3(0.88, 0.56, 0.10), smoothstep(0.17, 0.155, abs(tl - 0.5)));
    c = mix(c, tile, gl1 * 0.96); ro = mix(ro, 0.35, gl1); gFine *= 1.0 - gl1;
    c = mix(c, vec3(0.90, 0.80, 0.60) * (0.8 + 0.2 * n3), smoothstep(0.055, 0.03, abs(abs(e + 0.44) - 0.285)));
    gl += tile * gl1 * (0.02 + 0.10 * uNight);
    // 路肩：沙子慢慢蓋上來
    vec3 side = mix(vec3(0.535, 0.325, 0.130), vec3(0.770, 0.530, 0.250), n1 * 0.5 + n2 * 0.5) * (0.66 + 0.62 * fib);
    float sh = smoothstep(-0.05, 0.5, e + (n2 - 0.5) * 0.9) * (1.0 - step(0.5, vR.w)) * (1.0 - clamp(-vR.w * 4.0, 0.0, 1.0));
    c = mix(c, side, sh); ro = mix(ro, 0.95, sh);
    if (vR.w < -0.02) {
      // 金字塔裡面：磨亮的深色石板，中間嵌一道金線
      float k = smoothstep(0.0, 0.5, -vR.w);
      vec3 dk = mix(vec3(0.150, 0.105, 0.085), vec3(0.225, 0.165, 0.130), id) * (0.66 + 0.62 * rk) * (0.55 + 0.45 * jn);
      float au = smoothstep(0.10, 0.08, abs(abs(vR.y) - 0.34)) + smoothstep(0.10, 0.08, abs(e + 1.35)) ;
      dk = mix(dk, vec3(0.90, 0.56, 0.12), min(au, 1.0) * (1.0 - 0.3 * n3));
      c = mix(c, mix(dk, tile, gl1), k); ro = mix(ro, mix(0.42, 0.3, au), k); gl += k * au * vec3(0.16, 0.085, 0.012) + k * gl1 * tile * 0.25;
    }`;
ROAD.ruins = /* glsl */ `
    // 裂開的柏油路：一塊一塊補過的深淺、裂縫裡長草；怪獸大道上有三趾大腳印；高架上是順著路走的長條鋪板和四道鐵軌。
    // 花紋都很淡、順著路的方向，高速開過去才不會閃；兩邊固定一道米黃色路緣石，遠遠就看得到路在哪裡
    float u = vR.x / uLen;
    float dist = length(vWPos - cameraPosition), near = smoothstep(46.0, 8.0, dist);
    float n3 = texture2D(uNoise, vWPos.xz * 0.62).b, ag = texture2D(uNoise, vWPos.xz * 2.1 + 0.37).b, big = texture2D(uNoise, vWPos.xz * 0.031 + 0.2).r;
    float grit = texture2D(uFine, vWPos.xz * 0.34).g;
    float lane = smoothstep(1.25, 0.25, abs(abs(vR.y) - 2.1)) * 0.6 + smoothstep(1.1, 0.2, abs(abs(vR.y) - 4.9)) * 0.4;
    vec3 c = mix(vec3(0.150, 0.142, 0.190), vec3(0.262, 0.250, 0.312), n1 * 0.45 + big * 0.65) * (0.66 + 0.44 * grit + 0.26 * ag * near);
    c *= 1.0 - 0.12 * lane;
    // 補過的柏油：大塊、邊緣不齊
    float pt = smoothstep(0.585, 0.600, texture2D(uNoise, vWPos.xz * 0.021 + 0.55).b);
    c = mix(c, vec3(0.118, 0.110, 0.158) * (0.7 + 0.6 * grit), pt * 0.55);
    // 裂縫：細細的深色線，寬的地方冒出青草
    vec2 cp = vWPos.xz * 0.047 + 0.1 + 0.022 * (texture2D(uNoise, vWPos.xz * 0.31).rb - 0.5); // 抖一抖，裂縫才會曲曲折折
    float cr = abs(texture2D(uNoise, cp).r - 0.5), cw = 0.0035 + 0.011 * smoothstep(0.50, 0.70, n1);
    float crack = smoothstep(cw, cw * 0.35, cr) * smoothstep(75.0, 30.0, dist);
    c = mix(c, vec3(0.045, 0.042, 0.065), crack * 0.85);
    vec3 weed = mix(vec3(0.085, 0.110, 0.060), vec3(0.215, 0.235, 0.120), n3);
    c = mix(c, weed * (0.5 + 1.0 * texture2D(uFine, vWPos.xz * 0.25, 0.5).r), smoothstep(cw * 2.3, cw * 0.8, cr) * smoothstep(0.53, 0.63, n1) * 0.8);
    gFine = (grit * 0.006 - crack * 0.012) * near;
    ro = mix(0.93, 0.80, pt);
    // 褪色的黃色中線：斷斷續續
    float yl = smoothstep(0.13, 0.10, abs(abs(vR.y) - 0.24)) * smoothstep(0.38, 0.56, n2 * 0.6 + ag * 0.45) * smoothstep(-1.0, -1.6, e);
    c = mix(c, vec3(0.80, 0.60, 0.20), yl * 0.50);
    // 怪物的大腳印：左一步、右一步，踩出一圈裂痕
    float mon = smoothstep(0.508, 0.514, u) * smoothstep(0.604, 0.598, u) + smoothstep(0.010, 0.015, u) * smoothstep(0.080, 0.075, u) + smoothstep(0.862, 0.867, u) * smoothstep(0.925, 0.920, u);
    if (mon > 0.01) {
      float k = vR.x / 12.0, id = floor(k), sd = mod(id, 2.0) * 2.0 - 1.0;
      vec2 q = vec2(vR.y - sd * 3.1, (fract(k) - 0.5) * 12.0);
      float pad = length(q / vec2(1.25, 1.35)) - 1.0;
      for (float i = -1.0; i < 1.5; i += 1.0) pad = min(pad, length((q - vec2(i * 1.05, 1.95 - abs(i) * 0.35)) / vec2(0.52, 0.72)) - 1.0);
      pad += (n3 - 0.5) * 0.18;
      float in1 = smoothstep(0.10, -0.06, pad), rim = smoothstep(0.34, 0.10, pad) * (1.0 - in1);
      c = mix(c, c * 0.50, in1 * mon); c = mix(c, c * 1.45 + 0.02, rim * mon * 0.55);
      gFine += (rim * 0.02 - in1 * 0.03) * mon * near;
    }
    // 高架鐵軌：長條鋪板、四道鋼軌，軌道中間的碎石長滿小花
    float rl = smoothstep(0.2120, 0.2150, u) * smoothstep(0.3560, 0.3535, u);
    if (rl > 0.0) {
      float pw = 0.78, pid = floor(vR.y / pw), pf = fract(vR.y / pw), ends = fract(vR.x / 17.0 + hash(pid * 3.7));
      float gr = texture2D(uFine, vec2(vR.y * 0.9 + hash(pid) * 3.0, vR.x * 0.055)).b;
      vec3 pl = mix(vec3(0.300, 0.262, 0.250), vec3(0.455, 0.405, 0.375), hash(pid * 5.1) * 0.55 + 0.45 * n2) * (0.62 + 0.62 * gr);
      pl *= mix(1.0, 0.45 + 0.55 * smoothstep(0.0, 0.09, min(pf, 1.0 - pf)), 0.3 + 0.7 * near) * mix(1.0, 0.72, smoothstep(0.0035, 0.0015, min(ends, 1.0 - ends)) * near);
      float tr = abs(abs(vR.y) - 2.75), bed = smoothstep(0.98, 0.92, tr); // 兩條軌道
      float tie = smoothstep(0.30, 0.22, abs(fract(vR.x / 1.55) - 0.5)) * smoothstep(0.30, 0.9, near);
      vec3 st = mix(vec3(0.255, 0.225, 0.215), vec3(0.420, 0.375, 0.345), ag) * (0.72 + 0.4 * n3);
      st = mix(st, vec3(0.215, 0.140, 0.100) * (0.7 + 0.6 * gr), tie * 0.6);
      st = mix(st, weed * (0.55 + 0.9 * grit), smoothstep(0.50, 0.62, n2 * 0.65 + n3 * 0.4) * 0.75);
      pl = mix(pl, st, bed);
      float ra = smoothstep(0.115, 0.085, abs(tr - 0.80)), sh = smoothstep(0.28, 0.12, abs(tr - 0.80));
      pl *= 1.0 - 0.45 * sh; pl = mix(pl, mix(vec3(0.46, 0.37, 0.33), vec3(0.72, 0.70, 0.72), smoothstep(0.065, 0.03, abs(tr - 0.80))), ra);
      c = mix(c, pl, rl); ro = mix(ro, mix(0.85, 0.35, ra), rl); gFine = mix(gFine, (gr * 0.006 + ra * 0.02) * near, rl);
    }
    // 斷掉的地方：中間一道鋸齒狀的洞，旁邊的路面碎成一塊一塊
    vec2 bk = vR.x - uLen * vec2(0.3, 0.346);
    float jag = (texture2D(uNoise, vec2(vR.y * 0.052, 0.3)).r - 0.5) * 3.4 + (texture2D(uNoise, vec2(vR.y * 0.21, 0.7)).b - 0.5) * 1.5;
    vec2 h2 = max(0.55 + jag * 0.5 - bk, bk - 5.9 - jag * 0.5); // 離洞口多遠，負的是洞裡面
    float hole = min(h2.x, h2.y);
    if (hole < 0.0) discard;
    float torn = smoothstep(2.6, 0.1, hole + (n3 - 0.5) * 1.6);
    c = mix(c, mix(vec3(0.50, 0.46, 0.44), vec3(0.70, 0.66, 0.62), ag) * (0.7 + 0.4 * n3), torn * 0.9);
    float vb = smoothstep(0.5, 0.15, abs(vR.x - uLen * 0.3095 - jag * 0.3)); c *= 1.0 - 0.8 * vb;
    // 兩側的路緣石：米黃色和磚紅色，一段四公尺
    float gl1 = smoothstep(0.265, 0.235, abs(e + 0.44)), tl = fract(vR.x / 8.0);
    vec3 tile = mix(vec3(0.86, 0.74, 0.50), vec3(0.72, 0.30, 0.22), smoothstep(0.49, 0.51, tl) * (1.0 - smoothstep(0.985, 1.0, tl))) * (0.74 + 0.30 * n3 + 0.16 * ag);
    c = mix(c, tile, gl1 * 0.97); ro = mix(ro, 0.7, gl1); gFine *= 1.0 - gl1;
    gl += tile * gl1 * (0.05 + 0.16 * uNight);
    // 路肩：草慢慢蓋上來
    vec3 side = MEADOW(vWPos.xz, n1, n2); side = mix(vec3(dot(side, vec3(0.3, 0.6, 0.1))), side, 0.34) * mix(vec3(0.98, 0.88, 0.62), vec3(0.66, 0.68, 0.56), n2);
    float sh = smoothstep(-0.05, 0.5, e + (n2 - 0.5) * 0.9) * (1.0 - step(0.5, vR.w)) * (1.0 - clamp(-vR.w * 4.0, 0.0, 1.0));
    c = mix(c, side, sh); ro = mix(ro, 0.95, sh);`;
/**
 * 冰：深藍綠、看得到底下。表面是白白的裂痕和磨出來的細刮痕，底下一層一層的裂縫和結凍的泡泡，
 * 越深的地方用視線偏一點，車子一動就看得出厚度。倒映天空和極光。
 */
export const ICE_GLSL = /* glsl */ `
  ${AURORA_GLSL}
  float iceHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float iceCrack(vec2 p, float k, float w) { // 長長的裂縫：抖一抖才會曲折
    vec2 q = p * k + 0.030 * (texture2D(uNoise, p * k * 5.3).rb - 0.5);
    return smoothstep(w, w * 0.25, abs(texture2D(uNoise, q).r - 0.5));
  }
  /** clear：多透明（1 湖面，0 結霜的坡道）。回傳顏色，glow 是冰裡面透出來的光 */
  vec3 ICE(vec2 p, vec3 view, float clear, out float rough, out vec3 glow) {
    float dist = length(vWPos - cameraPosition), near = smoothstep(60.0, 10.0, dist), mid = smoothstep(150.0, 40.0, dist);
    vec2 par = view.xz / max(0.16, -view.y); par *= min(1.0, 3.2 / max(length(par), 1e-3));
    float big = texture2D(uNoise, p * 0.0125 + 0.3).r, n = texture2D(uNoise, p * 0.061).b, f = texture2D(uNoise, p * 0.43 + 0.1).b;
    vec3 deep = mix(vec3(0.020, 0.135, 0.205), vec3(0.050, 0.340, 0.410), smoothstep(0.32, 0.68, big * 0.7 + n * 0.35));
    vec3 c = mix(mix(vec3(0.225, 0.430, 0.600), vec3(0.420, 0.640, 0.780), n), deep, clear);
    // 冰裡面的裂縫：兩層，深的偏得多、也比較淡
    float c2 = iceCrack(p + par * 0.55 + 7.0, 0.021, 0.020), c1 = iceCrack(p + par * 0.22 + 3.0, 0.033, 0.016);
    c = mix(c, vec3(0.170, 0.500, 0.600), c2 * 0.42 * clear); c = mix(c, vec3(0.330, 0.660, 0.740), c1 * 0.42);
    // 結凍的泡泡：一疊一疊的白圓盤
    if (clear > 0.3 && near > 0.0) for (int i = 2; i >= 0; i--) {
      vec2 q = (p + par * (0.16 + 0.24 * float(i))) / 1.9, id = floor(q); float r = iceHash(id);
      vec2 g = fract(q) - 0.5 - 0.44 * (vec2(iceHash(id + 7.0), iceHash(id + 19.0)) - 0.5);
      float s = step(0.60, r) * smoothstep(0.42, 0.60, texture2D(uNoise, id * 0.083).r), R = (0.10 + 0.17 * fract(r * 17.0)) * (1.0 - 0.17 * float(i)), l = length(g);
      float b = smoothstep(R, R * 0.82, l) * (0.35 + 0.65 * smoothstep(R * 0.45, R, l));
      c = mix(c, vec3(0.62, 0.86, 0.92), b * s * near * (0.62 - 0.16 * float(i)) * clear);
    }
    // 表面：白色的裂痕、冰刀刮過的細線、薄薄一層霜
    float s1 = iceCrack(p, 0.019, 0.0085), s2 = iceCrack(p + 31.0, 0.047, 0.0065) * mid;
    float crack = max(s1, s2 * 0.7);
    c = mix(c, vec3(0.80, 0.93, 0.98), crack * 0.72);
    float frost = smoothstep(0.50, 0.74, n * 0.6 + big * 0.5 + 0.10 * f);
    c = mix(c, vec3(0.62, 0.78, 0.89) * (0.86 + 0.28 * f), frost * mix(0.55, 0.50, clear));
    rough = mix(0.10 + 0.45 * max(frost, crack), 0.34 + 0.3 * frost, 1.0 - clear);
    vec3 R = reflect(view, vec3(0.0, 1.0, 0.0)); R.y = max(R.y, 0.02);
    R.xz += 0.045 * (vec2(n, f) - 0.5);
    float fr = 0.06 + 0.72 * pow(1.0 - clamp(-view.y, 0.0, 1.0), 3.0);
    vec3 sky = skyBase(R) * 0.8; if (uAurora > 0.0) sky += aurora(normalize(R)) * 1.25;
    glow = sky * fr * (1.0 - 0.75 * frost) * mix(0.35, 1.0, clear) + c * mix(0.10, 0.17, clear) * (0.45 + 0.75 * uNight);
    return c;
  }`;
/** 雪：軟軟的起伏、風吹出來的細波、陰影偏藍；近看有一點點顆粒 */
export const SNOW_GLSL = /* glsl */ `
  vec3 SNOW(vec2 p, float n1, float n2, out float fine) {
    float dist = length(vWPos - cameraPosition), near = smoothstep(55.0, 8.0, dist), mid = smoothstep(130.0, 30.0, dist);
    vec2 w = mat2(0.86, 0.51, -0.51, 0.86) * p + 2.6 * (texture2D(uNoise, p * 0.027).rb - 0.5);
    float rip = texture2D(uNoise, w * vec2(0.030, 0.210)).b, pw = texture2D(uNoise, p * 0.52).b, gr = texture2D(uFine, p * 0.62).g, big = texture2D(uNoise, p * 0.0078 + 0.3).r;
    vec3 c = mix(vec3(0.560, 0.645, 0.840), vec3(0.860, 0.890, 0.950), clamp(0.10 + 0.52 * n1 + 0.42 * rip + 0.26 * (big - 0.5), 0.0, 1.0));
    c *= 0.94 + 0.10 * pw * mid + 0.07 * (gr - 0.5) * near;
    fine = (rip * 0.075 * mid + pw * 0.016 * near + gr * 0.004 * near);
    return c;
  }`;

/** 花東的草地：一根一根的草葉，深淺成片，近看有小白花和枯草 */
const MEADOW = /* glsl */ `
  vec3 MEADOW(vec2 p, float n1, float n2) {
    float g1 = texture2D(uFine, p * 0.25, 0.5).r, g2 = texture2D(uFine, mat2(0.8, 0.6, -0.6, 0.8) * p * 0.145).r, n4 = texture2D(uNoise, p * 0.047 + 0.2).r;
    float near = smoothstep(95.0, 18.0, length(vWPos - cameraPosition));
    vec3 c = mix(vec3(0.120, 0.255, 0.052), vec3(0.355, 0.500, 0.128), clamp(n1 * 0.75 + n2 * 0.45 - 0.05, 0.0, 1.0));
    c = mix(c, c * vec3(1.34, 1.06, 0.72), smoothstep(0.42, 0.62, n4) * 0.75);
    c *= mix(1.0, 0.42 + 1.42 * g1, 0.22 + 0.72 * near) * (0.64 + 0.88 * g2);
    c = mix(c, vec3(0.62, 0.56, 0.26) * (0.5 + 1.1 * g1), smoothstep(0.60, 0.78, n2 * 0.7 + n4 * 0.4) * 0.5);
    vec2 k = p / 0.46, ki = floor(k); float r = fract(sin(dot(ki, vec2(12.9898, 78.233))) * 43758.5453);
    vec2 kf = fract(k) - 0.5 - 0.5 * (vec2(fract(r * 57.0), fract(r * 113.0)) - 0.5);
    float fl = smoothstep(0.115, 0.075, length(kf)) * step(0.93, r) * smoothstep(0.40, 0.55, n4) * near;
    c = mix(c, mix(vec3(0.95, 0.94, 0.88), vec3(0.98, 0.80, 0.22), step(0.968, r)), fl);
    return c;
  }`;
ROAD.snow = /* glsl */ `
    // 壓雪車壓過的雪路：順著路的細溝、兩道被輪胎磨亮的車痕；滑道、湖面、冰洞換成冰。兩邊固定一道紅白相間的邊，遠遠就看得到路
    float u = vR.x / uLen, dist = length(vWPos - cameraPosition), near = smoothstep(42.0, 7.0, dist), sf;
    vec3 vw = normalize(vWPos - cameraPosition);
    float n3 = texture2D(uNoise, vWPos.xz * 0.62).b, big = texture2D(uNoise, vWPos.xz * 0.018 + 0.2).r;
    vec3 c = SNOW(vWPos.xz, n1, n2, sf);
    vec3 packed = mix(vec3(0.375, 0.445, 0.660), vec3(0.535, 0.605, 0.790), clamp(0.15 + n1 * 0.45 + big * 0.5, 0.0, 1.0));
    float cord = 0.5 + 0.5 * cos(vR.y * 20.94); // 壓雪的細溝，三十公分一道
    packed *= 1.0 + (0.11 * cord - 0.05) * near + 0.10 * (n3 - 0.5);
    float lane = smoothstep(0.62, 0.20, abs(abs(vR.y) - 1.25)) * 0.8 + smoothstep(0.62, 0.22, abs(abs(vR.y) - 4.15)) * 0.6;
    packed = mix(packed, vec3(0.300, 0.375, 0.600) * (0.9 + 0.3 * n3), lane * (0.34 + 0.30 * smoothstep(0.35, 0.65, n2)));
    c = packed; gFine = sf * 0.35 + cord * 0.010 * near * (1.0 - lane); ro = mix(0.86, 0.62, lane);
    // 冰：滑道、湖面、冰洞
    float lk = smoothstep(ICE_L0, ICE_L0 + 0.0008, u) * smoothstep(ICE_L1, ICE_L1 - 0.006, u + 0.004 * (n2 - 0.5));
    float ch = smoothstep(ICE_C0 - 0.004, ICE_C0 + 0.006, u + 0.005 * (n2 - 0.5)) * smoothstep(ICE_C1 + 0.014, ICE_C1 + 0.002, u + 0.006 * (n2 - 0.5));
    float cv = smoothstep(ICE_T0 - 0.004, ICE_T0 + 0.003, u + 0.005 * (n2 - 0.5)) * smoothstep(ICE_T1 + 0.004, ICE_T1 - 0.003, u + 0.005 * (n2 - 0.5));
    float ice = max(lk, max(ch, cv));
    if (ice > 0.0) {
      float ir; vec3 ig, ic = ICE(vWPos.xz, vw, max(lk, 0.34 * cv), ir, ig);
      // 前面的車刮出來的長長刮痕，順著路走
      float sc = texture2D(uNoise, vec2(vR.y * 0.34 + 0.02 * vR.x, vR.x * 0.006)).b; sc = smoothstep(0.60, 0.74, sc) * smoothstep(0.3, 1.2, -e);
      ic = mix(ic, vec3(0.74, 0.88, 0.96), sc * 0.34); 
      ic = mix(ic, ic * vec3(0.82, 0.92, 1.0) + vec3(0.02, 0.05, 0.09), (ch + cv) * lane * 0.5);
      c = mix(c, ic, ice); ro = mix(ro, ir, ice); gl += ig * ice; gFine *= 1.0 - ice;
      c = mix(c, vec3(0.80, 0.87, 0.95), lk * smoothstep(-0.9, 0.1, e + (n3 - 0.5) * 1.3) * 0.9); // 掃到兩邊的雪
      if (cv > 0.0) gl += cv * vec3(0.05, 0.17, 0.26) * (0.6 + 0.5 * n1);
    }
    // 路邊：紅白相間，一段四公尺
    float gl1 = smoothstep(0.275, 0.245, abs(e + 0.44)), tl = fract(vR.x / 8.0);
    vec3 tile = mix(vec3(0.93, 0.93, 0.96), vec3(0.80, 0.115, 0.120), smoothstep(0.49, 0.51, tl) * (1.0 - smoothstep(0.985, 1.0, tl))) * (0.86 + 0.20 * n3);
    c = mix(c, tile, gl1 * 0.97); ro = mix(ro, 0.55, gl1); gFine *= 1.0 - gl1;
    gl = mix(gl, tile * (0.05 + 0.17 * uNight), gl1);
    // 路肩：鬆鬆的新雪蓋上來
    float f2; vec3 side = SNOW(vWPos.xz, n1, n2, f2);
    float sh = smoothstep(-0.05, 0.45, e + (n2 - 0.5) * 0.9) * (1.0 - clamp(-vR.w * 4.0, 0.0, 1.0));
    c = mix(c, side, sh); ro = mix(ro, 0.9, sh); gl *= 1.0 - sh; gFine = mix(gFine, f2, sh);`;
const HASH = 'float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }';

// 像素大冒險：草原是沙子路、迷宮是石板、城堡是石頭地板鋪紫地毯（紅色留給閘門和火球的警告）。路面很素，只有淡淡的一格一格；交界的地方像素一顆一顆換過去
ROAD.pixel = /* glsl */ `
    float u = vR.x / uLen, k = 0.5; vec2 p = vec2(vR.x, vR.y);
    float f = pxf(p, k), v = mix(0.5, pxv(p, k), f), dz = mix(0.5, pxh(floor(p / k) + 5.0), f) - 0.5, du = u + dz * 0.010;
    float fire = step(0.2845, du) * step(u, 0.6625), hall = step(0.6625, u) * step(u, 0.7156);
    vec3 c = mix(vec3(0.480, 0.300, 0.140), vec3(0.565, 0.365, 0.180), v);
    c = mix(c, mix(vec3(0.118, 0.102, 0.205), vec3(0.160, 0.138, 0.262), v), fire);
    { vec2 t = p / 2.0, w = fwidth(t); float far = smoothstep(0.6, 0.15, max(w.x, w.y)), ck = mix(0.5, mod(floor(t.x) + floor(t.y), 2.0), far);
      vec3 st = mix(vec3(0.330, 0.285, 0.480), vec3(0.420, 0.365, 0.580), ck); float aa = fwidth(vR.y);
      float rug = smoothstep(4.3 + aa, 4.3 - aa, abs(vR.y)), trim = smoothstep(0.32 + aa, 0.32 - aa, abs(abs(vR.y) - 4.0));
      st = mix(st, mix(vec3(0.118, 0.044, 0.285), vec3(0.146, 0.056, 0.335), v), rug); st = mix(st, vec3(0.90, 0.56, 0.13), trim); c = mix(c, st, hall); }
    ro = mix(0.95, 0.72, hall);
    if (vR.w > 0.5) { float b = p.x / 1.0, w = fwidth(b), gap = smoothstep(0.08 + w, 0.08 - w, abs(fract(b) - 0.5)) * smoothstep(0.6, 0.2, w); c = mix(vec3(0.300, 0.160, 0.085), vec3(0.420, 0.235, 0.125), mix(0.5, pxh(vec2(floor(b + 0.5), 3.0)), smoothstep(0.6, 0.2, w)) * 0.7 + 0.3 * v) * (1.0 - 0.45 * gap); }
    // 路邊的線：一塊四公尺的積木，草原紅白、火山橘黑、城堡金白
    { float aa = fwidth(e), ln = smoothstep(0.30 + aa, 0.30 - aa, abs(e + 0.42)), sx = vR.x / 8.0, w = fwidth(sx);
      float st = mix(clamp((0.25 - abs(fract(sx) - 0.5)) / max(w, 1e-4) + 0.5, 0.0, 1.0), 0.5, smoothstep(0.3, 0.7, w));
      vec3 A = mix(mix(vec3(0.90, 0.20, 0.16), vec3(1.0, 0.46, 0.10), fire), vec3(0.95, 0.62, 0.14), hall), B = mix(vec3(0.95, 0.92, 0.84), vec3(1.0, 0.86, 0.52), fire);
      vec3 lc = mix(A, B, st); c = mix(c, lc, ln); gl += lc * ln * (0.10 + 0.16 * max(fire, hall)); }
    // 路肩
    { vec3 sh = mix(mix(vec3(0.085, 0.330, 0.060), vec3(0.185, 0.490, 0.085), v), mix(vec3(0.070, 0.058, 0.130), vec3(0.135, 0.112, 0.215), v) * 1.18, fire);
      sh = mix(sh, mix(vec3(0.250, 0.215, 0.390), vec3(0.300, 0.255, 0.440), v), hall);
      float aa = fwidth(e); c = mix(c, sh, smoothstep(-aa, aa, e - 0.02) * (1.0 - step(0.5, vR.w))); }`;

export function road(sim, lamps) {
  const { track: t, map, waves: land } = sim;
  const L = t.length;
  const drain = map.id === 'city' ? span(sim) : null; // 下水道
  const own = map.id === 'pixel' ? PIXEL_GLSL : map.id === 'snow' ? `${ICE_GLSL} ${SNOW_GLSL}\n#define ICE_L0 ${map.lake.u[0].toFixed(5)}\n#define ICE_L1 ${map.lake.u[1].toFixed(5)}\n#define ICE_C0 ${map.chute[0].toFixed(5)}\n#define ICE_C1 ${map.chute[1].toFixed(5)}\n#define ICE_T0 ${map.tunnel[0].toFixed(5)}\n#define ICE_T1 ${map.tunnel[1].toFixed(5)}\n` : map.fine ? MEADOW : '';
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: `road-${map.id}`,
    uniforms: map.id === 'snow' && { uAurora: U.uAurora },
    vertPars: 'attribute vec4 aR; attribute vec3 aL; varying vec4 vR; varying vec3 vL;',
    vert: 'vR = aR; vL = aL;',
    fragPars: `varying vec4 vR; varying vec3 vL; float gRo, gIn, gFine = 0.0; vec3 gGl; ${HASH} ${own} ${map.id === 'city' ? CAUSTIC : ''}`,
    color: /* glsl */ `{
      float n1 = texture2D(uNoise, vWPos.xz * 0.021).r;
      float n2 = texture2D(uNoise, vWPos.xz * 0.17).b;
      float e = abs(vR.y) - vR.z;
      const float uLen = ${L.toFixed(2)};
      float ro = 0.9; vec3 gl = vec3(0.0);
      ${ROAD[map.id]}
      // 起跑線
      float sl = min(vR.x, ${L.toFixed(2)} - vR.x);
      if (sl < 1.3 && e < 0.0) { float ck = mod(floor(vR.y / 0.65) + floor((vR.x + 1.3) / 0.65), 2.0); c = mix(vec3(0.02), vec3(0.92), ck); ro = 0.4; }
      gIn = clamp(-vR.w, 0.0, 1.0);
      ${map.id === 'city' ? /* glsl */ `
      float dx = vR.x - ${drain.p1.toFixed(2)};
      if (dx > ${(drain.s0 - drain.p1 - 9).toFixed(1)} && vR.x < ${(drain.q1 + 12).toFixed(1)}) {
        // 展望台的木地板一路鋪到盡頭；底下水道裡是濕亮的石地，燈光一段一段往前帶路
        float inn = step(${drain.s0.toFixed(2)}, vR.x) * smoothstep(${(drain.q1 + 11).toFixed(1)}, ${(drain.q1 - 2).toFixed(1)}, vR.x);
        vec2 sl = vec2(fract(vR.x / 4.0), fract(vR.y / 3.4));
        float jn = smoothstep(0.0, 0.05, min(min(sl.x, 1.0 - sl.x) * 4.0, min(sl.y, 1.0 - sl.y) * 3.4) - 0.02);
        vec3 slb = mix(vec3(0.165, 0.200, 0.190), vec3(0.300, 0.335, 0.310), n1 * 0.6 + n2 * 0.4) * (0.55 + 0.45 * jn);
        float pud = smoothstep(0.50, 0.60, texture2D(uNoise, vWPos.xz * 0.031 + 0.1).r);
        slb = mix(slb, slb * 0.5, pud);
        float ln = step(abs(e + 0.40), 0.12);
        slb = mix(slb, mix(vec3(0.72, 0.10, 0.05), vec3(0.90, 0.80, 0.62), step(0.5, fract(vR.x / 8.0))), ln);
        c = mix(c, slb, inn);
        ro = mix(ro, mix(0.55, 0.08, pud), inn);
        float ax = vR.x - uTime * 7.0 + abs(vR.y) * 0.8;
        float ch = smoothstep(0.0, 0.03, fract(ax / 9.0)) * smoothstep(0.15, 0.12, fract(ax / 9.0)) * smoothstep(2.3, 2.1, abs(vR.y));
        gl += inn * (vec3(1.00, 0.70, 0.26) * ch * (0.26 + 0.2 * n2) + slb * ln * 0.22 + vec3(0.012, 0.022, 0.020));
        gIn = max(gIn, inn);
      } else if (gIn > 0.0) {
        // 隧道裡的石板像鋪在水底：頭頂透下來的水光在路上慢慢晃
        float cw = caustic(vec2(vR.x, vR.y) * 0.30, uTime * 0.55) + 0.6 * caustic(vec2(vR.x, vR.y) * 0.17 + 5.0, uTime * 0.40);
        c = mix(c, c * vec3(0.62, 0.92, 1.0), gIn * 0.7);
        gl += gIn * (c * vec3(0.55, 1.25, 1.35) * 0.85 + vec3(0.15, 0.46, 0.48) * cw * (0.20 + 0.28 * exp(-vR.y * vR.y * 0.03))) * mix(0.8, 0.24, uNight);
      }` : map.under ? /* glsl */ `
      if (gIn > 0.0) {
        // 地底的路：深色石板，縫裡的苔只有一點點微光，看路靠兩邊的線
        float ts = vR.x - ${(map.under[0] * L).toFixed(2)};
        float deep = smoothstep(14.0, 34.0, ts) * smoothstep(${((map.under[1] - map.under[0]) * L - 34).toFixed(1)}, ${((map.under[1] - map.under[0]) * L - 62).toFixed(1)}, ts);
        vec2 sp = vec2(vR.x / 1.9, vR.y / 1.7 + 0.5 * mod(floor(vR.x / 1.9), 2.0)); vec2 sf = fract(sp);
        float sid = hash(dot(floor(sp), vec2(1.0, 57.0)));
        float gap = smoothstep(0.0, 0.10, min(min(sf.x, 1.0 - sf.x) * 1.9, min(sf.y, 1.0 - sf.y) * 1.7) - 0.02 - 0.07 * n2);
        vec3 stn = mix(vec3(0.085, 0.092, 0.165), vec3(0.200, 0.190, 0.320), sid * 0.6 + n1 * 0.4) * (0.8 + 0.4 * n2);
        float run = pow(0.5 + 0.5 * sin(vR.x * 0.13 - uTime * 3.0), 4.0);
        float line = step(abs(e + 0.42), 0.13);
        c = mix(c * 0.75, mix(stn * 0.52 + vec3(0.0, 0.02, 0.02), mix(stn, vec3(0.5, 0.9, 0.9), line), gap), deep);
        gl += deep * ((1.0 - gap) * vec3(0.04, 0.34, 0.34) * (0.04 + 0.20 * run) * step(e, 0.2) + line * vec3(0.10, 0.75, 0.80) * (0.35 + 0.65 * run));
        ro = mix(ro, 0.42, deep);
      }` : map.id === 'snow' || map.id === 'pixel' ? '' : 'c *= 1.0 - 0.4 * gIn;'}
      diffuseColor.rgb = c; gRo = ro; gGl = gl; }`,
    rough: 'roughnessFactor = gRo;',
    normal: map.fine && 'relief(gFine, 1.0)',
    emissive: 'totalEmissiveRadiance += gGl + diffuseColor.rgb * vL * max(smoothstep(0.1, 0.9, uNight), gIn);',
  });
  const group = new THREE.Group();
  const n = Math.round(L / 2);
  const per = 48;
  const a = {};
  const p0 = {};
  const p1 = {};
  for (let c = 0; c < n; c += per) {
    const pos = [];
    const nor = [];
    const R = [];
    const lit = [];
    const idx = [];
    let cols = 0;
    // 斷崖兩邊各補一排，中間不連起來
    const row = Array.from({ length: Math.min(per, n - c) + 1 }, (_, i) => ((c + i) / n) * L);
    const gap = t.cliff ? row.findIndex((s, i) => s < t.cliff && row[i + 1] > t.cliff) : -1;
    if (gap >= 0) row.splice(gap + 1, 0, t.cliff - 0.02, t.cliff + 0.02);
    const len = row.length - 1;
    for (let i = 0; i <= len; i++) {
      const s = row[i];
      t.at(s, 0, a);
      const w = a.w;
      const offs = [-w - 3.2, -w - 3.2, -w - 1.9, -w, -w * 0.5, 0, w * 0.5, w, w + 1.9, w + 3.2, w + 3.2];
      cols = offs.length;
      const id = t.idx(Math.round(s / t.step));
      const dark = map.tunnel ? smooth(map.tunnel[0] - 0.001, map.tunnel[0] + 0.003, s / L) * smooth(map.tunnel[1] + 0.001, map.tunnel[1] - 0.003, s / L) : 0;
      const deck = land.deck[id] * (1 - dark) - dark; // 正的是橋面，負的是隧道裡
      offs.forEach((o, k) => {
        t.at(s, o, a);
        t.at(Math.abs(s - t.cliff) < 1.6 && s > t.cliff ? s : s - 1.5, o, p0);
        t.at(Math.abs(s - t.cliff) < 1.6 && s < t.cliff ? s : s + 1.5, o, p1);
        const skirt = k === 0 || k === cols - 1;
        const y = a.y - (skirt ? 1.3 : 0);
        pos.push(a.x, y, a.z);
        const sl = (p1.y - p0.y) / 3;
        const bk = t.at(s, o - 1, p0).y - t.at(s, o + 1, p1).y; // 2·bank
        const gx = sl * a.tx + (bk / 2) * a.tz;
        const gz = sl * a.tz - (bk / 2) * a.tx;
        const l = 1 / Math.hypot(gx, 1, gz);
        nor.push(-gx * l, l, -gz * l);
        R.push(s, o, w, deck);
        lightAt(lamps, a.x, y, a.z, lit);
      });
      if (i === len) break;
      if (gap >= 0 && i === gap + 1) continue;
      for (let k = 0; k < cols - 1; k++) {
        const q = i * cols + k;
        idx.push(q, q + 1, q + cols, q + 1, q + cols + 1, q + cols);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(pos, 3)).setAttribute('normal', f32(nor, 3)).setAttribute('aR', f32(R, 4)).setAttribute('aL', f32(lit, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.castShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
  }
  return group;
}

/** 貼著路面的一塊布：加速帶、跳台都用它。u 由左到右、v 沿前進方向 */
export function patch(sim, s, off, w, l, { nu = 4, nv = 8, lift = 0.03, ramp = false } = {}) {
  const { track: t, waves: land } = sim;
  const pos = [];
  const uv = [];
  const idx = [];
  const a = {};
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      t.at(s + (j / nv - 0.5) * l * 0.998, off + (i / nu - 0.5) * w * (ramp ? 0.998 : 1), a);
      pos.push(a.x, (ramp ? land.height(a.x, a.z) : a.y) + lift, a.z);
      uv.push(i / nu, j / nv);
      if (i < nu && j < nv) {
        const q = j * (nu + 1) + i;
        idx.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', f32(pos, 3)).setAttribute('uv', f32(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ------------------------------------------------------------ 跳台：木板坡、工地坡、攤開的故事書 */
const arrow = (g, x, y, s) => {
  g.beginPath();
  for (const [px, py] of [[-1, 0.35], [0, -0.55], [1, 0.35], [1, 0.85], [0, -0.05], [-1, 0.85]]) g.lineTo(x + px * s, y + py * s);
  g.fill();
};
const RAMP = {
  forest(g, w, h) {
    for (let i = 0; i < 12; i++) {
      g.fillStyle = `hsl(${26 + (i % 3) * 3} 48% ${38 + ((i * 7) % 5) * 3}%)`;
      g.fillRect(0, (i * h) / 12, w, h / 12 - 5);
    }
    g.fillStyle = '#ffd45a';
    for (const y of [0.24, 0.5, 0.76]) arrow(g, w / 2, h * y, w * 0.17);
    g.fillStyle = '#e8402e';
    g.fillRect(0, 0, w, h * 0.035);
  },
  city(g, w, h) {
    // 紅白相間的祭典布、金色箭頭
    for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#fff4de' : '#d8331f'; g.fillRect((i * w) / 10, 0, w / 10 + 1, h); }
    g.fillStyle = '#8a4a26';
    g.fillRect(w * 0.2, 0, w * 0.6, h);
    for (let i = 0; i < 12; i++) { g.fillStyle = `hsl(${22 + (i % 3) * 3} 52% ${32 + ((i * 7) % 5) * 3}%)`; g.fillRect(w * 0.215, (i * h) / 12, w * 0.57, h / 12 - 5); }
    g.fillStyle = '#ffd45a';
    for (const y of [0.24, 0.5, 0.76]) arrow(g, w / 2, h * y, w * 0.17);
  },
  tale(g, w, h, font) {
    g.fillStyle = '#fff6df';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#e3cda0';
    g.fillRect(w / 2 - 5, 0, 10, h);
    g.fillStyle = '#d8436c';
    g.fillRect(0, 0, w, h * 0.03);
    g.fillRect(0, h * 0.97, w, h * 0.03);
    g.fillRect(0, 0, w * 0.03, h);
    g.fillRect(w * 0.97, 0, w * 0.03, h);
    g.fillStyle = '#6a4632';
    g.textAlign = 'center';
    g.font = `900 ${w * 0.062}px ${font}`;
    ['很久很久以前', '有六隻小動物', '開著小車車', '一路衝向天空'].forEach((s, i) => g.fillText(s, w * 0.265, h * (0.2 + i * 0.09)));
    g.fillStyle = '#ffb52e';
    for (const y of [0.62, 0.8]) arrow(g, w * 0.265, h * y, w * 0.1);
    // 右頁：彩虹和太陽
    ['#ff5a6a', '#ffb52e', '#ffe05a', '#7ed36a', '#5fb8f0', '#a884ee'].forEach((c, i) => {
      g.strokeStyle = c;
      g.lineWidth = w * 0.022;
      g.beginPath();
      g.arc(w * 0.735, h * 0.52, w * (0.18 - i * 0.021), Math.PI, 0);
      g.stroke();
    });
    g.fillStyle = '#ffc83d';
    g.beginPath();
    g.arc(w * 0.84, h * 0.2, w * 0.05, 0, 7);
    g.fill();
    g.fillStyle = '#ff6f9f';
    for (const y of [0.7, 0.86]) arrow(g, w * 0.735, h * y, w * 0.1);
  },
};
/** 竹編的斜板 */
RAMP.huadong = (g, w, h) => {
  const n = 15;
  for (let i = 0; i < n; i++) {
    const c = g.createLinearGradient((i * w) / n, 0, ((i + 1) * w) / n, 0);
    const k = (i * 5) % 4;
    c.addColorStop(0, `hsl(39 48% ${44 + k * 3}%)`);
    c.addColorStop(0.45, `hsl(43 62% ${66 + k * 2}%)`);
    c.addColorStop(1, `hsl(36 46% ${38 + k * 3}%)`);
    g.fillStyle = c;
    g.fillRect((i * w) / n, 0, w / n - 2, h);
    g.fillStyle = 'rgba(110,80,36,.55)';
    for (let y = ((i * 37) % 60) + 20; y < h; y += 118) g.fillRect((i * w) / n, y, w / n - 2, 5);
  }
  g.fillStyle = '#e2703a';
  for (const y of [0.02, 0.5, 0.955]) g.fillRect(0, h * y, w, h * 0.026);
  g.fillStyle = '#ffffff';
  for (const y of [0.24, 0.72]) arrow(g, w / 2, h * y, w * 0.17);
};
/** 彩繪木板：藍底、金邊、一朵一朵的蓮花 */
RAMP.egypt = (g, w, h) => {
  g.fillStyle = '#1f5fb4';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,20,60'},.07)`;
    g.fillRect((i * w) / 9, 0, w / 9 - 3, h);
  }
  g.fillStyle = '#f6c443';
  for (const x of [0, w * 0.94]) g.fillRect(x, 0, w * 0.06, h);
  for (const y of [0, 0.475, 0.96]) g.fillRect(0, h * y, w, h * 0.04);
  const lotus = (x, y, s, c) => {
    g.fillStyle = c;
    for (const a of [-1.05, -0.55, 0, 0.55, 1.05]) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.beginPath();
      g.ellipse(0, -s * 0.55, s * 0.17, s * 0.55, 0, 0, 7);
      g.fill();
      g.restore();
    }
  };
  for (const y of [0.17, 0.66]) for (const x of [0.17, 0.83]) { lotus(w * x, h * (y + 0.12), w * 0.11, '#ffd9a0'); lotus(w * x, h * (y + 0.12), w * 0.07, '#ff8f6a'); }
  g.fillStyle = '#fff6df';
  for (const y of [0.26, 0.74]) arrow(g, w / 2, h * y, w * 0.17);
};
/** 一片鐵皮：綠色舊招牌，邊上黃黑相間，鏽了幾塊 */
RAMP.ruins = (g, w, h) => {
  g.fillStyle = '#3f9a8c';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,30,40'},.10)`;
    g.fillRect((i * w) / 16, 0, w / 16, h);
  }
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = [((i * 197) % 100) / 100, ((i * 313) % 100) / 100, 0.02 + ((i * 7) % 5) * 0.012];
    g.fillStyle = `rgba(150,84,46,${0.35 + (i % 3) * 0.15})`;
    g.beginPath();
    g.ellipse(w * x, h * y, w * r * 1.6, w * r, i, 0, 7);
    g.fill();
  }
  for (const x of [0, w * 0.93]) {
    g.save();
    g.beginPath();
    g.rect(x, 0, w * 0.07, h);
    g.clip();
    g.fillStyle = '#ffcf3f';
    g.fillRect(x, 0, w * 0.07, h);
    g.fillStyle = '#2d2a3a';
    for (let y = -60; y < h; y += 92) { g.beginPath(); g.moveTo(x, y + 46); g.lineTo(x + w * 0.07, y); g.lineTo(x + w * 0.07, y + 46); g.lineTo(x, y + 92); g.fill(); }
    g.restore();
  }
  g.fillStyle = '#fff3d0';
  for (const y of [0.26, 0.74]) arrow(g, w / 2, h * y, w * 0.18);
};
/** 雪跳台：壓得硬硬的藍白雪面，紅邊，畫著大箭頭 */
RAMP.snow = (g, w, h) => {
  g.fillStyle = '#dfeafa';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 34; i++) {
    g.fillStyle = i % 2 ? 'rgba(120,150,214,.20)' : 'rgba(255,255,255,.35)';
    g.fillRect((i * w) / 34, 0, w / 34, h);
  }
  g.fillStyle = '#d8323a';
  for (const x of [0, w * 0.93]) g.fillRect(x, 0, w * 0.07, h);
  g.fillRect(0, 0, w, h * 0.035);
  g.fillStyle = '#e0404a';
  for (const y of [0.26, 0.74]) arrow(g, w / 2, h * y, w * 0.18);
};
RAMP.pixel = (g, w, h) => {
  const k = w / 16;
  for (let y = 0; y * k < h; y++) for (let x = 0; x < 16; x++) {
    const e = x < 1 || x > 14 || y < 1;
    g.fillStyle = e ? '#fff0c8' : ['#ffb03a', '#f8a432', '#ffb84a'][(x * 7 + y * 13 + ((x * y) % 5)) % 3];
    g.fillRect(x * k, y * k, k + 1, k + 1);
  }
  g.fillStyle = '#fff6dc';
  for (const y0 of [5, 15]) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.fillRect((7.5 + s * (i + 0.5) - 0.0) * k, (y0 + i) * k, k, k * 2); // 往前的箭頭
};
const RAMP_SIDE = { pixel: '#c9762e', snow: '#b9cdf0', ruins: '#e0a82e', egypt: '#c8923a', huadong: '#a97f3c', forest: '#7a4c2c', city: '#b3261a', tale: '#d8436c' };

export function ramps(sim) {
  const { map, waves: land, track: t } = sim;
  const group = new THREE.Group();
  const tex = canvasTexture(512, 768, () => {});
  const draw = (font) => {
    const c = tex.image;
    RAMP[map.id](c.getContext('2d'), c.width, c.height, font);
    tex.needsUpdate = true;
  };
  draw('sans-serif');
  const top = patchMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.22 }), { key: 'ramp' });
  const sides = [];
  for (const r of land.ramps) {
    const m = new THREE.Mesh(patch(sim, r.s, r.off, r.w, r.l, { nu: 14, nv: 12, ramp: true }), top);
    m.receiveShadow = m.castShadow = true;
    group.add(m);
    // 後方與兩側的立面
    const pos = [];
    const a = {};
    const quad = (p, q) => {
      const y = (v) => t.at(v[0], v[1], a) && [a.x, land.height(a.x, a.z) + 0.03, a.z, a.y - 0.3];
      const A = y(p);
      const B = y(q);
      pos.push(A[0], A[1], A[2], B[0], B[1], B[2], A[0], A[3], A[2], B[0], B[1], B[2], B[0], B[3], B[2], A[0], A[3], A[2]);
    };
    const end = r.s + r.l * 0.499;
    for (let i = 0; i < 14; i++) quad([end, r.off + (i / 14 - 0.5) * r.w * 0.998], [end, r.off + ((i + 1) / 14 - 0.5) * r.w * 0.998]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(pos, 3));
    g.computeVertexNormals();
    sides.push(paint(g, RAMP_SIDE[map.id], { rough: 0.7 }));
  }
  if (sides.length) {
    const back = new THREE.Mesh(mergeGeometries(sides), solidMaterial(true));
    back.receiveShadow = true;
    group.add(back);
  }
  group.userData.draw = draw;
  return group;
}

/** 加速帶：會往前跑的箭頭 */
export function pads(sim) {
  const col = { pixel: ['#1f9fe8', '#a8e6ff'], forest: ['#ffb52e', '#fff2a8'], city: ['#e23a18', '#ffbf58'], tale: ['#ff6fae', '#fff07a'], huadong: ['#ff8a2e', '#fff2a8'], egypt: ['#12b5c9', '#fff2a8'], ruins: ['#ffb02e', '#fff2a8'], snow: ['#ff7a2e', '#fff0b0'] }[sim.map.id];
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...U, uA: { value: new THREE.Color(col[0]) }, uB: { value: new THREE.Color(col[1]) } },
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main() { vU = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vU; varying vec3 vW; uniform vec3 uA, uB; uniform float uTime, uNight;
      void main() {
        float x = abs(vU.x - 0.5) * 2.0;
        float k = fract(vU.y * 3.0 + x * 0.75 - uTime * 2.2);
        float ch = smoothstep(0.0, 0.06, k) * smoothstep(0.56, 0.48, k);
        float ed = smoothstep(0.90, 0.94, x) * smoothstep(1.0, 0.985, x);
        float fr = smoothstep(0.0, 0.03, vU.y) * smoothstep(1.0, 0.97, vU.y);
        vec3 c = mix(uA, uB, ch * (0.5 + 0.5 * vU.y));
        float a = (0.42 + ch * 0.55 + ed) * fr * smoothstep(1.0, 0.98, x);
        float d = length(vW - cameraPosition);
        gl_FragColor = vec4(c * (1.15 + 0.9 * ch + 0.5 * uNight), min(a, 1.0) * smoothstep(260.0, 160.0, d));
      }`,
  });
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -2;
  mat.polygonOffsetUnits = -2;
  const group = new THREE.Group();
  for (const p of sim.pads) {
    const m = new THREE.Mesh(patch(sim, p.s, p.off, p.w * 2, p.l + 1.4, { nu: 6, nv: 6, lift: 0.045 }), mat);
    m.renderOrder = 4;
    group.add(m);
  }
  return group;
}

/* ------------------------------------------------------------ 地形 */
const TERRAIN = {
  forest: /* glsl */ `
    // 森林的地：靠路邊是草和三葉草，往林子裡變成青苔、深色的腐葉土和一層落葉；楓葉坡那一帶鋪滿紅葉
    float dist = length(vWPos - cameraPosition), near = smoothstep(80.0, 14.0, dist);
    vec3 wn = vNormalW(); vec2 rq = wn.x > wn.z ? vWPos.zy : vWPos.xy; vec2 gp = up < 0.66 ? rq * 1.2 : vWPos.xz;
    float n3 = texture2D(uNoise, vWPos.xz * 0.55).b, n4 = texture2D(uNoise, vWPos.xz * 0.0085 + 0.2).r, gs = texture2D(uFine, gp * 0.25, 0.8).r;
    vec3 c = MEADOW(gp, n1, n2) * vec3(0.90, 0.98, 0.84);
    gFine = gs * 0.012 * near * step(0.66, up);
    // 青苔：軟軟的一團一團
    vec3 moss = mix(vec3(0.085, 0.170, 0.030), vec3(0.300, 0.440, 0.095), n2 * 0.7 + 0.3 * n3) * (0.58 + 0.62 * n3);
    float mk = smoothstep(0.40, 0.58, n4 * 0.55 + n1 * 0.45); c = mix(c, moss, mk * 0.72);
    // 落葉：大片的腐葉土，上面一片疊一片
    float red = smoothstep(150.0, 96.0, length(vWPos.xz - vec2(74.0, -168.0))), lf = texture2D(uFine, gp * 0.34).a, lf2 = texture2D(uFine, gp * 0.15 + 0.37).a;
    float wood = smoothstep(2.5, 11.0, vT.y + (n2 - 0.5) * 7.0) * smoothstep(0.34, 0.56, n1 * 0.55 + n3 * 0.25 + n4 * 0.25 + red * 0.16);
    vec3 dead = mix(vec3(0.130, 0.078, 0.036), mix(vec3(0.430, 0.285, 0.110), vec3(0.720, 0.270, 0.060), red), smoothstep(0.12, 0.88, lf * 0.62 + lf2 * 0.38));
    dead = mix(dead, mix(vec3(0.50, 0.42, 0.11), vec3(0.88, 0.50, 0.08), red), smoothstep(0.62, 0.84, lf2) * 0.55);
    c = mix(c, dead * (0.70 + 0.50 * n2), wood * 0.86); gFine = mix(gFine, lf * 0.020 * near, wood);
    // 三葉草和小白花：一叢一叢
    { float pw = length(fwidth(gp)) * 1.6; vec2 k = gp / 0.34, ki = floor(k), kf = fract(k) - 0.5; float r = hash(dot(ki, vec2(1.0, 73.0))); kf += 0.30 * (vec2(hash(r * 57.0), hash(r * 113.0)) - 0.5);
      float a = atan(kf.y, kf.x) + r * 6.0, cl = smoothstep(0.06, -0.06, length(kf) - 0.30 * (0.62 + 0.38 * abs(cos(a * 1.5)))) * step(r, 0.62) * smoothstep(0.52, 0.66, texture2D(uNoise, vWPos.xz * 0.043 + 0.6).r) * smoothstep(0.30, 0.09, pw) * (1.0 - wood);
      c = mix(c, mix(vec3(0.16, 0.34, 0.07), vec3(0.36, 0.56, 0.17), hash(r * 31.0)) * (0.80 + 0.5 * length(kf)), cl * 0.85); }
    // 山坡：一層一層的岩石，凹處長青苔
    float r1 = texture2D(uFine, rq * 0.19).g, r2 = texture2D(uFine, rq * 0.055 + 0.3).g;
    vec3 rock = mix(vec3(0.165, 0.158, 0.150), vec3(0.480, 0.455, 0.410), r2) * (0.52 + 0.90 * r1);
    rock = mix(rock, vec3(0.140, 0.230, 0.060) * (0.6 + 0.9 * r1), smoothstep(0.44, 0.62, n2 * 0.6 + n3 * 0.4) * 0.72);
    float bare = smoothstep(0.84, 0.64, up + (n2 - 0.5) * 0.20); c = mix(c, rock, bare); gFine = mix(gFine, r1 * 0.05 * near, bare);
    // 溪邊的泥和小石頭
    float pb = texture2D(uNoise, vWPos.xz * 0.9).b;
    c = mix(mix(vec3(0.26, 0.20, 0.13), vec3(0.58, 0.52, 0.42), smoothstep(0.42, 0.70, pb)) * (0.8 + 0.3 * n3), c, smoothstep(0.0, 2.6, vT.x + (n2 - 0.5) * 2.0));
    c *= 0.80 + 0.20 * smoothstep(0.0, 3.0, vT.y);`,
  tale: /* glsl */ `
    float hill = sin(vWPos.x * 0.11 + n1 * 3.0) * sin(vWPos.z * 0.10 + n1 * 2.0);
    vec3 c = mix(vec3(0.075, 0.27, 0.17), vec3(0.22, 0.44, 0.17), smoothstep(-0.5, 0.6, hill) * 0.75 + n2 * 0.25);
    c = mix(c, vec3(0.40, 0.20, 0.42), smoothstep(0.58, 0.72, texture2D(uNoise, vWPos.xz * 0.0085 + 0.2).r) * 0.75);
    // 滿地小花
    vec2 fc = floor(vWPos.xz / 0.9); vec2 fq = fract(vWPos.xz / 0.9) - 0.5;
    float r = hash(dot(fc, vec2(1.0, 73.0)));
    fq += 0.28 * vec2(hash(r * 91.0) - 0.5, hash(r * 37.0) - 0.5);
    float an = atan(fq.y, fq.x), rr = length(fq) / (0.115 + 0.04 * cos(an * 5.0));
    vec3 fcol = r < 0.05 ? vec3(1.0, 0.95, 0.96) : r < 0.10 ? vec3(1.0, 0.45, 0.62) : vec3(1.0, 0.80, 0.25);
    float far = smoothstep(75.0, 30.0, length(vWPos - cameraPosition));
    c = mix(c, mix(fcol, vec3(1.0, 0.78, 0.15), smoothstep(0.42, 0.32, rr)), step(r, 0.15) * smoothstep(1.0, 0.85, rr) * far);
    c = mix(vec3(0.60, 0.44, 0.36) * (0.85 + 0.2 * n2), c, smoothstep(0.3, 2.6, vT.x + (n2 - 0.5)));
    vec3 cliff = mix(vec3(0.42, 0.24, 0.24), vec3(0.58, 0.38, 0.33), fract(vWPos.y * 0.4));
    c = mix(cliff, c, smoothstep(0.55, 0.78, up));`,
};

TERRAIN.city = /* glsl */ `
    // 神社的地：林子裡是青苔和草，路邊、廣場是掃得乾乾淨淨的細砂，靠近水邊是石頭
    float near = smoothstep(80.0, 14.0, length(vWPos - cameraPosition));
    float n3 = texture2D(uNoise, vWPos.xz * 0.55).b, n4 = texture2D(uNoise, vWPos.xz * 0.0085 + 0.2).r, gs = texture2D(uFine, vWPos.xz * 0.25, 0.8).r;
    vec3 wn = vNormalW(); vec2 rq = wn.x > wn.z ? vWPos.zy : vWPos.xy;
    vec3 c = MEADOW(up < 0.66 ? rq * 1.2 : vWPos.xz, n1, n2) * vec3(0.82, 0.94, 0.90);
    vec3 moss = mix(vec3(0.060, 0.150, 0.045), vec3(0.155, 0.300, 0.085), n2) * (0.70 + 0.55 * n3);
    c = mix(c, moss, smoothstep(0.42, 0.60, n4 * 0.6 + n1 * 0.4) * 0.8);
    gFine = gs * 0.010 * near * step(0.66, up);
    vec2 P0 = vec2(99.0, -40.0), P1 = vec2(57.0, -27.0), P2 = vec2(212.0, 196.0);
    float yard = min(min(length(vWPos.xz - P0) - 19.0, length(vWPos.xz - P1) - 22.0), length((vWPos.xz - P2) * vec2(0.8, 1.0)) - 30.0);
    yard = min(yard, vT.y - 6.4); // vT.y：離路多遠
    float sm = smoothstep(1.4, -1.0, yard + (n2 - 0.5) * 3.4 + (n3 - 0.5) * 1.6) * step(0.66, up);
    float ag = texture2D(uNoise, vWPos.xz * 2.1 + 0.37).b, rake = texture2D(uFine, vWPos.xz * vec2(0.07, 0.42)).b;
    vec3 sand = mix(vec3(0.300, 0.248, 0.196), vec3(0.430, 0.365, 0.290), n1 * 0.4 + n2 * 0.6) * (0.76 + 0.30 * n3 + 0.20 * ag * near) * (0.86 + 0.26 * rake);
    c = mix(c, sand, sm * 0.94); gFine = mix(gFine, ag * 0.006 * near, sm);
    vec3 rock = mix(vec3(0.20, 0.195, 0.215), vec3(0.46, 0.44, 0.45), texture2D(uFine, rq * 0.19).g) * (0.8 + 0.3 * n2);
    c = mix(rock, c, smoothstep(0.55, 0.78, up + (n2 - 0.5) * 0.2));
    c = mix(mix(vec3(0.30, 0.285, 0.28), vec3(0.50, 0.475, 0.45), n3), c, smoothstep(0.0, 2.2, vT.x + (n2 - 0.5) * 1.6));`;

TERRAIN.huadong = /* glsl */ `
    float h = vWPos.y;
    float near = smoothstep(80.0, 14.0, length(vWPos - cameraPosition));
    float n3 = texture2D(uNoise, vWPos.xz * 0.55).b, gs = texture2D(uFine, vWPos.xz * 0.25, 0.8).r;
    // 太陡的坡改用側面的座標貼草，才不會被拉成一條一條
    vec3 wn = vNormalW(); vec2 rq = wn.x > wn.z ? vWPos.zy : vWPos.xy;
    vec2 gp = up < 0.66 ? rq * 1.2 : vWPos.xz;
    vec3 c = MEADOW(gp, n1, n2);
    gFine = gs * 0.010 * near * step(0.66, up);
    // 田：田埂是土色，長著短短的草；田裡是濕潤的深土，一塊一塊的土塊
    float clod = texture2D(uNoise, vWPos.xz * 0.34).g;
    vec3 soil = mix(vec3(0.235, 0.160, 0.085), vec3(0.440, 0.318, 0.180), n2) * (0.62 + 0.62 * n3) * (1.0 - 0.45 * clod);
    soil = mix(soil, c, smoothstep(0.50, 0.62, n2 * 0.6 + n3 * 0.45) * 0.8);
    c = mix(c, soil, step(vT.x, -0.5) * smoothstep(3.6, 4.8, vT.y) * smoothstep(16.5, 14.0, h));
    // 遠看的金針花海：一點一點的橘黃
    float li = clamp(vT.x, 0.0, 1.0);
    vec2 fc = floor(vWPos.xz / 0.62), fq = fract(vWPos.xz / 0.62) - 0.5; float fr = hash(dot(fc, vec2(1.0, 73.0)));
    fq += 0.36 * vec2(hash(fr * 91.0) - 0.5, hash(fr * 37.0) - 0.5);
    float fa = atan(fq.y, fq.x) + fr * 6.0, pts = smoothstep(1.0, 0.8, length(fq) / (0.20 + 0.06 * cos(fa * 6.0))) * step(fr, 0.62), mid = texture2D(uNoise, vWPos.xz * 0.052 + 0.3).r;
    float nearK = smoothstep(90.0, 30.0, length(vWPos - cameraPosition));
    float fl = mix(0.50, pts, nearK) * smoothstep(0.12, 0.55, li + (mid - 0.5) * 0.5);
    c = mix(c, mix(vec3(0.95, 0.38, 0.02), vec3(1.0, 0.66, 0.08), n2) * (0.82 + 0.3 * cos(fa * 6.0) * nearK), fl * 0.86);
    // 山壁：一層一層的岩石
    float r1 = texture2D(uFine, rq * 0.19).g, r2 = texture2D(uFine, rq * 0.055 + 0.3).g;
    vec3 rock = mix(vec3(0.27, 0.235, 0.195), vec3(0.54, 0.49, 0.415), r2);
    rock = mix(rock, mix(vec3(0.25, 0.275, 0.305), vec3(0.62, 0.635, 0.64), r2), smoothstep(-40.0, 0.0, vWPos.x) * smoothstep(-70.0, -110.0, vWPos.z)); // 太魯閣這一帶是大理石
    rock *= 0.55 + 0.9 * r1;
    float gr = smoothstep(0.52, 0.68, up + (n2 - 0.5) * 0.30 + (n1 - 0.46) * 0.5 + (r1 - 0.5) * 0.08);
    c = mix(rock, c, gr);
    gFine = mix(r1 * 0.12 * near, gFine, gr);
    // 沙灘：風吹出來的細紋、碎貝殼，越靠水越深
    float rip = texture2D(uFine, vec2(vWPos.x * 0.34 + n2 * 0.5, vWPos.z * 0.045)).b;
    vec3 sand = mix(vec3(0.70, 0.575, 0.385), vec3(0.88, 0.775, 0.575), n2 * 0.5 + n1 * 0.5) * (0.78 + 0.24 * rip + 0.20 * n3);
    sand = mix(sand, vec3(0.97, 0.94, 0.88), smoothstep(0.70, 0.80, texture2D(uNoise, vWPos.xz * 1.3).b) * near * 0.6);
    sand = mix(sand * 0.60, sand, smoothstep(0.1, 1.1, h));
    c = mix(sand, c, smoothstep(2.0, 4.2, h + (n1 - 0.5) * 2.2 + (gs - 0.4) * 0.8));
    c *= 0.78 + 0.22 * smoothstep(0.0, 3.0, vT.y);`;

TERRAIN.egypt = /* glsl */ `
    float h = vWPos.y;
    vec3 toC = vWPos - cameraPosition; float dist = length(toC);
    float near = smoothstep(70.0, 10.0, dist), mid = smoothstep(260.0, 60.0, dist);
    float n3 = texture2D(uNoise, vWPos.xz * 0.55).b, n4 = texture2D(uNoise, vWPos.xz * 0.006 + 0.3).r;
    // 風吹出來的細紋：順著風一道一道，粗細不一；遠了就淡掉，才不會閃
    vec2 wp = mat2(0.80, 0.60, -0.60, 0.80) * vWPos.xz; wp.x += (n2 - 0.5) * 2.2 + (n1 - 0.5) * 9.0;
    float r1 = texture2D(uFine, vec2(wp.x * 0.30, wp.y * 0.030)).b, r2 = texture2D(uFine, vec2(wp.x * 0.085, wp.y * 0.011) + 0.4).b;
    float rip = mix(0.5, r1, near) * 0.55 + mix(0.5, r2, mid) * 0.45;
    vec3 c = mix(vec3(0.545, 0.320, 0.118), vec3(0.790, 0.530, 0.235), n1 * 0.55 + n4 * 0.55);
    c *= 0.62 + 0.74 * rip;
    c *= 0.90 + 0.22 * n3 * near;
    gFine = (r1 * 0.022 + r2 * 0.03) * near;
    // 沙粒裡偶爾亮一下的碎石
    c = mix(c, vec3(0.95, 0.86, 0.68), smoothstep(0.72, 0.80, texture2D(uNoise, vWPos.xz * 1.35).b) * near * 0.55);
    // 白沙漠：地上鋪著一片一片白堊碎屑
    float wh = smoothstep(1.12, 0.72, length((vWPos.xz - vec2(66.0, -88.0)) / vec2(104.0, 142.0)) + (n1 - 0.5) * 0.42);
    vec3 chalk = mix(vec3(0.74, 0.665, 0.545), vec3(0.95, 0.915, 0.835), n2 * 0.45 + n4 * 0.4 + 0.25 * rip) * (0.80 + 0.30 * n3);
    c = mix(c, chalk, wh * smoothstep(0.30, 0.56, n1 * 0.55 + n2 * 0.35 + 0.16 * n3 + wh * 0.22));
    // 城鎮和神殿附近：踩得硬硬的土
    float town = max(smoothstep(66.0, 22.0, abs(vWPos.z - 206.0)) * smoothstep(-150.0, -96.0, vWPos.x) * smoothstep(262.0, 214.0, vWPos.x), smoothstep(46.0, 18.0, abs(vWPos.x - 281.0)) * smoothstep(8.0, 40.0, vWPos.z));
    vec3 pack = mix(vec3(0.50, 0.345, 0.200), vec3(0.68, 0.500, 0.305), n2 * 0.6 + n1 * 0.4) * (0.74 + 0.36 * n3);
    c = mix(c, pack, town * 0.85);
    // 水邊：綠油油的草地和菜田，再往外就是沙漠，界線很清楚
    float edge = vT.x + (n2 - 0.5) * 9.0 + (n1 - 0.5) * 16.0;
    float gr = smoothstep(27.0, 19.0, edge);
    float g1 = texture2D(uFine, vWPos.xz * 0.25, 0.5).r, g2 = texture2D(uFine, mat2(0.8, 0.6, -0.6, 0.8) * vWPos.xz * 0.14).r;
    vec3 grass = mix(vec3(0.135, 0.285, 0.062), vec3(0.370, 0.520, 0.135), clamp(n1 * 0.7 + n2 * 0.5 - 0.05, 0.0, 1.0)) * mix(1.0, 0.42 + 1.42 * g1, 0.2 + 0.7 * near) * (0.64 + 0.88 * g2);
    c = mix(c, grass, gr);
    gFine = mix(gFine, g1 * 0.010 * near, gr);
    c = mix(mix(vec3(0.27, 0.175, 0.095), vec3(0.42, 0.290, 0.165), n2) * (0.8 + 0.3 * n3), c, smoothstep(0.2, 3.4, vT.x + (n2 - 0.5) * 1.6)); // 河泥
    // 太陡的地方露出岩層
    vec3 wn = vNormalW(); vec2 rq = wn.x > wn.z ? vWPos.zy : vWPos.xy;
    float k1 = texture2D(uFine, rq * 0.16).g, k2 = texture2D(uFine, rq * vec2(0.03, 0.12) + 0.3).g;
    vec3 rock = mix(vec3(0.46, 0.31, 0.175), vec3(0.78, 0.585, 0.365), k2) * (0.55 + 0.85 * k1);
    c = mix(rock, c, smoothstep(0.56, 0.74, up + (n2 - 0.5) * 0.14));
    c *= 0.80 + 0.20 * smoothstep(0.0, 3.0, vT.y);`;

TERRAIN.ruins = /* glsl */ `
    // 被草吃掉一半的城市地面：裂開的人行道、柏油、苔蘚，越遠離路越荒
    float dist = length(vWPos - cameraPosition), near = smoothstep(70.0, 10.0, dist);
    float n3 = texture2D(uNoise, vWPos.xz * 0.55).b, n4 = texture2D(uNoise, vWPos.xz * 0.0085 + 0.2).r, gs = texture2D(uFine, vWPos.xz * 0.25, 0.8).r;
    vec3 wn = vNormalW(); vec2 rq = wn.x > wn.z ? vWPos.zy : vWPos.xy;
    vec3 grass = MEADOW(up < 0.66 ? rq * 1.2 : vWPos.xz, n1, n2); grass = mix(vec3(dot(grass, vec3(0.3, 0.6, 0.1))), grass, 0.34) * mix(vec3(0.92, 0.86, 0.66), vec3(0.62, 0.66, 0.58), n2); // 枯掉的草
    // 石板：邊緣被草侵蝕，一塊一塊高低不同的亮度
    vec2 sp = vWPos.xz / 2.3 + (n1 - 0.5) * 0.35, sf = fract(sp); float id = hash(dot(floor(sp), vec2(1.0, 57.0)));
    float jn = min(min(sf.x, 1.0 - sf.x), min(sf.y, 1.0 - sf.y));
    vec3 slab = mix(vec3(0.275, 0.262, 0.320), vec3(0.450, 0.430, 0.475), id * 0.6 + n2 * 0.4) * (0.70 + 0.44 * texture2D(uFine, vWPos.xz * 0.3).g + 0.16 * n3);
    float cr = smoothstep(0.016, 0.004, abs(texture2D(uNoise, vWPos.xz * 0.061 + 0.1).r - 0.5)) * near;
    slab *= 1.0 - 0.6 * cr;
    float eat = smoothstep(0.03, 0.10, jn + (n3 - 0.5) * 0.10) * step(0.16, id) * smoothstep(0.60, 0.44, n4 * 0.55 + n1 * 0.35 + 0.14 * n2 + 0.10 * smoothstep(18.0, 60.0, vT.y)) * step(0.66, up);
    vec3 c = mix(grass, slab, eat);
    gFine = mix(gs * 0.010, n3 * 0.006 + 0.014 * smoothstep(0.03, 0.10, jn), eat) * near;
    // 翻開來的土
    c = mix(c, mix(vec3(0.190, 0.140, 0.125), vec3(0.345, 0.262, 0.215), n2) * (0.72 + 0.5 * n3), smoothstep(0.60, 0.74, n1 * 0.6 + n3 * 0.35) * 0.75 * (1.0 - eat));
    vec3 rock = mix(vec3(0.24, 0.20, 0.20), vec3(0.44, 0.38, 0.36), texture2D(uFine, rq * 0.19).g);
    c = mix(rock, c, smoothstep(0.50, 0.68, up + (n2 - 0.5) * 0.2));
    c *= 0.78 + 0.22 * smoothstep(0.0, 3.0, vT.y);`;

TERRAIN.snow = /* glsl */ `
    float n3 = texture2D(uNoise, vWPos.xz * 0.55).b, near = smoothstep(70.0, 10.0, length(vWPos - cameraPosition));
    vec3 c = SNOW(vWPos.xz, n1, n2, gFine);
    // 背風面偏藍；很陡的地方露出一點岩石，岩石上還卡著雪
    c = mix(c, c * vec3(0.72, 0.81, 1.0), smoothstep(0.90, 0.55, up) * 0.65);
    vec3 wn = vNormalW(); vec2 rq = wn.x > wn.z ? vWPos.zy : vWPos.xy;
    float rk = texture2D(uFine, rq * 0.105).g;
    vec3 rock = mix(vec3(0.150, 0.175, 0.270), vec3(0.370, 0.410, 0.540), rk);
    float bare = smoothstep(0.60, 0.44, up + (n2 - 0.5) * 0.28 + (rk - 0.5) * 0.25);
    c = mix(c, rock, bare); gFine = mix(gFine, rk * 0.06 * near, bare);`;

export function terrain(sim, ws, lamps, cell) {
  const { map, waves: land } = sim;
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
    key: `terrain-${map.id}`,
    vertPars: 'attribute vec2 aT; attribute vec3 aL; varying vec2 vT; varying vec3 vL;',
    vert: 'vT = aT; vL = aL;',
    fragPars: `varying vec2 vT; varying vec3 vL; float gFine = 0.0; ${HASH} ${map.id === 'snow' ? SNOW_GLSL : map.fine ? MEADOW : ''}`,
    color: /* glsl */ `{
      float up = normalize(vNormalW()).y;
      float n1 = texture2D(uNoise, vWPos.xz * 0.013).r;
      float n2 = texture2D(uNoise, vWPos.xz * 0.12).b;
      ${mouths(sim).map(([x, z, tx, tz, l, w]) => `{ vec2 q = vWPos.xz - vec2(${x.toFixed(2)}, ${z.toFixed(2)}); if (${w ? `abs(dot(q, vec2(${tx.toFixed(4)}, ${tz.toFixed(4)}))) < ${l.toFixed(2)} && abs(dot(q, vec2(${(-tz).toFixed(4)}, ${tx.toFixed(4)}))) < ${w.toFixed(2)}` : `dot(q, q) < ${(l * l).toFixed(2)}`}) discard; }`).join('\n      ')}
      ${TERRAIN[map.id]}
      diffuseColor.rgb = c; }`,
    normal: map.fine && 'relief(gFine, 1.0)',
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vL * smoothstep(0.1, 0.9, uNight);',
  });
  const inner = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh) => {
    inner(sh);
    sh.fragmentShader = sh.fragmentShader.replace('varying vec2 vT;', 'varying vec2 vT; vec3 vNormalW() { return abs(cross(dFdx(vWPos), dFdy(vWPos))); }');
  };
  const n = Math.round(LAND_SIZE / cell);
  const c = LAND_SIZE / n;
  const N = n + 1;
  const h = new Float32Array(N * N);
  const lit = [];
  const aT = new Float32Array(N * N * 2);
  const o = {};
  const G = {};
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = i * c - HALF;
      const z = j * c - HALF;
      const k = j * N + i;
      land.road(x, z, o);
      const e = o.under ? 30 : o.dist - o.w;
      // 路面下的地形壓低，免得從路面冒出來；橋下維持原樣
      h[k] = land.terrain(x, z) - (o.deck < 0.5 ? 0.9 * smooth(3.4, 0.8, e) + 0.06 : 0);
      // 橋頭橋尾：橋面離地不到一公尺，地形格子又粗，不壓低就會從路面冒出來
      if (o.deck > 0.01 && e < 3.6 + c * 1.5) h[k] = Math.min(h[k], o.y - 0.9 - 0.4 * o.deck);
      // 往地下挖的路段：引道兩側多挖一點，缺口由 lids 補上，斜面才不會跑進車道
      if (o.bore > 0.02 && e < 3.6 + c * 1.5) h[k] = Math.min(h[k], lerp(h[k], o.y - 1, o.bore));
      // 峽谷裡面（路、溪、石壁）另外有細緻的模型，粗格子的地形整片壓到底下
      const gg = land.gorgeAt(o, x, z, G);
      if (gg.k > 0.02 && e < gg.e0 + 3 + c * 1.45) h[k] = Math.min(h[k], lerp(h[k], (gg.left ? gg.bed : o.y) - 4, Math.min(1, gg.k * 8)));
      aT[k * 2] = map.coast ? (cropAt(x, z) ? -1 : lilyAt(x, z)) : ws.length ? Math.min(shore(ws, x, z), 60) : 60;
      aT[k * 2 + 1] = e;
      lightAt(lamps, x, h[k], z, lit);
    }
  const group = new THREE.Group();
  const B = 6;
  for (let bj = 0; bj < B; bj++)
    for (let bi = 0; bi < B; bi++) {
      const [i0, i1] = [Math.floor((bi * n) / B), Math.floor(((bi + 1) * n) / B)];
      const [j0, j1] = [Math.floor((bj * n) / B), Math.floor(((bj + 1) * n) / B)];
      const pos = [];
      const nor = [];
      const T = [];
      const l = [];
      const idx = [];
      const W = i1 - i0 + 1;
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const k = j * N + i;
          pos.push(i * c - HALF, h[k], j * c - HALF);
          const gx = (h[j * N + Math.min(i + 1, n)] - h[j * N + Math.max(i - 1, 0)]) / (2 * c);
          const gz = (h[Math.min(j + 1, n) * N + i] - h[Math.max(j - 1, 0) * N + i]) / (2 * c);
          const q = 1 / Math.hypot(gx, 1, gz);
          nor.push(-gx * q, q, -gz * q);
          T.push(aT[k * 2], aT[k * 2 + 1]);
          l.push(lit[k * 3], lit[k * 3 + 1], lit[k * 3 + 2]);
          if (i < i1 && j < j1) {
            const v = (j - j0) * W + (i - i0);
            idx.push(v, v + W, v + 1, v + 1, v + W, v + W + 1);
          }
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', f32(pos, 3)).setAttribute('normal', f32(nor, 3)).setAttribute('aT', f32(T, 2)).setAttribute('aL', f32(l, 3));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = m.castShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  for (const g of lids(sim, c)) {
    const p = g.attributes.position;
    const T = [];
    const l = [];
    for (let i = 0; i < p.count; i++) {
      T.push(map.coast ? 0 : 60, 4);
      lightAt(lamps, p.getX(i), p.getY(i), p.getZ(i), l);
    }
    g.setAttribute('aT', f32(T, 2)).setAttribute('aL', f32(l, 3));
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = m.castShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
  }
  // 地圖外圍往外延伸到遠方
  const ring = [];
  for (let i = 0; i < n; i++) ring.push([i, 0]);
  for (let j = 0; j < n; j++) ring.push([n, j]);
  for (let i = n; i > 0; i--) ring.push([i, n]);
  for (let j = n; j > 0; j--) ring.push([0, j]);
  const pos = [];
  const T = [];
  const l = [];
  const idx = [];
  const M = ring.length;
  // 雪國：四周一圈雪山。一排一排的環，越往外越高再降下來；山頭是一座一座的尖錐，往下分出稜線
  const peaks = map.id === 'snow' ? [1, 1.05, 1.11, 1.18, 1.25, 1.32, 1.39, 1.46, 1.54, 1.62, 1.72, 1.86, 2.1, 3] : null;
  const tops = Array.from({ length: peaks ? 19 : 0 }, (_, i) => {
    const r = (k) => { const q = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return q - Math.floor(q); };
    const a = ((i + 0.55 * r(1)) / 19) * 6.2832;
    const R = HALF * (1.42 + 0.22 * r(2)) * (1 + 0.12 * Math.abs(Math.sin(2 * a)));
    return [Math.cos(a) * R, Math.sin(a) * R, 88 + 84 * r(3), 120 + 70 * r(4), r(5) * 6];
  });
  const mount = (x, z) => {
    let m = 0;
    for (const [px, pz, h, w, ph] of tops) {
      const [dx, dz] = [x - px, z - pz];
      const e = Math.hypot(dx, dz) / w;
      if (e > 1.3) continue;
      const a = Math.atan2(dz, dx);
      const rib = 0.11 * Math.sin(a * 5 + ph + e * 2) + 0.06 * Math.sin(a * 11 + ph * 3 - e * 3);
      m = Math.max(m, h * Math.max(0, 1 - e * (1 - rib * smooth(0, 0.35, e))) ** 1.25);
    }
    return m + 9 * noise2(x * 0.02, z * 0.02) * Math.min(1, m / 14 + 0.25);
  };
  const rows = peaks?.length ?? 4;
  for (let r = 0; r < rows; r++)
    for (const [i, j] of ring) {
      const x = i * c - HALF;
      const z = j * c - HALF;
      const k = peaks ? peaks[r] : [1, 1.35, 2.2, 5][r];
      const y = h[j * N + i];
      if (peaks) {
        const [px, pz] = [x * k, z * k];
        const top = mount(px, pz) * smooth(1, 1.16, k) - 26 * smooth(1.9, 3, k);
        pos.push(px, r ? y * (1 - Math.min(1, r / 3)) + 6 * Math.min(1, r / 3) + top : y, pz);
        T.push(60, 30);
        l.push(0, 0, 0);
        continue;
      }
      const hill = (map.id === 'city' ? [0, 26, 46, 30] : [0, 10, 4, -20])[r] * (0.6 + 0.8 * noise2(x * 0.02, z * 0.02));
      pos.push(x * k, map.coast && y < 1 ? Math.min(y, -4 - r * 3) : r ? y * 0.85 + hill : y, z * k); // 靠海那一面往外還是海
      T.push(map.coast ? 0 : 60, 30);
      l.push(0, 0, 0);
    }
  for (let r = 0; r < rows - 1; r++) for (let i = 0; i < M; i++) { const a = r * M + i; const b = r * M + ((i + 1) % M); idx.push(a, b, a + M, b, b + M, a + M); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', f32(pos, 3)).setAttribute('aT', f32(T, 2)).setAttribute('aL', f32(l, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const far = new THREE.Mesh(g, mat);
  mat.side = THREE.DoubleSide;
  far.frustumCulled = false;
  group.add(far);
  return group;
}

/* ------------------------------------------------------------ 水面與瀑布 */
export function water(sim, ws) {
  const group = new THREE.Group();
  if (!ws.length) return group;
  if (ws[0].kind === 'sea') return group.add(ocean(sim));
  const mk = (w, fall) =>
    new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: { ...U, uDeep: { value: new THREE.Color(w.col[0]) }, uShal: { value: new THREE.Color(w.col[1]) } },
      vertexShader: `attribute vec2 aW; varying vec2 vQ; varying vec3 vW; void main() { vQ = aW; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec3 vW; uniform sampler2D uNoise; uniform vec3 uDeep, uShal, uHemi;
        ${SKY_GLSL}
        void main() {
          vec3 toF = vW - cameraPosition; float dist = length(toF); vec3 d = toF / dist;
          ${fall
    ? /* glsl */ `
          float s = texture2D(uNoise, vec2(vQ.x * 0.16, vQ.y * 0.035 + uTime * 0.55)).b * 0.6 + texture2D(uNoise, vec2(vQ.x * 0.43, vQ.y * 0.06 + uTime * 0.95)).r * 0.6;
          float foam = smoothstep(0.42, 0.80, s + vQ.y * 0.02);
          vec3 lit = uSunCol * 0.18 + uHemi * 0.75;
          vec3 col = mix(uShal * lit * 1.1, lit * 1.25, foam);
          float a = smoothstep(0.0, 0.10, vQ.x * 0.0625) * smoothstep(1.0, 0.90, vQ.x * 0.0625) * (0.72 + 0.28 * foam);`
    : /* glsl */ `
          vec2 q = vW.xz;
          vec2 a1 = texture2D(uNoise, q * 0.035 + uTime * vec2(0.012, 0.007)).rg, a2 = texture2D(uNoise, q * 0.09 - uTime * vec2(0.011, 0.019)).rg;
          ${w.calm ? 'vec2 a3 = texture2D(uNoise, q * 0.31 + uTime * vec2(0.021, -0.034)).rg;' : ''}
          vec3 N = normalize(vec3((a1.x + a2.x - 1.0) * 0.30, 1.0, (a1.y + a2.y - 1.0) * 0.30)${w.calm ? ' * vec3(0.55, 1.0, 0.55) + vec3(a3.x - 0.5, 0.0, a3.y - 0.5) * 0.26 * smoothstep(90.0, 8.0, dist)' : ''});
          float f = 0.03 + 0.97 * pow(1.0 - max(dot(N, -d), 0.0), 5.0);
          vec3 lit = uSunCol * 0.17 + uHemi * 0.55;
          vec3 col = mix(uDeep, uShal, smoothstep(9.0, 0.0, vQ.x) * 0.8 + a2.x * 0.2) * lit;
          vec3 r = reflect(d, N); r.y = abs(r.y);
          col = mix(col, skyBase(r), f);
          col += uSunCol * pow(max(dot(r, uSun), 0.0), 420.0) * 1.6;
          ${w.calm
      ? 'float foam = smoothstep(0.80, 0.98, a1.y * 0.4 + a2.y * 0.45 + smoothstep(1.2, 0.0, vQ.x) * 0.42) * 0.7; col *= 0.90 + 0.20 * smoothstep(0.40, 0.62, a1.x * 0.5 + a2.y * 0.5);' // 平靜的大河：只有細細的波光，沒有白沫
      : 'float foam = smoothstep(0.55, 0.75, a1.y * 0.5 + a2.y * 0.5 + smoothstep(1.7, 0.0, vQ.x) * 0.42 + vQ.y);'}
          col = mix(col, lit * 1.1, foam * 0.8);
          float a = 0.94;`}
          gl_FragColor = vec4(aerial(col, d, dist), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  for (const w of ws) {
    // 岸邊由地形遮住，水面只要鋪得比水道寬就好
    const pts = [];
    const P = w.path;
    if (w.kind === 'lake') {
      const [x, z, r] = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2, P[0][2]];
      const pos = [x, w.y, z];
      const q = [r, 0];
      const idx = [];
      for (let i = 0; i < 48; i++) for (const k of [0.6, 1.15]) pos.push(x + Math.cos((i / 48) * 6.2832) * r * k, w.y, z + Math.sin((i / 48) * 6.2832) * r * k), q.push(Math.max(0, r * (1 - k)), 0);
      for (let i = 0; i < 48; i++) { const a = 1 + i * 2; const b = 1 + ((i + 1) % 48) * 2; idx.push(0, b, a, a, b, a + 1, b, b + 1, a + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', f32(pos, 3)).setAttribute('aW', f32(q, 2));
      g.setIndex(idx);
      group.add(new THREE.Mesh(g, mk(w)));
      continue;
    }
    const cv = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(p[0], p[2], p[1])));
    const nS = 60;
    const pos = [];
    const q = [];
    const idx = [];
    for (let i = 0; i <= nS; i++) {
      const c = cv.getPoint(i / nS);
      const t = cv.getTangent(i / nS);
      const l = Math.hypot(t.x, t.z);
      const churn = w.fall ? 0.5 * smooth(0.86, 1, i / nS) : 0;
      for (const k of [-1.7, -0.6, 0.6, 1.7]) {
        pos.push(c.x + (-t.z / l) * c.y * k, w.y, c.z + (t.x / l) * c.y * k);
        q.push(Math.max(0, c.y * (1.1 - Math.abs(k))), churn);
      }
      if (i < nS) for (let k = 0; k < 3; k++) { const a = i * 4 + k; idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(pos, 3)).setAttribute('aW', f32(q, 2));
    g.setIndex(idx);
    group.add(new THREE.Mesh(g, mk(w)));
    void pts;
    if (w.fall) {
      const F = w.fall;
      const p2 = [];
      const q2 = [];
      const i2 = [];
      const nv = 14;
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= 8; i++) {
          const v = j / nv;
          const u = i / 8 - 0.5;
          const out = 3.4 * Math.sqrt(v) - 2.2 + Math.cos(u * 9) * 0.35;
          const side = u * 2 * F.w * (1 + 0.12 * v);
          p2.push(F.x + F.dx * out - F.dz * side, w.y + F.h * (1 - v ** 1.7) - 0.2, F.z + F.dz * out + F.dx * side);
          q2.push((u + 0.5) * 16, F.h * v * -1 + F.h);
          if (i < 8 && j < nv) { const a = j * 9 + i; i2.push(a, a + 1, a + 9, a + 1, a + 10, a + 9); }
        }
      const gf = new THREE.BufferGeometry();
      gf.setAttribute('position', f32(p2, 3)).setAttribute('aW', f32(q2, 2));
      gf.setIndex(i2);
      const m = new THREE.Mesh(gf, mk(w, true));
      m.renderOrder = 3;
      group.add(m);
    }
  }
  return group;
}

/* ------------------------------------------------------------ 橋：側牆、底面、橋墩 */
const DECK = {
  pixel: { edge: '#8a5636', under: '#5f3a26', post: '#4a3f74', step: 14, r: 0.7 },
  forest: { edge: '#6d4427', under: '#4c2f1b', post: '#7d5131', step: 8, r: 0.42 },
  city: { edge: '#c8371f', under: '#6b3f28', post: '#c8371f', step: 13, r: 0.5 },
  tale: { edge: '#ecd9e0', under: '#d58fae', post: '#ecd0dc', step: 26, r: 1.2 },
  huadong: { edge: '#f2e7d3', under: '#d9c7a8' },
  egypt: { edge: '#e6c68c', under: '#b8935a', post: '#dcb878', step: 15, r: 1.15 },
  ruins: {}, // 高架鐵軌自己有骨架（railway.js）
};
export function decks(sim) {
  const fly = sim.map.id === 'tale' || sim.map.id === 'huadong'; // 雲霄飛車和八拱橋有自己的骨架（setpiece.js、coast.js）
  const { track: t, map, waves: land } = sim;
  const D = DECK[map.id];
  const L = t.length;
  const out = [];
  const a = {};
  if (map.id === 'ruins' || map.id === 'snow') return new THREE.Group();
  for (const [u0, u1] of map.decks ?? []) {
    if (map.pyramid && u0 < map.tunnel[1]) continue; // 金字塔裡面和出口的石坡自己有骨架（tomb.js）
    const s0 = (u0 - 0.002) * L;
    const end = t.cliff && u1 * L > t.cliff - 1 && u0 * L < t.cliff ? t.cliff - 0.03 : (u1 + 0.002) * L; // 蓋到一半的高架停在斷崖
    const n = Math.round((end - s0) / 3);
    const pos = [];
    const col = [];
    const idx = [];
    const [ce, cu] = [new THREE.Color(D.edge), new THREE.Color(D.under)];
    // 斷面：由左上往下、經過底面、到右上
    const sec = (w) => [[-w - 3.35, 0.75, ce], [-w - 3.35, -0.9, ce], [-w - 3.35, -0.9, cu], [-w - 1.2, -1.7, cu], [w + 1.2, -1.7, cu], [w + 3.35, -0.9, cu], [w + 3.35, -0.9, ce], [w + 3.35, 0.75, ce], [w + 3.05, 0.75, ce], [w + 3.05, -0.05, ce]];
    const K = 10;
    for (let i = 0; i <= n; i++) {
      const s = s0 + ((end - s0) * i) / n;
      t.at(s, 0, a);
      const S = sec(a.w);
      S.unshift([-a.w - 3.05, -0.05, ce], [-a.w - 3.05, 0.75, ce]);
      for (const [o, dy, c] of S) {
        t.at(s, o, a);
        pos.push(a.x, a.y + dy, a.z);
        col.push(c.r, c.g, c.b);
      }
      if (i < n) for (let k = 0; k < K + 1; k++) { const q = i * (K + 2) + k; idx.push(q, q + K + 2, q + 1, q + 1, q + K + 2, q + K + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(pos, 3)).setAttribute('color', f32(col, 3));
    g.setIndex(idx);
    const g2 = g.toNonIndexed();
    g2.computeVertexNormals();
    out.push(paint(g2, null, { rough: map.id === 'tale' ? 0.35 : 0.8 }));
    // 橋墩
    for (let s = s0 + D.step * 0.6; !fly && s < Math.min(u1 * L, end) - 4; s += D.step) {
      if (map.helix && s > map.helix.from * L - 26 && s < map.helix.to * L + 8) continue; // 螺旋坡由巨木的樹枝托著
      for (const k of map.id === 'forest' ? [-0.95, 0.95] : [-0.55, 0.55]) {
        t.at(s, 0, a);
        const w = a.w;
        t.at(s, k * w, a);
        const top = a.y - 1.4;
        const o = land.road(a.x, a.z);
        const base = land.baseAt(a.x, a.z) + (land.carve?.(a.x, a.z) ?? 0) - 1;
        // 別立在下面另一條路上
        if (Math.abs(o.s - ((s % L) + L) % L) > 30 && o.dist < o.w + 3) continue;
        if (top - base < 0.8) continue;
        const h = top - base;
        out.push(paint(new THREE.CylinderGeometry(D.r, D.r * 1.12, h, 12).translate(a.x, base + h / 2, a.z), D.post, { rough: 0.8 }));
        if (map.id !== 'forest') out.push(paint(new THREE.CylinderGeometry(D.r * 2.2, D.r, 1.6, 12).translate(a.x, top - 0.6, a.z), D.edge, { rough: 0.8 }));
      }
      if (map.id !== 'forest') {
        t.at(s, 0, a);
        out.push(paint(new THREE.BoxGeometry(a.w * 1.9, 0.9, 1.8).rotateY(a.yaw).translate(a.x, a.y - 2.0, a.z), D.post, { rough: 0.8 }));
      }
    }
  }
  if (!out.length) return new THREE.Group();
  const m = new THREE.Mesh(mergeGeometries(out), solidMaterial(true));
  m.castShadow = m.receiveShadow = true;
  return m;
}
