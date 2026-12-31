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

for (const d of ['tx', 'snd', 'people', 'real']) if (fs.existsSync(path.join(root, 'assets', d))) fs.cpSync(path.join(root, 'assets', d), path.join(root, 'dist', d), { recursive: true });
for (const f of ['outlet.bin', 'hands.bin']) fs.copyFileSync(path.join(root, 'assets', f), path.join(root, 'dist', f));
if (!args.entry) {
  let html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
  const splashPath = path.join(root, 'vendor/cavis-splash.html');
  const splash = fs.existsSync(splashPath) ? fs.readFileSync(splashPath, 'utf8') : '';
  html = html.replace('<!--CAVIS_SPLASH-->', () => splash);
  fs.writeFileSync(path.join(root, 'dist/index.html'), html);
}
if (args.entry) {
  const name = out.replace(/\.js$/, '');
  fs.writeFileSync(path.join(root, 'dist', name + '.html'), `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;900&family=Noto+Serif+TC:wght@900&family=LXGW+WenKai+TC:wght@700&display=swap"></head><body style="margin:0;background:#222;overflow:hidden"><canvas id="game" style="display:block;width:100vw;height:100vh"></canvas><script type="module" src="${out}"></script></body></html>`);
}
const size = fs.statSync(path.join(root, 'dist', out)).size;
console.log(`built dist/${out} ${(size / 1024).toFixed(0)} KB in ${Date.now() - t0} ms`);
