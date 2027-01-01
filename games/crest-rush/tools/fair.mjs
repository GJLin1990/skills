// 公平嗎？　node tools/fair.mjs wait <地圖> <場數>：兩個真人，一個開得好、一個落後很多，電腦有沒有因此放水
//           node tools/fair.mjs same <地圖> <場數>：房主和客人同樣的開法，誰比較快（正負抵銷才是公平）
import { execFileSync } from 'node:child_process';
import R from '@dimforge/rapier3d-compat';
import { RaceSim } from '../src/sim/race.js';
import { mapById } from '../src/sim/maps.js';
import { CHARS } from '../src/sim/chars.js';

const [what = 'wait', map = 'forest', n = '3'] = process.argv.slice(2);
if (what === 'same') {
  let sum = 0;
  let host = 0;
  const all = [];
  for (let s = 1 + +(process.env.FROM ?? 0); s <= +n + +(process.env.FROM ?? 0); s++) {
    const out = execFileSync('node', [new URL('./net.mjs', import.meta.url).pathname, map, process.argv[5] ?? 'race', '2', '80'], { env: { ...process.env, SEED: String(s) } }).toString();
    const t = (k) => +out.match(new RegExp(`玩家${k}\\*? ([\\d.]+)`))[1];
    const d = t(2) - t(1);
    all.push(d.toFixed(1));
    sum += d;
    if (d > 0) host++;
  }
  console.log(`${map}：房主快幾秒 ${all.join(' ')}　平均 ${(sum / n).toFixed(2)} 秒　房主贏 ${host}/${n}`);
  process.exit();
}
await R.init();
const sim = new RaceSim(R, 1, mapById(map));
const res = [];
for (const slow of [false, true]) {
  let first = 0;
  let gap = 0;
  let rank = 0;
  for (let seed = 1; seed <= +n; seed++) {
    sim.t = 40;
    const l = CHARS.map((c, i) => ({ kind: i === 5 ? 'player' : 'ai', human: i >= 4, char: c }));
    sim.setup({ lay: +(process.env.LAY ?? 1), racers: l, level: 'normal', seed, items: false });
    for (let i = 0; i < 60; i++) sim.step();
    sim.start();
    const [weak, me] = [sim.list[4], sim.list[5]];
    sim.pilots.push(me.pilot);
    me.pilot.L = { ...me.pilot.L, pace: 0.9, band: 0 }; // 開得不錯的玩家
    weak.pilot.L = { ...weak.pilot.L, pace: slow ? 0.55 : 0.88, nitro: 0, band: 0 };
    for (let i = 0; i < 60 * 150; i++) sim.step();
    const best = Math.max(...sim.list.filter((s) => s !== me && s !== weak).map((s) => s.dist));
    gap += (me.dist - best) / n;
    rank += me.rank / n;
    if (me.rank === 1) first++;
  }
  res.push(`朋友${slow ? '落後很多' : '跟得上'}：你平均第 ${rank.toFixed(1)} 名，領先最快的電腦 ${gap.toFixed(0)} 公尺，第一名 ${first}/${n}`);
}
console.log(`${map}　${res.join('　｜　')}`);
