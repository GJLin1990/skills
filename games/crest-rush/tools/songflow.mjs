// 配樂流程：真的從標題走到比賽，確認每個畫面放對歌、來回換地圖取樣都先算好（比賽中不能臨時算，會卡）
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
  const make = A.ctx.createBuffer.bind(A.ctx);
  let late = 0;
  A.ctx.createBuffer = (...a) => (late++, make(...a));
  const mb = () => [...M.cache.values()].reduce((s, v) => s + v.length * v.numberOfChannels * 4, 0) / 1048576;
  const an = A.ctx.createAnalyser();
  an.fftSize = 8192;
  A.musicBus.connect(an);
  const level = async () => {
    let m = 0;
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 90));
      M.tick();
      const d = new Float32Array(8192);
      an.getFloatTimeDomainData(d);
      m = Math.max(m, Math.sqrt(d.reduce((a, v) => a + v * v, 0) / 8192));
    }
    return m;
  };
  for (const map of ['forest', 'city', 'tale', 'sea', 'forest', 'city']) {
    await A.prepare(map);
    for (const [mode, key] of [['title', 'zoom'], ['select', map], ['race', map], ['final', map], ['result', map]]) {
      late = 0;
      A.music(mode, map);
      const t0 = performance.now();
      M.tick(4); // 一次排四秒，看排程要花多久
      const cost = performance.now() - t0;
      M.next = 0;
      const lv = await level();
      out.push({ map, mode, ok: M.key === key && !late && !M.queue.length && lv > 0.008, key: M.key, late, lv: +lv.toFixed(3), cost: +cost.toFixed(1), mb: +mb().toFixed(1) });
    }
  }
  return out;
});
await b.close();
for (const x of r) console.log(x.ok ? 'PASS' : 'FAIL', x.map, x.mode, `放的是 ${x.key}　臨時算 ${x.late}　音量 ${x.lv}　排 4 秒花 ${x.cost} ms　取樣佔 ${x.mb} MB`);
if (bad.length) console.log('錯誤', bad.join(' | '));
process.exit(bad.length || r.some((x) => !x.ok) ? 1 : 0);
