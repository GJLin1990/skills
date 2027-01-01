// 列出每張地圖的障礙位置，檢查間距、彎度和兩側空隙：node tools/blocks.mjs [地圖]（LAY=3 換一種排法）
import RAPIER from '@dimforge/rapier3d-compat';
import { RaceSim } from '../src/sim/race.js';
import { MAPS } from '../src/sim/maps.js';
await RAPIER.init();
for (const map of MAPS.filter((m) => m.type === 'land' && (!process.argv[2] || m.id === process.argv[2]))) {
  const sim = new RaceSim(RAPIER, 1, map);
  sim.setup({ racers: [], lay: +(process.env.LAY ?? 1) });
  const t = sim.track;
  console.log(`\n${map.name}　${t.length.toFixed(0)} m　要 ${map.blocks.length} 組`);
  for (const b of sim.blocks) {
    const a = t.at(b.s, 0, {});
    const r = b.r ?? b.w;
    const [lo, hi] = b.kind === 'cross' ? [-b.amp, b.amp] : [b.off, b.off];
    const gap = (o) => Math.max(o - r + a.w + 0.5, a.w + 0.5 - o - r).toFixed(1);
    console.log(b.kind.padEnd(6), `u ${(b.s / t.length).toFixed(3)}`, `s ${b.s.toFixed(0).padStart(5)}`, `off ${b.off.toFixed(1).padStart(5)}`, `寬 ${(a.w * 2).toFixed(1)}`, `彎 ${(1 / Math.max(1e-4, Math.abs(a.k))).toFixed(0).padStart(5)} m`, `較寬側空隙 ${lo === hi ? gap(lo) : `${gap(lo)}～${gap(0)}`}`);
  }
}
