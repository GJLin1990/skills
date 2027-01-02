import { MARK } from './logo.js';
// 觸控按鈕、圓形搖桿與「操作」圖解。比賽畫面和教學頁共用同一組圖形，看到的就是玩到的。

// 圓滾滾的糖果按鈕。煞車的外框是甩尾的三段蓄力
const BOLT = 'M56 18 34 47h13l-6 22 25-31H52z';
/** 格子裡的氮氣圖案：跟路上撿的藍色電池一樣 */
export const NITRO = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#3aa4ff"/><stop offset="1" stop-color="#0b62e0"/></linearGradient></defs><rect width="100" height="100" fill="#bfe3ff"/><rect x="36" y="6" width="28" height="16" rx="5" fill="#ffc93a"/><rect x="15" y="18" width="70" height="74" rx="14" fill="url(#g)"/><rect x="11" y="15" width="78" height="13" rx="6.500" fill="#fff"/><rect x="11" y="82" width="78" height="13" rx="6.500" fill="#fff"/><path d="${BOLT}" transform="translate(6.500 15.800) scale(.9)" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>`)}`;
const ICON = {
  brake: '<path class="pedal" d="M27 22H73L77 27 71 57H29L23 27Z"/><path class="grip" d="M39 29v21M50 29v21M61 29v21"/>',
};
const arc = (cls = '') => `<circle class="lv${cls}" cx="50" cy="50" r="42" pathLength="100" transform="rotate(-90 50 50)"/>`;
const RING = { brake: [0, 1, 2].map((i) => arc(` s${i}`)).join('') };
// 外層是感應範圍，.v 才是看得到的圖
const face = (k, ico, label) => `<span class="v"><i class="candy"></i><svg viewBox="0 0 100 100" aria-hidden="true">${RING[k] ? `<circle class="track" cx="50" cy="50" r="42"/>${RING[k]}<circle class="rim" cx="50" cy="50" r="48"/>` : ''}<g class="ico">${ico}</g></svg>${label ? `<b>${label}</b>` : ''}</span>`;
const kbd = (k) => (k ? `<kbd>${k}</kbd>` : '');
const pad = (tag, k, hold, label, key) => `<${tag} class="pad p-${k}" data-hold="${hold}">${face(k, ICON[k], label)}${kbd(key)}</${tag}>`;
const slot = (i, src = '', tag = 'button') => `<${tag} class="slot s${i}"${tag === 'button' ? ` data-hold="box${i}" aria-label="${i ? '右' : '左'}邊的道具框"` : ''}${src ? ' data-ready' : ' data-empty'}><i><img alt=""${src && ` src="${src}"`}></i><b></b>${tag === 'button' ? kbd('QE'[i]) : ''}</${tag}>`;

/** 右下角一排（慣用左手就換到左下角）：煞車和兩個道具框，一樣大。點哪一框就用哪一個，不用照順序 */
export const QUAD = `<div class="quad">${pad('button', 'brake', 'brake', '煞車', 'SPACE')}<div class="slots" data-id="slots">${slot(0)}${slot(1)}</div></div>`;
const DEMO = `<div class="quad">${pad('div', 'brake', '', '煞車').replace(' data-hold=""', '')}<div class="slots">${slot(0, NITRO, 'div')}${slot(1, '', 'div')}</div></div>`;

/** 圓形搖桿做成方向盤：中間是 ZOOM，只是造型、不會轉。推到的那一邊箭頭會亮 */
const CHEV = [['cu', 0], ['cr', 90], ['cd', 180], ['cl', 270]].map(([c, r]) => `<path class="${c}" transform="rotate(${r} 60 60)" d="M54.5 13.500 60 8l5.500 5.500z"/>`).join('');
export const STICK = `<div class="t-wheel"><svg viewBox="0 0 120 120" aria-hidden="true">
  <circle class="sw-rim" cx="60" cy="60" r="49"/><path class="sw-grip" d="M17.560 35.500a49 49 0 0 0 0 49M102.440 35.500a49 49 0 0 1 0 49"/>
  <path class="sw-hub" d="M17 51C25 50 26 42 36 42H84C94 42 95 50 103 51V67C95 68 94 79 83 79H73C69 79 68.500 81 68 85L66 103H54L52 85C51.500 81 51 79 47 79H37C26 79 25 68 17 67Z"/>
</svg>${MARK}</div><svg viewBox="0 0 120 120" aria-hidden="true">${CHEV}</svg>`;

/* ------------------------------------------------ 操作圖解 */
const key = (cap, act, codes, cls = '') => `<div class="key ${cls}" data-code="${codes}"><b>${cap}</b><span>${act}</span></div>`;
const KEYS = `<div class="kbd">
  <div class="wasd">${key('Q', '左框道具', 'KeyQ ShiftLeft KeyJ Digit1', 'k-nitro')}${key('W', '油門', 'KeyW ArrowUp')}${key('E', '右框道具', 'KeyE ShiftRight KeyK Digit2', 'k-nitro')}${key('A', '左轉', 'KeyA ArrowLeft')}${key('S', '煞車', 'KeyS ArrowDown')}${key('D', '右轉', 'KeyD ArrowRight')}</div>
  <div class="long">${key('SPACE', '按住甩尾', 'Space', 'k-drift')}</div>
  <div class="misc">${key('V', '往後看', 'KeyV')}${key('R', '回賽道', 'KeyR')}${key('ESC', '暫停', 'Escape')}</div>
</div><p class="tip">方向鍵也可以開，左右兩顆 Shift 也能用道具。現在就按按看，圖上的按鍵會跟著亮。</p>`;

/** 兩種慣用手各有一份字，用 CSS 換著顯示 */
const side = (right, left) => `<span class="h-r">${right}</span><span class="h-l">${left}</span>`;
export const HAND = `<div class="seg" data-seg="hand" role="radiogroup" aria-label="慣用手"><button data-v="left">左手</button><button data-v="right">右手</button></div>`;
const TOUCH = `<div class="demo-box"><div class="phone">
  <div class="t-stick demo">${STICK}</div>
  ${DEMO}
  <p class="cap c-steer"><b>${side('左手', '右手')}</b>前推油門，後拉倒車</p>
  <p class="cap c-act"><b>${side('右手', '左手')}</b>點道具框就能用，旁邊圓的是煞車</p>
</div><div class="row hand"><span class="lab">慣用手</span>${HAND}</div></div><p class="tip">方向盤固定在${side('左下', '右下')}，手指放上去就會前進，拉到最下面才是煞車。</p>`;

const PAD = `<svg class="gamepad" viewBox="0 0 480 220" aria-hidden="true">
  <path class="g-body" d="M150 58h180c34 0 52 18 61 52l14 54c6 26-22 42-41 22l-34-36H150l-34 36c-19 20-47 4-41-22l14-54c9-34 27-52 61-52z"/>
  <path class="g-t" data-b="6" d="M122 57l12-23h46l8 23z"/><path class="g-t hot" data-b="7" d="M358 57l-12-23h-46l-8 23z"/>
  <circle class="g-s" cx="150" cy="96" r="21"/><path class="g-l" d="M134 96h32M140 90l-6 6 6 6M160 90l6 6-6 6"/>
  <circle class="g-s dim" cx="284" cy="134" r="18"/>
  <circle class="g-b y" data-b="3" cx="332" cy="76" r="11"/><circle class="g-b x" data-b="2" cx="311" cy="97" r="11"/><circle class="g-b b" data-b="1" cx="353" cy="97" r="11"/><circle class="g-b a" data-b="0" cx="332" cy="118" r="11"/>
  <rect class="g-m" data-b="9" x="250" y="88" width="18" height="10" rx="5"/><rect class="g-m dim" x="212" y="88" width="18" height="10" rx="5"/>
  <g class="g-line"><path d="M136 32 100 20H86M344 32l36-12h14M129 96H72M321 104l-8 62h85M343 118h55M364 97h34M259 98v70"/></g>
  <g class="g-tx"><text x="80" y="25" text-anchor="end">LT 煞車</text><text x="400" y="25">RT 油門</text><text x="66" y="101" text-anchor="end">轉向</text><text x="404" y="102">B 右框道具</text><text x="404" y="123">A 甩尾</text><text x="404" y="171">X 左框道具</text><text x="259" y="184" text-anchor="middle">暫停</text></g>
</svg><p class="tip">接上手把按任一顆鍵，就會自動使用。</p>`;

export const HOW = `<div class="how">
  <div class="dev"><div class="seg" data-seg="device" role="radiogroup" aria-label="操作方式"><button data-v="touch">手機</button><button data-v="keys">鍵盤</button><button data-v="pad">手把</button></div>
    <div data-dev="touch">${TOUCH}</div><div data-dev="keys" hidden>${KEYS}</div><div data-dev="pad" hidden>${PAD}</div>
    <ul class="ilist" data-id="ilist"></ul></div>
  <ol class="moves">
    <li><h3>甩尾衝刺</h3><p><span data-dev="touch">轉彎時按住煞車，</span><span data-dev="keys" hidden>轉彎時按住空白鍵，</span><span data-dev="pad" hidden>轉彎時按住 A，</span>火花變色後放開就會衝，顏色越後面衝越久。</p><div class="spark"><i>藍</i><i>橘</i><i>粉</i></div></li>
    <li><h3>氮氣</h3><p>吃一顆藍色電池加 50%，甩尾甩出火花加 25%，騰空飛得越久加越多。氮氣條跑滿，道具框就多一個氮氣，<span data-dev="touch">點一下就衝</span><span data-dev="keys" hidden>按 Q 或 E 就衝</span><span data-dev="pad" hidden>按 X 或 B 就衝</span>，最多存兩個。</p></li>
    <li><h3>道具賽</h3><p>撞道具箱抽一個，抽到氮氣就是整條加滿。兩個道具框各用各的，想先用哪一個都可以。名次越後面，越容易抽到翻盤的好東西；領先的時候，攻擊會改打後面的車。</p></li>
    <li><h3>被瞄準了</h3><p>畫面上方跳出圖示、腳下出現紅圈，就是有人鎖定你。圈圈縮到底之前打開泡泡盾，就能擋掉。</p></li>
    <li><h3>火箭起步</h3><p>第三顆紅燈亮起，再催油門。</p></li>
  </ol>
</div>`;

const DASH = (el, v) => {
  el.style.strokeDasharray = `${v.toFixed(1)} 200`;
  el.style.opacity = v > 0.4 ? 1 : 0;
};

/** 煞車的外框：甩尾蓄力 */
export class Controls {
  constructor(root) {
    this.root = root;
    const q = root.querySelector('button.p-brake').parentElement;
    this.brake = q.querySelector('.p-brake');
    this.dLv = [...this.brake.querySelectorAll('.lv')];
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
    const c = Math.round(S.charge * 20) / 20;
    if (L.c !== c) {
      L.c = c;
      this.dLv.forEach((e, i) => DASH(e, Math.min(1, Math.max(0, c - i)) * 31.3));
      this.brake.dataset.lv = Math.floor(c);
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
