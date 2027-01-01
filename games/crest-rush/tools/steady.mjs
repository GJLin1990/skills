// 鏡頭有沒有抖：連續幾格之間，鏡頭轉的角度和主角在畫面上的位置有沒有忽左忽右；標題鏡頭會不會換得太快
// node tools/steady.mjs <地圖> [title|race] [秒數] [每秒幾格，rough 是忽快忽慢]（要先開 npm run dev -- --port 5199）
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const [map = 'forest', mode = 'title', secs = '60', pace = '60'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: 480, height: 220 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
await c.addInitScript((m) => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: m, opts: { quality: 0 } })), map);
const p = await c.newPage();
p.on('pageerror', (e) => (console.log('錯誤', e.message), (process.exitCode = 1)));
await p.goto(process.env.URL ?? 'http://127.0.0.1:5199/?qa');
await p.waitForFunction(() => window.__game);
await p.evaluate(() => CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 50000 });
const r = await p.evaluate(([mode, secs, pace]) => {
  const g = __game;
  g.stopLoop();
  g.autoQ = false;
  const C = g.stage.camera;
  const V = C.position.constructor;
  g.stage.render = () => {};
  if (mode === 'race') {
    g.startRace({ mode: 'race' });
    g.autopilot = true;
    g.skipTalk?.();
    for (let i = 0; i < 1200 && g.state !== 'race'; i++) g.frame(1 / 60);
  }
  // 看兩件事：鏡頭轉動的角度、主角在畫面上的位置（換算成手機橫拿 874 寬的像素）。平滑移動的話，連續三格的變化幾乎是零
  const S = g.stage;
  const L = g.sim.track.length;
  const v = new V();
  const rows = [];
  let cut = 0, key = null, cuts = [];
  for (let i = 0; i < secs * 60; i++) {
    g.frame(pace === 'rough' ? [1 / 60, 1 / 120, 1 / 40, 1 / 60, 1 / 90][i % 5] : 1 / +pace);
    const me = mode === 'race' ? g.sim.player : S.center;
    const k = mode === 'race' ? 0 : `${g.cine.k}`;
    if (k !== key) { cut = i; if (key !== null) cuts.push(+(g.sim.t).toFixed(1)); key = k; }
    C.updateMatrixWorld();
    v.copy(S.views[g.sim.list.indexOf(me)].root.position).project(C);
    rows.push({ cut, d: C.getWorldDirection(new V()), x: v.x * 437, y: v.y * 201, u: +((((me.s % L) + L) % L) / L).toFixed(3) });
  }
  const A = [], X = [], seg = {};
  for (let i = 3; i < rows.length; i++) {
    const [a, b2, c2, d] = rows.slice(i - 3, i + 1);
    if (a.cut !== d.cut || i - d.cut < 4) continue;
    const j = d.d.clone().addScaledVector(c2.d, -3).addScaledVector(b2.d, 3).sub(a.d).length() * 57.3;
    const x = Math.hypot(d.x - 3 * c2.x + 3 * b2.x - a.x, d.y - 3 * c2.y + 3 * b2.y - a.y);
    A.push(j); X.push(x);
    if (j > 0.12 || x > 3) { const n = d.u.toFixed(2); (seg[n] ??= [0, 0, 0]); seg[n][0]++; seg[n][1] = Math.max(seg[n][1], +j.toFixed(2)); seg[n][2] = Math.max(seg[n][2], +x.toFixed(1)); }
  }
  const q = (o, f) => +[...o].sort((a, b) => a - b)[Math.floor(o.length * f)].toFixed(3);
  const quick = cuts.filter((t, i) => i && t - cuts[i - 1] < 2.5).length;
  return { 鏡頭角度: [q(A, 0.5), q(A, 0.95), q(A, 0.999)], 主角像素: [q(X, 0.5), q(X, 0.95), q(X, 0.999)], 抖的格: A.filter((j, i) => j > 0.12 || X[i] > 3).length, 共: A.length, 換鏡頭: cuts.length, 太快換: quick, 哪裡: Object.entries(seg).sort((a, b) => b[1][0] - a[1][0]).slice(0, 8).map(([k, w]) => `${k}:${w.join('/')}`).join('  ') };
}, [mode, +secs, pace]);
console.log(map, mode, pace, JSON.stringify(r));
await b.close();
