// 鎖定橫版：遊戲永遠排在一個橫的框裡。
// 手機直拿 → 整個框轉 90 度（不靠系統旋轉，開著直向鎖定也有效）；電腦的窄視窗 → 上下留黑邊。
const MIN_ASPECT = 1.33;
const MIN_W = 640;
const MIN_H = 350;

/** w、h 是框內的排版尺寸；k 是縮放；rot 表示目前轉了 90 度；z 是整個網頁被手指放大了幾倍 */
export const frame = { w: 1280, h: 720, k: 1, x: 0, y: 0, rot: false, z: 1 };
const coarse = matchMedia('(pointer: coarse)');

export function layout(el) {
  // 手機鍵盤彈出會改變視窗高度，打字時先不要重排
  const a = document.activeElement;
  if (coarse.matches && a instanceof HTMLInputElement && a.type === 'text' && frame.el) return false;
  // 網頁被放大時（有些 App 的瀏覽器擋不住），把遊戲反向縮小、貼齊看得到的範圍，畫面還是完整的
  const V = window.visualViewport;
  const z = V && V.scale > 1.01 ? V.scale : 1;
  const vw = Math.max(1, z > 1 ? V.width * z : innerWidth);
  const vh = Math.max(1, z > 1 ? V.height * z : innerHeight);
  const rot = coarse.matches && vh > vw;
  const W = rot ? vh : vw;
  const full = rot ? vw : vh;
  const H = Math.min(full, W / MIN_ASPECT);
  const k = Math.min(1, W / MIN_W, H / MIN_H);
  const gap = (full - H) / 2;
  Object.assign(frame, { el, w: Math.round(W / k), h: Math.round(H / k), k, rot, z, x: rot ? vw - gap : 0, y: rot ? 0 : gap });
  el.style.width = `${frame.w}px`;
  el.style.height = `${frame.h}px`;
  const [ox, oy] = z > 1 ? [V.offsetLeft, V.offsetTop] : [0, 0];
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
 * 兩隻手一起按的時候，手機會以為是要放大網頁：先擋住手勢；還是被放大了就重排，再請瀏覽器縮回來。
 * playing()：正在比賽，操作區不需要點擊或捲動
 */
export function lockZoom(playing, relayout) {
  const no = (e) => e.cancelable && e.preventDefault();
  const on = (t, f) => document.addEventListener(t, f, { passive: false });
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) on(t, no);
  on('touchstart', (e) => playing() && e.target.closest?.('.touch,.quad,canvas') && no(e));
  on('touchmove', (e) => (e.touches.length > 1 || (e.scale ?? 1) !== 1) && no(e));
  const V = window.visualViewport;
  const meta = document.querySelector('meta[name=viewport]');
  const check = () => {
    if (V.scale <= 1.01 && frame.z === 1) return;
    relayout();
    if (V.scale <= 1.01 || !meta) return;
    const { content } = meta;
    meta.content = content.replace('maximum-scale=1,', 'maximum-scale=1.001,');
    requestAnimationFrame(() => (meta.content = content));
  };
  let t = 0;
  const later = () => {
    clearTimeout(t);
    t = setTimeout(check, 80);
  };
  V?.addEventListener('resize', later);
  V?.addEventListener('scroll', later);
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
