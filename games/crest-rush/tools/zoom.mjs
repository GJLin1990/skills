// 比賽中整個網頁被兩指放大時，按鈕還在不在、搖桿還準不準　node tools/zoom.mjs [檔案] [截圖資料夾]
// 每種拿法測兩次：一般瀏覽器，和不理會縮放鎖定的瀏覽器
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const [file = path.resolve(import.meta.dirname, '../release/ZOOM.html'), shots = ''] = process.argv.slice(2);
const html = fs.readFileSync(file, 'utf8');
const srv = http.createServer((_, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(_.url.includes('raw') ? html.replace(/minimum-scale=1, maximum-scale=1, user-scalable=no, /, '') : html));
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let ok = true;
const P = { width: 390, height: 700 };
const L = { width: 750, height: 340 };
for (const [name, viewport, raw] of [['直拿', P], ['橫拿', L], ['直拿・不理鎖定', P, 1], ['橫拿・不理鎖定', L, 1]].filter((x) => !process.env.ONLY || x[0] === process.env.ONLY)) {
  const c = await b.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await c.newPage();
  const bad = [];
  // iPhone 的瀏覽器不能全螢幕；Android 進了全螢幕本來就不能縮放，測不出問題
  await p.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }));
  p.on('pageerror', (e) => bad.push(e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/?qa${raw ? '&raw' : ''}`);
  await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
  await p.evaluate(() => window.CavisSplash.kill());
  await p.waitForFunction(() => window.__ready !== false && window.__game.state === 'title', null, { timeout: 30000 });
  await p.evaluate(() => { const g = window.__game; g.stopLoop(); g.autoQ = false; g.setTouch(true); g.frame(1 / 60); g.action('item'); });
  await p.evaluate(() => window.__game.pickMap('forest'));
  await p.waitForFunction(() => window.__game.state === 'select' && !window.__game.busy, null, { timeout: 40000 });
  await p.evaluate(() => { const g = window.__game; g.action('go'); g.action('skip'); const R = g.stage.render; g.stage.render = () => {}; for (let i = 0; i < 60 * 9; i++) g.frame(1 / 60); g.stage.render = R; g.frame(1 / 60); });
  const cdp = await c.newCDPSession(p);
  const look = () => p.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 60)));
    const V = visualViewport;
    const seen = (e) => { const r = e.getBoundingClientRect(); const [x, y] = [r.left + r.width / 2 - V.offsetLeft, r.top + r.height / 2 - V.offsetTop]; return r.width > 0 && x > 0 && y > 0 && x < V.width && y < V.height; };
    const q = [...document.querySelectorAll('.quad .slot, .quad .pad')].filter((e) => e.offsetWidth);
    return { z: +V.scale.toFixed(2), 按鈕: `${q.filter(seen).length}/${q.length}` };
  });
  const before = await look();
  // 兩隻手指：左手搖桿、右手衝刺，往外滑
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const [w, h] = [viewport.width, viewport.height];
  await T('touchStart', [[w * 0.45, h * 0.4]]);
  await T('touchStart', [[w * 0.45, h * 0.4], [w * 0.55, h * 0.6]]);
  for (let i = 1; i < 9; i++) await T('touchMove', [[w * (0.45 - i * 0.03), h * (0.4 - i * 0.03)], [w * (0.55 + i * 0.03), h * (0.6 + i * 0.03)]]);
  await T('touchEnd', []);
  await p.waitForTimeout(150);
  const pinch = await look();
  // 就算瀏覽器硬是放大了
  await p.evaluate(() => { window.__max = 1; visualViewport.addEventListener('resize', () => (window.__max = Math.max(window.__max, visualViewport.scale))); });
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.65 });
  await p.waitForTimeout(400);
  const zoomed = await look();
  zoomed.最大 = await p.evaluate(() => +window.__max.toFixed(2));
  if (shots) fs.writeFileSync(`${shots}/zoom-${name}.png`, Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  // 放大後推搖桿：往遊戲裡的「前」推，要真的是油門
  const stick = await p.evaluate(() => {
    const pad = document.querySelector('.touch .t-stick').getBoundingClientRect();
    const rot = document.getElementById('app').hasAttribute('data-rot');
    const V = visualViewport;
    const [x, y] = [pad.left + pad.width * 0.5, pad.top + pad.height * 0.5];
    const fire = (t, dx, dy) => document.querySelector('.t-steer').dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'touch', clientX: x + dx, clientY: y + dy, bubbles: true }));
    fire('pointerdown', 0, 0);
    fire('pointermove', ...(rot ? [40, 0] : [0, -40])); // 遊戲的上方
    const g = window.__game.input.touch;
    const up = [g.gas, g.steer].map((v) => +v.toFixed(2));
    fire('pointermove', ...(rot ? [0, 40] : [40, 0])); // 遊戲的右方
    const right = [g.gas, g.steer].map((v) => +v.toFixed(2));
    fire('pointerup', 0, 0);
    return { 前推: up, 右推: right, V: [V.offsetLeft, V.offsetTop].map(Math.round) };
  });
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await p.waitForTimeout(400);
  const after = await look();
  const good = [before, pinch, zoomed, after].every((x) => /^(\d)\/\1$/.test(x.按鈕)) && stick.前推[0] > 0.5 && stick.右推[1] > 0.5 && !bad.length;
  ok &&= good;
  console.log(good ? 'PASS' : 'FAIL', name, '平常', JSON.stringify(before), '兩指往外滑', JSON.stringify(pinch), '硬放大', JSON.stringify(zoomed), '縮回', JSON.stringify(after), JSON.stringify(stick), bad.join());
  await c.close();
}
await b.close();
srv.close();
process.exit(ok ? 0 : 1);
