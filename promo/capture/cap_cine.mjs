// Clean cinematic sequences. node cap_cine.mjs <out> probe [shots]   → three stills per shot for review
//                             node cap_cine.mjs <out> rec name:frames[:from] ...  → 60 fps JPEG sequences
import fs from 'node:fs';
import { startGame } from './lib.mjs';
const [OUT, mode = 'probe', ...rest] = process.argv.slice(2);
const { page, close, cdp } = await startGame({ w: 1920, h: 1080 });
await page.addScriptTag({ path: 'caplib.js' });
await page.addScriptTag({ path: 'cinelib.js' });
const save = (file, url) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
if (mode === 'probe') {
  fs.mkdirSync(OUT, { recursive: true });
  const names = rest.length ? rest : await page.evaluate(() => Object.keys(CI.shots));
  for (const n of names) {
    const info = await page.evaluate((n) => CI.begin(n), n);
    for (const k of [0.1, 0.45, 0.85]) {
      const url = await page.evaluate(([k, d]) => { CI.seek(k * d - 0.05); CI.frame(1 / 60, 0, true); CI.frame(1 / 60, 0, true); return CI.frame(1 / 60, 0.85); }, [k, info.dur]);
      save(`${OUT}/${n}_${Math.round(k * 100)}.jpg`, url);
    }
    console.log('probe', n, JSON.stringify(info));
  }
} else {
  for (const spec of rest) {
    const [n, frames, from = '0', as = n, fps = '60'] = spec.split(':');
    const dir = `${OUT}/${as}`; fs.mkdirSync(dir, { recursive: true });
    await page.evaluate(([n, from]) => { CI.begin(n); CI.seek(+from); CI.frame(1 / 60, 0, true); }, [n, from]);
    const t0 = Date.now();
    for (let i = 0; i < +frames; i++) {
      const url = await page.evaluate((fps) => CI.frame(1 / fps, 0.92), +fps);
      save(`${dir}/c_${String(i).padStart(5, '0')}.jpg`, url);
      if (i % 4 === 3) await cdp.send('HeapProfiler.collectGarbage');     // canvas read-backs pile up otherwise (tens of MB a frame)
      if (i % 30 === 29) console.log(`  ${as} ${i + 1}/${frames}, ${((Date.now() - t0) / (i + 1)) | 0} ms/frame`);
    }
    fs.writeFileSync(`${dir}/log.json`, JSON.stringify(Array.from({ length: +frames }, (_, i) => ({ f: i }))));
    console.log('done', as);
  }
}
await close();
