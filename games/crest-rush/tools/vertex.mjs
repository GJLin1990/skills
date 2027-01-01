// 找出會在手機上拉出巨大三角形的壞頂點：場景裡每個模型的頂點、實例矩陣、索引有沒有 NaN、無限大、超出範圍
// 用法：node tools/vertex.mjs <地圖> [秒數]（要先開 npm run dev -- --port 5199）
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const [map = 'tale', secs = '40'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: 406, height: 188 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
await c.addInitScript((m) => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: m, times: { [m]: 'day' }, opts: { quality: 1 } })), map);
const p = await c.newPage();
p.on('pageerror', (e) => console.log(e.stack.slice(0, 300)));
await p.goto('http://127.0.0.1:5199/?qa');
await p.waitForFunction(() => window.__game);
await p.evaluate(() => CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
const r = await p.evaluate((secs) => {
  const g = __game;
  g.stopLoop();
  g.autoQ = false;
  const S = g.stage;
  const R = S.render;
  const out = new Map();
  const say = (when, o, what) => {
    let n = o.name || o.material?.customProgramCacheKey?.() || o.type;
    for (let q = o.parent, i = 0; q && i < 3; q = q.parent, i++) n = `${q.name || q.type}/${n}`;
    const k = `${what}｜${n}｜${o.geometry.index?.count ?? 0}`;
    const e = out.get(k) ?? { n: 0, when: new Set() };
    e.n++;
    e.when.add(when);
    out.set(k, e);
  };
  const bad = (a, lim) => {
    for (let i = 0; i < a.length; i++) if (!(Math.abs(a[i]) < lim)) return `[${i}]=${a[i]}`;
    return '';
  };
  const seen = new Set();
  const scan = (when, all) =>
    S.scene.traverseVisible((o) => {
      if (!o.geometry) return;
      const G = o.geometry;
      const nv = G.attributes.position?.count ?? 0;
      for (const [k, a] of Object.entries(G.attributes)) {
        if (!a.array || (!all && seen.has(a) && !a.version)) continue;
        seen.add(a);
        if (all || a.usage === 35048 || a.version > 0) {
          const e = bad(a.array, 1e5);
          if (e) say(when, o, `頂點 ${k}${e}`);
        }
        if (!a.isInstancedBufferAttribute && a.count < nv) say(when, o, `${k} 比頂點少 ${a.count}/${nv}`);
        if (a.isInstancedBufferAttribute && (o.count ?? G.instanceCount) > a.count) say(when, o, `${k} 比實例少 ${a.count}/${o.count ?? G.instanceCount}`);
      }
      if (all && G.index) {
        let m = 0;
        for (const v of G.index.array) if (v > m) m = v;
        if (m >= nv) say(when, o, `索引超出 ${m}/${nv}`);
        if (G.index.count % 3) say(when, o, '索引不是三的倍數');
      }
      if (o.isInstancedMesh && o.count) {
        if (o.count > o.instanceMatrix.count) say(when, o, `實例超出 ${o.count}/${o.instanceMatrix.count}`);
        const A = o.instanceMatrix.array;
        for (let i = 0; i < o.count; i++) {
          const k = i * 16;
          for (let j = 0; j < 16; j++) if (!(Math.abs(A[k + j]) < 1e5)) return say(when, o, `矩陣壞掉 ${A[k + j]}`);
          if (Math.abs(A[k + 15] - 1) > 1e-6) return say(when, o, '矩陣的 w 不是 1');
        }
      }
      const e = bad(o.matrixWorld.elements, 1e5);
      if (e) say(when, o, `世界矩陣 ${e}`);
    });
  const run = (when, n) => {
    for (let i = 0; i < n; i++) {
      S.render = i % 20 ? () => {} : R;
      g.frame(1 / 60);
      if (i % 5 === 0) scan(when, false);
    }
    S.render = R;
  };
  scan('一開始', true);
  run('標題', secs * 60);
  scan('標題', true);
  g.startRace({ mode: 'race' });
  for (let k = 0; k < 40 && g.state !== 'race'; k++) run(g.talk ? '嗆聲' : g.state === 'count' ? '倒數' : '開場', 60);
  scan('起跑', true);
  g.autopilot = true;
  run('比賽', 600);
  scan('比賽', true);
  return [...out].map(([k, e]) => `${k}　${e.n} 次　${[...e.when].join('、')}`);
}, +secs);
console.log(`${map}：${r.length ? r.length + ' 種問題' : '沒有壞頂點'}`);
console.log(r.slice(0, 40).join('\n'));
await b.close();
