// 花苞彈簧：從各種位置壓上去，不打方向盤、修正、亂打，各會落在哪裡？摔車後多久回到路上？用法：node tools/buds.mjs
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
import { landing } from '../src/sim/bloom.js';
await R.init();
const sim = new RaceSim(R, 1, mapById(process.env.MAP ?? 'tale'));
const B = sim.buds;
const run = (off, drive, speed = 31) => {
  sim.setup({ lay: +(process.env.LAY ?? 1), racers: [{ kind: 'player', char: CHARS[0] }], level: 'normal', seed: 1, trial: true });
  sim.start();
  const s = sim.player;
  const a = sim.track.at(B.s0 - 12, off, {});
  s.reset(a.x, a.z, a.yaw, speed, B.s0 - 12);
  s.s = B.s0 - 12;
  const r = { how: '沒起飛', guess: 0, top: 0, bad: 0 };
  let t = 0;
  for (let i = 0; i < 60 * 9; i++) {
    const c = s.controls;
    c.throttle = 1;
    c.steer = s.hop ? drive(s.hop, t) : 0;
    if (s.hop && s.hop.t > 2.25) r.guess = landing(s.hop);
    sim.step();
    for (const e of sim.events) {
      if (e.type === 'bud') { r.up = t; r.how = '飛行中'; }
      if (e.type === 'bloom') { r.how = e.how; r.at = s.near.off; r.air = t - r.up; }
      if (e.type === 'tumble') { r.how = 'flop'; r.at = s.near.off; r.air = t - r.up; }
      if (e.type === 'respawn' && r.back === undefined) r.bad++;
    }
    sim.events.length = 0;
    r.top = Math.max(r.top, s.p.y - sim.waves.height(s.p.x, s.p.z, 0, s.s));
    t += DT;
    if (r.at !== undefined && r.back === undefined && s.out <= 0 && Math.abs(s.near.off) < s.near.w && s.speed > 24) { r.back = t - r.up; r.end = s.s - B.s0; }
  }
  return r;
};
const f = (x, n = 1) => (x === undefined ? '-' : x.toFixed(n));
let bad = 0;
const sum = {};
for (const [name, drive] of [['不打方向盤', () => 0], ['會看光圈修正', (h) => Math.max(-1, Math.min(1, -landing(h) * 0.4))], ['一直往右打', () => 1], ['左右亂打', (h, t) => Math.sign(Math.sin(t * 5))]]) {
  const out = [];
  for (let off = -6.4; off <= 6.41; off += 0.8) {
    const r = run(off, drive);
    out.push(r);
    (sum[name] ??= []).push(r);
    if (r.how === '沒起飛' && Math.abs(off) > 6.2) continue; // 貼著路邊從花旁邊開過去，可以
    if (r.how === '沒起飛' || r.how === '飛行中' || r.bad || r.back === undefined) { bad++; console.log('  有問題', name, f(off), JSON.stringify(r)); }
  }
  const n = (h) => out.filter((r) => r.how === h).length;
  const avg = (h, k) => { const l = out.filter((r) => h.includes(r.how) && r[k] !== undefined).map((r) => r[k]); return l.length ? f(l.reduce((a, b) => a + b, 0) / l.length, 2) : '-'; };
  console.log(`${name}：完美 ${n('perfect')}　成功 ${n('good')}　摔車 ${n('flop')}　／${out.length}　飛 ${avg(['perfect', 'good', 'flop'], 'air')} 秒、最高 ${f(Math.max(...out.map((r) => r.top)))} 公尺　起飛到恢復速度：成功 ${avg(['perfect', 'good'], 'back')} 秒、摔車 ${avg(['flop'], 'back')} 秒　落點 ${out.map((r) => f(r.at)).join(' ')}`);
}
if (sum['會看光圈修正'].some((r) => r.how === 'flop')) { bad++; console.log('  會修正的人不應該摔車'); }
if (!sum['不打方向盤'].some((r) => r.how === 'flop')) { bad++; console.log('  完全不修正應該要有機會摔車'); }
console.log(bad ? `FAIL ${bad}` : 'PASS');
process.exit(bad ? 1 : 0);
