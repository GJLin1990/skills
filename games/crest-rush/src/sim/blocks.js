// 賽道上的障礙：擋路的大東西、水窪、慢慢橫越馬路的東西。
// 鐵則：遠遠就看得到、旁邊一定留得下兩台車、撞到只是彈開變慢，絕不會卡住。

import { mulberry } from './world.js';

/** 橫向位置隨時間來回；慢進慢出，看得出它要往哪邊走 */
export const sway = (b, t) => b.off + b.amp * Math.sin((t / b.T) * Math.PI * 2 + b.ph);

const SOLID = 1.4; // 半徑
const MOVER = 1.25;

/**
 * 把地圖裡寫好的花樣排進賽道：盡量平均，但避開彎心、跳台落點、加速帶、補給和拱門。
 * wood(s)：這裡是橋面，不會有泥巴
 * 花樣：one 一個　mid 靠中間　pair 前後兩個　zig 前後三個　mud 水窪　cross 橫越的東西
 * rnd：橫的位置整條路隨便放，連花樣的順序、前後也會洗牌，同一個種子排出來一定一樣
 */
export function layout(track, names, busy, wood, rnd, even) {
  // 洗牌洗到位置不夠排的時候會少掉幾組，多洗幾次挑排得最滿的
  let best = [];
  for (let t = 0; t < 10; t++) {
    const one = deal(track, names, busy, wood, mulberry((rnd() * 1e9) | 0), even);
    if (one.groups > (best.groups ?? -1)) best = one;
    if (one.groups === names.length) break;
  }
  return best;
}

function deal(track, names, busy, wood, rnd, { space = 42, calm = [] } = {}) {
  const list = [...names];
  for (let i = list.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [list[i], list[j]] = [list[j], list[i]]; }
  const L = track.length;
  const out = [];
  const free = (s, before, after) => busy.every(([b, a0, a1]) => {
    let d = s - b;
    if (d > L / 2) d -= L;
    if (d < -L / 2) d += L;
    return d > a1 + before || d < -(a0 + after);
  });
  /** 前面 45 公尺到通過後 12 公尺最彎的地方 */
  const bend = (s) => {
    let k = 0;
    for (let d = -45; d <= 12; d += 4) k = Math.max(k, Math.abs(track.k[track.idx(Math.round((s + d) / track.step))]) * (d < -28 ? 0.6 : 1));
    return k;
  };
  out.groups = 0;
  const from = 105;
  const to = L - 45;
  let last = from - space - 8;
  // 不放障礙的路段先扣掉，剩下的路平均分，才不會全擠在那幾段的前後
  const gone = calm.reduce((n, [a, b]) => n + (b - a) * L, 0);
  const open = (d) => { let s = from + d; for (const [a, b] of calm) if (s > a * L) s += (b - a) * L; return s; };
  list.forEach((name, i) => {
    let kind = name;
    const want = open(((i + 0.5 + (rnd() - 0.5) * 0.7) / list.length) * (to - from - gone));
    let tail = 0;
    const find = () => {
      let best = null;
      for (let d = 0; d < 90; d += 3)
        for (const s of d ? [want + d, want - d] : [want]) {
          if (s < last + space || s + tail > to || !free(s, 9, tail + 9)) continue;
          const k = Math.max(bend(s), tail ? bend(s + tail) : 0);
          if (kind === 'mud' ? wood(s) : k > 0.021) continue;
          const cost = d * 0.02 + Math.max(0, k - 0.012) * 420;
          if (!best || cost < best.cost) best = { s, cost };
        }
      return best;
    };
    if (kind === 'zig') tail = 30;
    if (kind === 'pair') tail = 11;
    let best = find();
    if (!best && tail) {
      // 排不下一整組就改放一個
      kind = 'one';
      tail = 0;
      best = find();
    }
    if (!best) return;
    const { s } = best;
    last = s + tail;
    out.groups++;
    const { w } = track.at(s, 0, {});
    const put = (o) => out.push({ id: out.length, look: 0, ...o });
    const solid = (at, off) => put({ kind: 'solid', s: at, off, r: SOLID, look: rnd() < 0.5 ? 0 : 1 });
    const any = (k = 1) => (rnd() * 2 - 1) * (w - 1.7) * k;
    /** 換一條線：跟前一個至少錯開一台車 */
    const other = (o) => { let n = any(); for (let t = 0; t < 12 && Math.abs(n - o) < 3; t++) n = any(); return n; };
    if (kind === 'one') solid(s, any());
    if (kind === 'mid') solid(s, any(0.35));
    if (kind === 'pair') { const o = any(); solid(s, o); solid(s + tail, other(o)); }
    if (kind === 'zig') {
      let o = any();
      solid(s, o);
      for (const d of [15, 30]) solid(s + d, (o = other(o)));
    }
    if (kind === 'mud') { const m = w * (0.36 + 0.1 * rnd()); put({ kind: 'mud', s, off: (rnd() * 2 - 1) * (w - m - 0.2), w: m, l: 4.2, look: i }); }
    if (kind === 'cross') put({ kind: 'cross', s, off: 0, r: MOVER, amp: w - 3.95, T: 7.4, ph: rnd() * 6.28 });
  });
  for (const o of out) {
    const a = track.at(o.s, o.off, {});
    Object.assign(o, { x: a.x, y: a.y, z: a.z, yaw: a.yaw, t: -99 });
  }
  return out;
}

/** 水窪是橢圓形的 */
export const inMud = (m, ds, off) => (ds / m.l) ** 2 + ((off - m.off) / m.w) ** 2 < 1;

