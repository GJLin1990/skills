// 網站版（dist/web）：是不是只下載要玩的地圖、下載慢或斷線會怎樣、第二次打開還要不要下載　node tools/web.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const root = path.resolve(import.meta.dirname, '../dist/web');
let bad = false, slow = 0; const hits = [];
const T = { '.html': 'text/html', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream' };
const srv = http.createServer(async (q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); if (!fs.existsSync(f)) { hits.push('404 ' + q.url); r.writeHead(404); return r.end(); }
  if (f.includes('/maps/')) { hits.push(path.basename(f)); if (bad) { r.writeHead(503); return r.end(); } }
  const b = fs.readFileSync(f); r.writeHead(200, { 'content-type': T[path.extname(f)], 'content-length': b.length });
  if (slow && f.endsWith('.bin')) { for (let i = 0; i < b.length; i += 1 << 16) { r.write(b.subarray(i, i + (1 << 16))); await new Promise((k) => setTimeout(k, slow)); } return r.end(); } r.end(b); }).listen(5260);
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const cx = await br.newContext({ viewport: { width: 874, height: 402 } });
const errs = [];
const boot = async () => { const p = await cx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); const t = Date.now();
  await p.goto('http://127.0.0.1:5260/?qa'); await p.waitForFunction(() => window.__game, null, { timeout: 40000 }); await p.evaluate(() => window.CavisSplash.kill()); await p.waitForFunction(() => window.__ready, null, { timeout: 40000 }); console.log('開好', ((Date.now() - t) / 1000).toFixed(1), 's'); await p.evaluate(() => { const g = window.__game; g.stopLoop(); g.autoQ = false; }); return p; };
const pick = (p, id) => p.evaluate(async (id) => { const g = window.__game; g.action('race'); const a = performance.now(); await g.pickMap(id); return [g.state, g.current, g.sim.map.id, ((performance.now() - a) / 1000).toFixed(1), g.el.mapsNote.textContent, g.el.load.hidden || g.el.load.classList.contains('out')]; }, id);
let p = await boot(); console.log('開場下載了', hits.splice(0).join(' ') || '（沒有）');
slow = 160; const job = pick(p, 'snow'); console.log('雪國', JSON.stringify(await job), hits.splice(0).join(' ')); slow = 0;
bad = true; console.log('斷線時選埃及', JSON.stringify(await pick(p, 'egypt')), hits.splice(0).join(' '));
bad = false; console.log('再點一次', JSON.stringify(await pick(p, 'egypt')), hits.splice(0).join(' ')); await p.close();
p = await boot(); console.log('第二次打開（上次玩埃及）', hits.splice(0).join(' ') || '（不用再下載）', await p.evaluate(() => window.__game.sim.map.id)); console.log('森林', JSON.stringify(await pick(p, 'forest')), hits.splice(0).join(' '));
bad = true; await p.evaluate(async () => { await caches.delete('zoom-files'); localStorage.setItem('crest-rush', JSON.stringify({ ...JSON.parse(localStorage.getItem('crest-rush')), map: 'ruins' })); }); await p.close();
p = await boot(); console.log('開場就斷線', await p.evaluate(() => [window.__game.state, window.__game.sim.map.id].join()), hits.splice(0).join(' '));
console.log('錯誤', JSON.stringify([...new Set(errs)])); await br.close(); srv.close();
