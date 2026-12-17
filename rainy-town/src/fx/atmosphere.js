// Overcast rainy sky, layered misty mountains, and a custom height-fog that replaces three's fog chunks globally.
import * as THREE from 'three';
import { fbm } from '../lib/util.js';

// Direction (world) of the pale break in the clouds: the street points at it, like the sun in a one-point composition.
export const GLOW_DIR = new THREE.Vector3(0.10, 0.17, -1).normalize();
export const FOG_COLOR = new THREE.Color(0.285, 0.335, 0.365);

const glsl = v => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

// Analytic exponential height fog + directional brightening toward the cloud break. Applied to every built-in material.
export function installFog() {
  THREE.ShaderChunk.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorld;
#endif`;
  THREE.ShaderChunk.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogWorld = cameraPosition + transpose( mat3( viewMatrix ) ) * mvPosition.xyz;
#endif`;
  THREE.ShaderChunk.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogWorld;
  uniform float fogDensity;
  vec3 applyRainFog( vec3 col, vec3 worldPos ) {
    vec3 ray = worldPos - cameraPosition;
    float dist = length( ray );
    vec3 dir = ray / max( dist, 1e-4 );
    const float B = 0.085;
    float dy = dir.y;
    float integ = abs( dy ) > 1e-3 ? ( 1.0 - exp( - B * dy * dist ) ) / ( B * dy ) : dist;
    float eff = dist * 0.5 + 0.95 * exp( - B * max( cameraPosition.y, 0.0 ) ) * integ;
    float f = 1.0 - exp( - pow( fogDensity * eff, 1.35 ) );
    float glow = pow( max( dot( dir, ${glsl(GLOW_DIR)} ), 0.0 ), 5.0 );
    float up = smoothstep( -0.05, 0.6, dir.y );
    vec3 fc = fogColor * ( 1.0 + 0.12 * up ) + vec3( 0.10, 0.09, 0.065 ) * glow;
    return mix( col, fc, f );
  }
#endif`;
  THREE.ShaderChunk.fog_fragment = /* glsl */`
#ifdef USE_FOG
  gl_FragColor.rgb = applyRainFog( gl_FragColor.rgb, vFogWorld );
#endif`;
}

const NOISE = /* glsl */`
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03 + 17.1; a *= 0.5; } return s; }
`;

export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    uniforms: { uTime: { value: 0 }, uFog: { value: FOG_COLOR.clone() }, uGlow: { value: GLOW_DIR.clone() } },
    vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir; uniform float uTime; uniform vec3 uFog; uniform vec3 uGlow;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 zen = vec3(0.135, 0.165, 0.205);
        vec3 hor = uFog * 1.18;
        vec3 col = mix(hor, zen, pow(smoothstep(0.0, 0.85, h), 0.5));
        vec2 p = d.xz / (h + 0.20);
        float t = uTime;
        float c1 = fbm(p * 0.9 + vec2(t * 0.010, t * 0.004));
        float c2 = fbm(p * 2.6 + vec2(-t * 0.018, t * 0.006) + 7.3);
        float body = smoothstep(0.34, 0.74, c1 * 0.68 + c2 * 0.32);
        // heavy, hand-painted rain clouds: darker bellies, pale torn edges
        col = mix(col, col * 0.58 + vec3(0.01, 0.018, 0.032), body * 0.85 * smoothstep(0.0, 0.3, h));
        float edge = smoothstep(0.20, 0.0, abs(c1 * 0.68 + c2 * 0.32 - 0.40));
        col += vec3(0.085, 0.09, 0.085) * edge * smoothstep(0.04, 0.4, h);
        // the break in the clouds down the street
        float g = max(dot(d, uGlow), 0.0);
        col += vec3(0.25, 0.235, 0.18) * pow(g, 12.0) * (0.45 + 0.55 * c2) + vec3(0.07, 0.07, 0.065) * pow(g, 2.5);
        col = mix(col, uFog, smoothstep(0.05, -0.03, d.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -100; mesh.name = 'sky';
  return { mesh, update(t) { mat.uniforms.uTime.value = t; } };
}

// Layered ridgelines that fade into the mist. Not fogged by the scene fog: the haze is painted in.
export function createMountains() {
  const group = new THREE.Group(); group.name = 'mountains';
  const layers = [
    { r: 210, h: 40, base: -6, seed: 3, col: [0.135, 0.215, 0.185], haze: 0.34, rough: 1.0, arc: [-2.7, -0.44], gap: 0.45 },
    { r: 370, h: 120, base: -10, seed: 11, col: [0.15, 0.235, 0.235], haze: 0.52, rough: 0.6, arc: [-3.6, 0.5], peak: [-1.69, 0.62, 0.30] },
    { r: 560, h: 200, base: -10, seed: 23, col: [0.20, 0.28, 0.30], haze: 0.70, rough: 0.35, arc: [0, 6.2832], peak: [-1.36, 0.5, 0.42] },
    { r: 800, h: 300, base: -10, seed: 37, col: [0.25, 0.33, 0.37], haze: 0.84, rough: 0.2, arc: [0, 6.2832] },
  ];
  layers.forEach((L, li) => {
    const n = 220; const pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = L.arc[0] + (L.arc[1] - L.arc[0]) * i / n;
      const edge = Math.min(1, Math.min(i, n - i) / 14);
      let hgt = fbm(a * 2.2 + L.seed, L.seed * 1.7, 5, L.seed) * 1.5 - 0.25;
      hgt = Math.max(0.05, hgt) + (fbm(a * 46, 3.1, 2, L.seed + 5) - 0.5) * 0.045 * L.rough;
      const toStreet = Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2)));
      const gap = L.gap ? L.gap + (1 - L.gap) * Math.min(1, toStreet / 0.5) : 1;
      if (L.peak) { const d = Math.atan2(Math.sin(a - L.peak[0]), Math.cos(a - L.peak[0])) / L.peak[2]; hgt += L.peak[1] * Math.exp(-d * d); }
      const y = L.base + L.h * hgt * gap * (L.arc[1] - L.arc[0] > 6 ? 1 : edge);
      const x = Math.cos(a) * L.r, z = Math.sin(a) * L.r;
      pos.push(x, L.base - 30, z, x, y, z); uv.push(i / n * 60, 0, i / n * 60, 1);
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: false,
      uniforms: { uCol: { value: new THREE.Color(...L.col) }, uFog: { value: FOG_COLOR.clone() }, uHaze: { value: L.haze }, uTime: { value: 0 }, uTop: { value: L.h }, uSeed: { value: L.seed } },
      vertexShader: /* glsl */`varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv; varying vec3 vW; uniform vec3 uCol, uFog; uniform float uHaze, uTime, uTop, uSeed;
        ${NOISE}
        void main(){
          float hh = clamp((vW.y + 6.0) / uTop, 0.0, 1.0);
          // painted forest canopy: clumps of lighter and darker green
          float cl = fbm(vec2(vUv.x * 5.0 + uSeed, vW.y * 0.09));
          float cl2 = fbm(vec2(vUv.x * 19.0, vW.y * 0.33 + uSeed));
          vec3 c = uCol * (0.74 + 0.5 * cl) + vec3(0.02, 0.035, 0.0) * (cl2 - 0.5) * 2.0;
          // drifting mist banks lying in the valleys
          float band = fbm(vec2(vUv.x * 2.2 - uTime * 0.006 + uSeed, vW.y * 0.045 - uTime * 0.002));
          float mist = smoothstep(0.42, 0.78, band) * (1.0 - hh * 0.55);
          float haze = clamp(uHaze + (1.0 - hh) * 0.20 + mist * 0.38, 0.0, 1.0);
          c = mix(c, uFog * 1.06, haze);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -90 + li * -1; group.add(mesh);
  });
  return { group, update(t) { for (const c of group.children) c.material.uniforms.uTime.value = t; } };
}
