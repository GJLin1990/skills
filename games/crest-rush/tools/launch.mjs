// 找出「車子被彈飛」的瞬間：node tools/launch.mjs <地圖> <難度> <種子> [最高公尺]
import R from '@dimforge/rapier3d-compat';
import { RaceSim } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
await R.init();
const [m = 'city', level = 'normal', seed = 1, lim = 5.5] = process.argv.slice(2);
const sim = new RaceSim(R, 1, mapById(m));
sim.setup({ lay: +(process.env.LAY ?? 1), racers: CHARS.map((c) => ({ kind: 'ai', char: c })), level, seed: +seed, items: process.argv[6] === 'items' });
for (let i = 0; i < 120; i++) sim.step();
sim.start();
const L = sim.track.length;
const last = new Map();
const log = new Map();
let hits = {};
while (sim.finishOrder.length < 6 && sim.raceT < 330) {
  sim.events.length = 0;
  sim.step();
  for (const e of sim.events) if (e.type === 'hit' && e.other === 'block') { const b = [...sim.solids].sort((a, c) => Math.hypot(a.x - e.ski.p.x, a.z - e.ski.p.z) - Math.hypot(c.x - e.ski.p.x, c.z - e.ski.p.z))[0]; hits[b.id] = (hits[b.id] ?? 0) + 1; }
  for (const s of sim.list) {
    const h = log.get(s) ?? [];
    const y = s.p.y - sim.waves.height(s.p.x, s.p.z, sim.t, s.s);
    h.push(`t${sim.raceT.toFixed(2)} u${(s.s / L).toFixed(3)} off${s.near.off.toFixed(1)} y${y.toFixed(2)} v(${s.v.x.toFixed(0)},${s.v.y.toFixed(1)},${s.v.z.toFixed(0)}) stuck${s.stuck.toFixed(1)} ${sim.events.filter((e) => e.ski === s).map((e) => e.type + (e.other ?? '')).join(',')}`);
    if (h.length > 14) h.shift();
    log.set(s, h);
    if (y > +lim && sim.t - (last.get(s) ?? -9) > 5) { last.set(s, sim.t); console.log(`\n${s.char.name}\n` + h.join('\n')); }
  }
}
console.log('撞到各障礙的次數', sim.solids.map((b) => `#${b.id} ${b.kind} u${(b.s / L).toFixed(3)}: ${hits[b.id] ?? 0}`).join('  '));
