// 海上漩渦：靠近時水流會輕輕帶著車子轉；被捲進中間就繞著漩渦打轉，轉成反方向才被甩出來。
// 看得到、也繞得開。被甩出來之後要自己把車頭轉回去，幾秒內不會再被捲第二次。
import { clamp, lerp } from './world.js';

/** at 賽道比例、off 右偏幾公尺、r 半徑、e 往哪邊轉 */
export const POOLS = [
  { at: 0.1294, off: -2.5, r: 4, e: 1 },
  { at: 0.2158, off: 3.8, r: 3.5, e: -1 },
  { at: 0.4978, off: 4.5, r: 4.1, e: 1 },
  { at: 0.537, off: -6, r: 4.1, e: -1 },
  { at: 0.7171, off: 6, r: 3.8, e: 1 },
  { at: 0.7367, off: -4.5, r: 3.8, e: -1 },
  { at: 0.7995, off: -3, r: 3.8, e: 1 },
];
export const DIP = 1.4; // 中間凹下去幾公尺
const EYE = 0.62; // 進到半徑的幾成就被捲住
const ORBIT = 0.5; // 被捲住之後繞著半徑的幾成轉
const SAFE = 4.5; // 甩出來之後幾秒內不會再被捲

export const pools = (track) => POOLS.map((w, id) => {
  const s = w.at * track.length;
  const a = track.at(s, w.off, {});
  return { ...w, id, s, x: a.x, z: a.z, tx: a.tx, tz: a.tz, t: -99 };
});

/** 旁邊的水流：把車子順著轉的方向帶、再往中間吸一點點 */
export function current(sim, p, out) {
  out.x = out.z = 0;
  for (const w of sim.whirls) {
    const dx = p.x - w.x;
    const dz = p.z - w.z;
    const d = Math.hypot(dx, dz);
    if (d > w.r * 1.35 || d < 0.3) continue;
    const k = 1 - d / (w.r * 1.35);
    out.x = ((w.e * dz) / d) * 3 * k - (dx / d) * 1.6 * k;
    out.z = ((-w.e * dx) / d) * 3 * k - (dz / d) * 1.6 * k;
    return w;
  }
  return null;
}

/** 有沒有被捲住。飛過去的、變成巨大飯糰的、剛甩出來的不算 */
export function caught(sim, ski) {
  if (!sim.whirls.length || ski.washed > 0 || ski.big > 0 || ski.ghost > 0 || ski.finished) return null;
  const { p } = ski;
  for (const w of sim.whirls) {
    const dx = p.x - w.x;
    const dz = p.z - w.z;
    if (dx * dx + dz * dz > (w.r * EYE) ** 2 || p.y - sim.waves.height(p.x, p.z, sim.t) > 1.5) continue;
    return { w, t: 0, v: clamp(ski.speed, 9, 17) };
  }
  return null;
}

/** 正在打轉：out 是這一刻該有的速度。轉到朝著反方向就回傳 true */
export function carry(h, p, at, dt, out) {
  const { w } = h;
  h.t += dt;
  const dx = p.x - w.x;
  const dz = p.z - w.z;
  const d = Math.max(0.2, Math.hypot(dx, dz));
  const v = lerp(h.v, 9.5, clamp(h.t / 0.45, 0, 1)); // 圈子小，慢一點轉才看得清楚
  const inn = clamp((w.r * ORBIT - d) * 4, -9, 9);
  const tx = (w.e * dz) / d;
  const tz = (-w.e * dx) / d;
  out.x = tx * v + (dx / d) * inn;
  out.z = tz * v + (dz / d) * inn;
  const along = tx * at.tx + tz * at.tz;
  return (h.t > 0.55 && along < -0.9) || h.t > 2;
}

export const wash = (ski) => {
  ski.washed = SAFE;
};
