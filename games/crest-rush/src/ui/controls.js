// 觸控按鈕、滑桿與「操作」圖解。比賽畫面和教學頁共用同一組圖形，看到的就是玩到的。
import { TUNE } from '../sim/ski.js';

// 切角外框：左上、右下各切一刀
const HEX = 'M30 5H89L95 11V68L70 95H11L5 89V32Z';
const ICON = {
  nitro: '<path d="M56 18 34 47h13l-6 22 25-31H52z"/>',
  drift: '<path d="M27 62c14 2 24-3 28-13 3-9 8-15 18-16M35 70c15 1 26-5 30-15 2-6 5-10 11-12"/><path d="M66 24l12 9-9 12"/>',
  brake: '<path d="M32 28l18 13 18-13M32 45l18 13 18-13"/>',
};
/** 三段蓄力各佔外框三分之一 */
const RING = { nitro: '<path class="lv" pathLength="100" d="' + HEX + '"/>', drift: [0, 1, 2].map((i) => `<path class="lv s${i}" pathLength="100" d="${HEX}"/>`).join(''), brake: '' };
export const pad = (k, label, tag = 'button') =>
  `<${tag} class="pad p-${k}"${tag === 'button' ? ` data-hold="${k}"` : ''}><svg viewBox="0 0 100 100" aria-hidden="true"><path class="plate" d="${HEX}"/><path class="rim" d="${HEX}"/>${RING[k]}<g class="ico">${ICON[k]}</g></svg><span>${label}</span></${tag}>`;

const chev = (n, flip) => `<path style="--n:${n}" class="${flip ? 'cr' : 'cl'}" d="${flip ? `M${116 + n * 17} 22l10 14-10 14` : `M${60 - n * 17} 22l-10 14 10 14`}"/>`;
export const RAIL = `<svg viewBox="0 0 176 72" aria-hidden="true"><path class="plate" d="M22 3H172L154 69H4Z"/><path class="rim" d="M22 3H172L154 69H4Z"/><path class="mid" d="M91 8 85 64"/>${[0, 1, 2].map((n) => chev(n, false) + chev(n, true)).join('')}</svg><div class="t-knob"><svg viewBox="0 0 60 60" aria-hidden="true"><path class="kb" d="M16 4H50L56 10V44L44 56H10L4 50V16Z"/><path class="kg" d="M22 20v20M30 17v26M38 20v20"/></svg></div>`;
const ARROW = { left: 'M58 26 34 50l24 24M74 26 50 50l24 24', right: 'M42 26l24 24-24 24M26 26l24 24-24 24' };
export const arrow = (k, label) => `<button class="pad p-${k}" data-hold="${k}" aria-label="${label}"><svg viewBox="0 0 100 100" aria-hidden="true"><path class="plate" d="${HEX}"/><path class="rim" d="${HEX}"/><g class="ico"><path d="${ARROW[k]}"/></g></svg></button>`;

/* ------------------------------------------------ 操作圖解 */
const key = (cap, act, codes, cls = '') => `<div class="key ${cls}" data-code="${codes}"><b>${cap}</b><span>${act}</span></div>`;
const KEYS = `<div class="kbd">
  <div class="wasd">${key('W', '油門', 'KeyW ArrowUp', 'k-w')}${key('A', '左轉', 'KeyA ArrowLeft')}${key('S', '煞車', 'KeyS ArrowDown')}${key('D', '右轉', 'KeyD ArrowRight')}</div>
  <div class="long">${key('SHIFT', '氮氣', 'ShiftLeft ShiftRight KeyJ', 'k-nitro')}${key('SPACE', '按住甩尾', 'Space', 'k-drift')}</div>
  <div class="misc">${key('C', '切換視角', 'KeyC')}${key('V', '往後看', 'KeyV')}${key('R', '回到航道', 'KeyR')}${key('ESC', '暫停', 'Escape')}</div>
</div><p class="tip">方向鍵也可以開。現在就按按看，圖上的按鍵會跟著亮。</p>`;

const TOUCH = `<div class="phone">
  <div class="t-stick demo">${RAIL}</div>
  ${pad('brake', '煞車', 'div')}${pad('nitro', '氮氣', 'div')}${pad('drift', '甩尾', 'div')}
  <p class="cap c-steer"><b>左手</b>往哪邊滑，就往哪邊轉</p>
  <p class="cap c-act"><b>右手</b>甩尾過彎，直線開氮氣</p>
</div><p class="tip">油門自動催。右上角的相機鈕可以切換第一人稱。</p>`;

const PAD = `<svg class="gamepad" viewBox="0 0 480 220" aria-hidden="true">
  <path class="g-body" d="M150 58h180c34 0 52 18 61 52l14 54c6 26-22 42-41 22l-34-36H150l-34 36c-19 20-47 4-41-22l14-54c9-34 27-52 61-52z"/>
  <path class="g-t" data-b="6" d="M122 57l12-23h46l8 23z"/><path class="g-t hot" data-b="7" d="M358 57l-12-23h-46l-8 23z"/>
  <circle class="g-s" cx="150" cy="96" r="21"/><path class="g-l" d="M134 96h32M140 90l-6 6 6 6M160 90l6 6-6 6"/>
  <circle class="g-s dim" cx="284" cy="134" r="18"/>
  <circle class="g-b y" data-b="3" cx="332" cy="76" r="11"/><circle class="g-b x" data-b="2" cx="311" cy="97" r="11"/><circle class="g-b dim" cx="353" cy="97" r="11"/><circle class="g-b a" data-b="0" cx="332" cy="118" r="11"/>
  <rect class="g-m" data-b="9" x="250" y="88" width="18" height="10" rx="5"/><rect class="g-m dim" x="212" y="88" width="18" height="10" rx="5"/>
  <g class="g-line"><path d="M136 32 100 20H86M344 32l36-12h14M129 96H72M343 76h55M321 104l-8 62h85M343 118h55M259 98v70"/></g>
  <g class="g-tx"><text x="80" y="25" text-anchor="end">LT 煞車</text><text x="400" y="25">RT 油門</text><text x="66" y="101" text-anchor="end">轉向</text><text x="404" y="81">Y 視角</text><text x="404" y="123">A 甩尾</text><text x="404" y="171">X 氮氣</text><text x="259" y="184" text-anchor="middle">暫停</text></g>
</svg><p class="tip">接上手把按任一顆鍵，就會自動使用。</p>`;

export const HOW = `<div class="how">
  <div class="dev"><div class="seg" data-seg="device" role="radiogroup" aria-label="操作方式"><button data-v="touch">手機</button><button data-v="keys">鍵盤</button><button data-v="pad">手把</button></div>
    <div data-dev="touch">${TOUCH}</div><div data-dev="keys" hidden>${KEYS}</div><div data-dev="pad" hidden>${PAD}</div></div>
  <ol class="moves">
    <li><h3>甩尾蓄力</h3><p>過彎按住甩尾，火花會變三次顏色。越後面，放開衝越久。</p><div class="spark"><i>藍</i><i>橘</i><i>粉</i></div></li>
    <li><h3>補氮氣</h3><p>甩尾、騰空、撞到玻璃浮球。</p></li>
    <li><h3>火箭起步</h3><p>第三顆紅燈亮起，再催油門。</p></li>
  </ol>
</div>`;

const DASH = (el, v) => {
  el.style.strokeDasharray = `${v.toFixed(1)} 200`;
  el.style.opacity = v > 0.4 ? 1 : 0;
};

/** 比賽中的觸控按鈕：氮氣外框是存量，甩尾外框是三段蓄力 */
export class Controls {
  constructor(root) {
    this.root = root;
    const t = root.querySelector('.touch');
    this.nitro = t.querySelector('.p-nitro');
    this.drift = t.querySelector('.p-drift');
    this.nLv = this.nitro.querySelector('.lv');
    this.dLv = [...this.drift.querySelectorAll('.lv')];
    this.dLab = this.drift.querySelector('span');
    this.keys = [...root.querySelectorAll('.key')];
    this.padB = [...root.querySelectorAll('.gamepad [data-b]')];
    this.dLv.forEach((e, i) => (e.style.strokeDashoffset = -(i * 33.33 + 1)));
    this.t = 0;
    this.last = {};
  }

  update(S, dt) {
    this.t += dt;
    if (this.t < 1 / 20) return;
    this.t = 0;
    const L = this.last;
    const n = Math.round(S.nitro * 100);
    if (L.n !== n) {
      L.n = n;
      DASH(this.nLv, n);
      this.nitro.classList.toggle('empty', n <= 6 / (TUNE.nitroMax / 100));
      this.nitro.classList.toggle('full', n >= 99);
    }
    const c = Math.round(S.charge * 20) / 20;
    if (L.c !== c) {
      L.c = c;
      this.dLv.forEach((e, i) => DASH(e, Math.min(1, Math.max(0, c - i)) * 31.3));
      const lv = Math.floor(c);
      if (L.lv !== lv) {
        L.lv = lv;
        this.drift.dataset.lv = lv;
        this.dLab.textContent = lv >= 1 ? '放開衝' : '甩尾';
      }
    }
  }

  /** 操作頁：實際按鍵即時亮起 */
  light(code, on) {
    for (const k of this.keys) if (k.dataset.code.split(' ').includes(code)) k.classList.toggle('down', on);
  }

  clear() {
    for (const k of this.keys) k.classList.remove('down');
  }

  lightPad() {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected);
    for (const b of this.padB) b.classList.toggle('down', (p?.buttons[+b.dataset.b]?.value ?? 0) > 0.3);
  }
}
