// 每個道具到底有沒有用：同一場比賽跑兩次，一次在最後一名用道具，一次不用，看 20 秒後差多少
// node tools/itemgain.mjs <地圖> <場數> [名次，預設 6] [道具,道具]
import R from '@dimforge/rapier3d-compat';
import { RaceSim } from '../src/sim/race.js';
import { mapById } from '../src/sim/maps.js';
import { ITEM_IDS } from '../src/sim/items.js';
import { CHARS } from '../src/sim/chars.js';

await R.init();
const [map = 'forest', n = '4', rank = '6', only] = process.argv.slice(2);
const sim = new RaceSim(R, 1, mapById(map));
const AFTER = 20;

function race(seed, id) {
  const l = [...CHARS.slice(seed % 6), ...CHARS.slice(0, seed % 6)];
  sim.t = 40;
  sim.setup({ lay: +(process.env.LAY ?? 1), racers: l.map((c) => ({ kind: 'ai', char: c })), level: 'normal', seed, items: true });
  sim.store.boxes.forEach((b) => (b.taken = 1e9)); // 沒有別的道具來攪局
  for (let i = 0; i < 120; i++) sim.step();
  sim.start();
  for (let i = 0; i < 60 * 40; i++) sim.step();
  const me = sim.list.find((s) => s.rank === +rank);
  const lead = () => Math.max(...sim.list.filter((s) => s !== me).map((s) => s.dist)) - me.dist;
  const avg = () => sim.list.filter((s) => s !== me).reduce((t, s) => t + s.dist, 0) / 5 - me.dist;
  const a = [me.rank, lead(), avg()];
  sim.events.length = 0;
  let hits = 0;
  if (id) me.items.push({ id, wait: 0 }) && sim.store.use(me);
  for (let i = 0; i < 60 * AFTER; i++) {
    sim.step();
    for (const e of sim.events) if (e.type === 'struck' && e.by === me) hits++;
    sim.events.length = 0;
  }
  return { up: a[0] - me.rank, lead: a[1] - lead(), avg: a[2] - avg(), hits, gap: a[1] };
}

const seeds = Array.from({ length: +n }, (_, i) => i + 1);
const base = seeds.map((s) => race(s, null));
console.log(`${map} 第 ${rank} 名，跟第一名平均差 ${(base.reduce((t, b) => t + b.gap, 0) / n).toFixed(0)} 公尺；不用道具時名次 ${(base.reduce((t, b) => t + b.up, 0) / n).toFixed(1)}`);
for (const id of only ? only.split(',') : ITEM_IDS) {
  const r = seeds.map((s, i) => {
    const x = race(s, id);
    return { up: x.up - base[i].up, avg: x.avg - base[i].avg, hits: x.hits };
  });
  const m = (k) => (r.reduce((t, x) => t + x[k], 0) / n).toFixed(1);
  console.log(`  ${id.padEnd(8)} 多超過 ${m('up')} 台　比大家多追 ${m('avg')} 公尺　打中 ${m('hits')} 次`);
}
