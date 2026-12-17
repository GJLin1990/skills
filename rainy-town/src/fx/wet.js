// Wet ground: planar real-time reflection, puddles from a noise mask, animated raindrop ripples,
// plus the top-down "rain map" that knows which spots are sheltered (arcades, awnings) and how high the cover is.
import * as THREE from 'three';
import { fbm } from '../lib/util.js';

export function createWetSystem(renderer, { scale = 0.5 } = {}) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(Math.max(2, Math.floor(size.x * scale)), Math.max(2, Math.floor(size.y * scale)), {
    type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true,
  });
  const reflCam = new THREE.PerspectiveCamera();
  const texMatrix = new THREE.Matrix4();

  // tileable noise: R = large puddle shapes, G = finer breakup, B = micro grain
  const N = 256; const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    data[o] = fbm(x / N * 6, y / N * 6, 4, 5, 6) * 255; data[o + 1] = fbm(x / N * 14 + 3, y / N * 14, 4, 9, 14) * 255;
    data[o + 2] = fbm(x / N * 48, y / N * 48, 2, 13, 48) * 255; data[o + 3] = 255;
  }
  const noiseTex = new THREE.DataTexture(data, N, N); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true;

  const white = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); white.needsUpdate = true;
  const U = {
    uReflTex: { value: rt.texture }, uReflMatrix: { value: texMatrix }, uWetTime: { value: 0 }, uWetNoise: { value: noiseTex },
    uRainMap: { value: white }, uRainRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uReflOn: { value: 1 }, uRain: { value: 1 },
  };

  const PARS = /* glsl */`
    uniform sampler2D uReflTex; uniform mat4 uReflMatrix; uniform float uWetTime; uniform sampler2D uWetNoise;
    uniform sampler2D uRainMap; uniform vec4 uRainRect; uniform float uReflOn; uniform float uRain;
    uniform float uPuddleAmt; uniform float uWetAmt; uniform float uPlaneY;
    varying vec3 vWPos;
    float wHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec2 wHash2(vec2 p){ float n = wHash(p); return vec2(n, wHash(p + n * 31.7 + 17.1)); }
    // expanding rings from raindrops landing on standing water
    float gRingAcc;
    vec2 rippleLayer(vec2 uv, float t, float seed){
      vec2 cell = floor(uv), f = fract(uv); vec2 acc = vec2(0.0);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j)); vec2 rnd = wHash2(cell + o + seed);
        float life = fract(t * (0.75 + rnd.x * 0.6) + rnd.y * 9.0);
        vec2 d = o + 0.15 + 0.7 * rnd - f; float r = length(d);
        float w = r - life * 0.9;
        float ring = sin(w * 30.0) * exp(-w * w * 70.0) * (1.0 - life) * (1.0 - life);
        acc += d / max(r, 1e-3) * ring;
        gRingAcc += max(ring, 0.0);
      }
      return acc;
    }
    float wetExposure(vec2 wp){
      vec2 uv = (wp - uRainRect.xy) * uRainRect.zw;
      float e = texture2D(uRainMap, uv).r;
      float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
      return mix(1.0, e, inside);
    }
    float gWet, gPuddle, gRing; vec3 gWaterN;
  `;
  // runs after the normal map: darken + gloss the wet surface and flatten puddles into rippling mirrors
  const SURFACE = /* glsl */`
    {
      vec2 wp = vWPos.xz;
      float expo = wetExposure(wp);
      vec3 nz = texture2D(uWetNoise, wp * 0.047).rgb; vec3 nz2 = texture2D(uWetNoise, wp * 0.21 + 0.37).rgb;
      float pn = nz.r * 0.72 + nz2.g * 0.28;
      gWet = clamp(expo * 1.2, 0.0, 1.0) * uWetAmt;
      // paint is slightly raised and sheds water; dark asphalt sags into puddles
      float lum = dot(diffuseColor.rgb, vec3(0.333));
      gPuddle = smoothstep(0.40, 0.50, pn - lum * 0.10 + 0.03) * smoothstep(0.5, 0.95, expo) * uPuddleAmt;
      diffuseColor.rgb *= mix(1.0, 0.60, gWet);
      diffuseColor.rgb *= mix(1.0, 0.42, gPuddle);
      roughnessFactor = mix(roughnessFactor, 0.30 + 0.30 * nz2.b, gWet * 0.9);
      roughnessFactor = mix(roughnessFactor, 0.03, gPuddle);
      gRingAcc = 0.0;
      vec2 rip = (rippleLayer(wp * 1.7, uWetTime, 0.0) + rippleLayer(wp * 3.1 + 3.7, uWetTime * 1.17, 5.0) * 0.45) * uRain * smoothstep(0.3, 0.9, expo);
      gRing = gRingAcc * uRain * smoothstep(0.3, 0.9, expo);
      // a breath of wind shivering across the larger puddles
      vec2 wv = (texture2D(uWetNoise, wp * 0.9 + uWetTime * vec2(0.05, 0.03)).rg - 0.5) * 0.10;
      gWaterN = normalize(vec3(rip.x * 0.42 + wv.x, 1.0, rip.y * 0.42 + wv.y));
      vec3 vN = normalize((viewMatrix * vec4(gWaterN, 0.0)).xyz);
      normal = normalize(mix(normal, vN, gPuddle));
    }
  `;
  const REFLECT = /* glsl */`
    {
      vec3 V = normalize(cameraPosition - vWPos);
      vec3 nW = normalize(mix(normalize((vec4(normal, 0.0) * viewMatrix).xyz), gWaterN, gPuddle));
      float ndv = clamp(dot(nW, V), 0.0, 1.0);
      float fres = 0.05 + 0.95 * pow(1.0 - ndv, 3.6);
      vec4 rc = uReflMatrix * vec4(vWPos.x, uPlaneY, vWPos.z, 1.0);
      vec2 ruv = rc.xy / rc.w;
      float dist = length(cameraPosition - vWPos);
      float persp = 1.0 / (1.0 + dist * 0.12);
      ruv += nW.xz * vec2(0.10, 0.20) * persp * mix(0.45, 1.0, gPuddle);
      float rough = mix(1.0, 0.0, gPuddle);
      float lod = rough * 2.4;
      // wet, rough asphalt smears lights into long vertical streaks
      float streak = (0.012 + 0.05 * persp) * rough;
      vec3 refl = textureLod(uReflTex, ruv, lod).rgb * 0.34;
      refl += textureLod(uReflTex, ruv + vec2(0.0, streak), lod).rgb * 0.22;
      refl += textureLod(uReflTex, ruv - vec2(0.0, streak), lod).rgb * 0.22;
      refl += textureLod(uReflTex, ruv + vec2(0.0, streak * 2.3), lod + 0.6).rgb * 0.11;
      refl += textureLod(uReflTex, ruv - vec2(0.0, streak * 2.3), lod + 0.6).rgb * 0.11;
      float k = fres * mix(0.72 * gWet, 1.0, gPuddle) + 0.06 * gWet;
      outgoingLight = outgoingLight * (1.0 - k * 0.55) + refl * k * uReflOn;
      // the bright crests of the raindrop rings catch the sky
      outgoingLight += vec3(0.30, 0.35, 0.42) * clamp(gRing * 0.32, 0.0, 1.0) * (0.12 + 0.88 * gPuddle) * gWet;
    }
  `;

  const wetMaterials = [];
  // Turn a MeshStandardMaterial into a wet, reflective ground material.
  function patch(material, { puddles = 1, wet = 1, planeY = 0 } = {}) {
    material.userData.wet = true; wetMaterials.push(material);
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, U, { uPuddleAmt: { value: puddles }, uWetAmt: { value: wet }, uPlaneY: { value: planeY } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PARS)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + SURFACE)
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\n radiance *= 1.0 - max(gWet * 0.85, gPuddle);\n#endif')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= mix(1.0, 0.2, gWet);')
        .replace('#include <opaque_fragment>', REFLECT + '\n#include <opaque_fragment>');
    };
    material.customProgramCacheKey = () => 'wet' + puddles + '_' + wet + '_' + planeY;
    material.needsUpdate = true;
    return material;
  }

  // --- planar reflection pass -----------------------------------------------------------------------------------
  const _n = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _cam = new THREE.Vector3(), _view = new THREE.Vector3(), _look = new THREE.Vector3(), _target = new THREE.Vector3();
  const _rot = new THREE.Matrix4(), _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4();
  function render(scene, camera, hidden = [], planeY = 0) {
    if (U.uReflOn.value <= 0) return;
    _p.set(0, planeY, 0); _cam.setFromMatrixPosition(camera.matrixWorld);
    _view.subVectors(_p, _cam); if (_view.dot(_n) > 0) return;
    _view.reflect(_n).negate().add(_p);
    _rot.extractRotation(camera.matrixWorld);
    _look.set(0, 0, -1).applyMatrix4(_rot).add(_cam);
    _target.subVectors(_p, _look).reflect(_n).negate().add(_p);
    reflCam.position.copy(_view); reflCam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n); reflCam.lookAt(_target);
    reflCam.near = camera.near; reflCam.far = camera.far; reflCam.updateMatrixWorld();
    reflCam.projectionMatrix.copy(camera.projectionMatrix); reflCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    reflCam.projectionMatrix.elements[8] *= -1; reflCam.projectionMatrix.elements[12] *= -1;
    texMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    texMatrix.multiply(reflCam.projectionMatrix).multiply(reflCam.matrixWorldInverse);
    _plane.setFromNormalAndCoplanarPoint(_n, _p).applyMatrix4(reflCam.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const pm = reflCam.projectionMatrix;
    _q.x = (Math.sign(_clip.x) + pm.elements[8]) / pm.elements[0]; _q.y = (Math.sign(_clip.y) + pm.elements[9]) / pm.elements[5];
    _q.z = -1; _q.w = (1 + pm.elements[10]) / pm.elements[14];
    _clip.multiplyScalar(2 / _clip.dot(_q));
    pm.elements[2] = _clip.x; pm.elements[6] = _clip.y; pm.elements[10] = _clip.z + 1 - 0.003; pm.elements[14] = _clip.w;

    const vis = hidden.map(o => o.visible); hidden.forEach(o => { o.visible = false; });
    const prevRT = renderer.getRenderTarget(); const prevAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt); renderer.state.buffers.depth.setMask(true); renderer.clear();
    renderer.render(scene, reflCam);
    renderer.setRenderTarget(prevRT); renderer.shadowMap.autoUpdate = prevAuto;
    hidden.forEach((o, i) => { o.visible = vis[i]; });
  }

  // --- rain map: top-down height of everything static -> shelter mask + cover height ---------------------------------
  // rect = { x0, z0, w, d }. R = exposure to the sky (blurred), G = cover height / 32 m.
  function bakeRainMap(root, rect, res = 6) {
    const W = Math.min(1024, Math.ceil(rect.w * res)), H = Math.min(2048, Math.ceil(rect.d * res));
    const target = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    const cam = new THREE.OrthographicCamera(-rect.w / 2, rect.w / 2, rect.d / 2, -rect.d / 2, 0.1, 200);
    cam.position.set(rect.x0 + rect.w / 2, 120, rect.z0 + rect.d / 2); cam.up.set(0, 0, -1); cam.lookAt(rect.x0 + rect.w / 2, 0, rect.z0 + rect.d / 2); cam.updateMatrixWorld();
    // height packed into two 8-bit channels (0..64 m) so the read-back works on every GPU
    const hm = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
      vertexShader: 'varying float vY; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying float vY; void main(){ float v = clamp(vY / 64.0, 0.0, 1.0) * 65535.0; float hi = floor(v / 256.0); gl_FragColor = vec4(hi / 255.0, (v - hi * 256.0) / 255.0, 0.0, 1.0); }' });
    const tmp = new THREE.Scene(); const parent = root.parent; tmp.add(root); tmp.overrideMaterial = hm;
    const prevRT = renderer.getRenderTarget(); const prevAuto = renderer.shadowMap.autoUpdate; const prevCol = renderer.getClearColor(new THREE.Color()); const prevA = renderer.getClearAlpha();
    renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(tmp, cam);
    const buf = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(target, 0, 0, W, H, buf);
    renderer.setRenderTarget(prevRT); renderer.shadowMap.autoUpdate = prevAuto; renderer.setClearColor(prevCol, prevA);
    if (parent) parent.add(root); target.dispose(); hm.dispose();
    // rows come back bottom-up = +Z first (camera up is -Z): flip so v grows with +Z
    const height = new Float32Array(W * H), open = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = ((H - 1 - j) * W + i) * 4; const h = (buf[o] * 256 + buf[o + 1]) / 65535 * 64; height[j * W + i] = h; open[j * W + i] = h < 1.7 ? 1 : 0; }
    // separable box blur of the open-sky mask (rain blows a little way under cover)
    const rad = Math.max(1, Math.round(0.55 * res)); const tmpA = new Float32Array(W * H);
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < H; j++) { let s = 0; for (let i = -rad; i <= rad; i++) s += open[j * W + Math.min(W - 1, Math.max(0, i))]; for (let i = 0; i < W; i++) { tmpA[j * W + i] = s / (rad * 2 + 1); s += open[j * W + Math.min(W - 1, i + rad + 1)] - open[j * W + Math.max(0, i - rad)]; } }
      for (let i = 0; i < W; i++) { let s = 0; for (let j = -rad; j <= rad; j++) s += tmpA[Math.min(H - 1, Math.max(0, j)) * W + i]; for (let j = 0; j < H; j++) { open[j * W + i] = s / (rad * 2 + 1); s += tmpA[Math.min(H - 1, j + rad + 1) * W + i] - tmpA[Math.max(0, j - rad) * W + i]; } }
    }
    const out = new Uint8Array(W * H * 4);
    for (let k = 0; k < W * H; k++) { out[k * 4] = open[k] * 255; out[k * 4 + 1] = Math.min(255, Math.max(0, height[k]) / 32 * 255); out[k * 4 + 3] = 255; }
    const tex = new THREE.DataTexture(out, W, H); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    U.uRainMap.value = tex; U.uRainRect.value.set(rect.x0, rect.z0, 1 / rect.w, 1 / rect.d);
    return { tex, rect, W, H, height, open,
      heightAt(x, z) { const i = Math.floor((x - rect.x0) / rect.w * W), j = Math.floor((z - rect.z0) / rect.d * H); return (i < 0 || j < 0 || i >= W || j >= H) ? 0 : height[j * W + i]; },
      openAt(x, z) { const i = Math.floor((x - rect.x0) / rect.w * W), j = Math.floor((z - rect.z0) / rect.d * H); return (i < 0 || j < 0 || i >= W || j >= H) ? 1 : open[j * W + i]; } };
  }

  return {
    uniforms: U, patch, render, bakeRainMap, wetMaterials, target: rt,
    setSize(w, h) { rt.setSize(Math.max(2, Math.floor(w * scale)), Math.max(2, Math.floor(h * scale))); },
    update(t) { U.uWetTime.value = t; },
  };
}
