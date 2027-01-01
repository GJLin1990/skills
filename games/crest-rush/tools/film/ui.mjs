// 介面照片（宣傳用）：標題、選動物、選地圖、結算。用法：node tools/film/ui.mjs <輸出資料夾> [title,select,maps,result] [--size 1920x1080]
// 需要 dev server 在 5199。多人房間的照片用 lobby.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/opt/')('playwright');
const out = process.argv[2];
const size = process.argv.indexOf('--size');
const [w, h] = (size > 0 ? process.argv[size + 1] : '1920x1080').split('x').map(Number);
const k = h / 450;
const want = (process.argv[3] ?? 'title,select,maps,result').split(',');
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const JOBS = {
  'title-tale': ['tale', 'day', 'title'], 'title-city': ['city', 'night', 'title'], 'title-snow': ['snow', 'night', 'title'],
  'select-tale': ['tale', 'day', 'select'], 'select-city': ['city', 'night', 'select'], maps: ['tale', 'day', 'maps'], result: ['city', 'night', 'result'],
};
for (const [name, [map, time, kind]] of Object.entries(JOBS).filter(([n]) => want.some((x) => n.startsWith(x)))) {
  const c = await b.newContext({ viewport: { width: Math.round(w / k), height: 450 }, hasTouch: true, isMobile: true, deviceScaleFactor: k });
  await c.addInitScript(([m, t]) => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: m, char: 'shiba', level: 'easy', times: { [m]: t }, opts: { quality: '2' } })), [map, time]);
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200)));
  await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5199}/?qa`);
  await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await p.evaluate(() => window.CavisSplash.kill());
  await p.waitForFunction(() => window.__ready, null, { timeout: 90000 });
  await p.evaluate(() => {
    const g = window.__game;
    g.stopLoop();
    Object.assign(g, { autoQ: false, muted: true, canTip: true });
    g.stage.q.dpr = devicePixelRatio;
    g.stage.resize();
    const R = g.stage.render;
    window.__run = (n) => { g.stage.render = () => {}; for (let i = 0; i < n; i++) g.frame(1 / 60); g.stage.render = R; g.frame(1 / 60); g.frame(1 / 60); };
  });
  const shot = async (n, tag = '') => {
    await p.evaluate((n) => window.__run(n), n);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}/${name}${tag}.jpg`, type: 'jpeg', quality: 95, timeout: 60000 });
  };
  if (kind === 'title') for (const s of [1, 7, 13, 19]) await shot(s === 1 ? 60 : 360, `-${s}`);
  else {
    await p.tap('[data-act=race]');
    if (kind === 'maps') await shot(30);
    else {
      await p.evaluate((m) => window.__game.pickMap(m), map);
      await p.waitForFunction(() => window.__game.state === 'select' && !window.__game.busy, null, { timeout: 60000 });
      if (kind === 'select') for (const s of [1, 2, 3]) await shot(s === 1 ? 60 : 150, `-${s}`);
      else {
        await p.evaluate(() => { const g = window.__game; g.autopilot = true; g.action('go'); g.action('skip'); });
        for (let i = 0; i < 60; i++) if (await p.evaluate(() => { const g = window.__game; g.stage.render = () => {}; for (let i = 0; i < 600 && g.state !== 'result'; i++) g.frame(1 / 60); return g.state === 'result'; })) break;
        console.log(await p.evaluate(() => `${__game.state} 第 ${__game.place} 名`));
        await shot(240);
      }
    }
  }
  console.log(name, 'ok');
  await c.close();
}
await b.close();
