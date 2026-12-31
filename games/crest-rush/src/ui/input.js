// 輸入：鍵盤、手把、觸控三合一，輸出同一組控制量
import { clamp } from '../sim/world.js';
import { keySteer } from '../sim/assist.js';
import { toFrame } from './frame.js';

const KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
  ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyJ: 'nitro',
  KeyV: 'look',
};
const ACTIONS = { KeyC: 'view', KeyR: 'reset', Escape: 'pause', KeyP: 'pause', KeyM: 'mute' };

export class Input {
  constructor(root, onAction) {
    this.down = {};
    this.onAction = onAction;
    this.touch = { steer: 0, drift: false, nitro: false, brake: false, on: matchMedia('(pointer: coarse)').matches, used: false };
    this.enabled = false;
    this.pad = {};
    this.key = { v: 0 };
    this.pressed = 0;
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const a = ACTIONS[e.code];
      if (a && !e.repeat) this.onAction(a);
      const k = KEYS[e.code];
      if (!k || !this.enabled) return;
      e.preventDefault();
      if (!this.down[k]) this.pressed = performance.now();
      this.down[k] = true;
      this.touch.used = false;
    });
    addEventListener('keyup', (e) => {
      const k = KEYS[e.code];
      if (k) this.down[k] = false;
    });
    addEventListener('blur', () => this.release());
    this.#bindTouch(root);
  }

  release() {
    this.down = {};
    Object.assign(this.touch, { steer: 0, drift: false, nitro: false, brake: false });
    this.stickId = null;
    this.stick?.classList.remove('on');
    for (const b of this.btns ?? []) b.classList.remove('on');
  }

  #bindTouch(root) {
    const pad = root.querySelector('.t-steer');
    this.stick = root.querySelector('.t-stick');
    const knob = root.querySelector('.t-knob');
    this.stickId = null;
    let x0 = 0;
    const R = 62;
    pad.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || this.stickId !== null || e.target.closest('button')) return;
      this.stickId = e.pointerId;
      try {
        pad.setPointerCapture(e.pointerId);
      } catch {
        /* 合成事件沒有 capture */
      }
      const f = toFrame(e);
      x0 = f.x;
      this.stick.style.left = `${clamp(f.x - pad.offsetLeft, 80, pad.offsetWidth - 30)}px`;
      this.stick.style.top = `${clamp(f.y - pad.offsetTop, 40, pad.offsetHeight - 40)}px`;
      this.stick.classList.add('on');
      this.touch.used = true;
      knob.style.transform = '';
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickId) return;
      let d = toFrame(e).x - x0;
      if (Math.abs(d) > R) {
        // 手指拉過頭時底座跟著走，回拉立刻有反應
        x0 += d - Math.sign(d) * R;
        d = Math.sign(d) * R;
      }
      const v = d / R;
      this.touch.steer = Math.sign(v) * clamp((Math.abs(v) - 0.06) / 0.94, 0, 1) ** 1.15;
      knob.style.transform = `translateX(${d}px)`;
    });
    const up = (e) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null;
      this.touch.steer = 0;
      this.stick.classList.remove('on');
      knob.style.transform = '';
    };
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);
    this.btns = [...root.querySelectorAll('[data-hold]')];
    for (const b of this.btns) {
      const k = b.dataset.hold;
      const set = (v) => {
        if (k === 'left' || k === 'right') {
          this.arrow ??= {};
          this.arrow[k] = v;
          this.touch.steer = (this.arrow.right ? 1 : 0) - (this.arrow.left ? 1 : 0);
        } else this.touch[k] = v;
        b.classList.toggle('on', v);
        if (v) {
          this.pressed = performance.now();
          this.touch.used = true;
        }
      };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try {
          b.setPointerCapture(e.pointerId);
        } catch {
          /* 同上 */
        }
        set(true);
      });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(false));
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  #gamepad() {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g && g.connected);
    const o = { steer: 0, throttle: 0, brake: 0, drift: false, nitro: false };
    if (!p) return o;
    const ax = p.axes[0] ?? 0;
    const b = (i) => p.buttons[i]?.value ?? 0;
    o.steer = Math.abs(ax) > 0.12 ? Math.sign(ax) * ((Math.abs(ax) - 0.12) / 0.88) ** 1.3 : b(15) - b(14);
    o.throttle = b(7);
    o.brake = b(6);
    o.drift = b(0) > 0.5 || b(5) > 0.5;
    o.nitro = b(2) > 0.5 || b(1) > 0.5;
    const edge = (i, a) => {
      const v = b(i) > 0.5;
      if (v && !this.pad[i]) this.onAction(a);
      this.pad[i] = v;
    };
    edge(3, 'view');
    edge(9, 'pause');
    edge(8, 'reset');
    if ((o.throttle > 0.5 || o.nitro) && !this.padDown) this.pressed = performance.now();
    this.padDown = o.throttle > 0.5 || o.nitro;
    return o;
  }

  /** 選單中的手把：回傳 'next' | 'prev' | 'ok' | 'back' | null */
  menuPad() {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g && g.connected);
    if (!p) return null;
    const m = (this.mpad ??= {});
    let out = null;
    const hit = (k, v, r) => {
      if (v && !m[k]) out = r;
      m[k] = v;
    };
    const b = (i) => (p.buttons[i]?.value ?? 0) > 0.5;
    hit('d', b(13) || b(15) || p.axes[1] > 0.6 || p.axes[0] > 0.6, 'next');
    hit('u', b(12) || b(14) || p.axes[1] < -0.6 || p.axes[0] < -0.6, 'prev');
    hit('a', b(0), 'ok');
    hit('b', b(1), 'back');
    hit('s', b(9), 'start');
    this.pad = { 0: b(0), 3: b(3), 8: b(8), 9: b(9) };
    return out;
  }

  /** 寫入車子的控制量 */
  read(out, dt, auto) {
    const d = this.down;
    const t = this.touch;
    const g = this.#gamepad();
    // 鍵盤方向做一點漸進，輕點可以微調
    const kt = (d.right ? 1 : 0) - (d.left ? 1 : 0);
    out.steer = clamp(keySteer(this.key, kt, dt) + t.steer + g.steer, -1, 1);
    const autoOn = auto && !d.down && !t.brake && g.brake < 0.1;
    out.throttle = Math.max(d.up ? 1 : 0, g.throttle, autoOn ? 1 : 0);
    out.brake = Math.max(d.down ? 1 : 0, g.brake, t.brake ? 1 : 0);
    out.drift = !!(d.drift || t.drift || g.drift);
    out.nitro = !!(d.nitro || t.nitro || g.nitro);
    out.pitch = 0;
    this.lookBack = !!d.look;
    return out;
  }

  get wantGo() {
    return !!(this.down.up || this.down.nitro || this.touch.nitro || this.padDown);
  }
}
