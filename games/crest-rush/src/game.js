// 遊戲流程：標題 → 選角 → 進場運鏡 → 倒數 → 比賽 → 衝線 → 結算
import * as THREE from 'three';
import { RaceSim, DT, LAPS } from './sim/race.js';
import { CHARS, charById } from './sim/chars.js';
import { LANDMARKS, clamp, lerp, wrapAngle } from './sim/world.js';
import { assist } from './sim/assist.js';
import { fixSlider, layout, lockLandscape } from './ui/frame.js';
import { SkiView } from './view/skis.js';
import { Stage } from './view/stage.js';
import { guessTier } from './view/quality.js';
import { MARKUP } from './ui/markup.js';
import { Hud } from './ui/hud.js';
import { Input } from './ui/input.js';
import { GameAudio } from './audio/audio.js';
import { Store, fmt, BOARDS } from './store.js';
import { Telemetry } from './ui/telemetry.js';
import { GhostRecorder, GhostPlayer } from './ghost.js';
import { createFireworksBloomEffect } from './vendor/00gamedevs/fireworksBloom.js';

const T0 = 40; // 比賽開始時的海浪時刻固定，幻影與紀錄才公平
const COUNT = 3;
const ORD = ['', '第 1 名', '第 2 名', '第 3 名', '第 4 名', '第 5 名', '第 6 名'];
const LEVEL_NAME = { easy: '輕鬆', normal: '標準', hard: '硬派', trial: '計時賽' };
const v3 = new THREE.Vector3();
const q4 = new THREE.Quaternion();

export class Game {
  constructor(R, canvas, root) {
    this.R = R;
    this.root = root;
    root.innerHTML = MARKUP;
    this.el = Object.fromEntries([...root.querySelectorAll('[data-id]')].map((e) => [e.dataset.id, e]));
    this.screens = Object.fromEntries([...root.querySelectorAll('[data-screen]')].map((e) => [e.dataset.screen, e]));
    this.hudEl = root.querySelector('.hud');
    this.touchEl = root.querySelector('.touch');
    this.store = new Store();
    this.sim = new RaceSim(R, 1);
    this.sim.t = T0;
    this.hud = new Hud(root, this.el);
    this.tele = new Telemetry();
    this.input = new Input(root, (a) => this.action(a));
    this.state = 'boot';
    this.paused = false;
    this.acc = 0;
    this.stack = [];
    this.trial = false;
    this.cine = { t: 0, k: 0 };
    this.debug = false;
    this.makeStage(canvas);
    this.#wire();
    this.applyOpts();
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
    this.stage = new Stage(canvas, this.sim, { tier, time: this.store.data.time });
    this.autoQ = o === 'auto';
    canvas.addEventListener('webglcontextlost', (e) => {
      if (this.stage.canvas !== canvas) return;
      e.preventDefault();
      if (!this.lost) this.before = this.current;
      this.lost = true;
      this.show('lost');
      setTimeout(() => this.#recover(), 600);
    });
    this.faces = this.stage.portraits(CHARS);
    if (tier > 0) this.#fireworks();
    if (this.font) this.stage.setFont(this.font, this.fontNum);
  }

  #fireworks() {
    try {
      const fx = createFireworksBloomEffect(
        { id: 'fireworks-bloom', lifecycle: { start: 0.55, end: 0.65 } },
        { color: '#ffd36b', colorB: '#ff5a3a', colorC: '#7df3ff', colorD: '#ff8ec0', fireworkCount: this.stage.tier > 1 ? 22 : 12, size: 9, glowIntensity: 1, density: this.stage.tier > 1 ? 0.8 : 0.5, speed: 0.7 },
      );
      fx.group.visible = false;
      this.stage.scene.add(fx.group);
      this.fw = fx;
    } catch (e) {
      console.warn('煙火特效沒有啟用', e);
      this.fw = null;
    }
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
    this.fw = null;
    try {
      old.dispose();
    } catch {
      /* 已遺失的 context 不必再清 */
    }
    this.lost = false;
    this.makeStage(c, force);
    this.stage.setRiders(this.sim.list.map((s) => s.char), this.font ?? 'sans-serif', this.sim.list.indexOf(this.sim.player));
    if (this.ghost) this.stage.setGhost(charById(this.store.data.ghost.c));
    if (this.sim.player) this.stage.chase.snap(this.sim.player);
    this.#buildRiders();
  }

  /* ------------------------------------------------------------ 介面 */
  #wire() {
    this.root.addEventListener('pointerdown', (e) => {
      this.audio?.unlock();
      this.setTouch(e.pointerType !== 'mouse');
    }, true);
    addEventListener('keydown', (e) => {
      this.audio?.unlock();
      if (!(e.target instanceof HTMLInputElement)) this.setTouch(false);
      this.#menuKeys(e);
    });
    // 空白鍵在 keyup 才觸發按鈕，兩邊都要攔
    addEventListener('keyup', (e) => this.#testKeys(e, false) && e.preventDefault());
    this.root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const seg = b.closest('[data-seg]');
      if (seg) {
        this.sfx('tick');
        this.#segPick(seg.dataset.seg, b.dataset.v);
      } else if (b.dataset.act) this.action(b.dataset.act);
      else if (b.dataset.char) this.pickChar(b.dataset.char);
    });
    for (const r of this.root.querySelectorAll('[data-opt]')) fixSlider(r);
    for (const r of this.root.querySelectorAll('[data-opt]'))
      r.addEventListener('input', () => {
        this.opts[r.dataset.opt] = r.value / 100;
        r.style.setProperty('--v', `${r.value}%`);
        this.applyOpts();
        this.store.save();
      });
    this.el.entry.addEventListener('submit', (e) => {
      e.preventDefault();
      this.#submitScore();
    });
    const fit = () => layout(this.root.parentElement) && this.stage.resize();
    addEventListener('resize', fit);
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
    else if (a === 'ok') s.contains(document.activeElement) ? document.activeElement.click() : s.querySelector('.btn.main,.btn')?.click();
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
    this.el.whoName.textContent = c.name;
    this.el.whoNote.textContent = c.note;
    const pc = (v, a, b) => `${Math.round(clamp((v - a) / (b - a), 0.18, 1) * 100)}%`;
    this.el.bars.innerHTML = [['極速', pc(c.stats.speed, 0.984, 1.013)], ['過彎', pc(c.stats.turn, 0.95, 1.06)], ['氮氣', pc(c.stats.nitro, 0.975, 1.045)]].map(([n, v]) => `<div>${n}<i style="--v:${v}"></i></div>`).join('');
    const o = d.opts;
    const val = { level: d.level, time: d.time, quality: o.quality, assist: o.assist ? 'on' : 'off', autoGas: o.autoGas || o.steerMode === 'arrows' ? 'on' : 'off', far: o.far ? 'on' : 'off', view: String(o.view), steerMode: o.steerMode, boardTab: this.boardTab ?? d.level, deckTab: this.deckTab ?? 'how', device: this.device ?? 'touch' };
    for (const e of this.root.querySelectorAll('[data-tab]')) e.hidden = e.dataset.tab !== val.deckTab;
    for (const e of this.root.querySelectorAll('[data-dev]')) e.hidden = e.dataset.dev !== val.device;
    for (const s of this.root.querySelectorAll('[data-seg]')) for (const b of s.children) {
      b.setAttribute('role', /Tab$/.test(s.dataset.seg) ? 'tab' : 'radio');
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
    if (seg === 'level') d.level = v;
    else if (seg === 'time') {
      d.time = v;
      this.stage.setTime(v);
    } else if (seg === 'boardTab') {
      this.boardTab = v;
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
    } else if (seg === 'view') this.setView(+v);
    else if (seg === 'steerMode') o.steerMode = v;
    this.store.save();
    this.applyOpts();
    this.#syncSelect();
  }

  applyOpts() {
    this.audio?.apply({ sfx: this.muted ? 0 : this.opts.sfx, music: this.muted ? 0 : this.opts.music });
    this.root.dataset.steer = this.opts.steerMode;
  }

  setTouch(on) {
    if (this.touchMode === on) return;
    this.touchMode = on;
    this.root.toggleAttribute('data-touch', on);
    if (this.stage) this.stage.chase.lift = on;
    this.touchEl.hidden = !(on && ['race', 'count', 'intro'].includes(this.state) && !this.paused);
  }

  show(name) {
    for (const [k, s] of Object.entries(this.screens)) s.hidden = k !== name;
    this.current = name;
    const dim = ['board', 'settings', 'pause', 'lost'].includes(name);
    this.root.toggleAttribute('data-dim', dim);
    const live = ['intro', 'count', 'race', 'finish'].includes(this.state);
    this.hudEl.hidden = !(live && this.state !== 'intro') || dim;
    this.touchEl.hidden = !(this.touchMode && live && this.state !== 'finish' && !name);
    this.input.enabled = live && !name;
    if (!this.input.enabled) this.input.release();
    if (name && !this.touchMode) this.screens[name].querySelector('.btn.main,.btn')?.focus({ preventScroll: true });
  }

  setView(v) {
    this.opts.view = v;
    this.store.save();
    this.#syncView();
  }

  #syncView() {
    const c = this.stage.chase;
    const want = this.opts.view ? 1 : this.opts.far ? 2 : 0;
    if (c.view !== want) {
      c.view = want;
      if (this.sim.player && ['count', 'race'].includes(this.state)) c.snap(this.sim.player);
    }
    this.root.toggleAttribute('data-fp', want === 1);
    c.lift = !!this.touchMode;
  }

  sfx(n, ...a) {
    this.audio?.play(n, ...a);
  }

  action(a) {
    const back = { home: 'back', back: 'back' }[a];
    if (!['view', 'reset', 'mute'].includes(a)) this.sfx(back ?? 'ok', 0.7);
    switch (a) {
      case 'race':
      case 'trial':
        this.trial = a === 'trial';
        lockLandscape();
        this.toSelect();
        break;
      case 'reselect':
        this.toSelect();
        break;
      case 'go':
      case 'restart':
        this.startRace();
        break;
      case 'home':
        this.toTitle();
        break;
      case 'board':
        this.boardTab = this.trial ? 'trial' : this.store.data.level;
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
      case 'view':
        if (!this.sim.player || !['intro', 'count', 'race'].includes(this.state) || this.paused) break;
        this.setView(this.opts.view ? 0 : 1);
        this.sfx('tick', 0.6);
        this.hud.toast(this.opts.view ? '第一人稱' : '第三人稱');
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
    this.stack.length = 0;
    this.show(on ? 'pause' : null);
    this.acc = 0;
  }

  /* ------------------------------------------------------------ 場景切換 */
  #field(list, player, level, laps = LAPS) {
    this.sim.t = T0 - COUNT - 2.4;
    this.sim.setup({ racers: list, level, laps, seed: (Math.random() * 1e6) | 0 });
    this.stage.setRiders(list.map((r) => r.char), this.font ?? 'sans-serif', player);
    this.stage.spray.clear();
    this.acc = 0;
  }

  #racer = (c, kind = 'ai') => ({ kind, char: c, stats: c.stats, persona: c.persona });

  toTitle(first = false) {
    this.paused = false;
    this.stack.length = 0;
    this.state = 'title';
    this.stage.setGhost(null);
    this.ghost = null;
    const l = [...CHARS].sort(() => Math.random() - 0.5);
    this.#field(l.map((c) => this.#racer(c)), -1, 'normal', 99);
    this.sim.start();
    // 標題背景：先讓大家散開
    for (let i = 0; i < 420; i++) this.sim.step();
    this.sim.events.length = 0;
    this.cine = { t: 0, k: 0 };
    this.show('title');
    this.audio?.music('title');
    if (!first) this.screens.title.classList.remove('enter');
  }

  toSelect() {
    this.paused = false;
    this.stack.length = 0;
    this.state = 'select';
    this.stage.setGhost(null);
    this.ghost = null;
    this.el.levelRow.hidden = this.trial;
    this.el.selTitle.textContent = this.trial ? '計時賽' : '選擇車手';
    this.stage.setTime(this.store.data.time);
    this.#parade();
    this.#syncSelect();
    this.show('select');
    this.audio?.music('title');
  }

  #parade() {
    const c = charById(this.store.data.char);
    this.#field([this.#racer(c, 'player')], 0, 'normal');
    const p = this.sim.player;
    const a = this.sim.track.at(this.sim.track.length * 0.985, 0);
    p.reset(a.x, a.z, a.yaw);
    p.s = this.sim.track.length * 0.985;
    this.selT ??= 0;
  }

  pickChar(id) {
    this.store.data.char = id;
    this.store.save();
    this.sfx('tick');
    this.#parade();
    this.#syncSelect();
  }

  startRace() {
    this.paused = false;
    this.stack.length = 0;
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
    this.#field(list, list.findIndex((r) => r.kind === 'player'), d.level);
    this.boardKey = this.trial ? 'trial' : d.level;
    this.pb = this.store.bestLap(this.boardKey);
    this.ghost = null;
    if (this.trial && d.ghost) {
      this.ghost = new GhostPlayer(d.ghost.data);
      this.stage.setGhost(charById(d.ghost.c));
    } else this.stage.setGhost(null);
    this.rec = this.trial ? new GhostRecorder() : null;
    this.state = 'intro';
    this.introT = 0;
    this.lastCount = COUNT + 1;
    this.landIn = -1;
    this.hud.reset(this.sim, this.trial);
    this.tele.reset(this.boardKey, this.sim, this.pb);
    this.stage.flips.clear();
    this.lastPick = this.passT = -99;
    this.wasRank = this.chain = 0;
    this.lit = false;
    this.#syncView();
    this.show(null);
    this.audio?.music(null);
    if (this.fw) this.fw.group.visible = false;
    this.input.pressed = 0;
  }

  /* ------------------------------------------------------------ 主迴圈 */
  frame(dt) {
    if (this.lost) return;
    const raw = dt;
    dt = Math.min(dt, 0.1);
    const run = !this.paused;
    SkiView.tags = ['count', 'race', 'finish'].includes(this.state);
    if (this.current) this.#padMenu();
    if (this.current === 'settings' && this.device === 'pad') this.hud.controls.lightPad();
    let steps = 0;
    if (run && this.state !== 'boot') {
      this.acc = Math.min(this.acc + dt, DT * 6);
      while (this.acc >= DT) {
        this.#preStep();
        this.sim.step();
        this.acc -= DT;
        steps++;
        this.#afterStep();
      }
    }
    const alpha = clamp(this.acc / DT, 0, 1);
    this.#events();
    this.#view(run ? dt : 0, alpha, steps);
    this.stage.render(dt);
    if (this.autoQ && ['race', 'title'].includes(this.state) && run) this.stage.adapt(raw);
    if (this.audio) {
      const p = this.sim.player;
      const on = run && p && ['count', 'race', 'finish'].includes(this.state);
      this.audio.drive(
        on
          ? { speed: p.speed, throttle: this.state === 'count' ? (this.input.wantGo ? 0.9 : 0.15) : p.controls.throttle, air: p.airborne, nitro: p.nitroOn ? 1 : p.mini > 0 ? 0.55 : 0, slip: Math.min(1, Math.abs(p.slip) * 1.6), drift: !!p.drift }
          : null,
        dt,
      );
      this.audio.tickMusic();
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
      if (this.opts.assist) assist(p, this.sim.track, this.boardKey);
      else p.cushion = 0;
      this.stage.chase.back = this.input.lookBack;
    } else if (this.state === 'count') this.input.read((this.dummy ??= {}), DT, false);
    else if (this.state === 'select') Object.assign(p.controls, { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false });
  }

  #afterStep() {
    const { sim } = this;
    if (this.state === 'intro') {
      this.introT += DT;
      if (this.introT >= 2.4) this.#toCount();
    } else if (this.state === 'count') {
      this.countT -= DT;
      const n = Math.ceil(this.countT - 1e-6);
      if (n < this.lastCount && n > 0) {
        this.lastCount = n;
        this.hud.lights(COUNT + 1 - n);
        this.sfx('beep');
        if (n === COUNT) this.hud.toast(this.touchMode ? (this.opts.steerMode === 'arrows' || this.opts.autoGas ? '第三顆紅燈亮起再按氮氣，起步會衝' : '第三顆紅燈亮起再往前推，起步會衝') : '第三顆紅燈亮起再催油門，起步會衝');
      }
      if (this.countT <= 0) {
        this.state = 'race';
        sim.start();
        this.hud.lights(3, true);
        this.goT = 1.1;
        this.hud.message('GO', true, 0.8);
        this.sfx('go');
        this.audio?.music('race');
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
      // 最後一圈快到終點：拱門兩側升起光柱
      if (!this.lit && me.lap === sim.laps - 1 && sim.track.length - me.s < 78) {
        this.lit = true;
        this.#pillars();
      }
    }
    if (this.goT > 0 && (this.goT -= DT) <= 0) this.hud.lights(-1);
    if (this.state === 'finish') {
      this.finT += DT;
      // 領獎畫面：煙火那一側的水面接連升起光柱
      if (this.fw?.group.visible && this.pops < 3 && this.finT > 0.8 + this.pops * 0.75) {
        const { p, v } = sim.player;
        const [x, z] = this.fwDir;
        const k = this.pops++;
        const l = 42 + k * 8; // 車子還在往前滑，位置要抓前面一點
        for (const s of [-1, 1]) this.stage.flips.play('pillar', p.x + v.x * 1.5 + x * l - z * (13 + k * 7) * s, 0, p.z + v.z * 1.5 + z * l + x * (13 + k * 7) * s, 26);
      }
      if (this.finT > 3.4) this.#toResult();
    }
    if (this.state === 'title' && sim.order && sim.t > T0 + 1500) this.toTitle();
  }

  #toCount() {
    this.state = 'count';
    this.countT = COUNT;
    this.sim.t = T0 - COUNT;
    this.stage.chase.snap(this.sim.player);
    this.tele.boot = 0;
    this.hudEl.hidden = false;
  }

  #events() {
    const { sim, stage } = this;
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
          say(e.power > 0.55 ? 'splashBig' : 'splash', 0.35 + e.power * 0.6, 0.9 + Math.random() * 0.25);
          if (mine && !quiet) {
            stage.chase.kick(0.18 + e.power * 0.4);
            if (e.power > 0.6) stage.wet = Math.min(1, stage.wet + e.power * 0.6);
            if (e.air > 0.9) this.hud.toast(`騰空 ${e.air.toFixed(1)} 秒`);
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
          if (d < 90 && !(mine && stage.chase.first)) stage.flips.play('nitro', e.ski.p.x, e.ski.p.y + 0.35, e.ski.p.z, 8, e.ski);
          else if (mine) stage.flips.play('nitro', e.ski.p.x + e.ski.v.x * 0.3 + e.ski.fwd.x * 3, e.ski.p.y + 0.7, e.ski.p.z + e.ski.v.z * 0.3 + e.ski.fwd.z * 3, 6.4); // 第一人稱：從光環中間穿過去
          if (mine && !quiet) {
            stage.chase.kick(0.22);
            this.#buzz(30);
          }
          break;
        case 'pickup':
          if (d < 90) fx?.pickup(e.p.x, e.p.y, e.p.z, e.ski.v);
          if (d < 90) stage.flips.play('orb', e.p.x + e.ski.v.x * 0.1, e.p.y - (e.p.lift ? 0.2 : 0.7), e.p.z + e.ski.v.z * 0.1, stage.chase.first ? 4.4 : 6.4);
          if (mine && !quiet) this.#collect(e.p);
          else say('pickup', 0.6, 1 + (e.p.id % 3) * 0.122);
          break;
        case 'respawn':
          say('respawn', 0.8);
          if (mine && !quiet) {
            stage.chase.snap(me);
            const why = { off: '離開太遠', flip: '翻船了', stuck: '卡住了', beach: '擱淺了' }[e.why];
            if (why) this.hud.toast(`${why}，送回航道`);
          }
          break;
        case 'lap':
          if (mine && this.state === 'race') {
            const last = e.lap === sim.laps - 1;
            const best = e.time <= Math.min(...e.ski.lapTimes, this.pb);
            this.hud.message(last ? '最後一圈' : `${fmt(e.time)}`, !last, 1.4);
            if (last) {
              this.hud.toast(`單圈 ${fmt(e.time)}`, best);
              this.audio?.music('final');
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
    this.chain = sim.raceT - this.lastPick < 10 ? this.chain + 1 : 0;
    this.lastPick = sim.raceT;
    const up = 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, this.chain)] / 12);
    const n = p.lift ? 34 : 16;
    this.sfx('pickup', 0.6, up);
    const at = stage.toScreen(p.x, p.y, p.z) ?? { x: 0.5, y: 0.6 };
    tele.hold += n;
    this.hud.orb(clamp(at.x, 0.08, 0.92), clamp(at.y, 0.15, 0.85), stage.chase.first ? stage.dashNitro() : null, n, () => {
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

  #pillars() {
    const g = this.sim.gates[0];
    [-1, 1].forEach((s) => this.stage.flips.play('pillar', g.x - g.tz * (g.half + 3.5) * s, 0, g.z + g.tx * (g.half + 3.5) * s, 34));
  }

  #finish() {
    const p = this.sim.player;
    this.state = 'finish';
    this.finT = 0;
    this.place = this.sim.finishOrder.indexOf(p) + 1;
    this.scored = false;
    this.hud.message(this.trial ? '完賽' : ORD[this.place], false, 2.6);
    this.sfx('win');
    this.stage.scenery.cheer.value = 2.4;
    this.show(null);
    this.finAng = this.stage.chase.yaw + Math.PI;
    this.newRec = this.store.placing(this.boardKey, p.finishTime);
    if (this.rec && (!this.store.data.ghost || p.finishTime < this.store.data.ghost.t)) {
      this.store.data.ghost = { t: p.finishTime, c: p.char.id, data: this.rec.encode() };
      this.store.save();
      this.ghostSaved = true;
    } else this.ghostSaved = false;
    if (this.fw && (this.place <= 3 || this.newRec)) {
      const g = this.sim.gates[0];
      const [rx, rz] = [-g.tz, g.tx];
      // 煙火固定在選手的右前方遠處，鏡頭從對側看過去，領獎畫面一定帶到
      const l = Math.hypot(rx * 0.6 + g.tx, rz * 0.6 + g.tz);
      this.fwDir = [(rx * 0.6 + g.tx) / l, (rz * 0.6 + g.tz) / l];
      this.fw.group.visible = true;
      this.pops = 0;
      this.fw.reset?.();
    }
  }

  #toResult() {
    const p = this.sim.player;
    this.state = 'result';
    this.audio?.music('result');
    this.el.resPlace.textContent = this.trial ? '計時賽' : ORD[this.place];
    this.el.resTime.textContent = fmt(p.finishTime);
    const best = Math.min(...p.lapTimes);
    this.el.resNote.textContent = this.trial
      ? this.ghostSaved
        ? '這趟已存成幻影，下次計時賽會陪你一起跑。'
        : `幻影紀錄 ${fmt(this.store.data.ghost.t)}，還差 ${(p.finishTime - this.store.data.ghost.t).toFixed(2)} 秒。`
      : `對手強度：${LEVEL_NAME[this.boardKey]}`;
    this.el.entry.hidden = !this.newRec;
    if (this.newRec) {
      this.el.entryLab.textContent = `${LEVEL_NAME[this.boardKey]}排行榜第 ${this.newRec} 名，留個名字吧`;
      this.el.entry.querySelector('input').value = this.store.data.name || p.char.name;
    }
    const st = p.lapTimes.map((t, i) => [`第 ${i + 1} 圈`, fmt(t) + (t === best ? ' ★' : '')]);
    st.push(['最高時速', `${Math.round(p.topSpeed * 3.6)} km/h`], ['甩尾', `${p.driftTotal.toFixed(1)} 秒`], ['最長騰空', `${p.airBest.toFixed(1)} 秒`], ['碰撞', `${p.hits} 次`]);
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
      const l = this.store.board('trial').slice(0, 6);
      const k = JSON.stringify(l);
      if (k === this.resKey) return;
      this.resKey = k;
      this.el.resList.replaceChildren(...l.map((r, i) => this.#li(i + 1, r.c, r.n, fmt(r.t), '', r.me, r.me ? '' : '對手')));
      return;
    }
    const k = sim.order.map((s) => s.index + (s.finished ? 'f' : '')).join();
    if (k === this.resKey) return;
    this.resKey = k;
    const t0 = sim.finishOrder[0]?.finishTime ?? 0;
    this.el.resList.replaceChildren(
      ...sim.order.map((s, i) => this.#li(i + 1, s.char.id, s.char.name, s.finished ? (i ? `+${(s.finishTime - t0).toFixed(2)}` : fmt(s.finishTime)) : '還在跑', '', s === sim.player, s === sim.player ? '你' : '')),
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
    this.el.resNote.textContent = this.store.volatile ? '已登錄，但這個瀏覽器不讓網頁存檔，關掉分頁後紀錄會消失。' : `已登錄 ${LEVEL_NAME[this.boardKey]}排行榜第 ${this.newRec} 名。`;
    this.sfx('lap');
    if (this.trial) this.#resultTable();
  }

  #renderBoard() {
    const k = BOARDS.includes(this.boardTab) ? this.boardTab : 'normal';
    const l = this.store.board(k);
    this.el.boardList.replaceChildren(...l.map((r, i) => this.#li(i + 1, r.c, r.n, fmt(r.t), fmt(r.lap), r.me, r.me ? '' : '對手')));
    const mine = l.filter((r) => r.me).length;
    this.el.boardNote.textContent = `三圈總時間，右側是最佳單圈。${mine ? '黃底是你的紀錄，存在這台裝置上。' : '目前都是對手的紀錄，跑贏任一個就能上榜。'}`;
  }

  async #share() {
    const p = this.sim.player;
    const s = this.trial ? '計時賽' : `${LEVEL_NAME[this.boardKey]}對手賽`;
    const text = `我騎著${p.char.name}，在《浪尖時速》${s}跑出 ${fmt(p.finishTime)}${this.trial ? '' : `，拿下${ORD[this.place]}`}！`;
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
    stage.update(dt, alpha, focus, steps, this.tele);
    const cam = stage.chase;
    if (this.state === 'title') this.#cinema(dt);
    else if (this.state === 'select') {
      this.selT += dt;
      const p = stage.views[0].root.position;
      cam.orbit(v3.set(p.x, p.y * 0.4, p.z), 0.62 + Math.atan2(me.fwd.x, me.fwd.z) + Math.sin(this.selT * 0.32) * 0.62, 5.4, 1.35, 0.72, 38, stage.camera.aspect > 1.95 ? 1.75 : 1.15, 0);
    } else if (this.state === 'intro') {
      const u = clamp(this.introT / 2.4, 0, 1);
      const e = u * u * (3 - 2 * u);
      const p = stage.views[sim.list.indexOf(me)].root.position;
      const a = Math.atan2(me.fwd.x, me.fwd.z);
      cam.orbit(p, a + lerp(0.5, Math.PI - 0.12, e), lerp(11, 6.6, e), lerp(1.3, 2.5, e), lerp(0.6, 1.1, e), lerp(44, 56, e));
    } else if (this.state === 'finish' || this.state === 'result') {
      const p = stage.views[sim.list.indexOf(me)].root.position;
      if (this.fw?.group.visible) {
        // 結算面板在右半邊時，煙火往畫面左側挪
        const side = (this.resShift ?? 0) * 40;
        this.fw.group.position.set(p.x + this.fwDir[0] * 105 + this.fwDir[1] * side, 6, p.z + this.fwDir[1] * 105 - this.fwDir[0] * side);
        this.finSway = (this.finSway ?? 0) + dt;
        const want = Math.atan2(-this.fwDir[0], -this.fwDir[1]) + Math.sin(this.finSway * 0.3) * 0.32;
        this.finAng += wrapAngle(want - this.finAng) * (1 - Math.exp(-dt * 1.4));
      } else this.finAng += dt * 0.32;
      const res = this.state === 'result';
      this.resShift = lerp(this.resShift ?? 0, res ? 1 : 0, 1 - Math.exp(-dt * 2));
      cam.orbit(p, this.finAng, 7, 1.9, 1.0, 46, this.resShift * 2.3, 0);
      if (res) this.#resultTable();
    }
    if (this.fw?.group.visible) this.fw.update(dt);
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
      if (this.state === 'race') this.#landmark(me);
    }
  }

  #landmark(me) {
    const i = LANDMARKS.findIndex((l) => (l.x - me.p.x) ** 2 + (l.z - me.p.z) ** 2 < l.r * l.r);
    if (i >= 0 && i !== this.landIn && this.sim.raceT > 1.5) this.hud.land(LANDMARKS[i].name);
    if (i >= 0) this.landIn = i;
  }

  /** 標題背景：在幾種航拍角度間切換 */
  #cinema(dt) {
    const { stage, sim } = this;
    const c = this.cine;
    c.t += dt;
    if (c.t > 8.5) {
      c.t = 0;
      c.k++;
    }
    const order = sim.order ?? sim.list;
    const s = order[[0, 2, 1, 3][c.k % 4]];
    stage.center = s;
    const p = stage.views[sim.list.indexOf(s)].root.position;
    if (c.t === 0 || !c.y) c.y = p.y;
    c.y = lerp(c.y, p.y, 1 - Math.exp(-dt * 2.5));
    const head = Math.atan2(s.v.x, s.v.z);
    if (c.t < dt * 1.5 || c.h === undefined) c.h = head;
    c.h += wrapAngle(head - c.h) * (1 - Math.exp(-dt * 1.6));
    const [a, d, h, f] = [
      [2.55, 8.5, 2.2, 50],
      [-0.6, 9.5, 1.5, 46],
      [2.0, 15, 7.5, 48],
      [0.75, 7.6, 1.2, 50],
    ][c.k % 4];
    stage.chase.orbit(v3.set(p.x, c.y, p.z), c.h + a + c.t * 0.035, d, h, 0.9, f, -2.1, 0);
  }
}
