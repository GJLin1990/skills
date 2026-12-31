// 穿模檢查：把動物（坐姿、左右打方向、搖尾巴）放進車裡，找出插進身體裡的車身零件
import { ANIMALS } from './animals.mjs';
import CARS from './cars.mjs';
import { combine, mesh } from './sdf.mjs';
import { CHARS } from '../../src/sim/chars.js';
const rot = (f, [px, py, pz], ax, ay) => (x, y, z) => {
  let [X, Y, Z] = [Math.abs(x) - px, y - py, z - pz];
  if (ay) { X = x; const [c, s] = [Math.cos(-ay), Math.sin(-ay)]; [X, Z] = [X * c + Z * s, -X * s + Z * c]; return f(X, y, Z + pz); }
  const [c, s] = [Math.cos(-ax), Math.sin(-ax)];
  [Y, Z] = [Y * c - Z * s, Y * s + Z * c];
  return f((x < 0 ? -1 : 1) * (X + px), Y + py, Z + pz);
};
const only = process.argv[2]?.split(',');
for (const ch of CHARS) {
  if (only && !only.includes(ch.id)) continue;
  const A = ANIMALS[ch.id];
  const C = CARS[ch.id];
  const fur = (A.furLen ?? 0.03) * 0.5;
  const poses = [[-0.05, 0], [0.06, 0.2], [-0.39, -0.2]].map(([arm, wag]) => combine(A.prims.map((p) => {
    const b = Array.isArray(p.bone) ? p.bone[0] : p.bone;
    if (b === 'armL') return { ...p, f: rot(p.f, A.pivots.arm, arm) };
    if (b === 'tail') return { ...p, f: rot(p.f, A.pivots.tail, 0, wag) };
    return p;
  })));
  const S = C.meta.seat;
  const k = ch.size;
  const bad = {};
  const test = (name, x, y, z) => {
    if (y < S[1] + 0.17) return; // 座艙裡面看不到
    let d = 9;
    for (const F of poses) d = Math.min(d, F((x - S[0]) / k, (y - S[1]) / k, (z - S[2]) / k) * k);
    if (d - fur < 0) {
      const b = (bad[name] ??= { n: 0, deep: 0, at: null });
      b.n++;
      if (d - fur < b.deep) [b.deep, b.at] = [d - fur, [x, y, z].map((v) => +v.toFixed(2))];
    }
  };
  C.parts.flat(3).forEach((p, i) => {
    if (p.g) { const q = p.g.attributes.position; for (let j = 0; j < q.count; j++) test(`g${i}`, q.getX(j), q.getY(j), q.getZ(j)); return; }
    const m = mesh(p.f, p.lo ?? C.lo, p.hi ?? C.hi, 0.03);
    for (let j = 0; j < m.pos.length; j += 3) test(`f${i}`, ...m.pos.subarray(j, j + 3));
  });
  console.log(ch.id, Object.entries(bad).filter(([, b]) => b.deep < -0.012).map(([n, b]) => `${n} ×${b.n} 深${(b.deep * -1000).toFixed(0)}mm @${b.at}`).join('｜') || '沒有穿模');
}
