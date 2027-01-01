// 換房主測試：在 Node 裡開幾台裝置，用會延遲的假房間連起來。node tools/host.mjs
// 每一種情況最後都要：剛好一個房主、大家看到的是同一個、中間沒有超過 1.5 秒沒有房主、房主可以開始比賽
import { Net } from '../src/net/net.js';
let bad = 0;
const CH = ['shiba', 'cat', 'sparrow', 'bear'];
/** ids：房間裡的人（第一個是房主）　lag：延遲毫秒　act：時間（秒）→ 做什麼 */
function run(name, ids, lag, act, want) {
  let clock = 0;
  const peers = new Map();
  const dev = ids.map((id, i) => {
    const me = { state: {}, see: new Map(), box: [] };
    peers.set(id, me);
    const link = { id, set: (p) => { for (const [k, v] of Object.entries(p)) if (v === null) delete me.state[k]; else me.state[k] = v; const j = JSON.stringify(me.state); for (const [k, o] of peers) if (k !== id) o.box.push([clock + lag, id, j]); }, peers: () => [{ id, s: me.state }, ...[...me.see].map(([k, s]) => ({ id: k, s }))], leave: () => { peers.delete(id); for (const o of peers.values()) { o.see.delete(id); o.box = o.box.filter((b) => b[1] !== id); } } };
    return { id, link, i, log: [], net: new Net(link, { name: id, char: CH[i], host: i === 0, setup: i ? null : { map: 'city', bots: 'off' } }, () => clock + i * 777) };
  });
  for (const a of dev) for (const b of dev) if (a !== b) peers.get(a.id).box.push([clock + lag, b.id, JSON.stringify(peers.get(b.id).state)]);
  const D = Object.fromEntries(dev.map((d) => [d.id, d]));
  const todo = Object.entries(act).map(([t, f]) => [+t, f]).sort((a, b) => a[0] - b[0]);
  let none = 0;
  let worst = 0;
  for (let f = 0; f < 60 * 12; f++) {
    clock += 1000 / 60;
    for (const me of peers.values()) while (me.box.length && me.box[0][0] <= clock) { const [, k, j] = me.box.shift(); if (peers.has(k)) me.see.set(k, JSON.parse(j)); }
    while (todo.length && f / 60 >= todo[0][0]) todo.shift()[1](D);
    for (const d of dev) if (!d.dead && !d.asleep) { d.net.tick(1 / 60); for (const e of d.net.out.splice(0)) d.log.push(`${e.type}${e.from ? `←${e.from}` : e.name ? `→${e.name}` : ''}`); }
    none = dev.some((d) => !d.dead && d.net.isHost) ? 0 : none + 1 / 60;
    worst = Math.max(worst, none);
  }
  const live = dev.filter((d) => !d.dead && !d.asleep);
  const hosts = live.filter((d) => d.net.isHost).map((d) => d.id);
  const see = live.map((d) => d.net.players().filter((p) => p.h).map((p) => p.id).join());
  const ok = hosts.join() === want && see.every((x) => x === want) && worst < 1.5 + lag / 500 && live.every((d) => d.net.cfg.map === 'city') && D[want].net.begin();
  if (!ok) bad++;
  console.log(ok ? '✓' : '✗', name, `延遲 ${lag}ms　房主 ${hosts.join('、')}（要是 ${want}）　最久沒房主 ${worst.toFixed(1)} 秒　`, live.map((d) => `${d.id}:${d.log.join(',')}`).join('　'));
}
const die = (d) => { d.net.leave?.(); d.link.leave(); d.dead = true; };
for (const lag of [30, 250, 900]) for (const ids of [['a', 'b', 'c'], ['c', 'b', 'a']]) {
  const [A, B, C] = ids;
  run('交給朋友', ids, lag, { 3: (D) => D[A].net.give(B) }, B);
  run('交出去再交回來', ids, lag, { 3: (D) => D[A].net.give(B), 7: (D) => D[B].net.give(A) }, A);
  run('接手的人再交給第三個', ids, lag, { 3: (D) => D[A].net.give(B), 7: (D) => D[B].net.give(C) }, C);
  run('交出去之後原房主離開', ids, lag, { 3: (D) => D[A].net.give(B), 7: (D) => die(D[A]) }, B);
  run('正要交就離開的朋友', ids, lag, { 3: (D) => { D[A].net.give(B); die(D[B]); } }, A);
  run('對方沒反應（卡住）', ids, lag, { 2.9: (D) => (D[B].asleep = true), 3: (D) => D[A].net.give(B) }, A);
}
console.log(bad, '個不對');
process.exit(bad ? 1 : 0);
