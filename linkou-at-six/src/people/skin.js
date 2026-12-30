// 路人的材質：一張貼圖包含皮膚、頭髮、衣服；眼睛、眉毛、嘴巴在這裡即時畫（和傘寶寶同一種可愛畫法），才能眨眼、笑、驚訝
import * as THREE from 'three';
import { patch } from '../fx/env.js';
const DEF = /* glsl */`
uniform vec4 uFace, uGaze, uEyeA, uEyeB, uLip; uniform vec3 uBrowC; // uFace: 眨眼、笑、張嘴、挑眉  uGaze: 看的方向 xy、瞇眼笑、驚訝
float gInk = 0.0, gRough = 0.5, gPart = 0.0; vec3 gCol = vec3(0.0);
float cov(float d, float w){ return clamp(0.5 - d / w, 0.0, 1.0); }
void put(vec3 c, float a, float r){ gCol = mix(gCol, c, a); gRough = mix(gRough, r, a); gInk = max(gInk, a); }
void drawFace(){
  gPart = vMapUv.y > 0.5 ? (vMapUv.x < 0.5 ? 1.0 : (vMapUv.y > 0.625 ? 2.0 : 3.0)) : 0.0; vec2 p = vec2(vMapUv.x * 2.0, (vMapUv.y - 0.5) * 2.0) * 1.06 - 0.03; vec2 q = vec2((p.x - 0.5) * 31.08, (p.y - 0.08) * 23.81 - 1.0); float w = max(length(fwidth(q)) * 0.75, 0.02); if (gPart != 1.0 || abs(q.x) > 8.5 || q.y < 1.0 || q.y > 17.0) return;
  float s = sign(q.x), wow = uGaze.w; vec2 e = vec2(abs(q.x) - uEyeA.x, q.y - uEyeA.y), g = vec2(uGaze.x * s * 0.55, uGaze.y * 0.40); e -= g; float bl = clamp(uFace.x, 0.0, 1.0), hp = uGaze.z; vec3 ink = vec3(0.045, 0.022, 0.018);
  // 眼睛：睜開是亮亮的橢圓，笑開是彎彎的弧線
  { vec2 r = uEyeA.zw * (1.0 + 0.10 * wow); r.y = mix(r.y, 0.17, bl); float k = length(e / r), d = (k - 1.0) * min(r.x, r.y) * (k > 0.6 ? 1.0 : 1.5), a = cov(d, w) * (1.0 - hp); vec3 c = mix(ink, vec3(0.20, 0.085, 0.05), smoothstep(0.1, -1.0, e.y / r.y) * 0.75); float li = smoothstep(0.55, 1.0, r.y); vec2 h = vec2(e.x * s, e.y); c += vec3(1.1) * cov(length((h - vec2(0.36, 0.62) * r) / vec2(1.0, 1.12)) - 0.42 * uEyeA.z, w) * li; c += vec3(0.75) * cov(length(h - vec2(-0.38, -0.50) * r) - 0.19 * uEyeA.z, w) * li; put(c, a, 0.10);
    float ar = length(vec2(e.x, max(0.0, 1.0) * (e.y + 0.75) * 1.05)) - 1.32, up = smoothstep(-0.55, -0.25, e.y + 0.45); put(ink, cov(abs(ar) - 0.24, w) * up * hp, 0.5);
    if (uEyeB.x > 0.0) { float t = mix(r.y, 0.17, hp); vec2 l = e - vec2(r.x * 0.82, mix(r.y * 0.62, 0.10, hp)); float d2 = length(l - vec2(0.62, 0.36) * clamp(dot(l, vec2(0.62, 0.36)) / 0.514, 0.0, 1.0)) - 0.13 * (1.0 - 0.5 * clamp(l.x, 0.0, 1.0)); put(ink, cov(d2, w) * uEyeB.x, 0.5); float d3 = abs(k - 1.0) * r.x - 0.16; put(ink, cov(d3, w) * smoothstep(0.1, 0.5, e.y / r.y) * uEyeB.x * (1.0 - hp) * (1.0 - bl), 0.4); } }
  // 眉毛
  { vec2 b = vec2(abs(q.x) - uEyeA.x - 0.1, q.y - uEyeB.z - uFace.w * 1.0 - 0.25 * uFace.y + 0.12 * 0.0); b.y -= uEyeB.w * b.x - 0.16 * b.x * b.x; float d = length(vec2(max(abs(b.x) - 1.05, 0.0), b.y)) - 0.27 * uEyeB.y * (1.0 - 0.25 * clamp(b.x, -1.0, 1.0)); put(uBrowC, cov(d, w) * 0.88, 0.6); }
  // 嘴巴
  { vec2 m = vec2(q.x, q.y - uLip.x); float sm = uFace.y, op = uFace.z, W = uLip.y * (0.80 + 0.45 * sm) * (1.0 - 0.45 * wow * op); float cv = mix(0.10, 0.62, sm) * (1.0 - wow * op); float ln = m.y - cv * (m.x * m.x / (W * W) - 0.45); vec3 lc = vec3(0.24, 0.075, 0.06); float dl = max(abs(ln) - 0.15, abs(m.x) - W); dl = min(dl, length(vec2(abs(m.x) - W, m.y - cv * 0.55)) - 0.15); put(lc, cov(dl, w) * (1.0 - smoothstep(0.05, 0.2, op)), 0.5);
    if (op > 0.03) { float hO = op * mix(1.75, 1.45, wow); float up = ln, lo = length(vec2(m.x / W, min(0.0, ln) / hO)) - 1.0; float d = mix(max(up, lo * min(W, hO)), (length(vec2(m.x / W, (m.y + 0.35) / hO)) - 1.0) * min(W, hO), wow); vec3 c = mix(vec3(0.27, 0.035, 0.04), vec3(0.72, 0.20, 0.19), smoothstep(0.0, 0.25, 1.0 - length(vec2(m.x / (W * 0.72), (m.y + hO * 1.02) / (hO * 0.62))))); if (wow < 0.5) c = mix(c, vec3(0.86, 0.82, 0.76), cov(-(ln + 0.34 * min(1.0, op * 1.6)), w) * step(abs(m.x), W * 0.86)); put(c, cov(d, w), 0.35); put(lc, cov(abs(d) - 0.07, w) * 0.8, 0.5); } }
}`;
export function personMat(map, nrm, f, name = 'person') {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughness: 1, metalness: 0 }); m.defines = { ...m.defines, NO_RING: 1 }; const U = m.userData.U = { uFace: { value: new THREE.Vector4() }, uGaze: { value: new THREE.Vector4() }, uEyeA: { value: new THREE.Vector4(f.ex, f.ey, f.rx, f.ry) }, uEyeB: { value: new THREE.Vector4(f.lash, f.brow, f.browY, f.browT) }, uLip: { value: new THREE.Vector4(f.my, f.mw, 0, 0) }, uBrowC: { value: new THREE.Color(f.browC) } };
  return patch(m, name, sh => { Object.assign(sh.uniforms, U); sh.fragmentShader = sh.fragmentShader.replace('#include <normalmap_pars_fragment>', '#include <normalmap_pars_fragment>\n' + DEF + '\n#ifndef USE_FOG\nuniform float uNight;\n#endif')
      .replace('#include <map_fragment>', 'drawFace(); diffuseColor.rgb *= mix(texture2D(map, vMapUv).rgb, gCol, gInk);')
      .replace('#include <roughnessmap_fragment>', 'vec4 nm = texture2D(normalMap, vMapUv); float roughnessFactor = mix(nm.b, gRough, gInk);')
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = vec3(nm.xy * 2.0 - 1.0, 0.0); mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if (gPart == 1.0 || gPart == 3.0) { float nv = saturate(dot(normal, normalize(vViewPosition))); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.10, 0.035, 0.02) * (1.0 - gInk) * (0.6 + 0.8 * (1.0 - nv)); reflectedLight.directDiffuse *= vec3(1.04, 0.99, 0.97); } reflectedLight.indirectDiffuse += diffuseColor.rgb * RECIPROCAL_PI * vec3(1.0, 0.74, 0.48) * 1.5 * uNight;'); }); }
