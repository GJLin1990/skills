// 甩尾留下的胎痕：一圈固定長度的小四邊形，用完從頭覆寫，幾秒後自己淡掉。
import * as THREE from 'three';
import { QUAKE_GLSL, U } from './env.js';

const COL = { pixel: '#3a2416', forest: '#2a170b', city: '#1a1214', tale: '#170b28', egypt: '#2a170c', ruins: '#0b0a12', snow: '#5f76ac' };

export class Skids {
  constructor(map, max) {
    this.max = max;
    this.n = 0;
    this.now = 0;
    this.last = [];
    const g = (this.geo = new THREE.BufferGeometry());
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.inf = new THREE.BufferAttribute(new Float32Array(max * 12), 3).setUsage(THREE.DynamicDrawUsage); // 橫向、濃度、出生時間
    g.setAttribute('position', this.pos).setAttribute('aI', this.inf);
    g.setIndex(Array.from({ length: max }, (_, i) => [0, 1, 2, 1, 3, 2].map((k) => i * 4 + k)).flat());
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: { uNow: { value: 0 }, uC: { value: new THREE.Color(COL[map]) }, uNight: U.uNight, uQuake: U.uQuake },
      vertexShader: QUAKE_GLSL + 'attribute vec3 aI; uniform float uNow; varying vec2 vI; void main() { float a = uNow - aI.z; vI = vec2(aI.x, aI.y * smoothstep(9.0, 5.0, a)); vec3 w = position; w.y += quakeTop(w.xz); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
      fragmentShader: 'varying vec2 vI; uniform vec3 uC; void main() { float t = smoothstep(1.0, 0.7, abs(vI.x)) * (0.72 + 0.28 * step(0.32, abs(vI.x))); gl_FragColor = vec4(uC, vI.y * t * 0.62); }',
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** 每幀呼叫：在側滑才留痕 */
  lay(i, ski, W, dist) {
    const L = (this.last[i] ??= { on: false, p: [[0, 0, 0, 0], [0, 0, 0, 0]] });
    const k = Math.min(1, Math.max(0, (Math.abs(ski.slip) - 0.13) * 5));
    const on = k > 0.05 && ski.imm > 0.1 && ski.speed > 7 && dist < 90;
    const { p, fwd, left, up } = ski;
    if (on && L.on && (p.x - L.x) ** 2 + (p.z - L.z) ** 2 < 0.5) return;
    [1, -1].forEach((m, j) => {
      const h = 0.13;
      const c = [0, 1, 2].map((a) => [p.x, p.y, p.z][a] + [left.x, left.y, left.z][a] * m * W.x + [fwd.x, fwd.y, fwd.z][a] * W.zr - [up.x, up.y, up.z][a] * 0.315);
      const a = [c[0] - left.x * h, c[1], c[2] - left.z * h, c[0] + left.x * h, c[1], c[2] + left.z * h, k];
      const b = L.p[j];
      if (on && L.on && (p.x - L.x) ** 2 + (p.z - L.z) ** 2 < 16) {
        const q = this.n++ % this.max;
        this.pos.array.set([b[0], b[1], b[2], b[3], b[4], b[5], a[0], a[1], a[2], a[3], a[4], a[5]], q * 12);
        this.inf.array.set([-1, b[6], this.now, 1, b[6], this.now, -1, a[6], this.now, 1, a[6], this.now], q * 12);
        this.pos.needsUpdate = this.inf.needsUpdate = true;
      }
      L.p[j] = a;
    });
    L.on = on;
    L.x = p.x;
    L.z = p.z;
  }

  update(dt) {
    this.now += dt;
    this.mat.uniforms.uNow.value = this.now;
  }

  clear() {
    this.inf.array.fill(0);
    this.inf.needsUpdate = true;
    this.last = [];
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
