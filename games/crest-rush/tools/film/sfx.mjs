// 把遊戲自己的音效算出來存成聲音檔，給宣傳片混音用：node tools/film/sfx.mjs <輸出資料夾> <名稱,名稱>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/opt/')('playwright');
const [out, names] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5199}/tools/film/blank.html`).catch(() => {});
for (const n of names.split(',')) {
  const a = await p.evaluate(async (n) => { const m = await import('/src/audio/audio.js'); return m.sample(n); }, n).catch((e) => console.log(n, e.message.slice(0, 200)));
  if (!a) continue;
  const f = Float32Array.from(a);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + f.byteLength, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(44100 * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(f.byteLength, 40);
  fs.writeFileSync(`${out}/${n}.wav`, Buffer.concat([h, Buffer.from(f.buffer)]));
  console.log(n, (f.length / 44100).toFixed(2), '秒');
}
await b.close();
