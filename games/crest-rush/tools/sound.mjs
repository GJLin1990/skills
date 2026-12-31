// 聲音測試：用不同取樣率的裝置（手機多半 48kHz）走一遍真實的「點一下 → 標題 → 比賽」，確認配樂與音效真的有輸出
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const url = pathToFileURL(path.resolve(import.meta.dirname, '../release/ZOOM.html')).href + '?qa';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required'] });

async function run(rate) {
  const c = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const p = await c.newPage();
  const bad = [];
  p.on('console', (m) => ['warning', 'error'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text()) && bad.push(m.text().slice(0, 160)));
  p.on('pageerror', (e) => bad.push(e.message.slice(0, 160)));
  await p.addInitScript((r) => {
    const A = window.AudioContext;
    window.AudioContext = class extends A {
      constructor(o) {
        super({ ...o, sampleRate: r });
      }
    };
  }, rate);
  await p.goto(url);
  await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await p.waitForTimeout(2500);
  // Logo 動畫還在的時候，主題曲不能先出聲
  await p.evaluate(() => {
    window.__logo = { early: 0, gone: 0, song: 0 };
    const id = setInterval(() => {
      const L = window.__logo;
      const on = !!document.getElementById('cavis-splash');
      const song = !!__game.audio?.score?.src;
      if (on && song) L.early++;
      if (!on && !L.gone) L.gone = performance.now();
      if (song && !L.song) L.song = performance.now();
      if (L.gone && L.song) clearInterval(id);
    }, 20);
  });
  await p.touchscreen.tap(420, 200);
  await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  const ok = await p.evaluate(() => {
    const g = window.__game;
    g.autoQ = false;
    g.stage.render = () => {}; // 只測聲音，不用畫
    const A = g.audio;
    if (!A?.score) return false;
    window.lev = {};
    for (const k of ['musicBus', 'loopBus', 'master']) {
      const n = A.ctx.createAnalyser();
      n.fftSize = 8192;
      A[k].connect(n);
      window.lev[k] = () => {
        const d = new Float32Array(8192);
        n.getFloatTimeDomainData(d);
        return +Math.sqrt(d.reduce((a, v) => a + v * v, 0) / 8192).toFixed(4);
      };
    }
    return true;
  });
  // 音樂有側鏈起伏，連讀 12 次取最大值
  const read = () =>
    p.evaluate(async () => {
      const o = { 狀態: __game.audio.ctx.state, 曲: __game.audio.score.mode, 音樂: 0, 引擎與水聲: 0, 總輸出: 0 };
      for (let i = 0; i < 12; i++) {
        o.音樂 = Math.max(o.音樂, lev.musicBus());
        o.引擎與水聲 = Math.max(o.引擎與水聲, lev.loopBus());
        o.總輸出 = Math.max(o.總輸出, lev.master());
        await new Promise((r) => setTimeout(r, 90));
      }
      return o;
    });
  const out = {};
  if (ok) {
    await p.waitForTimeout(1500);
    out.標題 = await read();
    const l = await p.evaluate(() => window.__logo);
    out.動畫 = l.early ? '主題曲太早放' : l.song ? `動畫消失後 ${Math.round(l.song - l.gone)} 毫秒開始放` : '主題曲沒有放';
    if (l.early || !l.song) bad.push(out.動畫);
    await p.tap('[data-act=race]');
    await p.waitForTimeout(500);
    await p.tap('.mapcard');
    await p.waitForFunction(() => __game.state === 'select' && !__game.busy, null, { timeout: 60000 });
    await p.tap('[data-act=go]');
    await p.waitForTimeout(1200);
    out.嗆聲 = await read();
    await p.tap('[data-act=skip]');
    await p.waitForFunction(() => __game.state === 'race', null, { timeout: 30000 });
    await p.waitForTimeout(2500);
    out.比賽 = await read();
  }
  await c.close();
  const pass = ok && !bad.length && out.標題.音樂 > 0.004 && out.比賽.音樂 > 0.015 && out.比賽.引擎與水聲 > 0.002;
  console.log(pass ? 'PASS' : 'FAIL', rate + 'Hz', JSON.stringify(out), bad.join(' | '));
  return pass;
}
const all = await Promise.all([48000, 44100, 24000].map(run));
await b.close();
process.exit(all.every(Boolean) ? 0 : 1);
