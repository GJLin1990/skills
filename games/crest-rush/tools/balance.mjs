// 角色平衡：同一張地圖跑多場，輪流換起跑位置，看每隻動物的平均名次
// node tools/balance.mjs <地圖> <難度> <場數> [items]
import R from '@dimforge/rapier3d-compat';
import { RaceSim } from '../src/sim/race.js';
import { mapById } from '../src/sim/maps.js';
import { CHARS } from '../src/sim/chars.js';

await R.init();
const [map = 'forest', level = 'normal', n = '6', mode] = process.argv.slice(2);
const sim = new RaceSim(R, 1, mapById(map));
const sum = Object.fromEntries(CHARS.map((c) => [c.id, { rank: 0, t: 0, win: 0, up: 0 }]));
let resp = 0;
let dnf = 0;
for (let seed = 1; seed <= +n; seed++) {
  const l = [...CHARS.slice(seed % 6), ...CHARS.slice(0, seed % 6)];
  sim.t = 40;
  sim.setup({ racers: l.map((c) => ({ kind: 'ai', char: c })), level, seed, items: mode === 'items' });
  for (let i = 0; i < 120; i++) sim.step();
  sim.start();
  for (let i = 0; i < 60 * 330 && sim.finishOrder.length < 6; i++) {
    sim.step();
    for (const e of sim.events) if (e.type === 'respawn') resp++;
    sim.events.length = 0;
  }
  dnf += 6 - sim.finishOrder.length;
  sim.finishOrder.forEach((s, i) => {
    const o = sum[s.char.id];
    o.rank += (i + 1) / n;
    o.t += s.finishTime / n;
    if (!i) o.win++;
  });
}
console.log(`${map} ${level}${mode ? ' items' : ''} respawn ${resp} dnf ${dnf} |`, CHARS.map((c) => `${c.name} ${sum[c.id].rank.toFixed(1)}(${sum[c.id].win}) ${sum[c.id].t.toFixed(1)}`).join('  '));
