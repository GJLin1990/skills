// 操作輔助。鐵則：玩家正在打方向時，永遠不反打、不減量。遊戲與 tools/rookie.mjs、tools/feel.mjs 共用。
import { clamp, lerp, wrapAngle } from './world.js';

/** 鍵盤是開關式的：一按就先給 45% 立刻有反應，按住再漸進到底，輕點可以微調；放開很快回正 */
export function keySteer(st, k, dt) {
  if (k && Math.sign(st.v) !== k) st.v = 0.45 * k;
  const rate = k === 0 ? 12 : 2.6;
  st.v += clamp(k - st.v, -rate * dt, rate * dt);
  return st.v;
}

/**
 * 手機圓形搖桿：前推＝油門，左右＝轉向，後拉＝煞車再倒車。
 * 左右 46 px 到底，甩尾時好控制角度，滑過頭時中心跟著手指，往回滑一小段就立刻換邊。
 * 拇指按久了會慢慢往下滑：推過一次油門以後，只要手指還在、沒有用力往後拉，油門就一直踩著，
 * 中心也慢慢跟下來，不會玩一玩車子自己變慢、甚至變成煞車。要停就後拉或放手。
 */
export class TouchStick {
  constructor(r = 46) {
    this.r = r;
    this.up();
  }

  up() {
    Object.assign(this, { x: 0, y: 0, x0: 0, y0: 0, dx: 0, dy: 0, steer: 0, gas: 0, back: 0, go: false });
  }

  /** hx、hy：搖桿原本的中心。按在搖桿上就依位置立刻反應，按在遠處則搖桿移到手指下 */
  down(x, y, hx = x, hy = y) {
    const on = Math.hypot(x - hx, y - hy) < 92;
    this.x0 = on ? hx : x;
    this.y0 = on ? hy : y;
    this.move(x, y);
  }

  move(x, y) {
    const { r } = this;
    this.x = x;
    this.y = y;
    let dx = x - this.x0;
    let dy = y - this.y0;
    if (Math.abs(dx) > r) this.x0 += dx - Math.sign(dx) * r;
    if (Math.abs(dy) > r * 1.6) this.y0 += dy - Math.sign(dy) * r * 1.6;
    dx = clamp(dx, -r, r);
    dy = clamp(dy, -r, r);
    this.dx = dx;
    this.dy = dy;
    const a = Math.abs(dx);
    this.steer = a < 3 ? 0 : Math.sign(dx) * Math.min(1, (a - 3) / (r - 3)) ** 0.8;
    const f = -dy / r; // 前推為正
    const go = this.go && this.live;
    const back = f < -0.42 && -f > (go ? 0.75 : 0.5) * Math.abs(this.steer);
    this.back = back ? clamp(0.3 + (-f - 0.42) / 0.4, 0, 1) : 0;
    // 只往旁邊推也會前進，水上摩托沒有推力就轉不動
    this.gas = !back && (go || f >= 0.2 || Math.abs(this.steer) > 0.15) ? 1 : 0;
    this.go = this.gas > 0;
  }

  /** 每一步叫一次。live：正在比賽（倒數的時候推了又放回中間，要能重新抓起步） */
  tick(dt, live) {
    this.live = live;
    // 慢慢跟：只吃掉不知不覺的下滑，真的往後拉一定比它快。中心就在拇指下面，滑到螢幕最底下也還有空間拉
    if (live && this.go && this.y0 < this.y) this.y0 = Math.min(this.y, this.y0 + 15 * dt);
    this.move(this.x, this.y);
  }
}

/**
 * 手機煞車鍵：直線按是煞車；轉彎時按就甩尾入彎，會慢一點、但彎得更緊。
 * 停住就好，倒車交給搖桿後拉。
 */
export function brakePedal(c, p) {
  // 甩尾擦到浮欄時不要突然變成真煞車，否則會停在邊上
  if (p && (p.drift || (Math.abs(c.steer) > 0.3 && (p.fspeed > 12.5 || (p.rail > 0 && p.speed > 7))))) {
    c.drift = true;
    c.throttle = 1;
    c.brake = 0.07;
  } else {
    c.throttle = 0;
    c.brake = !p || p.fspeed > 0.6 ? 1 : 0;
  }
}

// [放手時順著航道的最大舵量, 同方向補舵比例, 靠岸緩衝]
export const ASSIST = { easy: [0.32, 0.6, 3.4], normal: [0.2, 0.4, 2.4], hard: [0, 0.15, 1], trial: [0, 0.2, 1.2] };
const A = {};
const B = {};

export function assist(p, tr, level = 'normal') {
  p.cushion = 0;
  const n = p.near;
  if (n.off === undefined) return;
  const c = p.controls;
  const v = p.speed;
  const [free, boost, cushion] = ASSIST[level] ?? ASSIST.normal;
  // 0.8 秒後會在航道的哪個位置（正值在右）
  tr.at(p.s + v * 0.8, 0, B);
  const px = p.p.x + p.v.x * 0.8 - B.x;
  const pz = p.p.z + p.v.z * 0.8 - B.z;
  const off = -px * B.tz + pz * B.tx;
  const danger = clamp((Math.abs(off) / B.w - 0.7) / 0.35, 0, 1);
  // 靠岸緩衝：只減緩「往外漂」的速度，不碰車頭方向
  // 連續超過 1.2 秒沒轉方向就視為放手，輔助退場，不會自己開完全程
  p.idle = Math.abs(c.steer) > 0.05 ? 0 : (p.idle ?? 0) + 1 / 60;
  const awake = 1 - clamp((p.idle - 1.2) / 0.6, 0, 1);
  p.cushion = cushion * awake * clamp((Math.abs(n.off) / n.w - 0.72) / 0.3, 0, 1);
  if (danger <= 0 || p.airborne || c.drift || p.drift) return;
  tr.at(p.s + 5 + v * 0.55, 0, A);
  const course = v > 6 ? Math.atan2(p.v.x, p.v.z) : Math.atan2(p.fwd.x, p.fwd.z);
  const ideal = clamp(-wrapAngle(A.yaw - course) * 2.2 - Math.sign(off) * 0.25 * danger, -1, 1);
  // 頂在牆邊幾乎停住時多幫一點，讓車頭離開牆面
  const help = free > 0 ? lerp(0.7, free * awake, clamp(v / 13, 0, 1)) : 0;
  if (Math.abs(c.steer) < 0.05) c.steer = clamp(ideal, -help, help) * danger;
  else if (Math.sign(c.steer) === Math.sign(ideal) && Math.abs(ideal) > Math.abs(c.steer)) c.steer += (ideal - c.steer) * boost * danger;
}
