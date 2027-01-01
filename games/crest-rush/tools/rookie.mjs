// 新手模型：只會點按左右鍵、每 0.15 秒看一次路、反應慢 0.15～0.3 秒，全程不放油門、不甩尾。用來檢查手感與難度，不是用來測 AI。
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
import { assist, keySteer } from '../src/sim/assist.js';
import { LEVELS } from '../src/sim/ai.js';
await R.init();
if (process.env.TUNE) for (const l of Object.values(LEVELS)) Object.assign(l, JSON.parse(process.env.TUNE)); // 試難度：TUNE='{"pace":0.9}'
const [level = 'easy', nitro = '1', seed = '3', verbose = ''] = process.argv.slice(2);
const sim = new RaceSim(R, 1, mapById(process.env.MAP ?? 'forest'));
sim.t = 34;
const C = CHARS;
sim.setup({ lay: +(process.env.LAY ?? 1), racers: [1, 2, 0, 3, 4, 5].map((i) => ({ kind: i ? 'ai' : 'player', char: C[i] })), level: level === 'trial' ? 'hard' : level, seed: +seed });
for (let i = 0; i < 180; i++) sim.step();
sim.start();
const m = sim.player;
const tr = sim.track;
const look = [];
const LOOK = 0.4;
const bins = {};
let key = 0;
let pulse = 0;
const SKILL = +(process.env.SKILL ?? 1.7);
const st = { v: 0 };
let nit = false;
let slow = 0;
let n = 0;
while (!m.finished && sim.raceT < 400) {
  if (n % 9 === 0) {
    const a = tr.at(m.s + 6 + m.speed * 0.75, 0);
    const want = Math.atan2(a.x - m.p.x, a.z - m.p.z);
    // 玩家主要看車頭指向，再參考實際滑行方向
    const head = Math.atan2(m.fwd.x, m.fwd.z);
    const c = m.speed > 5 ? head + LOOK * Math.atan2(Math.sin(Math.atan2(m.v.x, m.v.z) - head), Math.cos(Math.atan2(m.v.x, m.v.z) - head)) : head;
    look.push(Math.atan2(Math.sin(want - c), Math.cos(want - c)));
    // 反應延遲約 0.15～0.3 秒，誤差越大按越久
    pulse = (look[look.length - 2] ?? 0) * -SKILL;
    nit = nitro === '1' && m.items.length > 0 && m.snack <= 0 && Math.abs(pulse) < 0.45;
  }
  key = Math.abs(pulse) > 0.16 && (n % 9) / 9 < Math.abs(pulse) ? Math.sign(pulse) : 0;
  const k = m.controls;
  k.throttle = 1;
  k.steer = keySteer(st, key, DT);
  k.use = nit ? 1 : 0;
  k.drift = false;
  if (process.env.HANDS) k.steer = 0, k.use = 0;
  if (!process.env.OFF) assist(m, tr, level);
  sim.step();
  n++;
  if (m.speed < 12) slow++;
  for (const e of sim.events)
    if ((e.type === 'hit' && (e.ski === m || e.otherSki === m)) || (e.type === 'respawn' && e.ski === m)) {
      const b = `${(m.s / tr.length).toFixed(2)} ${e.type === 'hit' ? e.other : '重置'}`;
      bins[b] = (bins[b] ?? 0) + 1;
    }
  sim.events.length = 0;
}
while (sim.finishOrder.length < 6 && sim.raceT < 400) sim.step();
const foes = sim.list.filter((x) => x !== m).map((x) => x.finishTime).sort((a, b) => a - b);
console.log('電腦', foes.map((x) => x.toFixed(0)).join(' '), `我 ${m.finishTime.toFixed(0)} 第 ${foes.filter((x) => x < m.finishTime).length + 1} 名`);
console.log(level, nitro === '1' ? '會用氮氣' : '不用氮氣', `第 ${m.rank} 名 ${m.finishTime.toFixed(1)} 秒`, m.lapTimes.map((x) => x.toFixed(1)).join(' '), `撞 ${m.hits} 重置 ${m.respawns} 慢速 ${(slow / 60).toFixed(0)} 秒`, '冠軍', sim.finishOrder[0]?.finishTime.toFixed(1));
if (verbose) console.log(Object.entries(bins).sort((a, b) => parseFloat(a[0]) - parseFloat(b[0])).map(([k, v]) => `${k}×${v}`).join('  '));
