// 廢墟怪獸拍地板，一格一格拍下來看：node tools/beast.mjs <輸出資料夾> <賽道位置,位置> [--at -3,-1.5,0,0.3] [--time dusk] [--size 844x390]　需要 dev server 在 5199
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/opt/')('playwright');
const A = process.argv.slice(2);
const opt = (k, d) => (A.includes(`--${k}`) ? A[A.indexOf(`--${k}`) + 1] : d);
const [out, us] = A;
const at = opt('at', '-3,-1.9,-1.2,-0.7,-0.3,0.02,0.15,0.45,0.9,1.6').split(',').map(Number);
const [w, h] = opt('size', '844x390').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
await c.addInitScript((t) => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: 'ruins', char: 'shiba', level: 'normal', times: { ruins: t }, opts: { quality: '1' } })), opt('time', 'dusk'));
const p = await c.newPage();
p.on('pageerror', (e) => console.log('ERR', e.stack.slice(0, 500)));
p.on('console', (m) => m.type() === 'error' && console.log('LOG', m.text().slice(0, 600)));
await p.goto('http://127.0.0.1:5199/?qa', { waitUntil: 'commit' });
await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
await p.evaluate(() => window.CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
await p.evaluate(async () => { const { U } = await import('/src/view/env.js'); window.__quake = () => U.uQuake.value; });
await p.evaluate(async () => {
  const g = window.__game;
  g.stopLoop();
  Object.assign(g, { autoQ: false, muted: true, canTip: true, autopilot: true });
  g.action('race');
  await g.pickMap('ruins');
  g.action('go');
  g.action('skip');
  const R = (window.__R = g.stage.render);
  g.stage.render = () => {};
  for (let i = 0; i < 900 && g.state !== 'race'; i++) g.frame(1 / 60);
});
for (const u of us.split(',').map(Number)) {
  const first = at[0];
  await p.evaluate(([u, first]) => {
    const g = window.__game;
    const { sim } = g;
    const L = sim.track.length;
    const put = [0, 9, -8, 16, -14, 24];
    // 讓主角在拍下去的那一刻剛好開到 u
    const s0 = u * L + (first - 1.5) * 27;
    sim.list.forEach((s, i) => {
      const k = s === sim.player ? 0 : put[i || 5];
      const z = (((s0 + k) % L) + L) % L;
      const a = sim.track.at(z, s === sim.player ? 0 : i % 2 ? 2.6 : -2.4, {});
      s.reset(a.x, a.z, a.yaw, 27);
      s.s = z;
      s.dist = s.maxDist = z;
    });
    sim.raceT = Math.max(sim.raceT, 20);
    sim.slam.next = sim.raceT + 1.5 - first;
    g.stage.chase.snap(sim.player);
  }, [u, first]);
  let now = first - 1.5;
  for (const x of at) {
    const n = Math.max(1, Math.round((x - now) * 60));
    now += n / 60;
    const r = await p.evaluate((n) => { const g = window.__game; g.stage.render = () => {}; for (let i = 0; i < n - 1; i++) g.frame(1 / 60); g.stage.render = window.__R; g.frame(1 / 60); const m = g.stage.scenery.monster; return [m.mode, +m.rel.toFixed(1), +m.over.toFixed(2), +m.dread.toFixed(2), +g.sim.player.speed.toFixed(0), +(g.sim.player.slip * 57).toFixed(0), '波', ...['x', 'y', 'z', 'w'].map((k) => +window.__quake()[k].toFixed(2)), '車', +g.sim.player.p.x.toFixed(0), +g.sim.player.p.z.toFixed(0)]; }, n);
    const f = `${out}/${u.toFixed(3)}_${String(at.indexOf(x)).padStart(2, '0')}.jpg`;
    await p.screenshot({ path: f, type: 'jpeg', quality: 88 });
    console.log(u, x, r.join(' '));
  }
}
await b.close();
