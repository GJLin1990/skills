// 把模擬狀態翻譯成水花：船側扇形、噴射水柱、甩尾水牆、落水爆花、碰撞濺射
import { KIND } from './spray.js';
import { clamp, lerp } from '../sim/world.js';

const R = () => Math.random();
const N = () => Math.random() * 2 - 1;

export class SkiFx {
  constructor(spray) {
    this.spray = spray;
    this.acc = [0, 0, 0, 0];
  }

  /** gain：依距離與畫質縮放的發射量 */
  update(ski, dt, gain, waterY) {
    const s = this.spray;
    const sp = ski.speed;
    if (gain <= 0 || sp < 2.5) return;
    const { p, v, fwd, left } = ski;
    const wet = ski.imm;
    const f = clamp(sp / 34, 0, 1.35);
    const at = (lx, ly, lz) => [p.x + left.x * lx + ski.up.x * ly + fwd.x * lz, p.y + left.y * lx + ski.up.y * ly + fwd.y * lz, p.z + left.z * lx + ski.up.z * ly + fwd.z * lz];
    const take = (i, rate) => {
      this.acc[i] += rate * dt * gain;
      const n = Math.floor(this.acc[i]);
      this.acc[i] -= n;
      return Math.min(n, 40);
    };
    if (wet > 0.03) {
      // 船側切水
      const side = clamp(-ski.slip * 1.6, -1, 1); // 往右滑（slip>0）→ 右舷水花大
      for (let i = take(0, 210 * f * f); i > 0; i--) {
        const m = R() < 0.5 + side * -0.45 ? -1 : 1;
        const z = lerp(0.7, -0.7, R());
        const [x, , zz] = at(m * 0.5, -0.1, z);
        const y = Math.max(waterY, p.y - 0.35) + 0.04;
        const out = (1.6 + 4.2 * f * R()) * m;
        const mist = R() < 0.24;
        s.emit(x, y, zz, v.x * 0.34 + left.x * out + N() * 0.6, 1.2 + 3.1 * f * R(), v.z * 0.34 + left.z * out + N() * 0.6, mist ? 0.55 + R() * 0.4 : 0.45 + R() * 0.45, mist ? 0.3 + R() * 0.3 : 0.012 + R() * 0.02, mist ? KIND.MIST : KIND.DROP);
      }
      // 噴射水柱（公雞尾）
      const thr = ski.nitroOn ? 1.5 : ski.controls.throttle;
      for (let i = take(1, 230 * f * thr * ski.jet); i > 0; i--) {
        const [x, y, z] = at(N() * 0.12, -0.1, -1.55);
        const k = R();
        const back = 0.18 + 0.2 * k;
        const mist = R() < 0.26;
        s.emit(x, y, z, v.x * back + N() * 0.9, 3.0 + 5.4 * f * k * (ski.nitroOn ? 1.25 : 1), v.z * back + N() * 0.9, mist ? 0.8 + R() * 0.6 : 0.7 + R() * 0.6, mist ? 0.3 + R() * 0.36 : 0.012 + R() * 0.024, mist ? KIND.MIST : KIND.DROP);
      }
      // 甩尾：往彎外掃出一面水牆
      const sl = Math.abs(ski.slip);
      if (sl > 0.16) {
        const m = ski.slip > 0 ? -1 : 1; // 往哪邊滑就往哪邊推水
        const pw = clamp((sl - 0.12) * 2.4, 0, 1.3) * f;
        for (let i = take(2, 300 * pw); i > 0; i--) {
          const z = lerp(0.5, -1.45, Math.sqrt(R()));
          const [x, , zz] = at(m * (0.5 + R() * 0.2), -0.15, z);
          const y = Math.max(waterY, p.y - 0.4) + 0.02;
          const out = m * (3.2 + 7.5 * pw * R());
          const mist = R() < 0.24;
          s.emit(x, y, zz, v.x * 0.52 + left.x * out + N(), 2.2 + 5.6 * pw * R(), v.z * 0.52 + left.z * out + N(), mist ? 0.75 + R() * 0.55 : 0.6 + R() * 0.6, mist ? 0.34 + R() * 0.44 : 0.014 + R() * 0.03, mist ? KIND.MIST : KIND.DROP);
        }
      }
      // 蓄力火花
      if (ski.driftLevel > 0) {
        for (let i = take(3, 46 + ski.driftLevel * 22); i > 0; i--) {
          const m = R() < 0.5 ? -1 : 1;
          const [x, y, z] = at(m * 0.45, 0, -1.3);
          s.emit(x, y, z, v.x * 0.55 + N() * 2.4, 2 + R() * 3.6, v.z * 0.55 + N() * 2.4, 0.35 + R() * 0.3, 0.045 + R() * 0.035, KIND.SPARK, ski.driftLevel - 1);
        }
      }
    }
  }

  /** 落水：水冠往兩側炸開，中間留空，車身看得見 */
  land(ski, power, waterY, gain) {
    const n = Math.round((40 + power * 190) * gain);
    const { p, v } = ski;
    const course = Math.atan2(v.x, v.z);
    for (let i = 0; i < n; i++) {
      const mist = R() < 0.24;
      const side = R() < 0.5 ? 1 : -1;
      const a = mist ? course + side * (1.2 + N() * 0.75) : R() * 6.283;
      const o = (1.5 + 5.5 * power) * ((mist ? 0.8 : 0.5) + R());
      const sx = Math.sin(a);
      const sz = Math.cos(a);
      this.spray.emit(p.x + sx * 0.8, waterY + 0.05, p.z + sz * 0.8, v.x * (mist ? 0.72 : 0.55) + sx * o, 1.6 + (mist ? 4.2 : 6.5) * power * R(), v.z * (mist ? 0.72 : 0.55) + sz * o, mist ? 0.55 + R() * 0.5 : 0.7 + R() * 0.7, mist ? 0.34 + R() * 0.5 : 0.016 + R() * 0.034, mist ? KIND.MIST : KIND.DROP);
    }
  }

  hit(x, y, z, power, gain, hard) {
    const n = Math.round((14 + power * 60) * gain);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283;
      const o = 2 + 6 * power * R();
      const k = hard && R() < 0.35 ? KIND.SPARK : R() < 0.3 ? KIND.MIST : KIND.DROP;
      this.spray.emit(x, y, z, Math.cos(a) * o, 1.5 + 5 * R() * power, Math.sin(a) * o, 0.4 + R() * 0.5, k === KIND.MIST ? 0.35 + R() * 0.4 : 0.018 + R() * 0.024, k, 1);
    }
  }

  pickup(x, y, z, v) {
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.283;
      this.spray.emit(x, y, z, v.x * 0.8 + Math.cos(a) * 4, 1.5 + R() * 4, v.z * 0.8 + Math.sin(a) * 4, 0.4 + R() * 0.3, 0.07, KIND.SPARK, 0);
    }
  }
}
