// 海上漩渦：從各種位置開進去，有沒有真的被轉成反方向？自己轉回來要多久？從旁邊繞過去會不會被抓？用法：node tools/whirl.mjs [只測第幾個,…]
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
import { wrapAngle } from '../src/sim/world.js';
await R.init();
const sim = new RaceSim(R, 1, mapById('sea'));
const facing = (s) => s.fwd.x * s.at.tx + s.fwd.z * s.at.tz;
const run = (w, lat, speed, drive) => {
  sim.setup({ racers: [{ kind: 'player', char: CHARS[0] }], level: 'normal', seed: 1, trial: true });
  sim.start();
  const s = sim.player;
  const a = sim.track.at(w.s - 16, w.off + lat, {});
  // 瞄準漩渦中心旁邊 lat 公尺的那一點（正 = 右邊）
  s.reset(a.x, a.z, Math.atan2(w.x - w.tz * lat - a.x, w.z + w.tx * lat - a.z), speed, w.s - 16);
  s.s = w.s - 16;
  s.ghost = 0;
  const r = { again: 0, bad: 0, rail: 0, near: 99, fly: 0 };
  let t = 0;
  for (let i = 0; i < 60 * 11; i++) {
    s.controls.throttle = 1;
    s.controls.steer = r.out !== undefined && r.back === undefined ? drive(s) : r.back === undefined ? 0 : Math.max(-1, Math.min(1, wrapAngle(Math.atan2(s.fwd.x, s.fwd.z) - sim.track.at(s.s + 18, 0, {}).yaw) * 2 - s.near.off * 0.08));
    sim.step();
    for (const e of sim.events) {
      if (e.type === 'whirl' && e.w !== w) continue; // 後面那一個漩渦，不算
      if (e.type === 'whirl') r.in === undefined ? (r.in = t) : r.again++;
      if (e.type === 'washed' && r.out === undefined) { r.out = t; r.face = facing(s); r.off = s.near.off; }
      if (e.type === 'respawn') r.bad++;
      if (e.type === 'rail') r.rail++;
    }
    sim.events.length = 0;
    const d = Math.hypot(s.p.x - w.x, s.p.z - w.z);
    if (d < r.near) { r.near = d; r.fly = s.p.y - sim.waves.height(s.p.x, s.p.z, sim.t); }
    t += DT;
    if (r.out !== undefined && r.back === undefined && facing(s) > 0.8) r.back = t;
    if (r.back !== undefined && r.full === undefined && s.speed > 24 && facing(s) > 0.8) r.full = t;
    if ((r.in === undefined && t > 2.5) || (r.full !== undefined && t > r.full + 1)) break;
  }
  return r;
};
const f = (x, n = 1) => (x === undefined ? '-' : x.toFixed(n));
let bad = 0;
let fly = 0; // 剛好踩著浪飛過去的，不算
const fail = (m) => { bad++; console.log('  有問題：' + m); };
const home = (s) => (s.turn ??= -Math.sign(s.near.off - 0) || 1) * -1;
const only = process.argv[2]?.split(',').map(Number);
for (const w of sim.whirls) {
  if (only && !only.includes(w.id)) continue;
  const rows = [];
  for (const speed of [18, 31, 42]) for (const lat of [-0.48, -0.25, 0, 0.25, 0.48].map((f) => f * w.r)) {
    sim.player && (sim.player.turn = null);
    const r = run(w, lat, speed, home);
    rows.push(r);
    const tag = `${w.id} 號漩渦 速度 ${speed} 偏 ${lat}`;
    if (r.in === undefined) { if (r.fly < 1.5) fail(tag + ` 沒被捲住（最近 ${f(r.near)}）`); else fly++; }
    else if (r.out === undefined) fail(tag + ' 甩不出來');
    else if (r.face > -0.8) fail(tag + ` 沒有轉成反方向 ${f(r.face, 2)}`);
    else if (r.back === undefined || r.full === undefined) fail(tag + ' 轉不回來 ' + JSON.stringify(r));
    if (r.again) fail(tag + ' 又被同一個捲進去');
    if (r.bad) fail(tag + ' 被重生');
  }
  const avg = (fn) => { const l = rows.map(fn).filter((x) => Number.isFinite(x)); return f(l.reduce((a, b) => a + b, 0) / l.length, 2); };
  const max = (fn) => f(Math.max(...rows.map(fn).filter((x) => Number.isFinite(x))), 2);
  // 從旁邊繞過去
  const side = [-1, 1].map((e) => run(w, e * (w.r + 1.2), 31, () => 0).in === undefined);
  if (side.includes(false)) fail(`${w.id} 號漩渦 從旁邊 ${w.r + 1.2} 公尺繞過去也被抓`);
  // 完全不轉方向：不可以自己幫忙轉回來，也不可以被送回賽道
  const lazy = run(w, 0, 31, () => 0);
  console.log(`${w.id} 號（${(sim.track.at(w.s, 0, {}).w * 2).toFixed(0)} 公尺寬）：打轉 ${avg((r) => r.out - r.in)} 秒、甩出來後轉回正確方向 ${avg((r) => r.back - r.out)}（最久 ${max((r) => r.back - r.out)}）、從被捲到恢復速度 ${avg((r) => r.full - r.in)}（最久 ${max((r) => r.full - r.in)}）　不打方向盤：${lazy.back === undefined ? '一直是反的' : `${f(lazy.back - lazy.out)} 秒後被浮欄帶回來`}${lazy.bad ? '　被重生了' : ''}`);
}
console.log(`踩著浪從上面飛過去 ${fly} 次`);
console.log(bad ? `FAIL ${bad}` : 'PASS');
process.exit(bad ? 1 : 0);
