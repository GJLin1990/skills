// 花苞彈簧：壓過去整朵花彈開，把車子高高拋過整個彎道。
// 壓到正中間就筆直飛；壓偏了會往旁邊歪，要在空中自己修回來。落地時還在路上就漂亮著地，飛出路外就摔車。
import { clamp } from './world.js';

const STEER = 11; // 空中左右移動的力道（公尺／秒²）
const EASE = 1.5; // 放開方向後多快停住
const KICK = 4.7; // 每壓偏一公尺，落點歪幾公尺
export const PETAL = 2.6; // 花圈的半徑：落在裡面算完美

/** 一整組花苞：三朵並排，把整條路蓋滿 */
export function plant(track, spec, gravity) {
  const L = track.length;
  const s0 = spec.at * L;
  const s1 = spec.to * L;
  const T = spec.time;
  const goal = track.at(s1, 0, {});
  const list = spec.offs.map((off, id) => {
    const a = track.at(s0, off, {});
    return { id, s: s0, off, x: a.x, y: a.y, z: a.z, yaw: a.yaw, tx: a.tx, tz: a.tz, r: spec.r, t: -99 };
  });
  return { list, s0, s1, T, gravity, goal };
}

/** 從 (x, y, z) 起飛，落在 s1、離中線 off 的地方。水平是一條滑順的弧線，兩端都順著路 */
export function arc(track, B, x, y, z, off) {
  const a = track.at(B.s0, 0, {});
  const b = track.at(B.s1, off, {});
  const d = Math.hypot(b.x - x, b.z - z);
  const c = [(b.x - x) / d, (b.z - z) / d];
  // 花苞本來就朝著落點長，起飛方向是路和落點的中間
  let ux = a.tx + c[0];
  let uz = a.tz + c[1];
  const ul = Math.hypot(ux, uz);
  ux /= ul;
  uz /= ul;
  return { x, y, z, ax: ux * d, az: uz * d, bx: b.x, by: b.y, bz: b.z, cx: b.tx * d, cz: b.tz * d, vy: (B.gravity * B.T) / 2 + (b.y - y) / B.T };
}

/** 弧線上 f（0～1）的位置和方向 */
export function along(H, f, out = {}) {
  const g = f * f;
  const h = g * f;
  const [p0, m0, p1, m1] = [2 * h - 3 * g + 1, h - 2 * g + f, -2 * h + 3 * g, h - g];
  const [q0, n0, q1, n1] = [6 * g - 6 * f, 3 * g - 4 * f + 1, -6 * g + 6 * f, 3 * g - 2 * f];
  out.x = H.x * p0 + H.ax * m0 + H.bx * p1 + H.cx * m1;
  out.z = H.z * p0 + H.az * m0 + H.bz * p1 + H.cz * m1;
  const dx = H.x * q0 + H.ax * n0 + H.bx * q1 + H.cx * n1;
  const dz = H.z * q0 + H.az * n0 + H.bz * q1 + H.cz * n1;
  const l = Math.hypot(dx, dz) || 1;
  out.tx = dx / l;
  out.tz = dz / l;
  return out;
}

/** 壓到第 b 朵、偏離花心 lat 公尺時起飛 */
export function takeOff(sim, ski, b, lat) {
  const B = sim.buds;
  const kick = Math.sign(lat) * Math.max(0, Math.abs(lat) - 0.6) * KICK;
  const { p } = ski;
  const base = b.off * 0.5;
  return { t: 0, B, H: arc(sim.track, B, p.x, p.y, p.z, base), base, o: 0, v: kick * 0.9, lean: kick, id: b.id };
}

const P0 = {};
const P1 = {};
const FAR = 17; // 離路中線最多飄多遠
/** 飛行中的一小步：回傳這一刻該有的速度 */
export function glide(h, steer, p, dt, out) {
  const { B, H } = h;
  // 花苞把車彈歪的那股力，一開始就給完；之後全靠方向盤
  h.v += (steer * STEER - h.v * EASE + h.lean * EASE * 0.62) * dt;
  h.v = clamp(h.v, -13, 13);
  const far = h.base + h.o;
  if (Math.abs(far) > FAR && far * h.v > 0) h.v *= Math.exp(-dt * 5); // 再怎麼亂飛也不會飛到海裡去
  const at = (t, o, q) => {
    along(H, Math.min(1, t / B.T), q);
    const over = Math.max(0, t - B.T); // 超過預定時間還沒落地，就沿著路繼續飛
    q.x += -q.tz * o + q.tx * over * 30;
    q.z += q.tx * o + q.tz * over * 30;
    return q;
  };
  at(h.t, h.o, P0);
  h.t += dt;
  h.o += h.v * dt;
  at(h.t, h.o, P1);
  out.x = (P1.x - P0.x) / dt + (P0.x - p.x) * 5;
  out.z = (P1.z - P0.z) / dt + (P0.z - p.z) * 5;
  out.y = H.vy - B.gravity * h.t;
  return out;
}

/** 照現在這樣飛下去會落在哪裡：離中線幾公尺（給畫面上的光圈和電腦車用） */
export function landing(h) {
  const left = Math.max(0, h.B.T - h.t);
  const k = (1 - Math.exp(-EASE * left)) / EASE;
  const drift = h.lean * 0.62; // 沒有打方向盤時最後會停在的速度
  return h.base + h.o + drift * left + (h.v - drift) * k;
}

/** 著地：在路上就順著路衝出去，在路外就摔車，翻滾著彈回路上 */
export function alight(sim, ski, out) {
  const { off = 0, w = 7 } = ski.near;
  const G = sim.ground.gravity;
  const a = sim.track.at(ski.s, 0, {});
  if (Math.abs(off) <= w + 0.3) {
    const sp = Math.max(24, Math.hypot(ski.v.x, ski.v.z));
    out.x = a.tx * sp;
    out.z = a.tz * sp;
    out.y = 0;
    return Math.abs(off) < PETAL ? 'perfect' : 'good';
  }
  const T = 0.95;
  const b = sim.track.at(ski.s + 9, Math.sign(off) * (w - 2.6), {});
  out.x = (b.x - ski.p.x) / T;
  out.z = (b.z - ski.p.z) / T;
  out.y = (G * T) / 2 + (b.y - ski.p.y + 0.3) / T;
  return 'flop';
}
