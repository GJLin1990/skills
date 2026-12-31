// Bundles the game into dist/ (index.html + game.js). Usage: node tools/build.mjs [--minify] [--entry=src/x.js --out=name.js]
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? true] : [a, true];
}));
const entry = args.entry || 'src/main.js';
const out = args.out || 'game.js';
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });

const t0 = Date.now();
await build({
  entryPoints: [path.join(root, entry)],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: !!args.minify,
  sourcemap: args.minify ? false : 'inline',
  outfile: path.join(root, 'dist', out),
  logLevel: 'warning', loader: { '.json': 'json' },
});

for (const d of ['tx', 'snd', 'real', 'voice']) if (fs.existsSync(path.join(root, 'assets', d))) fs.cpSync(path.join(root, 'assets', d), path.join(root, 'dist', d), { recursive: true });
for (const f of ['outlet.bin', 'shops.bin']) fs.copyFileSync(path.join(root, 'assets', f), path.join(root, 'dist', f));
if (!args.entry) {
  let html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
  const splashPath = path.join(root, 'vendor/cavis-splash.html');
  const splash = fs.existsSync(splashPath) ? fs.readFileSync(splashPath, 'utf8') : '';
  html = html.replace('<!--CAVIS_SPLASH-->', () => splash);
  // 開場動畫原樣貼上。它的尺寸看的是手機螢幕，畫面被轉成橫的時候螢幕還是直的，所以把它自己的尺寸規則照「畫面方塊」的寬高再寫一份，看起來就跟橫拿手機時一樣
  const css = (splash.match(/<style id="cavis-splash-css">([\s\S]*?)<\/style>/) || [])[1] || '', unit = (s) => s.replace(/(-?\d*\.?\d+)(vw|vh)\b/g, 'calc($1*var(--$2))'), rules = (s, pre, all) => [...s.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].filter(m => all || /\d(vw|vh)\b/.test(m[2])).map(m => m[1].trim().split(',').map(x => pre + ' ' + x).join(',') + '{' + unit(all ? m[2] : m[2].split(';').filter(d => /\d(vw|vh)\b/.test(d)).join(';')) + '}').join(''), sizes = [];
  const flat = css.replace(/@media \(((?:min|max)-(?:width|height)[^{]*)\{((?:[^{}]*\{[^{}]*\})*)\}/g, (_, c, body) => { sizes.push([[...c.matchAll(/(min|max)-(width|height):(\d+)px/g)].map(m => `V.${m[2][0]}${m[1] === 'min' ? '>=' : '<='}${m[3]}`).join('&&'), body]); return ''; });
  if (splash && sizes.length !== 3) throw new Error('開場動畫的尺寸規則變了，請檢查：' + sizes.length);
  html = html.replace('/*CAVIS_SIZES*/', () => sizes.map(([c], i) => `c.toggle('cv${i}',${c});`).join('')).replace('</style>', () => rules(flat, 'html.box', false) + sizes.map(([, b], i) => rules(b, `html.box.cv${i}`, true)).join('') + '\n</style>');
  fs.writeFileSync(path.join(root, 'dist/index.html'), html);
}
if (args.entry) {
  const name = out.replace(/\.js$/, '');
  fs.writeFileSync(path.join(root, 'dist', name + '.html'), `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;900&family=Noto+Serif+TC:wght@900&family=LXGW+WenKai+TC:wght@700&display=swap"></head><body style="margin:0;background:#222;overflow:hidden"><canvas id="game" style="display:block;width:100vw;height:100vh"></canvas><script type="module" src="${out}"></script></body></html>`);
}
const size = fs.statSync(path.join(root, 'dist', out)).size;
console.log(`built dist/${out} ${(size / 1024).toFixed(0)} KB in ${Date.now() - t0} ms`);
