// 手機轉橫時，瀏覽器報的尺寸半新半舊、慢半拍或一直跳，畫面還是要鋪滿、不能抖　node tools/rotate.mjs [截圖資料夾]（要先開 npm run dev -- --port 5199）
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const [dir = ''] = process.argv.slice(2);
const url = process.env.URL ?? 'http://127.0.0.1:5199/?qa';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: 402, height: 874 }, screen: { width: 402, height: 874 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
await c.addInitScript(() => {
  localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: 'tale', opts: { quality: 0 } }));
  const own = Object.getOwnPropertyDescriptor(window, 'innerWidth').get;
  window.__lie = null; // 假裝瀏覽器回報的寬度
  Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => window.__lie?.() ?? own.call(window) });
});
const p = await c.newPage();
p.on('pageerror', (e) => (console.log('錯誤', e.message), (process.exitCode = 1)));
const cdp = await c.newCDPSession(p);
const size = (width, height, land, solo) => Promise.all([
  p.evaluate((v) => Object.defineProperty(navigator, 'standalone', { configurable: true, value: v }), !!solo), // iPhone 從主畫面開啟時的標記
  cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true, screenWidth: land ? 874 : 402, screenHeight: land ? 402 : 874, screenOrientation: land ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } }),
]);
await p.goto(url);
await p.waitForFunction(() => window.__game);
await p.evaluate(() => CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 50000 });
await p.evaluate(() => {
  __game.stopLoop();
  __game.autoQ = false;
  window.__n = 0;
  new MutationObserver(() => window.__n++).observe(document.getElementById('app'), { attributes: true, attributeFilter: ['style'] });
});
const look = () => p.evaluate(() => {
  const r = document.getElementById('app').getBoundingClientRect();
  const C = __game.stage.camera.aspect;
  return { box: [r.left, r.top, r.width, r.height].map(Math.round), aspect: +C.toFixed(2), n: window.__n };
});
const pick = process.env.PART?.split(',').map(Number);
let no = 0;
const test = async (name, run, want, most) => {
  if (pick && !pick.includes(no++)) return;
  await p.evaluate(() => (window.__lie = null));
  await size(402, 874, false);
  await p.waitForTimeout(6300); // 等它忘記前一題的重排
  const was = await look();
  if (was.box[2] !== 402 || was.box[3] !== 874) console.log('FAIL 沒有回到直拿', was.box), (process.exitCode = 1);
  await p.evaluate(() => (window.__n = 0));
  await run();
  const v = await look();
  const ok = want.every((x, i) => Math.abs(x - v.box[i]) <= 2) && v.n <= most;
  console.log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(v.box), `重排 ${v.n} 次，鏡頭比例 ${v.aspect}`);
  if (!ok) process.exitCode = 1;
  if (dir) { await p.evaluate(() => __game.frame(1 / 60)); await p.screenshot({ path: `${dir}/rot-${name}.png` }); }
};
const full = [0, 0, 874, 402];
const wait = (ms) => p.waitForTimeout(ms);
await test('直拿', () => wait(300), [0, 0, 402, 874], 0);
await test('正常轉橫', async () => { await size(874, 402, true); await wait(900); }, full, 2);
await test('寬度慢 0.8 秒才更新、也沒通知', async () => { await p.evaluate(() => { const t = performance.now(); window.__lie = () => (performance.now() - t < 800 ? 402 : undefined); }); await size(874, 402, true); await wait(2200); }, full, 3);
await test('寬度一直是舊的', async () => { await p.evaluate(() => (window.__lie = () => 402)); await size(874, 402, true); await wait(1200); }, full, 2);
await test('主畫面開啟、寬度整個沒更新', async () => { await size(402, 402, true, true); await wait(1200); }, full, 2);
await test('寬度飛快跳來跳去 3 秒', async () => { await p.evaluate(() => { const t = performance.now(); setTimeout(function f() { dispatchEvent(new Event('resize')); if (performance.now() - t < 3000) setTimeout(f, 40); }, 40); window.__lie = () => (performance.now() - t < 3000 && Math.floor(performance.now() / 40) % 2 ? 700 : undefined); }); await size(874, 402, true); await wait(5200); }, full, 3);
await test('寬度每 0.3 秒跳一次，跳 5 秒', async () => { await p.evaluate(() => { const t = performance.now(); setTimeout(function f() { dispatchEvent(new Event('resize')); if (performance.now() - t < 5000) setTimeout(f, 300); }, 300); window.__lie = () => (performance.now() - t < 5000 && Math.floor(performance.now() / 300) % 2 ? 1200 : undefined); }); await size(874, 402, true); await wait(8200); }, full, 6);
await test('轉橫再轉直', async () => { await size(874, 402, true); await wait(900); await size(402, 874, false); await wait(900); }, [0, 0, 402, 874], 4);
await b.close();
console.log(process.exitCode ? '有問題' : '全部正常');
