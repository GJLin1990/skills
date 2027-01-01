// 看車子在大落差怎麼飛：每隔幾公尺列出離地高度、時速、氮氣。用法：node tools/fly.mjs <地圖> [起] [迄] [間隔公尺]
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
await R.init();
const [, , id = 'forest', a = 0, b = 1, gap = 6] = process.argv;
const map = mapById(id);
const sim = new RaceSim(R, 1, map);
const L = sim.track.length;
sim.setup({ lay: +(process.env.LAY ?? 1), racers: CHARS.map((c) => ({ kind: 'ai', char: c })), level: process.env.LEVEL ?? 'normal', seed: 1 });
for (let i = 0; i < 120; i++) sim.step();
sim.start();
const me = sim.list[+(process.env.WHO ?? 0)];
let next = +a * L;
const lands = [];
let cans = 0;
while (me.lap < 2 && sim.raceT < 200) {
  sim.events.length = 0;
  sim.step();
  for (const e of sim.events) {
    if (e.ski !== me) continue;
    if (e.type === 'land' && e.air > 0.3 && me.lap === 0) lands.push(`${(me.s / L).toFixed(4)} ${e.air.toFixed(2)}s 衝擊${e.power.toFixed(2)} +${e.gain?.toFixed(0)}`);
    if (e.type === 'can') cans++;
  }
  if (me.lap === 0 && me.s >= next && me.s < +b * L) {
    const g = sim.waves.height(me.p.x, me.p.z, sim.t, me.s);
    console.log(`${(me.s / L).toFixed(4)} y${me.p.y.toFixed(1)} 離地${(me.p.y - g - 0.4).toFixed(1)} ${(me.speed * 3.6).toFixed(0)}km/h vy${me.v.y.toFixed(1)} 偏${me.near.off?.toFixed(1)}/${me.near.w?.toFixed(1)}`);
    next = me.s + +gap;
  }
}
console.log('落地', lands.join(' | '));
console.log(`兩圈 ${sim.raceT.toFixed(1)}s 氮氣罐 ${cans} 重生 ${me.respawns}`);
console.log('補給', sim.pickups.filter((p) => p.row === -2).map((p) => `${(p.s / L).toFixed(4)}+${p.lift.toFixed(1)}`).join(' '));
console.log('障礙', sim.blocks.map((b) => `${b.kind}@${(b.s / L).toFixed(3)}`).join(' '));
