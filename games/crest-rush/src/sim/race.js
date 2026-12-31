// 比賽模擬：Rapier 世界、碰撞事件、計圈與名次。完全不依賴 DOM，可在 Node 裡快轉測試。
import {
  Track,
  SeaMap,
  basaltColumns,
  whaleArch,
  weirWalls,
  bridgePiers,
  QUAY,
  RAMPS,
  WORLD_SIZE,
  FIELD_N,
  mulberry,
  clamp,
} from './world.js';
import { WaveField, makeSurface } from './waves.js';
import { RAIL, Ski, G_STATIC, G_BUOY, TUNE } from './ski.js';
import { Pilot } from './ai.js';

export const DT = 1 / 60;
export const LAPS = 3;

export class RaceSim {
  constructor(R, seed = 1) {
    this.R = R;
    this.t = 40;
    this.track = new Track();
    this.sea = new SeaMap(this.track);
    this.waves = new WaveField(this.sea.ampAt);
    this.world = new R.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = DT;
    this.queue = new R.EventQueue(true);
    this.colliderOwner = new Map();
    this.events = [];
    this.rnd = mulberry(seed);
    this.#buildStatic();
    this.skis = [];
    for (let i = 0; i < 6; i++) this.skis.push(new Ski(this, i));
    for (const s of this.skis) s.resetRace();
    this.player = null;
    this.pilots = [];
    this.phase = 'idle'; // idle | grid | race | done
    this.raceT = 0;
    this.finishOrder = [];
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
    this.hazards = this.ramps.map((r) => ({ s: r.s, off: r.off, r: r.w / 2, ramp: true }));

    // 玻璃浮球（氮氣補給）
    this.pickups = [];
    const rows = [0.06, 0.15, 0.24, 0.31, 0.44, 0.52, 0.6, 0.665, 0.76, 0.835, 0.93];
    rows.forEach((u, i) => {
      const s = u * track.length;
      const a = track.at(s, 0);
      const mid = i % 3 === 1 ? -a.w * 0.42 : i % 3 === 2 ? a.w * 0.42 : 0;
      for (let k = -1; k <= 1; k++) {
        const q = track.at(s + Math.abs(k) * 3, mid + k * 3.4);
        this.pickups.push({ x: q.x, z: q.z, s, taken: 0, y: 0, id: this.pickups.length });
      }
    });
    // 跳台後方空中的補給
    for (const r of this.ramps) {
      const q = track.at(r.s + 17, r.off);
      this.pickups.push({ x: q.x, z: q.z, s: r.s + 17, taken: 0, y: 0, lift: 3.4, id: this.pickups.length });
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

  /** racers: [{ kind:'player'|'ai', char, stats, persona }]，照起跑位置排序 */
  setup({ racers, level = 'normal', laps = LAPS, seed = 1 }) {
    this.rnd = mulberry(seed);
    this.laps = laps;
    this.level = level;
    this.pilots = [];
    this.player = null;
    this.finishOrder = [];
    this.raceT = 0;
    this.phase = 'grid';
    this.events.length = 0;
    this.active = racers.length;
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
      const off = racers.length === 1 ? 0 : i % 2 ? 4.6 : -4.6;
      const a = this.track.at(s, off, {});
      ski.setGhost(0);
      ski.reset(a.x, a.z, a.yaw);
      ski.char = r.char;
      ski.stats = r.stats ?? { speed: 1, turn: 1, nitro: 1 };
      ski.kind = r.kind;
      ski.s = (s + this.track.length) % this.track.length;
      ski.dist = s;
      ski.maxDist = s;
      ski.rank = i + 1;
      ski.gridS = s;
      const pilot = new Pilot(this, ski, this.rnd, level, r.persona);
      ski.pilot = pilot;
      if (r.kind === 'player') this.player = ski;
      else this.pilots.push(pilot);
      Object.assign(ski.controls, { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false, pitch: 0 });
    });
    for (const p of this.pickups) p.taken = 0;
    this.list = this.skis.filter((s) => s.enabled);
  }

  start() {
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

    if (this.racing) for (const p of this.pilots) p.update(dt);
    for (const s of this.list) s.preStep(dt);

    this.world.step(this.queue);
    this.queue.drainContactForceEvents((e) => this.#contact(e));

    for (const s of this.list) {
      s.readBody();
      this.#pickups(s);
      s.trackStep(dt);
    }
    if (this.racing) {
      this.raceT += dt;
      this.#score();
    }
    for (const p of this.pickups) {
      if (p.taken > 0) p.taken -= dt;
      p.y = waves.height(p.x, p.z, this.t) + (p.lift ?? 0.55);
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
    }
    if (impulse < 0.7) return;
    const now = this.t;
    const power = clamp(impulse / 11, 0, 1.4);
    if (other.type !== 'buoy') {
      ski.stun = Math.max(ski.stun, clamp(power * 0.9, 0, 1));
      if (other.type === 'ski') other.ref.stun = Math.max(other.ref.stun, clamp(power * 0.75, 0, 1));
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
    for (const s of this.list) {
      if (s.finished) continue;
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
            s.finishTime = tt;
            this.finishOrder.push(s);
            this.emit({ type: 'finish', ski: s, place: this.finishOrder.length });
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
