// 魔王城堡的機關：定時升降的閘門、魔王吐的火球。
// 閘門什麼時候降只看比賽時間，連線的每個人看到的都一樣；火球每台裝置照自己看到的車子瞄準，也只判定自己的車。
import { clamp } from './world.js';

/** 一道閘門分左中右三格。每一拍先把要開的升起來，再把要關的降下去，任何時候都至少有一格能過 */
export const LANES = 3;
const LIFT = 0.55; // 升上去要多久
const WAIT = 1.05; // 燈先換，過這麼久別格才降下來
const DROP = 0.3; // 降下來要多久
const HOLD = 0.55; // 底下有車就停在這裡等，不會壓到人
const hash = (n, k) => { const s = Math.sin(n * 127.1 + k * 311.7 + 17.3) * 43758.5453; return s - Math.floor(s); };

export class Castle {
  constructor(sim, make) {
    this.sim = sim;
    const { track, map } = sim;
    const L = track.length;
    this.gates = map.boss.gates.map((g, id) => {
      const a = track.at(g.at * L, 0, {});
      const wide = (a.w + 1.75) / 1.5;
      return {
        ...g, id, s: g.at * L, x: a.x, y: a.y, z: a.z, yaw: a.yaw, wide,
        lanes: [-1, 0, 1].map((k) => {
          const p = track.at(g.at * L, k * wide, {});
          return { off: k * wide, x: p.x, z: p.z, h: 0, body: make(p, wide / 2 - 0.06, a.yaw) };
        }),
      };
    });
    const f = map.boss.fire;
    this.fire = { ...f, s0: f.from * L, s1: f.to * L };
    this.reset();
  }

  reset() {
    for (const g of this.gates) for (const l of g.lanes) { l.h = 0; l.body.setEnabled(false); }
    this.shots = []; // 正在天上飛的火球
    this.booms = []; // 剛炸開的
    this.spat = null;
    this.last = new Map();
    this.next = 0;
    this.n = 0;
  }

  /** 這道門的第 lane 格在 T 秒時該降多低（0 收在上面、1 完全擋住）；warn：再過多久要降下來 */
  plan(g, lane, T) {
    const t = Math.max(0, T - 1.2) + g.shift;
    const k = Math.floor(t / g.beat);
    const x = t - k * g.beat;
    const shut = (n) => n > 0 && g.shut[n % g.shut.length].includes(lane);
    const now = shut(k);
    const was = shut(k - 1);
    if (now && was) return 1;
    if (was) return clamp(1 - x / LIFT, 0, 1);
    if (now) return clamp((x - WAIT) / DROP, 0, 1) ** 2;
    return 0;
  }

  /** 這一拍要擋住的格子亮紅燈。一到拍子燈就先換，所以一定看得到至少一格綠燈 */
  closing(g, lane, T) {
    const k = Math.floor((Math.max(0, T - 1.2) + g.shift) / g.beat);
    return k > 0 && g.shut[k % g.shut.length].includes(lane);
  }

  /** 吐一顆：挑最久沒被瞄準的那一台，丟在他照現在這樣開會開到的地方。沒有人在裡面就不吐 */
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
    const n = this.n++;
    let s = (who.s + who.speed * f.fly) % L;
    for (const g of this.gates) if (Math.abs(s - g.s) < 7) s = g.s + (s < g.s ? -7 : 7); // 被門擋住的人不會又挨打
    const a = sim.track.at(s, 0, {});
    const off = clamp((who.near.off ?? 0) + (hash(n, 3) - 0.5) * 2.6, -a.w + 1, a.w - 1);
    const p = sim.track.at(s, off, {});
    const b = { n, s, off, x: p.x, y: a.y, z: p.z, t0: T, t1: T + f.fly };
    this.shots.push(b);
    this.spat = b;
    sim.emit({ type: 'spit', b });
  }

  step(dt) {
    const { sim } = this;
    const T = sim.racing ? sim.raceT : 0;
    for (const g of this.gates)
      g.lanes.forEach((l, i) => {
        const want = this.plan(g, i, T);
        // 底下有車：停住等他過去
        const busy = l.h < 0.95 && want > 0 && sim.cars.some((c) => Math.abs(this.#gap(c.s, g.s)) < 3.1 && Math.abs((c.near.off ?? 99) - l.off) < g.wide / 2 + 1.2);
        const top = busy ? Math.max(l.h > HOLD ? HOLD : 0, Math.min(HOLD, want)) : want;
        const was = l.h;
        l.h += clamp(top - l.h, -dt / LIFT, dt / DROP);
        if (was < 0.97 && l.h >= 0.97) sim.emit({ type: 'clang', x: l.x, y: g.y, z: l.z });
        const on = l.h > 0.72;
        if (on !== l.body.isEnabled()) l.body.setEnabled(on);
      });
    if (!sim.racing) return;
    if (T >= this.next) {
      this.next = T + this.fire.every;
      this.#aim(T);
    }
    while (this.shots.length && this.shots[0].t1 <= T) this.#boom(this.shots.shift());
  }

  /** 這台車正被閘門擋著：等門開就好，不算卡住 */
  holds(s) {
    return this.gates.some((g) => { const d = this.#gap(g.s, s.s); return d > -3 && d < 8 && g.lanes.some((l) => l.h > 0.3); });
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
    if (this.booms.length > 3) this.booms.shift();
    sim.emit({ type: 'boom', x: b.x, y: b.y, z: b.z, n: b.n });
    for (const c of sim.cars) {
      const d = Math.hypot(c.p.x - b.x, c.p.z - b.z);
      if (d > this.fire.r + 0.6 || c.p.y - b.y > 3.2) continue;
      if (!c.remote) c.blast(b);
    }
  }

  /** 電腦車：同時看閘門和火球，挑一條最省事的路線。回傳想走的橫向位置，附近沒有機關就是 null */
  guide(ski, off, sp, eyes) {
    const T = this.sim.raceT;
    const cur = ski.near.off ?? off;
    const gate = this.gates.find((g) => { const d = this.#gap(g.s, ski.s); return d > -1 && d < 62; });
    const d = gate ? this.#gap(gate.s, ski.s) : 0;
    const shut = gate?.lanes.map((_, i) => { const t = T + d / Math.max(9, sp); return Math.max(this.plan(gate, i, t - 0.2), this.plan(gate, i, t), this.plan(gate, i, t + 0.25)); });
    const fire = this.shots.filter((b) => {
      const x = this.#gap(b.s, ski.s);
      return (b.n * 37 + ski.index * 11) % 100 < eyes * 100 && x > -2 && x < 70 && Math.abs(x - sp * (b.t1 - T)) < 11;
    });
    if (!gate && !fire.length) return null;
    const w = ski.near.w ? ski.near.w - 1.6 : 6.2;
    let best = null;
    for (let o = -w; o <= w; o += w / 8) {
      let k = Math.abs(o - cur) * 0.5 + Math.abs(o - off) * 0.3;
      let wall = 0;
      if (gate) gate.lanes.forEach((l, i) => { wall = Math.max(wall, shut[i] * clamp((gate.wide / 2 + 1.5 - Math.abs(o - l.off)) / 1.5, 0, 1)); });
      for (const b of fire) k += 14 * clamp((this.fire.r + 1.5 - Math.abs(o - b.off)) / 2, 0, 1);
      k += wall * 40;
      if (!best || k < best.k) best = { off: o, k, wall };
    }
    return { off: best.off, stop: !!gate && best.wall > 0.5 && d < 16 && d > 3 };
  }
}
