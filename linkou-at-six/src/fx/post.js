// 電影感後製：光束（體積光）→ 泛光 → 電影色調 → 暗角、顆粒、上下黑邊
import * as THREE from 'three';
import { G, SKYCOL, ZONE, SEA_Y, SUN } from './env.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export function createPost(renderer, scene, camera, Q) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc.add(quad);
  const mk = (fs, u, o = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...o }); return m; };
  const pass = (m, rt, clear = false) => { quad.material = m; renderer.setRenderTarget(rt); if (clear) renderer.clear(); renderer.render(sc, cam); };
  let main, vol, ao, mips = [];
  const HF = { type: THREE.HalfFloatType, depthBuffer: false };
  const uV = { tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uF: { value: 0 }, uK: { value: 1 } };
  const volM = mk(/* glsl */`varying vec2 vUv; uniform highp sampler2D tDepth; uniform sampler2D uFar; uniform mat4 uInv, uFarM; uniform vec3 uCam, uFarS; uniform float uF, uK, uFogK, uTime; ${ZONE} ${SKYCOL}
    float sh(vec3 p){ vec3 c = (uFarM * vec4(p, 1.0)).xyz; if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0) return 1.0; return texelFetch(uFar, ivec2(c.xy * uFarS.xy), 0).r < c.z - 0.0002 ? 0.0 : 1.0; }
    void main(){ float d = texture2D(tDepth, vUv).r; vec4 w = uInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec3 r = w.xyz / w.w - uCam; float L = length(r); r /= L; L = min(L, 520.0);
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)) + uF * 0.618)); float a = 0.0; vec3 e = vec3(0.0); const int N = ${Q.vol || 1};
      for (int i = 0; i < N; i++){ float t0 = float(i) / float(N), t1 = float(i + 1) / float(N); float s0 = L * t0 * t0, s1 = L * t1 * t1, t = mix(s0, s1, j); vec3 p = uCam + r * t; float den = 0.0011 + 0.012 * exp(-max(p.y - ${SEA_Y.toFixed(1)}, -10.0) / 17.0); a += sh(p) * den * (s1 - s0) * exp(-t * 0.0022); }
      float m = dot(r, uSun), g = 0.72; float ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * m, 1.5) * 0.22 + 0.075; gl_FragColor = vec4(vec3(1.0, 0.60, 0.29) * a * ph * 2.6 * uK * (1.0 - uNight), 1.0); }`, uV);
  const uA = { tDepth: { value: null }, uP: { value: new THREE.Matrix4() }, uPi: { value: new THREE.Matrix4() }, uR: { value: new THREE.Vector2() }, uF: { value: 0 } };
  const aoM = mk(/* glsl */`varying vec2 vUv; uniform highp sampler2D tDepth; uniform mat4 uP, uPi; uniform vec2 uR; uniform float uF;
    vec3 vp(vec2 u){ float d = texture2D(tDepth, u).r; vec4 p = uPi * vec4(u * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    void main(){ vec2 cu = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * uR; vec3 p = vp(cu); float z = -p.z; if (z > 160.0) { gl_FragColor = vec4(1.0, z / 200.0, 0.0, 1.0); return; } vec3 dx1 = vp(cu + vec2(uR.x, 0.0)) - p, dx2 = p - vp(cu - vec2(uR.x, 0.0)), dy1 = vp(cu + vec2(0.0, uR.y)) - p, dy2 = p - vp(cu - vec2(0.0, uR.y)); vec3 dx = abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, dy = abs(dy1.z) < abs(dy2.z) ? dy1 : dy2; vec3 n = normalize(cross(dx, dy));
      float rad = mix(0.42, 3.0, smoothstep(6.0, 90.0, z)); float sr = rad * uP[1][1] / z * 0.5; sr = min(sr, 0.22); float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832; float o = 0.0; const int N = ${Q.ao || 1};
      for (int i = 0; i < N; i++){ float t = (float(i) + 0.6) / float(N), a = a0 + float(i) * 2.39996; vec2 s = vec2(cos(a) * uR.x / uR.y, sin(a)) * sr * t; vec2 su = (floor((cu + s) / uR) + 0.5) * uR; if (su.x < 0.0 || su.y < 0.0 || su.x > 1.0 || su.y > 1.0) continue; vec3 v = vp(su) - p; float d2 = dot(v, v); o += max(dot(v, n) - 0.012 * z * 0.12 - 0.01, 0.0) / (d2 + 0.02) * smoothstep(rad * rad * 1.6, rad * rad * 0.3, d2) * rad; }
      gl_FragColor = vec4(clamp(1.0 - o * 1.15 / float(N), 0.0, 1.0), z / 200.0, 0.0, 1.0); }`, uA);
  const dn = mk(/* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c = texture2D(t, vUv).rgb * 4.0; c += texture2D(t, vUv + px * vec2(-1.0, -1.0)).rgb + texture2D(t, vUv + px * vec2(1.0, -1.0)).rgb + texture2D(t, vUv + px * vec2(-1.0, 1.0)).rgb + texture2D(t, vUv + px).rgb; c /= 8.0; if (th > 0.0) { c = min(c, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(th * 0.6, th * 1.7, l); } gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
  const up = mk(/* glsl */`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c = texture2D(t, vUv).rgb * 4.0; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { if (i == 0 && j == 0) continue; c += texture2D(t, vUv + px * vec2(float(i), float(j))).rgb * (i == 0 || j == 0 ? 2.0 : 1.0); } gl_FragColor = vec4(c / 16.0 * k, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
  const uF = { tC: { value: null }, tV: { value: null }, tB: { value: null }, tA: { value: null }, uAp: { value: new THREE.Vector2() }, uE: { value: 0.92 }, uBar: { value: 0 }, uFade: { value: 1 }, uAoK: { value: 1 }, uFocusFx: { value: 0 }, uHurt: { value: 0 }, uAsp: { value: 1 }, uSunP: { value: new THREE.Vector3() }, uPx: { value: new THREE.Vector2() }, uT: { value: 0 }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) } };
  const fin = mk(/* glsl */`varying vec2 vUv; uniform sampler2D tC, tV, tB, tA; uniform vec2 uAp; uniform float uAoK, uE, uBar, uFade, uFocusFx, uHurt, uAsp, uT, uNight; uniform vec3 uSunP; uniform vec2 uPx; uniform vec4 uFlash;
    vec3 aces(vec3 v){ v = mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777) * v; vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602) * (a / b), 0.0, 1.0); }
    float hs(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){ vec2 q = vUv - 0.5; float r2 = dot(q, q); float ca = r2 * (0.0035 + 0.010 * uFocusFx + 0.02 * uHurt); vec3 c = vec3(texture2D(tC, vUv + q * ca).r, texture2D(tC, vUv).g, texture2D(tC, vUv - q * ca).b);
      ${Q.ao ? `{ vec2 a0 = texture2D(tA, vUv).rg; float z0 = a0.g * 200.0, s = 0.0, w = 0.0; for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) { vec2 q = texture2D(tA, vUv + (vec2(float(i), float(j)) - 0.5) * uAp).rg; float k = 1.0 / (0.02 + abs(q.g * 200.0 - z0) / (0.02 * z0 + 0.05)); s += q.r * k; w += k; } float o = s / w; o = mix(1.0, o, uAoK * smoothstep(155.0, 70.0, z0)); float lm = dot(c, vec3(0.3, 0.59, 0.11)); c *= mix(o * o, 1.0, smoothstep(0.5, 3.0, lm) * 0.6); }` : ''}
      vec3 v = texture2D(tV, vUv).rgb * 0.4 + (texture2D(tV, vUv + uPx * vec2(1.5, 0.5)).rgb + texture2D(tV, vUv + uPx * vec2(-1.5, -0.5)).rgb + texture2D(tV, vUv + uPx * vec2(-0.5, 1.5)).rgb + texture2D(tV, vUv + uPx * vec2(0.5, -1.5)).rgb) * 0.15;
      vec3 b = texture2D(tB, vUv).rgb; c += v; c = mix(c, b, 0.075) + b * 0.055;
      if (uSunP.z > 0.0) { vec2 s = uSunP.xy, d = (vUv - s) * vec2(uAsp, 1.0); vec2 g1 = (vUv - 0.5 + (s - 0.5) * 0.45) * vec2(uAsp, 1.0), g2 = (vUv - 0.5 + (s - 0.5) * 0.85) * vec2(uAsp, 1.0); c += uSunP.z * (vec3(0.45, 0.20, 0.07) * exp(-length(d) * 3.4) + vec3(0.10, 0.045, 0.02) * exp(-abs(d.y) * 46.0) * exp(-abs(d.x) * 1.7) + vec3(0.020, 0.028, 0.045) * smoothstep(0.10, 0.085, length(g1)) + vec3(0.045, 0.022, 0.018) * smoothstep(0.055, 0.02, length(g2))); }
      c = mix(c, uFlash.rgb, uFlash.a); c = aces(c * uE * 1.75); c = pow(c, vec3(1.0 / 2.2)); float l = dot(c, vec3(0.299, 0.587, 0.114));
      c += mix(vec3(-0.018, 0.004, 0.032), vec3(-0.010, 0.0, 0.028), uNight) * (1.0 - l) * (1.0 - l); c += vec3(0.022, 0.006, -0.020) * l * l * (1.0 - uNight); c = mix(c, c * c * (3.0 - 2.0 * c), 0.26); l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, 1.10);
      c = mix(c, vec3(l) * vec3(0.80, 0.86, 1.06), 0.30 * uFocusFx * smoothstep(0.02, 0.30, r2)); float vg = smoothstep(0.95, 0.25, length(q * vec2(1.0, 0.9))); c *= mix(0.62 - 0.25 * uFocusFx, 1.0, vg); c = mix(c, vec3(0.16, 0.09, 0.26), uHurt * smoothstep(0.08, 0.42, r2) * 0.75);
      c += (hs(gl_FragCoord.xy + fract(uT) * 517.0) - 0.5) * 0.020; float bar = step(uBar, vUv.y) * step(uBar, 1.0 - vUv.y); gl_FragColor = vec4(clamp(c, 0.0, 1.0) * uFade * bar, 1.0); }`, uF);
  const v3 = new THREE.Vector3(), size = new THREE.Vector2(); let fr = 0, sunVis = 0;
  function resize() {
    renderer.getDrawingBufferSize(size); const w = Math.max(2, size.x | 0), h = Math.max(2, size.y | 0); [main, vol, ao, ...mips].forEach(r => r && r.dispose());
    main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: Q.msaa, depthBuffer: true }); main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    vol = new THREE.WebGLRenderTarget(Math.max(1, w * Q.volRes | 0), Math.max(1, h * Q.volRes | 0), HF); if (Q.ao) { ao = new THREE.WebGLRenderTarget(w >> 1, h >> 1, HF); uA.uR.value.set(1 / w, 1 / h); uF.uAp.value.set(2 / w, 2 / h); } mips = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < 6 && a > 3 && b > 3; i++) { mips.push(new THREE.WebGLRenderTarget(a, b, HF)); a >>= 1; b >>= 1; } uF.uAsp.value = w / h; uF.uPx.value.set(1 / vol.width, 1 / vol.height);
  }
  function render(t, sunClear = 1) {
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
    if (Q.ao) { uA.tDepth.value = main.depthTexture; uA.uP.value.copy(camera.projectionMatrix); uA.uPi.value.copy(camera.projectionMatrixInverse); pass(aoM, ao); uF.tA.value = ao.texture; }
    if (Q.vol) { uV.tDepth.value = main.depthTexture; uV.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); uV.uCam.value.setFromMatrixPosition(camera.matrixWorld); uV.uF.value = fr++ % 8; pass(volM, vol); }
    dn.uniforms.t.value = main.texture; dn.uniforms.px.value.set(1 / main.width, 1 / main.height); dn.uniforms.th.value = 1.25; pass(dn, mips[0]); dn.uniforms.th.value = 0; for (let i = 1; i < mips.length; i++) { dn.uniforms.t.value = mips[i - 1].texture; dn.uniforms.px.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height); pass(dn, mips[i]); }
    const ac = renderer.autoClear; renderer.autoClear = false; for (let i = mips.length - 1; i > 0; i--) { up.uniforms.t.value = mips[i].texture; up.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); up.uniforms.k.value = 0.9; pass(up, mips[i - 1]); } renderer.autoClear = ac;
    v3.setFromMatrixPosition(camera.matrixWorld).addScaledVector(SUN, 1000).project(camera); const on = v3.z < 1 && Math.abs(v3.x) < 1.25 && Math.abs(v3.y) < 1.25; sunVis += ((on ? sunClear * (1 - G.uNight.value) : 0) - sunVis) * 0.15; uF.uSunP.value.set(v3.x * 0.5 + 0.5, v3.y * 0.5 + 0.5, sunVis);
    uF.tC.value = main.texture; uF.tV.value = vol.texture; uF.tB.value = mips[0].texture; uF.uT.value = t; pass(fin, null);
  }
  return { resize, render, u: uF, volU: uV };
}
