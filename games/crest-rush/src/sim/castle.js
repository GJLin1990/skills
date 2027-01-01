// 魔王城堡：大魔王看到有人開進來就吐火球，一口兩顆：一顆瞄準人、一顆往路邊丟。
// 每台裝置照自己看到的車子瞄準，也只判定自己的車；落地前地上先亮紅圈，看到就閃得掉。
import { clamp } from './world.js';

const hash = (n, k) => { const s = Math.sin(n * 127.1 + k * 311.7 + 17.3) * 43758.5453; return s - Math.floor(s); };

export class Castle {
  constructor(sim) {
    this.sim = sim;
    const L = sim.track.length;
    const f = sim.map.fire;
    this.fire = { ...f, s0: f.from * L, s1: f.to * L };
    this.reset();
  }

  reset() {
    this.shots = []; // 正在天上飛的火球
    this.booms = []; // 剛炸開的
    this.spat = null;
    this.last = new Map();
    this.next = 0;
    this.n = 0;
  }

  /** 一口吐兩顆：挑最久沒被盯上的那一台，一顆丟在他照現在這樣開會開到的地方，一顆同時往路邊丟。沒有人在裡面就不吐 */
  #aim(T) {
    const f = this.fire;
    const { sim } = this;
    const L = sim.track.length;
    let who = null;
    for (const c of sim.cars) {
      if (c.finished || c.ghost > 0 || c.out > 0 || c.speed < 3) continue;
      const s = c.s + c.speed * f.fly;
      if (s < f.s0 || s > f.s1) continue;
      if (!who || (this.last.get(c) ?? -1) < (this.last.get(who) ?? -1)) who = c;
    }
    if (!who) return;
    this.last.set(who, T);
    const s = who.s + who.speed * f.fly;
    const cur = who.near.off ?? 0;
    const w = sim.track.at(s, 0, {}).w;
    const k = this.n;
    const a = clamp(cur + (hash(k, 3) - 0.5) * 2.6, -w + 1, w - 1);
    // 第二顆丟到離第一顆比較遠的那一邊，中間或另一邊永遠留一條路能走
    const side = Math.abs(a) > 1.2 ? -Math.sign(a) : hash(k, 5) < 0.5 ? -1 : 1;
    const pair = [this.#ball(T, s, a), this.#ball(T, s + hash(k, 4) * 7 - 2.5, side * (w - 0.9 - hash(k, 6) * 1.2))];
    this.shots.push(...pair);
    this.spat = pair[0];
    sim.emit({ type: 'spit', b: pair[0] });
  }

  #ball(T, s, off) {
    s %= this.sim.track.length;
    const p = this.sim.track.at(s, off, {});
    return { n: this.n++, s, off, x: p.x, y: p.y, z: p.z, t0: T, t1: T + this.fire.fly };
  }

  step() {
    if (!this.sim.racing) return;
    const T = this.sim.raceT;
    if (T >= this.next) {
      this.next = T + this.fire.every;
      this.#aim(T);
    }
    while (this.shots.length && this.shots[0].t1 <= T) this.#boom(this.shots.shift());
  }

  #gap(a, b) {
    const L = this.sim.track.length;
    let d = a - b;
    if (d > L / 2) d -= L;
    if (d < -L / 2) d += L;
    return d;
  }

  #boom(b) {
    const { sim } = this;
    this.booms.push(b);
    if (this.booms.length > 4) this.booms.shift();
    sim.emit({ type: 'boom', x: b.x, y: b.y, z: b.z, n: b.n });
    for (const c of sim.cars) {
      const d = Math.hypot(c.p.x - b.x, c.p.z - b.z);
      if (d > this.fire.r + 0.6 || c.p.y - b.y > 3.2) continue;
      if (!c.remote) c.blast(b);
    }
  }

  /** 電腦車：看到紅圈就挑一條最省事的路線。回傳想走的橫向位置，沒有要閃的就是 null */
  guide(ski, off, sp, eyes) {
    const T = this.sim.raceT;
    const cur = ski.near.off ?? off;
    const fire = this.shots.filter((b) => {
      const x = this.#gap(b.s, ski.s);
      return (b.n * 37 + ski.index * 11) % 100 < eyes * 100 && x > -2 && x < 75 && Math.abs(x - sp * (b.t1 - T)) < 11;
    });
    if (!fire.length) return null;
    const w = ski.near.w ? ski.near.w - 1.6 : 6.2;
    let best = null;
    for (let o = -w; o <= w; o += w / 8) {
      let k = Math.abs(o - cur) * 0.5 + Math.abs(o - off) * 0.3;
      for (const b of fire) k += 14 * clamp((this.fire.r + 1.5 - Math.abs(o - b.off)) / 2, 0, 1);
      if (!best || k < best.k) best = { off: o, k };
    }
    return best.off;
  }
}
