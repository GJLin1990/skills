// 手感量測：直接用真人會有的輸入（鍵盤全打、點按、放開），看車頭與行進方向怎麼反應
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
import { assist, keySteer } from '../src/sim/assist.js';
await R.init();
const sim = new RaceSim(R, 1, mapById(process.env.MAP ?? 'forest')); const tr = sim.track; const c0 = CHARS[0];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); const D = 180 / Math.PI;
function start(at, t) { sim.t = t; sim.setup({ racers: [{ kind: 'player', char: c0 }], level: 'normal', seed: 1 }); sim.start(); const m = sim.player; m.s = at * tr.length; const a = tr.at(at * tr.length, 0); const q = { x: 0, y: Math.sin(a.yaw / 2), z: 0, w: Math.cos(a.yaw / 2) }; m.body.setTranslation({ x: a.x, y: 0.4, z: a.z }, true); m.body.setRotation(q, true); m.body.setLinvel({ x: a.tx * 24, y: 0, z: a.tz * 24 }, true); return m; }
function run(name, at, plan, useAssist) {
  const out = []; let wetLow = 0, n = 0; const st = { v: 0 }; const m = start(at, 20 + at * 50);
  let h0, c1, log = [];
  const T = 3.2;
  for (let i = 0; i < (1.2 + T) / DT; i++) { const t = i * DT - 1.2; const pl = t < 0 ? 0 : plan(t); const key = pl.length ? pl[0] : pl; const k = m.controls; k.throttle = 1; k.drift = !!pl[1]; k.nitro = false; k.steer = keySteer(st, key, DT); if (useAssist) assist(m, tr, 'normal'); sim.step(); sim.events.length = 0; const hd = Math.atan2(m.fwd.x, m.fwd.z), cs = Math.atan2(m.v.x, m.v.z); if (t >= 0) { h0 ??= hd; c1 ??= cs; n++; if (m.imm * 1.9 < 0.35) wetLow++; log.push([t, -wrap(hd - h0) * D, -wrap(cs - c1) * D, -m.w.y * D, m.controls.steer, m.steer, Math.asin(m.fwd.y) * D, Math.asin(m.left.y) * D, m.speed * 3.6]); } }
  return { log, wet: wetLow / n, v: m.speed * 3.6, bad: m.respawns + m.hits };
}
// 挑四段最直、最寬的地方，避免彎道和岸邊干擾
const cand = Array.from({ length: 60 }, (_, i) => i / 60).map((u) => { let k = 0, w = 99; for (let d = -10; d < 110; d += 10) { const a = tr.at(u * tr.length + d, 0); k = Math.max(k, Math.abs(a.k)); w = Math.min(w, a.w); } return [u, k, w]; }).sort((a, b) => a[1] - b[1]);
const spots = []; for (const [u] of cand) if (spots.every((s) => Math.abs(s - u) > 0.05) && spots.length < 4) spots.push(u);
console.log('測點', spots.map((s) => s.toFixed(2)).join(' '));
const at = (L, t) => L.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a));
const DR = process.argv[2] === 'drift';
const NORMAL = [['全打右 3 秒', () => 1], ['點一下 0.25 秒', (t) => (t < 0.25 ? 1 : 0)], ['右 0.8 秒放開', (t) => (t < 0.8 ? 1 : 0)], ['右 0.8 秒反打左', (t) => (t < 0.8 ? 1 : -1)]];
const DRIFT = [['甩尾右 0.6 秒放開', (t) => (t < 0.6 ? [1, 1] : 0)], ['甩尾右 1.2 秒放開', (t) => (t < 1.2 ? [1, 1] : 0)], ['甩尾右、中途反打修正', (t) => (t < 0.4 ? [1, 1] : t < 1.2 ? [-1, 1] : 0)]];
for (const [nm, plan] of DR ? DRIFT : NORMAL)
  for (const as of [false, true]) {
    const rs = spots.map((s) => run(nm, s, plan, as)); const avg = (t, k) => rs.reduce((a, r) => a + at(r.log, t)[k], 0) / rs.length;
    console.log(nm, as ? '輔助開' : '輔助關', '離水比例', (rs.reduce((a, r) => a + r.wet, 0) / 4).toFixed(2), 'km/h', rs.map((r) => r.v.toFixed(0)).join('/'), '重置或撞', rs.map((r) => r.bad).join('/'));
    for (const [lab, k] of [['車頭轉角', 1], ['行進轉角', 2], ['角速度', 3], ['實際舵量', 5], ['時速', 8]]) console.log('   ', lab, [0.1, 0.2, 0.3, 0.5, 0.8, 1.2, 1.6, 2.2, 3].map((t) => `${t}s:${avg(t, k).toFixed(k === 5 ? 2 : 0)}`).join('  '));
  }
// 直線不打方向：車頭、俯仰、側傾自己晃多少
for (const s of spots) { const r = run('', s, () => 0, false); const rms = (k) => { const v = r.log.map((x) => x[k]); const m = v.reduce((a, b) => a + b) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length).toFixed(1); }; console.log('直線', s, '車頭漂移°', at(r.log, 3)[1].toFixed(0), '俯仰晃°', rms(6), '側傾晃°', rms(7), '離水', r.wet.toFixed(2)); }
