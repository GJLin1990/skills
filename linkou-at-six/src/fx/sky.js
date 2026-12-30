// 天空：夕陽與雲只算一次、存成全景圖（時間停住了，雲也不動），另備一張藍調時刻，結局時慢慢換過去
import * as THREE from 'three';
import { G, NOISE, SKYCOL, SEA_Y, SUN } from './env.js';
import { FAR } from '../world/data.js';

const EQ = /* glsl */`vec3 eqDir(vec2 uv){ float a = (uv.x - 0.5) * 6.2831853, e = (uv.y - 0.5) * 3.14159265; return vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)); }`;
const BAKE = /* glsl */`
  varying vec2 vUv; ${NOISE} ${SKYCOL} ${EQ}
  float cu(vec2 p){ float b = fbm(p * 0.55 + 3.1); float c = fbm(p * 1.25 + b * 1.4); return smoothstep(0.47, 0.80, c * 0.72 + b * 0.36); }
  float ci(vec2 p){ p = mat2(0.80, 0.60, -0.60, 0.80) * p; float w = fbm(p * vec2(0.5, 1.6)); return smoothstep(0.42, 0.92, fbm(p * vec2(0.55, 4.2) + w * 1.9)); }
  void main(){
    vec3 d = eqDir(vUv); float h = max(d.y, 0.0); float s = max(dot(d, uSun), 0.0);
    vec3 zen = mix(vec3(0.085, 0.165, 0.36), vec3(0.010, 0.022, 0.066), uNight), mid = mix(vec3(0.30, 0.34, 0.50), vec3(0.030, 0.052, 0.125), uNight);
    vec3 col = mix(skyHaze(normalize(vec3(d.x, 0.02, d.z))), mid, smoothstep(0.0, 0.22, h)); col = mix(col, zen, smoothstep(0.12, 0.85, h));
    col += mix(vec3(1.0, 0.50, 0.17), vec3(0.10, 0.05, 0.05), uNight) * (pow(s, 5.0) * 0.55 + pow(s, 40.0) * 0.9) * (1.0 - h * 0.7);
    if (d.y > 0.0) {
      vec2 p = d.xz / (h + 0.11) * 1.05; vec2 ls = normalize(uSun.xz) * 0.10; float fade = smoothstep(0.015, 0.16, h);
      float c1 = ci(p * 0.55); vec3 cc = mix(mix(vec3(0.60, 0.42, 0.50), vec3(1.55, 0.74, 0.40), pow(s, 1.4) * 0.8 + 0.2), vec3(0.055, 0.060, 0.11), uNight); col = mix(col, cc, c1 * 0.62 * fade);
      float a = cu(p), b = cu(p + ls), c = cu(p + ls * 2.4); float lit = clamp(1.05 - (b * 0.85 + c * 0.65) * 0.75, 0.0, 1.0);
      vec3 sh = mix(vec3(0.22, 0.19, 0.30), vec3(0.30, 0.21, 0.27), s), li = mix(vec3(0.95, 0.60, 0.50), vec3(2.6, 1.25, 0.55), pow(s, 2.0));
      vec3 cl = mix(mix(sh, li, lit * lit), vec3(0.028, 0.034, 0.070) + vec3(0.09, 0.045, 0.05) * lit * pow(s, 2.0), uNight);
      cl += mix(vec3(1.8, 0.85, 0.35), vec3(0.0), uNight) * pow(s, 14.0) * smoothstep(0.55, 0.12, a) * a * 4.0;
      col = mix(col, cl, a * 0.92 * fade);
      if (uNight > 0.5) { vec2 g = vec2(atan(d.z, d.x) * 180.0, d.y * 230.0); vec2 q = floor(g); float r = h21(q); float st = step(0.985, r) * smoothstep(0.42, 0.05, length(fract(g) - 0.5)); col += vec3(0.8, 0.9, 1.0) * st * (r - 0.98) * 45.0 * smoothstep(0.12, 0.4, h) * (1.0 - a); }
    }
    gl_FragColor = vec4(col, 1.0);
  }`;
export function createSky(renderer, W) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(); sc.add(quad);
  const uN = { value: 0 }; const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uSun: { value: SUN }, uNight: uN }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BAKE });
  mat.onBeforeCompile = () => {}; quad.material = mat;
  const bake = (n) => { uN.value = n; const rt = new THREE.WebGLRenderTarget(W, W / 2, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter }); renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(null); rt.texture.mapping = THREE.EquirectangularReflectionMapping; return rt; };
  const gold = bake(0), blue = bake(1); const pm = new THREE.PMREMGenerator(renderer); const envs = [pm.fromEquirectangular(gold.texture).texture, pm.fromEquirectangular(blue.texture).texture]; pm.dispose();
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uA: { value: gold.texture }, uB: { value: blue.texture } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`varying vec3 vD; uniform sampler2D uA, uB; ${SKYCOL}
      void main(){ vec3 d = normalize(vD); vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5);
        vec3 c = textureLod(uA, uv, 0.0).rgb; if (uNight > 0.0) c = mix(c, textureLod(uB, uv, 0.0).rgb, uNight); float s = dot(d, uSun);
        c += vec3(30.0, 15.0, 6.0) * smoothstep(0.99986, 0.99994, s) * (1.0 - uNight) + vec3(2.2, 1.0, 0.36) * pow(max(s, 0.0), 900.0) * (1.0 - uNight); gl_FragColor = vec4(c, 1.0); }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); mesh.frustumCulled = false; mesh.renderOrder = -100;
  return { mesh, envs, gold, blue };
}

// 台地外圍：真實的山谷、海岸丘陵和觀音山，浸在霧海裡
export function createFarLand() {
  const { nx, nz, step, h } = FAR; const pos = new Float32Array(nx * nz * 3), idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = FAR.x + i * step, z = FAR.z + j * step, o = (j * nx + i) * 3; const inn = x > -1960 && x < 2110 && z > -1640 && z < 1800; pos[o] = x; pos[o + 1] = h[j * nx + i] - (inn ? 70 : 0); pos[o + 2] = z; }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0x3a4a30, roughness: 1 }); m.envMapIntensity = 0.5; const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = false; mesh.castShadow = false; mesh.name = 'farland'; return mesh;
}
export function createFogSea() {
  const g = new THREE.PlaneGeometry(21000, 21000, 190, 190).rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { for (const k of [0, 2]) { const v = p.array[i * 3 + k] / 10500; p.array[i * 3 + k] = Math.sign(v) * Math.pow(Math.abs(v), 1.9) * 10500; } }
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uBase: { value: SEA_Y } },
    vertexShader: /* glsl */`uniform float uTime, uBase; varying vec3 vW; varying float vH; ${NOISE} void main(){ vec3 p = position; float t = uTime * 0.006; vH = fbm(p.xz * 0.0021 + t) * 0.65 + fbm(p.xz * 0.009 - t) * 0.35; p.y = uBase - 14.0 + vH * 34.0; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`varying vec3 vW; varying float vH; uniform highp sampler2D uHgt; uniform vec3 uHgtR; uniform float uTime, uFogK; ${NOISE} ${SKYCOL}
      void main(){ vec2 g = (vW.xz - uHgtR.xy) / uHgtR.z; ivec2 sz = textureSize(uHgt, 0); float a = 1.0; if (all(greaterThan(g, vec2(1.0))) && all(lessThan(g, vec2(sz) - 2.0))) { ivec2 i = ivec2(floor(g)); vec2 f = fract(g); float y = mix(mix(texelFetch(uHgt, i, 0).r, texelFetch(uHgt, i + ivec2(1,0), 0).r, f.x), mix(texelFetch(uHgt, i + ivec2(0,1), 0).r, texelFetch(uHgt, i + ivec2(1,1), 0).r, f.x), f.y); a = smoothstep(0.0, 34.0, vW.y - y); }
        vec2 q = vW.xz * 0.0035 + uTime * 0.004; float n = fbm(q), n2 = fbm(q + uSun.xz * 0.16); float lit = clamp(0.5 + (n - n2) * 2.6 + (vH - 0.5) * 1.3, 0.0, 1.0);
        vec3 d = normalize(vW - cameraPosition); float s = pow(max(dot(d, uSun), 0.0), 4.0);
        vec3 c = mix(mix(vec3(0.34, 0.31, 0.43), vec3(0.98, 0.66, 0.46), lit), vec3(0.035, 0.05, 0.10) + 0.05 * lit, uNight); c += vec3(1.3, 0.6, 0.2) * s * lit * (1.0 - uNight);
        float dist = length(vW - cameraPosition); c = mix(c, skyHaze(d), 1.0 - exp(-dist * 0.00016)); gl_FragColor = vec4(c, a * (0.90 + 0.1 * n) * smoothstep(4.0, 60.0, dist)); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.userData.noFar = true; mesh.name = 'fogsea'; return mesh;
}
