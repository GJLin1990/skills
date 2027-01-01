// 玩家直直撞上每一個障礙（含完全不打方向、油門到底），量多久才繞得過去、會不會卡住或被彈飛
// node tools/bump.mjs <地圖>
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
await R.init();
const map = mapById(process.argv[2] ?? 'forest');
const sim = new RaceSim(R, 1, map);
const L = sim.track.length;
let worst = 0;
let resp = 0;
let high = 0;
let n = 0;
let slow = [];
const run = (b, off, v0, nitro, useBlock = true) => {
  sim.t = 60 + off * 3 + v0;
  sim.setup({ lay: +(process.env.LAY ?? 1), racers: [{ kind: 'player', char: CHARS[0] }], level: 'normal', seed: 1 });
  sim.start();
  const m = sim.player;
  const at = (b.now ?? b.off) + off;
  const s0 = b.s - 22;
  const a = sim.track.at(s0, 0, {});
  const target = sim.track.at(b.s, at, {});
  const from = sim.track.at(s0, at, {});
  const yaw = Math.atan2(target.x - from.x, target.z - from.z);
  m.reset(from.x, from.z, yaw, v0);
  m.s = (s0 + L) % L;
  m.dist = m.maxDist = m.s;
  m.near = {};
  if (nitro) m.snack = 3;
  let t = 0;
  let top = 0;
  let low = 99;
  while (t < 9 && m.dist < b.s + 14) {
    m.controls.throttle = 1;
    m.controls.use = nitro ? 1 : 0;
    m.controls.steer = 0;
    sim.events.length = 0;
    sim.step();
    t += DT;
    resp += sim.events.filter((e) => e.type === 'respawn').length;
    top = Math.max(top, m.p.y - sim.waves.height(m.p.x, m.p.z, sim.t, m.s));
    low = Math.min(low, m.speed);
  }
  return { t, top, low };
};
for (const b of sim.solids)
  for (const off of [-2, -1, -0.4, 0, 0.4, 1, 2])
    for (const [v0, nitro] of [[14, false], [30, false], [40, true]]) {
      const { t, top, low } = run(b, off, v0, nitro);
      const free = 36 / Math.max(v0, 24);
      n++;
      worst = Math.max(worst, t - free);
      high = Math.max(high, top);
      if (t - free > 3 || top > 2) slow.push(`#${b.id} ${b.kind} u${(b.s / L).toFixed(3)} 偏${off} v${v0} → 多花 ${(t - free).toFixed(1)} 秒 最低速 ${low.toFixed(1)} 高 ${top.toFixed(1)}`);
    }
console.log(`${map.name}　撞 ${n} 次：最多多花 ${worst.toFixed(1)} 秒、送回 ${resp} 次、最高彈起 ${high.toFixed(1)} m`);
console.log(slow.slice(0, 14).join('\n'));
