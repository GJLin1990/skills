// 大木乃伊：站在路外面，兩手往前伸、左右晃。車子靠近時轉頭看、手一高一低抬起來，偶爾眨眼，鬆掉的繃帶會飄。
// 位置由佈景決定（egypt.js），這裡只負責動。
import * as THREE from 'three';
import { clamp, smooth } from '../sim/world.js';
import { model, solidMaterial } from './solid.js';

const HEAD = 0.84; // 頭和身體的比例
const [B, H, A, M, N] = Array.from({ length: 5 }, () => new THREE.Matrix4());
const [p, sc, w] = Array.from({ length: 3 }, () => new THREE.Vector3());
const one = new THREE.Vector3(1, 1, 1);
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const rot = (x, y, z) => q.setFromEuler(e.set(x, y, z));

/** men：{ x, y, z, yaw, k, far }；yaw = 0 面朝 +Z，k 是 3.4 公尺高的幾倍 */
export function mummies(men, level) {
  const group = new THREE.Group();
  const mk = (id, per = 1) => {
    const m = new THREE.InstancedMesh(model(id, level ? 0 : 1).geo, solidMaterial(), Math.max(1, men.length * per));
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = id !== 'mumEyes';
    m.receiveShadow = true;
    m.userData.per = per;
    group.add(m);
    return m;
  };
  const [body, head, eyes, arm, tail] = [mk('mumBody'), mk('mumHead'), mk('mumEyes'), mk('mumArm', 2), mk('mumTail', 2)];
  const state = men.map((m, i) => ({ ...m, ph: i * 2.3, look: 0, up: 0 }));
  let last = 0;
  group.userData.tick = (t, cam) => {
    const dt = clamp(t - last, 0, 0.1);
    last = t;
    const ease = dt ? 1 - Math.exp(-dt * 3.5) : 1;
    let n = 0;
    for (const m of state) {
      const [dx, dz] = [cam.x - m.x, cam.z - m.z];
      const dist = Math.hypot(dx, dz, cam.y - m.y);
      if (dist > (m.far ?? 420)) continue;
      const near = smooth(95, 45, dist);
      const a = Math.atan2(dx, dz) - m.yaw;
      m.look += (clamp(Math.atan2(Math.sin(a), Math.cos(a)), -0.95, 0.95) * (0.3 + 0.7 * near) - m.look) * ease;
      m.up += (near - m.up) * ease;
      const beat = t * 1.7 + m.ph;
      B.compose(p.set(m.x, m.y, m.z), rot(0, m.yaw, 0.06 * Math.sin(beat)), sc.setScalar(m.k));
      body.setMatrixAt(n, B);
      H.multiplyMatrices(B, M.compose(p.set(0, 2.02, 0), rot(0.04 * Math.sin(beat * 2) + clamp((m.y + 3 * m.k - cam.y) / (dist + 1), -0.35, 0.3), m.look, 0.08 * Math.sin(beat + 0.7)), sc.setScalar(HEAD)));
      head.setMatrixAt(n, H);
      const b = (t * 0.31 + m.ph) % 1.3; // 每四秒左右眨一下
      const lid = b < 0.05 ? Math.abs(b / 0.025 - 1) : 1;
      eyes.setMatrixAt(n, N.multiplyMatrices(H, M.compose(p.set(0, 0.84, 0), q.identity(), sc.set(1, 0.08 + 0.92 * lid, 1))));
      for (const [i, sd] of [[0, 1], [1, -1]]) {
        A.multiplyMatrices(B, M.compose(p.set(sd * 0.68, 1.82, 0.08), rot((i ? -1.02 : -1.3) - (i ? 0.5 : 0.62) * m.up + 0.15 * Math.sin(beat * 1.2 + i * 1.6), 0, sd * 0.16), one));
        arm.setMatrixAt(n * 2 + i, A);
      }
      // 鬆掉的繃帶：一條掛在手腕，一條掛在後腦勺
      w.set(0, -0.9, 0).applyMatrix4(A);
      tail.setMatrixAt(n * 2, M.compose(w, rot(0.1 + 0.16 * Math.sin(t * 2 + m.ph), m.yaw + 0.3 * Math.sin(t * 1.3), 0.18 * Math.sin(t * 1.6 + m.ph)), sc.setScalar(m.k)));
      w.set(-0.34, 0.9, -0.82).applyMatrix4(H);
      tail.setMatrixAt(n * 2 + 1, M.compose(w, rot(0.3 + 0.18 * Math.sin(t * 1.8 + m.ph), m.yaw, 0.15 * Math.sin(t * 1.4)), sc.setScalar(m.k)));
      n++;
    }
    for (const m of [body, head, eyes, arm, tail]) {
      m.count = n * m.userData.per;
      m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
    }
  };
  return group;
}
