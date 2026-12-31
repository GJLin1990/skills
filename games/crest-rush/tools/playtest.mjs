// 打包後的整合測試：開正式檔、走完開場→選地圖→選角→嗆聲→起跑→四顆按鈕→暫停，檢查 console、是否鎖定橫版、畫面外按鈕與每幀成本
// 需要 Playwright（未列入相依）：PLAYWRIGHT_DIR=/path/to/node_modules/ node tools/playtest.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const file = pathToFileURL(path.resolve(import.meta.dirname, '../release/ZOOM.html')).href;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });

async function run(name, w, h, touch) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const bad = [];
  page.on('console', (m) => m.type() === 'error' && bad.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => bad.push(e.message));
  await page.goto(`${file}?qa`);
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await page.evaluate(() => window.CavisSplash.kill());
  await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  await page.evaluate(() => { const g = window.__game; g.stopLoop(); g.autoQ = false; g.autopilot = true; });
  const hit = (s) => (touch ? page.tap(s) : page.click(s));
  const off = () => page.evaluate(() => [...document.querySelectorAll('#ui button')].filter((b) => b.offsetParent).filter((b) => { const r = b.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map((b) => b.textContent.trim() || b.dataset.act));
  await page.waitForFunction(() => document.getAnimations().every((x) => x.playState === 'finished' || x.effect.getTiming().iterations === Infinity), null, { timeout: 20000 });
  const outside = await off();
  await hit('[data-act=race]');
  outside.push(...(await off()));
  await hit('.mapcard');
  await page.waitForFunction(() => window.__game.state === 'select' && !window.__game.busy, null, { timeout: 60000 });
  await page.evaluate(() => window.__game.frame(1 / 60));
  outside.push(...(await off()));
  await hit('[data-act=go]');
  await page.evaluate(() => window.__game.frame(1 / 60));
  outside.push(...(await off()));
  await hit('[data-act=skip]');
  const res = await page.evaluate(() => {
    const g = window.__game;
    const render = g.stage.render;
    g.stage.render = () => {};
    const ms = [];
    for (let i = 0; i < 1200; i++) { const t = performance.now(); g.frame(1 / 60); ms.push(performance.now() - t); }
    g.stage.render = render;
    g.frame(1 / 60);
    ms.sort((a, b) => a - b);
    const app = document.getElementById('app');
    return { 版面: `${app.offsetWidth}x${app.offsetHeight}`, 橫版: app.offsetWidth > app.offsetHeight && g.stage.camera.aspect >= 1.3, state: g.state, speed: Math.round(g.sim.player.speed * 3.6), logicMs: +ms[600].toFixed(2), p95: +ms[1140].toFixed(2), calls: g.stage.renderer.info.render.calls };
  });
  outside.push(...(await off()));
  // 四顆按鈕一樣大；存著氮氣時按衝刺真的會衝
  const quad = await page.evaluate(() => { const g = window.__game; g.autopilot = false; const m = g.sim.player; m.items = [{ id: 'snack', wait: 0 }]; m.snack = 0; return [...document.querySelectorAll('#ui>.quad button,#ui>.quad .slot')].map((b) => { const r = b.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; }); });
  await page.locator('button.p-boost').dispatchEvent('pointerdown', { pointerId: 1 });
  const boost = await page.evaluate(() => { const g = window.__game; g.frame(1 / 60); g.frame(1 / 60); return g.sim.player.nitroOn && !g.sim.player.items.length; });
  await hit('[data-act=pause]');
  outside.push(...(await off()));
  const ok = res.橫版 && res.state === 'race' && res.speed > 40 && boost && quad.length === 4 && new Set(quad).size === 1 && !bad.length && !outside.length;
  console.log(ok ? 'PASS' : 'FAIL', name, JSON.stringify({ ...res, 四顆按鈕: quad[0], 按衝刺會衝: boost, 畫面外按鈕: outside, 錯誤: bad }));
  await ctx.close();
  return ok;
}
const CASES = [['桌機', 1280, 720, false], ['手機橫式', 844, 390, true], ['手機直拿', 390, 844, true], ['窄視窗', 600, 900, false]];
const only = process.argv[2]; // 只跑名稱含這個字的
const all = await Promise.all(CASES.filter((c) => !only || c[0].includes(only)).map((c) => run(...c)));
await browser.close();
process.exit(all.every(Boolean) ? 0 : 1);
