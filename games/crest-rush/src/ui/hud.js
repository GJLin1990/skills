// 比賽中的介面更新。只在數值真的變了才動 DOM。
import 'number-flow';
import { fmt } from '../store.js';
import { paintDash, NITRO_AT } from './cluster.js';
import { Controls } from './controls.js';

export class Hud {
  constructor(root, el) {
    this.root = root;
    this.el = el;
    this.last = {};
    this.dash = el.strip.getContext('2d');
    this.controls = new Controls(root);
    this.mapT = 0;
    this.gapT = 0;
  }

  set(k, v) {
    if (this.last[k] === v) return false;
    this.last[k] = v;
    if (k === 'rank' && this.el[k].update) this.el[k].update(+v); // 名次用滾動數字
    else this.el[k].textContent = v;
    return true;
  }

  reset(sim, trial) {
    this.last = {};
    this.orbRun = (this.orbRun ?? 0) + 1;
    this.el.orbs.replaceChildren();
    this.trial = trial;
    this.el.toast.replaceChildren();
    this.el.msg.className = 'msg';
    this.el.wrong.hidden = true;
    this.set('best', '');
    this.set('rankOf', trial ? '' : `/${sim.cars.length}`);
    this.el.rank.closest('.rank').hidden = trial;
    this.slotKey = '';
    for (const d of this.el.slots.children) this.#slot(d, '', '');
    this.alert('');
    this.guard(-1);
    this.el.feed.replaceChildren();
    this.el.chat.hidden = true;
    this.chatT = 0;
    this.el.pip.hidden = this.el.hurt.hidden = this.el.ouch.hidden = true;
    this.hurtT = this.ouchT = 0;
    this.effects([]);
    this.#mapBase(sim);
    this.#towerBase(sim);
  }

  /**
   * 光點從 (x, y) 飛進儀表板的氮氣條，到了才呼叫 land。座標是畫面比例 0～1。
   */
  orb(x, y, n, land) {
    const hud = this.el.orbs;
    const W = hud.offsetWidth;
    const H = hud.offsetHeight;
    if (!W) return land(); // 介面沒顯示時不必演
    const b = this.el.strip;
    const to = { x: (b.offsetLeft + b.offsetWidth * (NITRO_AT[0] - 0.5)) / W, y: (b.offsetTop + b.offsetHeight * NITRO_AT[1]) / H };
    const token = (this.orbRun ??= 0);
    const done = () => {
      if (token !== this.orbRun) return;
      const r = document.createElement('i');
      r.className = 'ring';
      r.style.translate = `${to.x * W}px ${to.y * H}px`;
      r.addEventListener('animationend', () => r.remove());
      const p = document.createElement('em');
      p.textContent = `+${n}`;
      p.style.translate = `${to.x * W}px ${to.y * H}px`;
      p.addEventListener('animationend', () => p.remove());
      hud.append(r, p);
      land();
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
    // 先往外彈開一點，再加速衝進儀表
    const bx = x + (x - 0.5) * 0.35 + (x < 0.5 ? -0.05 : 0.05);
    const by = y - 0.2;
    for (let k = 0; k < 4; k++) {
      const d = document.createElement('i');
      if (k) d.className = 'tail';
      hud.append(d);
      const kf = Array.from({ length: 13 }, (_, i) => {
        const e = (i / 12) ** 1.7;
        const a = (1 - e) ** 2;
        const b = 2 * e * (1 - e);
        const c = e * e;
        return { transform: `translate(${((a * x + b * bx + c * to.x) * W).toFixed(1)}px,${((a * y + b * by + c * to.y) * H).toFixed(1)}px) scale(${(1 - k * 0.19 - e * 0.25).toFixed(2)})`, opacity: 1 - k * 0.22 };
      });
      const an = d.animate(kf, { duration: 430, delay: k * 26, fill: 'both' });
      an.onfinish = () => {
        d.remove();
        if (!k) done();
      };
    }
  }

  message(text, num = false, dur = 0.95) {
    const m = this.el.msg;
    m.textContent = text;
    m.className = 'msg';
    m.style.setProperty('--d', `${dur}s`);
    void m.offsetWidth;
    m.className = num ? 'msg num on' : 'msg on';
  }

  toast(text, hot = false) {
    const t = this.el.toast;
    while (t.childElementCount > 1) t.firstChild.remove();
    const d = document.createElement('div');
    d.textContent = text;
    if (hot) d.className = 'hot';
    d.addEventListener('animationend', () => d.remove());
    t.append(d);
  }

  /** 有人瞄準你，而第 i 格剛好是盾：那一格亮起來催你點。沒有就給 -1 */
  guard(i) {
    if (this.last.guard === i) return;
    this.last.guard = i;
    [...this.el.slots.children].forEach((d, k) => d.toggleAttribute('data-save', k === i));
  }

  /** 道具格：抽道具時圖示快速輪轉，決定後彈一下。list 依格子排，空的那格是 null */
  items(list, reel, t) {
    const spin = Math.floor(t * 14);
    const key = list.map((x) => (!x ? '' : x.wait ? `w${spin}` : x.name)).join();
    if (key === this.slotKey) return;
    this.slotKey = key;
    [...this.el.slots.children].forEach((d, i) => {
      const x = list[i];
      this.#slot(d, !x ? '' : x.wait ? reel[(spin + i * 3) % reel.length] : x.icon, !x || x.wait ? '' : x.name);
    });
  }

  #slot(d, src, label) {
    const img = d.querySelector('img');
    const name = d.querySelector('b');
    d.toggleAttribute('data-empty', !src);
    d.toggleAttribute('data-ready', !!label);
    if (d.dataset.src !== src) {
      d.dataset.src = src;
      if (src) img.src = src;
      else img.removeAttribute('src');
    }
    if (name.textContent === label) return;
    name.textContent = label;
    d.classList.remove('got');
    if (!label) return;
    void d.offsetWidth;
    d.classList.add('got');
  }

  /** 正被瞄準：什麼道具、誰放的、外圈是剩下的時間、下面提醒怎麼辦。left 是 1 → 0 */
  alert(icon, face = '', text = '', left = 1, save = false) {
    const a = this.el.alert;
    a.hidden = !icon;
    if (!icon) return void (this.alertKey = '');
    a.style.setProperty('--n', Math.max(0, Math.min(1, left)).toFixed(2));
    const key = `${face.length}${icon.length}${text}`;
    if (key === this.alertKey) return;
    this.alertKey = key;
    const [i, f] = a.querySelectorAll('img');
    i.src = icon;
    f.hidden = !face;
    if (face) f.src = face;
    a.lastElementChild.textContent = text;
    a.toggleAttribute('data-save', save);
  }

  /** 身上還有哪些效果，各剩多久：[{ icon, k: 1 → 0, bad }] */
  effects(list) {
    const row = this.el.fxs;
    while (row.childElementCount < list.length) row.append(Object.assign(document.createElement('div'), { innerHTML: '<img alt="">' }));
    [...row.children].forEach((d, i) => {
      const x = list[i];
      d.hidden = !x;
      if (!x) return;
      const img = d.firstChild;
      if (d.dataset.id !== x.id) {
        d.dataset.id = x.id;
        img.src = x.icon;
        d.toggleAttribute('data-bad', x.bad);
      }
      d.style.setProperty('--n', Math.max(0, Math.min(1, x.k)).toFixed(2));
    });
  }

  /** 自己中招：整個畫面有反應，上面說清楚是誰、用什麼打的 */
  ouch(kind, icon, face, text, sec) {
    const { hurt, ouch } = this.el;
    hurt.dataset.kind = ouch.dataset.kind = kind;
    hurt.hidden = ouch.hidden = true;
    void hurt.offsetWidth;
    hurt.hidden = ouch.hidden = false;
    const [a, b] = ouch.querySelectorAll('img');
    a.hidden = !face;
    if (face) a.src = face;
    b.src = icon;
    ouch.lastElementChild.textContent = text;
    this.hurtT = sec;
    this.ouchT = Math.min(sec, 2.6); // 字看完就收，畫面效果留到結束
  }

  /** 用了什麼 */
  used(icon, name, note) {
    const d = document.createElement('div');
    d.className = 'use';
    const i = new Image();
    i.src = icon;
    i.alt = '';
    d.append(i, note || name);
    d.addEventListener('animationend', () => d.remove());
    const t = this.el.toast;
    while (t.childElementCount > 1) t.firstChild.remove();
    t.append(d);
  }

  /** 打中別人：小視窗下面的字 */
  landed(icon, text) {
    const p = this.el.pip;
    p.querySelector('img').src = icon;
    p.querySelector('b').textContent = text;
    p.hidden = true;
    void p.offsetWidth;
    p.hidden = false;
  }

  /** 小視窗的位置給 3D 畫面用：[左, 上, 寬, 高] */
  pip(on) {
    const p = this.el.pip;
    if (p.hidden === on) p.hidden = !on;
    return on ? [p.offsetLeft + p.clientLeft, p.offsetTop + p.clientTop, p.clientWidth, p.clientHeight] : [0, 0, 1, 1];
  }

  /** 動物說話：名次下面一顆膠囊，看得完就收起來 */
  chat(face, color, text, sec) {
    const c = this.el.chat;
    c.hidden = true;
    c.removeAttribute('data-off');
    void c.offsetWidth;
    c.style.setProperty('--c', color);
    c.firstElementChild.src = face;
    c.lastElementChild.textContent = text;
    c.hidden = false;
    this.chatT = sec;
  }

  /** 左邊的小動態：誰 → 什麼 → 誰 */
  feed(by, icon, who, me) {
    const li = document.createElement('li');
    if (me) li.className = 'me';
    for (const [src, c] of [[by, ''], [icon, 'it'], [who, '']]) {
      if (!src) continue;
      const i = new Image();
      i.src = src;
      i.alt = '';
      i.className = c;
      li.append(i);
    }
    li.addEventListener('animationend', () => li.remove());
    const f = this.el.feed;
    while (f.childElementCount > 2) f.firstChild.remove();
    f.append(li);
  }

  land(name) {
    const l = this.el.land;
    l.textContent = name;
    l.classList.remove('on');
    void l.offsetWidth;
    l.classList.add('on');
  }

  #mapBase(sim) {
    this.accent = getComputedStyle(this.root).getPropertyValue('--hot').trim() || '#ff4a22';
    const c = document.createElement('canvas');
    const S = 260;
    c.width = c.height = S;
    const g = c.getContext('2d');
    const tr = sim.track;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < tr.count; i++) {
      x0 = Math.min(x0, tr.x[i]);
      x1 = Math.max(x1, tr.x[i]);
      z0 = Math.min(z0, tr.z[i]);
      z1 = Math.max(z1, tr.z[i]);
    }
    const k = (S - 40) / Math.max(x1 - x0, z1 - z0);
    this.mp = (x, z) => [S / 2 + (x - (x0 + x1) / 2) * k, S / 2 + (z - (z0 + z1) / 2) * k];
    g.lineJoin = 'round';
    const path = () => {
      g.beginPath();
      for (let i = 0; i <= tr.count; i++) g.lineTo(...this.mp(tr.x[i % tr.count], tr.z[i % tr.count]));
      g.closePath();
    };
    path();
    g.strokeStyle = 'rgba(5,9,12,.72)';
    g.lineWidth = 19;
    g.stroke();
    path();
    g.strokeStyle = 'rgba(255,255,255,.92)';
    g.lineWidth = 7;
    g.stroke();
    const a = tr.at(0, -9);
    const b = tr.at(0, 9);
    g.beginPath();
    g.moveTo(...this.mp(a.x, a.z));
    g.lineTo(...this.mp(b.x, b.z));
    g.moveTo(...this.mp(tr.at(0, -34).x, tr.at(0, -34).z));
    g.lineTo(...this.mp(tr.at(0, 34).x, tr.at(0, 34).z));
    g.strokeStyle = this.accent;
    g.lineWidth = 6;
    g.stroke();
    this.base = c;
  }

  #map(sim, me, ghost) {
    const c = this.el.map;
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(this.base, 0, 0);
    const dot = (x, z, r, col, ring) => {
      const [u, v] = this.mp(x, z);
      g.beginPath();
      g.arc(u, v, r, 0, 7);
      g.fillStyle = col;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = ring;
      g.stroke();
    };
    if (ghost) dot(ghost.x, ghost.z, 8, '#7ff0ff', 'rgba(8,34,44,.8)');
    for (const s of sim.cars) if (s !== me) dot(s.p.x, s.p.z, 8, s.char.color, '#0b1014');
    const [u, v] = this.mp(me.p.x, me.p.z);
    g.save();
    g.translate(u, v);
    g.rotate(Math.atan2(me.fwd.x, -me.fwd.z));
    g.beginPath();
    g.moveTo(0, -17);
    g.lineTo(12, 12);
    g.lineTo(0, 6);
    g.lineTo(-12, 12);
    g.closePath();
    g.fillStyle = '#ffffff';
    g.fill();
    g.lineWidth = 3.5;
    g.strokeStyle = '#05080b';
    g.stroke();
    g.restore();
  }

  /** 即時排名：名次一變，整條滑到新的位置 */
  #tower(sim) {
    sim.order.forEach((s, i) => {
      const r = this.rows[sim.list.indexOf(s)];
      r.li.hidden = s.gone;
      if (r.pos === i) return;
      r.pos = i;
      r.li.style.transform = `translateY(${i * 110}%)`;
      r.n.textContent = i + 1;
    });
  }

  #towerBase(sim) {
    this.rows = sim.list.map((s) => {
      const li = document.createElement('li');
      li.style.setProperty('--c', s.char.color);
      if (s === sim.player) li.className = 'me';
      const n = document.createElement('b');
      const img = document.createElement('img');
      img.alt = '';
      if (this.faces) img.src = this.faces[s.char.id];
      const nm = document.createElement('span');
      nm.textContent = s.char.name;
      li.append(n, img, nm);
      return { li, n, pos: -1 };
    });
    this.el.tower.replaceChildren(...this.rows.map((r) => r.li));
    this.el.tower.hidden = this.trial;
  }

  update(sim, me, dt, ghostPos, tele) {
    this.controls.update(tele, dt);
    this.gT = (this.gT ?? 0) + dt;
    if (this.gT > 1 / 31) {
      this.gT = 0;
      paintDash(this.dash, tele, me.char);
    }
    const t = sim.racing ? (me.finished ? me.finishTime : sim.raceT) : 0;
    this.set('time', fmt(t).slice(0, -2));
    this.set('lap', `第 ${Math.min(me.lap + 1, sim.laps)} / ${sim.laps} 圈`);
    this.set('best', Number.isFinite(tele.best) ? `最佳單圈 ${fmt(tele.best)}` : '');
    if (!this.trial) {
      const prev = this.last.rank;
      if (this.set('rank', String(me.rank)) && prev && +prev > me.rank) {
        const b = this.el.rank.parentElement;
        b.classList.remove('up');
        void b.offsetWidth;
        b.classList.add('up');
      }
      this.gapT -= dt;
      if (this.gapT <= 0 && sim.order) {
        this.gapT = 0.2;
        this.#tower(sim);
        this.set('rankOf', `/${sim.cars.length}`);
      }
    }
    this.el.wrong.hidden = me.finished || !(me.wrong > 1 || (me.washed > 0 && me.fwd.x * me.at.tx + me.fwd.z * me.at.tz < 0)); // 被漩渦轉反了就馬上提醒
    if (this.hurtT > 0 && (this.hurtT -= dt) <= 0) this.el.hurt.hidden = true;
    if (this.chatT > 0 && (this.chatT -= dt) <= 0) this.el.chat.toggleAttribute('data-off', true);
    if (this.ouchT > 0 && (this.ouchT -= dt) <= 0) this.el.ouch.hidden = true;
    this.mapT -= dt;
    if (this.mapT <= 0) {
      this.mapT = 0.06;
      this.#map(sim, me, ghostPos);
    }
  }
}
