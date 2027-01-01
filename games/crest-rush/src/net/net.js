// 連線比賽。每台裝置只管自己的車，房主（或接手的人）多管電腦車；中招由被打的那一方判定。
// 只靠一種東西溝通：每個人一份「現在的狀態」，大家互相看得到。沒有伺服器，也不依賴 DOM，可以在 Node 裡測。
import { CHARS } from '../sim/chars.js';
import { MAPS } from '../sim/maps.js';
import { ITEMS } from '../sim/items.js';
import { clamp } from '../sim/world.js';

export const SEATS = 6;
const VER = 18; // 玩法或格式一改就加一，新舊版不會連到同一間
const RATE = 1 / 15; // 每秒傳幾次位置
const LOAD = 45; // 等大家載入最多幾秒
/** 房主喊開始到綠燈亮，總共幾秒（鏡頭繞到車後＋倒數） */
export const LEAD = 4.7;
const HITS = ['banana', 'bubble', 'cloud', 'giant', 'flip', 'magnet'];
const IDS = Object.keys(ITEMS);
const MODES = ['race', 'item'];
const LEVELS = ['easy', 'normal', 'hard'];
const BOTS = ['on', 'off']; // on：電腦補滿六台　off：賽場上只有真人
const TIMES = ['day', 'dusk', 'night'];

const has = (l, v, d) => (l.includes(v) ? v : d);
const int = (v, a, b, d = a) => (Number.isFinite(v) ? clamp(Math.round(v), a, b) : d);
/** 別人傳來的字：去掉控制字元，最多 8 個字 */
export const nick = (s, d = '') => [...String(typeof s === 'string' ? s : '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 8).join('') || d;
const known = (c) => CHARS.some((x) => x.id === c);

/** 一台車的狀態壓成 15 個整數 */
export function pack(s) {
  const f = (s.drift > 0 ? 1 : s.drift < 0 ? 2 : 0) | (s.driftLevel << 2) | (s.nitroOn ? 16 : 0) | (s.mini > 0 ? 32 : 0) | (s.airborne ? 64 : 0) | (s.ghost > 0 || s.held > 0 ? 128 : 0) | (s.items.length > 1 ? 256 : 0) | (s.controls.throttle > 0.3 ? 512 : 0) | (s.out > 0 && s.outKind === 'tumble' ? 1024 : 0);
  return [s.p.x * 100, s.p.y * 100, s.p.z * 100, s.q.x * 1e3, s.q.y * 1e3, s.q.z * 1e3, s.q.w * 1e3, s.v.x * 50, s.v.y * 50, s.v.z * 50, s.w.y * 100, s.steer * 50, f, s.dist * 10, s.lap].map((v) => Math.round(v) || 0);
}

/** 解開並檢查：格式不對、數字離譜就當作沒收到 */
export function unpack(a, r = {}) {
  if (!Array.isArray(a) || a.length !== 15 || !a.every(Number.isFinite)) return null;
  const [x, y, z, qx, qy, qz, qw, vx, vy, vz, wy, steer, f, dist, lap] = a;
  const n = Math.hypot(qx, qy, qz, qw);
  if (n < 500 || Math.abs(x) > 2e5 || Math.abs(z) > 2e5 || Math.abs(y) > 2e4) return null;
  return Object.assign(r, {
    x: x / 100, y: y / 100, z: z / 100, qx: qx / n, qy: qy / n, qz: qz / n, qw: qw / n,
    vx: clamp(vx / 50, -90, 90), vy: clamp(vy / 50, -60, 60), vz: clamp(vz / 50, -90, 90), wy: clamp(wy / 100, -6, 6), steer: clamp(steer / 50, -1, 1),
    drift: f & 1 ? 1 : f & 2 ? -1 : 0, level: (f >> 2) & 3, nitro: !!(f & 16), mini: !!(f & 32), air: !!(f & 64), ghost: !!(f & 128), full: !!(f & 256), gas: f & 512 ? 1 : 0, tumble: !!(f & 1024),
    dist: dist / 10, lap: int(lap, 0, 9), pace: Math.hypot(vx, vz) / 50,
  });
}

export class Net {
  /** link：{ id, set(patch), peers(): [{ id, s }], leave() }　now：毫秒時鐘 */
  constructor(link, { name, char, host, setup }, now = () => performance.now()) {
    this.link = link;
    this.now = now;
    this.me = { v: VER, n: nick(name), c: char, j: host ? 0 : Date.now() % 1e10, r: 'lobby', g: 0 };
    this.host = host ? { map: 'forest', mode: 'race', level: 'normal', bots: 'on', time: 'day', g: 0, go: 0, grid: [], ...setup } : null;
    this.seen = new Map();
    this.born = now();
    this.list = [];
    this.race = null;
    this.seq = 0;
    this.sendT = 0;
    this.out = []; // 給遊戲看的事件：{ type: 'start' | 'go' | 'gone' | 'full' | 'char' | 'left' | 'host' | 'gave' | 'kept' }
    this.link.set({ ...this.me, h: this.host });
    this.list = this.#read();
  }

  get id() {
    return this.link.id;
  }
  get isHost() {
    return !!this.host;
  }
  /** 房主開的條件 */
  get cfg() {
    return this.host ?? this.last ?? null;
  }

  /** 房間裡的人，房主在最前面，其他照進來的順序 */
  players() {
    return this.list;
  }

  #read() {
    const l = [];
    for (const { id, s } of this.link.peers()) {
      const me = id === this.id;
      const d = me ? { ...this.me, h: this.host } : s;
      if (d && !me && Number.isInteger(d.v) && d.v !== VER) this.#stale(d.v);
      if (!d || d.v !== VER || !known(d.c)) continue;
      l.push({ id, me, name: nick(d.n, CHARS.find((c) => c.id === d.c).name), char: d.c, j: int(d.j, 0, 1e10), r: has(['lobby', 'load', 'ready', 'run'], d.r, 'lobby'), g: int(d.g, 0, 1e6), h: this.#cfg(d.h), s: d });
    }
    if (!l.some((p) => p.me)) l.push({ id: this.id, me: true, name: nick(this.me.n, CHARS.find((c) => c.id === this.me.c).name), char: this.me.c, j: this.me.j, r: this.me.r, g: this.me.g, h: this.host, s: this.me });
    return l.sort((a, b) => !!b.h - !!a.h || a.j - b.j || (a.id < b.id ? -1 : 1));
  }

  /** 有人開的是別的版本：只提醒一次 */
  #stale(v) {
    if (!this.other) this.out.push({ type: 'old' });
    this.other = v;
  }

  #cfg(h) {
    if (!h || typeof h !== 'object') return null;
    const grid = (Array.isArray(h.grid) ? h.grid : []).slice(0, SEATS).filter((x) => Array.isArray(x) && known(x[0])).map(([c, o, n]) => [c, typeof o === 'string' ? o.slice(0, 64) : '', nick(n)]);
    return { map: has(MAPS.map((m) => m.id), h.map, 'forest'), mode: has(MODES, h.mode, 'race'), level: has(LEVELS, h.level, 'normal'), bots: has(BOTS, h.bots, 'on'), to: typeof h.to === 'string' ? h.to.slice(0, 64) : '', time: has(TIMES, h.time, 'day'), g: int(h.g, 0, 1e6), go: int(h.go, 0, 1e6), at: int(h.at, 0, 1e13, 0), seed: int(h.seed, 0, 1e6), grid };
  }

  /** 每幀呼叫一次 */
  tick(dt) {
    const l = (this.list = this.#read());
    const heads = l.filter((p) => p.h);
    // 房主只能有一個：同時出現兩個時，id 小的留任
    if (this.host?.to) {
      // 正在交出去：對方接了才放手，中間不會沒有房主。三秒都沒接就算了
      const p = l.find((x) => x.id === this.host.to);
      if (p?.h) {
        this.#sethost(null);
        this.out.push({ type: 'gave', name: p.name });
      } else if (!p || (this.giveT -= dt) <= 0) {
        this.set({ to: '' });
        this.out.push({ type: 'kept' });
      }
    } else if (this.host && heads.some((p) => p.id < this.id && p.h.to !== this.id)) this.#sethost(null);
    const from = !this.host && this.me.r === 'lobby' && heads.find((p) => p.h.to === this.id);
    if (from) {
      this.#sethost({ ...from.h, to: '' });
      this.out.push({ type: 'host', from: from.name });
    }
    const head = heads.sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    if (head) {
      this.last = head.h;
      this.headless = 0;
      this.met = true;
    } else if (this.met) {
      // 房主走了：等一下下，還是沒有人就由最早進來的接手
      this.headless = (this.headless ?? 0) + dt;
      if (this.headless > 1.2 && l[0]?.me) {
        this.#sethost({ ...this.last, to: '' });
        this.out.push({ type: 'host' });
      }
    } else if (this.now() - this.born > 12000 && !this.gone) {
      this.gone = true;
      this.out.push({ type: 'gone' });
    }
    for (const p of l) if (!p.me) this.#clock(p); // 還沒開賽就先對時
    if (this.me.r === 'lobby') this.#seat(l);
    if (this.host) this.#lead(l, dt);
    const c = this.cfg;
    if (c && head) {
      const seat = c.grid.some((x) => x[1] === this.id);
      if (this.me.r === 'lobby' && c.g > this.me.g && seat) {
        this.#say({ r: 'load', g: c.g });
        this.out.push({ type: 'start', cfg: structuredClone(c) });
      } else if (this.me.r === 'ready' && c.go === this.me.g) {
        this.#say({ r: 'run' });
        this.#green(head, c.at);
        this.out.push({ type: 'go' });
      }
    }
    if (this.race) this.#run(l);
    if ((this.sendT -= dt) <= 0) {
      this.sendT = Math.max(-RATE, this.sendT) + RATE;
      this.#send(l);
    }
  }

  /** 綠燈的時刻由房主決定，換算成這台裝置的時鐘。卡頓、延遲都不會讓誰的燈慢亮 */
  #green(head, at) {
    const now = this.now();
    const c = this.seen.get(head.id);
    const t = head.me ? at : c && Number.isFinite(c.off) ? at + c.off - c.rtt * 500 : now + LEAD * 1000;
    this.greenAt = clamp(t, now - 6e4, now + LEAD * 1000);
  }

  /** 離綠燈還有幾秒；負的是已經開跑幾秒 */
  until() {
    return (this.greenAt - this.now()) / 1000;
  }

  #say(p) {
    Object.assign(this.me, p);
    this.link.set(p);
  }

  #sethost(h) {
    this.host = h;
    this.link.set({ h });
  }

  /** 大廳：滿六個人就進不來；兩個人挑到同一隻，後到的換一隻 */
  #seat(l) {
    const i = l.findIndex((p) => p.me);
    if (i >= SEATS && !this.host) {
      if (!this.gone) this.out.push({ type: 'full' });
      this.gone = true;
      return;
    }
    const clash = l.some((p, k) => k < i && p.char === this.me.c);
    if (!clash) return;
    const used = new Set(l.filter((p) => !p.me).map((p) => p.char));
    const c = CHARS.find((x) => !used.has(x.id));
    if (!c) return;
    this.#say({ c: c.id });
    this.out.push({ type: 'char', id: c.id });
  }

  /** 換小動物。已經有人選的不能搶 */
  pick(c) {
    if (this.list.some((p) => !p.me && p.char === c)) return false;
    this.#say({ c });
    return true;
  }

  rename(n) {
    this.#say({ n: nick(n) });
  }

  /** 房主改條件 */
  set(patch) {
    if (this.host) this.#sethost({ ...this.host, ...patch });
  }

  /** 房主把位子交給房間裡的另一個人 */
  give(id) {
    const p = this.list.find((x) => x.id === id);
    if (!this.host || !p || p.me || p.r !== 'lobby' || this.me.r !== 'lobby' || this.host.g > this.host.go) return false;
    this.giveT = 3;
    this.set({ to: id });
    return true;
  }

  /** 還有誰沒回到房間 */
  waiting() {
    return this.list.filter((p) => p.r !== 'lobby');
  }

  /** 不要電腦的時候，至少要兩個人才跑得起來 */
  lonely() {
    return this.cfg?.bots === 'off' && this.list.length < 2;
  }

  /** 房主按下開始 */
  begin(rnd = Math.random) {
    if (!this.host || this.host.to || this.waiting().length || this.lonely()) return false;
    const people = this.list.slice(0, SEATS);
    const used = new Set();
    const grid = people.map((p) => {
      const c = used.has(p.char) ? CHARS.find((x) => !used.has(x.id) && !people.some((q) => q.char === x.id)).id : p.char;
      used.add(c);
      return [c, p.id, p.name];
    });
    if (this.host.bots === 'on') for (const c of CHARS) if (!used.has(c.id) && grid.length < SEATS) grid.push([c.id, '', '']);
    // 起跑位置：電腦在前、真人在後，各自打散
    const mix = (a) => a.map((x) => [rnd(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    this.loadT = 0;
    this.set({ g: Math.max(this.host.g, this.me.g) + 1, seed: Math.floor(rnd() * 1e6), grid: [...mix(grid.filter((x) => !x[1])), ...mix(grid.filter((x) => x[1]))] });
    return true;
  }

  /** 房主：大家都載入好了就喊開始 */
  #lead(l, dt) {
    const h = this.host;
    if (h.g <= h.go || this.me.g !== h.g) return;
    this.loadT = (this.loadT ?? 0) + dt;
    const all = h.grid.every(([, o]) => {
      const p = o && l.find((x) => x.id === o);
      return !p || (p.g === h.g && p.r !== 'load');
    });
    if (this.me.r === 'ready' && (all || this.loadT > LOAD)) this.set({ go: h.g, at: Math.round(this.now() + LEAD * 1000) });
  }

  /** 這台裝置載入好、嗆完聲了 */
  ready() {
    if (this.me.r === 'load') this.#say({ r: 'ready' });
  }

  /** 還沒準備好的人 */
  late() {
    const c = this.cfg;
    return this.list.filter((p) => c?.grid.some((x) => x[1] === p.id) && (p.g !== this.me.g || p.r === 'load'));
  }

  /* ------------------------------------------------------------ 比賽中 */
  /** 起跑格排好後掛上來。回傳 setup 用的車手名單 */
  static racers(cfg, id) {
    return cfg.grid.map(([c, o, n]) => {
      const base = CHARS.find((x) => x.id === c);
      return { kind: o === id ? 'player' : 'net', human: !!o, char: o && n ? { ...base, name: n } : base };
    });
  }

  attach(sim, cfg) {
    this.race = { sim, g: cfg.g, bots: cfg.bots === 'on', own: cfg.grid.map((x) => x[1]), ev: [], fin: [], term: 0, boss: '' };
    this.link.set({ k: null, a: null, e: null, f: null, b: null });
  }

  /** 離開賽道，回到房間 */
  back() {
    this.race = null;
    this.#say({ r: 'lobby' });
    this.link.set({ k: null, a: null, e: null, f: null, b: null });
  }

  /** 這場裡，某個人還在不在 */
  #in(l, o) {
    const p = l.find((x) => x.id === o);
    return p && p.g === this.race.g && p.r !== 'lobby' ? p : null;
  }

  /** 真的離開了：斷線，或已經回到房間。還在載入的不算 */
  #out(l, o) {
    const p = l.find((x) => x.id === o);
    return !p || p.g > this.race.g || (p.g === this.race.g && p.r === 'lobby');
  }

  /** 電腦車歸誰管：平常是起跑格最前面的真人。那個人的畫面停住了（切到別的 App），就換下一個人接手，而且不會再搶回去 */
  #boss(l) {
    const R = this.race;
    const alive = R.own.filter((o) => o && !this.#out(l, o));
    const term = (o) => (o === this.id ? R.term : int(l.find((p) => p.id === o)?.s.b, 0, 999));
    const awake = (o) => o === this.id || this.now() - (this.seen.get(o)?.at ?? this.now()) < 2500;
    let best = alive[0] ?? this.id;
    for (const o of alive) if (term(o) > term(best)) best = o;
    if (!awake(best) && alive.find(awake) === this.id) {
      R.term = term(best) + 1;
      best = this.id;
    }
    return best;
  }

  #run(l) {
    const R = this.race;
    const { sim } = R;
    const boss = (R.boss = this.#boss(l));
    sim.list.forEach((s, i) => {
      const o = R.own[i];
      if (o === this.id) return;
      const from = o ? this.#in(l, o) : null;
      if (o && !R[`out${i}`]) {
        if (!this.#out(l, o)) {
          R[`t${i}`] = undefined;
          return from && this.#feed(s, from, from.s.k);
        }
        // 斷線的人給六秒回來，之後由電腦接著開
        R[`t${i}`] ??= this.now();
        if (this.now() - R[`t${i}`] < 6000 && l.every((p) => p.id !== o)) return;
        R[`out${i}`] = true;
        this.out.push({ type: 'left', name: s.char.name, bots: R.bots });
      }
      if (!R.bots) return void sim.retire(s); // 只有玩家的比賽：人走了，車也收掉
      if (boss === this.id) {
        if (s.remote || !sim.pilots.includes(s.pilot)) sim.adopt(s);
      } else {
        const b = this.#in(l, boss);
        const a = b && Array.isArray(b.s.a) ? b.s.a.find((x) => Array.isArray(x) && x[0] === i) : null;
        if (a) this.#feed(s, b, a[1]);
      }
    });
    for (const p of l) if (!p.me && this.#in(l, p.id)) this.#hear(p);
  }

  /** 對時：用收到過最快的一次當基準，網路忽快忽慢才不會讓車子一頓一頓 */
  #clock(p) {
    const now = this.now();
    let c = this.seen.get(p.id);
    if (!c) this.seen.set(p.id, (c = { off: Infinity, t: 0, rtt: 0.12, ev: 0 }));
    const { t, q } = p.s;
    if (!Number.isFinite(t) || t === c.t) return c;
    c.t = t;
    c.at = now;
    c.off = Math.min(c.off + 0.4, now - t);
    if (now - t - c.off > 1500) c.off = now - t; // 對方的分頁睡過一陣子
    const mine = Array.isArray(q) ? q.find((x) => Array.isArray(x) && x[0] === this.id) : null;
    if (mine && mine[1] !== c.echo && Number.isFinite(mine[1]) && Number.isFinite(mine[2])) {
      c.echo = mine[1];
      const r = (now - mine[1] - mine[2]) / 1000;
      if (r > 0 && r < 2) c.rtt += (r - c.rtt) * (r < c.rtt ? 0.5 : 0.15);
    }
    return c;
  }

  #feed(s, p, k) {
    const { sim } = this.race;
    const c = this.#clock(p);
    if (!c.t || s.fed === c.t) return;
    const r = unpack(k, s.remote ?? {});
    if (!r) return;
    s.fed = c.t;
    // 這筆位置是多久以前的：比最快那次晚多少，再加上單程的時間
    r.age = clamp((this.now() - c.t - c.off) / 1000 + c.rtt / 2, 0, 0.4);
    if (!s.remote) sim.release(s, r);
  }

  /** 別人的道具、中招、完賽 */
  #hear(p) {
    const { sim } = this.race;
    const c = this.#clock(p);
    const at = (i) => (Number.isInteger(i) ? sim.list[i] : null);
    for (const e of Array.isArray(p.s.e) ? p.s.e : []) {
      if (!Array.isArray(e) || !Number.isFinite(e[0]) || e[0] <= c.ev) continue;
      c.ev = e[0];
      const s = at(e[2]);
      if (!s?.remote || s.finished) continue;
      if (e[1] === 'u' && IDS.includes(e[3])) sim.store.fire(s, e[3], { s: clamp(+e[4] || 0, 0, sim.track.length), off: clamp(+e[5] || 0, -20, 20), to: (Array.isArray(e[6]) ? e[6] : []).slice(0, SEATS).map(at).filter(Boolean) });
      else if (e[1] === 'm' && at(e[3])) sim.store.lock(s, at(e[3]));
      else if ((e[1] === 'h' || e[1] === 'b') && (HITS.includes(e[3]) || (e[1] === 'b' && e[3] === 'fire'))) {
        if (e[3] === 'banana') sim.store.peel(s);
        sim.store[e[1] === 'h' ? 'hurt' : 'block'](s, e[3], at(e[4]));
      }
    }
    for (const x of Array.isArray(p.s.f) ? p.s.f : []) {
      const s = Array.isArray(x) ? at(x[0]) : null;
      if (s?.remote && Number.isFinite(x[1]) && x[1] > 5000 && x[1] < 36e5) sim.arrive(s, x[1] / 1000);
    }
  }

  /** 遊戲清掉事件之前先給這裡看一眼：自己管的車發生了什麼，要告訴大家 */
  collect(events) {
    const R = this.race;
    if (!R) return;
    const { list } = R.sim;
    const say = (...a) => R.ev.push([this.now(), [++this.seq, ...a]]);
    for (const e of events) {
      if (!e.ski || e.ski.remote) continue;
      const i = list.indexOf(e.ski);
      if (e.type === 'use') say('u', i, e.id, Math.round(e.s * 10) / 10, Math.round(e.off * 100) / 100, e.to.map((o) => list.indexOf(o)));
      else if (e.type === 'lock') say('m', i, list.indexOf(e.to));
      else if (e.type === 'struck') say('h', i, e.kind, e.by ? list.indexOf(e.by) : -1);
      else if (e.type === 'block') say('b', i, e.kind, e.by ? list.indexOf(e.by) : -1);
      else if (e.type === 'finish') R.fin.push([i, Math.round(e.ski.finishTime * 1000)]);
    }
  }

  #send(l) {
    const now = this.now();
    const p = { t: Math.round(now) };
    if ((this.echoT = (this.echoT ?? 0) - RATE) <= 0) {
      this.echoT = 0.6;
      p.q = l.filter((x) => !x.me && this.seen.get(x.id)?.t).map((x) => [x.id, this.seen.get(x.id).t, Math.round(now - this.seen.get(x.id).at)]);
    }
    const R = this.race;
    if (R) {
      const { sim } = R;
      const i = R.own.indexOf(this.id);
      p.k = pack(sim.list[i]);
      p.a = R.boss === this.id ? sim.list.map((s, k) => [k, s]).filter(([k, s]) => k !== i && !s.remote && s.kind !== 'player' && (!R.own[k] || R[`out${k}`])).map(([k, s]) => [k, pack(s)]) : null;
      R.ev = R.ev.filter((e) => now - e[0] < 4000).slice(-14);
      p.e = R.ev.map((e) => e[1]);
      p.f = R.fin;
      p.b = R.term;
    }
    this.link.set(p);
  }

  /** 延遲最高的那個人（毫秒），畫面上顯示用 */
  ping() {
    return Math.round(Math.max(0, ...this.list.filter((p) => !p.me && this.seen.has(p.id)).map((p) => this.seen.get(p.id).rtt)) * 1000);
  }

  leave() {
    this.race = null;
    this.link.leave();
  }
}
