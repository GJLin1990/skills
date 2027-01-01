// 無畫面快轉：讓六台 AI 跑完整場比賽，檢查圈速、碰撞、穿模、卡住。用法：node tools/sim.mjs [地圖] [難度] [亂數種子,…] [items]
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
await R.init();
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const map = mapById(process.argv[2] ?? 'sea');
const sim = new RaceSim(R, 1, map);
const levels = process.argv[3] ? [process.argv[3]] : ['easy', 'normal', 'hard'];
for (const level of levels) {
  for (const seed of (process.argv[4] ?? '1,2').split(',').map(Number)) {
    sim.setup({ lay: +(process.env.LAY ?? seed), racers: CHARS.map((c) => ({ kind: 'ai', char: c })), level, seed, items: process.argv[5] === 'items' });
    for (let i = 0; i < 120; i++) sim.step();
    sim.start();
    const ev = {};
    let steps = 0;
    let worst = 0;
    let deep = 0;
    let maxAir = 0;
    let airSum = 0;
    let driftSum = 0;
    let maxY = 0;
    let slip = 0;
    const t0 = performance.now();
    while (sim.finishOrder.length < sim.active && sim.raceT < 420) {
      sim.events.length = 0;
      const s0 = performance.now();
      sim.step();
      worst = Math.max(worst, performance.now() - s0);
      steps++;
      for (const e of sim.events) {
        const k = e.type === 'hit' ? `hit:${e.other}` : e.type === 'use' || e.type === 'got' ? `${e.type}:${e.id}` : e.type === 'struck' ? `struck:${e.kind}` : e.type;
        ev[k] = (ev[k] ?? 0) + 1;
        if (e.type === 'land') maxAir = Math.max(maxAir, e.air);
      }
      for (const s of sim.list) {
        const pen = (map.type === 'land' ? sim.waves.height(s.p.x, s.p.z, sim.t, s.s) : sim.sea.heightAt(s.p.x, s.p.z)) - s.p.y;
        if (pen > 0.8) deep++;
        if (s.airborne) airSum += DT;
        if (s.drift) driftSum += DT;
        maxY = Math.max(maxY, s.p.y - (map.type === 'land' ? sim.waves.height(s.p.x, s.p.z, sim.t, s.s) : 0));
        slip = Math.max(slip, Math.abs(s.slip));
      }
    }
    const ms = performance.now() - t0;
    console.log(`\n== ${map.name} ${level} seed ${seed}  ${(ms / steps).toFixed(3)} ms/step (max ${worst.toFixed(1)})  maxAir ${maxAir.toFixed(2)}s air ${(airSum / 6).toFixed(0)}s drift ${(driftSum / 6).toFixed(0)}s maxY ${maxY.toFixed(1)} underground ${deep}`);
    console.log(JSON.stringify(ev));
    for (const s of sim.order)
      console.log(s.rank, s.char.name, s.finished ? fmt(s.finishTime) : `DNF dist ${s.dist.toFixed(0)}`, s.lapTimes.map((x) => x.toFixed(1)).join(' '), `top ${(s.topSpeed * 3.6).toFixed(0)}km/h respawn ${s.respawns} hits ${s.hits} struck ${s.struck}`);
  }
}
