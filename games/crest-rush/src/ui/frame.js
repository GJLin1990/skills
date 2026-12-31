// 鎖定橫版：遊戲永遠排在一個橫的框裡。
// 手機直拿 → 整個框轉 90 度（不靠系統旋轉，開著直向鎖定也有效）；電腦的窄視窗 → 上下留黑邊。
const MIN_ASPECT = 1.33;
const MIN_W = 640;
const MIN_H = 350;

/** w、h 是框內的排版尺寸；k 是縮放；rot 表示目前轉了 90 度 */
export const frame = { w: 1280, h: 720, k: 1, x: 0, y: 0, rot: false };
const coarse = matchMedia('(pointer: coarse)');

export function layout(el) {
  // 手機鍵盤彈出會改變視窗高度，打字時先不要重排
  const a = document.activeElement;
  if (coarse.matches && a instanceof HTMLInputElement && a.type === 'text' && frame.el) return false;
  const vw = Math.max(1, innerWidth);
  const vh = Math.max(1, innerHeight);
  const rot = coarse.matches && vh > vw;
  const W = rot ? vh : vw;
  const full = rot ? vw : vh;
  const H = Math.min(full, W / MIN_ASPECT);
  const k = Math.min(1, W / MIN_W, H / MIN_H);
  const gap = (full - H) / 2;
  Object.assign(frame, { el, w: Math.round(W / k), h: Math.round(H / k), k, rot, x: rot ? vw - gap : 0, y: rot ? 0 : gap });
  el.style.width = `${frame.w}px`;
  el.style.height = `${frame.h}px`;
  el.style.transform = `translate(${frame.x}px,${frame.y}px)${rot ? ' rotate(90deg)' : ''}${k < 1 ? ` scale(${k})` : ''}`;
  el.toggleAttribute('data-rot', rot);
  return true;
}

/** 螢幕座標 → 框內座標 */
export function toFrame(e) {
  const dx = (e.clientX - frame.x) / frame.k;
  const dy = (e.clientY - frame.y) / frame.k;
  return frame.rot ? { x: dy, y: -dx } : { x: dx, y: dy };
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
