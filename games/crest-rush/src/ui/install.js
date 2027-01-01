// 放到主畫面：標題右上角的提醒，點開是一步一步的教學。
// iPhone 的瀏覽器不讓網頁全螢幕，只有從主畫面的圖示打開才行，所以特地教一下。
// 分三種情況：一般瀏覽器、Android 能直接跳出安裝視窗的、在 LINE、脆、IG 這些 App 裡面打開的（要先換到瀏覽器）。
const UA = navigator.userAgent;
const IN_APP = /Barcelona|Instagram|FBAN|FBAV|FB_IAB|\bLine\/|MicroMessenger|BytedanceWebview|musical_ly|TikTok/i.test(UA);
const AND = /Android/i.test(UA);
const IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const BARE = IOS && !/(Version|CriOS|FxiOS|EdgiOS|OPT)\/.*Safari/.test(UA); // iPhone 上沒有報上名字的，就是某個 App 自己開的網頁
const INSIDE = IN_APP || BARE || /; wv\)/.test(UA);
const solo = navigator.standalone === true || ['standalone', 'fullscreen', 'minimal-ui'].some((k) => matchMedia(`(display-mode: ${k})`).matches);
const icon = document.querySelector('link[rel="apple-touch-icon"]'); // 只有放在網站上的那一份才有圖示
const CAN = window.top === window && !!icon && !solo && (IOS || AND);
const BROWSER = AND ? 'Chrome' : 'Safari';

let ask = null; // Android 給的安裝視窗，只能用一次
let changed = () => {};
if (CAN && AND && !INSIDE) {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ask = e;
    changed();
  });
  addEventListener('appinstalled', () => {
    ask = null;
    changed(true);
  });
}

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const dots = (...p) => svg(p.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2"/>`).join(''));
const IC = {
  plus: svg('<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M12 8.2v7.6M8.200 12h7.600"/>'),
  share: svg('<path d="M12 15V3.800M8.200 7.300 12 3.500l3.800 3.800M8 10.500H5.500v10h13v-10H16"/>'),
  more: dots([5.5, 12], [12, 12], [18.5, 12]),
  menu: dots([12, 5.5], [12, 12], [12, 18.5]),
};
const ic = (k) => `<i>${IC[k]}</i>`;

export const PIN_BTN = `<button class="pin" data-act="pin" data-id="pin" hidden>${IC.plus}<span><b>放到主畫面</b><small>${AND ? '點圖示就全螢幕' : '才能全螢幕玩'}</small></span></button>`;
export const PIN_PAGE = `
<section class="screen modal" data-screen="pin" hidden>
  <div class="panel pins">
    <header><h2>放到主畫面</h2><button class="btn small" data-act="back">知道了</button></header>
    <div class="two">
      <div><p data-id="pinWhy"></p><ol data-id="pinSteps"></ol><button class="btn main" data-act="pinadd" data-id="pinAdd" hidden>放上去</button><button class="btn small" data-act="pincopy" data-id="pinCopy" hidden>複製網址</button></div>
      <figure><img alt="ZOOM 的圖示" data-id="pinIcon"><figcaption data-id="pinNote"></figcaption></figure>
    </div>
  </div>
</section>`;

/** el：介面元件；scored()：這台裝置上有沒有成績 */
export class Install {
  constructor(el, scored) {
    this.el = el;
    this.scored = scored;
    el.pin.hidden = !CAN;
    if (CAN) el.pinIcon.src = icon.href;
    changed = (done) => {
      if (done) el.pin.hidden = true;
      this.fill(done);
    };
  }

  fill(done = false) {
    const { el } = this;
    const one = !!ask && !INSIDE;
    el.pinWhy.textContent = done
      ? '放好了！去主畫面找 ZOOM 的圖示，點開就是全螢幕。'
      : INSIDE
        ? `現在是在別的 App 裡面打開的，要先換到 ${BROWSER} 才放得上去。`
        : one
          ? '按一下就好。以後點圖示打開，就是全螢幕。'
          : `從主畫面的圖示打開，就能全螢幕玩。跟著做${AND ? '兩' : '三'}步：`;
    const steps = done || one
      ? []
      : INSIDE
        ? [`點角落的 ${ic(AND ? 'menu' : 'more')}，選「用瀏覽器打開」`, `到了 ${BROWSER}，再點一次「放到主畫面」`]
        : AND
          ? [`點瀏覽器的 ${ic('menu')}`, '點「新增至主畫面」或「安裝應用程式」']
          : [`點「分享」${ic('share')}<small>沒看到的話，先點 ${ic('more')}</small>`, `往下滑，點「加入主畫面」${ic('plus')}`, '點右上角的「加入」'];
    el.pinSteps.innerHTML = steps.map((t) => `<li><span>${t}</span></li>`).join('');
    el.pinAdd.hidden = !one;
    el.pinCopy.hidden = !INSIDE || done;
    el.pinCopy.textContent = '複製網址';
    // iPhone 的圖示跟瀏覽器各記各的；Android 是同一份
    el.pinNote.textContent = IOS && !INSIDE && this.scored() ? '放好會長這樣。\n圖示裡的成績會從頭記。' : '放好會長這樣';
  }

  async add() {
    const a = ask;
    if (!a) return;
    ask = null;
    try {
      a.prompt();
      if ((await a.userChoice)?.outcome === 'accepted') return void changed(true);
    } catch {
      /* 視窗跳不出來，就改看步驟 */
    }
    this.fill();
  }

  async copy() {
    const url = document.querySelector('link[rel="canonical"]')?.href ?? location.origin + location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      this.el.pinCopy.textContent = `好了，貼到 ${BROWSER}`;
    } catch {
      this.el.pinWhy.textContent = `打開 ${BROWSER}，輸入 ${url.replace(/^https:\/\//, '')}`;
    }
  }
}
