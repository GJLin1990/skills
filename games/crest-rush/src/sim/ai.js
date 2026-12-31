// AI 對手：沿賽車線前視轉向，入彎減速或甩尾，閃避障礙與其他車手，直線才開氮氣。
import { clamp, lerp, smooth, wrapAngle } from './world.js';
import { TUNE } from './ski.js';

export const LEVELS = {
  easy: { pace: 0.7, nitroAt: 88, latAcc: 11, jitter: 2.6, band: 0.14, rocket: 0, wait: 1.6 },
  normal: { pace: 0.81, nitroAt: 68, latAcc: 14.6, jitter: 1.7, band: 0.09, rocket: 0.2, wait: 2 },
  hard: { pace: 1.02, nitroAt: 28, latAcc: 20, jitter: 0.8, band: 0.045, rocket: 0.8, wait: 1 },
};

export class Pilot {
  constructor(sim, ski, rnd, level, persona) {
    this.sim = sim;
    this.ski = ski;
    this.rnd = rnd;
    this.L = LEVELS[level];
    this.persona = persona ?? { drift: 0.6, nitro: 0.5, line: 0 };
    this.offset = 0;
    this.wander = rnd() * 100;
    this.dodge = 0;
    this.driftT = 0;
    this.nitroHold = 0;
    this.a = {};
    this.b = {};
  }

  update(dt) {
    const { ski, sim } = this;
    const tr = sim.track;
    const c = ski.controls;
    const sp = Math.max(ski.speed, 4);
    this.wander += dt * 0.16;

    // 橡皮筋：落後玩家稍微加速、領先稍微放慢（幅度小，仍以實力為主）
    let pace = this.L.pace;
    const lead = sim.player;
    if (lead && lead !== ski && sim.racing && !lead.finished) {
      // 玩家落後時多等一點（硬派不等）
      const d = clamp((lead.dist - ski.dist) / 140, -1, 1);
      pace += d * this.L.band * (d < 0 ? this.L.wait : 1);
    }

    // 前方彎度 → 目標速度
    // 每一段都要求「煞得下來」：v² = v彎² + 2·減速度·距離
    let kmax = 0;
    let vt = 60;
    for (let d = 3; d < 24 + sp * 1.5; d += 6) {
      const k = tr.lk[tr.idx(Math.round((ski.s + d) / tr.step))];
      if (Math.abs(k) > Math.abs(kmax) && d < 16 + sp) kmax = k;
      const vc2 = this.L.latAcc / Math.max(2e-3, Math.abs(k));
      vt = Math.min(vt, Math.sqrt(vc2 + 2 * 5 * Math.max(0, d - 8)));
    }
    vt *= lerp(1, pace, 0.6);
    const kNow = tr.lk[tr.idx(Math.round((ski.s + sp * 0.22) / tr.step))];

    // 前視點與閃避
    const look = 7 + sp * 0.72; // 前視時間要大於轉向延遲的兩倍，否則會蛇行
    const a = tr.at(ski.s + look, 0, this.a);
    const room = a.w - 4;
    let off = a.line + Math.sin(this.wander + ski.index * 2.1) * this.L.jitter + this.persona.line;
    let dodge = 0;
    let press = 0;
    let yieldTo = 0;
    for (const o of sim.skis) {
      if (o === ski || o.ghost > 0) continue;
      let ds = o.dist - ski.dist;
      const wrapL = tr.length;
      ds = ((ds % wrapL) + wrapL) % wrapL;
      if (ds > wrapL / 2) ds -= wrapL;
      if (ds > -4.5 && ds < 17 && o.near.off !== undefined && ski.near.off !== undefined) {
        const lat = o.near.off - ski.near.off;
        // 並排貼身時主動讓開，不會把別人往牆上擠；對玩家讓得最乾脆
        if (ds < 4.4 && ds > -4.4 && Math.abs(lat) < 3.6) {
          const w = smooth(3.6, 2.1, Math.abs(lat)) * (o === sim.player ? 1 : 0.5);
          if (w > press) {
            press = w;
            yieldTo = lat > 0 ? -1 : 1;
          }
        }
        if (Math.abs(lat) < 3.4) dodge += (lat > 0 ? -1 : 1) * (3.8 - Math.abs(lat)) * smooth(18, 4, Math.abs(ds));
      }
    }
    for (const h of sim.hazards) {
      let ds = h.s - ski.s;
      if (ds > tr.length / 2) ds -= tr.length;
      if (ds < -tr.length / 2) ds += tr.length;
      if (ds > -4 && ds < 42) {
        const lat = h.off - (off + this.dodge);
        const need = h.r + 2.4;
        if (Math.abs(lat) < need) dodge += (lat > 0 ? -1 : 1) * (need - Math.abs(lat)) * 1.5;
      }
    }
    this.dodge = lerp(this.dodge, clamp(dodge, -9, 9), 1 - Math.exp(-dt * 4));
    off = clamp(off + this.dodge, -room, room);
    // 偏離太多時分段回到賽車線，不急切
    const cur = ski.near.off ?? off;
    off = clamp(off, cur - 9, cur + 9);
    const g = tr.at(ski.s + look, off, this.b);
    const want = Math.atan2(g.x - ski.p.x, g.z - ski.p.z);
    // 用「車頭與行進方向的平均」當參考，甩尾時才不會過度修正
    const head = Math.atan2(ski.fwd.x, ski.fwd.z);
    const course = sp > 6 ? Math.atan2(ski.v.x, ski.v.z) : head;
    const err = wrapAngle(want - head) * 0.35 + wrapAngle(want - course) * 0.65;
    // 純追蹤（pure pursuit）：把前視點換算成需要的轉彎曲率
    const dist = Math.max(6, Math.hypot(g.x - ski.p.x, g.z - ski.p.z));
    const need = (-2 * Math.sin(clamp(err, -1.4, 1.4))) / dist;
    const rate = need * Math.max(sp, 8); // 需要的轉向率
    let steer;
    steer = clamp(rate / (ski.drift ? TUNE.yawDrift : TUNE.yawNormal), -1, 1);
    if (press > 0) steer = lerp(steer, yieldTo, press * 0.85);
    if (ski.airborne) steer *= 0.3;

    // 甩尾
    const tight = Math.abs(kmax) > 0.0135;
    if (this.driftT > 0) {
      this.driftT -= dt;
      const wrongWay = ski.drift && (need * ski.drift < 0.004 || kNow * ski.drift < 0.004);
      if (wrongWay || Math.abs(kNow) < 0.008) this.driftT = 0;
      c.drift = this.driftT > 0;
    } else {
      c.drift = false;
      if (tight && Math.abs(kNow) > 0.013 && kNow * steer > 0 && sp > 17 && Math.abs(steer) > 0.32 && this.rnd() < this.persona.drift * dt * 5) {
        this.driftT = 2.4;
        c.drift = true;
      }
    }
    c.steer = steer;
    const over = sp - vt;
    c.throttle = over > 1.5 && !c.drift ? clamp(1 - over * 0.25, 0, 1) : clamp(pace, 0, 1.05);
    if (press > 0.3) c.throttle *= 1 - 0.3 * press;
    c.brake = over > 8 ? clamp((over - 8) * 0.12, 0, 0.7) : 0;

    // 氮氣：直線且油量夠
    const straight = Math.abs(kmax) < 0.0085 && Math.abs(err) < 0.22;
    if (this.nitroHold > 0) this.nitroHold -= dt;
    else if (straight && ski.nitro > this.L.nitroAt * lerp(1.3, 0.8, this.persona.nitro) && this.rnd() < dt * 1.6) this.nitroHold = 1.2 + this.rnd() * 1.2;
    c.nitro = this.nitroHold > 0 && Math.abs(kmax) < 0.012;
    c.pitch = 0;
  }
}
