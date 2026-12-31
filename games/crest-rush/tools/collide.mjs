// 碰撞壓力測試：對岩柱、碼頭、浮標、門柱、船、其他摩托高速直撞，檢查穿透、翻覆、卡死
import R from '@dimforge/rapier3d-compat';
import { RaceSim } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
await R.init();
const sim = new RaceSim(R, 1, mapById(process.env.MAP ?? 'forest'));
const C = CHARS;
const part = process.argv[2];
const solo = () => { sim.setup({ racers: [{ kind: 'player', char: C[0] }], level: 'normal', seed: 5 }); sim.start(); return sim.player; };
const fire = (p, x, z, tx, tz, v, sec = 2.2) => {
  const yaw = Math.atan2(tx - x, tz - z);
  p.reset(x, z, yaw, v); p.setGhost(0); p.snack = 9;
  let maxV = 0, hits = 0, nan = false, minD = 1e9, yAt = 0, resp = 0;
  for (let i = 0; i < sec * 60; i++) {
    Object.assign(p.controls, { throttle: 1, steer: 0, brake: 0, drift: false, nitro: true });
    sim.step();
    for (const e of sim.events) { if (e.type === 'hit') hits++; if (e.type === 'respawn') resp++; }
    sim.events.length = 0;
    maxV = Math.max(maxV, Math.hypot(p.v.x, p.v.y, p.v.z));
    if (!Number.isFinite(p.p.x + p.p.y + p.q.w)) nan = true;
    const d = Math.hypot(p.p.x - tx, p.p.z - tz);
    if (d < minD) { minD = d; yAt = p.p.y; }
  }
  return { hits, nan, minD, yAt, maxV, resp, up: p.up.y, y: p.p.y };
};
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const p = solo();
const report = (n, l, pen) => console.log(n.padEnd(8), `試 ${l.length}`, `命中 ${l.filter((r) => r.hits).length}`, `穿透 ${pen}`, `NaN ${l.filter((r) => r.nan).length}`, `最高速 ${Math.max(...l.map((r) => r.maxV)).toFixed(1)}`, `翻覆未復原 ${l.filter((r) => r.up < 0.2).length}`);
const t0 = performance.now();
if (part === 'rock') {
  console.log('岩柱數', sim.columns.length + sim.arch.length);
  // 岩柱：[x,z,r,...]；從航道方向撞過去
  const cols = sim.columns; const l = []; let pen = 0; const N = 160;
  for (let i = 0; i < N; i++) {
    const c = cols[(rnd() * cols.length) | 0]; const [x, z, r] = Array.isArray(c) ? c : [c.x, c.z, c.r];
    const near = sim.track.nearest ? sim.track.nearest(x, z) : null;
    const s = near?.s ?? 0; const a = sim.track.at(s, 0);
    const d = Math.hypot(a.x - x, a.z - z); if (d > 70 || d < 8) continue;
    const res = fire(p, a.x, a.z, x, z, 46, 1.6); l.push(res);
    if (res.minD < r * 0.55) { pen++; console.log('  疑似', { 柱: Array.isArray(c) ? c.map((v) => +v.toFixed(1)) : c, 最近: +res.minD.toFixed(2), 高度: +res.yAt.toFixed(1) }); }
  }
  report('岩柱', l, pen);
}
if (part === 'quay') {
  const l = []; let pen = 0;
  for (let i = 0; i < 60; i++) { const x = -140 + rnd() * 190; const res = fire(p, x, 258, x + (rnd() - 0.5) * 16, 290, 46, 1.5); l.push(res); if (p.p.z > 285 && p.p.y < 1.6) pen++; }
  report('碼頭', l, pen);
}
if (part === 'props') {
  for (const [n, arr, R0] of [['浮標', sim.buoys.map((b) => (b.p ? b.p : b)), 0.4], ['船', sim.boats, 1.0], ['門柱', sim.gates.flatMap((g) => [-1, 1].map((s) => ({ x: g.x - g.tz * g.half * s, z: g.z + g.tx * g.half * s }))), 0.5]]) {
    const l = []; let pen = 0;
    for (let i = 0; i < Math.min(40, arr.length * 4); i++) { const b = arr[i % arr.length]; const a = rnd() * 6.283; const bx = b.x, bz = b.z; if (sim.sea.heightAt(bx + Math.sin(a) * 26, bz + Math.cos(a) * 26) > -1) continue; const res = fire(p, bx + Math.sin(a) * 26, bz + Math.cos(a) * 26, bx, bz, 42, 1.3); l.push(res); if (!res.hits && res.minD < R0) pen++; }
    report(n, l, pen);
  }
}
if (part === 'ski') {
  sim.setup({ racers: C.map((c, i) => ({ kind: i ? 'ai' : 'player', char: c })), level: 'hard', seed: 9 }); sim.start();
  let deep = 0, hits = 0, nan = 0, maxV = 0, worst = 9;
  for (let k = 0; k < 24; k++) {
    const a = sim.track.at(120 + k * 11, 0); const yaw = a.yaw;
    sim.list.forEach((s, i) => { const t = (i / 6) * 6.283; s.reset(a.x + Math.sin(t) * 13, a.z + Math.cos(t) * 13, t + Math.PI, 30); s.setGhost(0); });
    for (let i = 0; i < 70; i++) { sim.step(); for (const e of sim.events) if (e.type === 'hit') hits++; sim.events.length = 0;
      for (const s of sim.list) { if (!Number.isFinite(s.p.x)) nan++; maxV = Math.max(maxV, Math.hypot(s.v.x, s.v.y, s.v.z)); }
      for (let m = 0; m < 6; m++) for (let n = m + 1; n < 6; n++) { const A = sim.list[m].p, B = sim.list[n].p; const d = Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z); worst = Math.min(worst, d); if (d < 0.35) deep++; } }
    void yaw;
  }
  console.log('六車對撞 24 回合', { hits, 重疊幀: deep, 最近中心距: +worst.toFixed(2), nan, maxV: +maxV.toFixed(1) });
}
