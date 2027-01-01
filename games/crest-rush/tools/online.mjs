// 連線實測：同一個瀏覽器開兩頁，走真正的介面開房間、加入、開賽、跑完、回房間。
// 用法：node tools/online.mjs [room|p2p] [網址] [截圖資料夾]
//   room：假裝在 Claude 的頁面裡（用 BroadcastChannel 模擬平台的房間）　p2p：真的走 Trystero + WebRTC，中繼站在本機
import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ?? '/opt/')('playwright');
const [kind = 'room', at, shots = ''] = process.argv.slice(2);
const LAPS = +(process.env.LAPS ?? 1);
const QUICK = !!process.env.QUICK; // 只測到比賽中，不等跑完
const HITCH = +(process.env.HITCH ?? 0); // 讓 B 在倒數時每 0.7 秒卡住幾毫秒，模擬比較慢的手機
const SLOW = +(process.env.SLOW ?? 0); // 讓 B 比賽時每一格多花幾毫秒，模擬畫面跑不順的手機
const MAP = process.env.MAP ?? (process.env.SOLO ? 'forest' : 'tale'); // 森林是標題畫面那張圖，不會重建賽道，最容易留下上一場的東西
const SOLO = !!process.env.SOLO; // 關掉電腦，只有兩個玩家比
const FILE = process.env.FILE; // 換一個打包檔來測（跟舊版比較用）
const stop = [];
let url = at;
if (!url) {
  const web = process.env.WEB && path.resolve(import.meta.dirname, '../dist/web'); // WEB=1：測網站版，地圖分開下載
  const html = fs.readFileSync(FILE ?? (web ? path.join(web, 'index.html') : path.resolve(import.meta.dirname, '../release/ZOOM.html')));
  const srv = http.createServer((q, res) => {
    const part = web && /^\/maps\/([\w-]+\.(bin|mp3|jpg))$/.exec(q.url);
    if (part) return void res.writeHead(200).end(fs.readFileSync(path.join(web, 'maps', part[1])));
    res.writeHead(200, { 'content-type': 'text/html' }).end(html);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  stop.push(() => (srv.closeAllConnections(), srv.close()));
  url = `http://127.0.0.1:${srv.address().port}/?qa`;
}

/** 平台的房間長這樣：presence 合併、只送最新、離開就消失 */
const mockRoom = () => {
  const make = (name) => {
    const ch = new BroadcastChannel(`mock:${name}`);
    const id = Math.random().toString(36).slice(2, 14);
    const see = new Map();
    let mine = {};
    let due = 0;
    const post = () => ch.postMessage({ k: 'st', id, s: mine });
    ch.onmessage = ({ data }) => {
      if (data.k === 'st') see.set(data.id, data.s);
      else if (data.k === 'hi') post();
      else see.delete(data.id);
    };
    ch.postMessage({ k: 'hi' });
    const row = (peer, presence, sameTab) => Object.freeze({ peer, presence, sameTab, isMe: sameTab, by: null, kind: 'viewer', guest: false });
    return {
      presence: async (p) => {
        const next = { ...mine };
        for (const [k, v] of Object.entries(p)) if (v === null) delete next[k];
          else next[k] = v;
        const j = JSON.stringify(next);
        if (new TextEncoder().encode(j).length > 4096) throw Object.assign(new Error('too big'), { code: 'invalid_argument' });
        window.__big = Math.max(window.__big ?? 0, j.length);
        mine = JSON.parse(j);
        due ||= setTimeout(() => {
          due = 0;
          post();
        }, 33);
      },
      peers: () => [row(id, mine, true), ...[...see].map(([k, s]) => row(k, s, false))],
      leave: async () => {
        clearTimeout(due);
        due = 1;
        ch.postMessage({ k: 'by', id });
        ch.close();
      },
    };
  };
  const lobby = make('lobby');
  window.claude = { use: async (n) => (n === 'room' ? { ...lobby, join: async (r) => make(r) } : null) };
};

/** 最小的 Nostr 中繼站：只負責讓兩頁找到彼此 */
async function relay() {
  const { WebSocketServer } = createRequire(import.meta.url)(process.env.WS ?? 'ws');
  const srv = http.createServer();
  const wss = new WebSocketServer({ server: srv });
  const subs = new Map();
  let n = 0;
  wss.on('connection', (ws) => {
    subs.set(ws, new Map());
    ws.on('close', () => subs.delete(ws));
    ws.on('message', (m) => {
      const [t, a, ...rest] = JSON.parse(m);
      if (t === 'REQ') subs.get(ws).set(a, rest);
      else if (t === 'CLOSE') subs.get(ws).delete(a);
      else if (t === 'EVENT') {
        n++;
        ws.send(JSON.stringify(['OK', a.id, true, '']));
        const ok = (f) => (!f.kinds || f.kinds.includes(a.kind)) && Object.entries(f).every(([k, v]) => k[0] !== '#' || a.tags.some((x) => x[0] === k[1] && v.includes(x[1])));
        for (const [o, l] of subs) for (const [id, fs] of l) if (fs.some(ok)) o.send(JSON.stringify(['EVENT', id, a]));
      }
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  stop.push(() => srv.close());
  return { url: `ws://127.0.0.1:${srv.address().port}`, count: () => n };
}

const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
stop.push(() => b.close());
const c = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: shots ? 2 : 1 });
const r = kind === 'p2p' ? await relay() : null;
if (r) await c.addInitScript((u) => (window.__relay = u), r.url);
else await c.addInitScript(mockRoom);
const bad = [];
const open = async (name) => {
  const p = await c.newPage();
  p.on('pageerror', (e) => bad.push(`${name} ${e.message.slice(0, 200)}`));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall|AudioContext was not allowed/.test(m.text()) && bad.push(`${name} ${m.text().slice(0, 200)}`)); // 沒有真人點擊，瀏覽器不開聲音；聲音由 sound.mjs 測
  await p.goto(url);
  await p.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await p.evaluate(() => {
    CavisSplash.kill();
    const g = window.__game;
    g.autoQ = false;
    g.muted = true;
    g.applyOpts();
    g.__draw = g.stage.render.bind(g.stage);
    g.stage.render = () => {}; // 只測流程，不用每張都畫
  });
  await p.waitForFunction(() => window.__game.state === 'title' && window.__ready !== false, null, { timeout: 60000 });
  return p;
};
const snap = async (p, n) => {
  if (!shots) return;
  await p.evaluate(() => (__game.stage.render = __game.__draw));
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${shots}/net-${n}.png` });
  await p.evaluate(() => (__game.stage.render = () => {}));
};
const check = (ok, why) => !ok && bad.push(why);
try {
  const [A, B] = await Promise.all([open('A'), open('B')]);
  for (const [p, n] of [[A, '狗寶'], [B, '小明']]) {
    await p.tap('[data-act=online]');
    await p.fill('[data-id=netName]', n);
  }
  await A.tap('[data-act=host]');
  await A.waitForFunction(() => __game.current === 'lobby', null, { timeout: 30000 });
  const code = await A.evaluate(() => __game.code);
  if (kind === 'room') {
    await B.waitForSelector('[data-room]', { timeout: 8000 });
    await snap(B, 'door');
    await B.tap('[data-room]');
  } else {
    await B.fill('[data-id=netCode]', code);
    await B.tap('[data-id=joinForm] button');
  }
  await B.waitForFunction(() => __game.current === 'lobby', null, { timeout: 30000 });
  await A.waitForFunction(() => __game.net.players().length === 2, null, { timeout: 15000 });
  await A.waitForTimeout(500);
  const who = (p) => p.evaluate(() => __game.net.players().map((x) => `${x.name}:${x.char}${x.h ? ':房主' : ''}`).join(' '));
  console.log('房號', code, '｜A 看到', await who(A), '｜B 看到', await who(B));
  check((await who(A)) === (await who(B)), '兩邊名單不一樣');
  check(await B.evaluate(() => __game.net.players()[0].char !== __game.net.players()[1].char), '兩個人同一隻動物');
  await A.tap('[data-act=pickmap]');
  await A.tap(`[data-netmap=${MAP}]`);
  await A.tap('[data-act=pickrule]');
  await A.tap('[data-seg=netMode] [data-v=item]');
  if (SOLO) await A.tap('[data-seg=netBots] [data-v=off]');
  await A.tap('[data-act=hall]');
  check(await B.evaluate(() => document.querySelector('[data-act=pickmap]').disabled && document.querySelector('[data-act=pickrule]').disabled), '客人也能改地圖或規則');
  await B.waitForFunction(([m, b]) => __game.net.cfg.map === m && __game.net.cfg.mode === 'item' && __game.net.cfg.bots === b, [MAP, SOLO ? 'off' : 'on'], { timeout: 5000 });
  console.log('空位顯示', await B.evaluate(() => [...document.querySelectorAll('.seats li')].map((l) => l.textContent.trim()).join('｜')), '　按鈕', await A.evaluate(() => document.querySelector('[data-id=begin]').textContent));
  check(await B.evaluate(() => document.querySelector('[data-id=begin]').disabled), '客人也能按開始');
  // 房主換人：A 點 B 兩下，B 變房主；B 再點 A 兩下交回來
  const boss = (p) => p.evaluate(() => [__game.net.isHost, __game.net.players().filter((x) => x.h).length, document.querySelectorAll('[data-pass]').length, document.querySelector('[data-id=begin]').disabled, document.querySelector('[data-id=lobbyNote]').textContent]);
  for (const [x, y, t] of [[A, B, 'A 交給 B'], [B, A, 'B 交回 A']]) {
    await x.tap('[data-pass]');
    await x.waitForTimeout(250);
    check(await x.evaluate(() => __game.net.isHost && !!document.querySelector('.seats .arm')), '點一下就換掉了，應該要再點一下才算');
    if (x === A && shots) { // 截圖很慢，會超過四秒自動取消，所以截完重點一次
      await snap(A, 'pass');
      await x.waitForFunction(() => !document.querySelector('.seats .arm'), null, { timeout: 9000 });
      await x.tap('[data-pass]');
    }
    await x.tap('[data-pass]');
    await y.waitForFunction(() => __game.net.isHost, null, { timeout: 8000 });
    await x.waitForFunction(() => !__game.net.isHost && __game.net.players().filter((p) => p.h).length === 1, null, { timeout: 8000 });
    await y.waitForFunction(() => __game.net.players().filter((p) => p.h).length === 1 && document.querySelector('[data-pass]'), null, { timeout: 8000 });
    const r = [await boss(x), await boss(y)];
    console.log('換房主', t, JSON.stringify(r));
    check(!r[0][0] && r[1][0] && !r[0][2] && r[1][2] === 1 && r[0][3] && !r[1][3] && r[0][4] && r[1][4], '換房主之後畫面不對');
    check(await y.evaluate((m) => __game.net.cfg.map === m && __game.net.cfg.mode === 'item', MAP), '換房主之後設定跑掉');
  }
  await snap(A, 'lobby');
  await snap(B, 'guest');
  await A.tap('[data-act=begin]');
  await Promise.all([A, B].map((p) => p.waitForFunction(() => __game.talk, null, { timeout: 25000 }))).catch(async (e) => {
    for (const p of [A, B]) console.log(await p.evaluate(() => JSON.stringify([__game.state, __game.current, __game.busy, __game.net?.me, __game.net?.cfg, __game.net?.list.map((x) => [x.id, x.r, x.g, !!x.h])])));
    throw e;
  });
  for (const [p, ms, slow] of [[A, 0, 0], [B, HITCH, SLOW]])
    await p.evaluate(([ms, slow]) => {
      const g = __game;
      const { sim } = g;
      const go = sim.start.bind(sim);
      const step = sim.step.bind(sim);
      window.__ran = 0;
      sim.step = (...a) => {
        if (sim.racing) window.__ran += 1 / 60;
        return step(...a);
      };
      const { render } = g.stage;
      let was = 0;
      window.__fps = [];
      g.stage.render = function (dt) {
        if (g.state === 'race') {
          for (const t = performance.now(); performance.now() - t < slow; );
          const n = performance.now();
          if (was) window.__fps.push(n - was);
          was = n;
        }
        return render.call(this, dt);
      };
      sim.start = () => {
        if (sim.list.every((s) => s.grid0)) window.__green = [Date.now(), Math.max(...sim.list.map((s) => (s.grid0 ? Math.hypot(s.p.x - s.grid0[0], s.p.z - s.grid0[1]) : 0)))];
        go();
      };
      sim.list.forEach((s) => (s.grid0 = [s.p.x, s.p.z]));
      if (ms) setInterval(() => {
        if (g.hold || !['intro', 'count'].includes(g.state)) return;
        for (const t = performance.now(); performance.now() - t < ms; );
      }, 700);
    }, [ms, slow]);
  const cars = await Promise.all([A, B].map((p) => p.evaluate(() => __game.sim.list.length)));
  console.log('賽場上幾台車', cars.join(' '));
  check(cars.every((n) => n === (SOLO ? 2 : 6)), '車子數量不對');
  await A.waitForTimeout(700);
  await A.tap('[data-act=skip]');
  await A.waitForTimeout(900);
  console.log('A 先準備好，畫面顯示：', await A.evaluate(() => (__game.el.wait.hidden ? '（沒有）' : __game.el.wait.textContent)));
  await snap(A, 'wait');
  if (shots) await B.bringToFront(); // 截過圖的分頁會搶走前景，另一頁就不動了
  await B.tap('[data-act=skip]');
  const at = await Promise.all([A, B].map((p) => p.waitForFunction(() => __game.state === 'race' && Date.now(), null, { timeout: 30000, polling: 16 }).then((h) => h.jsonValue())));
  console.log('起跑時間差', Math.abs(at[0] - at[1]), 'ms');
  const green = await Promise.all([A, B].map((p) => p.evaluate(() => window.__green)));
  console.log('綠燈時間差', Math.abs(green[0][0] - green[1][0]), 'ms　綠燈那一刻，畫面上已經有車離開起跑格（公尺）：A', green[0][1].toFixed(2), 'B', green[1][1].toFixed(2));
  check(Math.abs(green[0][0] - green[1][0]) < 120 + HITCH, '綠燈差太多'); // 畫面凍住的那段時間沒辦法亮燈
  check(green.every((g) => g[1] < 1), '綠燈前有車先跑了');
  for (const p of [A, B]) await p.evaluate((n) => ((__game.autopilot = true), (__game.sim.laps = n)), LAPS);
  await A.waitForTimeout(9000);
  await snap(A, 'raceA');
  await snap(B, 'raceB');
  const pos = await Promise.all([A, B].map((p) => p.evaluate(() => [Date.now(), __game.sim.list.map((s) => [s.p.x, s.p.z, !!s.remote, s.char.name])])));
  const gap = pos[0][1].map((a, i) => Math.hypot(a[0] - pos[1][1][i][0], a[1] - pos[1][1][i][1]));
  console.log('同一時間兩邊看到的位置差（公尺）', gap.map((v) => v.toFixed(1)).join(' '), '取樣差', Math.abs(pos[0][0] - pos[1][0]), 'ms');
  check(gap.every((v) => v < 14), '位置差太多');
  check(pos[0][1].every((x, i) => x[2] !== pos[1][1][i][2]), '有車子沒人負責，或兩邊都在算');
  const ran = await Promise.all([A, B].map((p) => p.evaluate(() => [window.__ran / ((Date.now() - window.__green[0]) / 1000), 1000 / (window.__fps.reduce((a, v) => a + v, 0) / window.__fps.length)])));
  console.log('真實時間過 1 秒，車子跑了幾秒：A', ran[0][0].toFixed(2), `（每秒 ${ran[0][1].toFixed(0)} 格）　B`, ran[1][0].toFixed(2), `（每秒 ${ran[1][1].toFixed(0)} 格）`);
  check(ran.every((v) => v[0] > 0.93), '手機跑不順的人，車子也跟著變慢');
  // 比賽中打開選單，比賽要繼續走
  await B.evaluate(() => __game.pause(true));
  const t1 = await B.evaluate(() => __game.sim.raceT);
  await B.waitForTimeout(700);
  check((await B.evaluate(() => __game.sim.raceT)) > t1 + 0.2, '選單打開時比賽停住了');
  await snap(B, 'menu');
  await B.evaluate(() => __game.pause(false));
  if (QUICK) throw null;
  await Promise.all([A, B].map((p) => p.waitForFunction(() => __game.state === 'result', null, { timeout: 200000 })));
  await A.waitForFunction(() => __game.sim.finishOrder.length === __game.sim.list.length, null, { timeout: 60000 });
  await B.waitForFunction(() => __game.sim.finishOrder.length === __game.sim.list.length, null, { timeout: 60000 });
  const res = (p) => p.evaluate(() => __game.sim.order.map((s) => `${s.char.name} ${s.finishTime.toFixed(2)}`).join('、'));
  const [ra, rb] = [await res(A), await res(B)];
  console.log('A', ra, '\nB', rb);
  check(ra === rb, '兩邊成績不一樣');
  await snap(B, 'result');
  await B.tap('.result [data-act=room]');
  await B.waitForFunction(() => __game.current === 'lobby');
  await A.tap('.result [data-act=room]');
  await A.waitForFunction(() => __game.current === 'lobby' && !document.querySelector('[data-id=begin]').disabled, null, { timeout: 8000 });
  await A.tap('[data-act=leave]');
  await B.waitForFunction(() => __game.net?.isHost, null, { timeout: 15000 });
  console.log('房主離開後，B 接手當房主；最大狀態', await B.evaluate(() => window.__big ?? 0), '位元組', r ? `，經過中繼站 ${r.count()} 則` : '');
} catch (e) {
  if (e) bad.push(e.message.slice(0, 300));
} finally {
  for (const f of stop) await f();
}
console.log(bad.length ? `FAIL\n${[...new Set(bad)].join('\n')}` : 'PASS');
process.exit(bad.length ? 1 : 0);
