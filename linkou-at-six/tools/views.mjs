// 一次開頁、連拍多個角度（比每張重開快很多）。node tools/views.mjs --q="q=medium" 名稱=x,h,z,lx,lh,lz[,fov] ...   加 --js="程式" 可在拍照前執行
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const o = {}, V = [];
for (const a of process.argv.slice(2)) { const m = a.match(/^--([^=]+)=?([\s\S]*)$/); if (m) o[m[1]] = m[2]; else V.push(a.split(/=(.*)/s).slice(0, 2)); }
const N = Math.min(Number(o.par || 3), V.length), W = Number(o.w || 1120), H = Number(o.h || 630); const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-vsync'] }); const t0 = Date.now(), log = new Set();
await Promise.all(Array.from({ length: N }, async (_, k) => {
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|willReadFrequently|software/.test(m.text())) log.add(m.text().slice(0, 1500)); }); p.on('pageerror', e => log.add('頁面錯誤 ' + e.stack.slice(0, 700)));
  await p.goto(`http://localhost:${o.port || 5173}/index.html?shot=1&${o.q || "q=medium"}`, { waitUntil: "commit", timeout: 60000 }); await p.waitForFunction(() => window.__ready || window.__fatal, null, { timeout: 70000 }).catch(() => log.add('沒有準備好'));
  for (let i = k; i < V.length; i += N) { const [n, v0] = V[i], [v, own] = v0.split('@@'), c = v.split(','); await p.evaluate(async ({ c, js, fr }) => { const g = window.__game; if (c[0][0] === '@') { const [t, d, off, up] = c; if (!g.spot(t.slice(1), Number(d || 30), Number(off || 0), Number(up || 0))) throw new Error('找不到招牌 ' + t); } else if (c.length >= 6) { const f = c.map(Number); g.view(f.slice(0, 3), f.slice(3, 6), f[6] || 66); } if (js) await (new Function('g', 'return (async()=>{' + js + '})()'))(g); await g.renderFrames(fr); }, { c, js: own || o.js, fr: Number(o.frames || 2) }).catch(e => log.add(n + ' ' + e.message.slice(0, 400))); await p.screenshot({ path: path.join(root, 'shots', n + '.jpg'), type: 'jpeg', quality: 88 }); console.log(n, JSON.stringify(await p.evaluate(() => window.__game && window.__game.info()))); }
})); await b.close(); console.log(((Date.now() - t0) / 1000).toFixed(1) + 's'); [...log].slice(0, 8).forEach(l => console.log('!!', l));
