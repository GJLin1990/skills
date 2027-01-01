// AI 對手：沿賽車線前視轉向，入彎減速或甩尾，閃避障礙與其他車手，直線才開氮氣。
import { clamp, lerp, smooth, wrapAngle } from './world.js';
import { TUNE } from './ski.js';
import { sway } from './blocks.js';
import { landing } from './bloom.js';

// 用 tools/rookie.mjs 對過：輕鬆＝不用氮氣也搶得到前面；標準＝會用氮氣的新手第一、二名，不用的落在後段但追得到；硬派＝要會甩尾
export const LEVELS = {
  easy: { pace: 0.85, nitro: 0.8, latAcc: 15.4, jitter: 2.6, band: 0.14, rocket: 0, wait: 1.6, think: 4.2, sharp: 0.02, eyes: 0.35, flop: 0.26, swirl: 0.2 },
  normal: { pace: 0.94, nitro: 1.5, latAcc: 18, jitter: 1.7, band: 0.09, rocket: 0.2, wait: 2, think: 2.2, sharp: 0.05, eyes: 0.6, flop: 0.15, swirl: 0.11 },
  hard: { pace: 1.02, nitro: 3, latAcc: 20, jitter: 0.8, band: 0.045, rocket: 0.8, wait: 1, think: 1, sharp: 0.2, eyes: 0.9, flop: 0.06, swirl: 0.04 },
};

/** 六種開車個性：drift 愛甩尾　nitro 敢開氮氣　line 習慣偏哪一邊 */
export const MOODS = [
  { drift: 0.6, nitro: 0.7, line: 0.3 },
  { drift: 0.8, nitro: 0.5, line: -0.5 },
  { drift: 0.6, nitro: 1.0, line: -1.0 },
  { drift: 0.5, nitro: 0.9, line: 0.8 },
  { drift: 0.4, nitro: 0.6, line: 0 },
  { drift: 1.0, nitro: 0.5, line: 0.7 },
];

export class Pilot {
  constructor(sim, ski, rnd, level, persona) {
    this.sim = sim;
    this.ski = ski;
    this.rnd = rnd;
    this.L = LEVELS[level];
    this.persona = persona ?? MOODS[4];
    this.offset = 0;
    this.wander = rnd() * 100;
    this.dodge = 0;
    this.driftT = 0;
    this.itemT = 2;
    this.holdT = 0;
    this.a = {};
    this.b = {};
  }

  /** 前面有擋路的東西：選一邊，瞄準它旁邊的空隙開過去。會動的看「我到的時候它在哪裡」 */
  #pass(off, cur, room, sp) {
    const { ski, sim } = this;
    const L = sim.track.length;
    let best = null;
    for (const b of sim.solids) {
      let ds = b.s - ski.s;
      if (ds > L / 2) ds -= L;
      if (ds < -L / 2) ds += L;
      if (ds < -1.5 || ds > 12 + sp * 1.5) continue;
      const at = b.kind === 'cross' ? sway(b, sim.t + Math.max(0, ds) / sp) : b.off;
      const need = b.r + 1.75;
      // 沿著目前到目標的連線，經過它的時候會在哪裡
      const there = lerp(cur, off, clamp(ds / Math.max(8, 7 + sp * 0.72), 0, 1));
      if (Math.abs(there - at) >= need && Math.abs(off - at) >= need) continue;
      if (best && best.ds < ds) continue;
      if (this.side?.b !== b) this.side = { b, e: there > at ? 1 : -1 };
      let { e } = this.side;
      if (Math.abs(at + e * need) > room + 0.4) e = this.side.e = -e;
      best = { ds, off: clamp(at + e * need, -room, room) };
    }
    return best;
  }

  /** 被花苞彈上天：看著落點修方向。偶爾會看錯，摔到路外面去 */
  #soar(h, c) {
    if (this.flight !== h) {
      this.flight = h;
      const w = this.sim.track.at(h.B.s1, 0, this.a).w;
      this.aim = this.rnd() < this.L.flop ? (h.base + h.lean > 0 ? 1 : -1) * (w + 2.5) : (this.rnd() * 2 - 1) * (5.4 - this.L.eyes * 3);
    }
    c.steer = clamp((this.aim - landing(h)) * 0.45, -1, 1);
    c.throttle = 1;
    c.brake = c.pitch = 0;
    c.drift = false;
    c.use = 0;
  }

  update(dt) {
    const { ski, sim } = this;
    const tr = sim.track;
    const c = ski.controls;
    const sp = Math.max(ski.speed, 4);
    this.wander += dt * 0.16;
    if (ski.hop) return this.#soar(ski.hop, c);

    // 橡皮筋：落後玩家稍微加速、領先稍微放慢（幅度小，仍以實力為主）
    let pace = this.L.pace;
    const foe = sim.racing ? sim.rival(ski) : null;
    if (foe && foe !== ski) {
      // 玩家落後時多等一點（硬派不等）
      const d = clamp((foe.dist - ski.dist) / 140, -1, 1);
      pace += d * this.L.band * (d < 0 ? this.L.wait : 1);
    }

    // 前方彎度 → 目標速度
    // 每一段都要求「煞得下來」：v² = v彎² + 2·減速度·距離
    let kmax = 0;
    let vt = 60;
    for (let d = 3; d < 24 + sp * 1.5; d += 6) {
      const i = tr.idx(Math.round((ski.s + d) / tr.step));
      const k = tr.lk[i];
      if (Math.abs(k) > Math.abs(kmax) && d < 16 + sp) kmax = k;
      const vc2 = (this.L.latAcc * (1 + tr.lean[i])) / Math.max(2e-3, Math.abs(k));
      vt = Math.min(vt, Math.sqrt(vc2 + 2 * 5 * Math.max(0, d - 8)));
    }
    this.kmax = kmax;
    vt *= lerp(1, pace, 0.6);
    const kNow = tr.lk[tr.idx(Math.round((ski.s + sp * 0.22) / tr.step))];

    // 前視點與閃避
    let look = 7 + sp * 0.72; // 前視時間要大於轉向延遲的兩倍，否則會蛇行
    const a = tr.at(ski.s + look, 0, this.a);
    const room = a.w - (sim.land ? 2.2 : 4);
    let off = a.line + Math.sin(this.wander + ski.index * 2.1) * this.L.jitter + this.persona.line;
    const box = sim.items?.lure(ski, ski.near.off ?? off);
    if (box !== null && box !== undefined) off = lerp(off, box, 0.85);
    let dodge = 0;
    let press = 0;
    let yieldTo = 0;
    for (const o of sim.cars) {
      if (o === ski || o.ghost > 0) continue;
      let ds = o.dist - ski.dist;
      const wrapL = tr.length;
      ds = ((ds % wrapL) + wrapL) % wrapL;
      if (ds > wrapL / 2) ds -= wrapL;
      if (ds > -4.5 && ds < 17 && o.near.off !== undefined && ski.near.off !== undefined) {
        const lat = o.near.off - ski.near.off;
        // 並排貼身時主動讓開，不會把別人往牆上擠；對玩家讓得最乾脆
        if (ds < 4.4 && ds > -4.4 && Math.abs(lat) < 3.6) {
          const w = smooth(3.6, 2.1, Math.abs(lat)) * (o.human ? 1 : 0.5);
          if (w > press) {
            press = w;
            yieldTo = lat > 0 ? -1 : 1;
          }
        }
        if (Math.abs(lat) < 3.4) dodge += (lat > 0 ? -1 : 1) * (3.8 - Math.abs(lat)) * smooth(18, 4, Math.abs(ds));
      }
    }
    for (const h of sim.hazards) {
      if (h.b) continue; // 會擋路的另外處理
      let ds = h.s - ski.s;
      if (ds > tr.length / 2) ds -= tr.length;
      if (ds < -tr.length / 2) ds += tr.length;
      if (h.whirl) {
        // 漩渦：早一點看到就早一點繞。偶爾會不小心
        if (ds < -8 || ds > 62) continue;
        if (this.eye !== h) {
          this.eye = h;
          this.careless = this.rnd() < this.L.swirl;
        }
        if (this.careless || ski.eddy || ski.washed > 0) continue;
      }
      if (ds > -4 && ds < (h.whirl ? 62 : 42)) {
        const lat = h.off - (off + this.dodge);
        const need = h.r + (h.soft ? 1 : 2.4);
        if (Math.abs(lat) < need) dodge += (lat > 0 ? -1 : 1) * (need - Math.abs(lat)) * 1.5;
      }
    }
    // 閃開地上的香蕉皮（眼力看難度）
    if (sim.items)
      for (const d of sim.items.drops) {
        let ds = d.s - ski.s;
        if (ds > tr.length / 2) ds -= tr.length;
        if (ds < -tr.length / 2) ds += tr.length;
        if (ds < 0 || ds > 34 || (d.id * 37 + ski.index * 11) % 100 > this.L.eyes * 100) continue;
        const lat = d.off - (off + this.dodge);
        if (Math.abs(lat) < 3.4) dodge += (lat > 0 ? -1 : 1) * (3.4 - Math.abs(lat)) * 1.6;
      }
    this.dodge = lerp(this.dodge, clamp(dodge, -9, 9), 1 - Math.exp(-dt * 4));
    off = clamp(off + this.dodge, -room, room);
    // 偏離太多時分段回到賽車線，不急切
    const cur = ski.near.off ?? off;
    off = clamp(off, cur - 9, cur + 9);
    const pass = this.#pass(off, cur, room, sp);
    if (pass) {
      off = pass.off;
      look = clamp(pass.ds + 2, 7, look);
    }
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
    // 整台車朝反方向（剛被漩渦甩出來）：選定一邊就一路打到底，不要左右猶豫
    if (Math.abs(err) > 1.8) steer = this.turn ??= err > 0 ? -1 : 1;
    else this.turn = null;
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
    if (ski.snack > 0 || ski.magnet > 0 || ski.big > 0) c.throttle = Math.max(c.throttle, Math.abs(kmax) < 0.014 ? 1 : 0.6); // 衝刺中就大膽一點
    if (press > 0.3) c.throttle *= 1 - 0.3 * press;
    c.brake = over > 8 ? clamp((over - 8) * 0.12, 0, 0.7) : 0;

    // 氮氣：存好了，等直線再用。nitro 是每秒會不會想到要按的機率
    const straight = Math.abs(kmax) < 0.0085 && Math.abs(err) < 0.22;
    const can = ski.snack <= 0 && ski.items.find((x) => x.id === 'snack');
    if (straight && can && this.rnd() < dt * this.L.nitro * (0.5 + this.persona.nitro)) c.use = 1 << can.slot;
    c.pitch = 0;
    if (ski.dizzy > 0) c.steer = c.steer * 0.4 + Math.sin(sim.t * 3.3 + ski.index) * 0.55; // 左右顛倒：電腦也會開得東倒西歪
    if (sim.items) sim.items.think(this, dt);
  }
}
