// 房間畫面在各種螢幕上的樣子：node tools/room.mjs <截圖資料夾> [倍率]　需要 dev server 在 5199
// 四頁（主畫面、挑動物、挑地圖、規則）都檢查：不用捲動、字沒有超出去、按鈕沒有疊在一起、地圖照片沒有被壓扁
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/opt/')('playwright');
const [dir, k = '1'] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: +k });
await c.addInitScript(() => {
  localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: 'city', opts: { quality: '0' } }));
  Element.prototype.requestFullscreen = async () => {};
  const make = () => { let mine = {}; return { presence: async (p) => void Object.assign(mine, p), peers: () => [{ peer: 'me', presence: mine, sameTab: true, isMe: true }], leave: async () => {} }; };
  window.claude = { use: async (n) => (n === 'room' ? { ...make(), join: async () => make() } : null) };
});
const p = await c.newPage();
p.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1; });
await p.goto('http://127.0.0.1:5199/?qa');
await p.waitForFunction(() => window.__ready && window.__game.state === 'title', null, { timeout: 60000 }).catch(async () => { await p.evaluate(() => CavisSplash.kill()); await p.waitForFunction(() => window.__ready, null, { timeout: 30000 }); });
await p.evaluate(() => { CavisSplash.kill(); const g = window.__game; g.autoQ = false; });
await p.tap('[data-act=online]');
await p.fill('[data-id=netName]', '小安');
await p.tap('[data-act=host]');
await p.waitForFunction(() => __game.current === 'lobby', null, { timeout: 30000 });
await p.evaluate(() => { const g = __game; g.stage.render(1 / 60); g.stage.render = () => {}; });
const sizes = { 一般手機: [844, 390], 大手機: [932, 430], 小手機: [667, 375], 最小: [568, 320], 平板: [1180, 820], 電腦: [1440, 810] };
const pages = [['main', 1], ['main', 6], ['rider', 6], ['map', 6], ['rule', 6]];
let bad = 0;
for (const [name, [w, h]] of Object.entries(sizes)) {
  await p.setViewportSize({ width: w, height: h });
  const note = [];
  for (const [view, n] of pages) {
    await p.evaluate(([view, n]) => {
      const g = __game; const { net } = g;
      window.__me ??= net.players()[0];
      const me = { ...window.__me, r: 'lobby' };
      const fake = (id, name, char, r = 'lobby') => ({ ...me, id, me: false, h: null, name, char, r });
      const l = n > 1 ? [me, fake('a', '阿哲', 'cat'), fake('b', '米米', 'sparrow'), fake('c', '名字有八個字的人', 'elephant'), fake('d', '小波', 'bear', 'run'), fake('e', 'Jessica', 'cavy')] : [me];
      net.players = () => l;
      g.lobbyKey = '';
      g.passId = '';
      g.el.lobby.dataset.view = view;
    }, [view, n]);
    await p.waitForTimeout(350);
    const r = await p.evaluate(() => {
      const q = (s) => [...document.querySelectorAll(`[data-screen=lobby] ${s}`)].filter((e) => e.getClientRects().length);
      const P = q('.panel')[0]; const box = P.getBoundingClientRect(); const bad = [];
      if (P.scrollHeight - P.clientHeight > 1) bad.push(`要捲動 ${P.scrollHeight - P.clientHeight}`);
      const ink = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
      // 字要在自己的框裡；名字太長可以用刪節號
      for (const e of q('button b,button span,button i,.seg button,.seats small,.rider,.note')) {
        if (!e.textContent || e.matches('.seats span')) continue;
        const t = e.matches('.rider') ? ink(e.lastChild) : ink(e); const o = (e.closest('button,li,h2,.note') ?? e).getBoundingClientRect();
        if (t.right > o.right + 1 || t.left < o.left - 1 || t.bottom > o.bottom + 2 || t.top < o.top - 3) bad.push(`字超出去：${e.textContent}`);
      }
      // 任何兩個按鈕都不能疊在一起
      const B = q('button').map((e) => [e, e.getBoundingClientRect()]);
      for (const [a, x] of B) { if (x.bottom > box.bottom || x.right > box.right) bad.push(`超出面板：${a.textContent}`); for (const [b, y] of B) if (a !== b && Math.min(x.right, y.right) - Math.max(x.left, y.left) > 8 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2) bad.push(`疊到：${a.textContent}／${b.textContent}`); }
      // 大頭像上的旗子和「換動物」不能疊到
      const f = q('.seats .flag')[0]?.getBoundingClientRect(); const c = q('.seats i')[0]?.getBoundingClientRect(); if (f && c && f.right > c.left) bad.push('旗子疊到換動物');
      const size = (s) => { const o = q(s)[0]?.getBoundingClientRect(); return o && [Math.round(o.width), Math.round(o.height)]; };
      const pic = size('.photo') ?? size('.mini'); if (pic && (pic[0] / pic[1] > 2.1 || pic[0] / pic[1] < 0.9)) bad.push(`地圖照片的比例怪怪的 ${pic}`);
      return { bad: [...new Set(bad)], pic, seat: size('.seats li'), rider: size('.rider') };
    });
    if (r.bad.length) { bad++; note.push(`${view}${n}：${r.bad.join('，')}`); }
    if (view === 'main' && n > 1) note.push(`頭像 ${r.seat?.join('x')}　地圖 ${r.pic?.join('x')}`);
    await p.screenshot({ path: `${dir}/${w}x${h}-${view}${n}.png`, timeout: 60000 });
  }
  console.log(name, `${w}x${h}`, note.join('　'));
}
await b.close();
console.log(bad, '個不對');
process.exit(bad || process.exitCode ? 1 : 0);
