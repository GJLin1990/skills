// 廢墟街：整圈量畫面到底震了多少。參數 less＝減少動態，left＝一直貼著左邊開（怪物從左邊超車，最容易貼到鏡頭）。拍地板那一下要夠大、很快停；其他時候不能一直震　node tools/shake.mjs　需要 dev server 在 5199
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({ viewport: { width: 480, height: 222 }, hasTouch: true, isMobile: true, reducedMotion: process.argv[2] === 'less' ? 'reduce' : 'no-preference' })).newPage();
await p.addInitScript(() => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: 'ruins', char: 'shiba', level: 'normal', opts: { quality: '0' } })));
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:5199/?qa', { waitUntil: 'commit' });
await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
await p.evaluate(() => window.CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
const r = await p.evaluate(async (hug) => {
  const g = window.__game;
  g.stopLoop();
  Object.assign(g, { autoQ: false, muted: true, canTip: true, autopilot: true });
  g.action('race');
  await g.pickMap('ruins');
  g.action('go');
  g.action('skip');
  const n = { step: 0, slam: 0, roar: 0, fall: 0, beat: 0 };
  const on = g.stage.onMonster;
  g.stage.onMonster = (c, ...a) => { n[c] = (n[c] ?? 0) + 1; on(c, ...a); };
  g.stage.render = () => {};
  for (let i = 0; i < 900 && g.state !== 'race'; i++) g.frame(1 / 60);
  const { stage, sim } = g;
  if (hug) sim.player.pilot.persona = { ...sim.player.pilot.persona, line: -7 };
  const m = stage.scenery.monster;
  const out = { tail: [], feet: 0, calm: [], slam: [], over: 0, seen: 0, frames: 0, hidden: 0, nan: 0, mode: {}, ranks: {} };
  let py, pv, pr, at = -99;
  out.near = 99;
  const V = m.group.position.clone();
  const parts = [];
  m.group.traverse((o) => o.isMesh && parts.push(o));
  const gap = (c) => { // 怪物身上離鏡頭最近的一點
    m.group.updateWorldMatrix(true, true);
    let d = 1e9;
    const cam = stage.camera; // 只算鏡頭前面的：已經在背後的看不到
    cam.updateMatrixWorld();
    for (const o of parts) { const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 7) { V.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); const q = V.distanceToSquared(c); if (q < d && V.applyMatrix4(cam.matrixWorldInverse).z < 0) d = q; } }
    return Math.sqrt(d);
  };
  const t0 = performance.now();
  while (sim.raceT < 82 && g.state === 'race' && performance.now() - t0 < 80000) {
    const h = sim.slam.hits;
    g.frame(1 / 60);
    if (sim.slam.hits !== h) at = sim.raceT;
    const c = stage.camera;
    const y = c.position.y - sim.player.p.y;
    const roll = c.rotation.z;
    const acc = py === undefined || pv === undefined ? 0 : Math.abs(y - py - pv) * 1000; // 一格之間速度變了多少（公釐）
    if (py !== undefined) pv = y - py;
    py = y;
    pr = roll;
    if (!Number.isFinite(y)) out.nan++;
    if (m.group.visible && m.rel > -22 && m.rel < 14 && out.frames % 2) { const d = gap(c.position); if (d < out.near) { out.near = d; out.where = [m.mode, +m.rel.toFixed(1), +(sim.player.s / sim.track.length).toFixed(3), +sim.player.near.off.toFixed(1)]; } }
    out.frames++;
    if (m.cast.visible) { const f = m.cast.material.uniforms.uF.value; out.feet = Math.max(out.feet, Math.hypot(f.x - m.group.position.x, f.y - m.group.position.z)); } // 影子的根有沒有接在牠腳下
    if (sim.raceT > 4) {
      const since = sim.raceT - at;
      if (!sim.player.airborne && (since > 2.5)) out.calm.push(acc);
      if (!sim.player.airborne && since < 3) (out.tail[Math.floor(since / 0.5)] ??= []).push(acc); // 每半秒一段：震多久才停
      if (since < 0.35) out.slam.push(acc);
      if (m.over > 0.3) out.over++;
      if (m.group.visible && m.rel > -8) out.seen++;
      out.mode[m.mode] = (out.mode[m.mode] ?? 0) + 1;
    }
  }
  const q = (a, k) => +[...a].sort((x, y) => x - y)[Math.floor(k * (a.length - 1))].toFixed(1);
  return { n, T: sim.raceT, frames: out.frames, calm: [q(out.calm, 0.5), q(out.calm, 0.95), q(out.calm, 0.99)], slam: [q(out.slam, 0.5), q(out.slam, 0.95)], shadow: +(out.over / out.frames).toFixed(2), seen: +(out.seen / out.frames).toFixed(2), mode: out.mode, tail: out.tail.map((a) => q(a, 0.8)), feet: +out.feet.toFixed(2), nan: out.nan, near: +out.near.toFixed(2), where: out.where };
}, process.argv[2] === 'left');
console.log(JSON.stringify(r));
const bad = [];
if (errs.length) bad.push(errs[0]);
if (r.nan) bad.push('畫面座標壞掉');
if (r.feet > 0.3) bad.push(`影子離牠的腳 ${r.feet}m`);
if (process.argv[2] !== 'less' && r.tail[3] < 3 * r.calm[0]) bad.push('震一下就停了，不到兩秒');
if (r.tail[5] > 4 * r.calm[0] + 4) bad.push('震太久還沒停');
if (r.shadow + r.seen < 0.8) bad.push('有太久看不到影子也看不到怪物');
if (process.argv[2] === 'less' && r.tail[0] > 20) bad.push('開了減少動態還是震得很大');
if (process.argv[2] !== 'less' && r.slam[1] < 3 * r.calm[1]) bad.push('拍地板震得不夠明顯');
if (r.near < 2.6) bad.push(`怪物貼到鏡頭上 ${r.near}m`);
if (r.n.slam < 7) bad.push('拍太少次');
console.log(bad.length ? `✗ ${bad.join('、')}` : '全部正常');
await b.close();
process.exit(bad.length ? 1 : 0);
