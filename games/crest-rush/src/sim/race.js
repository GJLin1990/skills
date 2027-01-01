// 比賽模擬：Rapier 世界、碰撞事件、計圈與名次。完全不依賴 DOM，可在 Node 裡快轉測試。
import { along, arc, plant } from './bloom.js';
import { DIP, pools } from './whirl.js';
import {
  Track,
  SeaMap,
  basaltColumns,
  whaleArch,
  weirWalls,
  bridgePiers,
  QUAY,
  RAMPS,
  SWELLS,
  WORLD_SIZE,
  FIELD_N,
  mulberry,
  clamp,
  lerp,
} from './world.js';
import { WaveField, makeSurface } from './waves.js';
import { RAIL, Ski, G_STATIC, G_BUOY, TUNE, SEA, LAND } from './ski.js';
import { MAPS } from './maps.js';
import { Land, toys } from './land.js';
import { MOODS, Pilot } from './ai.js';
import { Items, clearItems } from './items.js';
import { layout, sway, inMud } from './blocks.js';

export const DT = 1 / 60;
export const LAPS = 3;

const SOLE = {};
/** 豎井裡的補給：離斷崖多遠、比上面的路低多少 */
const PLUMB = [[12, -5], [16, -14], [19, -25]];
export class RaceSim {
  constructor(R, seed = 1, map = MAPS.at(-1)) {
    this.R = R;
    this.t = 40;
    this.map = map;
    this.land = map.type === 'land';
    this.ground = this.land ? LAND : SEA;
    this.track = new Track(map.control, this.land ? 3.4 : 0, map);
    this.whirls = this.land ? [] : pools(this.track); // 海上的漩渦
    if (this.land) {
      // 陸地用同一套介面：waves 給路面高度，sea 只剩「深不見底」
      this.waves = new Land(this.track, map);
      this.sea = { heightAt: () => -1e3 };
      this.floor = (x, z, s) => this.waves.height(x, z, 0, s) - 5;
    } else {
      this.sea = new SeaMap(this.track);
      this.waves = new WaveField(this.sea.ampAt, SWELLS.map((w, i) => {
        const a = this.track.at(w.at * this.track.length, 0);
        return { ...w, s: w.at * this.track.length, x: a.x, z: a.z, tx: a.tx, tz: a.tz, w: a.w + 12, half: a.w, ph: i * 2.1 };
      }), this.whirls, DIP);
      this.floor = () => -9;
    }
    this.world = new R.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = DT;
    this.queue = new R.EventQueue(true);
    this.colliderOwner = new Map();
    this.events = [];
    this.rnd = mulberry(seed);
    // 斷崖：整台車直直往下掉的地方
    this.plunge = this.track.cliff ? { s: this.track.cliff, y: this.track.at(this.track.cliff + 16, 0, {}).y } : null;
    if (this.land) this.#buildLand();
    else this.#buildStatic();
    this.pads ??= [];
    this.bounce ??= [];
    this.toys ??= [];
    this.blocks ??= [];
    this.solids ??= [];
    this.muds ??= [];
    this.skis = [];
    for (let i = 0; i < 6; i++) this.skis.push(new Ski(this, i));
    for (const s of this.skis) s.resetRace();
    this.store = new Items(this); // 道具賽用；競速賽時 this.items 是 null
    this.items = null;
    this.player = null;
    this.pilots = [];
    this.phase = 'idle'; // idle | grid | race | done
    this.raceT = 0;
    this.finishOrder = [];
    this.cars = [];
    this.laps = LAPS;
  }

  get racing() {
    return this.phase === 'race' || this.phase === 'done';
  }

  emit(e) {
    this.events.push(e);
  }

  #static(desc, tag, restitution = 0.3, friction = 0.1) {
    const c = this.world.createCollider(desc.setRestitution(restitution).setFriction(friction).setCollisionGroups(G_STATIC));
    this.colliderOwner.set(c.handle, { type: tag });
    return c;
  }

  /** 陸地：拱門、跳台、加速帶、補給、障礙。只有障礙是碰撞體 */
  #buildLand() {
    const { track, map } = this;
    const L = track.length;
    this.columns = this.arch = this.weir = this.piers = this.boats = this.buoys = [];
    this.ramps = this.waves.ramps;
    this.gates = (map.gates ?? [0, 0.335, 0.7]).map((u, index) => {
      const a = track.at(u * L, 0);
      return { u, s: u * L, x: a.x, y: a.y, z: a.z, yaw: a.yaw, half: a.w + 3.2, index, tx: a.tx, tz: a.tz };
    });
    const place = (r) => {
      const a = track.at(r.at * L, r.off);
      return { ...r, s: r.at * L, x: a.x, y: a.y, z: a.z, yaw: a.yaw, id: 0 };
    };
    this.pads = map.pads.map(place).map((p, id) => ({ ...p, id, w: 2.6, l: 5 }));
    this.buds = map.buds ? plant(track, map.buds, this.ground.gravity) : null;
    this.bounce = map.bounce.map(place).map((p, id) => ({ ...p, id, t: -99 }));
    this.pickups = [];
    const busy = [...this.ramps, ...this.pads, ...this.bounce].map((r) => r.s);
    const n = Math.round(L / 118);
    const drops = (map.drops ?? []).map((u) => u * L);
    for (let i = 0; i < n; i++) {
      let s = ((i + 0.55) / n) * L;
      while (busy.some((b) => Math.abs(b - s) < 15) || drops.some((d) => s > d - 6 && s < d + 62) || (this.buds && s > this.buds.s0 - 20 && s < this.buds.s1 + 10)) s += 6;
      const a = track.at(s, 0);
      const mid = i % 3 === 1 ? -a.w * 0.42 : i % 3 === 2 ? a.w * 0.42 : 0;
      for (let k = -1; k <= 1; k++) this.#gift(i, s + Math.abs(k) * 3, mid + k * 2.8, 0.62);
    }
    for (const r of this.ramps) this.#gift(-1, r.s + 15, r.off, 3.1, true);
    // 大落差：補給就掛在飛出去的那條弧線上
    for (const s of drops) {
      const y0 = track.at(s, 0, {}).y;
      if (this.plunge) {
        // 豎井裡：沿著往下掉的路線一路排下去
        for (const [x, y] of PLUMB) this.#gift(-2, this.plunge.s + x, 0, y0 + y - track.at(s + x, 0, {}).y, true);
        continue;
      }
      for (const d of [13, 23, 33]) this.#gift(-2, s + d, 0, Math.max(0.8, y0 + 0.9 - 9 * (d / 30) ** 2 - track.at(s + d, 0, {}).y), true);
    }
    // 花苞彈簧：補給掛在飛過去的弧線上
    if (this.buds) {
      const { list, T } = this.buds;
      const H = arc(track, this.buds, list[1].x, list[1].y, list[1].z, 0);
      for (const f of [0.22, 0.36, 0.5, 0.64, 0.78]) {
        const a = along(H, f);
        const y = H.y + H.vy * f * T - (this.ground.gravity * (f * T) ** 2) / 2 + 0.4;
        this.pickups.push({ row: -3, x: a.x, z: a.z, y, s: track.nearest(a.x, a.z, this.buds.s0 + f * (this.buds.s1 - this.buds.s0), 50, {}).s, taken: 0, lift: 9, id: this.pickups.length });
      }
    }
    this.lay = 1;
    this.#buildBlocks();
    this.#mark();
  }

  /** 電腦車和鏡頭要留意的東西 */
  #mark() {
    this.hazards = [...this.bounce.map((b) => ({ s: b.s, off: b.off, r: b.r * 0.4 })), ...this.solids.map((b) => ({ s: b.s, off: b.off, r: b.r, b })), ...this.muds.map((b) => ({ s: b.s, off: b.off, r: b.w * 0.72, soft: true }))];
  }

  /** 障礙：[位置, 前面要留空, 後面要留空] 不能跟別的東西疊在一起 */
  #buildBlocks() {
    const { R, track, map } = this;
    const rnd = mulberry(this.lay * 7919 + 13);
    const rows = [...new Set(this.pickups.filter((p) => !p.lift).map((p) => p.row))].map((r) => Math.min(...this.pickups.filter((p) => p.row === r).map((p) => p.s)));
    this.blocks = layout(track, map.blocks ?? [], [
      ...this.ramps.map((r) => [r.s, 16, 42]),
      ...this.pads.map((p) => [p.s, 12, 24]),
      ...this.bounce.map((b) => [b.s, 12, 22]),
      ...this.gates.map((g) => [g.s, 10, 10]),
      ...(this.buds ? [[this.buds.s0, 34, this.buds.s1 - this.buds.s0 + 30]] : []),
      ...rows.map((s) => [s, 5, 8]),
      ...(map.calm ?? []).map(([a, b]) => [a * track.length, 0, (b - a) * track.length]),
      // 隧道和城門裡面比較暗，不放東西
      ...(map.bore ? [[map.tunnel[0] * track.length, 16, (map.tunnel[1] - map.tunnel[0]) * track.length + 14]] : []),
      ...(map.castle ? [[map.castle * track.length, 26, 26]] : []),
      // 雲霄飛車上專心享受坡度，不擺障礙
      ...(map.banked ? [[map.banked.from * track.length, 20, (map.banked.to - map.banked.from) * track.length + 20]] : []),
    ], (s) => this.waves.deck[track.idx(Math.round(s / track.step))] > 0 && map.id !== 'city', rnd, map.space && { space: map.space, calm: map.calm ?? [] });
    this.toys = toys(track, map, this.blocks, (rnd() * 1e6) | 0);
    this.solids = this.blocks.filter((b) => b.kind !== 'mud');
    this.muds = this.blocks.filter((b) => b.kind === 'mud');
    for (const b of this.solids) {
      const desc = R.ColliderDesc.cylinder(3, b.r); // 比看起來高，從跳台飛過來也只會撞到側面，不會被頂上天
      if (b.kind === 'cross') {
        b.body = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(b.x, b.y + 2.6, b.z));
        const c = this.world.createCollider(desc.setRestitution(0.2).setFriction(0.02).setCollisionGroups(G_STATIC), b.body);
        this.colliderOwner.set(c.handle, { type: 'block', ref: b });
      } else {
        b.col = this.#static(desc.setTranslation(b.x, b.y + 2.6, b.z), 'block', 0.2, 0.02);
        this.colliderOwner.set(b.col.handle, { type: 'block', ref: b });
      }
    }
  }

  /** 障礙和路上的小東西重新洗牌。同一個 lay 排出來一定一樣，連線的人才會看到同一份 */
  #shuffle(lay) {
    if (!this.land || lay === this.lay) return;
    this.lay = lay;
    for (const b of this.solids) {
      const c = b.col ?? b.body.collider(0);
      this.colliderOwner.delete(c.handle);
      if (b.col) this.world.removeCollider(b.col, false);
      else this.world.removeRigidBody(b.body);
    }
    this.#buildBlocks();
    this.#mark();
  }

  #moveBlocks() {
    for (const b of this.solids) {
      if (b.kind !== 'cross') continue;
      b.now = sway(b, this.t);
      const a = this.track.at(b.s, b.now, (b.a ??= {}));
      b.x = a.x;
      b.y = a.y;
      b.z = a.z;
      b.body.setNextKinematicTranslation({ x: a.x, y: a.y + 2.6, z: a.z });
    }
  }

  #gift(row, s, off, up, lift) {
    const q = this.track.at(s, off, {});
    this.pickups.push({ row, x: q.x, z: q.z, s, taken: 0, y: q.y + up, ...(lift ? { lift: up } : {}), id: this.pickups.length });
  }

  /** 加速帶、彈跳蘑菇、路邊小東西 */
  #touch(s, dt) {
    const L = this.track.length;
    const gap = (a) => {
      let d = s.s - a;
      if (d > L / 2) d -= L;
      if (d < -L / 2) d += L;
      return d;
    };
    const far = !!s.remote; // 別台裝置的車：只讓路邊的東西有反應
    s.boost = Math.max(0, s.boost - dt);
    const off = s.near.off;
    if (off === undefined || s.ghost > 1.5) return;
    if (!far && this.racing && !s.airborne && s.boost <= 0)
      for (const p of this.pads)
        if (Math.abs(gap(p.s)) < p.l / 2 && Math.abs(off - p.off) < p.w + 0.6) {
          s.boost = 1.2;
          s.mini = Math.max(s.mini, 0.95);
          this.emit({ type: 'pad', ski: s, p });
        }
    for (const b of this.bounce) {
      const d = Math.hypot(gap(b.s), off - b.off);
      if (d < b.r + 0.3 && s.p.y - b.y < 1.3 && s.v.y < 4) {
        if (far && this.t - b.t < 0.4) continue;
        b.t = this.t;
        const v = s.body.linvel();
        if (!far) s.body.setLinvel({ x: v.x, y: 8.2, z: v.z }, true);
        this.emit({ type: 'bounce', ski: s, p: b });
      }
    }
    if (this.buds && !s.hop && s.out <= 0)
      for (const b of this.buds.list) {
        const d = gap(b.s);
        if (Math.abs(d) > b.r - 0.4 || Math.abs(off - b.off) > b.r || s.p.y - b.y > 1.6 || (!far && s.fspeed < 1)) continue;
        if (far && this.t - (s.bud ?? -9) < 2) continue;
        s.bud = b.t = this.t;
        this.emit({ type: 'bud', ski: s, b });
        if (!far) s.launch(b, off - b.off);
        break;
      }
    if (!far && !s.airborne && s.big <= 0)
      for (const m of this.muds)
        if (inMud(m, gap(m.s), off)) {
          if (s.mud <= 0 && s.speed > 6) this.emit({ type: 'mud', ski: s, p: m });
          s.mud = 0.45;
        }
    for (const q of this.toys) {
      if (q.t > this.t) continue;
      const dx = q.x - s.p.x;
      const dz = q.z - s.p.z;
      if (dx * dx + dz * dz < 1.5 && Math.abs(s.p.y - q.y) < 1.4 && s.speed > 3) {
        q.t = this.t + 9;
        this.emit({ type: 'toy', ski: s, q, v: { ...s.v } });
      }
    }
  }

  /** 別台裝置的車被捲進漩渦：只負責讓這裡也有聲音和水花 */
  #swept(s) {
    if (this.t - (s.sweptT ?? -9) < 4) return;
    for (const w of this.whirls)
      if ((s.p.x - w.x) ** 2 + (s.p.z - w.z) ** 2 < (w.r * 0.55) ** 2 && s.big <= 0 && !s.airborne) {
        s.sweptT = w.t = this.t;
        this.emit({ type: 'whirl', ski: s, w });
      }
  }

  /** 氣流：前面 3～15 公尺內有車、又差不多在同一條線上 */
  #draft(s, dt) {
    let want = 0;
    if (s.speed > 14)
      for (const o of this.cars) {
        if (o === s || o.speed < 12) continue;
        const dx = o.p.x - s.p.x;
        const dz = o.p.z - s.p.z;
        const f = dx * s.fwd.x + dz * s.fwd.z;
        if (f < 2.2 || f > 16 || Math.abs(o.p.y - s.p.y) > 5) continue;
        const side = Math.abs(-dx * s.fwd.z + dz * s.fwd.x);
        want = Math.max(want, clamp((2.6 - side) / 1.2, 0, 1) * clamp((16 - f) / 6, 0, 1));
      }
    s.draft += (want - s.draft) * (1 - Math.exp(-dt * (want > s.draft ? 2.6 : 5)));
  }

  #buildStatic() {
    const { R, track, sea } = this;
    // 地形高度場（與畫面同一份資料）。Rapier：列沿 z、行沿 x，欄優先
    const n = FIELD_N;
    const h = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[i * n + j] = sea.height[j * n + i];
    this.#static(R.ColliderDesc.heightfield(n - 1, n - 1, h, { x: WORLD_SIZE, y: 1, z: WORLD_SIZE }), 'sand', 0.05, 0.5);

    // 玄武岩柱：每一根都是真的碰撞體，偏離航道再遠也不會穿牆
    this.columns = basaltColumns(track);
    this.arch = whaleArch(track);
    for (const [x, z, r, bot, top] of [...this.columns, ...this.arch]) {
      this.#static(R.ColliderDesc.cylinder((top - bot) / 2, r).setTranslation(x, (top + bot) / 2, z), 'rock', 0.32, 0.08);
    }

    this.weir = weirWalls();
    for (const path of this.weir) {
      for (let i = 0; i < path.length - 1; i++) {
        const [ax, az] = path[i];
        const [bx, bz] = path[i + 1];
        const l = Math.hypot(bx - ax, bz - az);
        if (l < 0.05) continue;
        const yaw = Math.atan2(bx - ax, bz - az);
        this.#static(
          R.ColliderDesc.cuboid(0.9, 1.5, l / 2 + 0.3)
            .setTranslation((ax + bx) / 2, -0.75, (az + bz) / 2)
            .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }),
          'rock',
          0.25,
          0.1,
        );
      }
    }

    this.piers = bridgePiers(track);
    for (const [x, z] of this.piers) this.#static(R.ColliderDesc.cylinder(12, 1.9).setTranslation(x, 2, z), 'rock', 0.35, 0.08);

    const qw = (QUAY.x1 - QUAY.x0) / 2;
    const qd = (QUAY.z1 - QUAY.z0) / 2;
    this.#static(R.ColliderDesc.cuboid(qw, 3, qd).setTranslation(QUAY.x0 + qw, QUAY.top - 3, QUAY.z0 + qd), 'quay', 0.35, 0.08);

    // 跳台
    this.ramps = RAMPS.map((r) => {
      const a = track.at(r.at * track.length, r.off);
      const ramp = { ...r, x: a.x, z: a.z, yaw: a.yaw, s: r.at * track.length };
      const w = r.w / 2;
      const l = r.l / 2;
      const pts = new Float32Array([-w, -2, -l, w, -2, -l, -w, -0.9, -l, w, -0.9, -l, -w, -2, l, w, -2, l, -w, r.h, l, w, r.h, l]);
      const c = this.#static(
        R.ColliderDesc.convexHull(pts)
          .setTranslation(ramp.x, 0, ramp.z)
          .setRotation({ x: 0, y: Math.sin(a.yaw / 2), z: 0, w: Math.cos(a.yaw / 2) }),
        'ramp',
        0,
        0.02,
      );
      ramp.collider = c;
      return ramp;
    });

    // 充氣拱門（起點 + 兩個分段點）
    this.gates = [0, 0.335, 0.7].map((u, i) => {
      const a = track.at(u * track.length, 0);
      const g = { u, s: u * track.length, x: a.x, z: a.z, yaw: a.yaw, half: a.w + 3.9, index: i, tx: a.tx, tz: a.tz };
      for (const side of [-1, 1]) {
        this.#static(
          R.ColliderDesc.cylinder(3.5, 1.25).setTranslation(a.x - a.tz * g.half * side, 1.5, a.z + a.tx * g.half * side),
          'gate',
          0.9,
          0.02,
        );
      }
      return g;
    });

    // 停在港邊與航道旁的小管船（隨浪起伏的運動學剛體）
    this.boats = [
      { u: 0.022, off: 25, turn: 0.12 },
      { u: 0.125, off: -23, turn: 2.8 },
      { u: 0.62, off: 24, turn: 0.4 },
      { u: 0.785, off: -21, turn: -0.3 },
      { u: 0.955, off: 24, turn: 0.2 },
    ].map((b) => {
      const a = track.at(b.u * track.length, b.off);
      const body = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(a.x, 0, a.z));
      const col = this.world.createCollider(
        R.ColliderDesc.roundCuboid(1.7, 1.3, 5.6, 0.3).setTranslation(0, 0.5, 0).setRestitution(0.35).setFriction(0.1).setCollisionGroups(G_STATIC),
        body,
      );
      this.colliderOwner.set(col.handle, { type: 'boat' });
      return { ...b, x: a.x, z: a.z, yaw: a.yaw + b.turn, body, s: b.u * track.length, y: 0, pitch: 0, roll: 0, srf: makeSurface() };
    });

    // 浮標：動態剛體，繫在海底，被撞會彈開再漂回來
    this.buoys = [];
    const spaced = (from, to, step) => {
      const list = [];
      for (let s = from; s < to; s += step) list.push(s);
      return list;
    };
    for (const s of spaced(18, track.length - 10, 46)) {
      const a = track.at(s, 0);
      for (const side of [-1, 1]) {
        const o = (a.w + RAIL.at + 1.5) * side; // 浮標立在浮欄外側
        const x = a.x - a.tz * o;
        const z = a.z + a.tx * o;
        if (sea.heightAt(x, z) > -1.4) continue;
        if (this.columns.some((c) => (c[0] - x) ** 2 + (c[1] - z) ** 2 < 14)) continue;
        if (this.gates.some((g) => Math.hypot(g.x - a.x, g.z - a.z) < 9)) continue;
        this.#buoy(x, z, side);
      }
    }

    // 航道內的障礙（給 AI 閃避用）
    this.hazards = [...this.ramps.map((r) => ({ s: r.s, off: r.off, r: r.w / 2, ramp: true })), ...this.whirls.map((w) => ({ s: w.s, off: w.off, r: w.r * 0.8, whirl: w }))];

    // 電池（氮氣補給）
    this.pickups = [];
    const rows = [0.06, 0.15, 0.24, 0.31, 0.44, 0.52, 0.6, 0.665, 0.76, 0.835, 0.93];
    rows.forEach((u, i) => {
      const s = u * track.length;
      const a = track.at(s, 0);
      const mid = i % 3 === 1 ? -a.w * 0.42 : i % 3 === 2 ? a.w * 0.42 : 0;
      for (let k = -1; k <= 1; k++) {
        const q = track.at(s + Math.abs(k) * 3, mid + k * 3.4);
        this.pickups.push({ row: i, x: q.x, z: q.z, s, taken: 0, y: 0, id: this.pickups.length });
      }
    });
    // 飛出巨浪後，空中也有補給
    for (const w of this.waves.swells)
      for (const k of [-1, 0, 1]) {
        const q = track.at(w.s + 15, k * 4.2);
        this.pickups.push({ row: -2, x: q.x, z: q.z, s: w.s + 15, taken: 0, y: 0, lift: w.h + 2.4, id: this.pickups.length });
      }
    // 跳台後方空中的補給
    for (const r of this.ramps) {
      const q = track.at(r.s + 17, r.off);
      this.pickups.push({ row: -1, x: q.x, z: q.z, s: r.s + 17, taken: 0, y: 0, lift: 3.4, id: this.pickups.length });
    }
  }

  #buoy(x, z, side) {
    const { R } = this;
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic().setTranslation(x, 0.3, z).setLinearDamping(0.9).setAngularDamping(1.6).setCcdEnabled(false),
    );
    const col = this.world.createCollider(
      R.ColliderDesc.ball(0.95).setDensity(0).setMass(34).setRestitution(0.6).setFriction(0.2).setCollisionGroups(G_BUOY),
      body,
    );
    const b = {
      x,
      z,
      side,
      body,
      p: { x, y: 0.3, z },
      q: { x: 0, y: 0, z: 0, w: 1 },
      pp: { x, y: 0.3, z },
      srf: makeSurface(),
      hit: 0,
    };
    this.colliderOwner.set(col.handle, { type: 'buoy', ref: b });
    this.buoys.push(b);
  }

  /** racers: [{ kind:'player'|'ai'|'net', char }]，照起跑位置排序。lay＝障礙怎麼排（不給就維持原樣）。net＝由別台裝置開 */
  setup({ racers, level = 'normal', laps = LAPS, seed = 1, items = false, lay = this.lay }) {
    this.rnd = mulberry(seed);
    this.#shuffle(lay);
    this.laps = laps;
    this.level = level;
    this.pilots = [];
    this.player = null;
    this.finishOrder = [];
    this.raceT = 0;
    this.phase = 'grid';
    this.events.length = 0;
    this.active = racers.length;
    // 開車的個性每場重新抽，沒有哪一隻固定比較強
    const moods = [...MOODS].map((m) => [this.rnd(), m]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    this.skis.forEach((ski, i) => {
      const r = racers[i];
      ski.resetRace();
      if (!r) {
        ski.enabled = false;
        ski.body.setEnabled(false);
        ski.reset(-400 + i * 6, 440, 0);
        return;
      }
      ski.enabled = true;
      ski.body.setEnabled(true);
      const row = Math.floor(i / 2);
      const s = -9 - row * 8 - (i % 2) * 3;
      const off = racers.length === 1 ? 0 : (this.land ? 3.3 : 4.6) * (i % 2 ? 1 : -1);
      const a = this.track.at(s, off, {});
      ski.setGhost(0);
      ski.reset(a.x, a.z, a.yaw);
      ski.char = r.char;
      ski.kind = r.kind;
      ski.s = (s + this.track.length) % this.track.length;
      ski.dist = s;
      ski.maxDist = s;
      ski.rank = i + 1;
      ski.gridS = s;
      const pilot = new Pilot(this, ski, this.rnd, level, moods[i]);
      ski.pilot = pilot;
      ski.human = r.kind === 'player' || !!r.human;
      if (r.kind === 'player') this.player = ski;
      else if (r.kind === 'ai') this.pilots.push(pilot);
      Object.assign(ski.controls, { throttle: 0, brake: 0, steer: 0, drift: false, use: 0, pitch: 0 });
    });
    this.items = items ? this.store : null;
    for (const p of this.pickups) p.taken = items && this.store.owns(p) ? Infinity : 0;
    for (const q of this.toys) q.t = 0;
    // 每一場時鐘都倒回起點，上一場「幾點被碰到」要一起忘掉，不然會變成未來的時間
    for (const b of [...this.bounce, ...this.blocks, ...this.whirls, ...(this.buds?.list ?? [])]) b.t = -99;
    this.list = this.skis.filter((s) => s.enabled); // 這場的名單，順序不變（連線時用第幾台來指車）
    this.cars = [...this.list]; // 還在賽場上的
    this.order = [...this.list]; // 名次先照起跑格；上一場的車比較多的時候，不能留著舊名單
    this.#park(true);
    this.store.reset();
  }

  /** 別台裝置的人離開了，或輪到這台裝置照顧電腦車：從現在的位置接手開下去 */
  adopt(s) {
    if (s.remote) s.setRemote(null);
    s.human = false;
    s.crossed = s.maxDist >= 0;
    if (!this.pilots.includes(s.pilot)) this.pilots.push(s.pilot);
  }

  /** 換別台裝置開 */
  release(s, r) {
    s.setRemote(r);
    s.items.length = 0;
    const i = this.pilots.indexOf(s.pilot);
    if (i >= 0) this.pilots.splice(i, 1);
  }

  /** 只有玩家的比賽，有人離開了：車子收掉，不留在路上擋人 */
  retire(s) {
    if (s.gone || s.finished || !this.cars.includes(s)) return;
    s.setRemote(null);
    s.reset(-400 + s.index * 6, 440, 0);
    s.body.setEnabled(false);
    clearItems(s);
    s.gone = true;
    s.near = {};
    s.dist = s.maxDist = -1e6 + s.index;
    this.cars = this.cars.filter((o) => o !== s);
    this.#score();
  }

  /** 別台裝置回報：這台車跑完了 */
  arrive(s, time) {
    if (s.finished) return;
    s.finished = true;
    s.finishTime = time;
    this.#home(s);
  }

  #home(s) {
    this.finishOrder.push(s);
    this.finishOrder.sort((a, b) => a.finishTime - b.finishTime);
    this.emit({ type: 'finish', ski: s, place: this.finishOrder.indexOf(s) + 1 });
  }

  /** 這台電腦車跟著誰調整快慢：平均分給還在跑的真人，領先的人和落後的人身邊都有對手。用平均位置的話，有人落後大家就一起放水 */
  rival(ski) {
    const l = this.cars.filter((s) => s.human && !s.finished).sort((a, b) => b.dist - a.dist);
    if (!l.length) return null;
    return l[this.cars.filter((s) => !s.human).indexOf(ski) % l.length] ?? l[0];
  }

  /** 起跑格上煞車拉死：只能上下晃，誰都不能往前。綠燈才放開 */
  #park(on) {
    for (const { body } of this.skis) {
      body.setEnabledTranslations(!on, true, !on, true);
      body.setEnabledRotations(true, !on, true, true);
    }
  }

  start() {
    this.#park(false);
    this.phase = 'race';
    this.raceT = 0;
    for (const p of this.pilots) {
      if (this.rnd() < p.L.rocket) {
        p.ski.mini = 0.9;
      }
    }
  }

  step() {
    const dt = DT;
    this.t += dt;
    const { waves } = this;

    for (const b of this.buoys) {
      b.pp.x = b.p.x;
      b.pp.y = b.p.y;
      b.pp.z = b.p.z;
      const p = b.body.translation();
      const v = b.body.linvel();
      b.p.x = p.x;
      b.p.y = p.y;
      b.p.z = p.z;
      const s = waves.surface(p.x, p.z, this.t, b.srf);
      const depth = s.h - (p.y - 0.75);
      const m = 34;
      let fy = 0;
      if (depth > 0) fy = m * (9.81 * clamp(depth / 0.55, 0, 2.4) + (s.vy - v.y) * 5);
      const wet = depth > 0 ? 1 : 0.1;
      const fx = m * ((b.x - p.x) * 1.5 - v.x * 0.8) * wet;
      const fz = m * ((b.z - p.z) * 1.5 - v.z * 0.8) * wet;
      b.body.applyImpulse({ x: fx * dt, y: fy * dt, z: fz * dt }, true);
      // 扶正
      const q = b.body.rotation();
      Object.assign(b.q, q);
      const ux = 2 * (q.x * q.y - q.z * q.w);
      const uz = 2 * (q.y * q.z + q.x * q.w);
      const I = 11;
      b.body.applyTorqueImpulse({ x: (s.nz - uz) * -9 * I * dt * -1, y: 0, z: (ux - s.nx) * 9 * I * dt }, true);
      if (b.hit > 0) b.hit -= dt;
    }

    for (const b of this.boats) {
      const s = waves.surface(b.x, b.z, this.t, b.srf);
      b.y += (s.h * 0.75 - b.y) * 0.06;
      const c = Math.cos(b.yaw);
      const sn = Math.sin(b.yaw);
      const slopeF = -(s.nx * sn + s.nz * c);
      const slopeR = -(s.nx * c - s.nz * sn);
      b.pitch += (-slopeF * 0.7 - b.pitch) * 0.05;
      b.roll += (slopeR * 1.1 - b.roll) * 0.05;
      b.quat = eulerYXZ(b.yaw, b.pitch, b.roll);
      b.body.setNextKinematicTranslation({ x: b.x, y: b.y, z: b.z });
      b.body.setNextKinematicRotation(b.quat);
    }

    this.#moveBlocks();
    if (this.racing) for (const p of this.pilots) p.update(dt);
    for (const s of this.cars) {
      this.#draft(s, dt);
      s.preStep(dt);
    }

    this.world.step(this.queue);
    this.queue.drainContactForceEvents((e) => this.#contact(e));

    for (const s of this.cars) {
      s.readBody();
      if (this.land) {
        // 從很高的地方落地：車身最多壓到輪子縮到底，不會沉進路面
        const g = this.waves.surface(s.p.x, s.p.z, this.t, SOLE, s.s);
        const y = g.h + 0.1;
        if (s.p.y < y) {
          const vy = -(g.nx * s.v.x + g.nz * s.v.z) / g.ny;
          s.body.setTranslation({ x: s.p.x, y, z: s.p.z }, true);
          if (s.v.y < vy) s.body.setLinvel({ x: s.v.x, y: vy, z: s.v.z }, true);
          s.readBody();
        }
      }
      if (s.v.y > 4 && this.t - (s.blockT ?? -9) < 0.1) s.body.setLinvel({ x: s.v.x, y: (s.v.y = 4), z: s.v.z }, true);
      this.#pickups(s);
      s.trackStep(dt);
      if (this.land) this.#touch(s, dt);
      else if (s.remote) this.#swept(s);
    }
    this.items?.step(dt);
    if (this.racing) {
      this.raceT += dt;
      this.#score();
    }
    for (const p of this.pickups) {
      if (p.taken > 0) p.taken -= dt;
      if (!this.land) p.y = waves.height(p.x, p.z, this.t) + (p.lift ?? 0.55);
    }
  }

  #contact(e) {
    const a = this.colliderOwner.get(e.collider1());
    const b = this.colliderOwner.get(e.collider2());
    if (!a || !b) return;
    const force = e.maxForceMagnitude();
    const impulse = (force * DT) / TUNE.mass; // 約等於速度變化 m/s
    const dir = e.maxForceDirection();
    const flip = a.type !== 'ski';
    const ski = flip ? b.ref : a.ref;
    const other = flip ? a : b;
    if (!ski || (flip && b.type !== 'ski')) return;
    if (other.type === 'buoy') other.ref.hit = 0.5;
    if (other.type === 'ramp' || (other.type === 'sand' && impulse < 3)) return;
    if (other.type !== 'ski' && other.type !== 'buoy') {
      // 牆面法線：最近的表面點指向車身。車子下一步會自己讓開
      const w = this.world.getCollider(flip ? e.collider1() : e.collider2())?.projectPoint(ski.p, false)?.point;
      const dx = w ? ski.p.x - w.x : 0;
      const dz = w ? ski.p.z - w.z : 0;
      const l = Math.hypot(dx, dz);
      if (l > 0.05) {
        ski.wallN.x = dx / l;
        ski.wallN.z = dz / l;
        ski.wallT = 0.3;
      }
      if (other.type === 'block') {
        // 往比較寬的那一邊繞過去，不會一直頂著（見 Ski 的 around）
        ski.wallT = 0;
        ski.goAround(other.ref);
        other.ref.t = ski.blockT = this.t;
      }
    }
    if (impulse < 0.7) return;
    const now = this.t;
    const power = clamp(impulse / 11, 0, 1.4);
    if (other.type !== 'buoy') {
      const vs = other.type === 'ski' ? other.ref : null;
      ski.stun = Math.max(ski.stun, clamp(power * 0.9, 0, 1));
      if (vs) vs.stun = Math.max(vs.stun, clamp(power * 0.75, 0, 1));
    }
    if (now - ski.lastHit < 0.16) return;
    ski.lastHit = now;
    ski.hits++;
    this.emit({
      type: 'hit',
      ski,
      other: other.type,
      otherSki: other.type === 'ski' ? other.ref : null,
      power,
      dir: { x: dir.x, y: dir.y, z: dir.z },
    });
  }

  #pickups(s) {
    if (this.phase === 'grid' || s.ghost > 1.5) return;
    for (const p of this.pickups) {
      if (p.taken > 0) continue;
      const dx = p.x - s.p.x;
      const dz = p.z - s.p.z;
      const dy = p.y - s.p.y;
      if (dx * dx + dz * dz < 5.2 && Math.abs(dy) < 2.6) {
        p.taken = 7;
        s.addNitro(p.lift ? 34 : 16);
        this.emit({ type: 'pickup', ski: s, p });
      }
    }
  }

  #score() {
    const L = this.track.length;
    for (const s of this.cars) {
      if (s.finished || s.remote) continue;
      const lap = Math.floor(s.maxDist / L);
      if (lap > s.lap || (lap === 0 && s.lap === 0 && !s.crossed && s.maxDist >= 0)) {
        if (!s.crossed) {
          s.crossed = true;
        }
        if (lap > s.lap) {
          // 線上內插，計時精確到毫秒
          const over = s.maxDist - lap * L;
          const tt = this.raceT - clamp(over / Math.max(4, s.speed), 0, DT);
          s.lapTimes.push(tt - s.lapStart);
          s.lapStart = tt;
          s.lap = lap;
          if (lap >= this.laps) {
            s.finished = true;
            s.finishTime = Math.round(tt * 1000) / 1000; // 連線時每台裝置要顯示同一個數字
            this.#home(s);
            if (s === this.player) {
              this.phase = 'done';
              this.pilots.push(s.pilot); // 衝線後交給 AI 慢慢滑行
            }
          } else this.emit({ type: 'lap', ski: s, lap, time: s.lapTimes.at(-1) });
        }
      }
      for (const g of this.gates) {
        if (!g.index) continue;
        const key = s.lap * 3 + g.index;
        if ((s.gateKey ?? 0) < key && s.maxDist >= s.lap * L + g.s) {
          s.gateKey = key;
          this.emit({ type: 'split', ski: s, gate: g.index, lap: s.lap, time: this.raceT });
        }
      }
    }
    const order = [...this.list].sort((a, b) => {
      if (!a.gone !== !b.gone) return a.gone ? 1 : -1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.dist - a.dist;
    });
    order.forEach((s, i) => (s.rank = i + 1));
    this.order = order;
  }
}

function eulerYXZ(y, x, z) {
  const c1 = Math.cos(x / 2);
  const c2 = Math.cos(y / 2);
  const c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2);
  const s2 = Math.sin(y / 2);
  const s3 = Math.sin(z / 2);
  return {
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 - s1 * s2 * c3,
    w: c1 * c2 * c3 + s1 * s2 * s3,
  };
}
