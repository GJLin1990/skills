// 鎖定橫版：遊戲永遠排在一個橫的框裡。
// 手機直拿 → 整個框轉 90 度（不靠系統旋轉，開著直向鎖定也有效）；電腦的窄視窗 → 上下留黑邊。
const MIN_ASPECT = 1.33;
const MIN_W = 640;
const MIN_H = 350;

/** w、h 是框內的排版尺寸；k 是縮放；rot 表示目前轉了 90 度；z 是整個網頁被手指放大了幾倍 */
export const frame = { w: 1280, h: 720, k: 1, x: 0, y: 0, rot: false, z: 1 };
const coarse = matchMedia('(pointer: coarse)');
const solo = matchMedia('(display-mode: standalone), (display-mode: fullscreen)');
let probe = null; // 一個看不見、鋪滿視窗的框：瀏覽器真正拿來排版的大小

/** 現在看得到的範圍 [寬, 高, 網頁被放大幾倍, 左, 上]。手機轉橫的那一下，瀏覽器常常只更新了寬或高其中一個，所以多問一個地方，再跟螢幕對一對 */
function view() {
  const V = window.visualViewport;
  if (V && V.scale > 1.01) return [V.width * V.scale, V.height * V.scale, V.scale, V.offsetLeft, V.offsetTop];
  let [w, h] = [innerWidth, innerHeight];
  if (coarse.matches) {
    const [lo, hi] = [Math.min(screen.width, screen.height), Math.max(screen.width, screen.height)];
    const odd = (a, b) => Math.abs(Math.max(a, b) - hi) + Math.abs(Math.min(a, b) - lo); // 跟整個螢幕差多少
    if (!probe) {
      probe = document.body.appendChild(document.createElement('div'));
      probe.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1';
    }
    const [a, b] = [probe.clientWidth, probe.clientHeight];
    if (a && Math.abs(a - w) > 2 && odd(a, b) < odd(w, h)) [w, h] = [a, b];
    // 全螢幕開著，卻說自己是正方形：長的那一邊還沒更新，照手機現在的拿法補上
    if (Math.abs(w - h) < 2 && hi > lo * 1.2 && Math.abs(w - lo) < 2 && (navigator.standalone || solo.matches)) {
      const flat = screen.orientation?.type ? screen.orientation.type.startsWith('landscape') : Math.abs(window.orientation ?? 0) === 90;
      [w, h] = flat ? [hi, lo] : [lo, hi];
    }
  }
  return [w, h, 1, 0, 0];
}
let used = ''; // 上一次排版用的範圍
const near = (v) => v.map((x) => Math.round(x * 50) / 50).join();

export function layout(el) {
  // 手機鍵盤彈出會改變視窗高度，打字時先不要重排
  const a = document.activeElement;
  if (coarse.matches && a instanceof HTMLInputElement && a.type === 'text' && frame.el) return false;
  // 網頁被放大時（有些 App 的瀏覽器擋不住），把遊戲反向縮小、貼齊看得到的範圍，畫面還是完整的
  const seen = view();
  used = near(seen);
  const [, , z, ox, oy] = seen;
  const vw = Math.max(1, seen[0]);
  const vh = Math.max(1, seen[1]);
  const rot = coarse.matches && vh > vw;
  const W = rot ? vh : vw;
  const full = rot ? vw : vh;
  const H = Math.min(full, W / MIN_ASPECT);
  const k = Math.min(1, W / MIN_W, H / MIN_H);
  const gap = (full - H) / 2;
  Object.assign(frame, { el, w: Math.round(W / k), h: Math.round(H / k), k, rot, z, x: rot ? vw - gap : 0, y: rot ? 0 : gap });
  el.style.width = `${frame.w}px`;
  el.style.height = `${frame.h}px`;
  el.style.transform = `translate(${ox + frame.x / z}px,${oy + frame.y / z}px)${rot ? ' rotate(90deg)' : ''}${k / z < 1 ? ` scale(${k / z})` : ''}`;
  el.toggleAttribute('data-rot', rot);
  return true;
}

/** 螢幕座標 → 框內座標 */
export function toFrame(e) {
  if (frame.z > 1) {
    const r = frame.el.getBoundingClientRect();
    const s = (frame.rot ? r.height : r.width) / frame.w;
    return frame.rot ? { x: (e.clientY - r.top) / s, y: (r.right - e.clientX) / s } : { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  }
  const dx = (e.clientX - frame.x) / frame.k;
  const dy = (e.clientY - frame.y) / frame.k;
  return frame.rot ? { x: dy, y: -dx } : { x: dx, y: dy };
}

/**
 * 視窗大小變了就重排。手機轉向時會連續報好幾次、有的還是半新半舊的尺寸，每次都照做畫面就會一直跳，
 * 所以：量到的大小停住不動了才排；常常在變，就等它停得更久再排。沒有通知也會自己定時量，不會卡在錯的大小。
 */
export function watch(relayout) {
  let last = near(view());
  let since = 0;
  let done = []; // 最近幾次重排的時間
  let soon = 0;
  const check = () => {
    const now = performance.now();
    const k = near(view());
    if (k !== last) {
      last = k;
      since = now;
    }
    if (k === used) return;
    done = done.filter((t) => now - t < 6000);
    const wait = done.length < 3 ? 90 : Math.min(1500, 250 * 2 ** (done.length - 3)); // 短短幾秒內一直變：等久一點
    if (now - since < wait) return void again();
    done.push(now);
    relayout();
  };
  const again = () => {
    clearTimeout(soon);
    soon = setTimeout(check, 50);
  };
  // 電腦拉視窗邊框：馬上跟著變
  addEventListener('resize', () => (coarse.matches ? again() : relayout()));
  addEventListener('orientationchange', again);
  window.visualViewport?.addEventListener('resize', again);
  window.visualViewport?.addEventListener('scroll', again);
  setInterval(check, 400);
}

/**
 * 兩隻手一起按的時候，手機會以為是要放大網頁：先擋住手勢；還是被放大了，就請瀏覽器縮回來（重排交給 watch）。
 * playing()：正在比賽，操作區不需要點擊或捲動
 */
export function lockZoom(playing) {
  const no = (e) => e.cancelable && e.preventDefault();
  const on = (t, f) => document.addEventListener(t, f, { passive: false });
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) on(t, no);
  on('touchstart', (e) => playing() && e.target.closest?.('.touch,.quad,canvas') && no(e));
  on('touchmove', (e) => (e.touches.length > 1 || (e.scale ?? 1) !== 1) && no(e));
  const V = window.visualViewport;
  const meta = document.querySelector('meta[name=viewport]');
  if (!V || !meta) return;
  let t = 0;
  let tries = 0; // 改這個設定本身也會讓瀏覽器重排，縮不回來就別一直試，不然畫面會抖個不停
  const check = () => {
    if (V.scale <= 1.01) return void (tries = 0);
    if (tries++ > 2) return;
    const { content } = meta;
    meta.content = content.replace('maximum-scale=1,', 'maximum-scale=1.001,');
    requestAnimationFrame(() => (meta.content = content));
  };
  V.addEventListener('resize', () => {
    clearTimeout(t);
    t = setTimeout(check, 120);
  });
}

/** 原生滑桿只認螢幕的左右方向，畫面轉 90 度時改由這裡處理 */
export function fixSlider(el) {
  const move = (e) => {
    if (!frame.rot || !el.hasPointerCapture(e.pointerId)) return;
    const r = el.getBoundingClientRect();
    const u = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    el.value = +el.min + (el.max - el.min) * u;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  el.addEventListener('pointerdown', (e) => {
    if (!frame.rot) return;
    el.setPointerCapture(e.pointerId);
    move(e);
  });
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', () => frame.rot && el.dispatchEvent(new Event('change', { bubbles: true })));
}

/** 支援的手機（多為 Android）順便全螢幕並鎖定系統方向；不支援就維持上面的旋轉方式 */
export async function lockLandscape() {
  if (!coarse.matches || document.fullscreenElement || !document.fullscreenEnabled || !screen.orientation?.lock) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('landscape');
  } catch {
    /* 內嵌頁面或 iOS 不允許，沒關係 */
  }
}
