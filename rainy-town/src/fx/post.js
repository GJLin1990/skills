// Post chain: scene (+N8AO ambient occlusion) -> bloom -> filmic tone map + colour grade -> SMAA.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { N8AOPass } from 'n8ao';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uExposure: { value: 1.0 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uShadowTint: { value: new THREE.Vector3(0.38, 0.48, 0.6) }, uHighTint: { value: new THREE.Vector3(0.55, 0.52, 0.47) },
    uContrast: { value: 0.2 }, uVibrance: { value: 0.4 }, uVignette: { value: 0.26 }, uGloom: { value: 0.0 }, uSat: { value: 1.0 }, uGrain: { value: 0.016 }, uFade: { value: 1.0 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uExposure, uTime, uContrast, uVibrance, uVignette, uGrain, uFade, uGloom, uSat; uniform vec2 uRes; uniform vec3 uShadowTint, uHighTint;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 uv = vUv; vec2 q = uv - 0.5;
      // a whisper of lens fringing toward the corners
      float ca = dot(q, q) * 0.0022;
      vec3 c = vec3(texture2D(tDiffuse, uv + q * ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - q * ca).b);
      c = aces(c * uExposure);
      c = pow(c, vec3(1.0 / 2.2));
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      // split toning: cool teal shadows, warm paper-lantern highlights
      c += (uShadowTint - 0.5) * (1.0 - l) * (1.0 - l) * 0.30;
      c += (uHighTint - 0.5) * l * l * 0.16;
      // overcast gloom: drain colour from everything that is not a light source, and lean it toward slate blue
      float lit = smoothstep(0.42, 0.85, max(c.r, max(c.g, c.b)));
      vec3 slate = vec3(l) * vec3(0.90, 0.985, 1.07);
      c = mix(mix(c, slate, uGloom), c, lit);
      c += vec3(0.010, 0.020, 0.036) * (1.0 - l) * (1.0 - l);   // cool rain air in the shadows
      c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
      c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uSat);
      float l2 = dot(c, vec3(0.299, 0.587, 0.114));
      float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
      c = mix(vec3(l2), c, 1.0 + uVibrance * (1.0 - sat));
      float v = smoothstep(0.92, 0.22, length(q * vec2(1.0, 0.86)));
      c *= mix(1.0 - uVignette, 1.0, v);
      c += (hash(uv * uRes + fract(uTime) * 91.7) - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0) * uFade, 1.0);
    }`,
};

export function createPost(renderer, scene, camera, { ao = true, smaa = true, bloom = true } = {}) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(1); composer.setSize(size.x, size.y);
  const n8 = new N8AOPass(scene, camera, size.x, size.y);
  const cfg = n8.configuration;
  cfg.aoRadius = 1.3; cfg.distanceFalloff = 1.0; cfg.intensity = ao ? 2.4 : 0; cfg.aoSamples = 12; cfg.denoiseSamples = 6; cfg.denoiseRadius = 10;
  cfg.halfRes = true; cfg.gammaCorrection = false; cfg.color = new THREE.Color(0.02, 0.035, 0.06); cfg.screenSpaceRadius = false;
  composer.addPass(n8);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.3, 0.6, 1.05);
  bloomPass.enabled = bloom; composer.addPass(bloomPass);
  const grade = new ShaderPass(GradeShader); composer.addPass(grade);
  let smaaPass = null;
  if (smaa) { smaaPass = new SMAAPass(); composer.addPass(smaaPass); }
  return {
    composer, n8, bloomPass, grade, smaaPass,
    setSize(w, h) { composer.setSize(w, h); grade.uniforms.uRes.value.set(w, h); },
    render(time) { grade.uniforms.uTime.value = time; composer.render(); },
  };
}
