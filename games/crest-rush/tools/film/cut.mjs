// 剪接：node tools/film/cut.mjs <素材資料夾> <輸出.mp4> 　或加 --stills 1.2,3.4（秒）只輸出幾張看看
// 每一格都是時間算出來的，所以可以分三頁同時畫。聲音另外用 mix.py 混
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { TOTAL, FPS } from './edl.js';
const { chromium } = createRequire('/opt/')('playwright');
const [clips, out, ...rest] = process.argv.slice(2);
const opt = (k, d) => (rest.includes(`--${k}`) ? rest[rest.indexOf(`--${k}`) + 1] : d);
const here = import.meta.dirname;
const dirs = clips.split(','); // 前面的優先，沒有就往後找（正式素材,試拍素材）
const find = (p) => dirs.map((d) => path.join(d, p)).find((f) => fs.existsSync(f));
const info = {};
for (const d of [...dirs].reverse()) for (const n of fs.existsSync(d) ? fs.readdirSync(d) : []) { const q = path.join(d, n); if (fs.statSync(q).isDirectory()) { const l = fs.readdirSync(q).filter((f) => /^\d+\.jpg$/.test(f)).sort(); if (l.length) info[n] = l; } }
const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const f = u === '/' ? path.join(here, 'cut.html') : u.startsWith('/film/') ? path.join(here, path.basename(u)) : u.startsWith('/game/') ? path.join(here, '../../src', u.slice(6)) : u.startsWith('/clips/') ? find(u.slice(7)) : null;
  if (u === '/info') return r.end(JSON.stringify(info));
  if (!f || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', type[path.extname(f)] ?? 'application/octet-stream');
  fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.on('listening', r));
const b = await chromium.launch();
const open = async () => { const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', (e) => console.log('ERR', e.stack.slice(0, 300))); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.ok, null, { timeout: 60000 }); return p; };
const st = opt('stills', '');
if (st) {
  const p = await open();
  fs.mkdirSync(out, { recursive: true });
  for (const s of st.split(',')) fs.writeFileSync(`${out}/${(+s).toFixed(2).padStart(5, '0')}.jpg`, Buffer.from(await p.evaluate((f) => window.grab(f), Math.round(s * FPS)), 'base64'));
} else {
  const P = await Promise.all(Array.from({ length: +opt('jobs', 3) }, open));
  const [from, to] = opt('range', `0:${TOTAL}`).split(':').map(Number);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', opt('crf', '17'), '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let i = from; i < to; i += P.length) {
    const g = await Promise.all(P.map((p, k) => (i + k < to ? p.evaluate((f) => window.grab(f), i + k) : null)));
    for (const s of g) if (s && !ff.stdin.write(Buffer.from(s, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r));
    if ((i - from) % 300 < P.length) console.log(i, '/', to, `${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
}
await b.close();
srv.close();
