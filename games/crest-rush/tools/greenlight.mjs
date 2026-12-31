// 單機：綠燈前有沒有哪一台偷跑。第一場、重新開始、再比一場、中途離開再開，各量一次　node tools/greenlight.mjs [地圖]
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/')('playwright');
const map = process.argv[2] ?? 'forest';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({ viewport: { width: 480, height: 240 } })).newPage();
await p.goto(process.env.URL ?? 'http://127.0.0.1:5199/?qa');
await p.waitForFunction(() => window.__game, null, { timeout: 30000 });
await p.evaluate(() => window.CavisSplash.kill());
await p.waitForFunction(() => window.__ready, null, { timeout: 30000 });
await p.evaluate(() => { const g = window.__game; g.stopLoop(); g.autoQ = false; g.autopilot = true; g.stage.render = () => {}; g.frame(1 / 60); g.action('item'); });
await p.evaluate((m) => window.__game.pickMap(m), map);
await p.waitForFunction((m) => window.__game.state === 'select' && !window.__game.busy && window.__game.sim.map.id === m, map, { timeout: 40000 });
let ok = true;
for (const how of ['第一場', '重新開始', '跑到一半重新開始']) {
  const r = await p.evaluate((how) => {
    const g = window.__game;
    if (how === '第一場') g.action('go');
    else { if (how.startsWith('跑')) for (let i = 0; i < 60 * 15; i++) g.frame(1 / 60); g.action('restart'); }
    if (g.talk) g.action('skip');
    let from = null;
    let move = 0;
    let n = 0;
    while (g.state !== 'race' && n++ < 60 * 20) {
      g.frame(1 / 60);
      if (g.state === 'count') {
        from ??= g.sim.list.map((s) => [s.p.x, s.p.z]);
        g.sim.list.forEach((s, i) => (move = Math.max(move, Math.hypot(s.p.x - from[i][0], s.p.z - from[i][1]))));
      }
    }
    const l = g.stage.light;
    const green = l.go === true;
    for (let i = 0; i < 60; i++) g.frame(1 / 60);
    return { state: g.state, move: +move.toFixed(2), green, after: g.sim.list.map((s) => +s.speed.toFixed(0)) };
  }, how);
  const good = r.green && r.move < 0.6;
  ok &&= good;
  console.log(`${good ? '通過' : '失敗'}　${map} ${how}：綠燈前最多動了 ${r.move} 公尺，起跑那一格燈${r.green ? '是' : '不是'}綠的，一秒後車速 ${r.after.join(' ')}`);
}
await b.close();
process.exit(ok ? 0 : 1);
