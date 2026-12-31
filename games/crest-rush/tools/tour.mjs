// 沿路拍照：把賽道從頭到尾用比賽鏡頭拍一遍，抓破圖、穿模、東西擋路。
// 用法: node tools/tour.mjs <地圖> <輸出資料夾> [起 0～1] [迄] [幾張]
// 環境變數：TIER 畫質 0～2（預設 1，和一般手機一樣）、TIME 時段、SPEED 車速、UP 車子抬高幾公尺、FILE 測別的打包檔
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const [map = 'city', out = '/tmp/tour', from = 0, to = 1, count = 24] = process.argv.slice(2);
const E = process.env;
const html = fs.readFileSync(E.FILE ?? path.resolve(import.meta.dirname, '../release/ZOOM.html'));
const srv = http.createServer((_, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(html));
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +(E.W ?? 640), height: +(E.H ?? 296) }, deviceScaleFactor: 1 });
p.on('pageerror', (e) => console.log('錯誤', e.message));
await p.addInitScript((q) => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, opts: { quality: q, music: 0, sfx: 0 } })), E.TIER ?? '1');
await p.goto(`http://127.0.0.1:${srv.address().port}/?qa`);
await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
await p.evaluate(() => CavisSplash.kill());
await p.waitForFunction(() => __game.state === 'title', null, { timeout: 40000 });
await p.evaluate(([m, t]) => { const g = __game; g.stopLoop(); g.autoQ = false; if (t) g.store.data.times[m] = t; g.action('trial'); g.pickMap(m); }, [map, E.TIME ?? '']);
await p.waitForFunction((m) => __game.state === 'select' && !__game.busy && __game.sim.map.id === m, map, { timeout: 90000 });
await p.evaluate(() => { const g = __game; g.action('go'); g.action('skip'); const R = g.stage.render; g.stage.render = () => {}; for (let i = 0; i < 480; i++) g.frame(1 / 60); g.stage.render = R; });
fs.mkdirSync(out, { recursive: true });
for (let i = 0; i < +count; i++) {
  const u = +from + ((+to - +from) * i) / Math.max(1, +count - 1);
  const [url, info] = await p.evaluate(([u, v, up]) => {
    const g = __game;
    const s = g.sim.player;
    const L = g.sim.track.length;
    const a = g.sim.track.at((u % 1) * L, 0, {});
    s.reset(a.x, a.z, a.yaw, v);
    s.s = (u % 1) * L;
    s.lost = s.stuck = 0;
    if (up) s.body.setTranslation({ x: a.x, y: a.y + up, z: a.z }, true);
    s.readBody();
    const R = g.stage.render;
    g.stage.render = () => {};
    s.controls.throttle = 1;
    for (let k = 0; k < 8; k++) g.frame(1 / 60);
    g.stage.chase.snap(s);
    for (let k = 0; k < 2; k++) g.frame(1 / 60);
    g.stage.render = R;
    g.stage.render(1 / 60);
    const k = g.stage.canvas.toDataURL('image/jpeg', 0.9);
    return [k, `${g.stage.renderer.info.render.calls}`];
  }, [u, +(E.SPEED ?? 26), +(E.UP ?? 0)]);
  fs.writeFileSync(path.join(out, `${u.toFixed(4)}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  void info;
}
await b.close();
srv.close();
