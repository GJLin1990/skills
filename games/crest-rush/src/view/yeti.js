// 雪怪：坐在山谷裡的大毛球，圍著紅圍巾。車子過來就轉頭看、舉手揮一揮，偶爾眨眼。
// 還有從冰洞跳過賽道的獨角鯨（只是畫面，飛得很高，不會撞到人）。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../sim/world.js';
import { model, solidMaterial } from './solid.js';

const mesh = (id, lv = 1) => {
  const m = new THREE.Mesh(model(id, lv).geo, solidMaterial());
  m.castShadow = m.receiveShadow = true;
  return m;
};

/** at：{ x, y, z, yaw, k }；yaw = 0 面朝 +Z，坐著的高度大約 5.4 × k 公尺 */
export function yeti(at, level) {
  const g = new THREE.Group();
  g.position.set(at.x, at.y, at.z);
  g.rotation.y = at.yaw;
  g.scale.setScalar(at.k);
  const [body, head, eyes, L, R] = ['yetBody', 'yetHead', 'yetEyes', 'yetArm', 'yetArm'].map((id) => mesh(id));
  eyes.castShadow = false;
  const neck = new THREE.Group();
  neck.position.set(0, 3.05, 0.05);
  neck.add(head, eyes);
  eyes.position.y = 0.95;
  L.position.set(1.22, 2.72, 0.12);
  R.position.set(-1.22, 2.72, 0.12);
  R.scale.x = -1;
  for (const m of [L, R]) m.rotation.order = 'ZXY';
  g.add(body, neck, L, R);
  const near = at.k * 11;
  let [look, hi, last] = [0, 0, 0];
  g.userData.tick = (t, cam) => {
    const dt = clamp(t - last, 0, 0.1);
    last = t;
    const [dx, dz] = [cam.x - at.x, cam.z - at.z];
    const dist = Math.hypot(dx, dz);
    const a = Math.atan2(dx, dz) - at.yaw;
    const turn = Math.atan2(Math.sin(a), Math.cos(a));
    const ease = dt ? 1 - Math.exp(-dt * 2.6) : 1;
    look += (clamp(turn, -1.15, 1.15) - look) * ease;
    hi += (smooth(150, 105, dist) - hi) * ease;
    neck.rotation.set(clamp((at.y + 4 * at.k - cam.y) / (dist + 1), -0.1, 0.3) + 0.03 * Math.sin(t * 1.6), look, 0.07 * Math.sin(t * 1.1));
    body.scale.set(1 + 0.008 * Math.sin(t * 1.6), 1 + 0.014 * Math.sin(t * 1.6), 1);
    // 一隻手舉起來揮，另一隻放在膝蓋上打拍子
    L.rotation.set(-0.25, 0, lerp(0.32, 2.5 + 0.34 * Math.sin(t * 5.2), hi));
    R.rotation.set(-0.72 + 0.1 * Math.sin(t * 3.2), 0, -0.2);
    const b = (t * 0.29) % 1.3;
    eyes.scale.y = b < 0.045 ? 0.08 + 0.92 * Math.abs(b / 0.0225 - 1) : 1;
    const lv = level && dist < near ? 0 : dist < near * 3.4 ? 1 : 2;
    if (g.userData.lv !== lv) {
      g.userData.lv = lv;
      for (const [m, id] of [[body, 'yetBody'], [head, 'yetHead'], [eyes, 'yetEyes'], [L, 'yetArm'], [R, 'yetArm']]) m.geometry = model(id, lv).geo;
    }
  };
  return g;
}

/** 獨角鯨：每九秒從 a 洞跳出來，越過賽道，鑽進 b 洞。a、b：[x, z, 洞的半徑] */
export function narwhal(a, b, level) {
  const g = new THREE.Group();
  const k = 1.5;
  const EVERY = 9;
  const LAST = 2.7;
  const TOP = 15;
  const m = mesh('narwhal', level ? 0 : 1);
  m.scale.setScalar(k);
  m.rotation.order = 'YXZ';
  const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  // 水花：一圈往外噴的水珠
  const N = level ? 54 : 30;
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#dff4ff', roughness: 0.15, emissive: '#3f9fc8', emissiveIntensity: 0.35 }), N);
  drops.frustumCulled = false;
  drops.count = 0;
  g.add(m, drops);
  const M = new THREE.Matrix4();
  const R = (i, j) => { const q = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return q - Math.floor(q); };
  g.userData.tick = (t) => {
    const s = (((t + 4) % EVERY) + EVERY) % EVERY;
    const u = s / LAST;
    m.visible = u < 1.06;
    if (m.visible) {
      const y = (v) => 4 * TOP * v * (1 - v) - 2.5;
      m.position.set(lerp(a[0], b[0], u), y(u), lerp(a[1], b[1], u));
      m.rotation.set(-Math.atan2(y(u + 0.01) - y(u - 0.01), len * 0.02), yaw, 0.35 * Math.sin(u * 3.1));
    }
    let n = 0;
    for (const [hole, from] of [[a, 0.02], [b, LAST * 0.97]]) {
      const e = s - from;
      if (e < 0 || e > 1.5) continue;
      for (let i = 0; i < N; i++) {
        const an = R(i, 1) * 6.2832;
        const out = (1.2 + 3.2 * R(i, 2)) * e + 1.3;
        const up = (5 + 8.5 * R(i, 3)) * e - 8.5 * e * e - 0.2;
        if (up < -0.2) continue;
        const r = (0.09 + 0.2 * R(i, 4)) * (1 - e / 1.6);
        M.makeScale(r, r * 1.25, r).setPosition(hole[0] + Math.cos(an) * out, up, hole[1] + Math.sin(an) * out);
        if (n < N) drops.setMatrixAt(n++, M);
      }
    }
    drops.count = n;
    drops.visible = n > 0;
    drops.instanceMatrix.needsUpdate = true;
  };
  return g;
}
