// 雪怪：坐在山谷裡的大毛球，圍著紅圍巾。車子過來就轉頭看、舉手揮一揮，偶爾眨眼。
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
