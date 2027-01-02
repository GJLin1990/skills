// 遊戲流程：標題 → 選地圖 → 選動物 → 進場運鏡 → 倒數 → 比賽 → 衝線 → 結算
import * as THREE from 'three';
import { RaceSim, DT, LAPS } from './sim/race.js';
import { CHARS, charById } from './sim/chars.js';
import { MAPS, mapById } from './sim/maps.js';
import { ITEMS, LAST } from './sim/items.js';
import { makeBadges } from './view/badge.js';
import { clamp, lerp, smooth, wrapAngle } from './sim/world.js';
import { assist } from './sim/assist.js';
import { fixSlider, frame, layout, lockLandscape, lockZoom, watch } from './ui/frame.js';
import { RacerView } from './view/racer.js';
import { Stage } from './view/stage.js';
import { guessTier } from './view/quality.js';
import { MARKUP } from './ui/markup.js';
import { Hud } from './ui/hud.js';
import { NITRO } from './ui/controls.js';
import { Input } from './ui/input.js';
import { GameAudio } from './audio/audio.js';
import { Store, fmt, BOARDS, revOf } from './store.js';
import { Telemetry } from './ui/telemetry.js';
import { GhostRecorder, GhostPlayer } from './ghost.js';
import { Net, SEATS, LEAD, nick } from './net/net.js';
import { connect, board, inClaude } from './net/link.js';

const SOFT = ['flip', 'magnet']; // 不會失控，只是變難開的
const T0 = 40; // 比賽開始時的海浪時刻固定，幻影與紀錄才公平
const COUNT = 3;
const ORD = ['', '第 1 名', '第 2 名', '第 3 名', '第 4 名', '第 5 名', '第 6 名'];
const LEVEL_NAME = { easy: '輕鬆', normal: '標準', hard: '硬派', item: '道具賽', trial: '計時賽' };
const KIND = { banana: '香蕉皮', bubble: '外星飛碟', cloud: '下雪雲', giant: '巨大飯糰', flip: '方向相反', magnet: '磁鐵', fire: '魔王的火球' };
const BY = { banana: 'banana', bubble: 'bubble', cloud: 'cloud', giant: 'onigiri', flip: 'flip', magnet: 'magnet' };
const OUCH = { banana: ['踩到', '的香蕉皮，打滑了！'], bubble: ['被', '的飛碟吸上去了！'], cloud: ['被', '凍成大冰塊了！'], giant: ['被', '的巨大飯糰撞飛了！'], flip: ['被', '弄暈，左右顛倒了！'], magnet: ['被', '的磁鐵吸住了！'] };
const AIMED = { bubble: '飛碟來抓你了', cloud: '要下雪了', flip: '左右要顛倒了', magnet: '要被吸住了' };
/** 身上的效果：[道具, 計時器, 滿格幾秒, 是不是壞事] */
const ACTIVE = [['shield', 'shield', LAST.shield], ['onigiri', 'big', LAST.big], ['magnet', 'magnet', LAST.magnet], ['flip', 'dizzy', LAST.dizzy, true], ['banana', 'slick', LAST.slick, true]];
const ICONS = [['banana', '#b7a1f4'], ['icoUfo', '#6a4fd0'], ['magnet', '#ffd6d0'], ['icoShield', '#c9f5e6'], ['icoCloud', '#4f86e8'], ['onigiri', '#ffe3c2'], ['icoDizzy', '#7f63ee']];
const ICON_OF = { snack: 'nitro', banana: 'banana', bubble: 'icoUfo', magnet: 'magnet', shield: 'icoShield', cloud: 'icoCloud', onigiri: 'onigiri', flip: 'icoDizzy' };
import { banter } from './ui/lines.js';
import { Chatter } from './ui/chatter.js';
import { THUMBS } from './ui/thumbs.js';
import { Loading } from './ui/loading.js';
import { Install } from './ui/install.js';
import { fetchAhead, need } from './packs.js';
const LOST = {
  none: '這個頁面連不上房間。要先登入 Claude，而且作者有把遊戲分享給你，才能一起玩。',
  fail: '沒有連上，等一下再試一次。',
  off: '現在沒有網路。連上網路，再試一次。',
  gone: '找不到這個房間，再確認一下房號。',
  full: '這個房間已經有六個人了。',
  old: '你們開的版本不一樣。兩邊都把網頁重新整理，再進一次房間。',
};
/** 這個畫面看得到的主要按鈕 */
const mainBtn = (s) => [...s.querySelectorAll('.btn.main'), ...s.querySelectorAll('.btn')].find((b) => b.offsetParent && !b.disabled);
/** 標題畫面的四種拍法：從哪個方向、多遠、多高、廣角 */
const SHOTS = [[2.7, 8.5, 2.5, 50], [-0.5, 9.5, 2.0, 46], [-2.6, 12, 4.1, 48], [0.6, 7.6, 1.8, 50]];
const SWOOP = LEAD - COUNT; // 嗆完聲，鏡頭繞到車後幾秒
const v3 = new THREE.Vector3();
const q4 = new THREE.Quaternion();

/** 房主的小旗子 */
const FLAG = '<svg class="flag" viewBox="0 0 24 26" role="img" aria-label="房主"><path fill="#7a4a2a" d="M4.2 1.6a1.7 1.7 0 0 1 1.7 1.7v21a1.7 1.7 0 0 1-3.4 0v-21a1.7 1.7 0 0 1 1.7-1.7z"/><path fill="var(--hot)" d="M5.9 3.4c3.2-1.7 6-1.4 8.6-.3 2.3 1 4.6 1.2 7 .2.7-.3 1.3.2 1.1.9l-1.7 5 1.7 5c.2.6 0 1-.6 1.2-2.6 1-5.1.8-7.5-.2-2.600-1.100-5.400-1.400-8.600.3z"/></svg>';

export class Game {
  constructor(R, canvas, root, map) {
    this.R = R;
    this.root = root;
    root.innerHTML = MARKUP;
    this.el = Object.fromEntries([...root.querySelectorAll('[data-id]')].map((e) => [e.dataset.id, e]));
    this.loading = new Loading(this.el.load);
    this.screens = Object.fromEntries([...root.querySelectorAll('[data-screen]')].map((e) => [e.dataset.screen, e]));
    this.hudEl = root.querySelector('.hud');
    this.touchEl = root.querySelector('.touch');
    this.store = new Store();
    this.install = new Install(this.el, () => this.store.scored());
    this.sims = {};
    this.sim = this.#simOf(map ?? this.store.data.map);
    this.hud = new Hud(root, this.el);
    this.chat = new Chatter((ski, text) => this.#chat(ski, text));
    this.tele = new Telemetry();
    this.input = new Input(root, (a) => this.action(a));
    this.state = 'boot';
    this.paused = false;
    this.acc = 0;
    this.stack = [];
    this.mode = 'race'; // race 競速賽　item 道具賽　trial 計時賽
    this.cine = { t: 0, k: 0 };
    this.debug = false;
    this.makeStage(canvas);
    this.#wire();
    this.applyOpts();
  }

  get trial() {
    return this.mode === 'trial';
  }

  /** 每張地圖的模擬世界只建一次 */
  #simOf(id) {
    const s = (this.sims[id] ??= new RaceSim(this.R, 1, mapById(id)));
    s.t = T0;
    return s;
  }

  get opts() {
    return this.store.data.opts;
  }

  makeStage(canvas, force) {
    const o = this.opts.quality;
    let tier = force ?? (o === 'auto' ? undefined : +o);
    if (tier === undefined) {
      const probe = document.createElement('canvas').getContext('webgl2');
      tier = probe ? guessTier(probe) : 0;
      probe?.getExtension('WEBGL_lose_context')?.loseContext();
    }
    this.stage = new Stage(canvas, this.sim, { tier, time: this.store.data.times[this.sim.map.id] });
    this.stage.onMonster = (cue, power, mine, at) => this.#monster(cue, power, mine, at);
    this.autoQ = o === 'auto';
    canvas.addEventListener('webglcontextlost', (e) => {
      if (this.stage.canvas !== canvas) return;
      e.preventDefault();
      if (!this.lost) this.before = this.current;
      this.lost = true;
      this.show('lost');
      setTimeout(() => this.#recover(), 600);
    });
    this.faces ??= this.stage.portraits(CHARS);
    this.hud.faces = this.faces;
    this.icons ??= { nitro: NITRO, ...this.stage.icons(ICONS) };
    this.stage.badges = this.badges ??= makeBadges(Object.fromEntries(Object.entries(ICON_OF).map(([id, k]) => [id, this.icons[k]])));
    if (this.font) this.stage.setFont(this.font, this.fontNum);
    this.el.ilist.innerHTML = Object.entries(ITEMS).map(([id, x]) => `<li><img src="${this.icons[ICON_OF[id]]}" alt=""><div><b>${x.name}</b><p>${x.tip}</p></div></li>`).join('');
  }

  /** 字型就緒後補畫 3D 裡的文字 */
  setFont(f, num) {
    this.font = f;
    this.fontNum = num;
    this.stage.setFont(f, num);
  }

  /** 繪圖資源被系統收回（手機切換 App 常見）：回到前景就自動重建，比賽停在暫停選單 */
  #recover(manual) {
    if (!this.lost || document.hidden) return;
    this.healthy = 0;
    if (!manual && (this.recovers = (this.recovers ?? 0) + 1) > 3) return;
    try {
      this.rebuild(manual ? 0 : Math.max(0, this.stage.tier - 1));
    } catch (e) {
      console.warn('重建失敗，等玩家再試', e);
      this.lost = true;
      this.show('lost');
      return;
    }
    if (['intro', 'count', 'race'].includes(this.state)) {
      this.pause(true);
      this.show('pause');
    } else this.show(this.before === 'lost' ? null : (this.before ?? null));
  }

  rebuild(force) {
    const old = this.stage;
    const c = document.createElement('canvas');
    c.id = 'gl';
    old.canvas.replaceWith(c);
    try {
      old.dispose();
    } catch {
      /* 已遺失的 context 不必再清 */
    }
    this.lost = false;
    this.makeStage(c, force);
    this.stage.setRiders(this.sim.list.map((s) => s.char), this.font ?? 'sans-serif', this.sim.list.indexOf(this.sim.player));
    if (this.ghost) this.stage.setGhost(charById(this.store.ghost(this.sim.map.id).c));
    if (this.sim.items) this.stage.setItems(true);
    if (this.sim.player) this.stage.chase.snap(this.sim.player);
    this.#buildRiders();
  }

  /* ------------------------------------------------------------ 介面 */
  #wire() {
    // iOS 只承認「放開／點擊」當下開聲音，桌機則是按下就行；掛在 window 上，開場畫面那一點也算數
    for (const k of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, () => this.audio?.unlock(), true);
    this.root.addEventListener('pointerdown', (e) => {
      this.setTouch(e.pointerType !== 'mouse');
    }, true);
    addEventListener('keydown', (e) => {
      if (!(e.target instanceof HTMLInputElement)) this.setTouch(false);
      this.#menuKeys(e);
    });
    // 空白鍵在 keyup 才觸發按鈕，兩邊都要攔
    addEventListener('keyup', (e) => this.#testKeys(e, false) && e.preventDefault());
    this.root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b && this.talk && !this.paused && e.target.closest('.talk')) return void this.#nextLine();
      if (!b) return;
      const seg = b.closest('[data-seg]');
      if (seg) {
        this.sfx('tick');
        this.#segPick(seg.dataset.seg, b.dataset.v);
      } else if (b.dataset.act) this.action(b.dataset.act);
      else if (b.dataset.room) this.#join(b.dataset.room);
      else if (b.dataset.netmap) {
        this.#rule({ map: b.dataset.netmap });
        this.#lobbyView('main');
      }
      else if (b.dataset.pass) this.#pass(b.dataset.pass);
      else if (b.dataset.char) this.pickChar(b.dataset.char);
      else if (b.dataset.map) this.pickMap(b.dataset.map);
    });
    for (const r of this.root.querySelectorAll('[data-opt]')) fixSlider(r);
    for (const r of this.root.querySelectorAll('[data-opt]'))
      r.addEventListener('input', () => {
        this.opts[r.dataset.opt] = r.value / 100;
        r.style.setProperty('--v', `${r.value}%`);
        this.applyOpts();
        this.store.save();
      });
    this.el.joinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.#join(this.el.netCode.value);
    });
    this.el.netCode.addEventListener('input', () => {
      const v = this.el.netCode.value.replace(/[０-９]/g, (c) => c.charCodeAt(0) - 0xff10).replace(/\D/g, '');
      if (v !== this.el.netCode.value) this.el.netCode.value = v;
    });
    addEventListener('pagehide', () => this.net?.leave());
    this.el.entry.addEventListener('submit', (e) => {
      e.preventDefault();
      this.#submitScore();
    });
    let dots = devicePixelRatio;
    const fit = () => {
      const { w, h, k } = frame;
      if (!layout(this.root.parentElement) || (w === frame.w && h === frame.h && k === frame.k && dots === devicePixelRatio)) return;
      dots = devicePixelRatio;
      this.stage.resize();
    };
    watch(fit);
    lockZoom(() => ['intro', 'count', 'race'].includes(this.state) && !this.paused && !this.talk && !this.current);
    this.root.addEventListener('focusout', () => setTimeout(fit, 60));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (['race', 'count', 'intro'].includes(this.state)) this.pause(true);
        this.audio?.suspend(true);
      } else {
        this.audio?.suspend(false);
        this.#recover();
      }
    });
    this.#buildRiders();
    this.setTouch(this.input.touch.on);
  }

  /** 操作頁開著時，按下的鍵在圖上亮起；空白鍵留給試按，選單改用 Enter 確認 */
  #testKeys(e, on) {
    if (this.current !== 'settings' || this.deckTab !== 'how' || this.device !== 'keys') return false;
    this.hud.controls.light(e.code, on);
    return e.code === 'Space';
  }

  #menuKeys(e) {
    if (this.#testKeys(e, true)) {
      e.preventDefault();
      return;
    }
    if (this.talk && !this.paused && !e.repeat && ['Space', 'Enter'].includes(e.code) && !e.target.closest?.('button')) {
      e.preventDefault();
      return void this.#nextLine();
    }
    const s = Object.values(this.screens).find((x) => !x.hidden);
    if (!s || (e.target instanceof HTMLInputElement && e.target.type !== 'range')) return;
    const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code];
    if (e.code === 'Escape' && !e.repeat && this.stack.length) {
      e.stopPropagation();
      return;
    }
    if (dir) {
      if (e.target.type === 'range' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) return;
      this.#move(s, dir);
      e.preventDefault();
    }
  }

  #move(s, dir) {
    const l = [...s.querySelectorAll('button,input')].filter((b) => b.offsetParent);
    const i = l.indexOf(document.activeElement);
    l[(i + dir + l.length) % l.length]?.focus();
  }

  #padMenu() {
    const a = this.input.menuPad();
    if (!a) return;
    const s = this.screens[this.current];
    if (!s) return;
    if (a === 'next' || a === 'prev') this.#move(s, a === 'next' ? 1 : -1);
    else if (a === 'ok') s.contains(document.activeElement) ? document.activeElement.click() : mainBtn(s)?.click();
    else if (this.current === 'pause') this.pause(false);
    else s.querySelector('[data-act=back],[data-act=home]')?.click();
  }

  #buildRiders() {
    this.el.riders.replaceChildren(
      ...CHARS.map((c) => {
        const b = document.createElement('button');
        b.className = 'rider';
        b.dataset.char = c.id;
        b.setAttribute('role', 'radio');
        b.style.setProperty('--c', c.color);
        const i = new Image();
        i.src = this.faces[c.id];
        i.alt = '';
        const no = document.createElement('i');
        no.textContent = c.no;
        b.append(i, no, c.name);
        return b;
      }),
    );
    this.#syncSelect();
  }

  #syncSelect() {
    const d = this.store.data;
    const c = charById(d.char);
    for (const b of this.el.riders.children) b.setAttribute('aria-checked', b.dataset.char === c.id);
    this.root.style.setProperty('--face', `url(${this.faces[c.id]})`);
    this.el.whoName.textContent = c.name;
    this.el.whoCar.textContent = c.car;
    this.el.whoNote.textContent = c.note;
    const o = d.opts;
    const val = { level: d.level, time: d.times[this.sim.map.id], quality: o.quality, assist: o.assist ? 'on' : 'off', autoGas: o.autoGas || o.steerMode === 'arrows' ? 'on' : 'off', far: o.far ? 'on' : 'off', steerMode: o.steerMode, hand: o.hand, boardTab: this.boardTab ?? d.level, boardMap: this.boardMap ?? this.sim.map.id, deckTab: this.deckTab ?? 'how', device: this.device ?? 'touch' };
    for (const e of this.root.querySelectorAll('[data-tab]')) e.hidden = e.dataset.tab !== val.deckTab;
    for (const e of this.root.querySelectorAll('[data-dev]')) e.hidden = e.dataset.dev !== val.device;
    for (const s of this.root.querySelectorAll('[data-seg]')) for (const b of s.children) {
      b.setAttribute('role', /Tab$|Map$/.test(s.dataset.seg) ? 'tab' : 'radio');
      b.setAttribute('aria-checked', b.dataset.v === val[s.dataset.seg]);
    }
    for (const r of this.root.querySelectorAll('[data-opt]')) {
      r.value = Math.round(o[r.dataset.opt] * 100);
      r.style.setProperty('--v', `${r.value}%`);
    }
  }

  #segPick(seg, v) {
    const d = this.store.data;
    const o = d.opts;
    if (seg.startsWith('net')) return this.#rule({ [seg.slice(3).toLowerCase()]: v });
    if (seg === 'level') d.level = v;
    else if (seg === 'time') {
      d.times[this.sim.map.id] = v;
      this.stage.setTime(v);
    } else if (seg === 'boardTab' || seg === 'boardMap') {
      this[seg] = v;
      this.#renderBoard();
    } else if (seg === 'deckTab' || seg === 'device') {
      this[seg] = v;
      this.hud.controls.clear();
    } else if (seg === 'quality') {
      if (o.quality !== v) {
        o.quality = v;
        this.rebuild();
      }
    } else if (seg === 'assist' || seg === 'autoGas' || seg === 'far') {
      o[seg] = v === 'on';
      if (seg === 'far') this.#syncView();
    } else if (seg === 'steerMode' || seg === 'hand') {
      o[seg] = v;
      this.input.release(); // 搖桿換位置了，還按著的手指不算
    }
    this.store.save();
    this.applyOpts();
    this.#syncSelect();
  }

  applyOpts() {
    this.audio?.apply({ sfx: this.muted ? 0 : this.opts.sfx, music: this.muted ? 0 : this.opts.music });
    this.root.dataset.steer = this.opts.steerMode;
    this.root.dataset.hand = this.opts.hand;
  }

  setTouch(on) {
    if (this.touchMode === on) return;
    this.touchMode = on;
    this.root.toggleAttribute('data-touch', on);
    if (this.stage) this.stage.chase.lift = on;
    this.touchEl.hidden = !(on && ['race', 'count', 'intro'].includes(this.state) && !this.paused && !this.talk);
  }

  show(name) {
    for (const [k, s] of Object.entries(this.screens)) s.hidden = k !== name;
    this.current = name;
    const dim = ['board', 'settings', 'pin', 'pause', 'lost'].includes(name);
    this.root.toggleAttribute('data-dim', dim);
    const live = ['intro', 'count', 'race', 'finish'].includes(this.state);
    this.hudEl.hidden = !(live && this.state !== 'intro') || dim;
    this.touchEl.hidden = !(this.touchMode && live && this.state !== 'finish' && !name && !this.talk);
    this.el.talk.hidden = !this.talk || !!name;
    this.input.enabled = live && !name;
    if (!this.input.enabled) this.input.release();
    if (name && !this.touchMode) mainBtn(this.screens[name])?.focus({ preventScroll: true });
  }

  #syncView() {
    const c = this.stage.chase;
    const want = this.opts.far ? 1 : 0;
    if (c.view !== want) {
      c.view = want;
      if (this.sim.player && ['count', 'race'].includes(this.state)) c.snap(this.sim.player);
    }
    c.lift = !!this.touchMode;
  }

  sfx(n, ...a) {
    this.audio?.play(n, ...a);
  }

  action(a) {
    if (this.busy && a !== 'mute') return; // 加載畫面蓋著的時候，後面的按鈕不算
    const back = { home: 'back', back: 'back', maps: 'back' }[a];
    if (!['reset', 'mute'].includes(a)) this.sfx(back ?? 'ok', 0.7);
    switch (a) {
      case 'race':
      case 'item':
      case 'trial':
        this.mode = a;
        lockLandscape();
        this.toMaps();
        break;
      case 'online':
        lockLandscape();
        this.#toDoor();
        break;
      case 'host':
        this.#open();
        break;
      case 'begin':
        this.net?.begin();
        break;
      case 'leave':
        this.#leave();
        this.#toDoor();
        break;
      case 'room':
        this.#toLobby();
        break;
      case 'pickrider':
      case 'pickmap':
      case 'pickrule':
        this.#lobbyView(a.slice(4));
        break;
      case 'hall':
        this.#lobbyView('main');
        break;
      case 'maps':
        this.toMaps();
        break;
      case 'reselect':
        this.toSelect();
        break;
      case 'go':
      case 'restart':
        this.startRace();
        break;
      case 'home':
        this.#leave();
        this.toTitle();
        break;
      case 'board':
        this.boardTab = this.mode === 'race' ? this.store.data.level : this.mode;
        this.boardMap = this.sim.map.id;
        this.stack.push(this.current);
        this.#renderBoard();
        this.#syncSelect();
        this.show('board');
        break;
      case 'settings':
        this.stack.push(this.current);
        this.deckTab = 'how';
        this.device = this.touchMode ? 'touch' : [...(navigator.getGamepads?.() ?? [])].some((g) => g?.connected) ? 'pad' : 'keys';
        this.hud.controls.clear();
        this.#syncSelect();
        this.show('settings');
        break;
      case 'pin':
        this.stack.push(this.current);
        this.install.fill();
        this.show('pin');
        break;
      case 'pinadd':
        this.install.add();
        break;
      case 'pincopy':
        this.install.copy();
        break;
      case 'back':
        this.show(this.stack.pop() ?? 'title');
        break;
      case 'pause':
        if (this.current === 'pause') this.pause(false);
        else if (this.stack.length) this.show(this.stack.pop());
        else if (['race', 'count', 'intro'].includes(this.state)) this.pause(!this.paused);
        break;
      case 'resume':
        this.pause(false);
        break;
      case 'skip':
        this.#endTalk();
        break;
      case 'reset':
        if (this.state === 'race' && !this.paused && this.sim.player.ghost <= 0) this.sim.player.respawn();
        break;
      case 'mute':
        this.muted = !this.muted;
        this.applyOpts();
        break;
      case 'share':
        this.#share();
        break;
      case 'rebuild':
        this.#recover(true);
        break;
    }
  }

  pause(on) {
    if (this.paused === on) return;
    this.paused = on;
    if (on) this.audio?.hush();
    this.el.pauseTitle.textContent = this.net ? '選單' : '暫停';
    this.stack.length = 0;
    this.show(on ? 'pause' : null);
    this.acc = 0;
  }

  /* ------------------------------------------------------------ 場景切換 */
  #field(list, player, level, laps = LAPS, items = false) {
    this.sim.t = T0 - COUNT - SWOOP;
    this.sim.setup({ racers: list, level, laps, seed: (Math.random() * 1e6) | 0, items });
    this.stage.setItems(items);
    this.stage.setRiders(list.map((r) => r.char), this.font ?? 'sans-serif', player);
    this.stage.spray.clear();
    this.stage.skids?.clear();
    this.beepT = 0;
    this.acc = 0;
  }

  #racer = (c, kind = 'ai') => ({ kind, char: c });

  /** 嗆到一半離開 */
  #dropTalk() {
    if (this.talk) this.stage.setExposure(1);
    this.talk = null;
    this.audio?.hush();
  }

  toTitle(first = false) {
    this.paused = false;
    this.stack.length = 0;
    this.state = 'title';
    this.#dropTalk();
    this.root.dataset.map = this.sim.map.id;
    this.root.removeAttribute('data-items');
    this.stage.setGhost(null);
    this.ghost = null;
    if (first) this.audio?.fest.prepare(this.sim);
    const l = [...CHARS].sort(() => Math.random() - 0.5);
    this.#field(l.map((c) => this.#racer(c)), -1, 'normal', 99);
    this.sim.start();
    // 標題背景：先讓大家散開
    for (let i = 0; i < 420; i++) this.sim.step();
    this.sim.events.length = 0;
    this.cine = { t: 0, k: 0 };
    this.show('title');
    if (first) return; // 第一次進來先放工作室的 Logo 動畫，主題曲等它播完（opening）
    this.audio?.music('title', this.sim.map.id);
    this.screens.title.classList.remove('enter');
  }

  /** Logo 動畫開始淡出：標題進場；等它整個消失，主題曲才開始 */
  opening() {
    this.screens.title.classList.add('enter');
    const wait = () => {
      if (document.getElementById('cavis-splash')) return void setTimeout(wait, 60);
      if (this.state === 'title') this.audio?.music('title', this.sim.map.id);
    };
    wait();
  }

  /** 進到一張地圖：先讓加載畫面蓋上來，佈景在後面重建 */
  async #enter(id) {
    this.busy = true;
    await this.loading.open(mapById(id));
    const song = this.audio?.prepare(id); // 這張地圖自己的歌
    try {
      await need(id, (k) => this.loading.progress(k)); // 網站版：要玩哪張才下載哪張
    } catch (e) {
      console.warn(e);
      this.loading.close();
      this.busy = false;
      return false;
    }
    if (this.sim.map.id !== id) {
      this.sim = this.#simOf(id);
      this.stage.setWorld(this.sim, this.store.data.times[id]);
    }
    this.audio?.fest.prepare(this.sim); // 花火神社現場的風鈴、太鼓、煙火
    await Promise.race([song, new Promise((r) => setTimeout(r, 4000))]); // 網路慢就不等歌，好了自己會接上
    await this.loading.wait();
    this.busy = false;
    return true;
  }

  #loaded() {
    // 先畫過兩張再掀開，換場才不會看到半成品
    for (let i = 0; i < 2; i++) this.frame(1 / 60);
    this.loading.close();
  }

  toMaps() {
    this.paused = false;
    this.stack.length = 0;
    this.el.mapsTitle.textContent = { race: '競速賽', item: '道具賽', trial: '計時賽' }[this.mode];
    this.el.mapsNote.textContent = { race: '甩尾集氮氣，直線一口氣衝出去。', item: '撞道具箱抽道具，兩個道具框想先用哪個就點哪個。氮氣也在箱子裡。', trial: '一個人跑三圈，挑戰自己的幻影。' }[this.mode];
    this.#buildMaps();
    this.show('maps');
    this.audio?.music('title', this.sim.map.id);
  }

  async pickMap(id) {
    if (this.busy) return;
    this.sfx('ok', 0.7);
    this.store.data.map = id;
    this.store.save();
    if (!(await this.#enter(id))) {
      this.el.mapsNote.textContent = '這張地圖沒有下載完。網路穩一點的時候，再點一次。';
      return;
    }
    this.toSelect();
    this.#loaded();
  }

  toSelect() {
    this.paused = false;
    this.stack.length = 0;
    this.state = 'select';
    this.#dropTalk();
    this.stage.setGhost(null);
    this.ghost = null;
    this.el.levelRow.hidden = this.trial;
    this.el.selTitle.textContent = this.sim.map.name;
    this.root.dataset.map = this.sim.map.id;
    this.stage.setTime(this.store.data.times[this.sim.map.id]);
    this.#parade();
    this.#syncSelect();
    this.show('select');
    this.audio?.music('select', this.sim.map.id);
  }

  #parade() {
    const c = charById(this.store.data.char);
    this.#field([this.#racer(c, 'player')], 0, 'normal');
    const p = this.sim.player;
    const a = this.sim.track.at(this.sim.track.length * 0.985, 0);
    p.reset(a.x, a.z, a.yaw);
    p.s = this.sim.track.length * 0.985;
    for (const b of this.sim.pickups) if (Math.hypot(b.x - a.x, b.z - a.z) < 14) Object.assign(b, { taken: Infinity, show: 0 }); // 停車的地方剛好有電池，會卡在車頭上
    this.selT ??= 0;
  }

  pickChar(id) {
    if (this.current === 'lobby') {
      if (!this.net?.pick(id)) return;
      this.store.data.char = id;
      this.store.save();
      this.sfx(`v_${id}`, 0.75);
      this.#lobbyView('main');
      return;
    }
    this.store.data.char = id;
    this.store.save();
    this.sfx('tick', 0.6);
    this.sfx(`v_${id}`, 0.75);
    this.#parade();
    this.#syncSelect();
  }

  startRace() {
    const d = this.store.data;
    const me = charById(d.char);
    let list;
    if (this.trial) list = [this.#racer(me, 'player')];
    else {
      const others = CHARS.filter((c) => c !== me).sort(() => Math.random() - 0.5);
      const slot = { easy: 2, normal: 3, hard: 5 }[d.level];
      list = others.map((c) => this.#racer(c));
      list.splice(slot, 0, this.#racer(me, 'player'));
    }
    this.board = this.mode === 'race' ? d.level : this.mode;
    this.#toGrid(list, d.level);
  }

  /** 排好起跑格，開始嗆聲 */
  #toGrid(list, level) {
    this.paused = false;
    this.stack.length = 0;
    const { map } = this.sim;
    this.#field(list, list.findIndex((r) => r.kind === 'player'), level, LAPS, this.mode === 'item');
    this.boardKey = `${map.id}.${this.board}`;
    this.root.toggleAttribute('data-items', this.mode === 'item');
    this.pb = this.store.bestLap(this.boardKey);
    this.ghost = null;
    const past = this.store.ghost(map.id);
    if (this.trial && past) {
      this.ghost = new GhostPlayer(past.data);
      this.stage.setGhost(charById(past.c));
    } else this.stage.setGhost(null);
    this.rec = this.trial ? new GhostRecorder() : null;
    this.state = 'intro';
    this.root.style.setProperty('--face', `url(${this.faces[this.sim.player.char.id]})`);
    this.root.removeAttribute('data-count');
    this.introT = 0;
    this.lastCount = COUNT + 1;
    this.landIn = -1;
    this.hud.reset(this.sim, this.trial);
    this.chat.reset(this.sim, this.trial);
    this.cried = new Map();
    this.lastHit = null;
    this.stage.light.set(-1);
    this.tele.reset(this.boardKey, this.sim, this.pb);
    this.lastPick = this.passT = -99;
    this.wasRank = this.chain = 0;
    this.#syncView();
    this.#startTalk();
    this.show(null);
    this.slotKey = this.warned = '';
    this.input.pressed = 0;
  }

  /* ------------------------------------------------------------ 多人連線 */
  #toDoor(why) {
    this.stack.length = 0;
    if (this.state !== 'title') this.toTitle();
    this.el.netName.value = this.store.data.name;
    this.el.netNote.textContent = why ? LOST[why] : inClaude() ? '' : '兩邊都打開這個遊戲，就會直接連線。有些公司或學校的網路會擋住。';
    this.show('online');
    if (this.board4) return;
    board()
      .then((b) => (this.board4 = b))
      .catch(() => {});
  }

  #myName() {
    const n = nick(this.el.netName.value);
    if (n !== this.store.data.name) {
      this.store.data.name = n;
      this.store.save();
    }
    return n;
  }

  /** 開房間：房號隨機，剛好有人在用就換一個 */
  async #open() {
    for (let i = 0; i < 4; i++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      const taken = await this.#enterRoom(code, true);
      if (!taken) return;
    }
  }

  #join(code) {
    if (!/^\d{4}$/.test(code)) {
      this.el.netNote.textContent = '房號是四個數字。';
      return;
    }
    this.#enterRoom(code, false);
  }

  async #enterRoom(code, host) {
    if (this.dialing) return;
    if (!navigator.onLine) {
      this.el.netNote.textContent = LOST.off;
      return;
    }
    this.dialing = true;
    const name = this.#myName();
    this.el.netNote.textContent = '正在連線';
    const d = this.store.data;
    try {
      const link = await connect(code);
      if (host && inClaude()) {
        await new Promise((r) => setTimeout(r, 700));
        if (link.peers().some((p) => p.id !== link.id && p.s?.h)) {
          link.leave();
          return true;
        }
      }
      if (this.current !== 'online') return void link.leave(); // 等不及，先走了
      this.net = new Net(link, { name, char: d.char, host, setup: { map: d.map, mode: this.mode === 'item' ? 'item' : 'race', level: d.level, time: d.times[d.map] } });
      this.code = code;
      this.lobbyKey = '';
      this.root.toggleAttribute('data-net', true);
      if (host) this.#toLobby();
      else this.el.netNote.textContent = '正在找房間';
    } catch (e) {
      console.warn('連線失敗', e);
      this.el.netNote.textContent = LOST[e?.message] ?? LOST.fail;
    } finally {
      this.dialing = false;
    }
  }

  #leave() {
    this.net?.leave();
    this.net = null;
    this.hold = false;
    this.el.wait.hidden = true;
    this.root.removeAttribute('data-net');
    this.board4?.post(null);
  }

  #toLobby() {
    this.net?.back();
    this.hold = false;
    this.el.wait.hidden = true;
    if (this.state !== 'title') this.toTitle();
    this.lobbyKey = '';
    this.el.netRoom.textContent = this.code;
    this.el.lobbyNote.textContent = '';
    this.#lobbyView('main');
    this.show('lobby');
    this.#renderLobby();
  }

  /** 房主改條件 */
  #rule(p) {
    if (!this.net?.isHost) return;
    this.sfx('tick', 0.6);
    this.net.set(p);
    this.#renderLobby();
  }

  /** 房間的四頁：主畫面、挑動物、挑地圖、改規則。一次只給看一件事，畫面才不擠 */
  #lobbyView(v) {
    if (['map', 'rule'].includes(v) && !this.net?.isHost) return;
    this.el.lobby.dataset.view = v;
  }

  /** 房主換人當：點一下朋友，再點一下確定。四秒沒點就當作沒這回事 */
  #pass(id) {
    clearTimeout(this.passT);
    if (this.passId === id) {
      this.passId = '';
      this.sfx(this.net?.give(id) ? 'ok' : 'back');
    } else {
      this.passId = id;
      this.passT = setTimeout(() => (this.passId = ''), 4000);
      this.sfx('tick');
    }
    this.#renderLobby();
  }

  #renderLobby() {
    const { net } = this;
    const c = net?.cfg;
    if (!c) return;
    const l = net.players();
    const key = JSON.stringify([l.map((p) => [p.id, p.name, p.char, p.r, !!p.h]), c.map, c.mode, c.level, c.bots, c.time, net.isHost, this.passId]);
    if (key === this.lobbyKey) return;
    this.lobbyKey = key;
    if (c.map !== this.sim.map.id && c.map !== this.ahead) { // 等人的時候先下載房主選的地圖，開始時大家才會一起好
      this.ahead = c.map;
      clearTimeout(this.aheadT);
      this.aheadT = setTimeout(() => fetchAhead(c.map), 900);
    }
    const seats = l.slice(0, SEATS).map((p, i) => {
      const li = document.createElement('li');
      if (p.me) li.className = 'me';
      li.style.setProperty('--c', charById(p.char).color);
      const b = document.createElement('button'); // 自己：換動物　朋友：房主點了可以交棒
      const img = new Image();
      img.src = this.faces[p.char];
      img.alt = '';
      const d = document.createElement('div');
      const n = document.createElement('span');
      n.textContent = p.name;
      const t = document.createElement('small');
      const arm = this.passId === p.id;
      t.textContent = arm ? '再點確定' : p.r !== 'lobby' ? '比賽中' : p.me ? '你' : '';
      d.append(n, t);
      b.append(img, d);
      if (p.h) b.insertAdjacentHTML('beforeend', FLAG);
      if (p.me) {
        b.dataset.act = 'pickrider';
        b.insertAdjacentHTML('beforeend', '<i>換動物</i>');
      } else if (net.isHost && p.r === 'lobby') {
        b.dataset.pass = p.id;
        li.classList.toggle('arm', arm);
      } else b.disabled = true;
      li.append(b);
      return li;
    });
    while (seats.length < SEATS) {
      const li = document.createElement('li');
      li.className = 'free';
      li.textContent = c.bots === 'off' ? '空位' : '電腦';
      seats.push(li);
    }
    this.el.seats.replaceChildren(...seats);
    if (!this.el.netRiders.childElementCount) {
      this.el.netRiders.replaceChildren(...[...this.el.riders.children].map((b) => b.cloneNode(true)));
      this.el.minis.replaceChildren(
        ...MAPS.map((m) => {
          const b = document.createElement('button');
          b.className = 'mini';
          b.dataset.netmap = m.id;
          b.setAttribute('role', 'radio');
          b.innerHTML = `<img src="${THUMBS[m.id]}" alt=""><b>${m.name}</b>`;
          return b;
        }),
      );
    }
    const me = l.find((p) => p.me);
    for (const b of this.el.netRiders.children) {
      b.setAttribute('aria-checked', b.dataset.char === me.char);
      b.disabled = l.some((p) => !p.me && p.char === b.dataset.char);
    }
    for (const b of this.el.minis.children) b.setAttribute('aria-checked', b.dataset.netmap === c.map);
    const { netMap, netRule } = this.el;
    netMap.firstElementChild.src = THUMBS[c.map];
    netMap.querySelector('b').textContent = mapById(c.map).name;
    netRule.firstElementChild.textContent = [{ race: '競速', item: '道具' }[c.mode], { day: '白天', dusk: '黃昏', night: '夜晚' }[c.time], c.bots === 'off' ? '只有玩家' : `${{ easy: '輕鬆', normal: '標準', hard: '硬派' }[c.level]}電腦`].join('・');
    netMap.disabled = netRule.disabled = !net.isHost;
    if (!net.isHost && ['map', 'rule'].includes(this.el.lobby.dataset.view)) this.#lobbyView('main');
    if (net.isHost && l.length > 1 && !this.el.lobbyNote.textContent) this.el.lobbyNote.textContent = '點一下朋友，可以把房主交給對方。';
    for (const k of ['mode', 'time', 'bots', 'level']) for (const b of this.root.querySelector(`[data-seg=net${k[0].toUpperCase()}${k.slice(1)}]`).children) {
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', b.dataset.v === c[k]);
    }
    for (const e of [this.el.minis, ...this.root.querySelectorAll('[data-seg^=net]')]) e.toggleAttribute('data-lock', !net.isHost);
    this.root.querySelector('[data-seg=netLevel]').toggleAttribute('data-off', c.bots === 'off'); // 沒有電腦，就不用挑電腦的強度
    const busy = net.waiting();
    const b = this.el.begin;
    const solo = net.lonely();
    b.disabled = !net.isHost || busy.length > 0 || solo;
    b.textContent = busy.length ? `等${busy.length > 1 ? `${busy.length} 個人` : busy[0].name}跑完` : solo ? '等朋友進來' : net.isHost ? (c.bots === 'off' ? `開始比賽，${Math.min(SEATS, l.length)} 台車` : '開始比賽') : '等房主開始';
    if (net.isHost) this.board4?.post({ code: this.code, name: me.name, n: l.length });
  }

  /** 門口：正在等人的房間 */
  #renderDoor() {
    if (!this.board4) return;
    const l = this.board4.rooms().slice(0, 4);
    const key = JSON.stringify(l);
    if (key === this.doorKey) return;
    this.doorKey = key;
    this.el.netOpen.hidden = !l.length;
    this.el.netOpen.replaceChildren(
      '現在開著的房間',
      ...l.map((r) => {
        const b = document.createElement('button');
        b.className = 'btn';
        b.dataset.room = r.code;
        b.textContent = `${nick(r.name, '朋友')}的房間　${r.code}`;
        return b;
      }),
    );
  }

  #netTick(dt) {
    if (this.current === 'online') this.#renderDoor();
    const { net } = this;
    if (!net) return;
    net.tick(dt);
    for (const e of net.out.splice(0)) {
      if (e.type === 'start') this.#netStart(e.cfg);
      else if (e.type === 'go') this.#netGo();
      else if (e.type === 'gone' || e.type === 'full') {
        const old = e.type === 'gone' && net.other;
        this.#leave();
        this.#toDoor(old ? 'old' : e.type);
      } else if (e.type === 'char') {
        if (this.current === 'lobby') this.el.lobbyNote.textContent = `你選的小動物有人先選了，先換成${charById(e.id).name}。`;
      } else if (e.type === 'host') {
        if (this.current === 'lobby') this.el.lobbyNote.textContent = e.from ? `${e.from}把房主交給你了。` : '房主離開了，換你當房主。';
        this.lobbyKey = '';
      } else if (e.type === 'gave' || e.type === 'kept') {
        if (e.type === 'gave') this.board4?.post(null);
        if (this.current === 'lobby') this.el.lobbyNote.textContent = e.type === 'gave' ? `房主換成${e.name}了。` : '沒有換成功，請再試一次。';
        this.lobbyKey = '';
      } else if (e.type === 'old') {
        if (this.current === 'lobby') this.el.lobbyNote.textContent = '有朋友開的版本不一樣，看不到彼此。請大家都重新整理網頁。';
      } else if (e.type === 'left' && this.state !== 'title') this.hud.toast(e.bots ? `${e.name}離開了，電腦接手` : `${e.name}離開了`);
    }
    if (!this.net) return;
    if (this.current === 'online' && net.met) this.#toLobby();
    else if (this.current === 'lobby') this.#renderLobby();
    if (this.hold && !this.talk) {
      const late = net.late().filter((p) => !p.me);
      this.el.wait.textContent = late.length ? `等${late.length > 1 ? `${late.length} 個人` : late[0].name}準備好` : '準備開始';
      this.el.wait.hidden = !!this.current;
    }
  }

  async #netStart(cfg) {
    this.mode = cfg.mode;
    this.store.data.map = cfg.map;
    const fresh = this.sim.map.id !== cfg.map;
    if (fresh && !(await this.#enter(cfg.map))) { // 同一張地圖再比一場就直接上場
      this.#leave();
      return this.#toDoor('fail');
    }
    if (!this.net) return void (fresh && this.#loaded());
    this.root.dataset.map = cfg.map;
    this.stage.setTime(cfg.time);
    this.board = 'net';
    this.hold = true;
    this.#toGrid(Net.racers(cfg, this.net.id), cfg.level);
    this.net.attach(this.sim, cfg);
    if (fresh) this.#loaded();
  }

  /** 房主喊開始：大家同時繞到車後、倒數 */
  #netGo() {
    if (this.talk) this.#endTalk();
    this.hold = false;
    this.el.wait.hidden = true;
    this.introT = 0;
    this.sim.t = T0 - COUNT - SWOOP;
  }

  /* ------------------------------------------------------------ 開賽前嗆聲 */
  #startTalk() {
    const { list, player } = this.sim;
    const foes = list.filter((s) => s !== player).map((s) => s.char.id);
    this.talk = { lines: banter(player.char.id, foes, foes.length ? this.past : null), i: -1, t: 0, end: 0 };
    this.past = null;
    this.audio?.music('select', this.sim.map.id);
    this.#nextLine();
  }

  #padTalk() {
    const a = this.input.menuPad();
    if (a === 'ok') this.#nextLine();
    else if (a === 'start') this.pause(true);
  }

  /** 換下一句；講完就讓鏡頭繞回車後 */
  #nextLine() {
    const T = this.talk;
    if (!T) return;
    if (T.view) T.view.gaze = 0;
    const line = T.lines[++T.i];
    if (!line) return this.#endTalk();
    const { list, player } = this.sim;
    const i = list.findIndex((s) => s.char.id === line.id);
    // 長句在最靠近中間的標點後面換行
    const mid = line.text.length / 2;
    const cut = line.text.length > 11 ? [...line.text].map((c, k) => k + 1).filter((k) => k < line.text.length && '，。？！'.includes(line.text[k - 1])).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] : 0;
    T.text = cut ? `${line.text.slice(0, cut)}\n${line.text.slice(cut)}` : line.text;
    const n = T.text.length;
    const c = list[i].char;
    Object.assign(T, { t: 0, shown: -1, n, end: 1.15 + n * 0.1, ski: list[i], view: this.stage.views[i], fresh: true, side: list[i] === player && list.length > 1 ? -1 : 1 });
    this.stage.setExposure(this.stage.time.night > 0.5 ? 1.05 : 1); // 晚上特寫時再補一點光
    T.beats = this.audio?.speak(line.id, n * 0.085, -T.side * 0.25) ?? null;
    const el = this.el.talk;
    el.dataset.side = T.side < 0 ? 'r' : 'l';
    el.style.setProperty('--c', c.color);
    const b = el.querySelector('.bub');
    b.style.animation = 'none';
    void b.offsetWidth;
    b.style.animation = '';
    b.firstElementChild.textContent = c.name;
  }

  #endTalk() {
    if (!this.talk) return;
    if (this.talk.view) this.talk.view.gaze = 0;
    this.talk = null;
    this.audio?.hush();
    this.audio?.music(null);
    this.stage.setExposure(1);
    this.sim.t = T0 - COUNT - SWOOP;
    this.introT = 0;
    this.net?.ready();
    this.show(this.current);
  }

  #talking() {
    const T = this.talk;
    T.t += DT;
    const k = Math.min(T.n, Math.floor(T.t / 0.052));
    if (k !== T.shown) {
      T.shown = k;
      const p = this.el.talk.querySelector('p');
      const { text } = T;
      p.firstElementChild.textContent = text.slice(0, k);
      p.lastElementChild.textContent = text.slice(k);
    }
    // 嘴巴跟著叫聲開合，每叫一聲身體彈一下
    const on = T.beats ? T.beats.findIndex(([a, b]) => T.t >= a && T.t < b) : T.t < T.n * 0.085 ? Math.floor(T.t / 0.3) : -1;
    const A = T.view.animal;
    if (on >= 0) {
      if (on !== T.beat) A.sq.v += 1.5;
      A.emote(Math.floor(T.t * 9) % 2 ? 'open' : 'wow', 0.05);
    } else if (T.t > T.n * 0.085) A.emote('happy', 0.1);
    T.beat = on;
    if (T.t >= T.end) this.#nextLine();
  }

  /** 特寫：車子站在畫面一側，對話框在另一側 */
  #closeUp() {
    const { stage, sim, talk: T } = this;
    const p = T.view.root.position;
    const push = stage.chase.reduced ? 0 : Math.min(1, T.t / T.end);
    const wide = stage.camera.aspect > 1.95;
    const shift = T.side * (wide ? 1.25 : 0.95);
    const yaw = Math.atan2(T.ski.fwd.x, T.ski.fwd.z);
    if (T.fresh) {
      // 從左右幾個角度挑一個沒有被別台車擋住的
      const inner = (sim.track.nearest(T.ski.p.x, T.ski.p.z, T.ski.s, 30, {}).off ?? 0) > 0.5 ? 1 : -1;
      let best = -1;
      for (const u of [0.5, -0.5, 0.28, -0.28, 0.8, -0.8]) {
        const a = yaw + u * inner;
        const cx = Math.sin(a) * 4.7 + Math.cos(a) * shift;
        const cz = Math.cos(a) * 4.7 - Math.sin(a) * shift;
        let room = 9;
        for (const o of sim.list) {
          if (o === T.ski) continue;
          for (let k = 0.3; k <= 1.01; k += 0.1) room = Math.min(room, Math.hypot(p.x + cx * k - o.p.x, p.z + cz * k - o.p.z));
        }
        if (room > best + 0.05) [best, T.turn] = [room, u * inner];
        if (room > 2.6) break;
      }
    }
    T.view.gaze = T.turn * 0.85;
    stage.chase.orbit(p, yaw + T.turn, lerp(4.7, 4.3, push), 1.15, 0.72, 34, shift, 0);
    if (!T.fresh) return;
    // 對話框的尾巴對準牠的臉旁邊
    T.fresh = false;
    stage.camera.updateMatrixWorld();
    T.view.animal.face3(v3);
    const s = stage.toScreen(v3.x, v3.y, v3.z);
    const x = s ? clamp(T.side > 0 ? s.x : 1 - s.x, 0.12, 0.42) : 0.3;
    this.el.talk.style.setProperty('--x', `${((x + (wide ? 0.13 : 0.17)) * 100).toFixed(1)}%`);
  }

  /* ------------------------------------------------------------ 主迴圈 */
  frame(dt) {
    if (this.net || this.current === 'online') this.#netTick(Math.min(dt, 0.5));
    if (this.lost || this.busy) return;
    const raw = dt;
    if (this.recovers && (this.healthy = (this.healthy ?? 0) + Math.min(raw, 0.1)) > 30) this.recovers = 0; // 好好跑了半分鐘，下次又可以自動重建
    dt = Math.min(dt, 0.1);
    const run = !this.paused || !!this.net?.race; // 連線時比賽不會停下來等選單
    RacerView.tags = ['count', 'race', 'finish'].includes(this.state);
    if (this.current) this.#padMenu();
    else if (this.talk) this.#padTalk();
    if (this.current === 'settings' && this.device === 'pad') this.hud.controls.lightPad();
    let steps = 0;
    if (run && this.state !== 'boot') {
      // 連線時卡頓的時間要補跑回來，不然手機慢的人車子就比較慢；單機就讓世界一起慢下來
      const live = !!this.net?.race;
      this.acc = live ? Math.min(this.acc + raw, 0.6) : Math.min(this.acc + dt, DT * 6);
      while (this.acc >= DT) {
        this.#preStep();
        this.sim.step();
        this.acc -= DT;
        steps++;
        this.#afterStep();
      }
      if (live && !this.hold && this.sim.racing) this.#catchUp(-this.net.until() - this.acc - this.sim.raceT, dt);
    }
    const alpha = clamp(this.acc / DT, 0, 1);
    this.#events();
    this.#view(run ? dt : 0, alpha, steps);
    // 調解析度會把畫布清空，所以一定要在畫之前，不然會閃一格黑
    if (this.autoQ && ['race', 'title'].includes(this.state) && run) this.stage.adapt(raw);
    this.stage.render(dt);
    this.#gloom(dt);
    if (this.audio) {
      const p = this.sim.player;
      const on = run && p && ['count', 'race', 'finish'].includes(this.state);
      const s = on
          ? { land: this.sim.land, eerie: this.sim.map.id === 'ruins', ice: p.ice ?? 0, speed: p.speed, throttle: this.state === 'count' ? (this.input.wantGo ? 0.9 : 0.15) : p.controls.throttle, air: p.airborne, nitro: p.nitroOn ? 1 : p.mini > 0 ? 0.55 : 0, slip: Math.min(1, Math.abs(p.slip) * 1.6), drift: !!p.drift }
          : null;
      this.audio.drive(s, dt);
      this.audio.tickMusic(s);
      const { fest } = this.audio;
      const c = this.stage.camera;
      const fire = this.stage.scenery?.dress?.fire;
      if (fire && !fire.pop) fire.pop = (o) => fest.fire({ wait: o.at - fire.t, dist: Math.hypot(o.x - c.position.x, o.y - c.position.y, o.z - c.position.z), kind: o.kind, R: o.R });
      const e = c.matrixWorld.elements;
      fest.tick(s && { x: c.position.x, z: c.position.z, yaw: Math.atan2(-e[8], -e[10]), cave: this.stage.scenery?.cave ?? 0 });
    }
  }

  #preStep() {
    const p = this.sim.player;
    if (!p) return;
    if (this.state === 'race') {
      if (this.autopilot) {
        p.pilot.update(DT);
        return;
      }
      this.input.read(p.controls, DT, this.touchMode && (this.opts.autoGas || this.opts.steerMode === 'arrows'), p);
      if (p.dizzy > 0) p.controls.steer *= -1; // 方向相反
      if (this.opts.assist) assist(p, this.sim.track, this.mode === 'item' ? 'normal' : this.board);
      else p.cushion = 0;
      this.stage.chase.back = this.input.lookBack;
    } else if (this.state === 'count') this.input.read((this.dummy ??= {}), DT, false);
    else if (this.state === 'select') Object.assign(p.controls, { throttle: 0, brake: 0, steer: 0, drift: false, use: 0 });
  }

  #afterStep() {
    const { sim } = this;
    // 連線時看真正的時間，不數格子：手機卡一下，燈號也跟大家一致。acc 是這一格之後還沒補完的時間
    const due = this.net?.race && !this.hold ? this.net.until() + this.acc : null;
    if (this.state === 'intro') {
      if (this.talk) return void this.#talking();
      if (this.hold) return;
      this.introT = Math.max(this.introT + (due === null ? DT : 0), LEAD - (due ?? LEAD));
      if (this.introT >= SWOOP) this.#toCount(due ?? COUNT);
    } else if (this.state === 'count') {
      this.countT = due ?? this.countT - DT;
      const n = Math.ceil(this.countT - 1e-6);
      if (n < this.lastCount && n > 0) {
        this.lastCount = n;
        this.stage.light.set(COUNT + 1 - n);
        this.sfx('beep');
        if (n === COUNT) this.hud.toast(this.touchMode ? (this.opts.steerMode === 'arrows' || this.opts.autoGas ? '第三顆紅燈亮起，再按住道具框，起步會衝' : '第三顆紅燈亮起再往前推，起步會衝') : '第三顆紅燈亮起再催油門，起步會衝');
      }
      if (this.countT <= 0) {
        this.state = 'race';
        this.root.removeAttribute('data-count');
        sim.start();
        if (due < -2) this.hud.toast('大家先出發了，快追！', true);
        this.stage.light.set(3, true);
        this.goT = 1.1;
        this.hud.message('GO', true, 0.8);
        this.sfx('go');
        this.audio?.music('race', this.sim.map.id);
        const lead = (performance.now() - this.input.pressed) / 1000;
        if (this.input.wantGo && lead < 0.75 && lead > 0) {
          sim.player.mini = 1.15;
          this.hud.toast('完美起步', true);
          this.sfx('mini');
        }
      }
    } else if (this.state === 'race') {
      const me = sim.player;
      this.rec?.sample(sim.raceT, me);
      this.#overtake();
      this.chat.tick(DT);
    }
    if (this.goT > 0 && (this.goT -= DT) <= 0) this.stage.light.set(-1);
    if (this.state === 'finish') {
      this.finT += DT;
      if (this.finT > 3.4) this.#toResult();
    }
    if (this.state === 'title' && this.current === 'title' && sim.order && sim.t > T0 + 1500) this.toTitle();
  }

  /** 卡太久補不完的，計時還是要跟大家一致。少的慢慢追，車子才不會瞬間移動 */
  #catchUp(lag, dt) {
    if (lag < 0.05) return;
    const k = lag > 2 ? lag : Math.min(lag, dt / 2);
    this.sim.raceT += k;
    this.sim.t += k;
  }

  #toCount(left) {
    this.state = 'count';
    this.root.toggleAttribute('data-count', true);
    this.countT = left;
    this.sim.t = T0 - left;
    this.stage.chase.snap(this.sim.player);
    this.tele.boot = 0;
    this.hudEl.hidden = false;
  }

  #events() {
    const { sim, stage } = this;
    this.net?.collect(sim.events);
    if (this.state === 'race') for (const e of sim.events) this.chat.event(e);
    const me = sim.player;
    const cam = stage.camera.position;
    const spray = stage.q.sprayGain;
    for (const e of sim.events) {
      const mine = e.ski === me;
      const d = e.ski ? v3.copy(e.ski.p).distanceTo(cam) : 0;
      const loud = mine ? 1 : clamp(1 - d / 70, 0, 1) ** 2 * 0.5;
      const near = clamp(1 - d / 90, 0, 1) * spray;
      const quiet = this.state === 'title' || this.state === 'select';
      const pan = mine || !e.ski ? 0 : clamp(v3.sub(cam).applyQuaternion(q4.copy(stage.camera.quaternion).invert()).x / 25, -0.9, 0.9);
      const i = sim.list.indexOf(e.ski);
      const fx = stage.fx[i];
      const say = (n, v = 1, r = 1) => !quiet && this.sfx(n, v * loud, r, pan);
      switch (e.type) {
        case 'land':
          fx?.land(e.ski, e.power, e.ski.surf[0].h, mine ? spray : near);
          if (sim.land) say('thud', 0.25 + e.power * 0.6, 0.9 + Math.random() * 0.2);
          else say(e.power > 0.55 ? 'splashBig' : 'splash', 0.35 + e.power * 0.6, 0.9 + Math.random() * 0.25);
          if (mine && !quiet) {
            stage.chase.kick(0.18 + e.power * 0.4);
            if (e.power > 0.6 && !sim.land) stage.wet = Math.min(1, stage.wet + e.power * 0.6);
            if (e.air > 0.7 && e.gain >= 1) this.hud.toast(`騰空 ${e.air.toFixed(1)} 秒，氮氣 +${Math.round(e.gain)}`);
          }
          break;
        case 'hit': {
          const p = e.ski.p;
          fx?.hit(p.x + e.dir.x * 0.5, p.y + 0.2, p.z + e.dir.z * 0.5, clamp(e.power, 0.15, 1.2), mine ? spray : near, e.other === 'rock' || e.other === 'quay');
          const n = e.other === 'buoy' || e.other === 'gate' ? 'buoy' : e.other === 'ski' ? 'clack' : 'rock';
          say(n, clamp(0.4 + e.power, 0, 1.3), 0.9 + Math.random() * 0.2);
          const involved = mine || e.otherSki === me;
          if (involved && !quiet) {
            stage.chase.kick(clamp(e.power * 0.8, 0.1, 0.9));
            stage.hitFlash = clamp(e.power * 1.2, 0, 1);
            this.#buzz(e.power > 0.5 ? 60 : 25);
          }
          break;
        }
        case 'rail': {
          if (e.ski === me || d < 60) stage.scenery.rails.flash(e.x, e.z, e.power);
          fx?.hit(e.x, e.ski.p.y + 0.2, e.z, clamp(e.power * 0.7, 0.12, 0.7), mine ? spray : near, false);
          say('buoy', 0.25 + e.power * 0.5, 0.8 + Math.random() * 0.15);
          if (mine && !quiet) {
            stage.chase.kick(0.08 + e.power * 0.3);
            this.#buzz(15);
          }
          break;
        }
        case 'driftLevel':
          if (mine) this.sfx(`lv${e.level}`, 0.7);
          break;
        case 'mini':
          say('mini', 0.5 + e.level * 0.15, 0.9 + e.level * 0.1);
          if (mine && !quiet && e.level > 1) this.hud.toast(e.level > 2 ? '滿蓄甩尾加速' : '甩尾加速', e.level > 2);
          break;
        case 'nitro':
          say('nitro', 0.8);
          if (!quiet) this.#cry(e.ski, d, pan, 0.1);
          if (mine && !quiet) {
            stage.chase.kick(0.22);
            this.#buzz(30);
          }
          break;
        case 'pickup':
          if (d < 90) fx?.pickup(e.p.x, e.p.y, e.p.z, e.ski.v);
          if (mine && !quiet) this.#collect(e.p);
          else say('pickup', 0.6, 1 + (e.p.id % 3) * 0.122);
          break;
        case 'pad':
          say('pad', 0.75);
          if (mine && !quiet) {
            stage.chase.kick(0.16);
            this.#buzz(20);
          }
          break;
        case 'spit':
        case 'boom': {
          // 魔王城堡：離得越近越大聲。火球一直在炸，鏡頭只有炸在車子旁邊才輕輕動一下，不然整段路都在抖
          const o = e.b ?? e;
          const d = v3.set(o.x, o.y, o.z).distanceTo(cam);
          const l = clamp(1 - d / (e.type === 'spit' ? 130 : 75), 0, 1);
          if (quiet || l <= 0) break;
          this.sfx(e.type, { spit: 0.42, boom: 0.9 }[e.type] * l ** 1.5, 0.92 + Math.random() * 0.16);
          if (e.type === 'boom') stage.chase.kick(0.24 * clamp(1 - d / 15, 0, 1));
          break;
        }
        case 'tumble':
          if (e.why === 'fire' && mine && !quiet) {
            this.cried?.delete(me);
            this.#cry(me, 0, 0);
            stage.chase.kick(0.6);
            this.#buzz(90);
          }
          break;
        case 'bounce':
          say('bounce', 0.8, 0.95 + Math.random() * 0.1);
          break;
        case 'box':
          if (d < 90) fx?.pickup(e.p.x, e.p.y, e.p.z, e.ski.v);
          if (mine) this.sfx('roll', 0.6);
          break;
        case 'got':
          if (mine) this.sfx('got', 0.7);
          break;
        case 'can':
          if (mine && !quiet) {
            this.sfx('got', 0.7);
            this.#buzz(25);
            if (!this.canTip) this.hud.toast(this.touchMode ? `得到一個氮氣，點${this.opts.hand === 'left' ? '左' : '右'}下角的氮氣就加速` : '得到一個氮氣，按 Q 或 E 就加速');
            this.canTip = true;
          }
          break;
        case 'use':
          if (!quiet) {
            // 每種道具有自己的聲音，遠一點也聽得到；叫聲緊接在後面
            this.sfx(`u_${e.id}`, mine ? 0.85 : 0.75 * clamp(1 - d / 105, 0, 1) ** 1.4, 1, pan);
            this.#cry(e.ski, d, pan, 0.16);
          }
          if (sim.items && e.id === 'shield') stage.items?.shock(e.ski.p.x, e.ski.p.y, e.ski.p.z, 'shield', 5);
          if (sim.items && !mine) stage.items?.badge(i, e.id);
          if (mine && !quiet) {
            if (e.id !== 'snack') stage.chase.kick(e.id === 'onigiri' ? 0.4 : 0.16);
            this.#buzz(20);
            if (sim.items) this.hud.used(this.icons[ICON_OF[e.id]], ITEMS[e.id].name, e.to.length ? `${ITEMS[e.id].name}瞄準${e.to.length > 1 ? `${e.to.length}台` : e.to[0].char.name}` : '');
          }
          break;
        case 'cast': // 前搖結束，正式生效
          say({ bubble: 'shoot', magnet: 'magnet', flip: 'flip', cloud: 'freeze', onigiri: 'grow' }[e.kind], 0.9);
          stage.items?.shock(e.ski.p.x, e.ski.p.y, e.ski.p.z, e.kind, 5);
          if (mine && !quiet) stage.chase.kick(e.kind === 'onigiri' ? 0.4 : 0.2);
          break;
        case 'lock':
          say('magnet', 0.7);
          break;
        case 'struck': {
          const p = e.ski.p;
          stage.items?.shock(p.x, p.y, p.z, e.kind, 5.5);
          if (d < 90 && !SOFT.includes(e.kind)) {
            fx?.pickup(p.x, p.y + 0.4, p.z, e.ski.v);
            fx?.hit(p.x, p.y + 0.4, p.z, 0.9, mine ? spray : near, true);
          }
          if (!mine) stage.items?.badge(i, BY[e.kind], true);
          if (!quiet) this.#feed(e);
          say({ bubble: 'trap', cloud: 'freeze', flip: 'flip', magnet: 'magnet' }[e.kind] ?? 'slip', 0.9);
          if (mine && !quiet) {
            this.cried?.delete(me);
            this.#cry(me, 0, 0);
            stage.chase.kick(SOFT.includes(e.kind) ? 0.22 : 0.45);
            this.#buzz(70);
            const by = e.by && e.by !== me ? e.by.char : null;
            const [a, b] = OUCH[e.kind];
            this.hud.ouch(e.kind, this.icons[ICON_OF[BY[e.kind]]], by && this.faces[by.id], by ? a + by.name + b : `踩到自己的${KIND[e.kind]}了`, e.last);
          } else if (e.by === me && !quiet) this.#landed(e, i);
          break;
        }
        case 'block':
          stage.items?.pop(e.ski.p.x, e.ski.p.y + 0.3, e.ski.p.z, 1.8, 34);
          stage.items?.shock(e.ski.p.x, e.ski.p.y, e.ski.p.z, 'shield', 6);
          say('pop', 1, 0.8);
          if (mine && !quiet) this.hud.toast(`泡泡盾擋下${KIND[e.kind]}！`, true);
          else if (e.by === me && !quiet) this.hud.toast(`被${e.ski.char.name}的泡泡盾擋住了`);
          break;
        case 'wake':
          if (e.ski.outKind === 'bubble') {
            say('putdown', 0.9);
          } else if (e.ski.outKind === 'snow') {
            stage.items?.pop(e.ski.p.x, e.ski.p.y + 0.9, e.ski.p.z, 1.5, 54, 'ice');
            say('thaw', 1);
          }
          break;
        case 'miss': {
          stage.items?.leave(e.x, e.y + 2.3, e.z);
          const l = clamp(1 - v3.set(e.x, e.y, e.z).distanceTo(cam) / 70, 0, 1) ** 2;
          if (!quiet) this.sfx('zip', 0.7 * l);
          break;
        }
        case 'squash':
          say('toy', 0.8, 0.7);
          break;
        case 'respawn':
          say('respawn', 0.8);
          if (mine && !quiet) {
            stage.chase.snap(me);
            const why = { off: '離開太遠', flip: '翻車了', stuck: '卡住了', beach: sim.land ? '掉下去了' : '擱淺了' }[e.why];
            if (why) this.hud.toast(`${why}，送回賽道`);
          }
          break;
        case 'lap':
          if (mine && this.state === 'race') {
            const last = e.lap === sim.laps - 1;
            const best = e.time <= Math.min(...e.ski.lapTimes, this.pb);
            this.hud.message(last ? '最後一圈' : `${fmt(e.time)}`, !last, 1.4);
            if (last) {
              this.hud.toast(`單圈 ${fmt(e.time)}`, best);
              this.audio?.music('final', this.sim.map.id);
            }
            this.sfx(last ? 'final' : 'lap');
          }
          break;
        case 'finish':
          if (mine) this.#finish();
          break;
      }
    }
    sim.events.length = 0;
  }

  /** 打中別人：右邊跳出小視窗，拍牠中招的樣子。同一招打中好幾台就算在一起 */
  #landed(e, i) {
    const now = this.sim.t;
    const icon = this.icons[ICON_OF[BY[e.kind]]];
    const L = this.lastHit;
    if (L && L.kind === e.kind && now - L.t < 0.3) L.n++;
    else {
      this.lastHit = { kind: e.kind, t: now, n: 1, name: e.ski.char.name };
      this.sfx('lv3', 0.8);
      this.#buzz(40);
      this.stage.spot(i, clamp(e.last + 0.4, 1.9, 3));
    }
    const { n, name } = this.lastHit;
    this.hud.landed(icon, n > 1 ? `命中${n}台！` : `命中${name}！`);
  }

  /** 衝刺、放道具時叫一聲。同一隻一秒多內只叫一次，才不會變成鬼打牆 */
  #cry(ski, d, pan, wait = 0) {
    const now = this.sim.t;
    if (now - (this.cried?.get(ski) ?? -9) < 1.3) return;
    this.cried?.set(ski, now);
    this.stage.views[this.sim.list.indexOf(ski)]?.animal.emote('open', 0.45);
    const mine = ski === this.sim.player;
    this.audio?.cry(ski.char.id, mine ? 0.85 : 0.62 * clamp(1 - d / 80, 0, 1) ** 1.5, pan, wait);
  }

  /** 比賽途中有動物說話了 */
  #chat(ski, text) {
    const { char } = ski;
    this.hud.chat(this.faces[char.id], char.color, text, clamp(1.5 + text.length * 0.11, 2.2, 3.2));
    const v = this.stage.views[this.sim.list.indexOf(ski)];
    v?.animal.emote('open', 0.6);
    if (v) v.animal.sq.v += 1.2;
    if (this.sim.t - (this.cried?.get(ski) ?? -9) < 1.3) return;
    this.cried?.set(ski, this.sim.t);
    this.audio?.cry(char.id, ski === this.sim.player ? 0.6 : 0.42, 0, 0);
  }

  /** 誰打中了誰 */
  #feed(e) {
    const { player } = this.sim;
    this.hud.feed(e.by && e.by !== e.ski ? this.faces[e.by.char.id] : '', this.icons[ICON_OF[BY[e.kind]]], this.faces[e.ski.char.id], e.by === player || e.ski === player);
  }

  /** 大怪物和喪屍的動靜：腳步、心跳、吼一聲、絆倒、哀一聲。標題和選角畫面安靜 */
  #monster(cue, power, mine, at) {
    if (!mine || this.state !== 'race') return;
    const cam = this.stage.camera;
    const pan = at ? clamp(v3.set(at.x, at.y, at.z).sub(cam.position).applyQuaternion(q4.copy(cam.quaternion).invert()).x / 16, -0.8, 0.8) : 0;
    if (cue === 'step') {
      this.sfx('stomp', 0.9 * power ** 1.5, 0.92 + Math.random() * 0.14, pan);
      if (power > 0.55) this.#buzz(12);
    } else if (cue === 'beat') {
      this.sfx('beat', 0.35 + 0.5 * power, 0.96 + 0.1 * power);
      this.pulse = 1;
    } else if (cue === 'roar') {
      const first = this.warned !== this.sim.list; // 一場會追上來二十幾次，第一次叫最大聲
      this.sfx('roar', first ? 0.95 : 0.66, 0.9 + Math.random() * 0.18, pan);
      this.#buzz(70);
      if (first) this.hud.toast('牠追上來了，抓穩方向盤！', true);
      this.warned = this.sim.list;
      if (first || Math.random() < 0.4) this.chat.monster('roar');
    } else if (cue === 'slam') {
      this.sfx('slam', 0.78 * power, 0.94 + Math.random() * 0.12, pan * 0.6);
      this.#buzz([200, 60, 120, 270, 160, 540, 130]);
      if (Math.random() < 0.45) this.chat.monster('slam');
    } else if (cue === 'fall') {
      this.sfx('oops', 0.8, 1, pan);
      this.chat.monster('fall');
    } else if (cue === 'moan') {
      this.sfx('moan', 0.75 * power, 0.82 + Math.random() * 0.34, pan);
      if (Math.random() < 0.12) this.chat.monster('grab');
    }
  }

  /** 怪物靠近時畫面四周慢慢暗下來，跟著心跳輕輕起伏 */
  #gloom(dt) {
    const d = this.state === 'race' ? (this.stage.dread ?? 0) : 0;
    this.pulse = (this.pulse ?? 0) * Math.exp(-dt * 4.5);
    const v = Math.round((d * 0.86 + 0.12 * this.pulse * d) * 50) / 50;
    if (v === this.gloomV) return;
    this.gloomV = v;
    this.el.gloom.style.opacity = v;
  }

  #buzz(ms) {
    if (!this.touchMode || this.muted) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* 某些內嵌環境不允許震動 */
    }
  }

  /** 吃到補給：光點飛進氮氣格，連著吃到音就越高 */
  #collect(p) {
    const { stage, sim, tele } = this;
    if (sim.items) {
      this.sfx('munch', 0.7);
      return;
    }
    this.chain = sim.raceT - this.lastPick < 10 ? this.chain + 1 : 0;
    this.lastPick = sim.raceT;
    const up = 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, this.chain)] / 12);
    const n = p.lift ? 34 : 16;
    this.sfx('pickup', 0.6, up);
    const at = stage.toScreen(p.x, p.y, p.z) ?? { x: 0.5, y: 0.6 };
    tele.hold += n;
    this.hud.orb(clamp(at.x, 0.08, 0.92), clamp(at.y, 0.15, 0.85), n, () => {
      tele.hold = Math.max(0, tele.hold - n);
      this.sfx('tick', 0.55, up * 1.5);
    });
  }

  /** 超車：報出剛超過誰。同一段時間內互相超來超去只報一次 */
  #overtake() {
    const { sim } = this;
    const me = sim.player;
    const was = this.wasRank;
    this.wasRank = me.rank;
    if (this.trial || !was || me.rank >= was || sim.raceT < 4 || sim.raceT - (this.passT ?? -9) < 2.5) return;
    this.passT = sim.raceT;
    this.hud.toast(`${me.rank === 1 ? '搶下第一，' : ''}超越${sim.order[me.rank]?.char.name ?? ''}`, me.rank === 1);
    this.sfx(me.rank === 1 ? 'lv3' : 'lv2', 0.6);
  }

  #finish() {
    const p = this.sim.player;
    this.state = 'finish';
    this.finT = 0;
    this.place = this.sim.finishOrder.indexOf(p) + 1;
    this.past = this.place === 1 ? 'won' : 'lost'; // 再賽一次時，對手會拿這場來講
    this.scored = false;
    this.hud.message(this.trial ? '完賽' : ORD[this.place], false, 2.6);
    if (this.place === 1 && !this.trial) {
      // 冠軍：配樂先停下來，放一段短短的得獎音樂和拉炮
      this.audio?.music(null);
      this.sfx('champ');
      this.stage.party(this.sim.list.indexOf(p), this.stage.chase.yaw + Math.PI);
    } else this.sfx('win');
    setTimeout(() => this.sfx(`v_${p.char.id}`, 0.9), 700);
    this.stage.scenery.cheer.value = 2.4;
    this.show(null);
    this.finCam = { t: 0, h: this.stage.chase.yaw, side: (this.sim.player.near.off ?? 0) < 0 ? -1 : 1 }; // 從離護欄比較遠的那一側繞
    this.newRec = this.net ? 0 : this.store.placing(this.boardKey, p.finishTime);
    const { ghosts } = this.store.data;
    const id = this.sim.map.id;
    if (this.rec && !(p.finishTime >= this.store.ghost(id)?.t)) {
      ghosts[id] = { t: p.finishTime, c: p.char.id, data: this.rec.encode(), r: revOf(id) };
      this.store.save();
      this.ghostSaved = true;
    } else this.ghostSaved = false;
  }

  #toResult() {
    const p = this.sim.player;
    this.state = 'result';
    this.audio?.music('result', this.sim.map.id);
    this.el.resPlace.textContent = this.trial ? '計時賽' : ORD[this.place];
    this.el.resTime.textContent = fmt(p.finishTime);
    const best = Math.min(...p.lapTimes);
    this.el.resNote.textContent = this.trial
      ? this.ghostSaved
        ? '這趟已存成幻影，下次計時賽會陪你一起跑。'
        : `幻影紀錄 ${fmt(this.store.ghost(this.sim.map.id).t)}，還差 ${(p.finishTime - this.store.ghost(this.sim.map.id).t).toFixed(2)} 秒。`
      : this.net
        ? `${this.sim.map.name}，${this.sim.list.filter((s) => s.human).length} 個人連線`
        : `${this.sim.map.name}，對手強度：${LEVEL_NAME[this.store.data.level]}`;
    this.el.entry.hidden = !this.newRec;
    if (this.newRec) {
      this.el.entryLab.textContent = `${this.sim.map.name}${LEVEL_NAME[this.board]}排行榜第 ${this.newRec} 名，留個名字吧`;
      this.el.entry.querySelector('input').value = this.store.data.name || p.char.name;
    }
    const st = p.lapTimes.map((t, i) => [`第 ${i + 1} 圈`, fmt(t) + (t === best ? ' ★' : '')]);
    st.push(['最高時速', `${Math.round(p.topSpeed * 3.6)} km/h`], ['甩尾', `${p.driftTotal.toFixed(1)} 秒`], ['最長騰空', `${p.airBest.toFixed(1)} 秒`], this.mode === 'item' ? ['命中／中招', `${p.landed}／${p.struck} 次`] : ['碰撞', `${p.hits} 次`]);
    this.el.resStats.innerHTML = st.map(([a, b], i) => `<dt style="--i:${i}">${a}</dt><dd style="--i:${i}">${b}</dd>`).join('');
    // 一項一項亮出來，音越來越高
    this.el.resStats.classList.add('roll');
    st.forEach((_, i) => setTimeout(() => this.state === 'result' && this.sfx('tick', 0.4, 1 + i * 0.07), 350 + i * 110));
    this.resKey = '';
    this.#resultTable();
    this.show('result');
  }

  #li(rank, char, name, t, lap, me, tag) {
    const li = document.createElement('li');
    if (me) li.className = 'me';
    const b = document.createElement('b');
    b.textContent = rank;
    const i = new Image();
    i.src = this.faces[char];
    i.alt = '';
    const n = document.createElement('span');
    n.textContent = name;
    if (tag) {
      const s = document.createElement('small');
      s.textContent = tag;
      n.append(s);
    }
    const tt = document.createElement('span');
    tt.className = 't';
    tt.textContent = t;
    const l = document.createElement('span');
    l.className = 'l';
    l.textContent = lap;
    li.append(b, i, n, tt, l);
    return li;
  }

  #resultTable() {
    const { sim } = this;
    if (this.trial) {
      const l = this.store.board(this.boardKey).slice(0, 6);
      const k = JSON.stringify(l);
      if (k === this.resKey) return;
      this.resKey = k;
      this.el.resList.replaceChildren(...l.map((r, i) => this.#li(i + 1, r.c, r.n, fmt(r.t), '', r.me, r.me ? '' : '對手')));
      return;
    }
    const k = sim.order.map((s) => s.index + (s.gone ? 'g' : s.finished ? 'f' : '')).join();
    if (k === this.resKey) return;
    this.resKey = k;
    if (this.net) this.el.resPlace.textContent = ORD[sim.finishOrder.indexOf(sim.player) + 1]; // 別人的時間可能晚一點才傳到
    const t0 = sim.finishOrder[0]?.finishTime ?? 0;
    this.el.resList.replaceChildren(
      ...sim.order.map((s, i) => this.#li(i + 1, s.char.id, s.char.name, s.gone ? '離開了' : s.finished ? (i ? `+${(s.finishTime - t0).toFixed(2)}` : fmt(s.finishTime)) : '還在跑', '', s === sim.player, s === sim.player ? '你' : '')),
    );
  }

  #submitScore() {
    if (this.scored) return;
    const p = this.sim.player;
    const inp = this.el.entry.querySelector('input');
    const n = inp.value.trim().slice(0, 8) || p.char.name;
    inp.blur();
    this.store.data.name = n;
    this.store.add(this.boardKey, { n, t: +p.finishTime.toFixed(3), lap: +Math.min(...p.lapTimes).toFixed(3), c: p.char.id, d: Date.now() });
    this.scored = true;
    this.el.entry.hidden = true;
    this.el.resNote.textContent = this.store.volatile ? '已登錄，但這個瀏覽器不讓網頁存檔，關掉分頁後紀錄會消失。' : `已登錄${this.sim.map.name}${LEVEL_NAME[this.board]}排行榜第 ${this.newRec} 名。`;
    this.sfx('lap');
    if (this.trial) this.#resultTable();
  }

  #renderBoard() {
    const k = BOARDS.includes(this.boardTab) ? this.boardTab : 'normal';
    const l = this.store.board(`${this.boardMap ?? this.sim.map.id}.${k}`);
    this.el.boardList.replaceChildren(...l.map((r, i) => this.#li(i + 1, r.c, r.n, fmt(r.t), fmt(r.lap), r.me, r.me ? '' : '對手')));
    const mine = l.filter((r) => r.me).length;
    this.el.boardNote.textContent = `三圈總時間，右側是最佳單圈。${mine ? '黃底是你的紀錄，存在這台裝置上。' : '目前都是對手的紀錄，跑贏任一個就能上榜。'}`;
  }

  async #share() {
    const p = this.sim.player;
    const s = `${this.sim.map.name}${{ race: '競速賽', item: '道具賽', trial: '計時賽' }[this.mode]}`;
    const text = `${p.char.name}開著${p.char.car}，在《ZOOM》${s}跑出 ${fmt(p.finishTime)}${this.trial ? '' : `，拿下${ORD[this.place]}`}！`;
    try {
      if (this.touchMode && navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        this.el.resNote.textContent = '成績已複製，貼給朋友下戰帖吧。';
      }
    } catch (e) {
      if (e?.name !== 'AbortError') this.el.resNote.textContent = text;
    }
  }

  /* ------------------------------------------------------------ 每幀畫面 */
  #view(dt, alpha, steps) {
    const { stage, sim } = this;
    const me = sim.player;
    let focus = null;
    if (['count', 'race'].includes(this.state)) focus = me;
    stage.center = me;
    if (dt > 0 && me && ['count', 'race', 'finish'].includes(this.state)) this.tele.update(sim, me, dt, this.state !== 'count', this.input.wantGo);
    stage.update(dt, alpha, focus, steps);
    const cam = stage.chase;
    if (this.state === 'title') this.#cinema(dt);
    else if (this.state === 'select') {
      this.selT += dt;
      const p = stage.views[0].root.position;
      cam.orbit(v3.set(p.x, sim.land ? p.y - 0.1 : p.y * 0.4, p.z), 0.62 + Math.atan2(me.fwd.x, me.fwd.z) + Math.sin(this.selT * 0.32) * 0.62, 5.4, 1.35, 0.72, 38, stage.camera.aspect > 1.95 ? 1.75 : 1.15, 0);
    } else if (this.talk) this.#closeUp();
    else if (this.state === 'intro') {
      const u = clamp(this.introT / SWOOP, 0, 1);
      const e = u * u * (3 - 2 * u);
      const p = stage.views[sim.list.indexOf(me)].root.position;
      const a = Math.atan2(me.fwd.x, me.fwd.z);
      cam.film(p, me.s, a + lerp(0.5, Math.PI - 0.12, e), lerp(11, 6.6, e), lerp(1.3, 2.5, e), lerp(0.6, 1.1, e), lerp(44, 56, e), 0, dt);
    } else if (this.state === 'finish' || this.state === 'result') {
      const p = stage.views[sim.list.indexOf(me)].root.position;
      // 從車尾繞到車頭，停在正面輕輕擺動，看得到臉
      const c = this.finCam;
      c.t += dt;
      c.h += wrapAngle(Math.atan2(me.fwd.x, me.fwd.z) - c.h) * (1 - Math.exp(-dt * 2.2));
      const ang = c.h + c.side * (lerp(Math.PI - 0.15, 0.42, smooth(0, 3.4, c.t)) + 0.22 * Math.sin(Math.max(0, c.t - 3.4) * 0.45));
      const res = this.state === 'result';
      this.resShift = lerp(this.resShift ?? 0, res ? 1 : 0, 1 - Math.exp(-dt * 2));
      const wide = stage.camera.aspect > 1.95; // 手機橫拿：面板比較寬，車子退遠、往左靠
      cam.film(p, me.s, ang, lerp(7, wide ? 10 : 7.4, this.resShift), 2.1, 1.0, 46, this.resShift * (wide ? 6.9 : 2.9), dt);
      if (res) this.#resultTable();
    }
    if (['count', 'race', 'finish'].includes(this.state)) {
      let gp = null;
      if (this.ghost && this.state !== 'count') {
        const g = stage.ghostView;
        const on = this.ghost.at(sim.raceT, v3, q4);
        g.root.visible = on && v3.distanceTo(me.p) > 2.2;
        if (on) {
          g.setPose(v3, q4);
          g.animate({ steer: 0, drift: 0, speed: 28, nitro: 0, air: false, vy: 0, stun: 0 }, dt, stage.t);
          gp = v3;
        }
      }
      if (dt > 0) this.hud.update(sim, me, dt, gp, this.tele);
      const pip = this.state === 'race' && !!stage.pip?.on;
      const box = this.hud.pip(pip); // 不演的時候連畫框一起收
      stage.pipBox = pip ? box : null;
      this.#items(me);
      if (this.state === 'race') this.#landmark(me);
    }
  }

  #landmark(me) {
    const { map, track, whirls } = this.sim;
    // 每場第一個漩渦先提醒，不讓人莫名其妙被捲進去
    if (whirls.length && this.whirlTip !== this.sim.list && me.lap === 0) {
      const d = whirls[0].s - me.s;
      if (d > 20 && d < 95) {
        this.whirlTip = this.sim.list;
        this.hud.toast('前面有漩渦，繞開它！', true);
      }
    }
    const i = map.landmarks
      ? map.landmarks.findIndex((l) => (l.x - me.p.x) ** 2 + (l.z - me.p.z) ** 2 < l.r * l.r)
      : map.marks.findIndex((l) => ((me.s - l.at * track.length + track.length) % track.length) < 26);
    if (i >= 0 && i !== this.landIn && this.sim.raceT > 1.5) this.hud.land((map.landmarks ?? map.marks)[i].name);
    if (i >= 0) this.landIn = i;
  }

  /** 道具欄與「有人瞄準你」的警告 */
  #items(me) {
    const it = this.sim.items;
    const view = [0, 1].map((i) => {
      const x = this.sim.store.at(me, i);
      return x ? { icon: this.icons[ICON_OF[x.id]], name: ITEMS[x.id].name, wait: x.wait > 0 } : null;
    });
    this.hud.items(view, Object.values(this.icons), this.sim.t);
    if (!it) return;
    this.hud.effects(ACTIVE.filter(([, k]) => me[k] > 0.05 && !(k === 'slick' && me.out > 0)).map(([id, k, T, bad]) => ({ id, icon: this.icons[ICON_OF[id]], k: me[k] / T, bad: !!bad })));
    const T = it.threat(me);
    if (!T || T.t > 3) {
      this.hud.guard(-1);
      return void this.hud.alert('');
    }
    const { t } = T;
    const on = me.shield > 0;
    const at = on ? -1 : (me.items.find((x) => x.id === 'shield' && !(x.wait > 0))?.slot ?? -1); // 盾在第幾格
    const tell = on ? '泡泡盾會擋掉' : at < 0 ? AIMED[T.kind] : this.touchMode ? '快點泡泡盾！' : `按 ${'QE'[at]} 開盾！`;
    this.hud.alert(this.icons[ICON_OF[BY[T.kind]]], this.faces[T.by.char.id], tell, t / T.T, on || at >= 0);
    this.hud.guard(at);
    if (this.sim.t - (this.beepT ?? 0) > clamp(t * 0.22, 0.09, 0.4)) {
      this.beepT = this.sim.t;
      this.sfx('warn', 0.5);
    }
  }

  /** 地圖卡片：照片、賽道輪廓、長度、自己的最佳成績 */
  #buildMaps() {
    this.el.maps.replaceChildren(
      ...MAPS.map((m) => {
        const tr = this.#simOf(m.id).track;
        const n = 120;
        const p = Array.from({ length: n }, (_, i) => tr.at((i / n) * tr.length, 0, {}));
        const [x0, x1] = [Math.min(...p.map((a) => a.x)), Math.max(...p.map((a) => a.x))];
        const [z0, z1] = [Math.min(...p.map((a) => a.z)), Math.max(...p.map((a) => a.z))];
        const k = 88 / Math.max(x1 - x0, z1 - z0);
        const d = `M${p.map((a) => `${(50 + (a.x - (x0 + x1) / 2) * k).toFixed(1)} ${(50 + (a.z - (z0 + z1) / 2) * k).toFixed(1)}`).join('L')}Z`;
        const best = this.store.bestOf(m.id);
        const b = document.createElement('button');
        b.className = 'mapcard';
        b.dataset.map = m.id;
        b.toggleAttribute('data-last', m.id === this.store.data.map);
        b.innerHTML = `<img src="${THUMBS[m.id]}" alt=""><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${d}"/><path d="${d}"/></svg><p><b>${m.name}</b><em>${Number.isFinite(best) ? fmt(best) : `${(tr.length / 1000).toFixed(1)} 公里`}</em></p>`;
        return b;
      }),
      // 湊滿四欄：還沒蓋好的那一格
      ...Array.from({ length: (4 - (MAPS.length % 4)) % 4 }, () => Object.assign(document.createElement('div'), { className: 'mapcard soon', innerHTML: '<b>施工中</b>' })),
    );
  }

  /** 標題背景：在幾種航拍角度間切換 */
  #cinema(dt) {
    const { stage, sim } = this;
    const c = this.cine;
    c.t += dt;
    const order = sim.order ?? sim.list;
    const who = (k) => order[[0, 2, 1, 3][k % 4]];
    if (c.t > 8.5 || !sim.list.includes(c.who)) {
      // 換鏡頭之前先看接下來這段路：挑一個一路都拍得到車的，才不會一直切來切去
      const k = c.t > 8.5 ? c.k + 1 : c.k;
      const fit = [0, 1, 2, 3].map((i) => {
        const s = who(k + i);
        const [a, d, h] = SHOTS[(k + i) % 4];
        return stage.chase.scout(s.s, a, d, h, 0.9, s.speed * 8.5) - i * 0.04;
      });
      c.k = k + fit.indexOf(Math.max(...fit));
      c.t = 0;
      c.y = c.h = undefined;
      c.who = who(c.k); // 名次換了也繼續拍同一台
    }
    const s = (stage.center = c.who);
    const p = stage.views[sim.list.indexOf(s)].root.position;
    const cut = c.y === undefined;
    c.y = lerp(c.y ?? p.y, p.y, 1 - Math.exp(-dt * 2.5));
    const head = Math.atan2(s.v.x, s.v.z);
    c.h ??= head;
    c.h += wrapAngle(head - c.h) * (1 - Math.exp(-dt * 1.6));
    const [a, d, h, f] = SHOTS[c.k % 4];
    const seen = stage.chase.film(v3.set(p.x, c.y, p.z), s.s, c.h + a + c.t * 0.035, d, h, 0.9, f, -2.1, cut ? 1e9 : dt);
    // 好一陣子看不到車（掉下斷崖、被坡頂擋住）：換拍別台
    c.lost = seen ? 0 : (c.lost ?? 0) + dt;
    if (c.lost > 0.9 && c.t > 2.5) c.t = 9;
  }
}
