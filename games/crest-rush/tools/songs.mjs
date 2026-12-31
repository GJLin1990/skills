// 配樂檢查：把每首歌算成聲音檔，再量它們兩兩像不像、音量齊不齊　node tools/songs.mjs [輸出資料夾] [秒數]
// 像不像看三件事：節奏（一小節裡高中低頻各在什麼時候響）、音色（頻譜形狀）、和聲（用了哪些音）。1 是一模一樣
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const [dir = '', sec = '34'] = process.argv.slice(2);
const src = fs.readFileSync(process.env.SRC ?? path.resolve(import.meta.dirname, '../src/audio/music.js'), 'utf8');
const srv = http.createServer((q, r) => r.writeHead(200, { 'content-type': q.url.endsWith('.js') ? 'text/javascript' : 'text/html' }).end(q.url.endsWith('.js') ? src : '<!DOCTYPE html>'));
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const b = await chromium.launch();
const LIST = (process.env.LIST ?? 'title:sea,race:forest,race:city,race:tale,race:sea').split(',').map((x) => x.split(':'));
const NAME = { 'title:sea': '標題', 'race:forest': '森林', 'race:city': '城市', 'race:tale': '童話', 'race:sea': '海上' };
const out = await Promise.all(LIST.map(async ([mode, map]) => {
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log('錯誤', e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  const r = await p.evaluate(async ([mode, map, sec]) => {
    const { Music } = await import('/music.js');
    const SR = 44100;
    const c = new OfflineAudioContext(2, SR * sec, SR);
    const m = new Music(c, c.destination);
    m.play(mode, map);
    const t0 = performance.now();
    let n = 0;
    while (m.prepare()) n++;
    const cost = performance.now() - t0;
    m.tick(sec); // 一次排完
    const buf = await c.startRendering();
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    const N = L.length;
    const x = new Float32Array(N);
    let sq = 0;
    let peak = 0;
    for (let i = 0; i < N; i++) {
      x[i] = (L[i] + R[i]) / 2;
      sq += x[i] * x[i];
      peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    }
    // FFT
    const F = 2048;
    const H = 512;
    const win = Float32Array.from({ length: F }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / F));
    const fft = (re, im) => {
      for (let i = 1, j = 0; i < F; i++) {
        let bit = F >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) [re[i], re[j]] = [re[j], re[i]];
      }
      for (let len = 2; len <= F; len <<= 1) {
        const a = (-2 * Math.PI) / len;
        for (let i = 0; i < F; i += len) for (let k = 0; k < len / 2; k++) {
          const cr = Math.cos(a * k);
          const ci = Math.sin(a * k);
          const q = i + k + len / 2;
          const xr = re[q] * cr - im[q] * ci;
          const xi = re[q] * ci + im[q] * cr;
          re[q] = re[i + k] - xr;
          im[q] = im[i + k] - xi;
          re[i + k] += xr;
          im[i + k] += xi;
        }
      }
    };
    const bands = 24;
    const edge = Array.from({ length: bands + 1 }, (_, i) => 50 * (14000 / 50) ** (i / bands));
    const timbre = new Float64Array(bands);
    const chroma = new Float64Array(12);
    const flux = [[], [], []];
    let prev = null;
    let frames = 0;
    let cen = 0;
    for (let i = 0; i + F < N; i += H) {
      const re = new Float32Array(F);
      const im = new Float32Array(F);
      for (let k = 0; k < F; k++) re[k] = x[i + k] * win[k];
      fft(re, im);
      const mag = new Float32Array(F / 2);
      for (let k = 1; k < F / 2; k++) mag[k] = Math.hypot(re[k], im[k]);
      const e = new Float64Array(bands);
      let s = 0;
      let fs = 0;
      for (let k = 1; k < F / 2; k++) {
        const hz = (k * SR) / F;
        const j = Math.floor((bands * Math.log(hz / 50)) / Math.log(280));
        if (j >= 0 && j < bands) e[j] += mag[k] ** 2;
        if (hz > 220 && hz < 2200) chroma[((Math.round(69 + 12 * Math.log2(hz / 440)) % 12) + 12) % 12] += mag[k];
        s += mag[k];
        fs += mag[k] * hz;
      }
      cen += s ? fs / s : 0;
      for (let j = 0; j < bands; j++) timbre[j] += Math.log10(e[j] + 1e-6);
      const g = [0, 0, 0];
      if (prev) for (let k = 1; k < F / 2; k++) {
        const hz = (k * SR) / F;
        const d = Math.max(0, Math.sqrt(mag[k]) - Math.sqrt(prev[k]));
        g[hz < 180 ? 0 : hz < 2500 ? 1 : 2] += d;
      }
      g.forEach((v, j) => flux[j].push(v));
      prev = mag;
      frames++;
    }
    // 節奏：以小節為單位疊起來，一小節切 48 格（四分、三連音都對得上）
    const st = m.song?.grid ?? 16;
    const bar = m.dt * st;
    const rhythm = flux.map((f) => {
      const o = new Float64Array(48);
      f.forEach((v, i) => (o[Math.floor((((((i * H + F / 2) / SR - 0.05) % bar) + bar) % bar) / bar * 48) % 48] += v));
      const mean = o.reduce((a, v) => a + v, 0) / 48;
      return [...o].map((v) => v / mean - 1);
    });
    let bin = '';
    const pcm = new Int16Array(N * 2);
    for (let i = 0; i < N; i++) {
      pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767;
      pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767;
    }
    const u8 = new Uint8Array(pcm.buffer);
    for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode(...u8.subarray(i, i + 32768));
    return { bpm: Math.round(60 / (m.dt * (st === 12 ? 3 : 4))), grid: st, bar, n, cost, rms: Math.sqrt(sq / N), peak, cen: cen / frames, timbre: [...timbre].map((v) => v / frames), chroma: [...chroma], rhythm, pcm: dir_(bin) };
    function dir_(s) { return btoa(s); }
  }, [mode, map, +sec]);
  await p.close();
  return { name: NAME[`${mode}:${map}`] ?? `${mode}:${map}`, ...r };
}));
await b.close();
srv.close();
const cos = (a, b) => {
  const ma = a.reduce((x, v) => x + v, 0) / a.length;
  const mb = b.reduce((x, v) => x + v, 0) / b.length;
  let [s, p, q] = [0, 0, 0];
  a.forEach((v, i) => ((s += (v - ma) * (b[i] - mb)), (p += (v - ma) ** 2), (q += (b[i] - mb) ** 2)));
  return s / Math.sqrt(p * q || 1);
};
const mean = out[0].timbre.map((_, i) => out.reduce((a, o) => a + o.timbre[i], 0) / out.length);
/** 和聲：允許移調，因為耳朵聽的是「走法」不是絕對音高 */
const harm = (a, b) => Math.max(...Array.from({ length: 12 }, (_, k) => cos(a, a.map((_, i) => b[(i + k) % 12]))));
for (const o of out) {
  console.log(`${o.name}　每分鐘 ${o.bpm} 拍、一小節 ${o.grid} 格　音量 ${o.rms.toFixed(3)}（最大 ${o.peak.toFixed(2)}）　亮度 ${o.cen.toFixed(0)} Hz　取樣 ${o.n} 個、算 ${o.cost.toFixed(0)} ms`);
  if (dir) {
    const d = Buffer.from(o.pcm, 'base64');
    const h = Buffer.alloc(44);
    h.write('RIFF'); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${o.name}.wav`), Buffer.concat([h, d]));
  }
}
let sum = 0;
let k = 0;
let worst = [0, ''];
for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
  const [a, b] = [out[i], out[j]];
  const r = a.rhythm.reduce((s, v, q) => s + cos(v, b.rhythm[q]), 0) / 3;
  const t = 1 - Math.min(1, Math.sqrt(a.timbre.reduce((s, v, q) => s + (v - b.timbre[q]) ** 2, 0) / a.timbre.length) / 1.2);
  const h = harm(a.chroma, b.chroma);
  const all = (Math.max(0, r) * 0.45 + t * 0.35 + Math.max(0, h) * 0.2);
  sum += all;
  k++;
  if (all > worst[0]) worst = [all, `${a.name}・${b.name}`];
  console.log(`  ${a.name}・${b.name}　節奏 ${r.toFixed(2)}　音色 ${t.toFixed(2)}　和聲 ${h.toFixed(2)}　→ ${all.toFixed(2)}`);
}
void mean;
console.log(`平均相似 ${(sum / k).toFixed(2)}，最像的是 ${worst[1]}（${worst[0].toFixed(2)}）`);
