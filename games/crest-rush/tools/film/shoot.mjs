// 拍宣傳片的素材：node tools/film/shoot.mjs <輸出資料夾> <鏡頭,鏡頭> [--n 6] [--size 1920x1080] [--fps 60]
// --n 只挑幾格（試鏡用）。需要 dev server 在 5199
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { CINE } from './shots.js';
const { chromium } = createRequire('/opt/')('playwright');
const A = process.argv.slice(2);
const opt = (k, d) => (A.includes(`--${k}`) ? A[A.indexOf(`--${k}`) + 1] : d);
const [out, names] = A;
const [w, h] = opt('size', '1920x1080').split('x').map(Number);
const fps = +opt('fps', 60);
const n = +opt('n', 0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const name of names.split(',')) {
  const S = CINE[name];
  const t0 = Date.now();
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', (e) => console.log(name, 'ERR', e.stack.slice(0, 400)));
  await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5199}/tools/film/stage.html?shot=${name}`);
  await p.waitForFunction(() => window.done, null, { timeout: 90000 });
  const dir = `${out}/${name}`;
  fs.mkdirSync(dir, { recursive: true });
  const t1 = Date.now();
  const total = Math.round(S.len * fps);
  const pick = n ? new Set(Array.from({ length: n }, (_, i) => Math.round((i * (total - 1)) / (n - 1)))) : null;
  for (let i = 0; i < total; i++) {
    const draw = !pick || pick.has(i);
    const d = await p.evaluate(([k, draw]) => window.step(k, draw), [i ? 60 / fps : 0, draw]);
    if (d) fs.writeFileSync(`${dir}/${String(i).padStart(4, '0')}.jpg`, Buffer.from(d.split(',')[1], 'base64'));
  }
  console.log(name, `準備 ${((t1 - t0) / 1000).toFixed(1)}s，拍 ${((Date.now() - t1) / 1000).toFixed(1)}s`, JSON.stringify(await p.evaluate(() => window.info())));
  await p.close();
}
await b.close();
