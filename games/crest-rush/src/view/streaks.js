// 風切線：高速與氮氣時從鏡頭兩側掠過的細線。單一繪製呼叫，所有畫質都能開。
import * as THREE from 'three';

const N = 90;

export class Streaks {
  constructor() {
    const pos = new Float32Array(N * 4 * 3);
    const seed = new Float32Array(N * 4 * 3);
    const idx = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random();
      const b = Math.random();
      const c = Math.random();
      for (let k = 0; k < 4; k++) {
        pos.set([k & 1 ? 1 : -1, k & 2 ? 1 : 0, 0], (i * 4 + k) * 3);
        seed.set([a, b, c], (i * 4 + k) * 3);
      }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
    g.setIndex(idx);
    this.u = { uT: { value: 0 }, uA: { value: 0 }, uAsp: { value: 1 } };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: this.u,
        vertexShader: `attribute vec3 seed; uniform float uT, uA, uAsp; varying float vA;
          void main(){
            float ph = fract(seed.x + uT * (1.5 + seed.y * 1.6));
            float ang = seed.z * 6.2832;
            vec2 dir = vec2(cos(ang), sin(ang));
            float rad = 2.6 + 3.4 * seed.y;
            float z0 = -46.0 * (1.0 - ph) - 1.2;
            float len = 2.5 + 6.5 * uA;
            vec4 a = projectionMatrix * vec4(dir * rad, z0, 1.0);
            vec4 b = projectionMatrix * vec4(dir * rad, z0 - len, 1.0);
            vec2 sa = a.xy / a.w, sb = b.xy / b.w;
            vec2 d = normalize((sa - sb) * vec2(uAsp, 1.0) + 1e-5);
            vec2 n = vec2(-d.y / uAsp, d.x);
            vec2 q = mix(sb, sa, position.y) + n * position.x * 0.0021 * (0.35 + position.y);
            vA = uA * position.y * smoothstep(0.0, 0.25, ph) * step(seed.x, 0.25 + uA) * smoothstep(0.35, 0.8, length(q));
            gl_Position = vec4(q, 0.0, 1.0);
          }`,
        fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(vec3(0.75, 0.92, 1.0) * vA * 0.55, 1.0); }',
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.visible = false;
  }

  update(dt, amount, aspect) {
    this.u.uT.value = (this.u.uT.value + dt) % 100;
    this.u.uA.value = amount;
    this.u.uAsp.value = aspect;
    this.mesh.visible = amount > 0.02;
  }
}
