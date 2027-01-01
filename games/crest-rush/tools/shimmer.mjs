// 量「模型邊緣亂跳」：node tools/shimmer.mjs <地圖> <畫質 0-2> <起 0-1> <迄 0-1> <幾個點> [截圖資料夾]
// 一格一格往前開，每一格都另外用三倍解析度畫一張當標準答案；和標準答案的差距在兩格之間忽大忽小，就是眼睛看到的閃爍。
// 真的在移動的東西不會算進來。DPR=畫面倍率（0.81 = 手機跑不動時的最低解析度）、AA=smaa|msaa、U=指定位置。需要 dev server 在 5199。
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

await p.evaluate(([ss, aa]) => {
  const g = __game; g.action('go'); g.action('skip');
  const S = g.stage; const R = S.render;
  window.adv = (f) => { S.render = () => {}; for (let i = 0; i < f; i++) g.frame(1 / 60); S.render = R; };
  const cv = S.renderer.domElement; const K = 3; const c = document.createElement('canvas'); const x = c.getContext('2d', { willReadFrequently: true });
  const comp = S.post?.composer; const sma = comp?.passes[2];
  const shot = (k) => { S.q.dpr = ss * k; S.scale = 1; S.resize(); if (comp) { comp.multisampling = k === 1 && aa === 'msaa' ? 4 : 0; if (sma) { sma.enabled = !(k === 1 && aa === 'msaa'); comp.passes[1].renderToScreen = !sma.enabled; } } R.call(S, 0); c.width = cv.width; c.height = cv.height; x.drawImage(cv, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
  window.seq = (n) => {
    let W, H, sum, prev; let bad = 0, tot = 0; let pic;
    for (let f = 0; f < n; f++) {
      adv(1); const a = shot(1); W = a.width; H = a.height; const r = shot(K); const e = new Float32Array(W * H * 3); sum ??= new Float32Array(W * H);
      const rw = r.width; const fx = rw / W; const fy = r.height / H;
      for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) { const i = y * W + q; let t0 = 0, t1 = 0, t2 = 0, m = 0; for (let v = Math.round(y * fy); v < Math.round((y + 1) * fy); v++) for (let u = Math.round(q * fx); u < Math.round((q + 1) * fx); u++) { const j = (v * rw + u) * 4; t0 += r.data[j]; t1 += r.data[j + 1]; t2 += r.data[j + 2]; m++; } e[i * 3] = a.data[i * 4] - t0 / m; e[i * 3 + 1] = a.data[i * 4 + 1] - t1 / m; e[i * 3 + 2] = a.data[i * 4 + 2] - t2 / m; }
      if (prev) { for (let i = 0; i < W * H; i++) { const d = Math.abs(e[i * 3] - prev[i * 3]) + Math.abs(e[i * 3 + 1] - prev[i * 3 + 1]) + Math.abs(e[i * 3 + 2] - prev[i * 3 + 2]); sum[i] += d; if (d > 60) bad++; } tot += W * H; }
      prev = e; if (f === n - 1) pic = a;
    }
    const o = new ImageData(W, H); let s = 0;
    for (let i = 0; i < W * H; i++) { const v = sum[i] / (n - 1); s += v; const l = (pic.data[i * 4] + pic.data[i * 4 + 1] + pic.data[i * 4 + 2]) / 9; o.data[i * 4] = l + Math.min(190, v * 3); o.data[i * 4 + 1] = l + Math.max(0, v * 3 - 190); o.data[i * 4 + 2] = l; o.data[i * 4 + 3] = 255; }
    c.width = W; c.height = H; x.putImageData(pic, 0, 0); const A = c.toDataURL('image/jpeg', 0.92); x.putImageData(o, 0, 0);
    return { bad: (bad / tot) * 100, avg: s / (W * H), A, B: c.toDataURL('image/jpeg', 0.92) };
  };
}, [+(process.env.DPR ?? 0.81), process.env.AA ?? 'smaa']);
let tb = 0, ta = 0, k = 0; const line = [];
const list = (process.env.U ?? '').split(',').filter(Boolean).map(Number);
const us = list.length ? list : Array.from({ length: +n }, (_, i) => +from + ((+to - +from) * (i + 0.5)) / +n);
for (const u of us) {
  const r = await p.evaluate((v) => { const g = __game; const L = g.sim.track.length; let was = g.sim.player.s; for (let k = 0; k < 9000; k++) { adv(1); const s = g.sim.player.s; if (was < v * L && s >= v * L && s - was < 60) break; was = s; } return seq(5); }, u);
  tb += r.bad; ta += r.avg; k++; line.push(`${u.toFixed(3)}:${r.bad.toFixed(2)}`);
  if (dir) { fs.writeFileSync(`${dir}/${map}-${u.toFixed(3)}-a.jpg`, Buffer.from(r.A.split(',')[1], 'base64')); fs.writeFileSync(`${dir}/${map}-${u.toFixed(3)}-b.jpg`, Buffer.from(r.B.split(',')[1], 'base64')); }
}
console.log(`${map} dpr ${process.env.DPR ?? 0.81} ${process.env.AA ?? 'smaa'}｜亂跳的像素 ${(tb / k).toFixed(2)}%　平均 ${(ta / k).toFixed(2)}｜${line.join(' ')}`);
await b.close();
