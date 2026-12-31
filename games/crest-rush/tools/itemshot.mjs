// 道具長什麼樣子：每個道具拍「前搖」「生效」「中招」　node tools/itemshot.mjs <資料夾> [道具,道具] [地圖] [畫質]
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
// 環境變數 AT=0.72 把大家先移到賽道的哪裡（隧道、樹洞）
const [dir = '.', ids = 'banana,bubble,magnet,flip,shield,cloud,onigiri', map = 'forest', q = '1'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const c = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: +(process.env.DPR ?? 1) });
await c.addInitScript((qq) => localStorage.setItem('crest-rush', JSON.stringify({ v: 2, map: 'forest', char: 'shiba', opts: { quality: qq } })), q);
const p = await c.newPage();
const bad = [];
p.on('pageerror', (e) => bad.push(e.stack));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text()) && bad.push(m.text().slice(0, 300)));
await p.goto(process.env.URL ?? 'http://127.0.0.1:5199/?qa');
await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
await p.evaluate(() => window.CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 30000 });
await p.evaluate(() => { const g = window.__game; g.stopLoop(); g.autoQ = false; g.autopilot = true; g.frame(1 / 60); });
await p.tap('[data-act=item]');
await p.evaluate((m) => window.__game.pickMap(m), map);
await p.waitForFunction((m) => window.__game.state === 'select' && !window.__game.busy && window.__game.sim.map.id === m, map, { timeout: 40000 });
await p.evaluate(() => { const g = window.__game; g.action('go'); g.action('skip'); });
const run = (n) => p.evaluate((n) => { const g = window.__game; const { stage: S } = g; const R = S.render; S.render = () => {}; for (let i = 0; i < n; i++) g.frame(1 / 60); S.render = R; if (S.pip?.on) S.pip.on.t += 0.5; g.frame(1 / 60); }, n);
await run(60 * 11);
const snap = async (n) => p.screenshot({ path: `${dir}/${n}.png`, timeout: 40000 });
for (const id of ids.split(',')) {
  for (const who of (process.env.WHO ?? 'me,foe').split(',')) {
    await p.evaluate(([id, who, at0]) => {
      const g = window.__game;
      const { sim } = g;
      const me = sim.player;
      if (at0) { const a = sim.track.at(sim.track.length * at0, 0, {}); me.body.setTranslation({ x: a.x, y: a.y + 0.6, z: a.z }, true); me.body.setLinvel({ x: a.tx * 24, y: 0, z: a.tz * 24 }, true); me.body.setRotation({ x: 0, y: Math.sin(a.yaw / 2), z: 0, w: Math.cos(a.yaw / 2) }, true); me.near.s = me.s = sim.track.length * at0; me.p.y = a.y + 0.6; me.v.x = a.tx * 24; me.v.z = a.tz * 24; }
      const S = sim.store;
      Object.assign(S, { shots: [], casts: [], drops: [] });
      const T = sim.track.length;
      sim.list.forEach((s) => { Object.assign(s, { snack: 0, shield: 0, big: 0, magnet: 0, pull: null, rain: 0, dizzy: 0, slick: 0, out: 0, safe: 0, tug: 0, items: [], ghost: 0 }); });
      const o = sim.list.filter((s) => s !== me);
      const at = (s, d, off) => { const a = sim.track.at((me.s + d + T) % T, off, {}); const y = at0 ? a.y + 0.3 : me.p.y; s.dist = me.dist + d; s.s = (me.s + d + T) % T; s.body.setTranslation({ x: a.x, y: y + 0.3, z: a.z }, true); s.body.setLinvel({ x: me.v.x, y: 0, z: me.v.z }, true); };
      if (who === 'me') { at(o[0], 13, -3); at(o[1], 22, 3); at(o[2], 30, 0); }
      else { at(o[0], -9, 2); at(o[1], 12, -3); }
      for (let i = 0; i < 4; i++) g.frame(1 / 60);
      const by = who === 'me' ? me : o[0];
      by.items.length = 0;
      if (who === 'foe') me.items.splice(0, 9, { id: 'shield', wait: 0 });
      me.pilot.itemT = 99;
      const to = { flip: [me, o[1]], magnet: [me], bubble: [me], cloud: [me, o[1]] }[id] ?? [];
      if (who === 'me') S.fire(me, id);
      else if (id === 'banana' || id === 'onigiri' || id === 'shield') (id === 'shield' ? S.fire(me, id) : S.hurt(me, id === 'onigiri' ? 'giant' : id, o[0]));
      else S.fire(o[0], id, { s: o[0].s, off: 0, to });
    }, [id, who, +(process.env.AT ?? 0)]);
    await run(who === 'foe' && ['banana', 'onigiri', 'shield'].includes(id) ? 20 : 40);
    await snap(`${id}-${who}-1`);
    await run(id === 'bubble' ? 60 : 95);
    await snap(`${id}-${who}-2`);
  }
}
console.log(bad.length ? `有錯誤：\n${bad.join('\n')}` : '沒有錯誤');
await b.close();
process.exit(bad.length ? 1 : 0);
