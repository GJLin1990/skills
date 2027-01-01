// 撞同一台車，「自己這台裝置算的車」和「別台裝置傳來的車」受到的力道要一樣，不然房主撞電腦車比較划算　node tools/ram.mjs [地圖]
// 單次碰撞差一點點結果就差很多，所以掃一大批位置和角度看平均
import R from '@dimforge/rapier3d-compat';
import { RaceSim } from '../src/sim/race.js';
import { mapById } from '../src/sim/maps.js';
import { CHARS } from '../src/sim/chars.js';
await R.init();
const sim = new RaceSim(R, 1, mapById(process.argv[2] ?? 'city'));
let S0 = 0;
const N = 150;
const steer = (s, off, look = 14) => {
  const w = sim.track.at(s.s + look, off, {});
  const e = Math.atan2(w.x - s.p.x, w.z - s.p.z) - Math.atan2(s.fwd.x, s.fwd.z);
  return Math.max(-1, Math.min(1, -Math.atan2(Math.sin(e), Math.cos(e)) * 2));
};
/** 追撞：我每秒 34 公尺，前面那台 24，左右差 side 公尺。tape 是前面那台沒被撞時的行駛紀錄，播放它就等於別台裝置傳來的車 */
function run(kind, side, ang = 0, tape = null) {
  sim.t = 40;
  sim.setup({ lay: +(process.env.LAY ?? 1), racers: CHARS.map((c, i) => ({ kind: i ? 'ai' : 'player', char: c })), level: 'normal', seed: 3 });
  for (let i = 0; i < 30; i++) sim.step();
  sim.start();
  sim.pilots.length = 0;
  const [me, foe, ...rest] = sim.list;
  const away = (s, i) => (s.body.setEnabled(false), (s.enabled = false), s.reset(-500 + i * 9, 460, 0));
  rest.forEach(away);
  const put = (s, d, off, v, da = 0) => {
    const a = sim.track.at(d, off, {});
    s.reset(a.x, a.z, a.yaw + da);
    s.setGhost(0);
    s.body.setLinvel({ x: Math.sin(a.yaw + da) * v, y: 0, z: Math.cos(a.yaw + da) * v }, true);
  };
  if (kind === 'tape') away(me, 7);
  else put(me, S0, side, 34, ang);
  if (kind === 'none') away(foe, 8);
  else put(foe, S0 + 7, 0, 24);
  const snap = (s) => ({ x: s.p.x, y: s.p.y, z: s.p.z, vx: s.v.x, vy: s.v.y, vz: s.v.z, qx: s.q.x, qy: s.q.y, qz: s.q.z, qw: s.q.w, wy: s.w.y, steer: 0, gas: 1, age: 0, air: 0, drift: 0, level: 0, nitro: 0, mini: 0 });
  if (kind === 'net') sim.release(foe, { ...tape[0] });
  const out = [];
  const r = { go: 0, min: 99, hit: 0, tape: out };
  let last = { ...me.p };
  for (let i = 0; i < N; i++) {
    out.push(snap(foe));
    if (kind === 'net') Object.assign(foe.remote, tape[i]);
    else if (foe.enabled) Object.assign(foe.controls, { throttle: foe.speed < 24 ? 0.8 : 0, brake: 0, steer: steer(foe, 0), drift: false, use: 0 });
    if (me.enabled) Object.assign(me.controls, { throttle: 1, brake: 0, steer: steer(me, side), drift: false, use: 0 });
    const n = me.hits + foe.hits;
    sim.step();
    if (me.hits + foe.hits > n) r.hit++;
    r.go += Math.hypot(me.p.x - last.x, me.p.z - last.z);
    last = { ...me.p };
    r.min = Math.min(r.min, me.speed);
  }
  return r;
}
const d = [];
let own = 0;
for (let k = 0; k < 10; k++) {
  S0 = sim.track.length * (0.06 + k * 0.09);
  const { tape } = run('tape', 0);
  for (const [side, ang] of [[0, 0], [0.4, 0], [-0.4, 0], [0.9, 0], [-0.9, 0], [1.3, 0], [-1.3, 0], [2.2, 0.2], [-2.2, -0.2]]) {
    const [f, o, n] = ['none', 'own', 'net'].map((x) => run(x, side, ang, tape));
    if (!o.hit || !n.hit || f.min < 15) continue; // 沒撞到，或那個位置本來就會撞到別的東西
    own += f.go - o.go;
    d.push(o.go - n.go);
  }
}
const mean = d.reduce((a, v) => a + v, 0) / d.length;
const se = Math.sqrt(d.reduce((a, v) => a + (v - mean) ** 2, 0) / d.length / d.length);
console.log(`${Math.abs(mean) < 1.2 ? 'PASS' : 'FAIL'} 撞了 ${d.length} 次。撞自己算的車平均少跑 ${(own / d.length).toFixed(1)} 公尺；撞別台傳來的車再多吃虧 ${mean.toFixed(1)} ± ${se.toFixed(1)} 公尺（${d.filter((v) => v > 0).length} 次比較虧）`);
