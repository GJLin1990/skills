// 用無頭模擬跑出排行榜的「對手預設紀錄」：每個分類跑三場，取每隻動物的最佳成績
// node tools/records.mjs <地圖> <分類,分類> <輸出資料夾>　　node tools/records.mjs merge <資料夾>　→ src/records.json
import fs from 'node:fs';
import path from 'node:path';

const [map, boards, dir] = process.argv.slice(2);
if (map === 'merge') {
  const all = {};
  for (const f of fs.readdirSync(boards).filter((x) => x.endsWith('.json')).sort()) {
    const [m, b] = f.split('.');
    (all[m] ??= {})[b] = JSON.parse(fs.readFileSync(path.join(boards, f), 'utf8'));
  }
  fs.writeFileSync(path.resolve(import.meta.dirname, '../src/records.json'), JSON.stringify(all));
  console.log(Object.entries(all).map(([m, o]) => `${m}: ${Object.keys(o).join(' ')}`).join('\n'));
  process.exit();
}
const R = (await import('@dimforge/rapier3d-compat')).default;
const { RaceSim } = await import('../src/sim/race.js');
const { mapById } = await import('../src/sim/maps.js');
const { CHARS } = await import('../src/sim/chars.js');
await R.init();
const sim = new RaceSim(R, 1, mapById(map));
const run = (level, chars, seed, items) => {
  sim.t = 40;
  sim.setup({ racers: chars.map((c) => ({ kind: 'ai', char: c })), level, seed, items, lay: chars.length > 1 ? seed : 1 }); // 計時賽的障礙是固定的，比賽每場不同
  for (let i = 0; i < 180; i++) sim.step();
  sim.start();
  for (let i = 0; i < 60 * 60 * 6 && sim.finishOrder.length < chars.length; i++) {
    sim.step();
    sim.events.length = 0;
  }
  return sim.finishOrder.map((s) => ({ c: s.char.id, t: +s.finishTime.toFixed(3), lap: +Math.min(...s.lapTimes).toFixed(3) }));
};
fs.mkdirSync(dir, { recursive: true });
for (const b of boards.split(',')) {
  const best = new Map();
  const add = (r) => {
    if (!best.has(r.c) || best.get(r.c).t > r.t) best.set(r.c, r);
  };
  // 計時賽的榜單排成階梯：兩隻硬派、兩隻標準、兩隻輕鬆，新手也有名次可以追；每張地圖輪到不同的動物
  const turn = ['forest', 'city', 'tale', 'sea', 'huadong', 'egypt', 'ruins', 'snow'].indexOf(map);
  if (b === 'trial') CHARS.forEach((c, i) => run(['hard', 'normal', 'easy'][(i + turn) % 3], [c], i + 1).forEach(add));
  else for (const seed of [1, 2, 3]) run(b === 'item' ? 'normal' : b, [...CHARS.slice(seed), ...CHARS.slice(0, seed)], seed, b === 'item').forEach(add);
  const list = [...best.values()].sort((x, y) => x.t - y.t);
  fs.writeFileSync(path.join(dir, `${map}.${b}.json`), JSON.stringify(list));
  console.log(map, b, list.map((r) => `${r.c} ${r.t}`).join(' | '));
}
