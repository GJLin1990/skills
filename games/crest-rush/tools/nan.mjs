// 找「不是數字」的像素：node tools/nan.mjs <地圖> 1 <起 0-1> <迄 0-1> - [截圖資料夾]
// 只能用畫質 1（畫質 2 的多重取樣畫面讀不出來）。每一格都把後製之前的畫面讀出來，數 NaN、無限大、負的與過亮的像素。一個 NaN 進了光暈，就會變成一大塊破圖。
// 會模擬手機晶片比較粗的 sin/cos（PHONE=0 關掉）。SEC=跑幾秒。需要 dev server 在 5199。
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PW ?? '/opt/')('playwright');
const [map, q = '1', from = '0', to = '1', n = '12', dir = ''] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: 640, height: 296 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
await c.addInitScript(([qq, m, t]) => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: m, times: { [m]: t }, opts: { quality: qq } })), [q, map, process.env.TIME ?? (map === 'city' ? 'night' : 'day')]);
const p = await c.newPage();
// 模擬手機晶片：sin/cos 可能比 1 大一點點，pow 遇到負數就是 NaN，normalize(0) 也是 NaN
if (process.env.PHONE !== '0') await c.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype; const o = P.shaderSource;
  const inj = `\n#define sin(x) (sin(x) * 1.000002)\n#define cos(x) (cos(x) * 1.000002)\n`;
  P.shaderSource = function (sh, src) { const k = src.lastIndexOf('#extension'); let at = src.startsWith('#version') ? src.indexOf('\n') + 1 : 0; if (k >= 0) at = src.indexOf('\n', k) + 1; return o.call(this, sh, src.slice(0, at) + inj + src.slice(at)); };
});
p.on('pageerror', (e) => console.log(e.stack.slice(0, 400)));
await p.goto('http://127.0.0.1:5199/?qa');
await p.waitForFunction(() => window.__game, null, { timeout: 40000 });
await p.evaluate(() => CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 40000 });
await p.evaluate((m) => { const g = __game; g.stopLoop(); g.autoQ = false; g.autopilot = true; g.frame(1 / 60); g.action('race'); g.pickMap(m); }, map);
await p.waitForFunction((m) => __game.state === 'select' && !__game.busy && __game.sim.map.id === m, map, { timeout: 40000 });

await p.evaluate(() => {
  const g = __game; g.action('go'); g.action('skip');
  const S = g.stage; const R = S.render; const gl = S.renderer.getContext();
  window.adv = (f) => { S.render = () => {}; for (let i = 0; i < f; i++) g.frame(1 / 60); S.render = R; };
  const comp = S.post.composer; const buf = comp.inputBuffer; window.seen = {};
  const pass = comp.passes[1]; const pr = pass.render;
  const half = (h) => { const e = (h >> 10) & 31; const m = h & 1023; const s = h & 0x8000 ? -1 : 1; return e === 31 ? (m ? NaN : s * Infinity) : e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * (m / 1024); };
  let A; window.out = { frames: 0, nan: 0, inf: 0, neg: 0, big: 0, max: 0 }; window.hits = [];
  pass.render = function (r, input, ...rest) {
    const W = input.width, H = input.height; A ??= new Uint16Array(W * H * 4);
    r.setRenderTarget(input); gl.readPixels(0, 0, W, H, gl.RGBA, gl.HALF_FLOAT, A);
    let n = 0, f = 0, mx = 0, big = 0, ng = 0, mi = 0, hot = 0; const where = [];
    for (let i = 0; i < W * H; i++) for (let k = 0; k < 3; k++) { const h = A[i * 4 + k]; const a = h & 0x7fff; if (a > 0x7c00) { n++; where.push(i); } else if (a === 0x7c00) { f++; where.push(i); } else { if (h & 0x8000 && a > 0x1400) { ng++; if (hits.length < 24) hits.push({ u: +(g.sim.player.s / g.sim.track.length).toFixed(3), neg: +half(h).toFixed(3), rgb: [0, 1, 2].map((q) => +half(A[i * 4 + q]).toFixed(3)), at: [[i % W, H - 1 - ((i / W) | 0)]] }); }; if (!(h & 0x8000)) { if (a > mx) { mx = a; mi = i; } if (a > 0x4e00) hot++; if (a > 0x5640) big++; } } } // 0x5640 = 100
    out.frames++; out.nan += n; out.inf += f; out.neg += ng; out.big += big; const v = half(mx); if (v > out.max) out.max = v;
    if ((n || f || v > 400) && hits.length < 24) hits.push({ u: +(g.sim.player.s / g.sim.track.length).toFixed(3), n, f, v: +v.toFixed(0), at: where.slice(0, 2).map((i) => [i % W, H - 1 - ((i / W) | 0)]) });
    (window.hot ??= []).push([v, hot]); if (v > (window.cut ?? 20)) { S.camera.updateMatrixWorld(); (window.tops ??= []).push({ u: +(g.sim.player.s / g.sim.track.length).toFixed(3), v: +v.toFixed(0), hot, at: [+((mi % W) / W).toFixed(3), +(1 - ((mi / W) | 0) / H).toFixed(3)], fr: out.frames }); }
    window.lastBad = n + f; window.lastAt = where[0]; window.WH = [W, H];
    return pr.call(this, r, input, ...rest);
  };
});
const t0 = Date.now(); let k = 0; let shots = 0;
await p.evaluate((v) => { const g = __game; const L = g.sim.track.length; let was = g.sim.player.s; for (let k = 0; k < 9000 && v > 0; k++) { adv(1); const s = g.sim.player.s; if (was < v * L && s >= v * L && s - was < 60) break; was = s; } }, +from);
let u = +from; const end = +to;
while (Date.now() - t0 < +(process.env.SEC ?? 60) * 1000) {
  const r = await p.evaluate(() => { let bad = 0; for (let i = 0; i < 4; i++) { adv(3); __game.stage.render(0); if (lastBad) { bad = lastBad; break; } } return { bad, u: __game.sim.player.s / __game.sim.track.length, pic: bad ? __game.stage.renderer.domElement.toDataURL('image/jpeg', 0.9) : 0 }; });
  if (r.bad && dir && shots < 6) fs.writeFileSync(`${dir}/${map}-${from}-${shots++}.jpg`, Buffer.from(r.pic.split(',')[1], 'base64'));
  if (+from > 0 || r.u < 0.9) { if (r.u > end || r.u < u - 0.2) break; u = r.u; }
}
const r = await p.evaluate(() => ({ out, hits, tops: (window.tops ?? []).sort((a, b) => b.v - a.v).slice(0, 12), flash: (() => { let c = 0; for (let i = 1; i < hot.length - 1; i++) if (hot[i][0] > 24 && (hot[i - 1][0] < hot[i][0] * 0.4 || hot[i + 1][0] < hot[i][0] * 0.4)) c++; return c; })(), hotf: hot.filter((h) => h[0] > 24).length }));
console.log(`${map} ${from}→${u.toFixed(3)}｜${r.out.frames} 格　NaN ${r.out.nan}　無限大 ${r.out.inf}　負的 ${r.out.neg}　超過 100 ${r.out.big}　最亮 ${r.out.max.toFixed(1)}`);
console.log(`   超過 24 的格數 ${r.hotf}　忽亮忽暗 ${r.flash}`); for (const h of r.tops) console.log('   亮點', JSON.stringify(h));
for (const h of r.hits.slice(0, 10)) console.log('  ', JSON.stringify(h));
await b.close();
