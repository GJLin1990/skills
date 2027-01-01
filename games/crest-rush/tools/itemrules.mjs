// 道具規則：前搖時放盾擋不擋得住（盾在第一格、第二格）、每個效果幾秒、一場比賽平均中招多久
// node tools/itemrules.mjs rules | load <地圖> | draw（各名次抽到什麼）
import R from '@dimforge/rapier3d-compat';
import { RaceSim } from '../src/sim/race.js';
import { mapById } from '../src/sim/maps.js';
import { LAST, WIND } from '../src/sim/items.js';
import { CHARS } from '../src/sim/chars.js';

await R.init();
const [what = 'rules', map = 'city'] = process.argv.slice(2);
const sim = new RaceSim(R, 1, mapById(map));
const begin = (seed, sec) => {
  sim.t = 40;
  sim.setup({ racers: CHARS.map((c) => ({ kind: 'ai', char: c })), level: 'normal', seed, items: true });
  for (let i = 0; i < 60; i++) sim.step();
  sim.start();
  for (let i = 0; i < 60 * sec; i++) sim.step();
};
let bad = 0;
const check = (name, ok, note = '') => {
  if (!ok) bad++;
  console.log(`${ok ? '通過' : '失敗'}　${name}　${note}`);
};
if (what === 'rules') {
  begin(2, 12);
  const store = sim.store;
  store.think = () => {}; // 只看規則，電腦不要自己用道具
  store.boxes.forEach((b) => (b.taken = 1e9));
  const wipe = () => {
    store.casts = [];
    store.shots = [];
    store.drops = [];
    for (const s of sim.list) Object.assign(s, { items: [], shield: 0, big: 0, magnet: 0, pull: null, dizzy: 0, slick: 0, out: 0, safe: 0, tug: 0, snack: 0, mini: 0, ghost: 0 });
  };
  const hurtBy = { bubble: (o) => o.out > 0, magnet: (o) => o.tug > 0.35, flip: (o) => o.dizzy > 0, cloud: (o) => o.out > 0 && o.outKind === 'snow' };
  for (const id of ['bubble', 'magnet', 'flip', 'cloud']) {
    for (const plan of ['沒放盾', '盾在第一格', '盾在第二格']) {
      wipe();
      const by = sim.list.find((s) => s.rank === 6);
      const o = store.prey(by)[0];
      by.items.push({ id, wait: 0 });
      if (id === 'bubble') for (const s of sim.list) if (s !== o) s.safe = 9; // 別台不要跑來擋飛碟
      if (plan === '盾在第一格') o.items.push({ id: 'shield', wait: 0, slot: 0 });
      if (plan === '盾在第二格') o.items.push({ id: 'banana', wait: 0, slot: 0 }, { id: 'shield', wait: 0, slot: 1 });
      store.use(by);
      let seen = 0;
      let hit = 0;
      let blocked = false;
      const press = 0.7; // 看到警告 0.7 秒後才按
      let kept = true; // 直接點第二格的盾，第一格的香蕉皮要留在原位
      sim.events.length = 0;
      for (let t = 0; t < 7; t += 1 / 60) {
        if (store.threat(o)) seen += 1 / 60;
        if (plan !== '沒放盾' && o.items.length && seen >= press) {
          if (plan === '盾在第一格') store.use(o, 0);
          else if (o.items.some((i) => i.slot === 1)) {
            store.use(o, 1);
            kept = o.items.length === 1 && o.items[0].id === 'banana' && o.items[0].slot === 0;
          }
        }
        sim.step();
        if (process.env.DBG === `${id}${plan}` && Math.round(t * 60) % 6 === 0) for (const b of store.shots) console.log(t.toFixed(2), 'd', b.near?.toFixed(1), '側', b.off.toFixed(1), o.near.off.toFixed(1), '高', b.y.toFixed(1), o.p.y.toFixed(1), 'v', b.v.toFixed(0), o.speed.toFixed(0), 'ghost', o.ghost.toFixed(1), 'safe', o.safe.toFixed(1), b.target === o);
        blocked ||= sim.events.some((e) => e.type === 'block' && e.ski === o);
        sim.events.length = 0;
        if (!hit && hurtBy[id](o)) hit = t;
      }
      if (plan === '沒放盾') check(`${id} 沒放盾會中`, hit > 0 && seen >= WIND[id] - 0.05, `警告 ${seen.toFixed(1)} 秒，${hit.toFixed(1)} 秒後中招`);
      else check(`${id} ${plan}`, blocked && !hit && kept, `警告 ${seen.toFixed(1)} 秒　擋到 ${blocked}　中招 ${hit.toFixed(1)}　剩盾 ${o.shield.toFixed(1)}　名次 ${o.rank} 飛彈 ${store.shots.length}`);
    }
  }
  // 自己領先的時候，攻擊要打得到後面那台
  for (const id of ['bubble', 'magnet', 'flip', 'cloud']) {
    wipe();
    const by = sim.list.find((s) => s.rank === 1);
    const o = store.prey(by)[0];
    if (id === 'bubble') for (const s of sim.list) if (s !== o) s.safe = 9;
    by.items.push({ id, wait: 0 });
    store.use(by);
    let hit = 0;
    let seen = 0;
    for (let t = 0; t < 7; t += 1 / 60) {
      if (store.threat(o)) seen += 1 / 60;
      sim.step();
      sim.events.length = 0;
      if (!hit && hurtBy[id](o)) hit = t;
    }
    check(`領先時 ${id} 打後面`, hit > 0 && seen >= WIND[id] - 0.05, `警告 ${seen.toFixed(1)} 秒，${hit.toFixed(1)} 秒後打中第 2 名`);
  }
  // 一個道具最多打到兩個人：最後一名用，把其他五台都排在打得到的地方
  for (const id of ['banana', 'bubble', 'magnet', 'flip', 'cloud', 'onigiri']) {
    begin(3, 9);
    store.boxes.forEach((b) => (b.taken = 1e9));
    wipe();
    const by = sim.list.find((s) => s.rank === 6);
    const foes = sim.list.filter((s) => s !== by);
    const hit = new Set();
    let n = 0;
    const put = (s, d, off) => {
      const a = sim.track.at(by.s + d, off, {});
      s.body.setTranslation({ x: a.x, y: by.p.y + 0.3, z: a.z }, true);
      s.body.setLinvel({ x: a.tx * 24, y: 0, z: a.tz * 24 }, true);
      s.body.setRotation({ x: 0, y: Math.sin(a.yaw / 2), z: 0, w: Math.cos(a.yaw / 2) }, true);
    };
    if (id === 'banana') foes.forEach((s, i) => put(s, -50 - i * 7, 0));
    else foes.forEach((s, i) => put(s, 9 + i * 8, ((i % 3) - 1) * 2));
    sim.step();
    by.items.push({ id, wait: 0 });
    store.use(by);
    sim.events.length = 0;
    let far = 0;
    for (let t = 0; t < 12; t += 1 / 60) {
      // 一台一台送上門：飯糰和香蕉皮要碰得到才算
      if (id === 'onigiri' && by.big > 0 && Math.round(t * 60) % 60 === 30) put(foes[far++ % 5], 4, 0);
      // 三片香蕉皮同時踩上三台，也只能算兩台
      if (id === 'banana' && Math.abs(t - 0.5) < 1 / 121) store.drops.filter((d) => d.lot.size < 2).forEach((d, i) => {
        foes[i].body.setTranslation({ x: d.x, y: d.y + 0.5, z: d.z }, true);
        foes[i].body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      });
      if (id === 'magnet' && by.magnet > 0) for (const o of foes) if (o.dist > by.dist) o.body.setLinvel({ x: o.v.x * 0.97, y: o.v.y, z: o.v.z * 0.97 }, true); // 前面的慢下來，讓牠追得過去
      sim.step();
      for (const e of sim.events) if (e.type === 'struck' && e.by === by) { hit.add(e.ski); n++; }
      sim.events.length = 0;
    }
    check(`${id} 最多打到兩個人`, hit.size <= 2 && hit.size >= (['bubble', 'magnet'].includes(id) ? 1 : 2), `打到 ${hit.size} 個人，共 ${n} 次${id === 'banana' ? `，路上還剩 ${store.drops.length} 片` : ''}`);
  }
  begin(2, 12);
  store.boxes.forEach((b) => (b.taken = 1e9));
  for (const [id, k, sec] of [['snack', 'snack', LAST.snack], ['shield', 'shield', LAST.shield], ['onigiri', 'big', LAST.big]]) {
    wipe();
    const s = sim.list.find((x) => x.rank === 1);
    s.items.push({ id, wait: 0 });
    store.use(s);
    let t = 0;
    let on = 0;
    for (; t < 18; t += 1 / 60) {
      sim.step();
      if (s[k] > 0) on += 1 / 60;
      else if (on) break;
    }
    check(`${id} 持續時間`, Math.abs(on - sec) < 0.2, `${on.toFixed(1)} 秒`);
  }
} else if (what === 'draw') {
  // 每一名各抽很多次（一場大約抽八次，連著抽才看得出會不會一直重複）
  begin(1, 0);
  const RUSH = ['snack', 'onigiri', 'magnet'];
  const HIT = ['bubble', 'flip', 'cloud', 'banana'];
  for (let rank = 1; rank <= 6; rank++) {
    const n = {};
    let kinds = 0;
    let twice = 0;
    const GAMES = 1500;
    for (let g = 0; g < GAMES; g++) {
      const s = sim.list[rank - 1];
      s.drawn = [];
      s.items = [];
      s.rank = rank;
      const got = Array.from({ length: 8 }, () => sim.store.pick(s));
      kinds += new Set(got).size / GAMES;
      twice += got.filter((x, i) => i && x === got[i - 1]).length / GAMES;
      for (const x of got) n[x] = (n[x] ?? 0) + 1;
    }
    const all = GAMES * 8;
    const pct = (l) => (l.reduce((t, k) => t + (n[k] ?? 0), 0) / all) * 100;
    check(`第 ${rank} 名抽八次`, pct([...RUSH, ...HIT]) - pct(['banana']) >= 74 && kinds >= 5, `加速 ${pct(RUSH).toFixed(0)}%　攻擊 ${pct(HIT).toFixed(0)}%（香蕉皮 ${pct(['banana']).toFixed(0)}%）　盾 ${pct(['shield']).toFixed(0)}%　平均看到 ${kinds.toFixed(1)} 種　連續重複 ${twice.toFixed(2)} 次`);
  }
} else {
  const N = 2;
  const tot = { out: 0, slick: 0, dizzy: 0, tug: 0, snack: 0 };
  let T = 0;
  let hits = 0;
  let block = 0;
  let swap = 0;
  for (let seed = 1; seed <= N; seed++) {
    begin(seed, 0);
    let order = '';
    for (let i = 0; i < 60 * 150; i++) {
      sim.step();
      for (const e of sim.events) {
        if (e.type === 'struck' && e.kind !== 'magnet') hits++;
        if (e.type === 'block') block++;
      }
      sim.events.length = 0;
      for (const s of sim.list) for (const k in tot) if (s[k] > (k === 'tug' ? 0.31 : 0)) tot[k] += 1 / 60;
      if (i % 60 === 0) {
        const o = [...sim.list].sort((a, b) => a.rank - b.rank).map((s) => s.index).join('');
        if (order && o !== order) swap++;
        order = o;
      }
    }
    T += 150 * 6;
  }
  console.log(`${map}：每人每分鐘中招 ${((hits / T) * 60).toFixed(1)} 次、擋掉 ${((block / T) * 60).toFixed(1)} 次；失控 ${((tot.out / T) * 100).toFixed(0)}%、打滑 ${((tot.slick / T) * 100).toFixed(0)}%、左右顛倒 ${((tot.dizzy / T) * 100).toFixed(0)}%、被吸 ${((tot.tug / T) * 100).toFixed(0)}%、氮氣中 ${((tot.snack / T) * 100).toFixed(0)}% 的時間；名次每分鐘變動 ${((swap / T) * 60 * 6).toFixed(0)} 次`);
}
process.exit(bad ? 1 : 0);
