// 儀表資料：把模擬數值整理成「儀表板想看的東西」，含引擎轉速、與最佳圈的即時差距
import { clamp, lerp } from '../sim/world.js';
import { TUNE, DRIFT_LEVELS } from '../sim/ski.js';

const BINS = 100;

export class Telemetry {
  constructor() {
    this.ref = {}; // 各排行榜分類的最佳圈軌跡（僅留在記憶體）
    this.reset('', { laps: 3, list: [] });
  }

  reset(key, sim, best = Infinity) {
    this.key = key;
    Object.assign(this, { hold: 0, rpm: 0, peak: 0, peakT: 0, speed: 0, nitro: 0, nitroOn: false, mini: 0, level: 0, charge: 0, rank: 1, field: sim.list?.length ?? 1, lap: 1, laps: sim.laps, lapT: 0, raceT: 0, best, delta: null, gx: 0, gz: 0, roll: 0, air: 0, wrong: false, boot: 0, red: false, t: 0, lastLap: 0, lastLapT: 9 });
    this.trace = new Float32Array(BINS + 1);
    this.bin = -1;
    this.lapNo = 0;
  }

  /** wantGo：倒數時玩家有沒有在催油門 */
  update(sim, me, dt, live, wantGo) {
    this.t += dt;
    this.boot += dt;
    const kmh = (me.fall > 0 ? Math.hypot(me.speed, me.v.y) : me.speed) * 3.6; // 往下掉的時候看的是往下的速度
    this.speed = kmh;
    // 吃到的補給還在飛向儀表時先不加上去，光點到了數字才跳
    this.nitro = clamp((me.nitro - this.hold) / TUNE.nitroMax, 0, 1);
    this.next = me.items[0]?.wait <= 0 ? me.items[0].id : '';
    this.tank = clamp(me.snack / me.snackT, 0, 1);
    this.nitroOn = me.nitroOn;
    this.mini = me.mini;
    this.level = me.driftLevel;
    const lv = me.driftLevel;
    this.charge = lv >= 3 ? 3 : lv + clamp((me.driftCharge - (lv ? DRIFT_LEVELS[lv - 1] : 0)) / (DRIFT_LEVELS[lv] - (lv ? DRIFT_LEVELS[lv - 1] : 0)), 0, 1);
    if (!me.drift) this.charge = 0;
    this.air = me.airborne ? me.air : 0;
    this.wrong = me.wrong > 1 && !me.finished;
    this.roll = Math.asin(clamp(me.left.y, -1, 1));
    // 轉速：油門帶動、離水空轉、氮氣頂到紅線
    const th = live ? me.controls.throttle : wantGo ? 0.92 : 0;
    let want = 0.13 + th * (0.3 + 0.44 * clamp(me.speed / 34, 0, 1.1));
    if (me.airborne) want += 0.22 * th;
    if (me.nitroOn) want = 0.985;
    else if (me.mini > 0) want = Math.max(want, 0.93);
    if (!live && wantGo) want = 0.86 + 0.08 * Math.sin(this.t * 19);
    want += (Math.sin(this.t * 41) + Math.sin(this.t * 67)) * 0.006 * (0.4 + th);
    this.rpm = lerp(this.rpm, clamp(want, 0.1, 1), 1 - Math.exp(-dt * (want > this.rpm ? 9 : 5)));
    if (this.rpm > this.peak) {
      this.peak = this.rpm;
      this.peakT = 0.7;
    } else if ((this.peakT -= dt) < 0) this.peak = lerp(this.peak, this.rpm, 1 - Math.exp(-dt * 5));
    this.red = this.rpm > 0.9;

    this.rank = me.rank || 1;
    this.lap = Math.min(me.lap + 1, sim.laps);
    this.raceT = sim.racing ? (me.finished ? me.finishTime : sim.raceT) : 0;
    this.lapT = sim.racing && !me.finished ? sim.raceT - me.lapStart : 0;
    this.lastLapT += dt;
    if (me.lapTimes.length > this.lapNo) {
      const t = me.lapTimes[this.lapNo];
      this.trace[BINS] = t;
      if (t < (this.ref[this.key]?.[BINS] ?? Infinity) && this.bin > BINS * 0.8) this.ref[this.key] = this.trace.slice();
      this.lapNo = me.lapTimes.length;
      this.lastLap = t;
      this.lastLapT = 0;
      this.best = Math.min(this.best, t);
      this.bin = -1;
      this.delta = null;
    }
    if (sim.racing && !me.finished) {
      const b = Math.floor((me.s / sim.track.length) * BINS);
      if (b > this.bin && b < this.bin + 12) {
        for (let i = this.bin + 1; i <= b; i++) this.trace[i] = this.lapT;
        this.bin = b;
        const r = this.ref[this.key];
        this.delta = r && b > 2 ? this.lapT - r[b] : null;
      }
    }
  }
}
