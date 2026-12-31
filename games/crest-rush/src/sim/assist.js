// 操作輔助：鍵盤轉向漸進、把車頭輕輕帶回航道。獨立成檔，遊戲與 tools/rookie.mjs 共用。
import { clamp, wrapAngle } from './world.js';

/** 鍵盤是開關式的，做成漸進；反打時回正較快 */
export function keySteer(st, k, dt) {
  const rate = k === 0 ? 9 : Math.sign(k) !== Math.sign(st.v) ? 11 : 5.2;
  st.v += clamp(k - st.v, -rate * dt, rate * dt);
  return st.v;
}

// 平常介入比例 base；預測快出界時拉到 guard
export const ASSIST = { easy: [0.1, 0.9], normal: [0.06, 0.78], hard: [0.03, 0.5], trial: [0.05, 0.6] };
const A = {};
const B = {};

/** 改寫 p.controls.steer：玩家的輸入與「留在航道的理想方向」混合 */
export function assist(p, tr, level = 'normal') {
  const n = p.near;
  if (n.off === undefined || p.airborne) return;
  const c = p.controls;
  const v = p.speed;
  const lane = clamp(n.off, -0.5 * n.w, 0.5 * n.w);
  tr.at(p.s + 6 + v * 0.62, lane, A);
  const course = v > 6 ? Math.atan2(p.v.x, p.v.z) : Math.atan2(p.fwd.x, p.fwd.z);
  const err = wrapAngle(Math.atan2(A.x - p.p.x, A.z - p.p.z) - course);
  if (Math.abs(err) > 1.6) return;
  // 0.7 秒後會在哪裡？
  tr.at(p.s + v * 0.7, 0, B);
  const px = p.p.x + p.v.x * 0.7 - B.x;
  const pz = p.p.z + p.v.z * 0.7 - B.z;
  const off = -px * B.tz + pz * B.tx;
  const danger = clamp((Math.abs(off) / B.w - 0.55) / 0.4, 0, 1);
  const ideal = clamp(-err * 2.4 + p.w.y * 0.16, -1, 1);
  const [base, guard] = ASSIST[level] ?? ASSIST.normal;
  let k = base + (guard - base) * danger;
  // 玩家已經打得比理想更多、方向也對，就不干涉
  if (danger > 0 && Math.sign(c.steer) === Math.sign(ideal) && Math.abs(c.steer) > Math.abs(ideal)) k = base;
  if (c.drift || p.drift) k *= 0.35;
  // 超過 1.2 秒都沒轉向，視為放手：輔助退場，不會自己開完全程
  p.idle = Math.abs(c.steer) > 0.08 ? 0 : (p.idle ?? 0) + 1 / 60;
  if (p.idle > 1.2) k *= 0.25;
  c.steer = clamp(c.steer + (ideal - c.steer) * k, -1, 1);
}
