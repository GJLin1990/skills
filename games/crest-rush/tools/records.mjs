// 用無頭模擬跑出「對手預設紀錄」：每個難度各跑數場，取每位車手最佳成績
import R from '@dimforge/rapier3d-compat';
import fs from 'node:fs';
import { RaceSim } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';

await R.init();
const only = process.argv[2];
const out = process.argv[3];
const sim = new RaceSim(R, 1);
const run = (level, chars, seed) => {
  sim.t = 40;
  sim.setup({ racers: chars.map((c) => ({ kind: 'ai', char: c, stats: c.stats, persona: c.persona })), level, seed });
  for (let i = 0; i < 180; i++) sim.step();
  sim.start();
  for (let i = 0; i < 60 * 60 * 6 && sim.finishOrder.length < chars.length; i++) {
    sim.step();
    sim.events.length = 0;
  }
  return sim.finishOrder.map((s) => ({ c: s.char.id, t: +s.finishTime.toFixed(3), lap: +Math.min(...s.lapTimes).toFixed(3) }));
};
const best = new Map();
const add = (r) => {
  if (!best.has(r.c) || best.get(r.c).t > r.t) best.set(r.c, r);
};
if (only === 'trial') for (const c of CHARS) run('hard', [c], 3).forEach(add);
else for (const seed of [1, 2, 3]) run(only, [...CHARS.slice(seed), ...CHARS.slice(0, seed)], seed).forEach(add);
const list = [...best.values()].sort((a, b) => a.t - b.t);
fs.writeFileSync(out, JSON.stringify(list));
console.log(only, list.map((r) => `${r.c} ${r.t} (${r.lap})`).join(' | '));
