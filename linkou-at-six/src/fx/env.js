// 全世界共用的光：傍晚六點的低太陽、台地外的霧海、停住／恢復的時間圈、整張地圖的遠景影子
import * as THREE from 'three';
import { HM } from '../world/data.js';

const D = Math.PI / 180, ALT = 13.5 * D, AZ = 279 * D; // 這個角度的夕陽剛好從西邊大樓的縫裡照進 outlet 廣場
export const SUN = new THREE.Vector3(Math.sin(AZ) * Math.cos(ALT), Math.sin(ALT), -Math.cos(AZ) * Math.cos(ALT)).normalize();
export const SEA_Y = 203;
const ht = new THREE.DataTexture(HM.h, HM.nx, HM.nz, THREE.RedFormat, THREE.FloatType); ht.needsUpdate = true;
const one = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); one.needsUpdate = true;
export const ZONES = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 1, 0));
export const G = {
  uTime: { value: 0 }, uFlow: { value: 0 }, uNight: { value: 0 }, uLife: { value: 0 }, uFogK: { value: 1 }, uSun: { value: SUN }, uZones: { value: ZONES }, uFocus: { value: new THREE.Vector3() },
  uRoom: { value: new THREE.Vector4(0, 0, 1, 0) }, uRoomE: { value: new THREE.Vector4(0, 0, 0, 0) }, // 主角在哪一間店附近：店裡的東西改吃店裡的燈
  uFar: { value: one }, uFarM: { value: new THREE.Matrix4() }, uFarS: { value: new THREE.Vector3(1, 1, 0) }, uHgt: { value: ht }, uHgtR: { value: new THREE.Vector3(HM.x, HM.z, HM.step) }, uWand: { value: new THREE.Vector4(0, -999, 0, 0) }, uWandC: { value: new THREE.Vector3(1, 0.7, 0.35) },
};
export const HGT = /* glsl */`
  uniform highp sampler2D uHgt; uniform vec3 uHgtR;
  float hgt(vec2 p){ vec2 g = (p - uHgtR.xy) / uHgtR.z; ivec2 i = ivec2(floor(g)), m = textureSize(uHgt, 0) - 2; i = clamp(i, ivec2(0), m); vec2 f = clamp(g - vec2(i), 0.0, 1.0);
    float a = texelFetch(uHgt, i, 0).r, b = texelFetch(uHgt, i + ivec2(1,0), 0).r, c = texelFetch(uHgt, i + ivec2(0,1), 0).r, d = texelFetch(uHgt, i + ivec2(1,1), 0).r;
    return f.x + f.y < 1.0 ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y); }`;
export const NOISE = /* glsl */`
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 7.7; a *= 0.5; } return s; }`;
export const ZONE = /* glsl */`
  uniform vec4 uZones[6]; uniform float uLife;
  float zoneAt(vec2 p){ float z = uLife; for (int i = 0; i < 6; i++){ vec4 q = uZones[i]; if (q.w > 0.0) z = max(z, q.w * smoothstep(q.z, q.z * 0.92 - 1.0, distance(p, q.xy))); } return z; }`;
export const SKYCOL = /* glsl */`
  uniform vec3 uSun; uniform float uNight;
  vec3 skyHaze(vec3 d){ float s = max(dot(d, uSun), 0.0); float az = max(dot(normalize(vec2(d.x, d.z) + 1e-5), normalize(uSun.xz)), 0.0);
    vec3 day = mix(vec3(0.30, 0.31, 0.44), vec3(0.98, 0.56, 0.31), az * az * 0.85) + vec3(1.35, 0.62, 0.20) * pow(s, 9.0) * 0.8;
    vec3 blue = mix(vec3(0.045, 0.068, 0.135), vec3(0.17, 0.11, 0.15), az * az);
    return mix(day, blue, uNight); }`;
export const ENV = /* glsl */`
  uniform float uTime, uFlow, uFogK; uniform vec3 uFocus, uFarS, uWandC; uniform sampler2D uFar; uniform mat4 uFarM; uniform vec4 uWand, uRoom, uRoomE;
  float inRoom(vec3 p){ vec2 d = p.xz - uRoom.xy, q = vec2(d.x * uRoom.z - d.y * uRoom.w, d.x * uRoom.w + d.y * uRoom.z); return smoothstep(0.25, -0.6, q.y) * step(-8.6, q.y) * smoothstep(3.65, 3.45, abs(q.x)) * step(p.y, 257.4) * step(253.0, p.y); }
  ${ZONE} ${SKYCOL}
  float farTap(ivec2 i, float z){ return texelFetch(uFar, clamp(i, ivec2(0), textureSize(uFar, 0) - 1), 0).r < z ? 0.0 : 1.0; }
  float farShadow(vec3 wp){ if (uFarS.z < 0.5) return 1.0; vec3 c = (uFarM * vec4(wp, 1.0)).xyz; if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0) return 1.0;
    vec2 g = c.xy * uFarS.xy - 0.5; ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);
    return mix(mix(farTap(i, c.z), farTap(i + ivec2(1,0), c.z), f.x), mix(farTap(i + ivec2(0,1), c.z), farTap(i + ivec2(1,1), c.z), f.x), f.y); }
  float sunShadow(float near, vec3 wp, vec3 n){ float w = smoothstep(34.0, 42.0, distance(wp.xz, uFocus.xz)); if (w <= 0.0) return near; return mix(near, farShadow(wp + n * 1.1 + uSun * 0.9), w); }
  float fogAmt(vec3 wp){ vec3 r = wp - cameraPosition; float d = length(r), b = 1.0 / 15.0; float e0 = exp(clamp(-(cameraPosition.y - ${SEA_Y.toFixed(1)}) * b, -30.0, 2.5)); float t = clamp(r.y * b, -9.0, 40.0);
    float g = abs(t) > 1e-3 ? (1.0 - exp(-t)) / t : 1.0; return 1.0 - exp(-(0.00030 * d + 0.0085 * e0 * d * g) * uFogK); }
  vec3 worldFog(vec3 c, vec3 wp){
    float z = zoneAt(wp.xz); float l = dot(c, vec3(0.3, 0.59, 0.11));
    c = mix(mix(vec3(l) * vec3(0.93, 0.98, 1.10), c, 0.74), c * 1.05, z);
#ifndef NO_RING
    for (int i = 0; i < 6; i++){ vec4 q = uZones[i]; if (q.w > 0.0) { float e = distance(wp.xz, q.xy) - q.z; c += vec3(1.0, 0.66, 0.28) * (i < 3 ? exp(-abs(e) * 0.55) * 0.5 : exp(-abs(e) * 7.0) * 0.42 + exp(-abs(e) * 1.6) * 0.045) * (1.0 - uLife); } }
#endif
    return mix(c, skyHaze(normalize(wp - cameraPosition)), fogAmt(wp)); }`;

export function installEnv() {
  const S = THREE.ShaderChunk;
  S.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogWorld;\n#endif';
  S.fog_vertex = '#ifdef USE_FOG\n vFogWorld = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
  S.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vFogWorld; uniform vec3 fogColor; uniform float fogDensity;\n' + ENV + '\n#endif';
  S.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = worldFog(gl_FragColor.rgb, vFogWorld);\n#endif';
  const at = S.lights_fragment_begin; const re = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]*?\)) : 1\.0;/;
  if (!re.test(at)) throw new Error('shadow hook not found');
  S.lights_fragment_begin = at.replace(re, '{ float sv = ( directLight.visible && receiveShadow ) ? $1 : 1.0;\n#ifdef USE_FOG\n sv = sunShadow(sv, vFogWorld, normalize((vec4(geometryNormal, 0.0) * viewMatrix).xyz));\n#endif\n directLight.color *= sv; }')
    // 指尖的光：只有一盞，直接寫進所有材質，不必開點光源
    + '\n#ifdef USE_FOG\n if (uWand.w > 0.0) { vec3 lv = uWand.xyz - vFogWorld; float ld = length(lv); vec3 wn = normalize((vec4(geometryNormal, 0.0) * viewMatrix).xyz); reflectedLight.directDiffuse += diffuseColor.rgb * uWandC * uWand.w * max(dot(wn, lv / ld) * 0.8 + 0.2, 0.0) / (0.6 + ld * ld) * smoothstep(16.0, 6.0, ld); }\n#endif\n';
  S.lights_fragment_end += `\n#if defined(USE_FOG) && !defined(NO_ROOM)\n if (uRoomE.w > 0.0) { float ir = uRoomE.w * inRoom(vFogWorld); if (ir > 0.0) { float ny = normalize((vec4(geometryNormal, 0.0) * viewMatrix).xyz).y; reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, diffuseColor.rgb * RECIPROCAL_PI * uRoomE.rgb * (0.86 + 0.34 * ny), ir); reflectedLight.indirectSpecular *= 1.0 - 0.82 * ir; } }\n#endif\n`;
  THREE.Material.prototype.onBeforeCompile = function (sh) { Object.assign(sh.uniforms, G); };
}
// 給自己改寫著色器的材質用
export function patch(mat, name, fn) {
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, G); fn(sh); };
  mat.customProgramCacheKey = () => name; return mat;
}

// 太陽停在六點不動，所以整張地圖的影子只要畫一次
export function bakeFarShadow(renderer, scene, size, spot) {
  const cam = spot ? new THREE.OrthographicCamera(-spot[3], spot[3], spot[3] * 0.375, -spot[3] * 0.375, 10, 6400) : new THREE.OrthographicCamera(-2350, 2350, 640, -460, 10, 6400), c = spot ? new THREE.Vector3(spot[0], spot[1], spot[2]) : new THREE.Vector3(75, 240, 80);
  cam.position.copy(c).addScaledVector(SUN, 3200); cam.lookAt(c); cam.updateMatrixWorld();
  const w = size, h = Math.round(size * 0.375), rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true }); rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  const pre = [renderer.getRenderTarget(), renderer.shadowMap.autoUpdate]; const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, fog: false });
  const old = scene.overrideMaterial, bg = scene.background; scene.overrideMaterial = m; scene.background = null; renderer.shadowMap.autoUpdate = false;
  const hid = []; scene.traverse(o => { if (o.isMesh && o.visible && (o.userData.noFar || !o.castShadow)) { hid.push(o); o.visible = false; } });
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(pre[0]); renderer.shadowMap.autoUpdate = pre[1]; scene.overrideMaterial = old; scene.background = bg; hid.forEach(o => { o.visible = true; });
  G.uFar.value = rt.depthTexture; G.uFarS.value.set(w, h, 1);
  G.uFarM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  return rt;
}
