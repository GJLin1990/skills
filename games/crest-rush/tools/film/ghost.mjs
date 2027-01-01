// 計時賽的幻影：讓同一台車先真的跑一場，照遊戲存檔的格式存起來
import R from '@dimforge/rapier3d-compat';
import { RaceSim } from '../../src/sim/race.js';
import { mapById } from '../../src/sim/maps.js';
import { charById } from '../../src/sim/chars.js';
import { GhostRecorder } from '../../src/ghost.js';
import fs from 'node:fs';

export async function ghost(map, char, sec = 80) {
  await R.init();
  const sim = new RaceSim(R, 1, mapById(map));
  sim.setup({ racers: [{ kind: 'ai', char: charById(char) }], level: 'hard', laps: 3, seed: 5 });
  for (let i = 0; i < 90; i++) sim.step();
  sim.start();
  const rec = new GhostRecorder();
  for (let i = 0; i < 60 * sec; i++) { sim.step(); sim.events.length = 0; rec.sample(sim.raceT, sim.list[0]); }
  return { t: 200, c: char, data: rec.encode(), r: +(new RegExp(`${map}: (\\d+)`).exec(/const REV = \{[^}]*\}/.exec(fs.readFileSync(new URL('../../src/store.js', import.meta.url), 'utf8'))[0])?.[1] ?? 1) };
}
