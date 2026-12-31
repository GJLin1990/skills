// 小動物的叫聲：CC0 錄音剪成一條帶子（tools/voices/build.py 產生，作者見 THIRD_PARTY_NOTICES.txt）。
import url from '../assets/voices.mp3?inline';

/** 每一聲在帶子上的 [起點, 長度]，單位秒 */
export const CLIPS = {
  shiba: [[0.09, 0.255], [0.435, 0.255], [0.779, 0.274], [1.143, 0.696]],
  sparrow: [[1.93, 0.351], [2.37, 0.351], [2.811, 0.333], [3.235, 0.316]],
  cavy: [[3.64, 0.5], [4.23, 0.528], [4.848, 0.486], [5.424, 0.514]],
  elephant: [[6.028, 1.12], [7.238, 1.05], [8.378, 0.37], [8.838, 0.7]],
  bear: [[9.628, 1.107], [10.825, 1.24], [12.155, 1.107]],
  cat: [[13.353, 0.52], [13.963, 0.471], [14.524, 0.64], [15.254, 1.0]],
};

/** 把帶子解碼成可以播放的緩衝 */
export async function loadVoices(ctx) {
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return new Promise((ok, no) => ctx.decodeAudioData(buf.buffer, ok, no));
}
