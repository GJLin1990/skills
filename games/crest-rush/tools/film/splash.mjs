// 影片最前面的工作室開場動畫：直接播 src/splash.html（跟遊戲裡同一段，不改），一格一格拍下來，聲音也用它自己的樂譜算出來
// node tools/film/splash.mjs <輸出資料夾> [--frames 252]　輸出 0000.jpg… 和 splash.wav
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/opt/')('playwright');
const out = process.argv[2];
const n = Number(process.argv[4] ?? 252);
fs.mkdirSync(out, { recursive: true });
const html = fs.readFileSync(new URL('../../src/splash.html', import.meta.url), 'utf8');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 864, height: 486 }, deviceScaleFactor: 1920 / 864 });
p.on('pageerror', (e) => console.log('ERR', e.message));
// 聲音：把即時的播放器換成離線算的，樂譜一樣
await p.addInitScript(() => {
  window.AudioContext = class { constructor() { const c = new OfflineAudioContext(2, 48000 * 7.5, 48000); Object.defineProperty(c, 'state', { value: 'running' }); c.close = async () => {}; window.__oc = c; return c; } };
});
await p.goto('about:blank');
await p.setContent(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;600&display=swap"><body style="margin:0;font-family:'Noto Sans TC',sans-serif">${html}</body></html>`, { waitUntil: 'load' });
await p.evaluate(async () => { await Promise.all([document.fonts.load('600 52px Fraunces', 'Cavis'), document.fonts.load('400 14px "Noto Sans TC"', document.querySelector('.cv-slo').textContent)]); });
console.log('字型', await p.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`).filter((v, i, a) => a.indexOf(v) === i).join('、')));
console.log(await p.evaluate(() => document.querySelector('.cv-in').textContent.trim().replace(/\s+/g, ' ')));
const wav = await p.evaluate(async () => {
  window.setTimeout = () => 0; // 只要它開始，不要它自己收場
  CavisSplash.play();
  const buf = await window.__oc.startRendering();
  const a = new Float32Array(buf.length * 2);
  for (const c of [0, 1]) { const d = buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)); for (let i = 0; i < d.length; i++) a[i * 2 + c] = d[i]; }
  const u = new Uint8Array(a.buffer); let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
});
const pcm = Buffer.from(wav, 'base64'); const h = Buffer.alloc(44);
h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(384000, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
fs.writeFileSync(`${out}/splash.wav`, Buffer.concat([h, pcm]));
for (let f = 0; f < n; f++) {
  await p.evaluate(async (ms) => { window.__an ??= document.getAnimations(); for (const a of window.__an) { a.pause(); a.currentTime = ms; } await new Promise((r) => requestAnimationFrame(r)); }, (f / 60) * 1000);
  await p.screenshot({ path: `${out}/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 96 });
}
console.log(n, '格');
await b.close();
