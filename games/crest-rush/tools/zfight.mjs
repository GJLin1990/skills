// 找破圖（兩片面疊在一起搶著顯示）：node tools/zfight.mjs <地圖> <畫質 0-2> <起 0-1> <迄 0-1> <幾個點> [截圖資料夾]
// 畫面凍住，只把鏡頭的近平面改一點點：位置完全不變、只有深度的取整不同，還會變色的像素就是兩片面在打架。
// 需要 dev server 在 5199。K=4 會把深度精度降成四分之一，模擬比較差的手機。
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW ?? '/opt/')('playwright');
const [map, q = '1', from = '0', to = '1', n = '12', dir = ''] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
await c.addInitScript(([qq, m, t]) => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: m, times: { [m]: t }, opts: { quality: qq } })), [q, map, process.env.TIME ?? (map === 'city' ? 'night' : 'day')]);
const p = await c.newPage();
p.on('pageerror', (e) => console.log(e.stack.slice(0, 400)));
await p.goto('http://127.0.0.1:5199/?qa');
await p.waitForFunction(() => window.__game, null, { timeout: 40000 });
await p.evaluate(() => CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 40000 });
await p.evaluate((m) => { const g = __game; g.stopLoop(); g.autoQ = false; g.autopilot = true; g.frame(1 / 60); g.action('race'); g.pickMap(m); }, map);
await p.waitForFunction((m) => __game.state === 'select' && !__game.busy && __game.sim.map.id === m, map, { timeout: 40000 });
await p.evaluate((k) => {
  const g = __game; g.action('go'); g.action('skip');
  const R = g.stage.render;
  window.adv = (f) => { g.stage.render = () => {}; for (let i = 0; i < f; i++) g.frame(1 / 60); g.stage.render = R; };
  const cv = g.stage.renderer.domElement; const W = cv.width; const H = cv.height;
  const s = Object.assign(document.createElement('canvas'), { width: W, height: H }); const x = s.getContext('2d', { willReadFrequently: true });
  const grab = () => { g.stage.render(0); x.drawImage(cv, 0, 0); return x.getImageData(0, 0, W, H).data; };
  window.probe = () => {
    const cam = g.stage.camera; const n0 = cam.near; const base = n0 / k;
    const set = (v) => { cam.near = v; cam.updateProjectionMatrix(); };
    set(base); grab(); const a = grab().slice(); const pic = cv.toDataURL('image/jpeg', 0.9);
    const acc = new Float32Array(W * H);
    for (const m of [1.0031, 1.0073, 1.0137, 1.0211, 1.0353]) { set(base * m); const d = grab(); for (let i = 0; i < acc.length; i++) { const v = Math.abs(d[i * 4] - a[i * 4]) + Math.abs(d[i * 4 + 1] - a[i * 4 + 1]) + Math.abs(d[i * 4 + 2] - a[i * 4 + 2]); if (v > acc[i]) acc[i] = v; } }
    set(n0);
    let bad = 0; const o = x.createImageData(W, H);
    for (let i = 0; i < acc.length; i++) { const v = acc[i]; if (v > 36) bad++; const l = (a[i * 4] + a[i * 4 + 1] + a[i * 4 + 2]) / 9; o.data[i * 4] = l + (v > 36 ? 200 : 0); o.data[i * 4 + 1] = l; o.data[i * 4 + 2] = l; o.data[i * 4 + 3] = 255; }
    x.putImageData(o, 0, 0);
    return { bad, pic, heat: s.toDataURL('image/jpeg', 0.9) };
  };
}, +(process.env.K ?? 1));
let worst = 0;
for (let i = 0; i < +n; i++) {
  const u = +from + ((+to - +from) * (i + 0.5)) / +n;
  const r = await p.evaluate((v) => { const g = __game; const L = g.sim.track.length; let was = g.sim.player.s; for (let k = 0; k < 9000; k++) { adv(1); const s = g.sim.player.s; if (was < v * L && s >= v * L && s - was < 60) break; was = s; } return probe(); }, u);
  worst = Math.max(worst, r.bad);
  console.log(`${map} ${u.toFixed(3)} 打架的像素 ${r.bad}`);
  if (dir) for (const k of ['pic', 'heat']) fs.writeFileSync(`${dir}/${map}-${u.toFixed(3)}-${k}.jpg`, Buffer.from(r[k].split(',')[1], 'base64'));
}
console.log(`最多 ${worst}`);
await b.close();
