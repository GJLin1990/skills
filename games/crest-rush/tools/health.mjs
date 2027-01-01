// 健康檢查：node tools/health.mjs <monkey|soak|broken|screens|load> [截圖資料夾]
// monkey 亂按一分鐘　soak 連開很多場看記憶體　broken 存檔壞掉、沒聲音、顯示卡重置…　screens 各種螢幕有沒有東西被切掉　load 開啟速度與對外連線
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const [what = 'monkey', shots = ''] = process.argv.slice(2);
const html = fs.readFileSync(process.env.FILE ?? path.resolve(import.meta.dirname, '../release/ZOOM.html'));
const srv = http.createServer((_, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(html));
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/?qa`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc'] });
const bad = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const open = async ({ viewport = { width: 844, height: 390 }, touch = true, init, ctx = {} } = {}) => {
  const c = await b.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1, ...ctx });
  const p = await c.newPage();
  p.errs = [];
  p.out = [];
  p.on('pageerror', (e) => p.errs.push((e.stack ?? e.message).split('\n').slice(0, 5).join(' ← ').replace(/http\S+qa:/g, '').slice(0, 400)));
  p.on('console', (m) => m.type() === 'error' && p.errs.push(m.text().slice(0, 220)));
  p.on('request', (r) => !/^(data|blob):/.test(r.url()) && !r.url().startsWith(url.split('?')[0]) && p.out.push(r.url()));
  await p.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }));
  if (init) await p.addInitScript(init);
  p.t0 = Date.now();
  await p.goto(url);
  return p;
};
const title = async (p) => {
  await p.waitForFunction(() => window.__game, null, { timeout: 40000 });
  p.ready = Date.now() - p.t0;
  await p.evaluate(() => CavisSplash.kill());
  await p.waitForFunction(() => __game.state === 'title', null, { timeout: 20000 });
  await p.evaluate(() => { const g = __game; g.stopLoop(); g.autoQ = false; g.frame(1 / 60); });
};
const race = async (p, map, mode = 'item') => {
  await p.evaluate(([m, k]) => { __game.action(k); __game.pickMap(m); }, [map, mode]);
  await p.waitForFunction((m) => __game.state === 'select' && !__game.busy && __game.sim.map.id === m, map, { timeout: 40000 });
};
/** 不畫面，只跑邏輯 */
const run = (p, sec) => p.evaluate((n) => { const g = __game; const R = g.stage.render; g.stage.render = () => {}; for (let i = 0; i < n; i++) g.frame(1 / 60); g.stage.render = R; }, Math.round(sec * 60));
const say = (ok, ...a) => { console.log(ok ? 'PASS' : 'FAIL', ...a); if (!ok) bad.push(a[0]); };

if (what === 'monkey') {
  const p = await open();
  await title(p);
  await p.evaluate((seed) => {
    let s = seed;
    window.__rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const g = __game;
    Object.getPrototypeOf(g.stage).render = () => {}; // 換畫質會換一個 stage，所以改在原型上
    window.__seen = {};
  }, +(process.env.SEED ?? 1));
  const end = Date.now() + 1000 * +(process.env.SEC ?? 35);
  let n = 0;
  const where = new Set();
  while (Date.now() < end) {
    const r = await p.evaluate(() => {
      const g = __game;
      const act = (e) => { for (const t of ['pointerdown', 'pointerup']) e.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, pointerType: 'touch', clientX: 1, clientY: 1 })); e.click(); };
      const t0 = performance.now();
      let k = 0;
      const where = {};
      for (; performance.now() - t0 < 700 && !g.busy; k++) {
        where[`${g.state}/${g.current ?? (g.paused ? '暫停' : '-')}`] = 1;
        const l = [...document.querySelectorAll('#ui button, #ui [data-act], #ui [data-map], #ui input[type=range]')].filter((e) => e.offsetWidth && !e.disabled && !['host', 'share'].includes(e.dataset.act));
        const nav = l.filter((e) => e.dataset.act || e.dataset.map);
        const pool = nav.length && __rnd() < 0.5 ? nav : l;
        const e = pool[Math.floor(__rnd() * pool.length)];
        if (e && __rnd() < 0.55) {
          const key = e.dataset.act ?? e.dataset.hold ?? e.className;
          window.__seen[key] = (window.__seen[key] ?? 0) + 1;
          act(e);
        } else {
          const code = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'ShiftLeft', 'Escape', 'Enter', 'KeyR', 'KeyM', 'KeyP', 'KeyC', 'Tab'][Math.floor(__rnd() * 13)];
          const f = document.activeElement ?? document.body;
          f.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
          if (__rnd() < 0.7) f.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true }));
        }
        const steps = __rnd() < 0.1 ? 240 : 3;
        for (let i = 0; i < steps; i++) g.frame(1 / 60);
      }
      const nan = !!g.sim.list?.some((s) => ![s.p.x, s.p.y, s.p.z, s.v.x, s.dist].every(Number.isFinite));
      return { k, where: Object.keys(where), state: g.state, cur: g.current, nan, paused: g.paused };
    });
    n += r.k;
    for (const w of r.where) where.add(w);
    if (r.nan) { say(false, '出現不是數字的位置', JSON.stringify(r)); break; }
    await wait(5);
  }
  // 亂按完還能不能正常開一場
  await p.evaluate(() => { const g = __game; g.busy || (g.paused && g.action('resume')); g.toTitle(); });
  await p.waitForFunction(() => !__game.busy, null, { timeout: 30000 });
  await race(p, 'city', 'race');
  await p.evaluate(() => { __game.action('go'); __game.action('skip'); });
  await run(p, 12);
  const st = await p.evaluate(() => [__game.state, __game.sim.raceT > 1]);
  say(!p.errs.length && st[0] === 'race' && st[1], '亂按', n, '次，按過', Object.keys(await p.evaluate(() => __seen)).length, '種按鈕，走過', where.size, `種畫面（${[...where].join(' ')}），之後開賽`, st.join(), [...new Set(p.errs)].join('\n'));
}

if (what === 'soak') {
  const p = await open();
  await title(p);
  const rows = [];
  const maps = (process.env.MAPS ?? 'forest,city').split(',');
  const M = maps.length;
  const N = +(process.env.N ?? 6);
  for (let i = 0; i < N; i++) {
    await race(p, maps[i % M]);
    await p.evaluate(() => { __game.frame(1 / 60); __game.action('go'); __game.action('skip'); });
    await run(p, 5.5);
    await p.evaluate(() => { for (let i = 0; i < 2; i++) __game.frame(1 / 60); __game.action('restart'); __game.action('skip'); });
    await run(p, 4);
    rows.push(await p.evaluate(() => {
      const g = __game;
      g.frame(1 / 60);
      gc();
      const m = g.stage.renderer.info;
      const r = [m.memory.geometries, m.memory.textures, m.programs.length, Math.round(performance.memory.usedJSHeapSize / 1e6), document.querySelectorAll('*').length];
      g.action('home');
      return r;
    }));
    await p.waitForFunction(() => __game.state === 'title' && !__game.busy, null, { timeout: 30000 });
  }
  console.log('每場結束：形狀/貼圖/著色器/記憶體MB/網頁元素');
  rows.forEach((r, i) => console.log(`  ${i + 1} ${maps[i % M]} ${r.join(' / ')}`));
  // 同一張地圖第二輪與最後一輪相比
  const k = rows.length;
  const grow = [0, 1, 3, 4].map((j) => rows[k - 1][j] - rows[k - 1 - M][j]);
  say(!p.errs.length && grow[0] <= 6 && grow[1] <= 6 && grow[2] <= 12 && grow[3] <= 20, `再玩一次同一張地圖，多了：形狀 ${grow[0]}、貼圖 ${grow[1]}、記憶體 ${grow[2]} MB、元素 ${grow[3]}`, [...new Set(p.errs)].join('\n'));
}

if (what === 'broken') {
  const go = async (name, o, extra) => {
    if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
    const p = await open(o);
    try {
      await title(p);
      await race(p, 'forest', 'race');
      await p.evaluate(() => { __game.action('go'); __game.action('skip'); });
      await run(p, 9);
      const more = extra ? await extra(p) : true;
      const st = await p.evaluate(() => __game.state);
      say(!p.errs.length && more === true && st === 'race', name, st, more === true ? '' : JSON.stringify(more), [...new Set(p.errs)].join('\n'));
    } catch (e) {
      say(false, name, e.message.split('\n')[0], p.errs.join('\n'));
    }
    await p.context().close();
  };
  await go('存檔是亂碼', { init: () => localStorage.setItem('crest-rush', '{"v":2,"opts":{"sfx":"x"') });
  await go('存檔欄位全錯', { init: () => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, name: 5, char: 'x', level: [], map: {}, times: 3, opts: { sfx: 99, quality: 'z' }, boards: { 'forest.normal': [null, { t: 'a' }, { t: 1 / 0 }] }, ghosts: { forest: { t: 100, c: 'shiba', data: '!!!!' } } })) });
  await go('不能存檔', { init: () => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }) });
  await go('沒有聲音功能', { init: () => { delete window.AudioContext; delete window.webkitAudioContext; } });
  await go('減少動態', { ctx: { reducedMotion: 'reduce' } });
  await go('顯示卡重置五次', {}, async (p) => {
    const out = [];
    for (let i = 0; i < 5; i++) {
      await p.evaluate(() => __game.stage.renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
      await p.waitForFunction(() => __game.lost, null, { timeout: 5000 });
      const ok = await p.waitForFunction(() => !__game.lost, null, { timeout: 15000 }).then(() => true, () => false);
      out.push(ok);
      if (!ok) break;
      await p.evaluate(() => { __game.frame(1 / 60); __game.action('resume'); __game.stopLoop(); });
      await run(p, +(process.env.GAP ?? 70));
      if ((await p.evaluate(() => __game.state)) !== 'race') await p.evaluate(() => { __game.action('restart'); __game.action('skip'); });
      await run(p, 9);
    }
    return out.every(Boolean) && out.length === 5 ? true : out;
  });
  if (!process.env.ONLY || '沒有網路時開房間'.includes(process.env.ONLY)) {
    const p = await open();
    await title(p);
    await p.context().setOffline(true);
    await p.evaluate(() => { __game.startLoop(); __game.action('online'); });
    await wait(500);
    await p.evaluate(() => __game.action('host'));
    await wait(2500);
    const t = await p.evaluate(() => [__game.current, document.querySelector(`[data-screen=${__game.current}]`)?.innerText.replace(/\s+/g, ' ').slice(0, 260)]);
    const errs = p.errs.filter((e) => !/ERR_INTERNET_DISCONNECTED|WebSocket/.test(e));
    if (shots) await p.screenshot({ path: `${shots}/offline.png` });
    say(!errs.length && /沒有網路/.test(t[1]), '沒有網路時開房間', JSON.stringify(t), [...new Set(errs)].join('\n'));
  }
  if (!process.env.ONLY || '沒有 3D'.includes(process.env.ONLY)) {
    const p = await open({ init: () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; } });
    await wait(6000);
    const t = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200));
    say(/沒辦法啟動 3D/.test(t) && !(await p.evaluate(() => !!document.getElementById('cavis-splash'))), '沒有 3D 功能的裝置', t.slice(0, 80));
  }
}

if (what === 'screens') {
  const V = { SE: [568, 320], 小手機直拿: [360, 640, 1], 瀏海手機: [932, 430], 摺疊機: [720, 840, 1], 平板: [1024, 768], 筆電矮視窗: [1366, 600, 0, 0], 超寬: [2560, 1080, 0, 0] };
  if (process.env.ONLY) for (const k of Object.keys(V)) if (!process.env.ONLY.split(',').includes(k)) delete V[k]; // 分開同時跑：ONLY=平板,超寬
  for (const [name, [width, height, , touch = 1]] of Object.entries(V)) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue;
    const p = await open({ viewport: { width, height }, touch: !!touch });
    await title(p);
    const out = [];
    const see = async (label) => {
      await p.evaluate(() => { for (let i = 0; i < 3; i++) __game.frame(1 / 60); for (const a of document.getAnimations()) try { a.finish(); } catch {} });
      const r = await p.evaluate(() => {
        const A = document.getElementById('app').getBoundingClientRect();
        const vis = (e) => { for (let x = e; x && x.id !== 'ui'; x = x.parentElement) { const c = getComputedStyle(x); if (c.visibility === 'hidden' || c.display === 'none' || +c.opacity < 0.05) return false; } return e.getClientRects().length > 0; };
        const scroll = (e) => { for (let x = e.parentElement; x && x.id !== 'ui'; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowY + getComputedStyle(x).overflowX)) return true; return false; };
        const out = [];
        const btn = [...document.querySelectorAll('#ui button')].filter(vis);
        for (const e of btn) {
          const q = e.getBoundingClientRect();
          const id = e.dataset.act ?? e.dataset.hold ?? e.textContent.trim().slice(0, 8);
          if (!scroll(e) && (q.left < A.left - 1 || q.right > A.right + 1 || q.top < A.top - 1 || q.bottom > A.bottom + 1)) out.push(`${id} 超出畫面`);
          if (!e.closest('.t-steer') && Math.min(q.width, q.height) < 28) out.push(`${id} 太小 ${q.width | 0}x${q.height | 0}`);
          if (e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).overflow !== 'visible') out.push(`${id} 字被切掉`);
        }
        return [...new Set(out)];
      });
      if (r.length) out.push(`${label}：${r.join('、')}`);
      if (shots) await p.screenshot({ path: `${shots}/${name}-${label}.png` });
    };
    await see('標題');
    for (const [a, l] of [['settings', '說明'], ['board', '排行榜'], ['online', '連線']]) {
      await p.evaluate((a) => __game.action(a), a);
      await wait(250);
      await see(l);
      await p.evaluate(() => __game.action('back'));
    }
    await p.evaluate(() => __game.action('item'));
    await see('選地圖');
    await p.evaluate(() => __game.pickMap('city'));
    await p.waitForFunction(() => __game.state === 'select' && !__game.busy, null, { timeout: 40000 });
    await see('選角');
    await p.evaluate(() => __game.action('go'));
    await run(p, 1.5);
    await see('嗆聲');
    await p.evaluate(() => __game.action('skip'));
    await run(p, 12);
    await see('比賽');
    await p.evaluate(() => __game.action('pause'));
    await see('暫停');
    await p.evaluate(() => { __game.action('resume'); __game.autopilot = true; __game.sim.laps = 1; });
    await run(p, 110);
    await see('成績');
    say(!out.length && !p.errs.length, name, `${width}x${height}`, '\n   ' + out.join('\n   '), p.errs.join('\n'));
    await p.context().close();
  }
}

if (what === 'load') {
  const p = await open();
  await title(p);
  await wait(500);
  await race(p, 'city');
  console.log('從打開到準備好', p.ready, 'ms（這台測試機沒有顯示卡，真手機不同）');
  const odd = p.out.filter((u) => !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)); // 開場動畫（共用模組）的字型
  say(!odd.length, '沒開連線時，除了開場動畫的字型，沒有連到別的地方', odd.join(' '));
  for (const m of (process.env.MAPS ?? 'forest,city,tale,pixel,egypt,ruins,snow,sea').split(',')) {
    const row = [];
    for (const q of [0, 1, 2]) {
      await p.evaluate((q) => { __game.opts.quality = String(q); }, q);
      await p.evaluate((q) => __game.rebuild(q), q);
      await race(p, m);
      await p.evaluate(() => { __game.action('go'); __game.action('skip'); });
      await run(p, 9);
      row.push(await p.evaluate(() => { const g = __game; const i = g.stage.renderer.info; i.autoReset = false; i.reset(); const R = g.stage.renderer; g.frame(1 / 60); const r = `${i.render.calls} 次/${(i.render.triangles / 1000) | 0}k`; i.autoReset = true; g.action('home'); return r; }));
      await p.waitForFunction(() => __game.state === 'title' && !__game.busy, null, { timeout: 30000 });
    }
    console.log(m, '低/中/高畫質　繪製次數/三角形', row.join('　'));
  }
  say(!p.errs.length, '沒有錯誤訊息', [...new Set(p.errs)].join('\n'));
}
await b.close();
srv.close();
console.log(bad.length ? `有 ${bad.length} 項不正常` : '全部正常');
process.exit(bad.length ? 1 : 0);
