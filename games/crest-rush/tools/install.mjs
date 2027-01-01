// 放到主畫面的提醒與教學：該出現的手機才出現、步驟對不對、有沒有蓋到標題、字有沒有超出去　node tools/install.mjs [存圖資料夾]（要先 npm run build）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const root = path.resolve(import.meta.dirname, '../dist/web');
const dir = process.argv[2];
if (dir) fs.mkdirSync(dir, { recursive: true });
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace('<title>ZOOM</title>', '<title>ZOOM</title><link rel="canonical" href="https://cavisindiestudio.github.io/zoom/"><link rel="apple-touch-icon" href="icon-180.png">');
const png = process.env.ICON && fs.readFileSync(process.env.ICON);
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end(html);
  if (u === '/frame') return r.writeHead(200, { 'content-type': 'text/html' }).end('<iframe src="/?qa" style="width:800px;height:380px"></iframe>');
  if (u === '/icon-180.png' && png) return r.writeHead(200, { 'content-type': 'image/png' }).end(png);
  const f = path.join(root, u);
  if (!fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200).end(fs.readFileSync(f));
});
await new Promise((k) => srv.listen(0, '127.0.0.1', k));
const url = `http://127.0.0.1:${srv.address().port}`;
const IP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const SAFARI = `${IP} Version/26.0 Mobile/15E148 Safari/604.1`;
const CHROME = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const CASES = [
  ['iPhone 橫拿', SAFARI, 756, 352, { steps: 3 }],
  ['iPhone 直拿', SAFARI, 402, 714, { steps: 3 }],
  ['iPhone SE 橫拿', SAFARI, 568, 232, { steps: 3, mine: true }],
  ['iPhone 從主畫面打開', SAFARI, 874, 402, { hidden: true, solo: true }],
  ['iPhone 的 LINE', `${IP} Mobile/15E148 Safari Line/15.1.0`, 874, 380, { steps: 2, copy: true }],
  ['iPhone 的脆', `${IP} Mobile/23A341 Barcelona 400.0`, 402, 740, { steps: 2, copy: true }],
  ['Android', CHROME, 800, 340, { steps: 2 }],
  ['Android 可以直接安裝', CHROME, 800, 340, { steps: 0, prompt: true }],
  ['電腦', undefined, 1280, 720, { hidden: true, desk: true }],
  ['嵌在別的網頁裡', SAFARI, 874, 402, { hidden: true, frame: true }],
];
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
const [from, to] = (process.env.PART ?? '0:99').split(':').map(Number); // 分段同時跑：PART=0:5 和 PART=5:99
const jobs = CASES.map((c, i) => [i, ...c]).slice(from, to);
for (const [i, name, ua, width, height, o] of jobs) {
    const c = await b.newContext({ userAgent: ua, viewport: { width, height }, hasTouch: !o.desk, isMobile: !o.desk, deviceScaleFactor: dir ? 2 : 1 });
    await c.addInitScript((o) => {
      if (o.solo) Object.defineProperty(navigator, 'standalone', { value: true });
      localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: 'tale', opts: { quality: '0' }, boards: o.mine ? { 'tale.easy': [{ n: '測試', c: 'shiba', t: 200, lap: 60, r: 2 }] } : {} }));
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => (window.__copied = t) } });
    }, o);
    const p = await c.newPage();
    const err = [];
    p.on('pageerror', (e) => err.push(e.message.slice(0, 200)));
    const t0 = Date.now();
    await p.goto(o.frame ? `${url}/frame` : `${url}/?qa`, { waitUntil: 'commit' });
    if (o.frame) await p.waitForSelector('iframe');
    const f = o.frame ? await (await p.$('iframe')).contentFrame() : p;
    await f.waitForFunction(() => window.__game, null, { timeout: 60000 });
    await f.evaluate(() => window.CavisSplash.kill());
    await f.waitForFunction(() => window.__ready, null, { timeout: 60000 });
    await f.evaluate(() => { __game.stopLoop(); __game.autoQ = false; __game.frame(1 / 60); });
    await p.waitForTimeout(1900);
    const seen = await f.evaluate(() => {
      const r = (q) => document.querySelector(q).getBoundingClientRect();
      const e = document.querySelector('.pin');
      if (!e.offsetWidth) return null;
      const a = r('.pin');
      const hit = (q) => { const x = r(q); return a.left < x.right && x.left < a.right && a.top < x.bottom && x.top < a.bottom; };
      return { cover: ['.title .logo', '.title .byline', '.title .menu'].filter(hit), out: a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight, text: e.innerText.replace(/\n/g, '／') };
    });
    const say = [];
    if (!!seen === !!o.hidden) say.push(o.hidden ? '不該出現卻出現了' : '沒有出現');
    if (seen?.cover.length) say.push(`蓋到 ${seen.cover}`);
    if (seen?.out) say.push('按鈕超出畫面');
    if (dir) await p.screenshot({ path: `${dir}/${i}-title.png` });
    let page = null;
    if (seen) {
      if (o.prompt) await f.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); Object.assign(e, { prompt: () => (window.__asked = true), userChoice: Promise.resolve({ outcome: 'accepted' }) }); dispatchEvent(e); });
      await f.tap('.pin');
      await p.waitForTimeout(250);
      page = await f.evaluate(() => {
        const q = document.querySelector('.pins');
        const vis = (e) => e.offsetWidth > 0;
        const rot = document.querySelector('#app').hasAttribute('data-rot');
        return { on: __game.current, steps: q.querySelectorAll('li').length, scroll: q.scrollHeight - q.clientHeight, wide: [...q.querySelectorAll('*')].filter((e) => vis(e) && !e.matches('.btn') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.tagName + e.className), copy: vis(q.querySelector('[data-id=pinCopy]')), add: vis(q.querySelector('[data-id=pinAdd]')), text: q.innerText.replace(/\s*\n\s*/g, '｜'), rot };
      });
      if (dir) await p.screenshot({ path: `${dir}/${i}-page.png` });
      if (page.on !== 'pin') say.push('教學沒有打開');
      if (page.steps !== o.steps) say.push(`步驟有 ${page.steps} 個`);
      if (page.scroll > 1) say.push(`要捲動 ${page.scroll}px`);
      if (page.wide.length) say.push(`字超出去 ${page.wide}`);
      if (/從頭記/.test(page.text) !== !!o.mine) say.push('成績的提醒不對');
      if (page.copy !== !!o.copy || page.add !== !!o.prompt) say.push('按鈕不對');
      if (o.copy) { await f.tap('[data-id=pinCopy]'); if ((await f.evaluate(() => window.__copied)) !== 'https://cavisindiestudio.github.io/zoom/') say.push('網址沒有複製到'); }
      if (o.prompt) { await f.tap('[data-id=pinAdd]'); await p.waitForTimeout(200); if (!(await f.evaluate(() => window.__asked && document.querySelector('.pin').hidden && /放好了/.test(document.querySelector('.pins').innerText)))) say.push('安裝後沒有收起來'); }
      await f.tap('.pins [data-act=back]');
      if ((await f.evaluate(() => __game.current)) !== 'title') say.push('回不到標題');
    }
    if (err.length) say.push(...err);
    bad += say.length;
    console.log(say.length ? '✗' : '✓', name, `${((Date.now() - t0) / 1000).toFixed(0)}s`, say.join('；'), seen ? `【${seen.text}】${page.text}` : '');
    await c.close();
}
await b.close();
srv.close();
process.exit(bad ? 1 : 0);
