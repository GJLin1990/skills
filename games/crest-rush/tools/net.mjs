// 連線測試：在 Node 裡開兩到三台「裝置」，中間用會延遲、會抖動的假網路連起來，跑完整場比賽。
// 用法：node tools/net.mjs [地圖] [race|item] [人數] [延遲毫秒] [情境: '' | leave | host | sleep] [off：不要電腦]
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { mapById } from '../src/sim/maps.js';
import { CHARS } from '../src/sim/chars.js';
import { mulberry } from '../src/sim/world.js';
import { Net } from '../src/net/net.js';
await R.init();
const [map = 'forest', mode = 'item', N = '2', lag = '80', plot = '', bots = 'on'] = process.argv.slice(2);
const rnd = mulberry(+(process.env.SEED ?? 7)); // 換亂數：SEED=1
let clock = 1000;
let bytes = 0;
let sent = 0;
let biggest = 0;

/** 假房間：每人一份狀態，晚一點才送到別人那裡 */
class Room {
  constructor() {
    this.peers = new Map();
  }
  join(id) {
    const me = { state: {}, see: new Map(), dirty: false, box: [], off: 0 };
    this.peers.set(id, me);
    for (const [k, o] of this.peers) if (k !== id) me.box.push([clock + +lag, k, JSON.stringify(o.state)]);
    return {
      id,
      set: (p) => {
        for (const [k, v] of Object.entries(p)) if (v === null) delete me.state[k];
          else me.state[k] = v;
        me.dirty = true;
      },
      peers: () => [{ id, s: me.state }, ...[...me.see].map(([k, s]) => ({ id: k, s }))],
      leave: () => {
        this.peers.delete(id);
        for (const o of this.peers.values()) o.see.delete(id);
      },
    };
  }
  pump() {
    for (const [id, me] of this.peers) {
      if (me.dirty) {
        me.dirty = false;
        const j = JSON.stringify(me.state);
        sent++;
        bytes += j.length;
        biggest = Math.max(biggest, j.length);
        for (const [k, o] of this.peers) if (k !== id) o.box.push([clock + +lag * (0.7 + rnd() * 0.9) + (rnd() < 0.03 ? 180 : 0), id, j]);
      }
      me.box.sort((a, b) => a[0] - b[0]);
      while (me.box.length && me.box[0][0] <= clock) {
        const [, k, j] = me.box.shift();
        if (this.peers.has(k)) me.see.set(k, JSON.parse(j));
      }
    }
  }
}
const room = new Room();
const dev = Array.from({ length: +N }, (_, i) => {
  const d = { i, id: `p${'cab'[i % 3]}${i}`, skew: i * 5000 + 137 };
  d.net = new Net(room.join(d.id), { name: `玩家${i + 1}`, char: 'shiba', host: i === 0, setup: i === 0 ? { map, mode, level: 'normal', bots } : null }, () => clock + d.skew);
  d.sim = new RaceSim(R, 1, mapById(map));
  d.log = [];
  d.wait = 0;
  return d;
});
const err = [];
const hits = {};
let begun = false;
let gone = false;
const t0 = clock;
const start = performance.now();
for (let f = 0; f < 60 * 420; f++) {
  clock += DT * 1000;
  room.pump();
  for (const d of dev) {
    if (d.dead || (d.nap && clock < d.nap)) continue;
    if (d.nap) {
      // 切回來：把睡掉的時間補回去
      d.sim.raceT += 12;
      d.sim.t += 12;
      d.nap = 0;
    }
    d.net.tick(DT);
    for (const e of d.net.out.splice(0)) {
      d.log.push(`${((clock - t0) / 1000).toFixed(1)}s ${e.type}${e.id ?? e.name ?? ''}`);
      if (e.type === 'start') {
        d.sim.t = 40 - 3;
        d.sim.setup({ lay: 2 + (e.cfg.seed % 9973), racers: Net.racers(e.cfg, d.id), level: e.cfg.level, seed: e.cfg.seed, items: e.cfg.mode === 'item' });
        d.net.attach(d.sim, e.cfg);
        d.load = 60 + d.i * 50;
      }
      if (e.type === 'go') d.count = true;
    }
    if (d.load > 0 && --d.load === 0) d.net.ready();
    if (d.count && d.net.until() <= 0) {
      d.count = false;
      d.sim.start();
      d.sim.pilots.push(d.sim.player.pilot); // 測試裡由電腦代打「玩家」
      d.go = clock;
    }
    if (d.sim.player) {
      d.sim.step();
      for (const e of d.sim.events) if (['struck', 'block', 'use'].includes(e.type)) (hits[d.i] ??= []).push([clock, e.type, d.sim.list.indexOf(e.ski), e.kind ?? e.id]);
      d.net.collect(d.sim.events);
      d.sim.events.length = 0;
    }
  }
  if (!begun && f > 120) begun = dev[0].net.begin(rnd);
  // 兩台裝置看到的同一台車差多遠（以擁有者那台為準）
  if (f % 30 === 0 && dev.every((d) => d.dead || (d.sim.racing && d.sim.raceT > 3 && !d.nap)))
    for (const a of dev)
      for (const b of dev) {
        if (a === b || a.dead || b.dead) continue;
        a.sim.list.forEach((s, i) => {
          if (s.remote || !b.sim.list[i].remote) return;
          const o = b.sim.list[i];
          err.push(Math.hypot(s.p.x - o.p.x, s.p.y - o.p.y, s.p.z - o.p.z));
        });
      }
  if (plot && !gone && dev[0].sim.raceT > 40) {
    gone = true;
    if (plot === 'sleep') dev[0].nap = clock + 12000;
    const d = plot === 'host' ? dev[0] : dev.at(-1);
    if (plot !== 'sleep') {
      d.net.leave();
      d.dead = true;
    }
  }
  if (dev.every((d) => d.dead || (d.sim.cars.length && d.sim.finishOrder.length === d.sim.cars.length))) break;
}
err.sort((a, b) => a - b);
const q = (u) => err[Math.floor(err.length * u)]?.toFixed(2);
console.log(`${map} ${mode} ${N} 人 延遲 ${lag}ms ${plot}　模擬 ${((clock - t0) / 1000).toFixed(0)} 秒，花 ${((performance.now() - start) / 1000).toFixed(1)} 秒`);
console.log(`位置誤差（公尺）中位 ${q(0.5)}　九成 ${q(0.9)}　99% ${q(0.99)}　最大 ${q(0.9999)}　樣本 ${err.length}`);
console.log(`流量：每人每秒 ${(sent / dev.length / ((clock - t0) / 1000)).toFixed(1)} 次、${(bytes / dev.length / ((clock - t0) / 1000) / 1024).toFixed(1)} KB，單次最大 ${biggest} 位元組`);
for (const d of dev) {
  console.log(` ${d.id} ${d.dead ? '（離開）' : ''}`, d.log.join('、'));
  if (!d.dead) console.log('   名次', d.sim.order.map((s) => `${s.char.name}${s.human ? '*' : ''} ${s.finished ? s.finishTime.toFixed(2) : '沒跑完'}`).join('　'), '　重生', d.sim.list.map((s) => s.respawns).join(''), '　延遲', d.net.ping());
}
const live = dev.filter((d) => !d.dead);
const key = (d) => d.sim.order.map((s) => s.char.id).join();
const same = live.every((d) => key(d) === key(live[0]));
const n = (d, t) => (hits[d.i] ?? []).filter((h) => h[1] === t).length;
console.log('  中招/擋下/使用 各裝置看到的次數', dev.map((d) => ['struck', 'block', 'use'].map((t) => n(d, t)).join('/')).join('　'));
const bad = [];
if (!same) bad.push('名次不一致');
if (!live.every((d) => d.sim.finishOrder.length === d.sim.cars.length)) bad.push('有人沒跑完');
const want = bots === 'off' ? live.length : 6;
if (!live.every((d) => d.sim.cars.length === want)) bad.push(`應該有 ${want} 台車，實際 ${live.map((d) => d.sim.cars.length)}`);
// 同樣的延遲，車子越快就差越遠：容許的是「約 0.09 秒內開過的距離」，延遲越大再放寬
const pace = live[0].sim.track.length * live[0].sim.laps / Math.max(1, Math.min(...live[0].sim.cars.map((s) => s.finishTime || 999)));
if (+q(0.9) > pace * (0.03 + +lag * 0.00065)) bad.push(`位置差太多，容許 ${(pace * (0.03 + +lag * 0.00065)).toFixed(2)}`);
if (biggest > 4000) bad.push('超過 4 KB');
if (!plot && new Set(dev.map((d) => n(d, 'struck'))).size > 1) bad.push('中招次數不一致');
console.log(bad.length ? `FAIL ${bad.join('、')}` : 'PASS');
process.exit(bad.length ? 1 : 0);
