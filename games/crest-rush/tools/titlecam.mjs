// 標題、開場、終點的環繞鏡頭有沒有穿過東西：把近平面推到 2.4 公尺再畫一次，會消失的像素就是貼在鏡頭前的東西
// 用法：node tools/titlecam.mjs <地圖> [秒數] [title|finish|intro] [存圖資料夾]（要先開 npm run dev -- --port 5199）
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const [map = 'tale', secs = '110', mode = 'title', dir = '', url = process.env.URL ?? 'http://127.0.0.1:5199/?qa'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: 406, height: 188 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
await c.addInitScript((m) => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: m, times: { [m]: 'day' }, opts: { quality: 0 } })), map);
const p = await c.newPage();
p.on('pageerror', (e) => console.log(e.stack.slice(0, 300)));
await p.goto(url);
await p.waitForFunction(() => window.__game);
await p.evaluate(() => CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
const r = await p.evaluate(
  ([secs, mode, keep, at]) => {
    const g = __game;
    g.stopLoop();
    g.autoQ = false;
    const S = g.stage;
    const R = S.render;
    const C = S.camera;
    const cv = S.renderer.domElement;
    const t = Object.assign(document.createElement('canvas'), { width: 64, height: 30 });
    const x = t.getContext('2d', { willReadFrequently: true });
    const shot = () => (x.drawImage(cv, 0, 0, 64, 30), x.getImageData(0, 0, 64, 30).data);
    const step = (n) => {
      S.render = () => {};
      for (let k = 0; k < n; k++) g.frame(1 / 60);
      S.render = R;
    };
    if (mode !== 'title') {
      g.startRace({ mode: 'race' });
      g.autopilot = true;
      g.skipTalk?.();
      if (mode === 'finish') {
        // 把自己放到最後一圈、終點前面一點點，真的衝過線
        for (let k = 0; k < 60 && g.state !== 'race'; k++) step(60);
        step(60 * at);
        const me = g.sim.player;
        g.sim.laps = me.lap + 1;
        for (let k = 0; k < 130 && g.state === 'race'; k++) step(30);
      }
    }
    const o = [];
    const T0 = performance.now();
    for (let i = 0; i < secs * 2; i++) {
      step(29);
      g.frame(1 / 60);
      const url = keep ? cv.toDataURL('image/jpeg', 0.8) : '';
      S.render(0);
      const a = shot();
      const near = C.near;
      C.near = 2.4;
      C.updateProjectionMatrix();
      S.render(0);
      const d = shot();
      C.near = near;
      C.updateProjectionMatrix();
      let n = 0;
      for (let j = 0; j < a.length; j += 4) n += Math.abs(a[j] - d[j]) + Math.abs(a[j + 1] - d[j + 1]) + Math.abs(a[j + 2] - d[j + 2]) > 40;
      o.push([+((i + 1) / 2).toFixed(1), Math.round((n / 1920) * 100), mode === 'title' ? g.cine.k % 4 : ['intro', 'finish', 'result'].indexOf(g.state), C.position.toArray().map((v) => +v.toFixed(1)).join(','), url]);
      if (performance.now() - T0 > 80000) break;
    }
    return o;
  },
  [+secs, mode, !!dir, 2],
);
const bad = r.filter((d) => d[1] >= 12);
console.log(`${map} ${mode}：看了 ${r.length / 2} 秒，被東西擋住（≥12%）${bad.length / 2} 秒，最嚴重 ${Math.max(...r.map((d) => d[1]))}%`);
console.log([0, 1, 2, 3].map((k) => `鏡位${k} ${bad.filter((d) => d[2] === k).length}/${r.filter((d) => d[2] === k).length}`).join('　'));
if (dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const d of bad.sort((a, b) => b[1] - a[1]).slice(0, 12)) fs.writeFileSync(`${dir}/${map}-${d[1]}-${d[0]}.jpg`, Buffer.from(d[4].split(',')[1], 'base64'));
}
await b.close();
