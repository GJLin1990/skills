// 命中小視窗有沒有真的畫出來：node tools/pip.mjs [畫質 0-2] [地圖] [截圖資料夾]
// 打中最近與最遠的對手各一次，中途調解析度、關後製，量框裡的亮度與變化。
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const [q = '1', map = 'forest', shots = ''] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: +(process.env.DPR ?? 1) });
await c.addInitScript((qq) => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: 'forest', char: 'shiba', opts: { quality: qq } })), q);
const p = await c.newPage();
const bad = [];
p.on('pageerror', (e) => bad.push(e.message));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text()) && bad.push(m.text().slice(0, 200)));
await p.goto(process.env.URL ?? 'http://127.0.0.1:5199/?qa');
await p.waitForFunction(() => window.__game, null, { timeout: 25000 });
await p.evaluate(() => window.CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 25000 });
await p.evaluate(() => { const g = window.__game; g.stopLoop(); g.autoQ = false; g.autopilot = true; g.frame(1 / 60); });
await p.tap('[data-act=item]');
await p.evaluate((m) => window.__game.pickMap(m), map);
await p.waitForFunction((m) => window.__game.state === 'select' && !window.__game.busy && window.__game.sim.map.id === m, map, { timeout: 40000 });
await p.evaluate(() => { const g = window.__game; g.action('go'); g.action('skip'); });
const run = (n) => p.evaluate((n) => { const g = window.__game; const { stage: S } = g; const R = S.render; S.render = () => {}; for (let i = 0; i < n; i++) g.frame(1 / 60); S.render = R; }, n);
await run(60 * 13);
let ok = true;
const only = process.env.CASES?.split(',');
for (const [name, far, prep] of [['最近', false, ''], ['最遠', true, ''], ['調解析度', true, 'scale'], ['關後製', false, 'post']].filter((x) => !only || only.includes(x[0]))) {
  const r = await p.evaluate(([far, prep]) => {
    const g = window.__game;
    const { sim, stage: S } = g;
    const me = sim.player;
    for (const s of sim.list) s.safe = s.out = s.ghost = s.shield = s.big = 0;
    const l = sim.list.filter((s) => s !== me).sort((a, b) => Math.hypot(a.p.x - me.p.x, a.p.z - me.p.z) - Math.hypot(b.p.x - me.p.x, b.p.z - me.p.z));
    const o = far ? l.at(-1) : l[0];
    if (prep === 'scale') { S.scale = 0.7; S.resize(); }
    if (prep === 'post' && S.post) S.dropPost();
    g.lastHit = null;
    sim.store.hurt(o, 'banana', me);
    const gl = S.renderer.getContext();
    const out = [];
    for (let i = 0; i < 12; i++) {
      g.frame(1 / 20);
      if (i % 4 !== 3 || !S.pipBox) continue;
      const k = S.renderer.getPixelRatio();
      const [x, y, w, h] = S.pipBox.map((v) => v * k);
      const W = Math.floor(w), H = Math.floor(h);
      const read = () => {
        const a = new Uint8Array(W * H * 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(Math.ceil(x), Math.ceil(gl.drawingBufferHeight - y - h), W, H, gl.RGBA, gl.UNSIGNED_BYTE, a);
        return a;
      };
      const px = read();
      S.pip.quad.visible = false;
      S.render(0);
      const bg = read();
      S.pip.quad.visible = true;
      let diff = 0;
      for (let j = 0; j < px.length; j++) diff += Math.abs(px[j] - bg[j]);
      diff /= (px.length / 4) * 3;
      let m = 0, v = 0;
      for (let j = 0; j < px.length; j += 4) m += px[j] + px[j + 1] + px[j + 2];
      m /= (px.length / 4) * 3;
      for (let j = 0; j < px.length; j += 4) v += ((px[j] + px[j + 1] + px[j + 2]) / 3 - m) ** 2;
      out.push([Math.round(m), Math.round(Math.sqrt(v / (px.length / 4))), Math.round(diff)]);
    }
    g.frame(1 / 60);
    // 每一格都要先清空，不然會疊出殘影
    // 先把小視窗塗成洋紅色、深度塗到最前面：有清空的話一點都不會剩下
    let clean = true;
    if (S.pipBox) {
      const { renderer: R, pip } = S;
      const { color, depth } = R.state.buffers;
      R.setRenderTarget(pip.rt);
      depth.setMask(true); depth.setClear(0); color.setClear(1, 0, 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      depth.setClear(1); color.setClear(0, 0, 0, 1);
      R.setRenderTarget(null);
      pip.flip = 0;
      S.render(0);
      const k = R.getPixelRatio();
      const [x, y, w, h] = S.pipBox.map((v) => v * k);
      const a = new Uint8Array(Math.floor(w) * Math.floor(h) * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(Math.ceil(x), Math.ceil(gl.drawingBufferHeight - y - h), Math.floor(w), Math.floor(h), gl.RGBA, gl.UNSIGNED_BYTE, a);
      let n = 0;
      for (let j = 0; j < a.length; j += 4) if (a[j] > 190 && a[j + 1] < 110 && a[j + 2] > 190) n++;
      clean = n / (a.length / 4) < 0.02;
    }
    return { clean, d: Math.round(Math.hypot(o.p.x - me.p.x, o.p.z - me.p.z)), who: o.char.id, on: !!S.pip.on, box: S.pipBox?.map(Math.round), out };
  }, [far, prep]);
  if (shots) await p.screenshot({ path: `${shots}/pip-${q}-${name}.png` });
  const good = r.clean && r.on && r.out.length === 3 && r.out.every(([m, s, d]) => m > 25 && s > 12 && d > 12);
  ok &&= good;
  console.log(`畫質${q} ${map} ${name} ${r.d}公尺 ${r.who} 亮度/變化/跟背後的差 ${JSON.stringify(r.out)} ${good ? 'OK' : r.clean ? '沒有畫面' : '會有殘影'}`);
  await run(150);
}
console.log(ok && !bad.length ? 'PASS' : 'FAIL', [...new Set(bad)].join('｜'));
await b.close();
process.exit(ok && !bad.length ? 0 : 1);
