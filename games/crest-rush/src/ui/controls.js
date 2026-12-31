// 觸控按鈕、圓形搖桿與「操作」圖解。比賽畫面和教學頁共用同一組圖形，看到的就是玩到的。

// 圓滾滾的糖果按鈕。外框就是儀表：衝刺是氮氣條，煞車是甩尾的三段蓄力
const BOLT = 'M56 18 34 47h13l-6 22 25-31H52z';
/** 格子裡的氮氣圖案：跟路上撿的藍色電池一樣 */
export const NITRO = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#3aa4ff"/><stop offset="1" stop-color="#0b62e0"/></linearGradient></defs><rect width="100" height="100" fill="#c4e6ff"/><rect x="38" y="9" width="24" height="14" rx="5" fill="#ffc93a"/><rect x="21" y="22" width="58" height="66" rx="13" fill="url(#g)"/><rect x="28" y="33" width="7" height="42" rx="3.5" fill="#fff" opacity=".45"/><rect x="17" y="18" width="66" height="15" rx="7" fill="#fff"/><rect x="17" y="78" width="66" height="14" rx="7" fill="#fff"/><path d="${BOLT}" transform="translate(2 8.500) scale(.96 1.02)" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>`)}`;
const ICON = {
  boost: `<path d="${BOLT}"/>`,
  brake: '<path class="pedal" d="M27 22H73L77 27 71 57H29L23 27Z"/><path class="grip" d="M39 29v21M50 29v21M61 29v21"/>',
};
const arc = (cls = '') => `<circle class="lv${cls}" cx="50" cy="50" r="42" pathLength="100" transform="rotate(-90 50 50)"/>`;
const RING = { boost: arc(), brake: [0, 1, 2].map((i) => arc(` s${i}`)).join('') };
// 外層是感應範圍，.v 才是看得到的圖
const face = (k, ico, label) => `<span class="v"><i class="candy"></i><svg viewBox="0 0 100 100" aria-hidden="true">${RING[k] ? `<circle class="track" cx="50" cy="50" r="42"/>${RING[k]}<circle class="rim" cx="50" cy="50" r="48"/>` : ''}<g class="ico">${ico}</g></svg>${label ? `<b>${label}</b>` : ''}</span>`;
const kbd = (k) => (k ? `<kbd>${k}</kbd>` : '');
const pad = (tag, k, hold, label, key) => `<${tag} class="pad p-${k}" data-hold="${hold}">${face(k, ICON[k], label)}${kbd(key)}</${tag}>`;
const slot = (i) => `<div class="slot s${i}" data-empty><i><img alt=""></i><b></b></div>`;

/** 右下角四格一樣大：上排是排隊中的道具（只看不按），下排衝刺和煞車。按衝刺就用掉最前面那一格 */
export const QUAD = `<div class="quad"><div class="slots" data-id="slots">${slot(0)}${slot(1)}</div>${pad('button', 'boost', 'nitro', '衝刺', 'SHIFT')}${pad('button', 'brake', 'brake', '煞車', 'SPACE')}</div>`;
const DEMO = `<div class="quad"><div class="slots">${slot(0).replace(' data-empty', '').replace('<img alt="">', `<img alt="" src="${NITRO}">`)}${slot(1)}</div>${pad('div', 'boost', '', '衝刺')}${pad('div', 'brake', '', '煞車')}</div>`.replace(/ data-hold="\w*"| aria-label="[^"]*"/g, '');

/** 圓形搖桿：球鈕是玩家選的小動物，手指往哪推牠就往哪跑 */
const CHEV = [['cu', 0], ['cr', 90], ['cd', 180], ['cl', 270]].map(([c, r]) => `<path class="${c}" transform="rotate(${r} 60 60)" d="M52 17l8-8 8 8z"/>`).join('');
export const STICK = `<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="plate" cx="60" cy="60" r="56"/><circle class="rim" cx="60" cy="60" r="56"/><circle class="well" cx="60" cy="60" r="36"/>${CHEV}</svg><div class="t-knob"></div>`;
const ARROW = { left: 'M59 26 35 50l24 24', right: 'M41 26l24 24-24 24' };
export const arrow = (k, label) => `<button class="pad p-${k}" data-hold="${k}" aria-label="${label}">${face(k, `<path d="${ARROW[k]}"/>`)}</button>`;

/* ------------------------------------------------ 操作圖解 */
const key = (cap, act, codes, cls = '') => `<div class="key ${cls}" data-code="${codes}"><b>${cap}</b><span>${act}</span></div>`;
const KEYS = `<div class="kbd">
  <div class="wasd">${key('W', '油門', 'KeyW ArrowUp', 'k-w')}${key('A', '左轉', 'KeyA ArrowLeft')}${key('S', '煞車', 'KeyS ArrowDown')}${key('D', '右轉', 'KeyD ArrowRight')}</div>
  <div class="long">${key('SHIFT', '衝刺／用道具', 'ShiftLeft ShiftRight KeyJ KeyE', 'k-nitro')}${key('SPACE', '按住甩尾', 'Space', 'k-drift')}</div>
  <div class="misc">${key('V', '往後看', 'KeyV')}${key('R', '回賽道', 'KeyR')}${key('ESC', '暫停', 'Escape')}</div>
</div><p class="tip">方向鍵也可以開。現在就按按看，圖上的按鍵會跟著亮。</p>`;

const TOUCH = `<div class="phone">
  <div class="t-stick demo">${STICK}</div>
  ${DEMO}
  <p class="cap c-steer"><b>左手</b>前推油門，後拉倒車</p>
  <p class="cap c-act"><b>右手</b>衝刺也是用道具，煞車是甩尾</p>
</div><p class="tip">手指放在左下任何地方，搖桿都會跟過來。</p>`;

const PAD = `<svg class="gamepad" viewBox="0 0 480 220" aria-hidden="true">
  <path class="g-body" d="M150 58h180c34 0 52 18 61 52l14 54c6 26-22 42-41 22l-34-36H150l-34 36c-19 20-47 4-41-22l14-54c9-34 27-52 61-52z"/>
  <path class="g-t" data-b="6" d="M122 57l12-23h46l8 23z"/><path class="g-t hot" data-b="7" d="M358 57l-12-23h-46l-8 23z"/>
  <circle class="g-s" cx="150" cy="96" r="21"/><path class="g-l" d="M134 96h32M140 90l-6 6 6 6M160 90l6 6-6 6"/>
  <circle class="g-s dim" cx="284" cy="134" r="18"/>
  <circle class="g-b y" data-b="3" cx="332" cy="76" r="11"/><circle class="g-b x" data-b="2" cx="311" cy="97" r="11"/><circle class="g-b b" data-b="1" cx="353" cy="97" r="11"/><circle class="g-b a" data-b="0" cx="332" cy="118" r="11"/>
  <rect class="g-m" data-b="9" x="250" y="88" width="18" height="10" rx="5"/><rect class="g-m dim" x="212" y="88" width="18" height="10" rx="5"/>
  <g class="g-line"><path d="M136 32 100 20H86M344 32l36-12h14M129 96H72M321 104l-8 62h85M343 118h55M259 98v70"/></g>
  <g class="g-tx"><text x="80" y="25" text-anchor="end">LT 煞車</text><text x="400" y="25">RT 油門</text><text x="66" y="101" text-anchor="end">轉向</text><text x="404" y="123">A 甩尾</text><text x="404" y="171">X 衝刺／用道具</text><text x="259" y="184" text-anchor="middle">暫停</text></g>
</svg><p class="tip">接上手把按任一顆鍵，就會自動使用。</p>`;

export const HOW = `<div class="how">
  <div class="dev"><div class="seg" data-seg="device" role="radiogroup" aria-label="操作方式"><button data-v="touch">手機</button><button data-v="keys">鍵盤</button><button data-v="pad">手把</button></div>
    <div data-dev="touch">${TOUCH}</div><div data-dev="keys" hidden>${KEYS}</div><div data-dev="pad" hidden>${PAD}</div>
    <ul class="ilist" data-id="ilist"></ul></div>
  <ol class="moves">
    <li><h3>甩尾衝刺</h3><p><span data-dev="touch">轉彎時按住煞車，</span><span data-dev="keys" hidden>轉彎時按住空白鍵，</span><span data-dev="pad" hidden>轉彎時按住 A，</span>火花變色後放開就會衝，顏色越後面衝越久。</p><div class="spark"><i>藍</i><i>橘</i><i>粉</i></div></li>
    <li><h3>氮氣</h3><p>甩尾、撿藍色電池、騰空都會累積氮氣，飛得越久加越多。衝刺鈕的外框繞滿一圈，就得到一個氮氣，最多存兩個。</p></li>
    <li><h3>道具賽</h3><p>撞道具箱抽一個，抽到氮氣就是整條加滿。按衝刺就用掉最前面那一格，先拿到的先用，不能挑。名次越後面，越容易抽到翻盤的好東西；領先的時候，攻擊會改打後面的車。</p></li>
    <li><h3>被瞄準了</h3><p>畫面上方跳出圖示、腳下出現紅圈，就是有人鎖定你。圈圈縮到底之前放出泡泡盾，就能擋掉。</p></li>
    <li><h3>路上的障礙</h3><p>撞到會彈開變慢，壓到泥巴水窪會拖速。地上一排點點，是牠們來回走的路線。</p></li>
    <li><h3>火箭起步</h3><p>第三顆紅燈亮起，再催油門。</p></li>
  </ol>
</div>`;

const DASH = (el, v) => {
  el.style.strokeDasharray = `${v.toFixed(1)} 200`;
  el.style.opacity = v > 0.4 ? 1 : 0;
};

/** 衝刺與煞車的外框：氮氣條、甩尾蓄力 */
export class Controls {
  constructor(root) {
    this.root = root;
    const q = root.querySelector('button.p-brake').parentElement;
    this.brake = q.querySelector('.p-brake');
    this.boost = q.querySelector('.p-boost');
    this.nLv = this.boost.querySelector('.lv');
    this.bLab = this.boost.querySelector('b');
    this.bIco = document.createElement('img');
    this.bIco.alt = '';
    this.bIco.className = 'nx';
    this.boost.querySelector('.v').append(this.bIco);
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
    // 衝的時候，外框是這一個氮氣還剩多少；平常是集到哪裡了
    const n = Math.round((S.nitroOn ? S.tank : S.nitro) * 100);
    if (L.n !== n) {
      L.n = n;
      DASH(this.nLv, n);
      this.boost.toggleAttribute('data-full', n >= 100);
    }
    const st = S.next && S.next !== 'snack' ? 'item' : S.nitroOn ? 'on' : S.next ? 'ready' : '';
    if (L.st !== st) this.boost.dataset.st = L.st = st;
  }

  /** 下一個要用的道具畫在衝刺鈕上 */
  next(icon) {
    if (this.nx === icon) return;
    this.nx = icon;
    this.boost.toggleAttribute('data-item', !!icon);
    if (icon) this.bIco.src = icon;
    this.bLab.textContent = icon ? '使用' : '衝刺';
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
