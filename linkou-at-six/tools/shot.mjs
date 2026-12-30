// Screenshot harness. Usage:
//   node tools/shot.mjs --out=shots/a.png [--page=index.html] [--q="view=hero&t=6"] [--w=1280 --h=720] [--dpr=1] [--frames=4] [--eval="js"]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/s); return m ? [m[1], m[2] ?? true] : [a, true];
}));
const w = Number(args.w || 1280), h = Number(args.h || 720);
const port = args.port || 5173;
const url = `http://localhost:${port}/${args.page || 'index.html'}?shot=1${args.q ? '&' + args.q : ''}`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-gpu-vsync'] });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: Number(args.dpr || 1) });
const errors = [];
page.on('console', m => { const t = m.type(); if (t === 'error' || t === 'warning' || args.verbose) { const s = m.text(); if (!/GPU stall|Automatic fallback to software/.test(s)) errors.push(`[${t}] ${s}`); } });
page.on('pageerror', e => errors.push('[pageerror] ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
const t0 = Date.now();
await page.goto(url);
try {
  await page.waitForFunction(() => window.__ready === true || window.__fatal, null, { timeout: Number(args.timeout || 240000) });
} catch (e) { errors.push('[timeout] page never became ready'); }
if (args.eval) { try { const r = await page.evaluate(args.eval); if (r !== undefined) console.log('eval:', JSON.stringify(r)); } catch (e) { errors.push('[eval] ' + e.message); } }
const frames = Number(args.frames || 3);
try {
  await page.evaluate(async (n) => { if (window.__game && window.__game.renderFrames) await window.__game.renderFrames(n); }, frames);
} catch (e) { errors.push('[frames] ' + e.message); }
const outs = String(args.out || 'shots/shot.png').split(',');
await page.screenshot({ path: path.resolve(root, outs[0]) });
const info = await page.evaluate(() => window.__game && window.__game.info ? window.__game.info() : null).catch(() => null);
console.log(`shot ${outs[0]} in ${((Date.now() - t0) / 1000).toFixed(1)}s`, info ? JSON.stringify(info) : '');
if (errors.length) console.log(errors.slice(0, 25).join('\n'));
await browser.close();
