// 氮氣補給：藍色的電池，每張地圖都長一樣，跟障礙物一眼就分得開。
// 電池永遠把閃電那一面朝著鏡頭，左右輕輕晃，後面有一圈藍光。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from './env.js';
import { paint, solidMaterial } from './solid.js';

const BLUE = '#1585ff';
let geo;
/** 圓圓的藍色電池：白色的頭尾、亮藍的電量、立體的閃電 */
export function batteryGeometry() {
  if (geo) return geo;
  const box = (w, h, d, r, y, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, r).translate(0, y, 0);
  const s = new THREE.Shape();
  [[0.07, 0.30], [-0.20, -0.055], [-0.03, -0.055], [-0.09, -0.32], [0.20, 0.055], [0.03, 0.055]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const bolt = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 1 });
  const front = bolt.clone().translate(0, 0, 0.27);
  const back = bolt.clone().translate(0, 0, 0.27).rotateY(Math.PI);
  geo = mergeGeometries([
    paint(box(0.80, 0.80, 0.56, 0.17, 0, 2), BLUE, { rough: 0.22, glow: 0.6 }),
    paint(box(0.86, 0.19, 0.62, 0.09, 0.42), '#f3f8ff', { rough: 0.3 }),
    paint(box(0.86, 0.19, 0.62, 0.09, -0.42), '#f3f8ff', { rough: 0.3 }),
    paint(box(0.36, 0.16, 0.30, 0.06, 0.555, 1), '#ffcf3f', { rough: 0.25, metal: 0.4 }),
    paint(front, '#ffffff', { rough: 0.35, glow: 1.5 }),
    paint(back, '#ffffff', { rough: 0.35, glow: 1.5 }),
  ]);
  geo.userData.shared = true; // 換地圖時不要釋放
  return geo;
}

const m4 = new THREE.Matrix4();
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const q4 = new THREE.Quaternion();
const eu = new THREE.Euler(0, 0, 0, 'YXZ');

export class Batteries {
  constructor(pickups) {
    this.pickups = pickups;
    this.mesh = new THREE.InstancedMesh(batteryGeometry(), solidMaterial(), pickups.length);
    this.mesh.frustumCulled = false;
    this.halo = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: U.uTime },
        vertexShader: 'varying vec2 vU; varying float vF; void main() { vU = uv * 2.0 - 1.0; vec3 c = instanceMatrix[3].xyz; float s = length(instanceMatrix[0].xyz); vec4 q = viewMatrix * vec4(c, 1.0); vF = smoothstep(150.0, 90.0, -q.z); q.xy += position.xy * 2.7 * s; q.z -= 0.45 * s; gl_Position = projectionMatrix * q; }',
        fragmentShader: 'varying vec2 vU; varying float vF; uniform float uTime; void main() { float r = length(vU); float ring = exp(-pow((r - 0.62 - 0.05 * sin(uTime * 3.0)) * 13.0, 2.0)) * 0.55; float k = pow(max(1.0 - r, 0.0), 1.8) * 0.95 + ring; gl_FragColor = vec4(vec3(0.05, 0.42, 1.0) * k * vF * smoothstep(-0.72, -0.28, vU.y), 1.0); }',
      }),
      pickups.length,
    );
    this.halo.frustumCulled = false;
    this.halo.renderOrder = 6;
  }

  update(t, dt, cam) {
    let k = 0;
    for (const p of this.pickups) {
      p.show = p.show ?? 1;
      p.show += ((p.taken > 0 ? 0 : 1) - p.show) * Math.min(1, dt * 7);
      const dx = cam.x - p.x;
      const dz = cam.z - p.z;
      if (dx * dx + dz * dz > 26000 || p.show < 0.01) continue;
      const s = p.show * (1 + Math.sin(t * 3 + p.id) * 0.04) * 1.2 + 1e-4;
      m4.compose(v3.set(p.x, p.y + 0.12 + Math.sin(t * 2.2 + p.id) * 0.13, p.z), q4.setFromEuler(eu.set(0, Math.atan2(dx, dz) + Math.sin(t * 1.6 + p.id) * 0.5, Math.sin(t * 1.3 + p.id) * 0.13)), s3.setScalar(s));
      this.mesh.setMatrixAt(k, m4);
      this.halo.setMatrixAt(k++, m4);
    }
    this.mesh.count = this.halo.count = k;
    this.mesh.instanceMatrix.needsUpdate = this.halo.instanceMatrix.needsUpdate = true;
  }
}
