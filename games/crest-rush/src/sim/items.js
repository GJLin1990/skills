// 道具賽：道具箱、七種道具加氮氣、前搖、飛行物與中招的效果。跟畫面無關，可以在 Node 裡快轉測試。
// 兩個格子各放各的：想先用哪一個就用哪一個，用掉之前不會換位置。
// 會影響別人的道具都有「前搖」：先鎖定、大家都看得到，過一下才生效，被鎖定的人來得及開盾。
import { clamp, lerp } from './world.js';

export const ITEMS = {
  snack: { name: '氮氣', tip: '整條加滿，猛衝八秒' },
  banana: { name: '香蕉皮', tip: '往車後丟一整排，最多兩台踩到，打轉完還會再滑五秒' },
  bubble: { name: '外星飛碟', tip: '追著前車飛，多遠都追得到，用光把牠吸到半空中' },
  magnet: { name: '磁鐵', tip: '吸住離你最近的前車，超過牠再吸下一台，最多兩台，持續八秒' },
  flip: { name: '方向相反', tip: '前面兩台的左右全部顛倒，持續八秒' },
  shield: { name: '泡泡盾', tip: '十五秒內擋掉一次攻擊，破掉時再推你一把' },
  cloud: { name: '下雪雲', tip: '前面兩台頭上下雪，凍成大冰塊，三秒多動不了' },
  onigiri: { name: '巨大飯糰', tip: '變成巨無霸十一秒，最多撞飛兩台' },
};
export const ITEM_IDS = Object.keys(ITEMS);

// 名次越後面，越容易拿到翻盤的道具　[領先, 中段, 最後]
// 不管第幾名，十次大約有八次是攻擊或加速；領先時攻擊會改打後面的車
const ODDS = {
  snack: [2.6, 2.4, 2.4], onigiri: [1.4, 1.6, 2.8], magnet: [1.6, 2.2, 3], bubble: [2.6, 2.6, 2], flip: [1.8, 2, 2.2], cloud: [1.2, 1.6, 2.4], banana: [1.5, 1.1, 0], shield: [1.5, 1, 0.4],
};
/** 剛拿過的不會馬上再來：上一個、上上個、再上一個 */
const AGAIN = [0.04, 0.25, 0.55];
/** 前搖幾秒：鎖定之後過多久才真的生效 */
export const WIND = { bubble: 1, magnet: 1.5, flip: 1.8, cloud: 1.8, onigiri: 0.8 };
const SHOT = { over: 17, min: 44, max: 105, fly: 2.6, life: 9, hit: 3 };
/** 效果持續幾秒。slick：轉完、被飛碟放下來之後，輪胎還會滑多久 */
export const LAST = { snack: 8, shield: 15, big: 11, magnet: 8, snow: 3.5, dizzy: 8, spin: 1.5, bubble: 2.3, slick: 5 };
export const SLOTS = 2;
export const MOST = 2; // 一個道具最多打到幾個人（被盾擋下來的也算）
const PEEL_T = 45; // 香蕉皮在路上留幾秒
export const CAN = 3; // 競速賽的一個氮氣衝幾秒
const ROLL = 0.75; // 道具欄轉動多久才停
export const BOX_R = 2.4;
export const PEEL_R = 1.9;
export const GIANT_R = 4.3;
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
      const n = a.w > 10 ? 6 : 4; // 海上的水道寬，多放兩個
      for (let k = 0; k < n; k++) {
        const off = (k - (n - 1) / 2) * ((a.w * 1.38) / (n - 1));
        const q = track.at(s, off, {});
        this.boxes.push({ x: q.x, y: q.y + 0.85, z: q.z, s, off, taken: 0, id: this.boxes.length });
      }
    }
    this.reset();
  }

  reset() {
    this.drops = [];
    this.shots = [];
    this.casts = [];
    this.n = 0;
    for (const b of this.boxes) b.taken = 0;
    for (const s of this.sim.skis) clear(s);
  }

  /** 道具賽裡，這一排點心讓位給道具箱 */
  owns(p) {
    return this.rows.includes(p.row);
  }

  /** 抽一個道具 */
  pick(s) {
    const n = this.sim.cars.length;
    const u = n > 1 ? (s.rank - 1) / (n - 1) : 0.5;
    const w = Object.entries(ODDS).map(([id, [a, b, c]]) => {
      const seen = s.drawn.indexOf(id);
      return [id, (u < 0.5 ? lerp(a, b, u * 2) : lerp(b, c, u * 2 - 1)) * (s.items.some((i) => i.id === id) ? 0.35 : 1) * (seen < 0 ? 1 : AGAIN[seen])];
    });
    let r = this.sim.rnd() * w.reduce((t, x) => t + x[1], 0);
    const [id] = w.find(([, v]) => (r -= v) <= 0) ?? w[0];
    s.drawn = [id, ...s.drawn.filter((x) => x !== id)].slice(0, AGAIN.length);
    return id;
  }

  step(dt) {
    const { sim } = this;
    const lead = Math.max(...sim.cars.map((s) => s.dist));
    for (const s of sim.cars) {
      s.behind = clamp((lead - s.dist - 30) / 220, 0, 1); // 落後越多，衝刺類的道具越有力
      if (s.tug > 0 && !(s.tugBy?.magnet > 0 && s.tugBy.pull === s)) s.tug = Math.min(s.tug, 0.3); // 磁鐵放開了
      this.#pull(s);
    }
    for (const b of this.boxes) {
      if (b.taken > 0) b.taken -= dt;
      if (!sim.land) b.y = sim.waves.height(b.x, b.z, sim.t) + 0.75;
    }
    for (const s of sim.cars) {
      this.#boxes(s);
      for (const it of s.items) if (it.wait > 0 && (it.wait -= dt) <= 0) sim.emit({ type: 'got', ski: s, id: it.id });
      this.#giant(s, dt);
    }
    this.#casts(dt);
    this.#drops(dt);
    this.#shots(dt);
  }

  #boxes(s) {
    if (!this.sim.racing || s.ghost > 1.5 || s.remote?.full || s.items.length >= SLOTS || s.out > 0 || s.finished) return;
    const r = BOX_R;
    for (const b of this.boxes) {
      if (b.taken > 0 || (b.x - s.p.x) ** 2 + (b.z - s.p.z) ** 2 > r * r || Math.abs(b.y - s.p.y) > 2.6) continue;
      b.taken = 5;
      if (s.remote) return; // 抽到什麼由牠自己那台裝置決定
      this.give(s, this.pick(s), ROLL);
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
  ahead(s, far = Infinity) {
    let best = null;
    let bd = far;
    for (const o of this.sim.cars) {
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

  /** 放進空的那一格 */
  give(s, id, wait = 0) {
    s.items.push({ id, wait, slot: free(s) });
  }

  /** 第 i 格裡的東西，沒有就是 undefined */
  at(s, i) {
    for (const x of s.items) x.slot ??= free(s);
    return s.items.find((x) => x.slot === i);
  }

  /** 按第 i 格會用到哪一個。競速賽兩格都是氮氣，按到空的那格也算數 */
  reach(s, i) {
    return this.at(s, i) ?? (this.sim.items ? undefined : s.items[0]);
  }

  /** 用掉第 i 格；沒有指定就用最早拿到的那一個 */
  use(s, i) {
    const it = i === undefined ? s.items[0] : this.reach(s, i);
    if (!it || it.wait > 0 || s.out > 0 || s.finished || !this.sim.racing) return false;
    s.items.splice(s.items.indexOf(it), 1);
    this.fire(s, it.id);
    return true;
  }

  /** 離自己最近的 n 台：先看前面的；自己領先的話，改看後面的 */
  prey(s, n = 1) {
    const l = this.sim.cars.filter((o) => o !== s && !o.finished).map((o) => [o.dist - s.dist, o]);
    const front = l.filter(([d]) => d > 0).sort((a, b) => a[0] - b[0]);
    return (front.length ? front : l.sort((a, b) => b[0] - a[0])).slice(0, n).map((x) => x[1]);
  }

  #aim(s, id) {
    if (id === 'flip' || id === 'cloud') return this.prey(s, MOST);
    if (id === 'magnet' || id === 'bubble') return this.prey(s);
    return [];
  }

  /** 用掉道具：沒有前搖的馬上生效，有前搖的先鎖定。連線時別台裝置用的道具也從這裡進來 */
  fire(s, id, at = null) {
    const { sim } = this;
    const to = at ? at.to : this.#aim(s, id);
    if (id === 'snack') {
      s.snack = Math.max(s.snack, 0) + (sim.items ? LAST.snack : CAN);
      s.snackT = s.snack;
    } else if (id === 'shield') s.shield = LAST.shield;
    else if (id === 'banana') this.#peels(s, at);
    else {
      this.casts.push({ id: ++this.n, kind: id, by: s, to, t: 0, T: WIND[id] });
      if (!s.human) for (const o of to) o.aimed = 9;
    }
    sim.emit({ type: 'use', ski: s, id, to, s: s.s, off: s.near.off ?? 0 });
  }

  /** 香蕉皮：依路寬丟一整排，路邊一定留得下縫 */
  #peels(s, at) {
    const { sim } = this;
    const L = sim.track.length;
    const s0 = at?.s ?? s.s;
    const o0 = at?.off ?? s.near.off ?? 0;
    const { w } = sim.track.at(s0, 0, {});
    const row = w < 5.5 ? [-1, 1].map((k) => k * (w - 0.6)) : (w < 10 ? [0, -1, 1] : [0, -1, 1, -2, 2]).map((k) => clamp(o0 + k * (w < 10 ? 3.3 : 4), -w + 0.7, w - 0.7));
    const lot = new Set(); // 同一排已經有誰踩到
    row.forEach((off, i) => {
      const ss = (s0 - 3.4 - Math.ceil(i / 2) * 0.7 + L) % L;
      const q = sim.track.at(ss, 0, {});
      this.drops.push({ id: ++this.n, x: q.x - q.tz * off, z: q.z + q.tx * off, y: s.p.y + 0.4, vy: 3.2, s: ss, off, by: s, lot, t: 0, yaw: (this.n * 2.4) % 6.28, from: { x: s.p.x, z: s.p.z } });
    });
    while (this.drops.length > 40) this.drops.shift();
  }

  /** 前搖倒數，時間到就生效 */
  #casts(dt) {
    this.casts = this.casts.filter((c) => {
      c.t += dt;
      if (c.by.finished) return false;
      if (c.t < c.T) return true;
      this.#land(c);
      return false;
    });
  }

  #land({ kind, by: s, to }) {
    const { sim } = this;
    if (kind === 'onigiri') {
      s.big = LAST.big;
      s.bowled = new Set();
    }
    else if (kind === 'bubble') {
      const o = to[0];
      const d = o ? Math.max(0, o.dist - s.dist) : 0;
      const back = !!o && o.dist < s.dist; // 自己領先：往回飛，去找後面那台
      const v = clamp(Math.max(s.speed + SHOT.over, (o?.speed ?? 0) + d / SHOT.fly), SHOT.min, SHOT.max); // 越遠飛越快，兩三秒就到
      this.shots.push({ id: ++this.n, back, s: s.s + (back ? -2.6 : 2.6), off: clamp(s.near.off ?? 0, -9, 9), v, by: s, target: o, t: 0, x: s.p.x, y: s.p.y, z: s.p.z });
    } else if (kind === 'magnet') {
      s.pulls = 1;
      this.lock(s, to[0], LAST.magnet);
    }
    else for (const o of to) this.strike(o, kind, s);
    sim.emit({ type: 'cast', ski: s, kind, to });
  }

  /** 磁鐵吸住一台。前面沒有人的話，改成把後面那台推開 */
  lock(s, o, sec = s.magnet) {
    s.pull = o ?? null;
    s.push = !!o && o.dist < s.dist;
    s.magnet = !o ? 0 : s.push ? 1.6 : sec;
    if (!o || s.push) s.mini = Math.max(s.mini, 1.6);
    if (o) this.strike(o, 'magnet', s);
  }

  /** 吸住的那台被超過了，換吸下一台。由自己那台裝置決定，再告訴大家 */
  #pull(s) {
    const o = s.pull;
    if (!o || s.magnet <= 0 || s.push || s.remote) return;
    if (!o.finished && s.dist < o.dist + 1.5) return;
    s.mini = Math.max(s.mini, 1.2); // 追過去了，順勢甩出去
    const next = this.prey(s)[0];
    if (next && next.dist > s.dist && s.magnet > 0.8 && s.pulls < MOST) {
      s.pulls++;
      this.lock(s, next);
      this.sim.emit({ type: 'lock', ski: s, to: next });
    } else {
      s.magnet = 0;
      s.pull = null;
    }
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
    if (kind === 'giant') by?.bowled?.add(o);
    o.shield = 0;
    o.safe = 1.2;
    o.mini = Math.max(o.mini, 1.1);
    if (kind === 'magnet' && by) {
      by.magnet = 0; // 磁鐵被彈開
      by.pull = null;
    }
    this.sim.emit({ type: 'block', ski: o, by, kind });
  }

  hurt(o, kind, by) {
    if (kind === 'giant') by?.bowled?.add(o);
    if (kind === 'flip') o.dizzy = LAST.dizzy;
    else if (kind === 'magnet') {
      o.tug = Math.max(0.6, by?.magnet ?? 0);
      o.tugBy = by;
    } else {
      o.outKind = { bubble: 'bubble', cloud: 'snow' }[kind] ?? 'spin';
      o.out = o.outT = LAST[o.outKind];
      o.slick = kind === 'cloud' ? 0 : o.out + LAST.slick; // 冰塊裂開就好了，不會再打滑
      o.safe = o.out + 3.5; // 醒來後一小段時間不會再中招
      o.snack = o.magnet = o.mini = 0;
      o.pull = null;
      o.drift = 0;
      o.driftLevel = 0;
      if (o.outKind === 'bubble' && !o.remote) o.setGhost(o.out + 0.1, true);
      o.struck = (o.struck ?? 0) + 1;
    }
    if (by && by !== o) by.landed = (by.landed ?? 0) + 1;
    this.sim.emit({ type: 'struck', ski: o, by, kind, last: { flip: o.dizzy, magnet: Math.min(o.tug, 2.5) }[kind] ?? o.out });
  }

  /** 別台裝置回報踩到香蕉皮：把那一片收掉 */
  peel(s) {
    let i = -1;
    let bd = 100;
    this.drops.forEach((d, k) => {
      const r = (s.p.x - d.x) ** 2 + (s.p.z - d.z) ** 2;
      if (r < bd) [bd, i] = [r, k];
    });
    if (i >= 0) this.drops.splice(i, 1)[0].lot.add(s);
  }

  /** 變大的時候碰到誰，誰就轉圈飛開。已經撞飛兩台以後，再碰到的只會被輕輕推到旁邊 */
  #giant(s, dt) {
    if (s.big <= 0) return;
    for (const o of this.sim.cars) {
      if (o === s || o.big > 0) continue;
      const dx = o.p.x - s.p.x;
      const dz = o.p.z - s.p.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d > GIANT_R || Math.abs(o.p.y - s.p.y) > 2.6) continue;
      if (s.bowled?.size >= MOST && !s.bowled.has(o)) {
        if (o.remote || o.finished || o.ghost > 0) continue;
        const side = Math.sign((o.near.off ?? 0) - (s.near.off ?? 0)) || 1;
        const { tx, tz } = o.at;
        const go = o.m * 30 * (1 - d / GIANT_R) * dt * side;
        o.body.applyImpulse({ x: -tz * go, y: 0, z: tx * go }, true);
      } else if (this.strike(o, 'giant', s)) o.body.applyImpulse({ x: (dx / d) * o.m * 7, y: o.m * 4.5, z: (dz / d) * o.m * 7 }, true);
    }
  }

  #drops(dt) {
    const { sim } = this;
    this.drops = this.drops.filter((d) => {
      d.t += dt;
      const h = sim.waves.height(d.x, d.z, sim.t, d.s) + (sim.land ? 0 : 0.05);
      d.vy -= 16 * dt;
      d.y = Math.max(h, d.y + d.vy * dt);
      if (d.y <= h) d.vy = 0;
      if (d.lot.size >= MOST) d.t = Math.max(d.t, PEEL_T - 0.3); // 同一排已經害到兩個人，剩下的自己消失
      if (d.t > PEEL_T) return false;
      if (d.t >= PEEL_T - 0.3) return true; // 正在消失，踩到沒事
      for (const s of sim.cars) {
        if ((s === d.by && d.t < 1.6) || s.ghost > 0 || s.finished || (s.remote && s.big <= 0)) continue; // 別台裝置的車踩到了沒，等牠回報
        if ((s.p.x - d.x) ** 2 + (s.p.z - d.z) ** 2 > PEEL_R ** 2 || s.p.y - d.y > 1.5) continue;
        if (s.big > 0) sim.emit({ type: 'squash', ski: s, x: d.x, y: d.y, z: d.z });
        else {
          if (!(s.safe > 0 || s.out > 0)) d.lot.add(s);
          this.strike(s, 'banana', d.by);
        }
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
      const o = b.target;
      b.s = (b.s + (b.u ?? b.v) * dt + L) % L;
      let d = 999;
      if (o && !o.finished) {
        d = o.s - b.s;
        if (d < -L / 2) d += L;
        if (d > L / 2) d -= L;
        if (d < b.v * 1.6) b.off += clamp((o.near.off ?? b.off) - b.off, -16 * dt, 16 * dt);
        b.near = d;
        b.v = Math.max(b.v, o.speed + 14); // 對方衝刺也追得上
        // 靠近就黏上去，不會衝過頭；前搖的時候自己先超過對方了，飛碟會回頭
        b.u = b.back && d < -4 ? o.speed - clamp(-d / 1.1, 22, SHOT.max) : d > 4 ? b.v : o.speed + clamp(d * 6, -16, 16);
      }
      const a = sim.track.at(b.s, b.off, (b.at ??= {}));
      b.x = a.x;
      b.z = a.z;
      const y = o && Math.abs(d) < 14 ? Math.max(o.p.y, sim.waves.height(a.x, a.z, sim.t, b.s)) + 0.5 : sim.waves.height(a.x, a.z, sim.t, b.s) + 1; // 對方飛在半空也跟上去
      b.y = b.t < 0.05 ? y : Math.max(lerp(b.y, y, 1 - Math.exp(-dt * 14)), b.y - 30 * dt); // 過斷崖時跟著往下掉，不會瞬間跑到底
      for (const s of sim.cars) {
        if (s === b.by || s.ghost > 0 || s.finished || (s !== b.target && (s.safe > 0 || s.out > 0))) continue;
        if ((s.p.x - b.x) ** 2 + (s.p.z - b.z) ** 2 > SHOT.hit ** 2 || Math.abs(s.p.y - b.y) > 3.4) continue;
        if (!this.strike(s, 'bubble', b.by)) sim.emit({ type: 'miss', x: b.x, y: b.y, z: b.z }); // 被盾彈開，自己飛走
        return false;
      }
      if (b.t > SHOT.life || (o?.ghost > 0 && Math.abs(d) < 5)) {
        sim.emit({ type: 'miss', x: b.x, y: b.y, z: b.z });
        return false;
      }
      return true;
    });
  }

  /** 正被什麼瞄準：{ kind, by, t：幾秒後打到, T：總共 }，沒有則 null */
  threat(s) {
    let best = null;
    const see = (kind, by, t, T) => {
      if (!best || t < best.t) best = { kind, by, t, T };
    };
    for (const c of this.casts) if (c.to.includes(s)) see(c.kind, c.by, c.T - c.t + (c.kind === 'bubble' ? 1 : 0), c.T + (c.kind === 'bubble' ? 1 : 0));
    for (const b of this.shots) if (b.target === s && b.near !== undefined) see('bubble', b.by, Math.abs(b.near) / Math.max(6, Math.abs(b.u - s.speed)), 2.2);
    return best;
  }

  /* ------------------------------------------------ 電腦怎麼用道具 */
  think(pilot, dt) {
    const { ski: s, L } = pilot;
    const have = s.items.filter((x) => x.id !== 'snack' && !(x.wait > 0));
    if (!have.length || s.out > 0) {
      pilot.itemT = L.think * (0.5 + this.sim.rnd());
      return;
    }
    pilot.itemT -= dt;
    for (const x of have) x.held = (x.held ?? 0) + dt;
    // 被瞄準時要不要開盾：每一次只想一次，反應快慢看難度
    const T = this.threat(s);
    const guard = have.find((x) => x.id === 'shield');
    if (guard && T) {
      const key = `${T.kind}${T.by.index}`;
      if (pilot.duty !== key) {
        pilot.duty = key;
        pilot.dutyT = this.sim.rnd() < L.sharp ? 0.35 + this.sim.rnd() * 0.5 : Infinity;
      }
      if ((pilot.dutyT -= dt) <= 0) return void this.use(s, guard.slot);
    } else pilot.duty = '';
    if (pilot.itemT > 0) return;
    // 剛被瞄過的真人，電腦先放過一陣子，不會大家輪流打同一個人
    const foe = this.prey(s).find((o) => !(o.human && o.aimed > 0));
    const go = have.find((x) => this.#ripe(s, x, foe));
    if (!go) return;
    this.use(s, go.slot);
    pilot.itemT = L.think * (0.5 + this.sim.rnd());
  }

  /** 電腦：現在是不是用這一個的好時機 */
  #ripe(s, { id, held }, foe) {
    if (held > 9) return true; // 拿太久就用掉
    const far = foe ? Math.abs(foe.dist - s.dist) : Infinity;
    if (id === 'banana') return this.sim.cars.some((o) => o !== s && this.gap(s, o) < -3 && this.gap(s, o) > -26);
    if (id === 'bubble' || id === 'flip') return far < 160;
    if (id === 'magnet') return !!foe && (foe.dist > s.dist ? far > 8 : far < 30);
    if (id === 'shield') return held > 4;
    if (id === 'cloud') return s.rank > 1 || !!foe;
    return !!this.ahead(s, 24) || held > 4; // 巨大飯糰
  }
}

/** 還空著的第一格 */
function free(s) {
  for (let i = 0; i < SLOTS; i++) if (!s.items.some((x) => x.slot === i)) return i;
  return 0;
}

function clear(s) {
  s.items = [];
  s.drawn = [];
  Object.assign(s, { snack: 0, snackT: CAN, shield: 0, big: 0, magnet: 0, pull: null, push: false, dizzy: 0, slick: 0, out: 0, outT: 1, outKind: '', safe: 0, tug: 0, tugBy: null, aimed: 0, behind: 0, struck: 0, landed: 0 });
}
export const clearItems = clear;
