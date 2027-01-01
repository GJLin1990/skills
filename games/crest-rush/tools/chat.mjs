// 比賽途中的台詞：快轉幾場，看一圈講幾句、有沒有太擠、哪些句子沒人講　node tools/chat.mjs [地圖] [場數] [items] [印出來 1]
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
import { Chatter, LINES, PER_LAP } from '../src/ui/chatter.js';
await R.init();
const [id = 'city', games = 2, mode = '', show = ''] = process.argv.slice(2);
const sim = new RaceSim(R, 1, mapById(id));
const log = [];
let now = 0;
const chat = new Chatter((ski, text) => log.push({ t: now, who: ski.char.name, me: ski === sim.player, text }));
let laps = 0;
const seen = new Set();
let least = 99;
let again = 0;
for (let g = 0; g < +games; g++) {
  sim.setup({ lay: +(process.env.LAY ?? 1), racers: CHARS.map((c, i) => ({ kind: i ? 'ai' : 'player', char: c })), level: 'normal', seed: g + 1, items: mode === 'items' });
  const me = sim.player;
  for (let i = 0; i < 120; i++) sim.step();
  sim.start();
  chat.reset(sim);
  log.length = 0;
  sim.events.length = 0;
  while (!me.finished && sim.raceT < 420) {
    me.pilot.update(DT);
    sim.step();
    now = sim.raceT;
    for (const e of sim.events) chat.event(e);
    sim.events.length = 0;
    chat.tick(DT);
  }
  laps += sim.laps;
  if (show) for (const l of log) console.log(`${l.t.toFixed(1).padStart(6)} ${l.me ? '★' : '　'}${l.who}　${l.text}`);
  log.forEach((l, i) => {
    seen.add(l.text);
    if (i) least = Math.min(least, l.t - log[i - 1].t);
    if (log.findIndex((x) => x.text === l.text) !== i) again++;
  });
  console.log(`${id}${mode} 第 ${g + 1} 場：${me.finishTime.toFixed(0)} 秒 ${log.length} 句，一圈 ${(log.length / sim.laps).toFixed(1)} 句，自己講 ${log.filter((l) => l.me).length}`);
}
const long = [...LINES].sort((a, b) => b.length - a.length)[0];
console.log(`共 ${LINES.length} 句（重複 ${LINES.length - new Set(LINES).size}），講過 ${seen.size} 種；同一場重複 ${again} 句；最短間隔 ${least.toFixed(1)} 秒；最長一句 ${long.length} 字「${long}」；目標一圈 ${PER_LAP} 句`);
