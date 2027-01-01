// 六隻小動物的大頭照（宣傳片用，比遊戲裡的大張）：node tools/film/faces.mjs <輸出資料夾>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('/opt/')('playwright');
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: 800, height: 450 } });
await c.addInitScript(() => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: 'forest', char: 'shiba', opts: { quality: '2' } })));
const p = await c.newPage();
await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5199}/?qa`);
await p.waitForFunction(() => window.__game, null, { timeout: 120000 });
await p.evaluate(() => { CavisSplash.kill(); __game.stopLoop(); __game.autoQ = false; });
await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
const l = await p.evaluate(() => { const g = window.__game; const o = g.stage.portraits(g.sim.list.map((s) => s.char), 640); return Object.entries(o).map(([k, v]) => [k, g.sim.list.find((s) => s.char.id === k).char.name, v]); });
for (const [k, n, v] of l) { fs.writeFileSync(`${out}/${k}.jpg`, Buffer.from(v.split(',')[1], 'base64')); console.log(k, n); }
await b.close();
