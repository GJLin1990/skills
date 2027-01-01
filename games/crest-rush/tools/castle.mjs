// 魔王城堡的機關：閘門永遠留一格能過、不會壓到正下方的車；電腦車過得去；火球打到會飛起來、不會被丟出賽道
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT, LAPS } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
await R.init();
const sim = new RaceSim(R, 1, mapById('pixel'));
const C = sim.castle;
let bad = 0;
const no = (m) => { bad++; console.log('✗', m); };

let most = 0;
for (const g of C.gates) for (let T = 0; T < 400; T += 0.05) {
  const open = [0, 1, 2].filter((i) => C.plan(g, i, T) < 0.02);
  if (![0, 1, 2].some((i) => !C.closing(g, i, T))) no(`第 ${g.id} 道門 ${T.toFixed(2)} 秒時沒有綠燈`);
  if (!open.length) no(`第 ${g.id} 道門 ${T.toFixed(2)} 秒時全部擋住`);
  most = Math.max(most, 3 - open.length);
  // 亮燈要早於落下
  for (let i = 0; i < 3; i++) if (C.plan(g, i, T) > 0.3 && !C.closing(g, i, T - 0.9) && T > 2) no(`第 ${g.id} 道門第 ${i} 格沒有先亮燈`);
}
console.log('同時最多擋住', most, '格');

for (const level of ['easy', 'normal', 'hard']) for (const seed of [1, 2]) {
  sim.setup({ racers: CHARS.map((c) => ({ kind: 'ai', char: c })), level, seed, items: seed === 2 });
  for (let i = 0; i < 60; i++) sim.step();
  sim.start();
  const n = { gate: 0, fire: 0, respawn: 0, clang: 0, high: 0, pass: 0, slow: 0 };
  const where = [];
  const was = new Map();
  let at = new Map();
  while (sim.finishOrder.length < sim.active && sim.raceT < 420) {
    sim.events.length = 0;
    sim.step();
    for (const e of sim.events) {
      if (e.type === 'hit' && e.other === 'gate') n.gate++;
      if (e.type === 'tumble') { if (e.why === 'fire') n.fire++; }
      if (e.type === 'clang') n.clang++;
      if (e.type === 'respawn') { n.respawn++; where.push((e.ski.s / sim.track.length).toFixed(3) + e.why); }
    }
    for (const c of sim.cars) {
      const u = c.s / sim.track.length;
      if (c.outKind === 'tumble' && c.out > 0) n.high = Math.max(n.high, c.p.y - sim.track.at(c.s, 0, {}).y);
      const inn = u > 0.645 && u < 0.711;
      if (inn && !at.has(c)) at.set(c, sim.raceT);
      if (!inn && at.has(c)) { const t = sim.raceT - at.get(c); n.pass++; n.slow = Math.max(n.slow, t); n.sum = (n.sum ?? 0) + t; at.delete(c); }
      // 被門卡在裡面
      for (const g of C.gates) for (const l of g.lanes) if (l.body.isEnabled() && Math.abs(c.s - g.s) < 0.9 && Math.abs((c.near.off ?? 99) - l.off) < g.wide / 2 - 0.3 && c.p.y - g.y < 4) was.set(c.index, (was.get(c.index) ?? 0) + 1);
    }
  }
  if (sim.finishOrder.length < sim.active) no(`${level} 有車跑不完`);
  if (n.respawn) no(`${level} 被送回 ${n.respawn} 次 ${where.join(' ')}`);
  const inside = [...was.values()].reduce((a, b) => Math.max(a, b), 0);
  if (inside > 6) no(`${level} 有車卡在門裡 ${inside} 格`);
  console.log(level, seed, `最後一名 ${sim.raceT.toFixed(1)}s　每趟城堡平均 ${(n.sum / n.pass).toFixed(1)}s 最慢 ${n.slow.toFixed(1)}s　撞門 ${n.gate} 次　被炸飛 ${n.fire} 次（共 ${n.pass} 趟）　最高飛 ${n.high.toFixed(1)}m`);
}

/* 不閃的人會被打到、閃開就沒事；炸飛以後還在賽道上；防護罩擋得住 */
for (const how of ['stay', 'dodge', 'shield']) {
  const r = { hit: 0, shot: 0, block: 0, off: 0 };
  sim.setup({ racers: [{ kind: 'player', char: CHARS[0] }], level: 'normal', seed: 5, items: how === 'shield' });
  for (let i = 0; i < 60; i++) sim.step();
  sim.start();
  for (let k = 0; k < 12; k++) {
    const me = sim.player;
    const a = sim.track.at(0.64 * sim.track.length, (k % 3 - 1) * 4, {});
    me.reset(a.x, a.z, a.yaw, 34, 0.64 * sim.track.length);
    me.safe = 0; me.out = 0; me.ghost = 0;
    if (how === 'shield') me.shield = 9;
    for (let i = 0; i < 60 * 5; i++) {
      sim.events.length = 0;
      const g = sim.track.at(me.s + 14, 0, {});
      const cur = me.near.off ?? 0;
      let want = (k % 3 - 1) * 4;
      const way = sim.castle.guide(me, want, Math.max(9, me.speed), how === 'dodge' ? 1 : 0);
      if (way) want = way.off; // 閘門一定會看，火球只有 dodge 會閃
      const q = sim.track.at(me.s + 14, Math.max(-6, Math.min(6, want)), {});
      const e = Math.atan2(q.x - me.p.x, q.z - me.p.z) - Math.atan2(me.fwd.x, me.fwd.z);
      me.controls.steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(e), Math.cos(e)) * 2.4));
      me.controls.throttle = 1;
      sim.step();
      for (const v of sim.events) { if (v.type === 'spit') r.shot++; if (v.type === 'tumble' && v.why === 'fire') r.hit++; if (v.type === 'block') r.block++; if (v.type === 'respawn') r.off++; }
    }
  }
  console.log(how, r);
  if (how === 'stay' && r.hit < 4) no('不閃也打不到');
  if (how === 'dodge' && r.hit > 3) no('閃了還是一直中');
  if (how === 'shield' && !r.block) no('防護罩沒擋');
  if (r.off) no('炸飛以後被送回');
}

console.log(bad ? `有 ${bad} 個問題` : '都沒問題');
console.log('exit', bad ? 1 : 0);
process.exit(bad ? 1 : 0);
