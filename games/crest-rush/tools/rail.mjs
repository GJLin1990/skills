// 浮欄測試：全程油門、一直往同一側打，貼著浮欄跑完一圈。檢查會不會出界、撞到東西、被送回。
// 用法: node tools/rail.mjs         （貼欄一圈＋正面衝撞）
//       node tools/rail.mjs drift       （搖桿打一邊再按煞車甩進浮欄，看會不會停住）
//       node tools/rail.mjs wild 3  （和 5 名對手同場，亂打方向、亂甩尾、狂按氮氣，數字是亂數種子）
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
import { assist, brakePedal } from '../src/sim/assist.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
await R.init();
const sim = new RaceSim(R, 1, mapById(process.env.MAP ?? 'forest'));
const L = sim.track.length;
const boot = () => { sim.t = 34; sim.setup({ lay: +(process.env.LAY ?? 1), racers: [{ kind: 'player', char: CHARS[0] }], level: 'normal', seed: 1 }); for (let i = 0; i < 60; i++) sim.step(); sim.start(); return sim.player; };
if (process.argv[2] === 'wild') {
  const seed = +(process.argv[3] ?? 1);
  let r = seed * 7919;
  const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  sim.t = 34;
  sim.setup({ lay: +(process.env.LAY ?? 1), racers: CHARS.slice(0, 6).map((c, i) => ({ kind: i ? 'ai' : 'player', char: c })), level: 'normal', seed });
  for (let i = 0; i < 60; i++) sim.step();
  sim.start();
  const me = sim.player;
  let st = 0, dr = false, ni = false, over = -99, rails = 0;
  const why = [];
  const others = {};
  for (let i = 0; i < 75 / DT; i++) {
    if (i % 24 === 0) { st = rnd() * 2.6 - 1.3; dr = rnd() < 0.3; ni = rnd() < 0.5; }
    if (!me.items.length) me.items.push({ id: 'snack', wait: 0 });
    Object.assign(me.controls, { steer: clamp(st, -1, 1), throttle: 1, brake: 0, drift: dr, use: ni ? 1 : 0 });
    sim.step();
    for (const e of sim.events) {
      if (e.type === 'rail' && e.ski === me) rails++;
      if (e.type === 'respawn') (e.ski === me ? why.push(`${e.why}@${Math.round(me.s)}`) : (others[e.why] = (others[e.why] ?? 0) + 1));
    }
    sim.events.length = 0;
    if (me.near.off !== undefined) over = Math.max(over, Math.abs(me.near.off) - me.near.w);
  }
  console.log(`亂開 種子${seed}：75 秒前進 ${me.dist.toFixed(0)}m，碰欄 ${rails} 次，最遠超出 ${over.toFixed(1)}m，重置 ${me.respawns}`, why.join(' '), '對手重置', JSON.stringify(others));
  process.exit(0);
}
if (process.argv[2] === 'drift') {
  const m = boot();
  let slow = 0, cnt = 0, sum = 0, resp = 0;
  const bad = [];
  const log = process.env.LOG?.split('/').map(Number);
  for (let s = 20; s < L; s += 40) for (const side of [-1, 1]) for (const hold of [0.6, 1.3, 2]) {
    const a = sim.track.at(s, 0, {});
    m.reset(a.x, a.z, a.yaw, 29); m.s = s; m.respawns = 0; m.stuck = 0; m.anchor = null;
    let lo = 99;
    const show = log && log[0] === s && log[1] === side && log[2] === hold;
    for (let i = 0; i < 180; i++) {
      Object.assign(m.controls, { steer: i < hold * 60 ? side * 0.91 : 0, throttle: 1, brake: 0, drift: false, use: 0 });
      if (i < hold * 60) brakePedal(m.controls, m);
      assist(m, sim.track, 'normal');
      sim.step(); sim.events.length = 0;
      lo = Math.min(lo, m.speed);
      if (show && i % 6 === 0) { const b = m.at; console.log((i / 60).toFixed(1), '速', m.speed.toFixed(1), '沿', (m.v.x * b.tx + m.v.z * b.tz).toFixed(1), '頭', (m.headingError() * 57.3).toFixed(0), '超出', (Math.abs(m.near.off) - m.near.w).toFixed(1), '甩', m.drift, '油', m.controls.throttle, '煞', m.controls.brake.toFixed(2), '欄', m.rail.toFixed(2)); }
    }
    resp += m.respawns; cnt++; sum += lo;
    if (lo < 8) { slow++; bad.push(`${s}/${side}/${hold}`); }
  }
  console.log(`甩進浮欄 ${cnt} 次：平均最低 ${((sum / cnt) * 3.6).toFixed(0)} km/h，慢於 29 km/h ${slow} 次，重置 ${resp}`, bad.slice(0, 10).join(' '));
  process.exit(0);
}
for (const st of [-1, -0.5, 0, 0.5, 1]) {
  const m = boot();
  const hit = {};
  let over = -99, slow = 0, n = 0;
  while (m.dist < L && sim.raceT < 200) {
    Object.assign(m.controls, { steer: sim.raceT > 2.5 ? st : 0, throttle: 1, brake: 0, drift: false, use: 0 });
    if (process.env.ASSIST) assist(m, sim.track, 'normal');
    sim.step();
    for (const e of sim.events) if (e.type === 'hit' || e.type === 'respawn') { const k = `${e.other ?? '重置' + e.why}@${Math.round(m.s / 20) * 20}`; hit[k] = (hit[k] ?? 0) + 1; }
    sim.events.length = 0;
    over = Math.max(over, Math.abs(m.near.off) - m.near.w);
    if (sim.raceT > 4 && m.speed < 12) slow++;
    n++;
  }
  console.log(`一直打 ${st}：一圈 ${sim.raceT.toFixed(1)} 秒，最遠超出邊界 ${over.toFixed(1)}m，慢速 ${(slow * DT).toFixed(1)}s，重置 ${m.respawns}`, JSON.stringify(hit));
}
// 正面撞：每 30 公尺一次，45～90 度全速衝向浮欄
let worst = 0, minV = 99, resp = 0, cnt = 0;
const low = [];
const m = boot();
for (let s = 20; s < L; s += 30) for (const ang of [-90, -45, 45, 90]) {
  const a = sim.track.at(s, 0, {});
  m.reset(a.x, a.z, a.yaw - ang / 57.3, 40); m.s = s; m.respawns = 0; m.stuck = 0; m.anchor = null;
  let lo = 99, back = 0;
  for (let i = 0; i < 150; i++) { Object.assign(m.controls, { steer: 0, throttle: 1, brake: 0, drift: false, use: 0 }); sim.step(); sim.events.length = 0; worst = Math.max(worst, Math.abs(m.near.off) - m.near.w); if (i > 20) lo = Math.min(lo, m.speed); }
  if (lo < 8) low.push(`${s}/${ang}`);
  resp += m.respawns; minV = Math.min(minV, lo); cnt++;
}
console.log(`正面衝 ${cnt} 次：最遠超出 ${worst.toFixed(1)}m，過程最低時速 ${(minV * 3.6).toFixed(0)}，重置 ${resp}，慢於 29 km/h：${low.length} 次`, low.slice(0, 12).join(' '));
