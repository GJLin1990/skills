// 烘焙好的硬表面模型（車、配件、場景道具）與它們共用的材質
import * as THREE from 'three';
import bin from '../assets/cars.bin?inline';
import props from '../assets/props.bin?inline';
import { packOf, usedPack } from '../packs.js';
import { unpack, geometry } from './models.js';
import { patchMaterial } from './env.js';

/** 街燈打在牆上的顏色與隨高度衰減 */
export const STREET = { value: new THREE.Vector4(0, 0, 0, 0.1) };
let models;
let geos;
let mat;
let mat2;

/** 頂點上帶粗糙、金屬、發光參數的共用材質：車、道具、建築都用這一個 */
export function solidMaterial(double = false) {
  if (double) {
    if (!mat2) {
      mat2 = make();
      mat2.side = THREE.DoubleSide;
    }
    return mat2;
  }
  return (mat ??= make());
}
/** 晚上會自己透光的樹：glsl 裡算出 lit（多亮）和 hue（偏什麼顏色），vOP 是模型自己的座標 */
const lit = {};
export const litMaterial = (key, glsl) => (lit[key] ??= make({ key: `lit-${key}`, emissive: `${EMIT} { ${glsl} totalEmissiveRadiance += diffuseColor.rgb * hue * lit * uNight; }` }));
/** 賽車用的：太靠近鏡頭會淡出 */
let mat3;
export const kartMaterial = () => (mat3 ??= make({ key: 'kart', fade: true }));
// 圖畫文字：一格一個圖案，都是自己編的（掌印、輪子、水波、葉子、太陽、小三角、眼睛、星星），不是真的古文字
const GLYPH = /* glsl */ `
  /** 一格一朵五瓣花：x 有沒有花瓣、y 花瓣深淺、z 花心 */
  vec3 hana(vec2 g, float sharp) {
    vec2 c = floor(g); float h = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5453), h2 = fract(h * 91.7);
    vec2 p = fract(g) - 0.5 + (vec2(h, h2) - 0.5) * 0.16;
    float r = length(p), a = atan(p.y, p.x) + h * 6.283, w = mix(0.16, 0.05, sharp);
    float R = (0.27 + 0.17 * pow(abs(cos(a * 2.5)), 0.6)) * (0.88 + 0.2 * h2);
    return vec3(smoothstep(R + w * 0.5, R - w * 0.5, r), clamp(0.25 + 1.5 * r + 0.5 * h2, 0.0, 1.0), smoothstep(0.085 + w * 0.4, 0.085 - w * 0.4, r));
  }

  float h1(float n) { return fract(sin(n) * 43758.5453); }
  float sg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
  vec2 glyph(vec2 g) {
    vec2 c = floor(g), p = fract(g) - 0.5;
    float h = h1(c.x * 12.7 + c.y * 31.1 + 4.0), k = floor(h * 8.0), d = 1.0;
    if (h1(c.x * 5.3 + c.y * 9.1) > 0.5) p.x = -p.x;
    if (k < 1.0) { d = length(p * vec2(0.85, 1.1) + vec2(0.0, 0.10)) - 0.15; for (int i = 0; i < 4; i++) { float a = (float(i) - 1.5) * 0.52; d = min(d, length(p - vec2(sin(a) * 0.29, cos(a) * 0.29 - 0.09)) - 0.072); } }
    else if (k < 2.0) { float r = length(p); d = min(abs(r - 0.25) - 0.045, r - 0.07); d = min(d, max(abs(abs(p.x) - abs(p.y)) * 0.7 - 0.018, r - 0.25)); }
    else if (k < 3.0) { float y = mod(p.y + 0.5, 0.25) - 0.125; d = max(abs(y + 0.045 * (abs(fract(p.x * 4.0) - 0.5) * 4.0 - 1.0)) - 0.035, max(abs(p.x) - 0.33, abs(p.y) - 0.36)); }
    else if (k < 4.0) { d = sg(p, vec2(0.0, -0.33), vec2(0.0, 0.1)) - 0.028; for (int i = 0; i < 3; i++) { float a = (float(i) - 1.0) * 0.75; d = min(d, sg(p, vec2(0.0, 0.02), vec2(sin(a), cos(a)) * 0.33) - 0.055); } }
    else if (k < 5.0) { float a = atan(p.y, p.x), r = length(p); d = min(r - 0.14, max(abs(sin(a * 4.0)) * r * 0.25 - 0.022, abs(r - 0.28) - 0.07)); }
    else if (k < 6.0) { d = max(abs(p.x) * 0.86 + p.y * 0.5, -p.y) - 0.16; d = max(d, -(max(abs(p.x) * 0.86 + p.y * 0.5, -p.y) - 0.085)); d = min(d, length(p - vec2(0.0, -0.02)) - 0.045); }
    else if (k < 7.0) { float e = max(length(p - vec2(0.0, 0.16)) - 0.34, length(p + vec2(0.0, 0.16)) - 0.34); d = min(abs(e) - 0.032, length(p) - 0.085); d = min(d, sg(p, vec2(0.28, -0.02), vec2(0.38, -0.22)) - 0.026); }
    else { float a = atan(p.x, p.y), r = length(p); float s = cos(mod(a + 0.6283, 1.2566) - 0.6283); d = (r - mix(0.14, 0.34, pow(max(0.0, (s - 0.809) / 0.191), 1.6))) * 0.8; }
    float w = max(fwidth(g.x), fwidth(g.y)) + 1e-4;
    float ln = min(abs(p.x), 1.0); ln = 0.5 - abs(p.x);
    return vec2(smoothstep(w, -w, d), smoothstep(0.05 + w, 0.05 - w, ln) * 0.8);
  }
  /** 圖騰柱上的木雕：p.x 繞一圈 8 格、p.y 高度；一段大菱形、一段鋸齒、一段太陽、一段海浪。rgb 顏色、a 刻得多深 */
  vec4 carve(vec2 p) {
    const vec3 R = vec3(0.50, 0.030, 0.020), K = vec3(0.022, 0.014, 0.014), M = vec3(0.92, 0.80, 0.58), G = vec3(0.86, 0.43, 0.045), T = vec3(0.030, 0.26, 0.28);
    float y = mod(p.y, 3.1), f = fract(p.x) - 0.5, wx = fwidth(p.x) * 1.2 + 1e-4, wy = fwidth(p.y) * 1.2 + 1e-4; vec3 c = R; float e = 0.0;
    if (fract(p.x) < 0.0) c = K;
    if (y < 1.28) { float d = (abs(f) * 2.0 + abs(y - 0.64) / 0.56), w = wx * 2.0 + wy * 1.8; c = K;
      c = mix(c, G, smoothstep(1.0 + w, 1.0 - w, d)); c = mix(c, R, smoothstep(0.80 + w, 0.80 - w, d)); c = mix(c, M, smoothstep(0.52 + w, 0.52 - w, d)); c = mix(c, K, smoothstep(0.28 + w, 0.28 - w, d)); e = smoothstep(1.0, 0.2, d); }
    else if (y < 1.72) { float z = (y - 1.50) / 0.44 + (abs(f) - 0.25) * 1.5, s = abs(z), w = wy * 2.3 + wx * 1.5; c = R; c = mix(c, M, smoothstep(0.24 + w, 0.24 - w, s)); c = mix(c, K, smoothstep(0.10 + w, 0.10 - w, s)); e = 0.5; }
    else if (y < 2.52) { float g2 = fract(p.x * 0.5) - 0.5; vec2 q = vec2(g2 * 1.30, y - 2.12); float r = length(q), a = atan(q.y, q.x), w = max(wx * 0.65, wy); c = K;
      c = mix(c, G, smoothstep(w, -w, r - 0.345 + 0.055 * step(0.0, sin(a * 12.0)))); c = mix(c, K, smoothstep(w, -w, r - 0.235)); c = mix(c, R, smoothstep(w, -w, r - 0.205)); c = mix(c, M, smoothstep(w, -w, r - 0.085)); e = smoothstep(0.36, 0.1, r); }
    else if (y < 2.92) { float s = abs(fract((y - 2.52) / 0.20 + 0.22 * sin(p.x * 6.2832)) - 0.5), w = wy * 5.0 + wx * 1.4; c = mix(M, T, smoothstep(0.17 - w, 0.17 + w, s)); e = 0.4; }
    else { float s = abs(f) * 2.0 - (1.0 - abs(y - 3.01) / 0.09 * 0.0) * (y - 2.92) / 0.18, w = wx * 2.0 + wy * 5.0; c = mix(G, K, smoothstep(-w, w, s)); e = 0.3; }
    float ln = min(min(abs(y - 1.28), abs(y - 1.72)), min(min(abs(y - 2.52), abs(y - 2.92)), min(y, 3.1 - y)));
    c = mix(M, c, smoothstep(0.020, 0.020 + wy, ln));
    return vec4(c, e);
  }`;
const EMIT = /* glsl */ `
      totalEmissiveRadiance += diffuseColor.rgb * vSurf.z * 8.0 * (0.35 + 0.12 * uNight);
      totalEmissiveRadiance += diffuseColor.rgb * uFill * vKid;
      { float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.5);
        totalEmissiveRadiance += diffuseColor.rgb * uMid * rim * 0.35;
        // 夜裡街燈從下往上打亮牆面與樹幹
        totalEmissiveRadiance += diffuseColor.rgb * uStreet.rgb * uNight * exp(-max(vWPos.y, 0.0) * uStreet.a) * (0.55 + 0.45 * texture2D(uNoise, vWPos.xz * 0.011).r * 2.0); }`;
const make = (more) =>
  patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), {
    key: 'solid',
    vertPars: 'attribute vec4 surf; varying vec3 vSurf, vOP, vON; varying float vKid, vLeaf; uniform float uTime; float h1(float n) { return fract(sin(n) * 43758.5453); }',
    // surf.w：0 用自己的顏色，0.5 吃每個實例的顏色，1 再加上隨風搖
    begin: /* glsl */ `vSurf = surf.xyz; vKid = 0.4; vOP = position; vON = normal;
      #ifdef USE_INSTANCING
        vKid = 0.0;
        // 夜裡每棟樓、每一層的燈各自有開有關
        if (position.y > 3.6) vSurf.z *= mix(0.07, 1.0, step(0.52, h1(floor(position.y / 3.05) * 7.13 + floor(instanceMatrix[3].x * 3.0) * 1.37 + floor(instanceMatrix[3].z * 3.0) * 2.11 + sign(position.x) * 0.7)));
      #endif
      vLeaf = step(0.75, surf.w);
      #if defined(USE_INSTANCING_COLOR)
        if (surf.w < 0.25) vColor.rgb = color.rgb;
      #endif
      #ifdef USE_INSTANCING
        if (surf.w > 0.75) transformed.xz += vec2(sin(uTime * 1.3 + instanceMatrix[3].x), cos(uTime * 1.1 + instanceMatrix[3].z)) * 0.012 * max(position.y, 0.0);
      #endif`,
    fragPars: 'varying vec3 vSurf, vOP, vON; varying float vKid, vLeaf; uniform vec4 uStreet; float gFine = 0.0;' + GLYPH,
    // 樹葉：大片明暗加上細碎的葉隙，放大了也不會像光滑的氣球
    color: /* glsl */ `if (vLeaf > 0.5) {
      vec3 nw = abs(cross(dFdx(vWPos), dFdy(vWPos)));
      float ny = smoothstep(0.45, 0.75, nw.y / max(length(nw), 1e-6));
      vec2 q0 = vWPos.xz, q1 = vec2(vWPos.x + vWPos.z * 0.8, vWPos.y);
      float a = mix(texture2D(uNoise, q1 * 0.085).b, texture2D(uNoise, q0 * 0.085).b, ny);
      float b = mix(texture2D(uNoise, q1 * 0.33 + 0.2).b, texture2D(uNoise, q0 * 0.33 + 0.2).b, ny);
      diffuseColor.rgb *= 0.66 + 0.42 * a + 0.34 * smoothstep(0.30, 0.72, b);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.12, 0.72), smoothstep(0.5, 0.75, a) * 0.5);
    }
    // 木頭、茅草、石頭、竹編、樹葉的細紋。材質記號藏在金屬度最小的那幾格裡（bake.mjs 的 GRAIN）
    if (uDet > 0.5 && (vLeaf > 0.5 || (vSurf.y > 0.015 && vSurf.y < 0.095))) {
      float code = vLeaf > 0.5 ? 0.0 : vSurf.y * 255.0;
      vec3 an = abs(vON);
      vec2 q = an.y > max(an.x, an.z) * 1.15 ? vOP.xz : an.x > an.z ? vOP.zy : vOP.xy;
      float near = smoothstep(70.0, 12.0, length(vWPos - cameraPosition));
      if (code < 1.0) { // 樹葉
        float l = texture2D(uFine, q * 0.43).a, m = texture2D(uFine, q * 0.16 + 0.3).a;
        diffuseColor.rgb *= mix(1.0, 0.30 + 1.16 * l, 0.35 + 0.65 * near) * (0.72 + 0.46 * m);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.20, 1.10, 0.70), smoothstep(0.62, 0.92, l) * 0.6);
        gFine = l * 0.03 * near;
      } else if (code > 2.0 && code < 4.5) { // 毛茸茸：一絲一絲往下的細毛，成束的深淺
        vec2 f = vec2(atan(vOP.x, vOP.z) * 1.9, vOP.y * 0.16);
        float l = texture2D(uFine, f * vec2(1.0, 1.0)).b, m = texture2D(uFine, f * vec2(0.37, 0.6) + 0.4).b, k = texture2D(uNoise, vec2(f.x * 0.55, f.y * 1.1)).b;
        diffuseColor.rgb *= (0.50 + 0.62 * l + 0.50 * m) * (0.78 + 0.42 * k);
        gFine = (l * 0.02 + m * 0.03) * near;
      } else if (code < 5.5) { // 活著的樹皮：一道一道往上裂開的溝，乾乾淨淨的深咖啡色，只有朝上的樹根沾一點青苔
        vec2 f = an.y > 0.9 ? vOP.xz : vec2(atan(vOP.x, vOP.z) * 0.62, vOP.y * 0.15);
        f.x += 0.05 * (texture2D(uNoise, vec2(f.x * 0.5, f.y * 1.3)).r - 0.5) * 4.0;
        float l = texture2D(uFine, f * vec2(1.5, 1.0)).b, m = texture2D(uFine, f * vec2(0.55, 0.62) + 0.4).b, g = texture2D(uFine, vWPos.xz * 0.11 + vWPos.y * 0.13).r;
        float v = l * 0.45 + m * 0.55, n = texture2D(uNoise, vWPos.xz * 0.06 + vWPos.y * 0.05).b;
        diffuseColor.rgb *= (0.34 + 1.30 * smoothstep(0.18, 0.78, v)) * vec3(0.70, 0.66, 0.66);
        float moss = smoothstep(0.55, 0.85, vON.y + 0.5 * (n - 0.5) + 0.3 * (g - 0.5)) * 0.6;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.070, 0.140, 0.030), vec3(0.260, 0.375, 0.090), g * 0.7 + v * 0.3), moss * 0.78);
        gFine = (v * 0.05 + moss * g * 0.02) * near;
      } else if (code < 8.5) { // 木頭
        float l = texture2D(uFine, q * vec2(1.15, 0.22)).b, m = texture2D(uNoise, q * vec2(0.9, 0.12)).b;
        diffuseColor.rgb *= mix(1.0, (0.42 + 1.16 * l) * (0.82 + 0.36 * m), 0.3 + 0.7 * near);
        gFine = l * 0.012 * near;
      } else if (code < 9.5) { // 廢墟的水泥牆：雨水流下來的痕、裂縫、青苔
        float l = texture2D(uFine, q * 0.30).g, m = texture2D(uNoise, q * 0.055 + 0.3).b, k = texture2D(uNoise, q * 0.21).r;
        float run = texture2D(uNoise, vec2(q.x * 0.42, q.y * 0.022)).b, up = smoothstep(0.5, 0.9, an.y) * step(0.0, vON.y);
        diffuseColor.rgb *= (0.66 + 0.46 * m) * mix(1.0, 0.52 + 0.96 * l, 0.3 + 0.6 * near) * (0.74 + 0.40 * mix(run, 0.6, up));
        float cr = smoothstep(0.020, 0.0, abs(texture2D(uNoise, q * 0.085 + 0.6).r - 0.5)) * smoothstep(0.52, 0.62, k) * smoothstep(90.0, 25.0, length(vWPos - cameraPosition));
        diffuseColor.rgb *= 1.0 - 0.55 * cr;
        float moss = smoothstep(0.56, 0.74, m * 0.55 + k * 0.42 + 0.22 * smoothstep(6.0, 0.0, vOP.y) + 0.24 * up);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.085, 0.165, 0.045), vec3(0.285, 0.400, 0.115), l), moss * 0.82);
        gFine = (l * 0.03 - 0.02 * cr) * near;
      } else if (code > 9.5 && code < 10.5) { // 屋瓦：一條一條圓圓的瓦壟，一片疊一片往下
        float a = (an.z > an.x ? vOP.x : vOP.z) / 0.36, r = vOP.y / 0.19, fa = fwidth(a), fr = fwidth(r);
        float c = abs(fract(a) - 0.5) * 2.0, tube = sqrt(max(0.0, 1.0 - pow(min(1.0, c / 0.62), 2.0))); // 圓瓦；旁邊是平平的凹槽
        float lap = fract(r + 0.5 * step(0.62, c)), edge = smoothstep(0.0, 0.16, lap);
        float ka = smoothstep(0.55, 0.22, fa), kr = smoothstep(0.55, 0.22, fr);
        float id = h1(floor(a + 0.5) * 3.7 + floor(r + 0.5 * step(0.62, c)) * 7.3);
        diffuseColor.rgb *= mix(0.86, 0.46 + 0.72 * tube, ka) * mix(0.94, 0.62 + 0.42 * edge, kr) * (0.84 + 0.30 * mix(0.5, id, ka * kr));
        gFine = (tube * 0.05 + (1.0 - lap) * 0.018 * kr) * ka * smoothstep(60.0, 15.0, length(vWPos - cameraPosition)) + 1e-5;
      } else if (code > 11.5 && code < 12.5) { // 石垣：一塊一塊大小不一的石頭疊起來，縫裡長一點青苔
        vec2 w = vec2(an.z > an.x ? vOP.x : vOP.z, vOP.y);
        float n0 = texture2D(uNoise, w * 0.07).r, l = texture2D(uFine, w * 0.30).g, m = texture2D(uFine, w * 0.11 + 0.2).g;
        w += (vec2(n0, texture2D(uNoise, w * 0.07 + 0.5).r) - 0.5) * 0.9;
        float row = floor(w.y / 0.92), x = w.x / (1.15 + 0.5 * h1(row * 3.7)) + h1(row * 9.1) * 9.0, id = h1(floor(x) * 5.3 + row * 2.9);
        vec2 f = abs(vec2(fract(x), fract(w.y / 0.92)) - 0.5) * 2.0;
        float far = clamp(max(fwidth(x), fwidth(w.y / 0.92)) * 1.6, 0.0, 1.0);
        float joint = smoothstep(0.80, 0.98, length(pow(f, vec2(5.0)))) * (1.0 - far), dome = (1.0 - f.x * f.x * 0.5) * (1.0 - f.y * f.y * 0.5);
        diffuseColor.rgb *= mix(1.0, (0.50 + 1.0 * l) * (0.70 + 0.60 * m), 0.4 + 0.6 * near) * (0.80 + 0.36 * mix(0.5, id, 1.0 - far)) * (0.84 + 0.24 * dome);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.0, 0.90), id);
        float moss = smoothstep(0.50, 0.68, n0 * 0.7 + l * 0.3) * (0.35 + 0.65 * joint);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.120, 0.190, 0.070) * (0.6 + 0.8 * l), moss * 0.7);
        diffuseColor.rgb *= 1.0 - 0.62 * joint;
        gFine = (l * 0.03 + dome * 0.05 * (1.0 - far)) * near;
      } else if (code > 13.0 && code < 15.0) { // 雪：風吹出來的起伏，凹下去的地方偏藍，近看有細細的雪粒
        float m = texture2D(uNoise, q * 0.115 + 0.2).b, l = texture2D(uNoise, q * 0.40).b, g = texture2D(uFine, q * 0.75).g;
        float h = m * 0.6 + l * 0.4;
        diffuseColor.rgb *= mix(vec3(0.74, 0.82, 1.0), vec3(1.06, 1.05, 1.02), smoothstep(0.22, 0.66, h)) * (1.0 + 0.10 * (g - 0.5) * near);
        gFine = (m * 0.075 + l * 0.030 + g * 0.004) * near;
      } else if (code < 13.5) { // 茅草：一束一束，底下的尾巴比較深
        float l = texture2D(uFine, q * vec2(0.62, 0.34)).b, m = texture2D(uFine, q * vec2(0.17, 0.11) + 0.4).b;
        float lay = fract(q.y * 1.55 + 0.35 * m);
        diffuseColor.rgb *= mix(1.0, (0.30 + 1.36 * l) * (0.74 + 0.5 * m) * (0.74 + 0.36 * smoothstep(0.0, 0.35, lay)), 0.4 + 0.6 * near);
        gFine = l * 0.035 * near;
      } else if (code > 16.5 && code < 17.5) { // 櫻花：一朵一朵五瓣的小花擠在一起，縫裡是深玫瑰色；遠了就融成一簇一簇的深淺
        float m = texture2D(uFine, q * 0.13 + 0.3).a, k = texture2D(uNoise, q * 0.20).b, k2 = texture2D(uNoise, q * 0.62 + 0.4).b;
        vec2 p1 = q * 4.3, p2 = q * 5.1 + vec2(0.47, 0.31);
        float fw = max(length(dFdx(p1)), length(dFdy(p1))), sharp = smoothstep(0.55, 0.16, fw);
        float tuft = smoothstep(0.26, 0.64, k2 * 0.55 + m * 0.45);
        vec3 far3 = mix(vec3(0.68, 0.42, 0.52), vec3(1.14, 1.08, 1.10), tuft), near3 = mix(vec3(0.40, 0.17, 0.25), vec3(0.80, 0.52, 0.64), tuft);
        float top = 0.0;
        if (sharp > 0.0) { vec3 A = hana(p2, sharp), B = hana(p1, sharp);
          near3 = mix(near3, mix(vec3(0.94, 0.66, 0.77), vec3(1.10, 0.98, 1.02), A.y) * (0.74 + 0.26 * tuft), A.x);
          near3 = mix(near3, mix(vec3(1.02, 0.74, 0.84), vec3(1.22, 1.14, 1.16), B.y) * (0.84 + 0.20 * tuft), B.x);
          near3 = mix(near3, vec3(0.94, 0.40, 0.54), max(A.z * (1.0 - B.x), B.z) * 0.85); top = A.x * 0.5 + B.x * 0.5; }
        diffuseColor.rgb *= mix(far3, near3, sharp) * (0.86 + 0.26 * k);
        gFine = top * 0.02 * sharp + tuft * 0.03;
      } else if (code < 18.5) { // 石頭
        float l = texture2D(uFine, q * 0.30).g, m = texture2D(uFine, q * 0.11 + 0.2).g;
        diffuseColor.rgb *= mix(1.0, (0.40 + 1.2 * l) * (0.66 + 0.68 * m), 0.4 + 0.6 * near);
        gFine = l * 0.035 * near;
      } else if (code < 20.0) { // 抹灰的牆：手抹的深淺、一點點斑駁
        float l = texture2D(uNoise, q * 0.85).b, m = texture2D(uNoise, q * 0.16 + 0.3).b, c = texture2D(uNoise, q * 2.4).g;
        diffuseColor.rgb *= (0.86 + 0.24 * m) * mix(1.0, (0.88 + 0.20 * l) * (1.0 - 0.10 * c), near);
        gFine = (l * 0.012 + c * 0.004) * near;
      } else if (code > 21.5 && code < 22.5) { // 圖騰木雕：上了顏料的木頭，看得到底下的木紋和鑿痕
        vec2 o = vec2(abs(vOP.x) > 8.0 ? abs(vOP.x) - 13.5 : vOP.x, vOP.z); if (vOP.x < -8.0) o.x = -o.x; // 大門的兩根柱子各自繞一圈
        float l = texture2D(uFine, vec2(atan(o.y, o.x) * 0.62, vOP.y * 0.15)).b, m = texture2D(uNoise, vec2(atan(o.y, o.x) * 0.9, vOP.y * 0.5)).b;
        vec4 k = carve(vec2(atan(o.y, o.x) * 1.27324, vOP.y * (length(o) > 0.62 ? 1.0 : 1.9) + 0.06));
        float far = smoothstep(150.0, 70.0, length(vWPos - cameraPosition)), cap = smoothstep(0.6, 0.9, an.y);
        vec3 wd = diffuseColor.rgb * (0.50 + 1.1 * l);
        diffuseColor.rgb = mix(k.rgb * (0.70 + 0.55 * l) * (0.84 + 0.30 * m), wd, max(cap, smoothstep(0.66, 0.80, l * 0.7 + m * 0.35) * 0.55));
        gFine = (l * 0.012 + k.a * 0.035) * near * far + 1e-5;
      } else if (code > 22.5) { // 刻在石頭上的圖畫文字；柱子上的那種還上了顏色
        float l = texture2D(uFine, q * 0.30).g, m = texture2D(uFine, q * 0.11 + 0.2).g;
        diffuseColor.rgb *= mix(1.0, (0.55 + 0.9 * l) * (0.76 + 0.48 * m), 0.4 + 0.6 * near);
        bool col = code > 23.5;
        vec2 g = col ? vec2(atan(vOP.z, vOP.x) * 1.9099, vOP.y * 1.28) : q * 1.15;
        float side = col ? 1.0 : 1.0 - smoothstep(0.5, 0.8, an.y);
        vec2 k = glyph(g) * side * smoothstep(95.0, 40.0, length(vWPos - cameraPosition));
        float id = h1(floor(g.x) * 3.1 + floor(g.y) * 7.7);
        vec3 ink = id < 0.3 ? vec3(0.07, 0.24, 0.60) : id < 0.55 ? vec3(0.62, 0.16, 0.06) : id < 0.8 ? vec3(0.03, 0.40, 0.36) : vec3(0.80, 0.46, 0.05);
        diffuseColor.rgb = col ? mix(diffuseColor.rgb, ink, 0.85 * k.x) : diffuseColor.rgb * (1.0 - 0.50 * k.x);
        diffuseColor.rgb *= 1.0 - 0.35 * k.y;
        gFine = (l * 0.02 - 0.035 * k.x) * near + 0.05;
      } else { // 竹編：一上一下
        vec2 w = q * 9.0; float odd = mod(floor(w.x) + floor(w.y), 2.0); vec2 f = fract(w);
        float l = odd > 0.5 ? sin(f.x * 3.1416) * (0.7 + 0.3 * step(0.12, abs(f.y - 0.5))) : sin(f.y * 3.1416) * (0.7 + 0.3 * step(0.12, abs(f.x - 0.5)));
        diffuseColor.rgb *= mix(1.0, (0.58 + 0.56 * l) * (0.86 + 0.28 * texture2D(uFine, w * 0.11).b), near);
        gFine = l * 0.012 * near;
      }
    }`,
    normal: 'if (gFine > 0.0) relief(gFine, 1.0)',
    rough: 'roughnessFactor = max(0.05, vSurf.x);',
    metal: 'metalnessFactor = vSurf.y < 0.095 ? 0.0 : vSurf.y;',
    emissive: EMIT,
    uniforms: { uStreet: STREET },
    ...more,
  });

/** 進地圖時把那張地圖自己的模型打開（packs.js 的 need 已經先拿好）。第一次用到才解開，不玩的人不用等、也不佔記憶體 */
export const openPack = (k) => {
  models ??= { ...unpack(bin), ...unpack(props) };
  const u = packOf(k);
  if (!u) return;
  Object.assign(models, unpack(u));
  usedPack(k);
};
/** lod：0 近看、1 對手與中景、2 遠景（沒有那一級就往精緻的找） */
export const model = (id, lod = 0) => {
  models ??= { ...unpack(bin), ...unpack(props) };
  if (!models[id]) throw new Error(`沒有這個模型：${id}`);
  geos ??= {};
  let k = id;
  for (let l = lod; l > 0; l--)
    if (models[`${id}~${l}`]) {
      k = `${id}~${l}`;
      break;
    }
  return { meta: models[id], geo: (geos[k] ??= share(geometry(models[k]))) };
};
/** 換地圖時不要釋放：整個遊戲共用 */
const share = (g) => ((g.userData.shared = true), g);

/** 執行時做的幾何（橋墩、樹洞…）也能用同一個材質：補上顏色與質感屬性 */
export function paint(geo, color, { rough = 0.75, metal = 0, glow = 0, tint = 0 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  const n = g.attributes.position.count;
  if (color !== null) {
    const c = new THREE.Color(color);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  }
  g.setAttribute('surf', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => [rough, metal, glow / 8, tint][i % 4]), 4));
  return g;
}

let fan;
/** 觀眾的興奮程度，所有陸地地圖共用 */
export const CHEER = { value: 0 };
/** 觀眾：跟道具同一套外觀，加上原地蹦跳 */
let fan2;
/** dyed：只有布料的部分吃每個人自己的顏色（法被） */
export function fanMaterial(dyed = false) {
  if (dyed ? !fan2 : !fan) {
    const m = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }), {
      key: dyed ? 'fan2' : 'fan',
      vertPars: `uniform float uTime, uCheer; ${dyed ? 'attribute vec4 surf;' : ''}`,
      begin: `${dyed ? 'if (surf.w < 0.25) vColor.rgb = color.rgb;' : ''}{ float ph = instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 1.3; float j = abs(sin(uTime * (4.4 + fract(ph) * 1.6) + ph)); float h = j * 0.22 * (1.0 + uCheer);
        transformed.xz *= 1.0 + 0.10 * (1.0 - j); transformed.y *= 0.92 + 0.10 * j; transformed.y += h; transformed.x += sin(uTime * 3.0 + ph) * 0.05 * transformed.y; }`,
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.05 + 0.25 * uNight);',
      uniforms: { uCheer: CHEER },
    });
    if (dyed) fan2 = m;
    else fan = m;
  }
  return dyed ? fan2 : fan;
}
