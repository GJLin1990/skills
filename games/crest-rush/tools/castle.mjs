// 魔王的火球：不閃會中、閃了過得去；永遠留一條路；打到會飛起來但不會被丟出賽道；防護罩擋得住
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT, LAPS } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
await R.init();
const sim = new RaceSim(R, 1, mapById('pixel'));
const C = sim.castle;
let bad = 0;
const no = (m) => { bad++; console.log('✗', m); };

for (const level of ['easy', 'normal', 'hard']) for (const seed of [1, 2]) {
  sim.setup({ racers: CHARS.map((c) => ({ kind: 'ai', char: c })), level, seed, items: seed === 2 });
  for (let i = 0; i < 60; i++) sim.step();
  sim.start();
  const n = { fire: 0, respawn: 0, high: 0, pass: 0, slow: 0 };
  const where = [];
  let at = new Map();
  while (sim.finishOrder.length < sim.active && sim.raceT < 420) {
    sim.events.length = 0;
    sim.step();
    for (const e of sim.events) {
      if (e.type === 'tumble') { if (e.why === 'fire') n.fire++; }
      if (e.type === 'respawn') { n.respawn++; where.push((e.ski.s / sim.track.length).toFixed(3) + e.why); }
    }
    for (const c of sim.cars) {
      const u = c.s / sim.track.length;
      if (c.outKind === 'tumble' && c.out > 0) n.high = Math.max(n.high, c.p.y - sim.track.at(c.s, 0, {}).y);
      const inn = u > 0.645 && u < 0.711;
      if (inn && !at.has(c)) at.set(c, sim.raceT);
      if (!inn && at.has(c)) { const t = sim.raceT - at.get(c); n.pass++; n.slow = Math.max(n.slow, t); n.sum = (n.sum ?? 0) + t; at.delete(c); }
    }
  }
  if (sim.finishOrder.length < sim.active) no(`${level} 有車跑不完`);
  if (n.respawn) no(`${level} 被送回 ${n.respawn} 次 ${where.join(' ')}`);
  console.log(level, seed, `最後一名 ${sim.raceT.toFixed(1)}s　每趟城堡平均 ${(n.sum / n.pass).toFixed(1)}s 最慢 ${n.slow.toFixed(1)}s　被炸飛 ${n.fire} 次（共 ${n.pass} 趟）　最高飛 ${n.high.toFixed(1)}m`);
}

/** 同一個地方、差不多同時落地的火球，旁邊一定還有一台車過得去的寬度 */
function gaps() {
  for (const a of C.shots) {
    const same = C.shots.filter((b) => Math.abs(b.s - a.s) < 7 && Math.abs(b.t1 - a.t1) < 0.5).map((b) => b.off).sort((x, y) => x - y);
    const w = sim.track.at(a.s, 0, {}).w + 1.4;
    const R = C.fire.r + 0.6;
    let at = -w;
    let most = 0;
    for (const o of [...same, w + R]) { most = Math.max(most, o - R - at); at = Math.max(at, o + R); }
    if (most < 1.4) no(`火球把路堵死了 ${same.map((x) => x.toFixed(1))} 剩 ${most.toFixed(1)}`);
  }
}
/* 不閃的人會被打到、閃開就沒事；炸飛以後還在賽道上；防護罩擋得住 */
for (const how of ['stay', 'dodge', 'shield']) {
  const r = { hit: 0, shot: 0, edge: 0, block: 0, off: 0 };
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
      if (way !== null) want = way;
      const q = sim.track.at(me.s + 14, Math.max(-6, Math.min(6, want)), {});
      const e = Math.atan2(q.x - me.p.x, q.z - me.p.z) - Math.atan2(me.fwd.x, me.fwd.z);
      me.controls.steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(e), Math.cos(e)) * 2.4));
      me.controls.throttle = 1;
      sim.step();
      for (const v of sim.events) { if (v.type === 'spit') { r.shot += 2; r.edge += Math.abs(C.shots.at(-1).off) > 5 ? 1 : 0; gaps(); } if (v.type === 'tumble' && v.why === 'fire') r.hit++; if (v.type === 'block') r.block++; if (v.type === 'respawn') r.off++; }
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
