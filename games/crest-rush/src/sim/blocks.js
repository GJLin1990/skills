// 賽道上的障礙：擋路的大東西、水窪、慢慢橫越馬路的東西。
// 鐵則：遠遠就看得到、旁邊一定留得下兩台車、撞到只是彈開變慢，絕不會卡住。

/** 橫向位置隨時間來回；慢進慢出，看得出它要往哪邊走 */
export const sway = (b, t) => b.off + b.amp * Math.sin((t / b.T) * Math.PI * 2 + b.ph);

const SOLID = 1.4; // 半徑
const MOVER = 1.25;

/**
 * 把地圖裡寫好的花樣排進賽道：盡量平均，但避開彎心、跳台落點、加速帶、補給和拱門。
 * wood(s)：這裡是橋面，不會有泥巴
 * 花樣：one 單邊　mid 正中　pair 兩側夾道　zig 左右交錯　mud 水窪　cross 橫越的東西
 */
export function layout(track, list, busy, wood = () => false) {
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
  const from = 105;
  const to = L - 45;
  let last = from - 50;
  let flip = 1;
  list.forEach((name, i) => {
    let kind = name;
    const want = from + ((i + 0.5) / list.length) * (to - from);
    let tail = 0;
    const find = () => {
      let best = null;
      for (let d = 0; d < 90; d += 3)
        for (const s of d ? [want + d, want - d] : [want]) {
          if (s < last + 42 || s + tail > to || !free(s, 9, tail + 9)) continue;
          const k = Math.max(bend(s), tail ? bend(s + tail) : 0);
          if (kind === 'mud' ? wood(s) : k > 0.021) continue;
          const cost = d * 0.02 + Math.max(0, k - 0.012) * 420;
          if (!best || cost < best.cost) best = { s, cost };
        }
      return best;
    };
    if (kind === 'zig') tail = 27;
    let best = find();
    if (!best && tail) {
      // 排不下左右交錯就改放一個
      kind = 'one';
      tail = 0;
      best = find();
    }
    if (!best) return;
    const { s } = best;
    last = s + tail;
    const { w } = track.at(s, 0, {});
    flip = -flip;
    const put = (o) => out.push({ id: out.length, look: 0, ...o });
    const solid = (at, off, look = i % 2) => put({ kind: 'solid', s: at, off, r: SOLID, look });
    if (kind === 'one') solid(s, flip * w * 0.4);
    if (kind === 'mid') solid(s, 0);
    if (kind === 'pair') [-1, 1].forEach((e) => solid(s, e * (w - 1.3)));
    if (kind === 'zig') {
      solid(s, flip * w * 0.45);
      solid(s + tail, -flip * w * 0.45, (i + 1) % 2);
    }
    if (kind === 'mud') put({ kind: 'mud', s, off: flip * w * 0.44, w: w * 0.44, l: 4.2, look: i });
    if (kind === 'cross') put({ kind: 'cross', s, off: 0, r: MOVER, amp: w - 3.95, T: 7.4, ph: i * 1.7 });
  });
  for (const o of out) {
    const a = track.at(o.s, o.off, {});
    Object.assign(o, { x: a.x, y: a.y, z: a.z, yaw: a.yaw, t: -99 });
  }
  return out;
}

/** 水窪是橢圓形的 */
export const inMud = (m, ds, off) => (ds / m.l) ** 2 + ((off - m.off) / m.w) ** 2 < 1;

