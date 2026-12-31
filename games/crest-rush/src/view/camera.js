// 第三人稱跟隨鏡頭：位置與注視點各自平滑，不直接綁在顛簸的車身上。震動是疊加層。
import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from '../sim/world.js';

const v = new THREE.Vector3();
// 站姿的眼睛高度：看得到車頭前方的水面，儀表壓在畫面最下面
export const EYE = new THREE.Vector3(0, 1.62, -0.5);
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export const VIEWS = [
  { name: '第三人稱', dist: 5.7, high: 2.05, look: 5.4, lookY: 1.0, fov: 62 },
  { name: '第一人稱', fp: true, fov: 72 },
  { name: '第三人稱（遠）', dist: 8.6, high: 3.4, look: 6.2, lookY: 0.8, fov: 58 },
];

export class ChaseCamera {
  constructor(camera, sim) {
    this.cam = camera;
    this.sim = sim;
    this.view = 0;
    this.pos = new THREE.Vector3();
    this.at = new THREE.Vector3();
    this.yaw = 0;
    this.y = 0;
    this.fov = 60;
    this.shake = 0;
    this.roll = 0;
    this.back = false;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.occl = 1;
    this.t = 0;
    this.fp = { yaw: 0, pitch: 0, roll: 0, lean: 0 };
  }

  get first() {
    return !!VIEWS[this.view].fp;
  }

  snap(ski) {
    this.yaw = Math.atan2(ski.fwd.x, ski.fwd.z);
    this.y = ski.p.y;
    this.occl = 1;
    this.update(ski, ski.p, 1e-3, true, ski.q);
  }

  kick(a) {
    if (!this.reduced) this.shake = Math.min(1.1, this.shake + a);
  }

  /** 第一人稱：位置鎖在車上，視線保留一部分水平穩定，才有顛簸感又不暈 */
  #first(ski, p, q, dt, hard) {
    const cam = this.cam;
    const F = this.fp;
    const f = clamp(ski.speed / 34, 0, 1.35);
    const nitro = ski.nitroOn ? 1 : ski.mini > 0 ? 0.5 : 0;
    const head = Math.atan2(ski.fwd.x, ski.fwd.z);
    const course = ski.speed > 6 ? Math.atan2(ski.v.x, ski.v.z) : head;
    const look = clamp(wrapAngle(course - head), -0.5, 0.5) * 0.3 - ski.steer * 0.055 * f;
    const d = (a, b, k) => (hard ? b : damp(a, b, k, dt));
    F.yaw += wrapAngle(head + look - F.yaw) * (hard ? 1 : 1 - Math.exp(-20 * dt));
    F.pitch = d(F.pitch, Math.asin(clamp(ski.fwd.y, -1, 1)) * (this.reduced ? 0.4 : 0.68), 14);
    F.roll = d(F.roll, Math.asin(clamp(ski.left.y, -1, 1)) * (this.reduced ? 0.2 : 0.5) + (ski.steer * 0.05 + ski.drift * 0.05) * f, 9);
    F.lean = d(F.lean, (ski.steer * 0.1 + ski.drift * 0.08) * Math.min(1, f * 1.4), 7);
    this.yaw = head;
    this.y = p.y;
    v.copy(EYE);
    v.x -= F.lean;
    v.y += (ski.nitroOn ? -0.035 : 0);
    v.z -= nitro * 0.03;
    v.applyQuaternion(q);
    cam.position.set(p.x + v.x, p.y + v.y, p.z + v.z);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const amp = this.reduced ? 0 : this.shake * this.shake * 0.05 + nitro * 0.0022 + f * f * 0.0009;
    const t = this.t * 27;
    const yaw = F.yaw + (this.back ? Math.PI : 0) + Math.sin(t * 0.9 + 2) * amp;
    const pitch = (this.back ? -F.pitch : F.pitch) - 0.145 + Math.sin(t * 1.21 + 4) * amp;
    this.at.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).add(cam.position);
    cam.up.set(0, 1, 0);
    cam.lookAt(this.at);
    cam.rotateZ(this.back ? F.roll : -F.roll);
    const fovT = VIEWS[this.view].fov + (this.reduced ? 1 : 5) * f + nitro * (this.reduced ? 1 : 7);
    this.fov = hard ? fovT : damp(this.fov, fovT, 5, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }

  update(ski, p, dt, hard = false, q = null) {
    const V = VIEWS[this.view];
    if (V.fp) {
      this.t += dt;
      this.#first(ski, p, q, dt, hard);
      return;
    }
    const cam = this.cam;
    this.t += dt;
    const sp = ski.speed;
    const f = clamp(sp / 34, 0, 1.35);
    const head = Math.atan2(ski.fwd.x, ski.fwd.z);
    const course = sp > 5 ? Math.atan2(ski.v.x, ski.v.z) : head;
    // 甩尾時鏡頭跟著行進方向，看得到車身橫過來
    const want = head + wrapAngle(course - head) * 0.55;
    const ky = hard ? 1e9 : 7;
    this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-ky * dt));
    this.y = hard ? p.y : damp(this.y, p.y, ski.airborne ? 3.2 : 5.2, dt);

    const yaw = this.yaw + (this.back ? Math.PI : 0);
    const sx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    const nitro = ski.nitroOn ? 1 : ski.mini > 0 ? 0.5 : 0;
    let dist = V.dist * (1 + 0.1 * f + nitro * 0.07);
    const high = V.high;
    const tx = p.x + sx * V.look * (0.4 + 0.6 * f);
    const tz = p.z + cz * V.look * (0.4 + 0.6 * f);
    // 橫式手機底部有儀表，把車抬高一點
    const ty = this.y + V.lookY - (this.lift ? 0.55 : 0);

    // 被岩壁擋住就把鏡頭往前拉
    if (this.sim) {
      const R = this.sim.R;
      const dx = -sx * dist;
      const dy = high - 0.9;
      const dz = -cz * dist;
      const l = Math.hypot(dx, dy, dz);
      const ray = (this.ray ??= new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }));
      Object.assign(ray.origin, { x: p.x, y: this.y + 0.9, z: p.z });
      Object.assign(ray.dir, { x: dx / l, y: dy / l, z: dz / l });
      const hit = this.sim.world.castRay(ray, l + 0.5, true, undefined, 0x00020001);
      const free = hit ? clamp((hit.timeOfImpact - 0.5) / l, 0.28, 1) : 1;
      this.occl = free < this.occl ? damp(this.occl, free, 18, dt) : damp(this.occl, free, 2.2, dt);
      dist *= this.occl;
    }
    this.pos.set(p.x - sx * dist, this.y + high * (0.55 + 0.45 * this.occl), p.z - cz * dist);
    if (this.sim) {
      const w = this.sim.waves.height(this.pos.x, this.pos.z, this.sim.t);
      const g = this.sim.sea.heightAt(this.pos.x, this.pos.z);
      this.pos.y = Math.max(this.pos.y, w + 0.95, g + 1.1);
    }
    this.at.set(tx, ty, tz);

    cam.position.copy(this.pos);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const amp = this.reduced ? 0 : this.shake * this.shake * 0.42 + nitro * 0.014 + f * f * 0.006;
    if (amp > 0) {
      const t = this.t * 27;
      cam.position.x += Math.sin(t * 1.1) * amp * 0.6;
      cam.position.y += Math.sin(t * 1.37 + 1) * amp * 0.6;
      this.at.x += Math.sin(t * 0.9 + 2) * amp;
      this.at.y += Math.sin(t * 1.21 + 4) * amp;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(this.at);
    const rollT = this.reduced ? 0 : -(ski.steer * 0.035 + ski.drift * 0.03) * f;
    this.roll = hard ? 0 : damp(this.roll, rollT, 4, dt);
    cam.rotateZ(this.roll);
    const fovT = V.fov + (this.reduced ? 3 : 9) * f + nitro * (this.reduced ? 2 : 11);
    this.fov = hard ? fovT : damp(this.fov, fovT, 4.5, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }

  /** 選角與標題：繞著車拍 */
  orbit(target, angle, dist, high, lookY, fov, shiftX = 0, shiftY = 0) {
    const cam = this.cam;
    const d = dist;
    cam.position.set(target.x + Math.sin(angle) * d, target.y + high, target.z + Math.cos(angle) * d);
    if (this.sim) cam.position.y = Math.max(cam.position.y, this.sim.waves.height(cam.position.x, cam.position.z, this.sim.t) + 0.55);
    cam.up.set(0, 1, 0);
    cam.lookAt(v.set(target.x, target.y + lookY, target.z));
    cam.translateX(shiftX);
    cam.translateY(shiftY);
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
}
