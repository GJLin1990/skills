// 操作輔助。鐵則：玩家正在打方向時，永遠不反打、不減量。遊戲與 tools/rookie.mjs、tools/feel.mjs 共用。
import { clamp, lerp, wrapAngle } from './world.js';

/** 鍵盤是開關式的：一按就先給 45% 立刻有反應，按住再漸進到底，輕點可以微調；放開很快回正 */
export function keySteer(st, k, dt) {
  if (k && Math.sign(st.v) !== k) st.v = 0.45 * k;
  const rate = k === 0 ? 12 : 2.6;
  st.v += clamp(k - st.v, -rate * dt, rate * dt);
  return st.v;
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
  p.cushion = cushion * clamp((Math.abs(n.off) / n.w - 0.72) / 0.3, 0, 1);
  if (danger <= 0 || p.airborne || c.drift || p.drift) return;
  tr.at(p.s + 5 + v * 0.55, 0, A);
  const course = v > 6 ? Math.atan2(p.v.x, p.v.z) : Math.atan2(p.fwd.x, p.fwd.z);
  const ideal = clamp(-wrapAngle(A.yaw - course) * 2.2 - Math.sign(off) * 0.25 * danger, -1, 1);
  // 頂在牆邊幾乎停住時多幫一點，讓車頭離開牆面
  const help = free > 0 ? lerp(0.7, free, clamp(v / 13, 0, 1)) : 0;
  if (Math.abs(c.steer) < 0.05) c.steer = clamp(ideal, -help, help) * danger;
  else if (Math.sign(c.steer) === Math.sign(ideal) && Math.abs(ideal) > Math.abs(c.steer)) c.steer += (ideal - c.steer) * boost * danger;
}
