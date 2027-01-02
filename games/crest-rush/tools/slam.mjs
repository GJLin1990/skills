// 廢墟怪獸拍地板：每一台都晃到、跟名次無關；晃得看得出來但不會被甩去撞欄杆；晃的時候方向盤照樣聽話　node tools/slam.mjs [easy|normal|hard]
import R from '@dimforge/rapier3d-compat';
import { RaceSim } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
await R.init();
let bad = 0;
const no = (m) => { bad++; console.log('✗', m); };
const map = mapById('ruins');
const deg = (r) => ((r * 180) / Math.PI).toFixed(0);
const levels = process.argv[2] ? [process.argv[2]] : ['easy', 'normal', 'hard'];

function race(level, seed, on, items = false) {
  const sim = new RaceSim(R, 1, map);
  sim.setup({ racers: CHARS.map((c) => ({ kind: 'ai', char: c })), level, seed, items });
  if (!on) sim.slam = null;
  for (let i = 0; i < 60; i++) sim.step();
  sim.start();
  const n = { slam: 0, rocked: new Map(), byRank: [0, 0, 0, 0, 0, 0], respawn: 0, rail: 0, yaw: [], times: [] };
  const live = new Map();
  while (sim.finishOrder.length < sim.active && sim.raceT < 460) {
    sim.events.length = 0;
    sim.step();
    for (const e of sim.events) {
      if (e.type === 'slam') {
        n.slam++;
        n.times.push(sim.raceT);
        for (const c of sim.cars) if (c.rocked > 0) { n.byRank[c.rank - 1]++; live.set(c, 0); }
      }
      if (e.type === 'respawn') n.respawn++;
      if (e.type === 'rail' && e.power > 0.3) n.rail++;
    }
    for (const [c, m] of live) {
      if (!(c.rocked > 0)) { n.yaw.push(m); live.delete(c); continue; }
      const sl = Math.abs(c.slip ?? 0);
      if (!c.drift && sl > m) live.set(c, sl);
    }
  }
  n.T = sim.raceT;
  n.done = sim.finishOrder.length >= sim.active;
  return n;
}

for (const level of levels) for (const seed of [1, 2]) {
  const [a, b] = [race(level, seed, true, seed === 2), race(level, seed, false, seed === 2)];
  if (!a.done) no(`${level} 有車跑不完`);
  if (a.respawn > b.respawn) no(`${level} 被送回 ${a.respawn} 次（沒有怪物時 ${b.respawn}）`);
  a.yaw.sort((x, y) => x - y);
  const q = (k) => a.yaw[Math.floor(k * (a.yaw.length - 1))];
  const [lo, hi] = [Math.min(...a.byRank), Math.max(...a.byRank)];
  if (hi - lo > 0.35 * a.slam) no(`名次之間差太多 ${a.byRank}`);
  if (q(0.5) < 0.16) no(`晃得不明顯 ${deg(q(0.5))} 度`);
  console.log(level, seed, `拍 ${a.slam} 次　各名次晃到 ${a.byRank}　車頭甩 ${deg(q(0.1))}/${deg(q(0.5))}/${deg(q(0.95))} 度　最後一名 ${a.T.toFixed(1)}s（沒有怪物 ${b.T.toFixed(1)}s）　重重擦欄杆 ${a.rail}（${b.rail}）　送回 ${a.respawn}`);
}

// 方向盤：同一個地方，一次打左、一次打右、一次放開，看行進方向有沒有照著走
{
  const run = (steer, on, off = 0) => {
    const sim = new RaceSim(R, 1, map);
    sim.setup({ racers: [{ kind: 'player', char: CHARS[0] }], level: 'normal', seed: 3 });
    for (let i = 0; i < 60; i++) sim.step();
    sim.start();
    const p = sim.player;
    const a = sim.track.at(sim.track.length * 0.52, off, {});
    p.reset(a.x, a.z, a.yaw, 26);
    p.s = sim.track.length * 0.52;
    Object.assign(p.controls, { throttle: 1 });
    for (let i = 0; i < 60; i++) { const g = sim.track.at(p.s + 14, off, {}); const want = Math.atan2(g.x - p.p.x, g.z - p.p.z); const h = Math.atan2(p.v.x, p.v.z); p.controls.steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(want - h), Math.cos(want - h)) * 3)); sim.step(); }
    const h0 = Math.atan2(p.v.x, p.v.z);
    const o0 = p.near.off;
    const v0 = p.speed;
    if (on) { sim.slam.next = sim.raceT; }
    p.controls.steer = steer;
    let side = 0, t = 0, nose = 0, w = 0, far = 0;
    for (; t < 75; t++) {
      sim.step();
      const d = Math.atan2(p.v.x, p.v.z) - h0;
      w = -Math.atan2(Math.sin(d), Math.cos(d));
      nose = Math.max(nose, Math.abs(p.slip));
      if (t === 24) side = w;
      if (t === 36) far = p.near.off - o0;
    }
    return { side, w, nose, off: far, v: p.speed - v0 };
  };
  const [L, N, Q] = [run(-0.7, true), run(0, true), run(0.7, true)];
  const N0 = run(0, false);
  console.log(`0.4 秒後行進方向：打左 ${deg(L.side)} 度　放開 ${deg(N.side)} 度　打右 ${deg(Q.side)} 度　放開時橫移 ${N.off.toFixed(2)}m（沒拍 ${N0.off.toFixed(2)}m）　車頭最多甩 ${deg(N.nose)} 度　速度差 ${(N.v - N0.v).toFixed(1)} m/s`);
  if (!(L.side < N.side - 0.15 && N.side < Q.side - 0.15)) no('晃的時候方向盤不聽話');
  if (Math.abs(N.off - N0.off) > 2) no('推得太遠');
  if (Math.abs(N.off - N0.off) < 0.4) no('幾乎沒有推開');
}
// 每台裝置算出來的時刻都一樣
{
  const t = (s) => { const sim = new RaceSim(R, 1, map); sim.setup({ racers: [{ kind: 'player', char: CHARS[s] }], level: 'easy', seed: s }); return Array.from({ length: 30 }, (_, i) => sim.slam.when(i).toFixed(6)).join(); };
  if (t(1) !== t(4)) no('兩台裝置拍的時刻不一樣');
  const g = t(1).split(',').map(Number).slice(1).map((x, i, l) => x - (i ? l[i - 1] : Number(t(1).split(',')[0])));
  console.log(`間隔 ${Math.min(...g).toFixed(1)}～${Math.max(...g).toFixed(1)} 秒`);
}
console.log(bad ? `${bad} 個不對` : '全部正常');
process.exit(bad ? 1 : 0);
