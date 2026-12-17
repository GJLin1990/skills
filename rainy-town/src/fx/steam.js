// Rising steam / incense smoke puffs: one instanced, camera-facing mesh for every emitter in town.
import * as THREE from 'three';

export function createSteam(emitters, { per = 7 } = {}) {
  const n = Math.max(1, emitters.length * per);
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  const org = new Float32Array(n * 3), seed = new Float32Array(n * 4);
  emitters.forEach((e, i) => { for (let k = 0; k < per; k++) { const o = (i * per + k); org[o * 3] = e.pos.x; org[o * 3 + 1] = e.pos.y; org[o * 3 + 2] = e.pos.z; seed[o * 4] = Math.random(); seed[o * 4 + 1] = Math.random(); seed[o * 4 + 2] = k / per; seed[o * 4 + 3] = e.kind === 'incense' ? 1 : 0; } });
  g.setAttribute('aOrg', new THREE.InstancedBufferAttribute(org, 3)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = emitters.length * per;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0.92, 0.9, 0.86) } }, transparent: true, depthWrite: false, fog: false,
    vertexShader: /* glsl */`
      attribute vec3 aOrg; attribute vec4 aSeed; uniform float uTime; varying vec2 vUv; varying float vA; varying float vSeed;
      void main(){
        float inc = aSeed.w; float life = fract(uTime * mix(0.22, 0.12, inc) * (0.8 + 0.4 * aSeed.x) + aSeed.z + aSeed.y);
        float rise = mix(1.9, 3.2, inc) * life;
        vec3 c = aOrg + vec3((aSeed.x - 0.5) * 0.25 + sin(uTime * 0.9 + aSeed.y * 20.0) * 0.12 * life - 0.55 * life * life, rise, (aSeed.y - 0.5) * 0.25 + 0.3 * life * life);
        float s = mix(0.22, mix(1.2, 0.7, inc), life);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 p = c + (right * position.x + up * position.y) * s;
        vA = smoothstep(0.0, 0.12, life) * (1.0 - life) * (1.0 - life) * mix(0.5, 0.34, inc);
        vUv = uv; vSeed = aSeed.x * 10.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying float vA; varying float vSeed; uniform vec3 uColor;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec2 q = vUv - 0.5; float r = length(q) * 2.0;
        float a = smoothstep(1.0, 0.1, r) * (0.55 + 0.6 * n(vUv * 3.5 + vSeed)) * vA;
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 18; mesh.name = 'steam';
  return { mesh, update(t) { mat.uniforms.uTime.value = t; } };
}
