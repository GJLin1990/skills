// 凍成冰塊以後：有沒有真的定住、裂開後開不開得走、會不會卡住　node tools/freeze.mjs [地圖,地圖]
// 整條賽道切 60 個地方，每個地方都凍一次
import R from '@dimforge/rapier3d-compat';
import { RaceSim } from '../src/sim/race.js';
import { LAST } from '../src/sim/items.js';
import { MAPS } from '../src/sim/maps.js';
import { CHARS } from '../src/sim/chars.js';
await R.init();
let bad = 0;
for (const map of MAPS.filter((m) => !process.argv[2] || process.argv[2].split(',').includes(m.id))) {
  const sim = new RaceSim(R, 1, map);
  const L = sim.track.length;
  const slide = [];
  const go = [];
  const odd = [];
  let back = 0;
  for (let k = 0; k < 60; k++) {
    sim.t = 40;
    sim.setup({ racers: [{ kind: 'ai', char: CHARS[k % 6] }], level: 'normal', seed: k + 1, items: true });
    sim.store.boxes.forEach((b) => (b.taken = 1e9));
    sim.start();
    const s = sim.list[0];
    const u = (k / 60) * L;
    const a = sim.track.at(u, 0, {});
    s.reset(a.x, a.z, a.yaw, 26);
    s.s = u; s.dist = s.maxDist = u;
    for (let i = 0; i < 45; i++) sim.step();
    const d0 = s.dist;
    sim.store.hurt(s, 'cloud', null);
    let still = null;
    for (let i = 0; i < LAST.snow * 60 + 2; i++) { sim.step(); if (i === 150) still = s.speed; }
    const d1 = s.dist;
    sim.events.length = 0;
    for (let i = 0; i < 240; i++) { sim.step(); back += sim.events.filter((e) => e.type === 'respawn').length; sim.events.length = 0; }
    slide.push(d1 - d0);
    go.push(s.dist - d1);
    if (![s.p.x, s.p.y, s.dist].every(Number.isFinite) || s.dist - d1 < 25 || still > 1.5) odd.push(`u=${(d0 / L).toFixed(3)} 第 2.5 秒時速 ${still.toFixed(1)}，滑 ${(d1 - d0).toFixed(0)}，裂開後 4 秒開 ${(s.dist - d1).toFixed(0)} 公尺`);
  }
  const mid = (x) => [...x].sort((p, q) => p - q)[x.length >> 1].toFixed(0);
  console.log(`${map.id}　滑 ${mid(slide)} 公尺停住，裂開後 4 秒開 ${mid(go)} 公尺，回賽道 ${back} 次　${odd.length ? `要看一下 ${odd.length} 處：\n   ${odd.join('\n   ')}` : '全部正常'}`);
  bad += odd.length;
}
console.log(bad ? `共 ${bad} 處` : '沒有問題');
