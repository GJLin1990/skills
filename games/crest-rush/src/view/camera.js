// 第三人稱跟隨鏡頭：位置與注視點各自平滑，不直接綁在顛簸的車身上。震動是疊加層。
import * as THREE from 'three';
import { clamp, lerp, smooth, wrapAngle } from '../sim/world.js';
import { RAIL } from '../sim/ski.js';
import { AFTER } from './env.js';

const TREMOR = 2.7; // 怪物拍地板後畫面總共震幾秒
const v = new THREE.Vector3();
const turn = new THREE.Quaternion();
const near = {};
const spot = {};
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

export const VIEWS = [
  { name: '第三人稱', dist: 5.5, high: 2.1, look: 5.4, lookY: 0.9, fov: 62 },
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
    this.glide = { on: false, p: new THREE.Vector3(), v: new THREE.Vector3() };
    this.shake = 0;
    this.roll = 0;
    this.back = false;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.occl = 1;
    this.t = 0;
    this.reel = 99; // 怪物拍地板後過了幾秒
  }

  snap(ski) {
    this.yaw = Math.atan2(ski.fwd.x, ski.fwd.z);
    this.y = ski.p.y;
    this.occl = 1;
    this.update(ski, ski.p, 1e-3, true);
  }

  kick(a) {
    if (!this.reduced) this.shake = Math.min(1.1, this.shake + a);
  }

  /** 地板被重重踩一下：畫面往下頓一下馬上彈回來，只有上下、不會左右亂晃 */
  jolt(a) {
    if (this.reduced) return;
    this.thud = { a: 0.15 * a ** 1.3, t: 0 };
  }

  /** 大怪物拍地板：重重一下，再兩下越來越小的餘震，兩秒半左右慢慢停 */
  quake() {
    if (this.reduced) return;
    this.thud = { a: 0.46, t: 0 };
    this.shake = Math.max(this.shake, 1.05);
    this.reel = 0;
    this.after = 0; // 第幾下餘震了
  }

  update(ski, p, dt, hard = false) {
    const V = VIEWS[this.view];
    const cam = this.cam;
    this.t += dt;
    this.glide.on = false;
    const sp = ski.speed;
    const f = clamp(sp / 34, 0, 1.35);
    const head = Math.atan2(ski.fwd.x, ski.fwd.z);
    const course = sp > 5 ? Math.atan2(ski.v.x, ski.v.z) : head;
    // 甩尾時鏡頭跟著行進方向，看得到車身橫過來
    const want = head + wrapAngle(course - head) * 0.55;
    const ky = hard ? 1e9 : 7;
    this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-ky * dt));
    // 直直往下掉：鏡頭繞到車子上面往下看，井底才會越來越近
    const dive = (this.dive = hard ? 0 : damp(this.dive ?? 0, ski.fall > 0.2 ? (this.reduced ? 0.45 : 1) : 0, ski.fall > 0 ? 5 : 3.6, dt));
    this.y = hard ? p.y : damp(this.y, p.y, ski.fall > 0 ? lerp(5, 17, clamp((-ski.v.y - 5) / 12, 0, 1)) : ski.airborne ? lerp(3.2, 11, clamp((-ski.v.y - 5) / 9, 0, 1)) : 5.2, dt);

    // 被花苞彈上天：鏡頭拉高往下看，才看得到落點
    const soar = (this.soar = hard ? 0 : damp(this.soar ?? 0, ski.hop && ski.hop.t > 0.12 ? 1 : 0, ski.hop ? 3.2 : 4.5, dt));
    const yaw = this.yaw + (this.back ? Math.PI : 0);
    const sx = Math.sin(yaw);
    const cz = Math.cos(yaw);
    const nitro = ski.nitroOn ? 1 : ski.mini > 0 ? 0.5 : 0;
    this.grow = damp(this.grow ?? 1, ski.big > 0.25 ? 1.5 : 1, 4, dt); // 變大時鏡頭退後一點
    let dist = V.dist * (1 + 0.1 * f + nitro * 0.07) * this.grow * (1 - 0.42 * dive) * (1 + 0.3 * soar);
    const high = V.high * this.grow;
    const ahead = V.look * lerp(0.4 + 0.6 * f, 0.42, dive);
    const tx = p.x + sx * ahead;
    const tz = p.z + cz * ahead;
    // 橫式手機底部有儀表，把車抬高一點
    // 上坡抬頭、下坡低頭，才有雲霄飛車的感覺
    const tilt = ski.airborne ? clamp(ski.v.y / Math.max(8, sp), -0.32, 0.2) : clamp(ski.v.y / Math.max(8, sp), -0.45, 0.42);
    this.tilt = hard ? 0 : damp(this.tilt ?? 0, Math.abs(tilt) < 0.05 ? 0 : tilt, ski.airborne ? 1.6 : 3.4, dt);
    const ty = this.y + V.lookY - (this.lift ? 0.55 : 0) + this.tilt * V.look * 0.95 * (1 - dive) - dive * 5.5 - soar * clamp(p.y - (ski.hop?.H.by ?? p.y - 3), 0, 14) * 0.24;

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
    this.pos.set(p.x - sx * dist, this.y + high * (0.55 + 0.45 * this.occl) - this.tilt * dist * 0.45 * (1 - dive) + dive * 4.6 + soar * 1.9, p.z - cz * dist);
    if (this.sim) {
      const w = this.sim.waves.height(this.pos.x, this.pos.z, this.sim.t, ski.s);
      const g = this.sim.sea.heightAt(this.pos.x, this.pos.z);
      this.pos.y = Math.max(this.pos.y, w + 0.95, g + 1.1);
    }
    this.at.set(tx, ty, tz);

    cam.position.copy(this.pos);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const rumble = this.reel < TREMOR ? 0.12 * Math.exp(-this.reel * 0.5) * Math.min(1, (TREMOR - this.reel) / 0.9) : 0; // 地面還在隆隆作響
    const amp = this.reduced ? 0 : this.shake * this.shake * 0.42 + rumble + nitro * 0.014 + f * f * 0.006 + dive * 0.03;
    if (amp > 0) {
      const t = this.t * 27;
      cam.position.x += Math.sin(t * 1.1) * amp * 0.6;
      cam.position.y += Math.sin(t * 1.37 + 1) * amp * 0.6;
      this.at.x += Math.sin(t * 0.9 + 2) * amp;
      this.at.y += Math.sin(t * 1.21 + 4) * amp;
    }
    if (this.reel < TREMOR && AFTER[this.after] && this.reel >= AFTER[this.after][0]) {
      this.thud = { a: 0.46 * AFTER[this.after][1], t: 0 };
      this.shake = Math.max(this.shake, 0.95 * AFTER[this.after++][1] ** 0.5);
    }
    if (this.thud) {
      const b = this.thud;
      b.t += dt;
      const k = -b.a * Math.exp(-b.t * 9) * Math.sin(Math.min(b.t * 21, 12.6));
      cam.position.y += k;
      this.at.y += k * 1.9;
      if (b.t > 0.6) this.thud = null;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(this.at);
    const rollT = this.reduced ? 0 : -(ski.steer * 0.035 + ski.drift * 0.03) * f;
    this.roll = hard ? 0 : damp(this.roll, rollT, 4, dt);
    let reel = 0;
    if ((this.reel += dt) < TREMOR) reel = 0.055 * Math.exp(-this.reel * 1.35) * Math.sin(this.reel * 13.5) * Math.min(1, (TREMOR - this.reel) / 0.6);
    cam.rotateZ(this.roll + reel);
    const fovT = V.fov + (this.reduced ? 3 : 9) * f + nitro * (this.reduced ? 2 : 11) + dive * 12;
    this.fov = hard ? fovT : damp(this.fov, fovT, 4.5, dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }

  /** 繞著車拍，鏡頭一定留在護欄以內、路面以上，不會穿過護欄、樹和橋。s：車在賽道的哪裡。回傳這個角度看不看得到車 */
  film(target, s, angle, dist, high, lookY, fov, shiftX, dt) {
    const { cam, sim } = this;
    const tr = sim.track;
    // 順著賽道擺鏡頭：沿著路退多遠、往旁邊多少。用的都是連續的量，鏡頭才會滑順；拿「離鏡頭最近的路」來算會一格一格跳
    const s0 = this.#along(target, s);
    const r = tr.at(s0, 0, spot);
    const side = Math.cos(angle) * r.tx - Math.sin(angle) * r.tz;
    const sc = s0 + (Math.sin(angle) * r.tx + Math.cos(angle) * r.tz) * dist;
    const o0 = (target.z - r.z) * r.tx - (target.x - r.x) * r.tz;
    const n = tr.at(sc, 0, near);
    n.s = ((sc % tr.length) + tr.length) % tr.length;
    const lim = n.w + RAIL.at - 1.2;
    n.off = clamp(o0 + side * dist, -lim, lim);
    const { x, z } = tr.at(sc, n.off, spot);
    const ground = sim.waves.height(x, z, sim.t, n.s);
    // 前面有電池或花苞就先升高，從上面飛過去
    let hop = 0;
    for (const list of [sim.hazards, sim.pickups])
      for (const h of list) {
        let d = Math.abs(h.s - n.s);
        d = Math.min(d, tr.length - d);
        if (d > 18 || h.taken || h.whirl || (h.y ?? ground) > ground + 4) continue;
        const o = h.off ?? tr.nearest(h.x, h.z, h.s, 8, spot).off;
        const r = h.r ?? 1;
        hop = Math.max(hop, (1 - smooth(5, 18, d)) * (1 - smooth(r + 1, r + 3.4, Math.abs(o - n.off))));
      }
    this.hop = damp(this.hop ?? 0, hop, 7, dt);
    const close = Math.max(0, Math.min(dist, 5.5) - Math.hypot(x - target.x, z - target.z)); // 被護欄擠得太近就抬高、拉廣角
    cam.position.set(x, Math.max(target.y + high + close * 0.6, ground + lerp(Math.max(1.1, high * 0.8), 3, this.hop)), z);
    // 賽道是一小段一小段接起來的，鏡頭離得遠，接縫會被放大成細細的抖。把鏡頭和車子的相對位置磨順；連變化的速度一起跟，轉彎才不會落後
    const g = this.glide;
    v.copy(cam.position).sub(target);
    if (!g.on || dt > 0.2 || v.distanceTo(g.p) > 8) {
      g.p.copy(v);
      g.v.set(0, 0, 0);
    } else if (dt > 0) {
      const e = Math.exp(-dt / 0.13);
      g.p.addScaledVector(g.v, dt);
      v.sub(g.p);
      g.p.addScaledVector(v, 1 - e * e);
      g.v.addScaledVector(v, (1 - e) ** 2 / dt);
    }
    g.on = true;
    cam.position.copy(target).add(g.p);
    cam.up.set(0, 1, 0);
    cam.lookAt(v.set(target.x, target.y + lookY, target.z));
    cam.fov = fov + close * 8 * (1 - 0.6 * Math.min(1, Math.abs(shiftX) / 6));
    // 用轉的讓車子靠邊，位置不動；拉廣角時多轉一點，車子才會停在畫面上同一個地方
    cam.quaternion.premultiply(turn.setFromAxisAngle(cam.up, Math.atan((-shiftX / dist) * (Math.tan(cam.fov * 0.00873) / Math.tan(fov * 0.00873)))));
    cam.updateProjectionMatrix();
    // 車正要掉下斷崖、或被坡頂擋住，就是看不到
    return this.#sees(s0, sc, target.y + lookY, cam.position.y);
  }

  /** 點在賽道的第幾公尺，連續的（nearest 是挑最近的取樣點，會一格一格跳） */
  #along(p, s) {
    const tr = this.sim.track;
    for (let i = 0; i < 4; i++) {
      const c = tr.at(s, 0, spot);
      s += clamp((p.x - c.x) * c.tx + (p.z - c.z) * c.tz, -3, 3);
    }
    return s;
  }

  #sees(s, sc, y, cy) {
    const tr = this.sim.track;
    if (Math.abs(tr.at(sc, 0, near).y - tr.at(s, 0, spot).y) > 6) return false;
    for (const u of [0.25, 0.5, 0.75]) if (tr.at(lerp(s, sc, u), 0, near).y > lerp(y, cy, u) - 0.15) return false;
    return true;
  }

  /** 這樣拍，接下來這段路有幾成看得到車。turn 是鏡頭跟車頭的夾角，go 是往前看幾公尺 */
  scout(s, turn, dist, high, lookY, go) {
    const tr = this.sim.track;
    let ok = 0;
    for (let i = 0; i < 12; i++) {
      const a = s + (go * i) / 11;
      const b = a + Math.cos(turn) * dist;
      const y = tr.at(a, 0, near).y;
      const cy = Math.max(y + high, tr.at(b, 0, near).y + Math.max(1.1, high * 0.8));
      ok += this.#sees(a, b, y + lookY, cy);
    }
    return ok / 12;
  }

  /** 選角：繞著車拍 */
  orbit(target, angle, dist, high, lookY, fov, shiftX = 0, shiftY = 0) {
    this.glide.on = false;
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
