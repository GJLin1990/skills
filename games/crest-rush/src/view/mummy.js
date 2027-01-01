// 大木乃伊：站在路外面，兩手往前伸、左右晃。車子靠近時轉頭看、手一高一低抬起來，偶爾眨眼，鬆掉的繃帶會飄。
// 位置由佈景決定（egypt.js），這裡只負責動。廢墟的大喪屍也用同一套動作：沒有繃帶，歪著頭，衣服顏色各自不同。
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

const KIT = {
  mummy: { body: 'mumBody', head: 'mumHead', eyes: 'mumEyes', arm: 'mumArm', tail: 'mumTail' },
  zombie: { body: 'zomBody', head: 'zomHead', eyes: 'zomEyes', arm: 'zomArm' },
};
/** men：{ x, y, z, yaw, k, far, c, tilt, hop }；yaw = 0 面朝 +Z，k 是 3.4 公尺高的幾倍，c 衣服顏色，tilt 頭往哪邊歪，hop 跟著節奏左右踏步 */
export function mummies(men, level, kind = 'mummy') {
  const K = KIT[kind];
  const group = new THREE.Group();
  const mk = (id, per = 1) => {
    const m = new THREE.InstancedMesh(model(id, level ? 0 : 1).geo, solidMaterial(), Math.max(1, men.length * per));
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = id !== K.eyes;
    m.receiveShadow = true;
    m.userData.per = per;
    group.add(m);
    return m;
  };
  const [body, head, eyes, arm, tail] = [mk(K.body), mk(K.head), mk(K.eyes), mk(K.arm, 2), K.tail && mk(K.tail, 2)];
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
      const hop = m.hop ? Math.abs(Math.sin(t * 2.6 + m.ph)) : 0;
      B.compose(p.set(m.x, m.y + 0.22 * hop * m.k, m.z), rot(0, m.yaw + (m.hop ? 0.35 * Math.sin(t * 1.3 + m.ph) : 0), (m.hop ? 0.13 : 0.06) * Math.sin(m.hop ? t * 2.6 + m.ph : beat)), sc.setScalar(m.k));
      body.setMatrixAt(n, B);
      H.multiplyMatrices(B, M.compose(p.set(0, 2.02, 0), rot(0.04 * Math.sin(beat * 2) + clamp((m.y + 3 * m.k - cam.y) / (dist + 1), -0.35, 0.3), m.look, (m.tilt ?? 0) + 0.08 * Math.sin(beat + 0.7)), sc.setScalar(HEAD)));
      head.setMatrixAt(n, H);
      const b = (t * 0.31 + m.ph) % 1.3; // 每四秒左右眨一下
      const lid = b < 0.05 ? Math.abs(b / 0.025 - 1) : 1;
      eyes.setMatrixAt(n, N.multiplyMatrices(H, M.compose(p.set(0, 0.84, 0), q.identity(), sc.set(1, 0.08 + 0.92 * lid, 1))));
      for (const [i, sd] of [[0, 1], [1, -1]]) {
        A.multiplyMatrices(B, M.compose(p.set(sd * 0.68, 1.82, 0.08), rot((i ? -1.02 : -1.3) - (i ? 0.5 : 0.62) * m.up + 0.15 * Math.sin(beat * 1.2 + i * 1.6), 0, sd * 0.16), one));
        arm.setMatrixAt(n * 2 + i, A);
      }
      if (m.c) { body.setColorAt(n, m.c); arm.setColorAt(n * 2, m.c); arm.setColorAt(n * 2 + 1, m.c); }
      n++;
      if (!tail) continue;
      // 鬆掉的繃帶：一條掛在手腕，一條掛在後腦勺
      w.set(0, -0.9, 0).applyMatrix4(A);
      tail.setMatrixAt(n * 2 - 2, M.compose(w, rot(0.1 + 0.16 * Math.sin(t * 2 + m.ph), m.yaw + 0.3 * Math.sin(t * 1.3), 0.18 * Math.sin(t * 1.6 + m.ph)), sc.setScalar(m.k)));
      w.set(-0.34, 0.9, -0.82).applyMatrix4(H);
      tail.setMatrixAt(n * 2 - 1, M.compose(w, rot(0.3 + 0.18 * Math.sin(t * 1.8 + m.ph), m.yaw, 0.15 * Math.sin(t * 1.4)), sc.setScalar(m.k)));
    }
    for (const m of [body, head, eyes, arm, tail]) {
      if (!m) continue;
      m.count = n * m.userData.per;
      m.visible = n > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  };
  return group;
}
