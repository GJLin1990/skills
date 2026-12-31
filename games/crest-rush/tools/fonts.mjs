// 把遊戲實際用到的字抽出來，向 Google Fonts 要子集，內嵌成 src/ui/fonts.css。
// 用法: node tools/fonts.mjs   （改過文案就要重跑）
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../src');
const files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('vendor'));
let src = '';
for (const f of files) src += fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const cjk = [...new Set(src.match(/[\u2010-\u203b\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/g))].sort().join('');
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const numerals = `${ascii}–−`;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
async function get(url, bin) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.ok) return bin ? Buffer.from(await r.arrayBuffer()) : r.text();
    if (i > 3) throw new Error(`${r.status} ${url.slice(0, 120)}`);
    await new Promise((s) => setTimeout(s, 800 * 2 ** i));
  }
}
const chunk = (s, n) => Array.from({ length: Math.ceil(s.length / n) }, (_, i) => s.slice(i * n, i * n + n));
let css = '/* 由 tools/fonts.mjs 產生。Noto Sans TC、Barlow Condensed：SIL Open Font License 1.1 */\n';
let total = 0;
async function face(name, spec, weight, style, text, split) {
  for (const t of split ? chunk(text, 150) : [text]) {
    const sheet = await get(`https://fonts.googleapis.com/css2?family=${spec}&text=${encodeURIComponent(t)}`);
    const url = /src:\s*url\(([^)]+)\)\s*format\('woff2'\)/.exec(sheet)?.[1];
    if (!url) throw new Error(`沒有 woff2: ${name}`);
    const buf = await get(url, true);
    total += buf.length;
    const range = split ? `unicode-range:${[...t].map((c) => `U+${c.codePointAt(0).toString(16)}`).join(',')};` : '';
    css += `@font-face{font-family:"${name}";font-weight:${weight};font-style:${style};font-display:block;${range}src:url(data:font/woff2;base64,${buf.toString('base64')}) format("woff2")}\n`;
  }
}
await face('CR Display', 'Noto+Sans+TC:wght@900', 900, 'normal', ascii + cjk, true);
await face('CR Body', 'Noto+Sans+TC:wght@500', '400 700', 'normal', ascii + cjk, true);
await face('CR Num', 'Barlow+Condensed:ital,wght@1,800', '800 900', 'italic', numerals);
await face('CR Num', 'Barlow+Condensed:ital,wght@1,700', 700, 'italic', numerals);
await face('CR Num', 'Barlow+Condensed:wght@600', '400 700', 'normal', numerals);
fs.writeFileSync(path.join(root, 'ui/fonts.css'), css);
console.log(`${cjk.length} 個中文字，字型共 ${(total / 1024).toFixed(0)} KB`);
