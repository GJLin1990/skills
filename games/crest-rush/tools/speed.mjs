// 「車子自己變慢」偵測器：模擬一直推著方向盤往前開的人，找出油門斷掉、時速往下掉的每一段，並分出原因
// 用法：node tools/speed.mjs [地圖] [拇指往下滑多少像素]　不給參數就只檢查方向盤該走的時候走、該停的時候停
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import { mapById } from '../src/sim/maps.js';
import * as A from '../src/sim/assist.js';
await R.init();
const [map, sag = '0'] = process.argv.slice(2);
if (!map) {
  const bad = [];
  const ok = (v, m, s) => v || bad.push(`${m}（油門 ${s.gas} 煞車 ${s.back.toFixed(2)} 轉向 ${s.steer.toFixed(2)}）`);
  /** path：[[幾秒, x, y]…]，手指照著走，一秒 60 步 */
  const play = (path, live = true) => {
    const s = new A.TouchStick();
    s.live = live;
    let [, x, y] = path[0];
    s.down(x, y, 0, 0);
    for (const [t, tx, ty] of path.slice(1)) {
      const k = Math.max(1, Math.round(t * 60));
      const [ax, ay] = [x, y];
      for (let i = 1; i <= k; i++) { x = ax + ((tx - ax) * i) / k; y = ay + ((ty - ay) * i) / k; s.move(x, y); s.tick(live); }
    }
    return s;
  };
  // 中心固定在 (0, 0)，46 px 到底。朋友小孩的玩法：一路往上推很高，再拉下來
  let s = play([[0, 0, -30], [1, 0, -140], [0.4, 0, -10], [1, 0, 0]]);
  ok(s.gas === 1 && !s.back, '推太高再往下拉，油門斷了', s);
  s = play([[0, 20, -30], [1, 120, -140], [0.4, 0, 0]]);
  ok(s.x0 === 0 && s.y0 === 0 && s.steer === 0, '方向盤的中心跑掉了', s);
  s = play([[0, 0, -30], [1, 0, -30], [8, 0, 34]]);
  ok(s.gas === 1 && !s.back, '慢慢往下滑，油門斷了', s);
  s = play([[0, 0, 0], [0.1, 0, 0]]);
  ok(s.gas === 1, '手指放在方向盤上，沒有前進', s);
  for (const x of [-46, 46]) { s = play([[0, 0, -30], [0.2, x, 30]]); ok(s.gas === 1 && !s.back && s.steer * x > 40, '往斜下方打方向，變成煞車', s); }
  s = play([[0, 0, -30], [0.1, 38, -10], [0.1, -38, -4], [0.1, 30, 12], [0.1, 0, 4]]);
  ok(s.gas === 1 && !s.back && !s.steer, '左右轉完回到中間，油門斷了或沒有回正', s);
  for (const t of [0.1, 0.2, 0.35, 0.5]) { s = play([[0, 0, -30], [1, 0, -30], [t, 0, 42]]); ok(!s.gas && s.back > 0.3, `${t} 秒拉到最下面，沒有煞車`, s); }
  s = play([[0, 0, -30], [0.3, 0, 42], [5, 0, 32]]);
  ok(!s.gas && s.back > 0.2, '一直往下拉著，煞車自己鬆掉', s);
  s = play([[0, 0, -30], [0.3, 0, 42], [0.3, 0, 0]]);
  ok(s.gas === 1 && !s.back, '煞完放回中間，沒有再前進', s);
  s = play([[0, 0, 0], [0.2, 0, -36], [0.2, 0, 0]], false);
  ok(!s.gas, '倒數時放回中間，還踩著油門，起步抓不準', s);
  s.tick(true); ok(!s.gas, '綠燈亮了自己往前開', s);
  s.move(0, -20); ok(s.gas === 1, '綠燈後往前推，沒有前進', s);
  s.up(); ok(!s.gas && !s.go, '放手還在加油', s);
  console.log(bad.length ? `FAIL ${bad.join('　')}` : 'PASS 方向盤：中心不會跑、推高再拉下來不斷油、拉到最下面煞得住、放手就停');
  process.exit(bad.length ? 1 : 0);
}
const sim = new RaceSim(R, 1, mapById(map));
sim.t = 34;
sim.setup({ racers: [{ kind: 'player', char: CHARS[0] }], level: 'normal', seed: 3 });
for (let i = 0; i < 180; i++) sim.step();
sim.start();
const m = sim.player;
const tr = sim.track;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ts = new A.TouchStick();
ts.down(0, -30, 0, 0);
let finger = 0, n = 0, u = 0, off = 0, brk = 0;
const uq = [], why = {}, sp = [];
let peak = 0;
while (!m.finished && sim.raceT < 400 && m.lap < 1) {
  if (n % 6 === 0) {
    const a = tr.at(m.s + 6 + m.speed * 0.85, 0);
    const want = Math.atan2(a.x - m.p.x, a.z - m.p.z);
    const head = Math.atan2(m.fwd.x, m.fwd.z);
    const course = m.speed > 5 ? Math.atan2(m.v.x, m.v.z) : head;
    uq.push(wrap(want - (course + 0.4 * wrap(head - course))) * -2.6);
    u = Math.max(-1, Math.min(1, uq[uq.length - 3] ?? 0));
  }
  const c = m.controls;
  finger += Math.max(-420 * DT, Math.min(420 * DT, u * 55 - finger));
  // 先好好推著，開兩秒以後拇指慢慢往下滑
  ts.move(finger, -30 + Math.min(+sag, Math.max(0, sim.raceT - 2) * 12));
  ts.tick(true);
  c.steer = ts.steer; c.throttle = ts.gas; c.brake = ts.back; c.drift = false;
  if (ts.gas < 0.5 && !ts.back) off += DT;
  if (ts.back) brk += DT;
  const steer = Math.abs(ts.steer);
  const gas = ts.gas;
  A.assist(m, tr, 'normal');
  sim.step();
  sim.events.length = 0;
  const k = m.speed * 3.6;
  if (sim.raceT > 6) {
    sp.push(k);
    if (k < 100) { const w = ts.back ? '變成煞車' : gas < 0.5 ? '油門斷掉' : m.rail > 0 ? '貼護欄' : m.airborne ? '騰空' : m.fall > 0 ? '掉落' : steer > 0.6 ? '大轉彎' : tr.at(m.s + 4, 0).h - tr.at(m.s - 4, 0).h > 0.6 ? '上坡' : '其他'; why[w] = (why[w] ?? 0) + DT; }
  }
  n++;
}
sp.sort((a, b) => a - b);
const q = (x) => sp[Math.floor(x * (sp.length - 1))].toFixed(0);
console.log(map, `拇指下滑 ${sag}`, `一圈 ${sim.raceT.toFixed(1)} 秒`, `時速 最低${q(0)} 5%${q(0.05)} 20%${q(0.2)} 中位${q(0.5)} 最高${q(1)}`, `沒油門 ${off.toFixed(1)}s 變煞車 ${brk.toFixed(1)}s`, '低於100的原因', JSON.stringify(Object.fromEntries(Object.entries(why).map(([a, b]) => [a, +b.toFixed(1)]))));
process.exit(0);
