// 慣用手：左手模式的搖桿和按鈕有沒有真的換邊、按得到、推得準、不疊在一起；比賽中途換手、重開網頁還記不記得
// 用法：node tools/hand.mjs [存圖資料夾]（要先 npm run build）　只測一種：ONLY=橫拿
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const shots = process.argv[2];
if (shots) fs.mkdirSync(shots, { recursive: true });
const html = fs.readFileSync(path.resolve(import.meta.dirname, '../release/ZOOM.html'));
const srv = http.createServer((_, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(html));
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const url = `http://127.0.0.1:${srv.address().port}/?qa`;
let ok = true;
for (const [name, width, height] of [['橫拿', 844, 340], ['最小的手機', 568, 320], ['直拿', 390, 700], ['平板', 1180, 820]].filter((x) => !process.env.ONLY || process.env.ONLY === x[0])) {
  const c = await b.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: shots ? 2 : 1 });
  const p = await c.newPage();
  const bad = [];
  p.on('pageerror', (e) => bad.push(e.message));
  await p.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false })); // 進了全螢幕，截圖的範圍會不對
  const open = async () => {
    await p.goto(url);
    await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
    await p.evaluate(() => window.CavisSplash.kill());
    await p.waitForFunction(() => window.__ready !== false && window.__game.state === 'title', null, { timeout: 30000 });
    await p.evaluate(() => { const g = window.__game; g.stopLoop(); g.autoQ = false; g.setTouch(true); g.frame(1 / 60); });
  };
  const cdp = await c.newCDPSession(p);
  const snap = async (n) => shots && fs.writeFileSync(`${shots}/${name}-${n}.png`, Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const tap = async (sel) => {
    const q = await p.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.offsetWidth); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
    if (!q) return bad.push(`找不到 ${sel}`);
    await T('touchStart', [[...q, 1]]);
    await T('touchEnd', []);
    await p.waitForTimeout(60);
  };
  const hand = () => p.evaluate(() => [document.getElementById('ui').dataset.hand, JSON.parse(localStorage.getItem('crest-rush') ?? '{}').opts?.hand]);
  /** 每個東西在遊戲畫面裡的位置（直拿時整個畫面轉了 90 度） */
  const place = (root) => p.evaluate((root) => {
    const rot = document.getElementById('app').hasAttribute('data-rot');
    const box = (e) => { const r = e.getBoundingClientRect(); return rot ? [r.top, innerWidth - r.right, r.bottom, innerWidth - r.left] : [r.left, r.top, r.right, r.bottom]; };
    const o = {};
    const add = (k, s) => { const e = [...document.querySelectorAll(s)].find((x) => x.offsetWidth); if (e) o[k] = box(e).map(Math.round); };
    add('搖桿', `${root} .t-stick`);
    add('煞車', `${root} .p-brake`);
    add('左框', `${root} .slot.s0`);
    add('右框', `${root} .slot.s1`);
    if (root.includes('phone')) { add('搖桿字', '.c-steer'); add('按鈕字', '.c-act'); add('切換', '.hand .seg'); add('切換字', '.hand .lab'); }
    else { add('名次', '.tower'); add('暫停', '.tools button'); add('儀表板', '.strip'); add('時間', '.hud .time'); }
    return { o, w: rot ? innerHeight : innerWidth, h: rot ? innerWidth : innerHeight, rot };
  }, root);
  const check = (P, side, at) => {
    const { o, w, h } = P;
    const mid = (k) => (o[k][0] + o[k][2]) / 2;
    const L = side === 'left';
    for (const k of ['搖桿', '煞車', '左框', '右框']) if (!o[k]) return bad.push(`${at}沒有${k}`);
    if (at !== '教學' && mid('搖桿') > w / 2 !== L) bad.push(`${at}搖桿在錯的一邊`);
    for (const k of ['煞車', '左框', '右框']) if (at !== '教學' && mid(k) < w / 2 !== L) bad.push(`${at}${k}在錯的一邊`);
    if (mid('搖桿') > mid('煞車') !== L) bad.push(`${at}搖桿和按鈕沒有換邊`);
    if (mid('左框') > mid('右框')) bad.push(`${at}左框跑到右框右邊`);
    const K = Object.keys(o);
    for (const k of K) if (at !== '教學' && (o[k][0] < 0 || o[k][1] < 0 || o[k][2] > w || o[k][3] > h)) bad.push(`${at}${k}超出畫面`);
    K.forEach((k, i) => K.slice(i + 1).forEach((j) => { const [A, B] = [o[k], o[j]]; if (Math.min(A[2], B[2]) - Math.max(A[0], B[0]) > 2 && Math.min(A[3], B[3]) - Math.max(A[1], B[1]) > 2) bad.push(`${at}${k}疊到${j}`); }));
  };
  /** 兩隻手指一起：一指推搖桿，一指按煞車，再點兩個道具框 */
  const drive = async (at) => {
    const P = await place('.touch');
    const Q = await place('#ui > .quad');
    Object.assign(P.o, Object.fromEntries(Object.entries(Q.o).filter(([k]) => k !== '搖桿')));
    const scr = ([x, y]) => (P.rot ? [width - y, x] : [x, y]);
    const mid = (k) => [(P.o[k][0] + P.o[k][2]) / 2, (P.o[k][1] + P.o[k][3]) / 2];
    // 手指移動會等到下一格畫面才送進網頁，等兩格再讀，不然讀到的是上一個動作
    const read = () => p.evaluate(async () => { for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 20))); const g = window.__game.input; return { s: +g.touch.steer.toFixed(2), g: +g.touch.gas.toFixed(2), b: +g.touch.back.toFixed(2), brake: g.touch.brake, box: [g.touch.box0, g.touch.box1] }; });
    const s = mid('搖桿');
    const r = (P.o.搖桿[2] - P.o.搖桿[0]) / 2;
    const where = async () => (await place('.touch')).o.搖桿.join();
    const home = await where();
    const go = async (dx, dy, ...more) => { await T('touchMove', [[...scr([s[0] + dx, s[1] + dy]), 1], ...more]); return read(); };
    await T('touchStart', [[...scr(s), 1]]);
    const R = { 前: await go(0, -44), 左: await go(-44, 0), 右: await go(44, 0), 後: await go(0, r * 0.85) };
    await go(30, -20);
    const k = [...scr(mid('煞車')), 2];
    await T('touchStart', [[...scr([s[0] + 30, s[1] - 20]), 1], k]);
    R.邊轉邊煞 = await read();
    await T('touchEnd', []);
    // 一路往上推很高再拉下來、玩久了慢慢往下滑、手掌碰一下又離開，車子都不能自己慢下來；拉到最下面要煞得住。方向盤從頭到尾不能動
    const step = (k) => p.evaluate((k) => { const g = window.__game; const o = {}; for (let i = 0; i < k; i++) g.input.read(o, 1 / 60, g.sim.player); return [o.throttle, +o.brake.toFixed(2)]; }, k);
    await T('touchStart', [[...scr([s[0], s[1] - 30]), 7]]);
    for (const y of [-r * 1.6, -r * 2.5, -r, -10, 0]) { await T('touchMove', [[...scr([s[0] + (y < -r ? 30 : 0), s[1] + y]), 7]]); await read(); R.推高再拉下來 = await step(10); R.位置 ??= (await where()) !== home ? '方向盤跑掉了' : undefined; if (R.推高再拉下來[0] < 1 || R.推高再拉下來[1]) break; }
    R.回到中間 = (await read()).s;
    for (let y = -30; y <= r * 0.6; y += 4) { await T('touchMove', [[...scr([s[0], s[1] + y]), 7]]); await read(); R.慢慢往下滑 = await step(20); if (R.慢慢往下滑[0] < 1 || R.慢慢往下滑[1]) break; }
    const palm = [...scr([s[0] + (P.o.煞車[0] > s[0] ? 1 : -1) * r, s[1] - r]), 8];
    await T('touchStart', [[...scr([s[0], s[1] + r * 0.5]), 7], palm]);
    R.手掌按著 = (await read()).s;
    await T('touchEnd', [palm]); // 只放開手掌，拇指還按著
    await T('touchMove', [[...scr([s[0] + 3, s[1] + r * 0.48]), 7]]);
    await read();
    R.手掌誤碰 = await step(1);
    await T('touchMove', [[...scr([s[0], s[1] + r * 0.9]), 7]]);
    await read();
    R.用力後拉 = await step(1);
    await T('touchEnd', []);
    for (const q of ['左框', '右框']) { await T('touchStart', [[...scr(mid(q)), 3]]); R[q] = await read(); await T('touchEnd', []); }
    R.放開 = await read();
    const t = (v, m) => v || bad.push(`${at}${m} ${JSON.stringify(R)}`);
    t(R.前.g > 0.5 && Math.abs(R.前.s) < 0.1, '往前推不是油門');
    t(R.左.s < -0.8, '往左推沒有左轉');
    t(R.右.s > 0.8, '往右推沒有右轉');
    t(R.後.b > 0.3, '往後拉沒有倒車');
    t(R.邊轉邊煞.brake && R.邊轉邊煞.s > 0.5, '不能邊轉邊煞車');
    t(R.慢慢往下滑[0] === 1 && !R.慢慢往下滑[1], '拇指往下滑，車子自己變慢');
    t(R.推高再拉下來[0] === 1 && !R.推高再拉下來[1], '推高再拉下來，車子變慢');
    t(!R.位置 && (await where()) === home, '方向盤跑掉了');
    t(!R.回到中間, '手指回到方向盤中間，車子沒有回正');
    t(!R.手掌按著, '手掌誤碰，車子自己轉彎');
    t(R.手掌誤碰[0] === 1, '手掌誤碰以後車子自己變慢');
    t(!R.用力後拉[0] && R.用力後拉[1] > 0.3, '往後拉煞不住');
    t(R.左框.box[0] && !R.左框.box[1], '左框沒按到');
    t(R.右框.box[1] && !R.右框.box[0], '右框沒按到');
    t(!R.放開.s && !R.放開.g && !R.放開.brake, '放開後還卡著');
    return P;
  };
  await open();
  if ((await hand())[0] !== 'right') bad.push('預設不是右手');
  // 操作頁：圖跟著換
  await p.evaluate(() => { const g = window.__game; g.action('settings'); g.frame(1 / 60); });
  await p.waitForTimeout(350);
  await tap('[data-seg=device] [data-v=touch]');
  check(await place('.phone'), 'right', '教學');
  await snap('操作-右手');
  await tap('.hand [data-seg=hand] [data-v=left]');
  if ((await hand()).join() !== 'left,left') bad.push(`選了左手沒有生效：${await hand()}`);
  check(await place('.phone'), 'left', '教學');
  const say = await p.evaluate(() => document.querySelector('.phone').innerText.replace(/\s+/g, ' ') + document.querySelector('[data-dev=touch] .tip').innerText);
  if (!/右手\s*前推/.test(say) || !/左手\s*點/.test(say) || !say.includes('右下')) bad.push(`教學的字沒換：${say}`);
  await snap('操作-左手');
  await tap('[data-seg=deckTab] [data-v=opts]');
  await snap('設定');
  const over = await p.evaluate(() => { const e = document.querySelector('.deck'); return [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]; });
  if (over[1] > 1) bad.push(`設定頁左右超出 ${over[1]}`);
  // 重開網頁還記得
  await open();
  if ((await hand())[0] !== 'left') bad.push('重開網頁忘記慣用手');
  await p.evaluate(() => { const g = window.__game; g.action('item'); g.pickMap('forest'); });
  await p.waitForFunction(() => window.__game.state === 'select' && !window.__game.busy, null, { timeout: 40000 });
  await p.evaluate(() => { const g = window.__game; g.action('go'); g.action('skip'); const R = g.stage.render; g.stage.render = () => {}; for (let i = 0; i < 60 * 9; i++) g.frame(1 / 60); g.stage.render = R; g.frame(1 / 60); });
  check(await drive('左手'), 'left', '左手');
  await snap('比賽-左手');
  // 比賽中途從暫停換成右手，馬上能用
  await p.evaluate(() => { const g = window.__game; g.action('pause'); g.action('settings'); g.frame(1 / 60); });
  await p.waitForTimeout(350);
  await tap('[data-seg=deckTab] [data-v=opts]');
  await tap('.opts [data-seg=hand] [data-v=right]');
  await p.evaluate(() => { const g = window.__game; g.action('back'); g.action('resume'); g.frame(1 / 60); });
  check(await drive('換回右手'), 'right', '換回右手');
  await snap('比賽-右手');
  // 沒碰搖桿就沒有油門。以前存過的自動油門、方向鍵都要失效
  const auto = await p.evaluate(() => { const g = window.__game; Object.assign(g.opts, { steerMode: 'arrows', autoGas: true }); g.applyOpts(); g.frame(1 / 60); const o = {}; g.input.read(o, 1 / 60, g.sim.player); return [o.throttle, !!document.querySelector('.touch .t-stick').offsetWidth, /自動油門|方向鍵<\/button>/.test(document.body.innerHTML)]; });
  if (auto[0] || !auto[1] || auto[2]) bad.push(`自動油門或方向鍵還在 ${auto}`);
  ok &&= !bad.length;
  console.log(bad.length ? 'FAIL' : 'PASS', name, bad.join('　'));
  await c.close();
}
await b.close();
srv.close();
console.log(ok ? '全部正常' : '有問題');
process.exit(ok ? 0 : 1);
