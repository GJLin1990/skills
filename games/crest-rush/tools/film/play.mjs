// 錄真正的操作畫面（有儀表板、地圖、道具框）：node tools/film/play.mjs <輸出資料夾> <鏡頭,鏡頭> [--n 4] [--size 1920x1080]
// 一格一格走：遊戲停掉自己的迴圈，介面動畫也跟著同一個時間走，錄出來就是順的 60 格。需要 dev server 在 5199
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { PLAY } from './shots.js';
import { ghost } from './ghost.mjs';
const { chromium } = createRequire('/opt/')('playwright');
const A = process.argv.slice(2);
const opt = (k, d) => (A.includes(`--${k}`) ? A[A.indexOf(`--${k}`) + 1] : d);
const [out, names] = A;
const [w, h] = opt('size', '1920x1080').split('x').map(Number);
const n = +opt('n', 0);
const [from, to] = opt('part', '0:99999').split(':').map(Number); // 分段同時錄
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const name of names.split(',')) {
  const S = PLAY[name];
  const t0 = Date.now();
  const k = h / 450; // 介面照手機橫拿的大小排，再放大
  const c = await b.newContext({ viewport: { width: Math.round(w / k), height: 450 }, hasTouch: true, isMobile: true, deviceScaleFactor: k });
  await c.addInitScript((s) => localStorage.setItem('crest-rush', JSON.stringify(s)), { v: 2, map: S.map, char: S.char ?? 'shiba', level: S.level ?? 'normal', times: { [S.map]: S.time ?? 'day' }, ghosts: S.ghost ? { [S.map]: await ghost(S.map, S.char ?? 'shiba') } : {}, opts: { quality: '2', autoGas: true } });
  // 計時器也照我們的時間走：window.__T 有值以後，setTimeout 和 performance.now 都不看真的時鐘
  await c.addInitScript(() => {
    const [later, stop, now] = [window.setTimeout.bind(window), window.clearTimeout.bind(window), performance.now.bind(performance)];
    const q = new Map();
    let id = 1e9;
    window.__T = null;
    let t0 = 0;
    window.setTimeout = (f, ms = 0, ...a) => (window.__T === null || typeof f !== 'function' ? later(f, ms, ...a) : (q.set(++id, [window.__T + ms, () => f(...a)]), id));
    window.clearTimeout = (i) => (q.delete(i), stop(i));
    performance.now = () => (window.__T === null ? now() : t0 + window.__T);
    window.__tick = (ms) => {
      if (window.__T === null) { t0 = now(); window.__T = 0; }
      window.__T += ms;
      for (const [i, [at, f]] of [...q]) if (at <= window.__T) { q.delete(i); f(); }
    };
  });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log(name, 'ERR', e.stack.slice(0, 400)));
  await p.goto(`http://127.0.0.1:${process.env.PORT ?? 5199}/?qa`);
  await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await p.evaluate(() => window.CavisSplash.kill());
  await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
  await p.evaluate(() => {
    const g = window.__game;
    g.stopLoop();
    g.autoQ = false;
    g.autopilot = g.canTip = true; // 新手提示不要入鏡
    g.muted = true;
    g.frame(1 / 60);
  });
  // 影片要在手機上看，中招小視窗和動物講的話放大一點才看得清楚（字和畫面都是遊戲自己畫的）
  if (S.big) await p.addStyleTag({ content: '.pip{width:308px!important}.pip div{font-size:18px!important}.chat{--h:50px!important;font-size:30px!important}' });
  if (S.clean) await p.addStyleTag({ content: '.touch,.strip,.orbs,.tr,.tools,.rank,.top,.live,.tl>*:not(.chat),.feed{opacity:0!important}' }); // 只留動物講的話和提示，才看得到大怪物的臉
  await p.tap(`[data-act=${S.mode}]`);
  await p.evaluate((m) => window.__game.pickMap(m), S.map);
  await p.waitForFunction((m) => window.__game.state === 'select' && !window.__game.busy && window.__game.sim.map.id === m, S.map, { timeout: 60000 });
  await p.evaluate(([S, place, pre, each]) => {
    const g = window.__game;
    g.stage.q.dpr = devicePixelRatio;
    g.stage.resize();
    { let a = S.seed >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; } // 亂數固定，同一個鏡頭每次都拍到一樣的比賽
    g.action('go');
    g.action('skip');
    const R = g.stage.render;
    const { sim } = g;
    const me = sim.player;
    g.stage.render = () => {};
    const F = { g, sim, me, cars: Object.fromEntries(sim.list.map((s) => [s.char.id, s])), L: sim.track.length, S };
    F.place = new Function(`return (${place})`)();
    F.pre = pre ? new Function(`return (${pre})`)() : null;
    F.each = each ? new Function(`return (${each})`)() : null;
    for (let i = 0; i < 60 * 12 && g.state !== 'race'; i++) g.frame(1 / 60);
    for (let i = 0; i < 90; i++) g.frame(1 / 60);
    sim.raceT = S.raceT ?? S.u * 80 + 4;
    g.hud.el.toast?.replaceChildren?.();
    F.place(F);
    F.pre?.(F);
    if (S.line) Object.assign(g.chat, { used: { get: (t) => (t === S.line ? -1 : 0), set() {} }, quiet: 3.5 - (S.warm ?? 1) - 0.4, tok: 2, pend: null });
    F.t = -(S.warm ?? 1);
    /** 介面的動畫照我們的時間走 */
    const clock = (ms) => { for (const a of document.getAnimations()) { if (a.playState === 'running') a.pause(); a.currentTime = (a.currentTime ?? 0) + ms; const e = a.effect?.getComputedTiming().endTime; if (e !== Infinity && a.currentTime >= e) a.finish(); } };
    window.__step = (k, draw) => {
      for (let i = 0; i < k; i++) { F.each?.(F, F.t); for (const s of sim.list) if (s !== me && s.items.length) s.items.length = 0; g.stage.render = draw && i === k - 1 ? R : () => {}; if (!(draw && i === k - 1) && g.stage.pip?.on) g.stage.pip.on.t += 1 / 60; g.frame(1 / 60); window.__tick(1000 / 60); clock(1000 / 60); F.t += 1 / 60; }
    };
    window.__step(Math.round((S.warm ?? 1) * 60), false);
    window.F = F;
  }, [{ ...S, seed: +opt('seed', S.seed ?? 1), pre: 0, each: 0 }, `${place}`, S.pre ? `${S.pre}` : '', S.each ? `${S.each}` : '']);
  const dir = `${out}/${name}`;
  fs.mkdirSync(dir, { recursive: true });
  const t1 = Date.now();
  const total = Math.round(S.len * 60);
  const pick = n ? new Set(Array.from({ length: n }, (_, i) => Math.round((i * (total - 1)) / (n - 1)))) : null;
  await p.evaluate(() => { window.__step(1, true); window.__step(1, true); });
  for (let i = 0; i < total; i++) {
    const draw = pick ? pick.has(i) : i >= from && i < to;
    await p.evaluate((d) => window.__step(1, d), draw);
    if (draw) await p.screenshot({ path: `${dir}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 95, timeout: 60000 });
  }
  console.log(name, `準備 ${((t1 - t0) / 1000).toFixed(1)}s，拍 ${((Date.now() - t1) / 1000).toFixed(1)}s`, await p.evaluate(() => JSON.stringify({ u: +(F.me.s / F.L).toFixed(3), v: +F.me.speed.toFixed(1), rank: F.me.rank, out: F.sim.list.map((s) => `${s.char.id}:${(s.dist - F.me.dist).toFixed(0)}${s.out > 0 ? s.outKind : ''}`).join(' ') })));
  const ev = await p.evaluate(() => window.__EV ?? null);
  if (ev) fs.writeFileSync(`${out}/${name}.json`, JSON.stringify(ev));
  await c.close();
}
await b.close();

/** 把主角放到 S.u，其他車照 S.cars 排在前後 */
function place(F) {
  const { S, sim, me, L } = F;
  const put = (s, d, off, v) => {
    const z = S.u * L + d;
    const a = sim.track.at(((z % L) + L) % L, off, {});
    s.reset(a.x, a.z, a.yaw, v);
    s.s = ((z % L) + L) % L;
    s.dist = s.maxDist = z + (S.lap ?? 0) * L;
    if (S.lap) Object.assign(s, { lap: S.lap, crossed: true, lapStart: (S.raceT ?? 0) - 76, lapTimes: Array(S.lap).fill(79), gateKey: S.lap * 3 + 2 });
    if (s.pilot) s.pilot.itemT = S.ai ?? 99;
  };
  const list = [[me.char.id, 0, S.off ?? 0], ...(S.cars ?? [])];
  let k = 0;
  for (const s of sim.list) { const c = list.find((x) => x[0] === s.char.id); put(s, c ? c[1] : -60 - k++ * 12, c ? c[2] : 0, c?.[3] ?? S.v ?? 27); }
}
