// 配樂流程：真的從標題走到比賽，確認每個畫面放對歌、載入時就解碼好（比賽中不能臨時解，會卡）、最後一圈真的變快
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const url = pathToFileURL(path.resolve(import.meta.dirname, '../release/ZOOM.html')).href + '?qa';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 } });
const bad = [];
p.on('pageerror', (e) => bad.push(e.message.slice(0, 160)));
await p.goto(url);
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
const r = await p.evaluate(async () => {
  const g = window.__game;
  g.stage.render = () => {};
  g.autoQ = false;
  const A = g.audio;
  await A.ctx.resume();
  const M = A.score;
  const out = [];
  const mb = () => [...M.songs.values()].reduce((s, v) => s + (v.length ?? 0) * 8, 0) / 1048576;
  const an = A.ctx.createAnalyser();
  an.fftSize = 8192;
  A.musicBus.connect(an);
  const level = async () => {
    let m = 0;
    for (let i = 0; i < 14; i++) {
      await new Promise((r) => setTimeout(r, 90));
      const d = new Float32Array(8192);
      an.getFloatTimeDomainData(d);
      m = Math.max(m, Math.sqrt(d.reduce((a, v) => a + v * v, 0) / 8192));
    }
    return m;
  };
  for (const map of ['forest', 'city', 'tale', 'sea', 'huadong', 'egypt', 'ruins', 'snow', 'forest', 'city']) {
    await A.prepare(map);
    for (const [mode, key] of [['title', 'title'], ['select', map], ['race', map], ['final', map], ['result', map]]) {
      const had = !!M.songs.get(key)?.length;
      const src = M.src;
      const on = M.mode === mode && M.key === key; // 已經在放同一首就不該重來
      A.music(mode, map);
      A.tickMusic(null);
      const lv = await level();
      const rate = M.src?.playbackRate.value ?? 0;
      const want = mode === 'final' ? 1.06 : 1;
      const goes = on || ['final', 'result'].includes(mode) ? M.src === src : M.src !== src; // 最後一圈與結算接著放，其他從頭
      out.push({ map, mode, ok: M.key === key && had && lv > 0.012 && lv < 0.09 && Math.abs(rate - want) < 0.01 && goes, key: M.key, had, lv: +lv.toFixed(3), rate: +rate.toFixed(3), goes, mb: +mb().toFixed(1) });
    }
  }
  return out;
});
await b.close();
for (const x of r) console.log(x.ok ? 'PASS' : 'FAIL', x.map, x.mode, `放的是 ${x.key}　先解碼好 ${x.had}　音量 ${x.lv}　速度 ${x.rate}　接續 ${x.goes}　記憶體 ${x.mb} MB`);
if (bad.length) console.log('錯誤', bad.join(' | '));
process.exit(bad.length || r.some((x) => !x.ok) ? 1 : 0);
