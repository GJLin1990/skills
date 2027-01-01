// 多人連線的房間畫面：四頁真的連在一起，一個一個進房間，每多一個人拍一張
// WS=<ws 套件路徑> node tools/film/lobby.mjs <輸出資料夾> [--size 1920x1080]　需要 dev server 在 5199
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/opt/')('playwright');
const { WebSocketServer } = createRequire(import.meta.url)(process.env.WS);
const out = process.argv[2];
const [w, h] = (process.argv[4] ?? '1920x1080').split('x').map(Number);
fs.mkdirSync(out, { recursive: true });
// 本機的中繼站，只負責轉送
const ws = new WebSocketServer({ port: 0, host: '127.0.0.1' });
const subs = new Map();
ws.on('connection', (c) => {
  subs.set(c, new Map());
  c.on('close', () => subs.delete(c));
  c.on('message', (m) => {
    const [t, a, ...rest] = JSON.parse(m);
    if (t === 'REQ') subs.get(c).set(a, rest);
    else if (t === 'CLOSE') subs.get(c).delete(a);
    else if (t === 'EVENT') {
      c.send(JSON.stringify(['OK', a.id, true, '']));
      const ok = (f) => (!f.kinds || f.kinds.includes(a.kind)) && Object.entries(f).every(([k, v]) => k[0] !== '#' || a.tags.some((x) => x[0] === k[1] && v.includes(x[1])));
      for (const [o, l] of subs) for (const [id, fs_] of l) if (fs_.some(ok)) o.send(JSON.stringify(['EVENT', id, a]));
    }
  });
});
await new Promise((r) => ws.on('listening', r));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const k = h / 450;
const open = async (char, q = '0') => {
  const c = await b.newContext({ viewport: { width: Math.round(w / k), height: 450 }, hasTouch: true, isMobile: true, deviceScaleFactor: k });
  await c.addInitScript(([u, s]) => { window.__relay = u; localStorage.setItem('crest-rush', JSON.stringify(s)); }, [`ws://127.0.0.1:${ws.address().port}`, { v: 2, map: 'forest', char, opts: { quality: q } }]);
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200)));
  await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5199}/?qa`);
  await p.waitForFunction(() => window.__game, null, { timeout: 120000 });
  await p.evaluate(() => { CavisSplash.kill(); const g = window.__game; g.autoQ = false; g.muted = true; g.draw = g.stage.render.bind(g.stage); g.stage.render = () => {}; });
  await p.waitForFunction(() => window.__ready && window.__game.state === 'title', null, { timeout: 120000 });
  return p;
};
const cast = [['小安', 'shiba'], ['阿哲', 'cat'], ['米米', 'sparrow'], ['小波', 'elephant']];
const A = await open(cast[0][1], '2');
const P = [A, ...(await Promise.all(cast.slice(1).map((c) => open(c[1]))))];
let code;
for (const [i, p] of P.entries()) {
  await p.tap('[data-act=online]');
  await p.fill('[data-id=netName]', cast[i][0]);
  if (!i) {
    await p.tap('[data-act=host]');
    await p.waitForFunction(() => __game.current === 'lobby', null, { timeout: 60000 });
    code = await p.evaluate(() => __game.code);
    await p.tap('[data-act=pickmap]');
    await p.tap('[data-netmap=city]');
    await p.tap('[data-act=pickrule]');
    await p.tap('[data-seg=netBots] [data-v=off]');
    await p.tap('[data-seg=netTime] [data-v=night]');
    await p.tap('[data-act=hall]');
  } else {
    await p.fill('[data-id=netCode]', code);
    await p.tap('[data-id=joinForm] button');
    await p.waitForFunction(() => __game.current === 'lobby', null, { timeout: 60000 });
    await A.waitForFunction((n) => __game.net.players().length === n, i + 1, { timeout: 60000 });
  }
  // 只有拍照的時候才畫背景，不然這一頁忙著畫，朋友會進不來
  await A.evaluate(() => (__game.stage.render = __game.draw));
  await A.waitForTimeout(1500);
  await A.screenshot({ path: `${out}/${i + 1}.jpg`, type: 'jpeg', quality: 96, timeout: 120000 });
  await A.evaluate(() => (__game.stage.render = () => {}));
  console.log(i + 1, '人，房號', code, await A.evaluate(() => __game.net.players().map((x) => `${x.name}:${x.char}`).join(' ')));
}
await b.close();
ws.close();
process.exit(0);
