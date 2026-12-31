// 道具賽：道具箱、六種道具加氮氣、飛行物與中招的效果。跟畫面無關，可以在 Node 裡快轉測試。
// 格子是排隊的：先拿到的先用，按衝刺就用掉最前面那一個，不能跳著挑。
import { clamp, lerp } from './world.js';

export const ITEMS = {
  snack: { name: '氮氣', tip: '整條加滿，往前猛衝三秒' },
  banana: { name: '香蕉皮', tip: '往車後撒三片，踩到的原地打轉' },
  bubble: { name: '泡泡彈', tip: '追上前面那台，包起來浮在半空' },
  magnet: { name: '磁鐵', tip: '吸住前車，把你拉過去、把它拖慢' },
  shield: { name: '泡泡盾', tip: '擋掉一次攻擊，破掉時再推你一把' },
  cloud: { name: '瞌睡雲', tip: '前面每一台頭上都下雨，全部變慢' },
  onigiri: { name: '巨大飯糰', tip: '變成巨無霸，碰到誰誰就飛出去' },
};
export const ITEM_IDS = Object.keys(ITEMS);

// 名次越後面，越容易拿到翻盤的道具　[領先, 中段, 後段]
const ODDS = {
  snack: [2.2, 2.4, 2], banana: [4.4, 2.2, 0.6], bubble: [0.5, 3, 3], magnet: [0, 1.6, 2.6], shield: [3.6, 1.8, 0.8], cloud: [0, 1, 2], onigiri: [0, 0.8, 2.2],
};
const SHOT = { over: 17, min: 44, life: 4.2, hit: 2.1 };
/** 效果持續幾秒 */
export const LAST = { shield: 10, big: 6, magnet: 3, rain: 3.6, spin: 1.5, bubble: 2.3 };
export const SLOTS = 2;
export const CAN = 3; // 一個氮氣衝幾秒
const ROLL = 0.75; // 道具欄轉動多久才停

export class Items {
  constructor(sim) {
    this.sim = sim;
    const { track } = sim;
    // 沿用補給的位置，每隔幾排換成一整排道具箱
    const rows = [...new Set(sim.pickups.filter((p) => !p.lift).map((p) => Math.round(p.row)))];
    this.rows = rows.filter((_, i) => i % 2 === 1);
    this.boxes = [];
    for (const r of this.rows) {
      const s = Math.min(...sim.pickups.filter((p) => p.row === r).map((p) => p.s));
      const a = track.at(s, 0, {});
      for (let k = 0; k < 4; k++) {
        const off = (k - 1.5) * (a.w * 0.46);
        const q = track.at(s, off, {});
        this.boxes.push({ x: q.x, y: q.y + 0.85, z: q.z, s, off, taken: 0, id: this.boxes.length });
      }
    }
    this.reset();
  }

  reset() {
    this.drops = [];
    this.shots = [];
    this.n = 0;
    for (const b of this.boxes) b.taken = 0;
    for (const s of this.sim.skis) clear(s);
  }

  /** 道具賽裡，這一排點心讓位給道具箱 */
  owns(p) {
    return this.rows.includes(p.row);
  }

  #pick(s) {
    const n = this.sim.list.length;
    const u = n > 1 ? (s.rank - 1) / (n - 1) : 0.5;
    const w = Object.entries(ODDS).map(([id, [a, b, c]]) => [id, (u < 0.5 ? lerp(a, b, u * 2) : lerp(b, c, u * 2 - 1)) * (s.items.some((i) => i.id === id) ? 0.35 : 1)]);
    let r = this.sim.rnd() * w.reduce((t, x) => t + x[1], 0);
    for (const [id, v] of w) if ((r -= v) <= 0) return id;
    return 'shield';
  }

  step(dt) {
    const { sim } = this;
    for (const s of sim.list) if (s.magnet > 0 && s.pull) s.pull.tug = 0.25; // 被磁鐵吸住的那台會被拖慢
    for (const b of this.boxes) {
      if (b.taken > 0) b.taken -= dt;
      if (!sim.land) b.y = sim.waves.height(b.x, b.z, sim.t) + 0.75;
    }
    for (const s of sim.list) {
      this.#boxes(s);
      for (const it of s.items) if (it.wait > 0 && (it.wait -= dt) <= 0) sim.emit({ type: 'got', ski: s, id: it.id });
      this.#giant(s, dt);
    }
    this.#drops(dt);
    this.#shots(dt);
  }

  #boxes(s) {
    if (!this.sim.racing || s.ghost > 1.5 || s.remote?.full || s.items.length >= SLOTS || s.out > 0 || s.finished) return;
    const r = 1.75;
    for (const b of this.boxes) {
      if (b.taken > 0 || (b.x - s.p.x) ** 2 + (b.z - s.p.z) ** 2 > r * r || Math.abs(b.y - s.p.y) > 2.6) continue;
      b.taken = 5;
      if (s.remote) return; // 抽到什麼由牠自己那台裝置決定
      s.items.push({ id: this.#pick(s), wait: ROLL });
      this.sim.emit({ type: 'box', ski: s, p: b });
      return;
    }
  }

  /** 電腦：前方最順路的一個道具箱在哪個橫向位置 */
  lure(s, off) {
    if (s.items.length >= SLOTS || s.out > 0) return null;
    const L = this.sim.track.length;
    let best = null;
    let bd = 6.5;
    for (const b of this.boxes) {
      if (b.taken > 0) continue;
      let d = b.s - s.s;
      if (d < -L / 2) d += L;
      if (d < 7 || d > 48) continue;
      const w = Math.abs(b.off - off);
      if (w < bd) {
        bd = w;
        best = b.off;
      }
    }
    return best;
  }

  /** 前面 far 公尺內最近的對手 */
  ahead(s, far) {
    let best = null;
    let bd = far;
    for (const o of this.sim.list) {
      if (o === s || o.finished) continue;
      const d = this.gap(s, o);
      if (d > 2 && d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  /** o 在 s 前面多少公尺（只看賽道位置，不管圈數） */
  gap(s, o) {
    const L = this.sim.track.length;
    let d = (((o.s - s.s) % L) + L) % L;
    if (d > L / 2) d -= L;
    return d;
  }

  /** 按下衝刺：用掉排在最前面的那一個 */
  use(s) {
    const it = s.items[0];
    if (!it || it.wait > 0 || s.out > 0 || s.finished || !this.sim.racing) return false;
    s.items.shift();
    this.fire(s, it.id);
    return true;
  }

  /** 道具生效。連線時別台裝置用的道具也從這裡進來 */
  fire(s, id, at = null) {
    const { sim } = this;
    let to = null;
    if (id === 'snack') s.snack = Math.max(s.snack, 0) + CAN;
    else if (id === 'shield') s.shield = LAST.shield;
    else if (id === 'onigiri') s.big = LAST.big;
    else if (id === 'magnet') {
      s.magnet = LAST.magnet;
      to = s.pull = at ? at.to : this.ahead(s, 130);
      if (!s.pull) s.mini = Math.max(s.mini, 1.6); // 前面沒人就當作加速
    } else if (id === 'banana') {
      // 一次三片，左中右攤開
      const L = sim.track.length;
      const s0 = at?.s ?? s.s;
      const o0 = at?.off ?? s.near.off ?? 0;
      for (const k of [0, -1, 1]) {
        const q = sim.track.at((s0 - 2.9 - Math.abs(k) * 0.7 + L) % L, 0, {});
        const off = clamp(o0 + k * 2.6, -q.w + 0.7, q.w - 0.7);
        this.drops.push({ id: ++this.n, x: q.x - q.tz * off, z: q.z + q.tx * off, y: s.p.y + 0.4, vy: 3.2, s: (s0 - 2.9 - Math.abs(k) * 0.7 + L) % L, off, by: s, t: 0, yaw: (this.n * 2.4) % 6.28, from: { x: s.p.x, z: s.p.z } });
      }
      while (this.drops.length > 27) this.drops.shift();
    } else if (id === 'bubble') {
      to = at ? at.to : this.ahead(s, 170);
      this.shots.push({ id: ++this.n, s: (at?.s ?? s.s) + 2.6, off: clamp(at?.off ?? s.near.off ?? 0, -9, 9), v: Math.max(s.speed + SHOT.over, SHOT.min), by: s, target: to, t: 0, x: s.p.x, y: s.p.y, z: s.p.z });
    } else if (id === 'cloud') {
      for (const o of sim.list) if (o !== s && !o.finished && o.rank < s.rank) this.strike(o, 'cloud', s);
    }
    sim.emit({ type: 'use', ski: s, id, to, s: s.s, off: s.near.off ?? 0 });
  }

  /** 中招。回傳是否真的打到 */
  strike(o, kind, by) {
    const { sim } = this;
    if (o.remote || o.finished || o.ghost > 0 || o.safe > 0 || o.out > 0 || o.big > 0) return false; // 別台裝置的車由那台裝置自己判定
    if (o.shield > 0) {
      this.block(o, kind, by);
      return false;
    }
    this.hurt(o, kind, by);
    return true;
  }

  block(o, kind, by) {
    o.shield = 0;
    o.safe = 1.2;
    o.mini = Math.max(o.mini, 1.1);
    this.sim.emit({ type: 'block', ski: o, by, kind });
  }

  hurt(o, kind, by) {
    if (kind === 'cloud') o.rain = LAST.rain;
    else {
      o.outKind = kind === 'bubble' ? 'bubble' : 'spin';
      o.out = o.outT = kind === 'bubble' ? LAST.bubble : LAST.spin;
      o.safe = o.out + 2; // 醒來後一小段時間不會再中招
      o.snack = o.magnet = o.mini = 0;
      o.drift = 0;
      o.driftLevel = 0;
      if (o.outKind === 'bubble' && !o.remote) o.setGhost(o.out + 0.1, true);
      o.struck = (o.struck ?? 0) + 1;
    }
    if (by && by !== o) by.landed = (by.landed ?? 0) + 1;
    this.sim.emit({ type: 'struck', ski: o, by, kind, last: kind === 'cloud' ? o.rain : o.out });
  }

  /** 別台裝置回報踩到香蕉皮：把那一片收掉 */
  peel(s) {
    let i = -1;
    let bd = 100;
    this.drops.forEach((d, k) => {
      const r = (s.p.x - d.x) ** 2 + (s.p.z - d.z) ** 2;
      if (r < bd) [bd, i] = [r, k];
    });
    if (i >= 0) this.drops.splice(i, 1);
  }

  /** 變大的時候碰到誰，誰就轉圈飛開 */
  #giant(s) {
    if (s.big <= 0) return;
    for (const o of this.sim.list) {
      if (o === s || o.big > 0) continue;
      const dx = o.p.x - s.p.x;
      const dz = o.p.z - s.p.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d > 3.3 || Math.abs(o.p.y - s.p.y) > 2) continue;
      if (this.strike(o, 'giant', s)) o.body.applyImpulse({ x: (dx / d) * o.m * 7, y: o.m * 4.5, z: (dz / d) * o.m * 7 }, true);
    }
  }

  #drops(dt) {
    const { sim } = this;
    this.drops = this.drops.filter((d) => {
      d.t += dt;
      const h = sim.waves.height(d.x, d.z, sim.t) + (sim.land ? 0 : 0.05);
      d.vy -= 16 * dt;
      d.y = Math.max(h, d.y + d.vy * dt);
      if (d.y <= h) d.vy = 0;
      if (d.t > 45) return false;
      for (const s of sim.list) {
        if ((s === d.by && d.t < 1.6) || s.ghost > 0 || s.finished || (s.remote && s.big <= 0)) continue; // 別台裝置的車踩到了沒，等牠回報
        if ((s.p.x - d.x) ** 2 + (s.p.z - d.z) ** 2 > 2.1 || s.p.y - d.y > 1.5) continue;
        if (s.big > 0) sim.emit({ type: 'squash', ski: s, x: d.x, y: d.y, z: d.z });
        else this.strike(s, 'banana', d.by);
        return false;
      }
      return true;
    });
  }

  #shots(dt) {
    const { sim } = this;
    const L = sim.track.length;
    this.shots = this.shots.filter((b) => {
      b.t += dt;
      b.s = (b.s + b.v * dt) % L;
      const o = b.target;
      let d = 999;
      if (o && !o.finished) {
        d = o.s - b.s;
        if (d < -L / 2) d += L;
        if (d > L / 2) d -= L;
        if (d > -3 && d < 70) b.off += clamp((o.near.off ?? b.off) - b.off, -13 * dt, 13 * dt);
        b.near = d;
      }
      const a = sim.track.at(b.s, b.off, (b.at ??= {}));
      b.x = a.x;
      b.z = a.z;
      const y = sim.waves.height(a.x, a.z, sim.t) + 1;
      b.y = b.t < 0.05 ? y : lerp(b.y, y, 1 - Math.exp(-dt * 14));
      for (const s of sim.list) {
        if (s === b.by || s.ghost > 0 || s.finished) continue;
        if ((s.p.x - b.x) ** 2 + (s.p.z - b.z) ** 2 > SHOT.hit ** 2 || Math.abs(s.p.y - b.y) > 2.8) continue;
        this.strike(s, 'bubble', b.by);
        sim.emit({ type: 'pop', x: b.x, y: b.y, z: b.z });
        return false;
      }
      if (b.t > SHOT.life || d < -9) {
        sim.emit({ type: 'pop', x: b.x, y: b.y, z: b.z });
        return false;
      }
      return true;
    });
  }

  /** 快被打到了嗎：給畫面與音效的警告（秒），沒有則 Infinity */
  threat(s) {
    let t = Infinity;
    for (const b of this.shots) if (b.target === s && b.near > 0) t = Math.min(t, b.near / Math.max(6, b.v - s.speed));
    return t;
  }

  /* ------------------------------------------------ 電腦怎麼用道具 */
  think(pilot, dt) {
    const { ski: s, L } = pilot;
    const it = s.items[0];
    if (!it || it.id === 'snack' || it.wait > 0 || s.out > 0) {
      pilot.itemT = L.think * (0.5 + this.sim.rnd());
      return;
    }
    pilot.itemT -= dt;
    pilot.holdT = pilot.held === it ? pilot.holdT + dt : 0;
    pilot.held = it;
    const danger = this.threat(s) < 0.9;
    if (it.id === 'shield' && danger && this.sim.rnd() < L.sharp) return void this.use(s);
    if (pilot.itemT > 0) return;
    const front = this.ahead(s, 110);
    let go = pilot.holdT > 9; // 拿太久就用掉
    if (it.id === 'banana') go ||= this.sim.list.some((o) => o !== s && this.gap(s, o) < -3 && this.gap(s, o) > -26);
    else if (it.id === 'bubble') go ||= !!front;
    else if (it.id === 'magnet') go ||= !!front && this.gap(s, front) > 8;
    else if (it.id === 'shield') go ||= pilot.holdT > 4;
    else if (it.id === 'cloud') go ||= s.rank > 1;
    else if (it.id === 'onigiri') go ||= !!this.ahead(s, 24) || pilot.holdT > 4;
    if (go) this.use(s);
  }
}

function clear(s) {
  s.items = [];
  s.nitroHeld = false;
  Object.assign(s, { snack: 0, shield: 0, big: 0, magnet: 0, pull: null, rain: 0, out: 0, outT: 1, outKind: '', safe: 0, tug: 0, struck: 0, landed: 0 });
}
export const clearItems = clear;
