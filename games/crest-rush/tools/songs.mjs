// 配樂檢查：量每首歌兩兩像不像、音量齊不齊、循環接縫有沒有破綻　node tools/songs.mjs
// 像不像看三件事：節奏（一小節裡高中低頻各在什麼時候響）、音色（頻譜形狀）、和聲（用了哪些音）。1 是一模一樣
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const DIR = path.resolve(import.meta.dirname, '../src/assets/music');
const CUES = JSON.parse(fs.readFileSync(path.join(DIR, 'cues.json'), 'utf8'));
const NAME = { title: '標題', forest: '森林', city: '城市', tale: '童話', sea: '海上', huadong: '花東', egypt: '埃及', ruins: '廢墟', snow: '雪國' };
const b = await chromium.launch();
const out = await Promise.all(Object.keys(NAME).map(async (key) => {
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log('錯誤', e.message));
  const r = await p.evaluate(async ([b64, cue]) => {
    const SR = 32000;
    const c = new OfflineAudioContext(2, 1, SR);
    const buf = await c.decodeAudioData(Uint8Array.from(atob(b64), (q) => q.charCodeAt(0)).buffer);
    const [s0, s1] = [Math.round(cue.start * SR), Math.round(cue.end * SR)];
    const [A, B] = [buf.getChannelData(0), buf.getChannelData(1)];
    const L = A.subarray(s0, s1);
    const R = B.subarray(s0, s1);
    // 接縫聽不聽得出來看兩件事：
    // 1. 波形有沒有斷：跳回去那一格的落差，和歌裡平常每一格的起伏比（大於 1 才會有「啪」一聲）
    let step = 0;
    for (let i = s0; i < s0 + SR * 4; i++) step = Math.max(step, Math.abs(A[i + 1] - A[i]));
    const click = Math.abs(A[s0] - A[s1 - 1]) / step;
    // 2. 內容接不接得上：前後各 20 毫秒，只比人耳最敏感的 3 kHz 以下（以上是 MP3 自己的雜散）
    const w = Math.round(0.02 * SR);
    let dif = 0;
    let ref = 1e-9;
    let [p0, p1] = [0, 0];
    for (let i = -w * 2; i < w; i++) {
      p0 += (A[s0 + i] - p0) * 0.45;
      p1 += (A[s1 + i] - p1) * 0.45;
      if (i < -w) continue;
      dif += (p0 - p1) ** 2;
      ref += p0 ** 2 + p1 ** 2;
    }
    // 唱完自然收掉的歌，接點前是安靜的，沒有內容要接
    let rest = 0;
    for (let i = s1 - w; i < s1; i++) rest = Math.max(rest, Math.abs(A[i]));
    const seam = rest < 0.02 ? 0 : Math.sqrt((2 * dif) / ref);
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
    const H = 384;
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
    const bar = 240 / cue.bpm;
    const rhythm = flux.map((f) => {
      const o = new Float64Array(48);
      f.forEach((v, i) => (o[Math.floor((((((i * H + F / 2) / SR) % bar) + bar) % bar) / bar * 48) % 48] += v));
      const mean = o.reduce((a, v) => a + v, 0) / 48;
      return [...o].map((v) => v / mean - 1);
    });
    return { bpm: cue.bpm, sec: N / SR, seam, click, rms: Math.sqrt(sq / N) * cue.gain, peak: peak * cue.gain, cen: cen / frames, mb: (buf.length * 8) / 1048576, timbre: [...timbre].map((v) => v / frames), chroma: [...chroma], rhythm };
  }, [fs.readFileSync(path.join(DIR, `${key}.mp3`)).toString('base64'), CUES[key]]);
  await p.close();
  return { name: NAME[key], ...r };
}));
await b.close();
const cos = (a, b) => {
  const ma = a.reduce((x, v) => x + v, 0) / a.length;
  const mb = b.reduce((x, v) => x + v, 0) / b.length;
  let [s, p, q] = [0, 0, 0];
  a.forEach((v, i) => ((s += (v - ma) * (b[i] - mb)), (p += (v - ma) ** 2), (q += (b[i] - mb) ** 2)));
  return s / Math.sqrt(p * q || 1);
};
/** 和聲：允許移調，因為耳朵聽的是「走法」不是絕對音高 */
const harm = (a, b) => Math.max(...Array.from({ length: 12 }, (_, k) => cos(a, a.map((_, i) => b[(i + k) % 12]))));
let bad = 0;
for (const o of out) {
  const ok = o.seam < 0.35 && o.click < 1 && (o === out[0] || (Math.abs(20 * Math.log10(o.rms / out[1].rms)) < 1.5 && o.rms < out[0].rms * 0.75)); // 每張地圖一樣大聲，而且比標題輕
  bad += !ok;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${o.name}　${o.sec.toFixed(1)} 秒一輪、每分鐘 ${o.bpm} 拍　音量 ${o.rms.toFixed(3)}（最大 ${o.peak.toFixed(2)}）　接縫誤差 ${o.seam.toFixed(3)}、落差 ${o.click.toFixed(2)}　亮度 ${o.cen.toFixed(0)} Hz　解碼後 ${o.mb.toFixed(1)} MB`);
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
console.log(`平均相似 ${(sum / k).toFixed(2)}，最像的是 ${worst[1]}（${worst[0].toFixed(2)}）`);
process.exit(bad ? 1 : 0);
