// 路人的材質：一張貼圖包含臉、頭髮、衣服；眼珠、眨眼、笑、張嘴、眉毛都在這裡即時畫
import * as THREE from 'three';
import { patch } from '../fx/env.js';
const DEF = /* glsl */`
varying vec3 vBind;
uniform vec4 uFace, uGaze, uEyeA, uEyeB; uniform vec3 uLip; // uFace: 眨眼、笑、張嘴、挑眉  uGaze: 看的方向 xy、睫毛濃度、頭髮亮度
float gInk = 0.0, gRough = -1.0, gPart = 0.0; vec3 gCol = vec3(0.0); vec2 gUv; vec2 gDx, gDy;
float fss(float a, float b, float x){ float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
void faceWarp(){
  gUv = vMapUv; gDx = dFdx(vMapUv); gDy = dFdy(vMapUv); gPart = vMapUv.y > 0.5 ? (vMapUv.x < 0.5 ? 1.0 : (vMapUv.y > 0.625 ? 2.0 : (vMapUv.y > 0.5 ? 3.0 : 0.0))) : 0.0; if (gPart != 1.0) return;
  vec2 p = vec2(vMapUv.x * 2.0, (vMapUv.y - 0.5) * 2.0) * 1.06 - 0.03; float du = p.x - 0.5; if (abs(du) > 0.33 || p.y < 0.08 || p.y > 0.86) return; float sg = sign(du), px = 1.06 * 2.0 * length(vec2(gDx.y, gDy.y)); 
  // 嘴
  float X = du * 26.7, y = (p.y - uLip.x) * 23.8; vec2 q = vec2(X, y); float lw = uLip.y, sm = uFace.y, op = uFace.z; { vec2 c = vec2(sg * lw, 0.0), r = (q - c) / vec2(1.15, 1.0); float g = exp(-dot(r, r)); q -= vec2(sg * 0.34, 0.42) * sm * g; float ck = exp(-pow(length((q - vec2(sg * 3.3, 3.2)) / vec2(1.8, 1.4)), 2.0)); q.y -= 0.22 * sm * ck; }
  if (op > 0.01) { float w = lw * mix(0.66, 0.86, sm), k = sqrt(max(0.0, 1.0 - q.x * q.x / (w * w))), T = 0.20 * op * k, B = -1.15 * op * k * (1.0 - 0.15 * sm); if (q.y < T && q.y > B) { float e = min(T - q.y, q.y - B); float tt = fss(0.34, 0.26, T - q.y) * fss(1.0, 0.7, abs(q.x) / w); vec3 inn = mix(vec3(0.085, 0.018, 0.018), vec3(0.36, 0.115, 0.105), fss(0.55, 0.05, q.y - B) * 0.8); inn = mix(inn, vec3(0.70, 0.66, 0.60) * (0.55 + 0.45 * fss(0.0, 0.12, T - q.y)), tt); gCol = inn; gInk = fss(0.0, 0.05, e); gRough = 0.35; } if (q.y >= T) q.y -= T * fss(1.3, 0.0, q.y - T); else if (q.y <= B) q.y -= B * fss(2.2, 0.0, B - q.y); else q.y = q.y > (T + B) * 0.5 ? 0.02 : -0.02; }
  p.x = 0.5 + q.x / 26.7; p.y = uLip.x + q.y / 23.8;
  // 眉毛
  { float by = (p.y - uLip.z) * 23.8, m = fss(-1.4, -0.5, by) * fss(2.6, 0.7, by); p.y -= uFace.w * 0.42 * m / 23.8; }
  // 眼睛
  float e = (abs(du) - uEyeA.x) * uEyeA.y, ey = (p.y - uEyeA.z) * uEyeA.w, ew = uEyeB.x; if (abs(e) < ew * 1.35 && abs(ey) < 2.0) {
    float t = max(0.0, 1.0 - e * e / (ew * ew)), yU = uEyeB.y * pow(t, 0.62) * (1.0 - 0.10 * e / ew) + uEyeB.w * e / ew, yL = -uEyeB.z * pow(t, 0.72) * (1.0 + 0.16 * e / ew) + uEyeB.w * e / ew; float bl = clamp(uFace.x, 0.0, 1.0), wide = max(0.0, uFace.w) * 0.10 * t, yB = mix(yU + wide, yL + 0.05, bl), sL = sm * 0.20 * t * (1.0 - bl), yb = yL + sL, y0 = ey; float fd = fss(ew * 1.32, ew * 1.05, abs(e));
    if (y0 > yB) { float top = yU + 0.95; if (y0 < top) ey = mix(y0, top - (top - y0) * (top - yU) / max(0.05, top - yB), fd); } else if (y0 < yb) { float bot = yL - 0.9; if (y0 > bot) ey = mix(y0, bot + (y0 - bot) * (yL - bot) / (yb - bot), fd); }
    float aa = max(0.02, px * uEyeA.w * 0.7), ins = fss(-aa, aa, yB - y0) * fss(-aa, aa, y0 - yb) * step(abs(e), ew);
    if (ins > 0.0) { vec2 g = vec2(sg * uGaze.x * 0.42, uGaze.y * 0.26 - 0.02 + 0.04 * uEyeB.y), d = vec2(e, y0) - g; float r = length(d), ir = 0.60; vec3 sc = vec3(0.70, 0.655, 0.63) * (0.55 + 0.45 * fss(0.0, 0.42, yB - y0)) * (0.72 + 0.28 * t); sc = mix(sc, vec3(0.62, 0.40, 0.37), fss(0.5, 0.95, abs(e) / ew) * 0.45); vec3 ic = mix(vec3(0.115, 0.052, 0.024), vec3(0.030, 0.013, 0.008), fss(0.25, 1.0, r / ir)); ic *= 0.7 + 0.8 * fss(0.25, -0.35, d.y); ic = mix(ic, vec3(0.006), fss(0.27, 0.21, r)); ic *= 0.45 + 0.55 * fss(0.02, 0.30, yB - y0); vec3 c = mix(ic, sc, fss(ir - aa, ir + aa, r)); vec2 h = d - vec2(-0.16, 0.17); c += vec3(0.9) * fss(0.11, 0.05, length(h)) + vec3(0.16) * fss(0.09, 0.03, length(d - vec2(0.17, -0.2))); gCol = c; gInk = ins; gRough = 0.12; }
    float ls = uGaze.z, lt = 0.055 + 0.05 * fss(-1.0, 1.0, e / ew), ln = fss(lt + aa, lt - aa * 0.5, abs(y0 - yB - 0.015)) * fss(ew * 1.10, ew * 0.98, abs(e)); float wing = fss(0.05 + aa, 0.0, abs(y0 - (yB + (e - ew) * 0.35))) * step(ew * 0.96, e) * fss(ew * 1.16, ew, e); float lk = max(ln, wing) * ls; gCol = mix(gCol, vec3(0.018, 0.012, 0.010), lk); gInk = max(gInk, lk); float lo = fss(0.05 + aa, 0.0, abs(y0 - yb)) * fss(-0.4, 0.9, e / ew) * step(abs(e), ew) * 0.35 * ls; gCol = mix(gCol, vec3(0.10, 0.05, 0.04), lo * (1.0 - ins)); gInk = max(gInk, lo); p.y = uEyeA.z + ey / uEyeA.w; }
  gUv = (p + 0.03) / 1.06 * 0.5; gUv.y += 0.5;
}`;
export function personMat(map, nrm, eye, name = 'person') {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughness: 1, metalness: 0, envMapIntensity: 1 }); const U = m.userData.U = { uFace: { value: new THREE.Vector4() }, uGaze: { value: new THREE.Vector4(0, 0, 1, 1) }, uEyeA: { value: new THREE.Vector4(eye.u, eye.su, eye.v, eye.sv) }, uEyeB: { value: new THREE.Vector4(eye.ew, eye.eU, eye.eL, eye.tilt) }, uLip: { value: new THREE.Vector3(eye.lipV, eye.lipS, eye.browV) } };
  return patch(m, name, sh => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <normalmap_pars_fragment>', '#include <normalmap_pars_fragment>\n' + DEF)
      .replace('#include <map_fragment>', 'faceWarp(); { vec4 tx = textureGrad(map, gUv, gDx, gDy); diffuseColor.rgb *= mix(tx.rgb, gCol, gInk); }')
      .replace('#include <roughnessmap_fragment>', 'vec4 nm = textureGrad(normalMap, gUv, gDx, gDy); float roughnessFactor = gRough >= 0.0 ? mix(nm.b, gRough, gInk) : nm.b;')
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = vec3(nm.xy * 2.0 - 1.0, 0.0); mapN.xy *= 1.0 - gInk; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if (gPart == 1.0 || gPart == 3.0) { reflectedLight.directDiffuse *= vec3(1.05, 0.99, 0.96); reflectedLight.indirectDiffuse *= vec3(1.06, 0.98, 0.95); } reflectedLight.indirectDiffuse += diffuseColor.rgb * RECIPROCAL_PI * vec3(1.0, 0.74, 0.48) * 1.5 * uNight;');
    sh.fragmentShader = sh.fragmentShader.replace('varying vec3 vBind;', 'varying vec3 vBind;\n#ifndef USE_FOG\nuniform float uNight;\n#endif'); }); }
