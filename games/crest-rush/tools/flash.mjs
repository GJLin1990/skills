// 自動調整解析度時，畫面不可以閃黑：node tools/flash.mjs [網址]
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const url = process.argv[2] ?? 'http://127.0.0.1:5199/?qa';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 640, height: 300 } });
await p.goto(url);
await p.waitForFunction(() => window.__ready, null, { timeout: 45000 });
const out = await p.evaluate(() => {
  const g = window.__game;
  window.CavisSplash.kill();
  g.stopLoop();
  g.autoQ = true;
  const gl = g.stage.renderer.getContext();
  const px = new Uint8Array(4);
  // 畫完一格後，直接看瀏覽器要拿去顯示的那張畫布亮不亮
  const lit = () => {
    let n = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (let i = 1; i < 6; i++) for (let j = 1; j < 4; j++) {
      gl.readPixels((gl.drawingBufferWidth * i) / 6, (gl.drawingBufferHeight * j) / 4, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      n += px[0] + px[1] + px[2] > 24;
    }
    return n;
  };
  const go = (ft) => {
    const w = gl.drawingBufferWidth;
    Object.assign(g.stage, { ft, adaptT: 2, goodT: 9 });
    g.frame(1 / 60);
    return [w, gl.drawingBufferWidth, lit()];
  };
  g.frame(1 / 60);
  g.frame(1 / 60);
  return { state: g.state, 平常: lit(), 調低: go(0.022), 調高: go(0.012) };
});
const ok = out.平常 > 10 && [out.調低, out.調高].every(([a, c, n]) => a !== c && n > 10);
console.log(JSON.stringify(out), ok ? 'PASS' : 'FAIL');
await b.close();
process.exit(ok ? 0 : 1);
