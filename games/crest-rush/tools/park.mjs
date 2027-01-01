// 選動物那頁：車子停的地方附近不能有電池卡在車上；開賽後電池要回來　node tools/park.mjs <地圖,地圖>　需要 dev server 在 5199
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
const err = [];
p.on('pageerror', (e) => err.push(e.message));
await p.goto('http://127.0.0.1:5199/?qa', { waitUntil: 'commit' });
await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
await p.evaluate(() => window.CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
await p.evaluate(() => { __game.stopLoop(); __game.stage.render = () => {}; });
let bad = 0;
for (const m of process.argv[2].split(',')) {
  const r = await p.evaluate(async (m) => {
    const g = window.__game;
    g.action('race');
    await g.pickMap(m);
    for (let i = 0; i < 20; i++) g.frame(1 / 60);
    const me = g.sim.player.p;
    const near = g.sim.pickups.filter((k) => Math.hypot(k.x - me.x, k.z - me.z) < 12 && (k.show ?? 1) > 0.01).length;
    const hid = g.sim.pickups.filter((k) => k.taken === Infinity).length;
    g.action('go');
    g.action('skip');
    for (let i = 0; i < 40; i++) g.frame(1 / 60);
    const left = g.sim.pickups.filter((k) => k.taken > 0 || (k.show ?? 1) < 0.9).length;
    const state = g.state;
    g.action('home');
    return { near, hid, left, state };
  }, m);
  const ok = !r.near && !r.left && ['intro', 'count', 'race'].includes(r.state);
  bad += !ok;
  console.log(ok ? '✓' : '✗', m, JSON.stringify(r));
}
if (err.length) console.log('錯誤', err);
await b.close();
process.exit(bad || err.length ? 1 : 0);
