// 大木乃伊：站在路外面，兩手往前伸、左右晃。車子靠近時轉頭看、手一高一低抬起來，偶爾眨眼，鬆掉的繃帶會飄。
// 位置由佈景決定（egypt.js），這裡只負責動。廢墟的大喪屍是同一副骨架，動作不一樣：平常垂著頭不動，車子靠近才猛然抬頭撲過來。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../sim/world.js';
import { model, solidMaterial } from './solid.js';

const HEAD = 0.84; // 頭和身體的比例
const [B, H, A, M, N] = Array.from({ length: 5 }, () => new THREE.Matrix4());
const [p, sc, w] = Array.from({ length: 3 }, () => new THREE.Vector3());
const one = new THREE.Vector3(1, 1, 1);
const PV = new THREE.Matrix4();
const FR = new THREE.Frustum();
const ball = new THREE.Sphere();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const e2 = new THREE.Euler(0, 0, 0, 'YXZ');
const rot = (x, y, z) => q.setFromEuler(e.set(x, y, z));
const lean = (x, y, z) => q.setFromEuler(e2.set(x, y, z)); // 先轉身再前傾

const KIT = {
  mummy: { body: 'mumBody', head: 'mumHead', eyes: 'mumEyes', arm: 'mumArm', tail: 'mumTail' },
  zombie: { body: 'zomBody', head: 'zomHead', eyes: 'zomEyes', arm: 'zomArm' },
};
/** men：{ x, y, z, yaw, k, far, c, tilt, wake, reach }；yaw = 0 面朝 +Z，k 是 3.4 公尺高的幾倍，c 衣服顏色，tilt 頭往哪邊歪，wake 多近才醒過來，reach 撲出來多遠 */
export function mummies(men, level, kind = 'mummy') {
  const K = KIT[kind];
  const group = new THREE.Group();
  const mk = (id, lv, per = 1) => {
    const m = new THREE.InstancedMesh(model(id, lv).geo, solidMaterial(), Math.max(1, men.length * per));
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = id !== K.eyes;
    m.receiveShadow = true;
    m.userData.per = per;
    group.add(m);
    return m;
  };
  // 遠近各一組：走到面前才用最細的，背後的不畫
  const sets = (level ? [0, 1, 2] : [1, 2]).map((lv) => ({ n: 0, all: [mk(K.body, lv), mk(K.head, lv), mk(K.eyes, lv), mk(K.arm, lv, 2), K.tail && mk(K.tail, lv, 2)] }));
  const LIM = level ? [15, 46, 1e9] : [22, 1e9];
  const state = men.map((m, i) => ({ ...m, ph: i * 2.3, look: 0, up: 0 }));
  const zombie = kind === 'zombie';
  let last = 0;
  group.userData.tick = (t, cam, camera) => {
    const dt = clamp(t - last, 0, 0.1);
    last = t;
    if (camera) FR.setFromProjectionMatrix(PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const ease = dt ? 1 - Math.exp(-dt * (zombie ? 7 : 3.5)) : 1;
    for (const S of sets) S.n = 0;
    group.userData.woke = null; // 剛抬頭撲過來的那一隻（要哀一聲）
    for (const m of state) {
      const [dx, dz] = [cam.x - m.x, cam.z - m.z];
      const dist = Math.hypot(dx, dz, cam.y - m.y);
      if (dist > (m.far ?? 420)) continue;
      const near = zombie ? smooth(m.wake ?? 58, (m.wake ?? 58) - 14, dist) : smooth(95, 45, dist);
      const a = Math.atan2(dx, dz) - m.yaw;
      const turn = Math.atan2(Math.sin(a), Math.cos(a));
      m.look += (zombie ? clamp(turn, -1.35, 1.35) * near - m.look : clamp(turn, -0.95, 0.95) * (0.3 + 0.7 * near) - m.look) * ease;
      m.up += (near - m.up) * ease;
      if (m.up < 0.05) m.cried = false;
      else if (m.up > 0.4 && !m.cried) (m.cried = true), dt && (group.userData.woke = m);
      ball.center.set(m.x, m.y + 2 * m.k, m.z);
      ball.radius = 3.4 * m.k + 3;
      if (camera && !FR.intersectsSphere(ball)) continue;
      const S = sets[LIM.findIndex((q) => dist - 2 * m.k < q)];
      const n = S.n++;
      const [body, head, eyes, arm, tail] = S.all;
      const beat = t * 1.7 + m.ph;
      const pitch = clamp((m.y + 3 * m.k - cam.y) / (dist + 1), -0.35, 0.3);
      if (zombie) {
        // 遠的時候垂著頭一動也不動；車子靠近，猛然抬頭、整個人往路邊撲，兩隻手亂抓
        const jump = m.up * smooth(40, 14, dist) * (m.reach ?? 1);
        const yaw = m.yaw + clamp(turn, -0.8, 0.8) * 0.55 * m.up;
        const jerk = (t * 0.37 + m.ph) % 1 < 0.1 ? 0.16 * Math.sin(t * 34) : 0;
        B.compose(p.set(m.x + Math.sin(m.yaw) * 0.95 * m.k * jump, m.y, m.z + Math.cos(m.yaw) * 0.95 * m.k * jump), lean(0.06 + 0.2 * m.up + 0.1 * jump, yaw, 0.05 * Math.sin(beat) + 0.05 * m.up * Math.sin(t * 5 + m.ph)), sc.setScalar(m.k));
        H.multiplyMatrices(B, M.compose(p.set(0, 2.02, 0.04), lean(lerp(0.62, pitch - 0.16, m.up), m.look * 0.7, lerp(0.5 * Math.sign(m.tilt), m.tilt * 0.9, m.up) + jerk), sc.setScalar(HEAD)));
      } else {
        B.compose(p.set(m.x, m.y, m.z), rot(0, m.yaw, 0.06 * Math.sin(beat)), sc.setScalar(m.k));
        H.multiplyMatrices(B, M.compose(p.set(0, 2.02, 0), rot(0.04 * Math.sin(beat * 2) + pitch, m.look, 0.08 * Math.sin(beat + 0.7)), sc.setScalar(HEAD)));
      }
      body.setMatrixAt(n, B);
      head.setMatrixAt(n, H);
      const b = (t * 0.31 + m.ph) % 1.3; // 每四秒左右眨一下
      const lid = b < 0.05 && !zombie ? Math.abs(b / 0.025 - 1) : 1;
      eyes.setMatrixAt(n, N.multiplyMatrices(H, M.compose(p.set(0, 0.84, 0), q.identity(), sc.set(1, 0.08 + 0.92 * lid, 1))));
      for (const [i, sd] of [[0, 1], [1, -1]]) {
        if (zombie) M.compose(p.set(sd * 0.68, 1.82, 0.08), lean(lerp(i ? -0.1 : -0.34, i ? -1.35 : -1.72, m.up) + 0.26 * m.up * Math.sin(t * 6.5 + m.ph + i * 2.4), 0, sd * lerp(0.1, 0.22 + 0.16 * Math.sin(t * 4.3 + i * 1.9 + m.ph), m.up)), sc.set(1, 1.12, 1));
        else M.compose(p.set(sd * 0.68, 1.82, 0.08), rot((i ? -1.02 : -1.3) - (i ? 0.5 : 0.62) * m.up + 0.15 * Math.sin(beat * 1.2 + i * 1.6), 0, sd * 0.16), one);
        arm.setMatrixAt(n * 2 + i, A.multiplyMatrices(B, M));
      }
      if (m.c) { body.setColorAt(n, m.c); arm.setColorAt(n * 2, m.c); arm.setColorAt(n * 2 + 1, m.c); }
      if (!tail) continue;
      // 鬆掉的繃帶：一條掛在手腕，一條掛在後腦勺
      w.set(0, -0.9, 0).applyMatrix4(A);
      tail.setMatrixAt(n * 2, M.compose(w, rot(0.1 + 0.16 * Math.sin(t * 2 + m.ph), m.yaw + 0.3 * Math.sin(t * 1.3), 0.18 * Math.sin(t * 1.6 + m.ph)), sc.setScalar(m.k)));
      w.set(-0.34, 0.9, -0.82).applyMatrix4(H);
      tail.setMatrixAt(n * 2 + 1, M.compose(w, rot(0.3 + 0.18 * Math.sin(t * 1.8 + m.ph), m.yaw, 0.15 * Math.sin(t * 1.4)), sc.setScalar(m.k)));
    }
    for (const S of sets)
      for (const m of S.all) {
        if (!m) continue;
        m.count = S.n * m.userData.per;
        m.visible = S.n > 0;
        if (!S.n) continue;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
  };
  return group;
}

/** 從地裡伸出來的手：車子還遠的時候縮在底下，靠近才鑽出來亂抓。list：{ x, y, z, k } */
export function hands(list, level) {
  const m = new THREE.InstancedMesh(model('zomArm', level ? 1 : 2).geo, solidMaterial(), Math.max(1, list.length));
  m.frustumCulled = false;
  m.receiveShadow = true;
  const col = new THREE.Color();
  list.forEach((_, i) => m.setColorAt(i, col.set(['#5a3a40', '#3c4a58', '#4a4436', '#3e4a3c'][i % 4])));
  const state = list.map((h, i) => ({ ...h, ph: i * 1.7, up: 0 }));
  let last = 0;
  m.userData.tick = (t, cam) => {
    const dt = clamp(t - last, 0, 0.1);
    last = t;
    let n = 0;
    for (const h of state) {
      const [dx, dz] = [cam.x - h.x, cam.z - h.z];
      const d = Math.hypot(dx, dz);
      if (d > 90) continue;
      h.up += (smooth(66, 42, d) - h.up) * (dt ? 1 - Math.exp(-dt * 6) : 1);
      if (h.up < 0.02) continue;
      M.compose(p.set(h.x, h.y + h.k * (1.36 * h.up - 1.5), h.z), lean(Math.PI + 0.3 * Math.sin(t * 2.7 + h.ph) - 0.3 * h.up, Math.atan2(dx, dz) + 0.5 * Math.sin(t * 1.9 + h.ph * 2), 0.28 * Math.sin(t * 3.6 + h.ph)), sc.setScalar(h.k));
      m.setMatrixAt(n++, M);
    }
    m.count = n;
    m.visible = n > 0;
    m.instanceMatrix.needsUpdate = true;
  };
  return m;
}
