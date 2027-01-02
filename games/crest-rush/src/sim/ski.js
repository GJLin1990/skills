// 小動物賽車：Rapier 剛體 + 四點支撐（海上是浮力，陸地是懸吊）+ 推進 + 側向抓地。
// 座標慣例：車頭 +Z、左側 +X、上方 +Y。
import { alight, glide, takeOff } from './bloom.js';
import { carry, caught, current, wash } from './whirl.js';
import { clamp, lerp, smooth, wrapAngle } from './world.js';
import { makeSurface } from './waves.js';
import { clearItems, SLOTS } from './items.js';

export const TUNE = {
  mass: 320,
  thrust: 15.5, // m/s²
  dragLin: 0.08,
  dragQuad: 0.0112,
  nitroThrust: 27,
  miniThrust: 23,
  gripNormal: 5.4,
  gripDrift: 3.4,
  yawNormal: 1.16, // 高速時行進方向每秒最多轉幾弧度
  yawSlow: 1.7,
  yawDrift: 1.42,
  slipHold: 0.28, // 甩尾側滑角（弧度）：不打方向
  slipSteer: 0.18, // 往彎內打再加
  nitroMax: 100,
  can: 50, // 一顆電池加多少氮氣
  driftGain: 25, // 一次甩尾加多少：火花亮起來的時候剛好加滿
  driftRest: 1.2, // 加滿以後隔幾秒，下一次甩尾才再算。不然左右一直抖，氮氣就用不完
  airCharge: 21, // 騰空每秒存多少氮氣
  // 冰面：車頭先轉過去，車身再慢慢跟上，像溜冰。方向一定是對的，只是慢個零點幾秒
  ice: { lag: 5.2, back: 11, turn: 0.84, slip: 0.3, grip: 0.42, drag: 0.72, brake: 0.42, scrub: 0.4, charge: 1.45 },
};
/** 兩種地面的支撐參數。ride：上坡時車身跟著抬的比例　upN：貼合坡面的程度　up：上坡補多少力　down：下坡多衝多少 */
export const SEA = {
  hull: [[0.46, -0.3, 1.05], [-0.46, -0.3, 1.05], [0.5, -0.28, -1.15], [-0.5, -0.28, -1.15]],
  K: 5200, C: 920, cap: 0.9, max: 16000, ride: 0.62, side: 0.55, im0: 0.3, im1: 0.55, upN: 0.72, gravity: 13.5, ka: 30, da: 7.5, up: 0.42, down: 0,
};
export const LAND = {
  hull: [[0.7, -0.43, 0.88], [-0.7, -0.43, 0.88], [0.7, -0.43, -0.88], [-0.7, -0.43, -0.88]],
  K: 17000, C: 1750, cap: 0.5, max: 16000, ride: 1, side: 0.35, im0: 0.12, im1: 0.17, upN: 0.97, gravity: 18, ka: 60, da: 11, up: 0.36, down: 0.5,
};
// 兩側浮欄：at = 浮欄中心離航道邊界的距離，lim = 車身中心最多能超出多少
export const RAIL = { at: 1.8, lim: 0.5 };
export const DRIFT_LEVELS = [0.7, 1.6, 2.8];

// 車身碰撞外形（凸包），寬度對齊輪子
const HULL_POINTS = new Float32Array([
  0.0, -0.42, 1.0, 0.0, 0.05, 1.6, 0.0, 0.42, 1.2, 0.66, -0.2, 0.9, -0.66, -0.2, 0.9, 0.74, 0.2, 0.85, -0.74, 0.2, 0.85,
  0.74, -0.26, -1.34, -0.74, -0.26, -1.34, 0.76, 0.22, -1.36, -0.76, 0.22, -1.36, 0.3, 0.62, 0.2, -0.3, 0.62, 0.2, 0.3,
  0.6, -1.1, -0.3, 0.6, -1.1,
]);

export const GROUP = { STATIC: 0x0001, SKI: 0x0002, BUOY: 0x0004, FAR: 0x0008 }; // FAR：別台裝置的車
const groups = (member, filter) => ((member << 16) | filter) >>> 0;
/** 別台裝置的車被撞開之後，多快恢復原本的速度（每秒） */
const GIVE = 1.6;
export const G_STATIC = groups(GROUP.STATIC, GROUP.SKI | GROUP.BUOY);
export const G_SKI = groups(GROUP.SKI, GROUP.STATIC | GROUP.SKI | GROUP.BUOY | GROUP.FAR);
export const G_FAR = groups(GROUP.FAR, GROUP.SKI | GROUP.BUOY);
export const G_NONE = groups(GROUP.FAR, 0);
export const G_GHOST = groups(GROUP.SKI, GROUP.STATIC);
export const G_BUOY = groups(GROUP.BUOY, GROUP.STATIC | GROUP.SKI | GROUP.BUOY | GROUP.FAR);

const OFF = { throttle: 0, brake: 0, steer: 0, drift: false, use: 0, pitch: 0 };
/** 往下掉的時候方向盤沒有用，只能尖叫 */
const DOWN = { throttle: 1, brake: 0, steer: 0, drift: false, use: 0, pitch: 0 };

const HOP = { x: 0, y: 0, z: 0 };
const ROCK = 2.4; // 大怪物拍一下地板，車子晃幾秒
const SWAY = { on: 0, yaw: 0, push: 0, lean: 0, loose: 0 };
const EDDY = { x: 0, z: 0 };

export class Ski {
  constructor(sim, index) {
    const R = sim.R;
    this.sim = sim;
    this.index = index;
    this.name = '';
    this.m = TUNE.mass;
    this.draft = 0;
    const I = { x: 230, y: 260, z: 95 };
    const desc = R.RigidBodyDesc.dynamic()
      .setAdditionalMassProperties(TUNE.mass, { x: 0, y: -0.12, z: -0.05 }, I, { x: 0, y: 0, z: 0, w: 1 })
      .setCcdEnabled(true)
      .setCanSleep(false)
      .setGravityScale(sim.ground.gravity / 9.81);
    this.I = I;
    this.body = sim.world.createRigidBody(desc);
    this.collider = sim.world.createCollider(
      R.ColliderDesc.convexHull(HULL_POINTS)
        .setDensity(0)
        .setFriction(0.12)
        .setRestitution(0.38)
        .setCollisionGroups(G_SKI)
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(2500),
      this.body,
    );
    sim.colliderOwner.set(this.collider.handle, { type: 'ski', ref: this });
    // use：這一刻按了哪幾格（第 0 格是 1、第 1 格是 2），用過就清掉
    this.controls = { throttle: 0, brake: 0, steer: 0, drift: false, use: 0, pitch: 0 };
    this.p = { x: 0, y: 0, z: 0 };
    this.q = { x: 0, y: 0, z: 0, w: 1 };
    this.v = { x: 0, y: 0, z: 0 };
    this.w = { x: 0, y: 0, z: 0 };
    // 插值用的前一步姿態
    this.pp = { x: 0, y: 0, z: 0 };
    this.pq = { x: 0, y: 0, z: 0, w: 1 };
    this.fwd = { x: 0, y: 0, z: 1 };
    this.up = { x: 0, y: 1, z: 0 };
    this.left = { x: 1, y: 0, z: 0 };
    this.surf = [makeSurface(), makeSurface(), makeSurface(), makeSurface()];
    this.near = {};
    this.pushX = this.pushZ = this.held = 0;
    clearItems(this);
    this.wallN = { x: 0, z: 0 };
    this.reset(0, 0, 0);
  }

  reset(x, z, yaw, speed = 0, s = -1) {
    const y = this.sim.waves.height(x, z, this.sim.t, s) + 0.25;
    const q = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    const v = { x: Math.sin(yaw) * speed, y: 0, z: Math.cos(yaw) * speed };
    this.body.setTranslation({ x, y, z }, true);
    this.body.setRotation(q, true);
    this.body.setLinvel(v, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    Object.assign(this.p, { x, y, z });
    Object.assign(this.pp, this.p);
    Object.assign(this.q, q);
    Object.assign(this.pq, q);
    Object.assign(this.v, v);
    this.speed = speed;
    this.fspeed = speed;
    this.slip = 0;
    this.steer = 0;
    this.ice = 0; // 腳下的冰有多滑（0～1）
    this.arc = 0; // 冰面上：車身實際跟上的轉向率
    this.drift = 0;
    this.driftCharge = 0;
    this.driftLevel = 0;
    this.mini = 0;
    this.nitroOn = false;
    this.stun = 0;
    this.draft = 0;
    this.boost = 0;
    this.out = 0;
    this.squash = 0;
    this.wallT = 0;
    this.flick = 0;
    this.air = this.airGain = 0;
    this.airborne = false;
    this.imm = 1;
    this.jet = 1;
    this.stuck = 0;
    this.flip = 0;
    this.off = 0;
    this.lost = 0;
    this.rail = 0;
    this.beach = 0;
    this.fall = 0; // 正從斷崖往下掉多久了
    this.surge = 0; // 掉到底，被水流推出去
    this.eddy = null; // 被漩渦捲住了
    this.washed = 0; // 剛被漩渦甩出來
    this.rocked = 0; // 大怪物拍地板，車子還要晃多久
    this.keep = 0; // 被捲住時還沒噴完的氮氣
    this.driftGot = 0; // 這次甩尾已經加了多少氮氣
    this.driftWait = 0;
    this.hop = null; // 被花苞彈簧彈上天
    this.later = 0; // 飛在空中就按了哪幾格氮氣，等落地
    this.lastHit = -9;
  }

  resetRace() {
    if (this.remote) this.setRemote(null);
    this.nitro = 50; // 起跑先給半條
    this.dist = 0;
    this.s = 0;
    this.lap = 0;
    this.finished = false;
    this.finishTime = 0;
    this.lapTimes = [];
    this.lapStart = 0;
    this.maxDist = -1e9;
    this.wrong = 0;
    this.ghost = 0;
    this.topSpeed = 0;
    this.driftTotal = 0;
    this.airBest = 0;
    this.hits = 0;
    this.respawns = 0;
    this.crossed = false;
    this.gone = false; // 只有玩家的比賽，中途離開的人
    this.gateKey = 0;
    this.rank = 0;
  }

  /** held：被飛碟吸在半空，暫時不跟別人相撞，但不算重生保護 */
  setGhost(sec, held = false) {
    if (this.remote) return;
    if (held) {
      this.held = sec;
      this.collider.setCollisionGroups(G_GHOST);
      return;
    }
    this.held = 0;
    this.ghost = sec;
    this.collider.setCollisionGroups(sec > 0 ? G_GHOST : G_SKI);
  }

  /** 這台車由別台裝置開：不算自己的推力，跟著收到的位置走。給 null 就換回自己算 */
  setRemote(r) {
    this.remote = r;
    this.body.setGravityScale(r ? 0 : this.sim.ground.gravity / 9.81, true);
    this.collider.setCollisionGroups(r ? G_FAR : G_SKI);
    if (!r) Object.assign(this.controls, OFF);
  }

  readBody() {
    const b = this.body;
    const p = b.translation();
    const q = b.rotation();
    const v = b.linvel();
    const w = b.angvel();
    Object.assign(this.p, p);
    Object.assign(this.q, q);
    Object.assign(this.v, v);
    Object.assign(this.w, w);
    const { x, y, z, w: qw } = q;
    this.left.x = 1 - 2 * (y * y + z * z);
    this.left.y = 2 * (x * y + z * qw);
    this.left.z = 2 * (x * z - y * qw);
    this.up.x = 2 * (x * y - z * qw);
    this.up.y = 1 - 2 * (x * x + z * z);
    this.up.z = 2 * (y * z + x * qw);
    this.fwd.x = 2 * (x * z + y * qw);
    this.fwd.y = 2 * (y * z - x * qw);
    this.fwd.z = 1 - 2 * (x * x + y * y);
  }

  /** 跟上別台裝置的車：把收到的位置往前推算到現在，再用速度追過去，所以撞到牠一樣會有反應 */
  #follow(dt) {
    const r = this.remote;
    const { p, v, fwd, left, up } = this;
    const G = this.sim.ground;
    r.age += dt;
    const a = Math.min(r.age, 0.45);
    const stale = r.age > 1.2;
    // 剛才被這台裝置的車撞到了：跟普通的車一樣讓開，再慢慢回到收到的位置。
    // 不讓的話等於撞牆，只有負責算那台車的人（電腦車就是房主）撞得動牠，別人都比較吃虧
    if (r.cx !== undefined) {
      const [dx, dz] = [v.x - r.cx, v.z - r.cz];
      if (dx * dx + dz * dz > 0.04) {
        r.gx = clamp((r.gx ?? 0) + dx, -12, 12);
        r.gz = clamp((r.gz ?? 0) + dz, -12, 12);
      }
    }
    if (r.gx || r.gz) {
      r.sx = clamp((r.sx ?? 0) + r.gx * dt, -5, 5);
      r.sz = clamp((r.sz ?? 0) + r.gz * dt, -5, 5);
      r.gx *= 1 - dt * GIVE;
      r.gz *= 1 - dt * GIVE;
      if (r.gx * r.gx + r.gz * r.gz < 0.01) r.gx = r.gz = 0;
    }
    r.sx = (r.sx ?? 0) * (1 - dt * 1.2);
    r.sz = (r.sz ?? 0) * (1 - dt * 1.2);
    // 正在轉彎的車是沿著弧線走，不是直直往前（螺旋坡、連續彎差很多）
    const w = r.air ? 0 : clamp(r.wy, -2.4, 2.4) * a;
    const [c1, s1, c2, s2] = [Math.cos(w / 2), Math.sin(w / 2), Math.cos(w), Math.sin(w)];
    const tx = r.x + (r.vx * c1 + r.vz * s1) * a + r.sx;
    const tz = r.z + (r.vz * c1 - r.vx * s1) * a + r.sz;
    const [wx, wz] = [r.vx * c2 + r.vz * s2, r.vz * c2 - r.vx * s2];
    const ty = r.y + r.vy * a - (r.air ? 0.5 * G.gravity * a * a : 0);
    let ex = tx - p.x;
    let ey = ty - p.y;
    let ez = tz - p.z;
    if (ex * ex + ey * ey + ez * ez > 81) {
      // 差太多（剛重生、網路斷了一下）就直接搬過去
      this.body.setTranslation({ x: tx, y: ty, z: tz }, true);
      Object.assign(p, { x: tx, y: ty, z: tz });
      Object.assign(this.pp, p);
      ex = ey = ez = 0;
      r.gx = r.gz = r.sx = r.sz = 0;
    }
    const k = 9;
    const live = stale || r.age > 0.45 ? 0 : 1;
    r.cx = (wx + (r.gx ?? 0)) * live + clamp(ex * k, -14, 14);
    r.cz = (wz + (r.gz ?? 0)) * live + clamp(ez * k, -14, 14);
    this.body.setLinvel({ x: r.cx, y: (r.vy - (r.air ? G.gravity * a : 0)) * live + clamp(ey * k * 1.4, -14, 14), z: r.cz }, true);
    // 車頭：同樣往前推算，再轉過去
    const h = r.wy * a * 0.5;
    const sh = Math.sin(h);
    const ch = Math.cos(h);
    const [qx, qy, qz, qw] = [ch * r.qx + sh * r.qz, ch * r.qy + sh * r.qw, ch * r.qz - sh * r.qx, ch * r.qw - sh * r.qy];
    const c = this.q;
    const s = qw * c.w + qx * c.x + qy * c.y + qz * c.z < 0 ? -1 : 1;
    const g = 2 * s * 12;
    this.body.setAngvel({
      x: (-qw * c.x + qx * c.w - qy * c.z + qz * c.y) * g,
      y: (-qw * c.y + qx * c.z + qy * c.w - qz * c.x) * g + r.wy * live,
      z: (-qw * c.z - qx * c.y + qy * c.x + qz * c.w) * g,
    }, true);

    // 畫面、水花、聲音要用的狀態
    const { waves, t } = this.sim;
    let imm = 0;
    for (let i = 0; i < 4; i++) {
      const [hx, hy, hz] = G.hull[i];
      const w = waves.surface(p.x + left.x * hx + up.x * hy + fwd.x * hz, p.z + left.z * hx + up.z * hy + fwd.z * hz, t, this.surf[i], this.s);
      imm += clamp((w.h - (p.y + left.y * hx + up.y * hy + fwd.y * hz) + G.im0) / G.im1, 0, 1) / 4;
    }
    this.imm = r.air ? 0 : imm;
    this.jet = 1;
    this.speed = Math.hypot(v.x, v.z);
    const fl = Math.hypot(fwd.x, fwd.z) || 1;
    this.fspeed = (v.x * fwd.x + v.z * fwd.z) / fl;
    this.slip = this.speed > 4 ? Math.atan2((-v.x * fwd.z + v.z * fwd.x) / fl, Math.max(1, this.fspeed)) : 0;
    this.steer = lerp(this.steer, r.steer, 1 - Math.exp(-dt * 14));
    this.controls.throttle = stale ? 0 : r.gas;
    if (this.airborne && !r.air) this.sim.emit({ type: 'land', ski: this, air: this.air, power: clamp(-v.y / 9, 0, 1.5) });
    this.air = r.air ? this.air + dt : 0;
    this.airborne = !!r.air;
    if (r.drift && !this.drift) this.sim.emit({ type: 'driftStart', ski: this });
    if (!r.drift && this.drift && this.driftLevel > 0 && r.mini) this.sim.emit({ type: 'mini', ski: this, level: this.driftLevel });
    this.drift = r.drift;
    this.driftLevel = r.level;
    if (r.nitro && !this.nitroOn) this.sim.emit({ type: 'nitro', ski: this });
    this.nitroOn = !!r.nitro;
    if (r.tumble && this.out <= 0) this.tumble();
    if (this.sim.items || this.out > 0) this.#effects(dt, 0, OFF);
    this.mini = r.mini ? 0.3 : 0;
    this.stun = Math.max(0, this.stun - dt * 2.4);
    const none = stale || r.ghost;
    if (none !== r.none) this.collider.setCollisionGroups((r.none = none) ? G_NONE : G_FAR);
  }

  /** 腳下是冰嗎（0～1）；飛在空中不算 */
  #icy() {
    const { ice } = this.sim.waves;
    return ice && this.imm > 0 ? ice[this.sim.track.idx(Math.round(this.s / this.sim.track.step))] : 0;
  }

  preStep(dt) {
    Object.assign(this.pp, this.p);
    Object.assign(this.pq, this.q);
    this.readBody();
    if (this.remote) return this.#follow(dt);
    const { p, v, w, up, fwd, left } = this;
    const out = this.out > 0;
    let c = out ? OFF : this.controls;
    const down = this.#plunge(dt);
    const hop = this.#hop(dt);
    const eddy = this.#swirl(dt);
    if (eddy && !out) c = OFF;
    if (down && !out) c = DOWN;
    const t = this.sim.t;
    const { m } = this;
    const G = this.sim.ground;
    const mk = m / TUNE.mass;
    const ctrl = 1 - 0.5 * clamp(this.stun, 0, 1); // 撞到後仍保留一半以上的操控，馬上就能救車

    this.steer = lerp(this.steer, clamp(c.steer, -1, 1), 1 - Math.exp(-dt * 24));
    const sp = Math.hypot(v.x, v.z);
    this.speed = sp;

    // --- 四點浮力 ---
    let fx = 0;
    let fy = 0;
    let fz = 0;
    let tx = 0;
    let ty = 0;
    let tz = 0;
    let imm = 0;
    let rear = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    const lift = 1 + 0.35 * clamp(sp / 32, 0, 1);
    for (let i = 0; i < 4; i++) {
      const [hx, hy, hz] = G.hull[i];
      const rx = left.x * hx + up.x * hy + fwd.x * hz;
      const ry = left.y * hx + up.y * hy + fwd.y * hz;
      const rz = left.z * hx + up.z * hy + fwd.z * hz;
      const s = this.sim.waves.surface(p.x + rx, p.z + rz, t, this.surf[i], this.s);
      nx += s.nx;
      ny += s.ny;
      nz += s.nz;
      const depth = s.h - (p.y + ry);
      // 滑水板效應：離水面 0.3 m 內仍保有部分抓水與噴射推力，小浪不會讓車失控
      const im = clamp((depth + G.im0) / G.im1, 0, 1);
      imm += im / 4;
      if (hz < 0) rear += im / 2;
      if (depth <= 0) {
        if (im > 0) fy -= 420 * mk * im * clamp(v.y, 0, 3);
        continue;
      }
      const pvy = v.y + (w.z * rx - w.x * rz);
      const ride = -(s.nx * v.x + s.nz * v.z) / s.ny;
      const rel = s.vy + ride * G.ride - pvy;
      const f = clamp(G.K * lift * Math.min(depth, G.cap) + G.C * rel, 0, G.max) * mk;
      const gx = f * s.nx * G.side;
      const gz = f * s.nz * G.side;
      fx += gx;
      fy += f;
      fz += gz;
      tx += ry * gz - rz * f;
      ty += rz * gx - rx * gz;
      tz += rx * f - ry * gx;
    }
    const nl = 1 / Math.hypot(nx, ny, nz);
    nx *= nl;
    ny *= nl;
    nz *= nl;
    this.imm = imm;
    this.jet = lerp(this.jet, rear > 0.05 ? 1 : 0, 1 - Math.exp(-dt * 14));
    const water = clamp(imm * 1.9, 0, 1);

    // --- 騰空 ---
    if (imm === 0) {
      this.air += dt;
      if (this.air > 0.22) {
        this.airborne = true;
        // 飛在空中就一直存氮氣；被飛碟吸上去的不算
        if (!out && !this.finished) {
          this.airGain += TUNE.airCharge * dt;
          this.addNitro(TUNE.airCharge * dt);
        }
      }
    } else {
      if (this.airborne) {
        const drop = -v.y;
        this.sim.emit({ type: 'land', ski: this, air: this.air, gain: this.airGain, power: clamp(drop / 9, 0, 1.5) });
        if (this.air > 0.55) this.airBest = Math.max(this.airBest, this.air);
      }
      this.airborne = false;
      this.air = this.airGain = 0;
    }

    // --- 前進與側向 ---
    const fl = Math.hypot(fwd.x, fwd.z) || 1;
    const hx = fwd.x / fl;
    const hz = fwd.z / fl;
    const fs = v.x * hx + v.z * hz;
    // 右側向量 = (-hz, hx)
    const ls = -v.x * hz + v.z * hx;
    this.fspeed = fs;
    this.slip = sp > 4 ? Math.atan2(ls, Math.max(1, fs)) : 0;

    // --- 甩尾狀態 ---
    if (!this.drift) {
      if (c.drift && Math.abs(this.steer) > 0.22 && fs > 12 && imm > 0.05 && this.stun < 0.3) {
        this.drift = Math.sign(this.steer);
        this.driftCharge = 0;
        this.driftLevel = 0;
        this.driftGot = 0;
        this.sim.emit({ type: 'driftStart', ski: this });
      }
    } else if (!c.drift || fs < 8 || this.stun > 0.5) {
      if (this.driftLevel > 0 && this.stun < 0.5 && (fs >= 8 || this.rail > 0)) {
        this.mini = [0, 0.55, 0.95, 1.45][this.driftLevel];
        this.sim.emit({ type: 'mini', ski: this, level: this.driftLevel });
      }
      this.drift = 0;
      this.driftLevel = 0;
      this.driftCharge = 0;
      this.#driftDone();
    }
    // 甩尾中往反方向打：立刻換邊甩（保留蓄力），絕不繼續往原本那邊轉
    this.flick = this.drift && this.steer * this.drift < -0.25 ? this.flick + dt : 0;
    if (this.flick > 0.05) {
      this.drift = -this.drift;
      this.flick = 0;
      this.#driftDone(); // 換邊就是新的一次甩尾
    }
    this.driftWait = Math.max(0, this.driftWait - dt);
    if (this.drift) {
      const a = Math.min(1, Math.abs(this.slip) / 0.4);
      if (imm > 0) {
        const q = dt * (0.45 + 0.75 * a);
        this.driftCharge += q;
        this.driftTotal += dt;
        if (!this.driftWait && this.driftGot < TUNE.driftGain) {
          const n = Math.min(TUNE.driftGain - this.driftGot, (TUNE.driftGain / DRIFT_LEVELS[0]) * lerp(1, TUNE.ice.charge, this.ice) * q);
          this.driftGot += n;
          this.addNitro(n);
          if (this.driftGot >= TUNE.driftGain - 1e-6) this.driftWait = TUNE.driftRest;
        }
      }
      const lv = DRIFT_LEVELS.filter((d) => this.driftCharge >= d).length;
      if (lv > this.driftLevel) {
        this.driftLevel = lv;
        this.sim.emit({ type: 'driftLevel', ski: this, level: lv });
      }
    }

    // --- 氮氣 ---
    // 氮氣條跑滿就得到一個氮氣，放進空的格子；點哪一格就用哪一格
    this.snack = Math.max(0, this.snack - dt);
    const tap = c === OFF ? 0 : this.controls.use | this.later;
    this.controls.use = this.later = 0;
    for (let i = 0; i < SLOTS; i++) {
      if (!(tap & (1 << i))) continue;
      // 飛在空中點氮氣：先記著，一落地就噴出去，不會白白浪費
      if ((hop || down) && this.sim.store.reach(this, i)?.id === 'snack') this.later |= 1 << i;
      else this.sim.store.use(this, i);
    }
    this.#can();
    const want = this.snack > 0 && !this.finished;
    if (want && !this.nitroOn) this.sim.emit({ type: 'nitro', ski: this });
    this.nitroOn = want;
    this.mini = Math.max(0, this.mini - dt);

    // --- 推力與阻力 ---
    let acc = c.throttle * TUNE.thrust;
    if (this.mini > 0) acc = Math.max(acc, TUNE.miniThrust);
    if (this.nitroOn) acc = TUNE.nitroThrust * (this.sim.items ? (0.3 + 0.7 * clamp(c.throttle, 0, 1)) * (1 + 0.3 * this.behind) : 1); // 道具賽一次衝八秒，放掉油門就能收
    acc += this.draft * 1.4 * c.throttle; // 跟在別人車尾的氣流裡
    if (this.sim.items || out || this.safe > 0) acc = this.#effects(dt, acc, c);
    // 上坡不會軟腳、下坡越衝越快
    const slope = clamp(-(nx * hx + nz * hz) / Math.max(0.3, ny), -0.6, 0.6);
    if (c.throttle > 0) acc += G.gravity * c.throttle * (slope > 0 ? slope * G.up : Math.max(0, -slope - 0.08) * G.down);
    acc *= this.jet * ctrl;
    // 卡住約 1 秒：收掉往牆裡頂的推力，把車推向航道、車頭轉過去，通常不必傳送就能脫身
    const esc = this.stuck > 0.9 && this.near.off !== undefined ? this.sim.track.at(this.s + 12, 0, (this.esc ??= {})) : null;
    let ex0 = 0;
    let ez0 = 0;
    if (esc) {
      const el = Math.hypot(esc.x - p.x, esc.z - p.z) || 1;
      ex0 = (esc.x - p.x) / el;
      ez0 = (esc.z - p.z) / el;
      if (fwd.x * ex0 + fwd.z * ez0 < 0.5) acc *= 0.15;
      fx += ex0 * 9 * m * water;
      fz += ez0 * 9 * m * water;
    }
    // 推力沿水面方向，避免把車頂上天
    const fd = fwd.x * nx + fwd.y * ny + fwd.z * nz;
    let dx = fwd.x - nx * fd;
    let dy = (fwd.y - ny * fd) * 0.4;
    let dz = fwd.z - nz * fd;
    if (this.drift && sp > 6) {
      // 甩尾時推力朝實際滑行方向偏，維持速度
      dx = lerp(dx, v.x / sp, 0.45);
      dz = lerp(dz, v.z / sp, 0.45);
    }
    fx += dx * acc * m;
    fy += dy * acc * m;
    fz += dz * acc * m;

    const wet = 0.12 + 0.88 * water;
    const { ice } = TUNE;
    const ik = (this.ice = this.#icy());
    let drag = (TUNE.dragLin * lerp(1, ice.drag, ik) + TUNE.dragQuad * sp) * wet;
    if (c.brake > 0 && fs > 0) drag += 0.95 * lerp(1, ice.brake, ik) * c.brake * water;
    if (this.beach > 0) drag += 1.6;
    if (this.rail > 0) drag += 0.1; // 貼著浮欄會慢一點
    if (this.slick > 0 && !out) drag += 0.1 * water; // 剛中過招，輪胎還在滑
    if (out && this.outKind === 'snow' && !this.airborne) drag += 4.5; // 凍成冰塊：滑一小段就定住；人在半空中就先飛完
    fx -= v.x * drag * m;
    fz -= v.z * drag * m;
    if (down || this.surge > 0) {
      const { tx: ax0, tz: az0 } = this.at;
      const along = v.x * ax0 + v.z * az0;
      if (down) {
        // 衝出去的力道很快用完：先愣在半空中一下，再垂直掉下去；慢慢回到正中間
        const x = this.s - this.sim.plunge.s;
        const go = x > 25 && p.y > this.sim.plunge.y + 8 ? 0 : x > 19 ? 4 : 8;
        const k = x < 1.5 ? 0 : 3.6;
        const side = -v.x * az0 + v.z * ax0;
        const mid = -(this.near.off ?? 0) * 3 - side * 3.4;
        fx += (ax0 * (go - along) * k - az0 * mid) * m;
        fz += (az0 * (go - along) * k + ax0 * mid) * m;
        fy += m * G.gravity * (0.7 * smooth(0.5, 0.25, this.fall) - 0.35 * smooth(0.45, 0.7, this.fall));
      } else {
        const push = clamp((36 - along) * 4, 0, 44) * m;
        fx += ax0 * push;
        fz += az0 * push;
        this.surge -= dt;
      }
    }
    fx += this.pushX;
    fz += this.pushZ;
    if (this.outKind === 'bubble' && out) {
      // 被飛碟的光吸上去，飄在半空
      const want = this.surf[0].h + 2.6 - p.y;
      fy = m * (G.gravity + clamp(want * 26, -14, 30) - v.y * 7);
    }
    if (c.brake > 0 && fs < 6) {
      // 倒車
      const back = clamp((fs + 6) * 1.2, 0, 7) * c.brake * water;
      fx -= hx * back * m;
      fz -= hz * back * m;
    }

    // 靠岸緩衝（操作輔助）：只抵銷往航道外的速度
    if (this.cushion > 0 && this.near.off !== undefined) {
      const a = this.at;
      const side = Math.sign(this.near.off);
      const out = (-v.x * a.tz + v.z * a.tx) * side;
      if (out > 0) {
        fx += a.tz * side * out * this.cushion * m;
        fz -= a.tx * side * out * this.cushion * m;
      }
    }

    // 浮欄：擋住往外的速度，大部分還給前進方向，所以是順著滑過去，不會停住也不會出界
    let slide = 0;
    let rx0 = 0;
    let rz0 = 0;
    this.rail = Math.max(0, this.rail - dt);
    if (this.near.off !== undefined && this.at) {
      const a = this.at;
      const side = Math.sign(this.near.off);
      const over = Math.abs(this.near.off) - this.near.w - RAIL.lim;
      if (over > 0 && over < 14 && !hop) {
        const ox = -a.tz * side;
        const oz = a.tx * side;
        const out = v.x * ox + v.z * oz;
        const along = v.x * a.tx + v.z * a.tz;
        const dir = hx * a.tx + hz * a.tz < -0.8 ? -1 : 1; // 除非真的掉頭，否則一律帶往比賽方向
        if (out > 0) {
          if (out > 2.5 && this.rail <= 0) this.sim.emit({ type: 'rail', ski: this, power: clamp(out / 16, 0.12, 1), x: p.x + ox * 0.9, z: p.z + oz * 0.9 });
          this.rail = 0.35;
          const at = Math.abs(along);
          const keep = sp * (0.62 + 0.34 * (at / Math.max(1, sp)));
          const give = Math.max(0, keep - at) * dir * 45;
          fx += (a.tx * give - ox * out * 22) * m;
          fz += (a.tz * give - oz * out * 22) * m;
        }
        fx -= ox * Math.min(over, 1.5) * 18 * m;
        fz -= oz * Math.min(over, 1.5) * 18 * m;
        rx0 = ox;
        rz0 = oz;
        // 車頭朝外就轉回來，順著浮欄
        if (hx * ox + hz * oz > -0.06) {
          slide = clamp(wrapAngle(Math.atan2(a.tx * dir - ox * 0.12, a.tz * dir - oz * 0.12) - Math.atan2(hx, hz)) * 6, -4.6, 4.6);
          // 車頭還沒轉回來之前，油門先順著賽道推
          const go = Math.max(0, acc) * (1 - clamp((hx * a.tx + hz * a.tz) * dir, 0, 1)) * m;
          fx += a.tx * dir * go;
          fz += a.tz * dir * go;
        }
      }
    }

    // --- 轉向（steer、drift 正 = 往右）---
    const sx0 = fx;
    const sz0 = fz;
    // 核心原則：玩家打哪邊，「行進方向」當下就往哪邊彎；車頭跟著行進方向走，再加上一點側滑角。
    // 真的騰空（浪頭小跳不算）才減弱，空中仍保留一部分操控
    const fly = clamp((this.air - 0.18) / 0.3, 0, 1);
    const hold = lerp(1, 0.5, fly);
    let rateT;
    let slipT;
    if (this.drift) {
      const e = clamp(this.steer + this.drift * 0.25 * (1 - Math.abs(this.steer)), -1, 1);
      rateT = e * TUNE.yawDrift;
      slipT = this.steer * this.drift < -0.1 ? this.steer * 0.2 : this.drift * TUNE.slipHold + this.steer * TUNE.slipSteer;
    } else {
      const y = lerp(TUNE.yawSlow, TUNE.yawNormal, clamp(sp / 26, 0, 1));
      rateT = this.steer * y * clamp(0.25 + sp / 9, 0, 1) * (fs < -0.5 ? -0.7 : 1) * (this.washed > 0 ? 1.35 : 1); // 剛被漩渦轉反，方向盤靈一點，比較快轉回來
      slipT = this.steer * 0.1 * clamp(sp / 16, 0, 1);
    }
    const rk = this.#sway(dt, water * clamp(sp / 9, 0, 1)); // 地板在震：車頭左右甩，行進方向照樣聽方向盤的
    if (rk.on) {
      slipT += rk.yaw * (this.drift ? 0.55 : 1);
      fx += -hz * rk.push * m;
      fz += hx * rk.push * m;
    }
    if (ik > 0 && sp > 2) {
      // 冰面：車頭轉得比較多，行進方向晚一點點才跟上；放開方向盤還會再滑一小段。往反方向打就立刻聽話
      slipT += this.steer * ice.slip * ik * clamp(sp / 16, 0, 1) * (this.drift ? 0.5 : 1);
      const go = rateT * lerp(1, ice.turn, ik);
      if (this.arc * go < 0) this.arc = 0;
      const r = Math.abs(go) < Math.abs(this.arc) ? ice.back : ice.lag;
      this.arc = lerp(this.arc, go, 1 - Math.exp(-dt * lerp(40, r, ik)));
      rateT = this.arc;
    } else this.arc = rateT;
    // 快撞上邊線、又已經朝外超過約 40 度：不再讓車頭往外轉更多，甩過頭也只是斜斜擦過去
    if (this.near.off !== undefined && this.at && sp > 6) {
      const a = this.at;
      const side = Math.sign(rateT) || 1;
      const out = (-v.x * a.tz + v.z * a.tx) * side;
      const room = this.near.w - this.near.off * side;
      if (out > sp * 0.45 && v.x * a.tx + v.z * a.tz > -sp * 0.6) rateT *= 1 - clamp((out / sp - 0.45) / 0.25, 0, 1) * clamp((out * 1.1 - room) / 6, 0, 1);
    }
    if (sp > 2 && fs > 0) {
      // 垂直於行進方向的力：只改方向，不吃速度
      const k = (rateT * hold * ctrl * clamp(sp / 8, 0, 1) * m);
      fx += -v.z * k;
      fz += v.x * k;
    }
    // 抓水：把側滑拉回該有的角度，被浪推或被撞歪時才會站得住
    const grip = (this.drift ? TUNE.gripDrift : TUNE.gripNormal * (1 - 0.35 * clamp(this.stun, 0, 1))) * (this.slick > 0 ? 0.68 : 1) * lerp(1, ice.grip, ik) * water * (slide ? 0.06 : 1) * (1 - 0.82 * rk.loose); // 正被浮欄帶著轉時先別抓水，才不會煞停
    let dls = ls + Math.sin(slipT) * sp;
    // 抓水絕不把行進方向往玩家的反方向拉（車頭還沒擺過去的那一瞬間）
    if (dls * rateT > 0) dls *= 0.1;
    fx += hz * dls * grip * m;
    fz -= hx * dls * grip * m;
    // 已經貼著浮欄還往外打：轉向的力不再把車往外推
    const press = Math.max(0, (fx - sx0) * rx0 + (fz - sz0) * rz0);
    fx -= rx0 * press;
    fz -= rz0 * press;
    // 轉彎耗掉一點速度；甩尾省一些
    const scrub = Math.abs(rateT) * (this.drift ? 0.03 : 0.06) * lerp(1, ice.scrub, ik) * water;
    fx -= v.x * scrub * m;
    fz -= v.z * scrub * m;

    // 車頭：跟上行進方向 + 側滑角。slip 為負 = 車頭在行進方向右邊
    let yawT = -rateT * hold - (slipT + this.slip) * (sp > 4 ? 4 + 9 * rk.on : 0);
    yawT = clamp(yawT, -2.6 - 1.6 * rk.on, 2.6 + 1.6 * rk.on);
    // 貼到牆：把車頭帶離牆面、輕推出去；往外打時更快
    this.wallT = Math.max(0, this.wallT - dt);
    if (this.wallT > 0) {
      const { x: wx, z: wz } = this.wallN;
      const vn = v.x * wx + v.z * wz;
      if (vn < 2.2) {
        fx += wx * (2.2 - vn) * 9 * m;
        fz += wz * (2.2 - vn) * 9 * m;
      }
      const face = hx * wx + hz * wz; // <0 = 車頭朝牆
      if (face < 0.12) {
        const turn = Math.sign(hz * wx - hx * wz) || 1; // 往哪邊轉會離開牆（正 = 左轉）
        yawT = turn * lerp(2.4, 1, clamp((face + 0.7) / 0.8, 0, 1));
      }
    }
    if (slide) yawT = slide;
    if (down) yawT = clamp(wrapAngle(Math.atan2(this.at.tx, this.at.tz) - Math.atan2(hx, hz)) * 4, -2.4, 2.4);
    if (hop) {
      // 飛在天上：沿著弧線走，方向盤只管左右
      fx = (hop.x - v.x) * 16 * m;
      fy = (hop.y - v.y) * 16 * m;
      fz = (hop.z - v.z) * 16 * m;
      tx = ty = tz = 0;
      yawT = clamp(wrapAngle(Math.atan2(hop.x, hop.z) - Math.atan2(hx, hz)) * 5, -3, 3);
    }
    if (eddy) {
      // 被水流帶著繞圈，車頭跟著轉
      fx = (eddy.x - v.x) * 14 * m;
      fz = (eddy.z - v.z) * 14 * m;
      yawT = clamp(wrapAngle(Math.atan2(eddy.x, eddy.z) - Math.atan2(hx, hz)) * 11, -9, 9);
    }
    if (esc) yawT = clamp(wrapAngle(Math.atan2(ex0, ez0) - Math.atan2(hx, hz)) * 3, -2.4, 2.4);
    const yawAuth = eddy ? 1 : lerp(1, 0.6, fly) * ctrl;
    const { I } = this;
    let ax = 0;
    let ay = 0;
    let az = 0;
    const wy = w.x * up.x + w.y * up.y + w.z * up.z;
    const yk = (yawT - wy) * 13 * yawAuth;
    ax += up.x * yk;
    ay += up.y * yk;
    az += up.z * yk;

    // --- 扶正：貼著浪面、壓車傾斜 ---
    let ux;
    let uy;
    let uz;
    const lean = clamp(this.steer * 0.12 + this.drift * 0.16, -0.32, 0.32) * clamp(sp / 14, 0, 1) + rk.lean;
    if (water > 0) {
      ux = nx * G.upN;
      uy = ny * G.upN + 1 - G.upN;
      uz = nz * G.upN;
      // 往彎內壓（右彎 → 上方向量往右倒）
      ux += -hz * lean;
      uz += hx * lean;
      const nose = -0.05 * clamp(acc / 20, 0, 1);
      ux += hx * nose;
      uz += hz * nose;
    } else {
      // 直直往下掉的時候整台車栽頭，快到底才拉平
      const pitch = down ? clamp(-v.y * 0.045, 0, 1.25) * smooth(5, 17, p.y - this.sim.plunge.y) : clamp(-v.y * 0.018 + c.pitch * 0.35, -0.35, 0.35);
      ux = hx * pitch + -hz * lean;
      uy = 1;
      uz = hz * pitch + hx * lean;
    }
    const ul = 1 / Math.hypot(ux, uy, uz);
    ux *= ul;
    uy *= ul;
    uz *= ul;
    let ex = up.y * uz - up.z * uy;
    let ey = up.z * ux - up.x * uz;
    let ez = up.x * uy - up.y * ux;
    if (up.x * ux + up.y * uy + up.z * uz < -0.2) {
      // 幾乎倒栽：給一個固定翻正方向
      ex += fwd.x;
      ey += fwd.y;
      ez += fwd.z;
    }
    const ka = (water > 0 ? G.ka : 13) * (1 - 0.7 * clamp(this.stun, 0, 1));
    const da = water > 0 ? G.da : 4;
    ax += ex * ka - (w.x - wy * up.x) * da;
    ay += ey * ka - (w.y - wy * up.y) * da;
    az += ez * ka - (w.z - wy * up.z) * da;

    // 角加速度 → 力矩（用局部慣性）
    const al = ax * left.x + ay * left.y + az * left.z;
    const au = ax * up.x + ay * up.y + az * up.z;
    const af = ax * fwd.x + ay * fwd.y + az * fwd.z;
    tx += left.x * al * I.x + up.x * au * I.y + fwd.x * af * I.z;
    ty += left.y * al * I.x + up.y * au * I.y + fwd.y * af * I.z;
    tz += left.z * al * I.x + up.z * au * I.y + fwd.z * af * I.z;

    this.body.applyImpulse({ x: fx * dt, y: fy * dt, z: fz * dt }, true);
    this.body.applyTorqueImpulse({ x: tx * dt, y: ty * dt, z: tz * dt }, true);

    this.stun = Math.max(0, this.stun - dt * 2.4);
    if (this.held > 0 && (this.held -= dt) <= 0 && this.ghost <= 0) this.setGhost(0);
    if (this.ghost > 0) {
      this.ghost -= dt;
      if (this.ghost <= 0) this.setGhost(0);
    }
    this.topSpeed = Math.max(this.topSpeed, sp);
  }

  /** 壓到花苞彈簧。lat：離花心多遠 */
  launch(b, lat) {
    this.hop = takeOff(this.sim, this, b, lat);
    this.drift = 0;
    this.driftLevel = this.driftCharge = 0;
    this.around = null;
  }

  /** 飛行中：回傳這一刻該有的速度；著地時判定有沒有飛好 */
  #hop(dt) {
    const h = this.hop;
    if (!h) return null;
    if (this.out > 0) return (this.hop = null); // 飛到一半被打中
    if (h.t > 0.5 && (this.imm > 0 || h.t > h.B.T + 0.8)) {
      this.hop = null;
      const how = alight(this.sim, this, HOP);
      this.body.setLinvel(HOP, true);
      Object.assign(this.v, HOP);
      if (how === 'flop') this.tumble();
      else {
        this.mini = Math.max(this.mini, how === 'perfect' ? 1.4 : 0.5);
        this.sim.emit({ type: 'bloom', ski: this, how });
      }
      return null;
    }
    return glide(h, this.steer, this.p, dt, HOP);
  }

  /** 漩渦：捲住就繞著轉，轉成反方向才甩出來 */
  #swirl(dt) {
    if (!this.sim.whirls.length || !this.at) return null;
    this.washed = Math.max(0, this.washed - dt);
    if (this.keep > 0 && !this.eddy && (this.washed <= 0 || this.fwd.x * this.at.tx + this.fwd.z * this.at.tz > 0.6)) {
      this.snack = Math.max(this.snack, this.keep); // 車頭轉回來了，剩下的氮氣還給你
      this.keep = 0;
    }
    if (!this.eddy) {
      this.eddy = this.sim.racing && this.out <= 0 ? caught(this.sim, this) : null;
      if (!this.eddy) {
        if (this.washed <= 0 && !this.airborne && this.big <= 0 && current(this.sim, this.p, EDDY)) {
          this.body.applyImpulse({ x: EDDY.x * this.m * dt, y: 0, z: EDDY.z * this.m * dt }, true);
        }
        return null;
      }
      this.drift = 0;
      this.driftLevel = this.driftCharge = 0;
      this.keep = this.snack;
      this.snack = this.mini = 0;
      this.eddy.w.t = this.sim.t;
      this.sim.emit({ type: 'whirl', ski: this, w: this.eddy.w });
    }
    if (this.out > 0) return (this.eddy = null);
    if (carry(this.eddy, this.p, this.at, dt, HOP)) {
      this.eddy = null;
      wash(this);
      this.wrong = 1;
      this.sim.emit({ type: 'washed', ski: this });
      return null;
    }
    return HOP;
  }

  /** 沒飛好：整台車翻滾著彈回路上 */
  tumble(why) {
    this.out = this.outT = 1.75;
    this.outKind = 'tumble';
    this.drift = 0;
    this.driftLevel = this.driftCharge = 0;
    this.sim.emit({ type: 'tumble', ski: this, why });
  }

  /** 大怪物拍了地板：往 e 那邊甩（1 右、-1 左），push 是車身被推開多少（0～1） */
  rock(e, push) {
    if (this.finished || this.ghost > 0 || this.out > 0) return;
    this.rocked = ROCK;
    this.rockE = e;
    this.rockP = push;
  }

  /** 這一瞬間晃到哪裡：甩尾的角度、往旁邊推的力、車身的傾斜。兩秒左右慢慢停 */
  #sway(dt, hold) {
    const o = SWAY;
    o.on = o.yaw = o.push = o.lean = o.loose = 0;
    if (!(this.rocked > 0)) return o;
    this.rocked = Math.max(0, this.rocked - dt);
    const t = ROCK - this.rocked;
    const k = Math.exp(-t * 1.2) * smooth(0, 0.5, this.rocked) * hold;
    o.on = smooth(0, 0.25, this.rocked) * hold;
    o.yaw = -this.rockE * 0.62 * Math.sin(t * 8.4) * k;
    o.push = t < 0.42 ? this.rockE * this.rockP * 24 * Math.sin((Math.PI * t) / 0.42) * hold : 0;
    o.loose = this.rockP > 0 ? smooth(0.62, 0.36, t) * hold : 0; // 輪胎離地的那一下抓不住路面，才真的會滑出去
    o.lean = this.rockE * 0.34 * Math.sin(t * 15) * k;
    return o;
  }

  /** 被魔王的火球炸到：整台車往上飛，在空中翻兩圈再落地 */
  blast(b) {
    if (this.finished || this.ghost > 0 || this.safe > 0 || this.out > 0 || this.big > 0) return false;
    if (this.shield > 0) {
      this.sim.store.block(this, 'fire', null);
      return false;
    }
    const a = this.sim.track.at(this.s, 0, {});
    // 往兩旁推開一點點，不會直直落回火裡；速度留一半，馬上就能追
    const side = clamp(((this.near.off ?? 0) - b.off) * 0.9, -2.4, 2.4);
    const go = Math.max(7, (this.v.x * a.tx + this.v.z * a.tz) * 0.5);
    this.body.setLinvel({ x: a.tx * go - a.tz * side, y: 13.5, z: a.tz * go + a.tx * side }, true);
    this.tumble('fire');
    this.safe = this.out + 2.5;
    return true;
  }

  /** 斷崖：車子離開路面就開始直直往下掉，著地時被水流推出去 */
  #plunge(dt) {
    const P = this.sim.plunge;
    if (!P || !this.at) return false;
    const x = this.s - P.s;
    if (this.fall > 0) {
      this.fall += dt;
      if (this.p.y < P.y + 2.2 || x < -2 || x > 60) {
        this.fall = 0;
        if (x > 0 && x < 60) {
          this.surge = 0.9;
          this.mini = Math.max(this.mini, 1.1);
          this.sim.emit({ type: 'plunged', ski: this });
        }
      }
    } else if (x > 0.4 && x < 26 && this.p.y > P.y + 14) {
      this.fall = dt;
      this.drift = 0;
      this.driftLevel = this.driftCharge = 0;
      if (this.out > 0 && this.outKind === 'bubble') this.out = 1e-3; // 飛碟沒抓好，掉下去了
      this.sim.emit({ type: 'plunge', ski: this });
    }
    return this.fall > 0;
  }

  /** 道具賽：各種效果的倒數與推力 */
  #effects(dt, acc, c) {
    for (const k of ['shield', 'big', 'magnet', 'dizzy', 'slick', 'safe', 'tug', 'aimed']) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    this.pushX = this.pushZ = 0;
    if (this.out > 0) {
      this.out -= dt;
      if (this.out <= 0) {
        this.out = 0;
        this.mini = Math.max(this.mini, this.outKind === 'snow' ? 2.6 : 0.8); // 醒來推一把，不會一直落後；冰塊停得最久，裂開時衝得也最久
        this.sim.emit({ type: 'wake', ski: this });
      }
      return 0;
    }
    // 衝刺類的力道：落後越多越強，放掉油門就收
    const rush = (0.3 + 0.7 * clamp(c.throttle, 0, 1)) * (1 + 0.3 * this.behind);
    if (this.big > 0) acc = Math.max(acc, TUNE.thrust * 1.32 * rush);
    if (this.tug > 0) acc *= 0.62;
    const o = this.pull;
    if (this.magnet > 0 && o && !this.push) {
      const dx = o.p.x - this.p.x;
      const dz = o.p.z - this.p.z;
      const d = Math.hypot(dx, dz) || 1;
      acc = Math.max(acc, TUNE.nitroThrust * 0.98 * rush);
      // 靠近了才借一點點側向的力，方向盤還是玩家的
      const k = d < 5 || d > 60 ? 0 : 3.2 * this.m;
      this.pushX = (dx / d) * k;
      this.pushZ = (dz / d) * k;
    }
    return acc;
  }

  /** 這次甩尾的氮氣結清。只加到一半就放開的，照比例休息 */
  #driftDone() {
    if (this.driftGot < TUNE.driftGain) this.driftWait = Math.max(this.driftWait, (TUNE.driftRest * this.driftGot) / TUNE.driftGain);
    this.driftGot = 0;
  }

  addNitro(n) {
    if (this.remote) return;
    this.nitro += n;
    this.#can();
  }

  #can() {
    // 道具賽最多存一格氮氣，另一格留給道具
    const room = this.items.length < SLOTS && !(this.sim.items && this.items.some((i) => i.id === 'snack'));
    if (this.nitro >= TUNE.nitroMax && room) {
      this.nitro -= TUNE.nitroMax;
      this.sim.store.give(this, 'snack');
      this.sim.emit({ type: 'can', ski: this });
    }
    this.nitro = clamp(this.nitro, 0, TUNE.nitroMax);
  }

  /** 賽道進度、卡住與翻覆偵測 */
  trackStep(dt) {
    const tr = this.sim.track;
    const { p } = this;
    const n = tr.nearest(p.x, p.z, this.s, 60, this.near);
    let ds = n.s - this.s;
    if (ds > tr.length / 2) ds -= tr.length;
    if (ds < -tr.length / 2) ds += tr.length;
    // 切過彎道內側時最近點會一次跳幾十公尺，這是正常的，進度要跟上
    this.s = n.s;
    this.dist += ds;
    if (this.remote) {
      // 進度以牠自己那台裝置算的為準
      const r = this.remote;
      const d = r.dist + r.pace * Math.min(r.age, 0.45);
      if (Math.abs(this.dist - d) > 15) {
        this.dist = d;
        this.s = ((d % tr.length) + tr.length) % tr.length;
      } else this.dist = lerp(this.dist, d, 0.1);
      this.maxDist = Math.max(this.maxDist, this.dist);
      this.lap = r.lap;
      tr.at(this.s, 0, (this.at ??= {}));
      return;
    }
    this.#resync(tr, n, dt);
    this.maxDist = Math.max(this.maxDist, this.dist);
    const a = tr.at(this.s, 0, this.at ?? (this.at = {}));
    const along = this.fwd.x * a.tx + this.fwd.z * a.tz;
    this.wrong = along < -0.3 && this.speed > 5 ? this.wrong + dt : 0;
    // 擱淺：水深不足
    const ground = this.sim.sea.heightAt(p.x, p.z);
    this.beach = this.imm < 0.1 && p.y < ground + 1.2 && ground > -0.6 ? this.beach + dt : 0;
    this.off = n.dist > n.w + 14 ? this.off + dt : 0; // 有浮欄擋著，只有異常時才會發生
    this.flip = this.up.y < 0.15 ? this.flip + dt : 0;
    const trying = this.controls.throttle > 0.3;
    // 看有沒有真的離開原地：卡在岩柱縫裡晃動也算卡住
    const an = (this.anchor ??= { x: p.x, z: p.z });
    if (!trying || !this.sim.racing || this.out > 0 || Math.hypot(p.x - an.x, p.z - an.z) > 4) {
      an.x = p.x;
      an.z = p.z;
      this.stuck = 0;
    } else this.stuck += dt;
    const why = this.off > 1 ? 'off' : this.flip > 1.4 ? 'flip' : this.stuck > 2.8 ? 'stuck' : this.beach > 1.6 || p.y < this.sim.floor(p.x, p.z, this.s) ? 'beach' : '';
    if (why) this.respawn(why);
  }

  /** 只看前後 60 公尺會跟丟：人明明在航道上，進度卻留在舊地方。跟丟時改用全賽道重新對位 */
  #resync(tr, n, dt) {
    if (n.dist < n.w + 4) {
      this.lost = 0;
      return;
    }
    if ((this.lost += dt) < 0.25) return;
    this.lost = 0;
    const g = tr.nearest(this.p.x, this.p.z, -1, 0, (this.wide ??= {}));
    if (g.dist > g.w + 4 || g.dist > n.dist - 4) return;
    if (this.sim.map.helix && Math.abs(tr.at(g.s, g.off, {}).y - this.p.y) > 6) return; // 螺旋坡：平面上最近的可能是別層
    let ds = g.s - this.s;
    if (ds > tr.length / 2) ds -= tr.length;
    if (ds < -tr.length / 2) ds += tr.length;
    this.s = g.s;
    this.dist += ds;
    Object.assign(n, g);
  }

  respawn(why = 'ask') {
    const tr = this.sim.track;
    const a = tr.at(this.s + 4, 0, {});
    this.reset(a.x, a.z, a.yaw, 20, (this.s + 4) % tr.length);
    this.mini = 1.2; // 送回時帶著速度再推一把，不讓你白白落後
    this.setGhost(2);
    this.respawns++;
    this.sim.emit({ type: 'respawn', ski: this, why });
  }

  /** 與賽道方向的夾角（弧度） */
  headingError() {
    const a = this.sim.track.at(this.s, 0, {});
    return wrapAngle(a.yaw - Math.atan2(this.fwd.x, this.fwd.z));
  }
}
