// 每張地圖自己的檔案：模型、歌、加載畫面的照片。
// 單一檔案版（release/ZOOM.html）全部包在裡面；網站版（dist/web）分開放，要玩哪張才下載哪張，朋友的手機第一次打開才不用等。
import huadong from './assets/huadong.bin?url';
import egypt from './assets/egypt.bin?url';
import ruins from './assets/ruins.bin?url';
import snow from './assets/snow.bin?url';
import city from './assets/city.bin?url';
import forest from './assets/forest.bin?url';

const BIN = { huadong, egypt, ruins, snow, city, forest }; // 童話、海上和大家都用得到的是另一包，直接包在遊戲裡
const SONG = import.meta.glob('./assets/music/*.mp3', { eager: true, query: '?url', import: 'default' });
const PIC = import.meta.glob('./assets/load/*.jpg', { eager: true, query: '?url', import: 'default' });
export const songOf = (id) => SONG[`./assets/music/${id}.mp3`];
export const picsOf = (id) => Object.keys(PIC).filter((k) => k.includes(`/${id}-`)).map((k) => PIC[k]);

const inside = (url) => url.startsWith('data:');
const SHELF = 'zoom-files'; // 下載過的留在瀏覽器裡，下次直接拿。檔名帶內容的指紋，改過的檔案就是新名字
const TRY = 4;
const got = new Map(); // url → 下載好的內容，或還在下載的承諾

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let shelf;
const opened = () => (shelf ??= Promise.resolve().then(() => caches.open(SHELF)).then(tidy).catch(() => null)); // 無痕視窗或內嵌網頁可能不給用，沒有也能玩

/** 舊版留下的檔案清掉，不佔朋友手機的空間 */
async function tidy(c) {
  const live = new Set([...Object.values(BIN), ...Object.values(SONG), ...Object.values(PIC)].map((u) => new URL(u, document.baseURI).href));
  for (const r of await c.keys()) if (!live.has(r.url)) await c.delete(r);
  return c;
}

/** 把回應讀完；tell(這次多了幾個位元組, 總共多大) */
async function drain(res, tell) {
  if (!tell || !res.body?.getReader) return new Uint8Array(await res.arrayBuffer());
  const all = (!res.headers.get('content-encoding') && +res.headers.get('content-length')) || 1.5e6; // 壓縮過的算不出來，抓個大概
  const parts = [];
  let n = 0;
  for (let r = res.body.getReader(), q; !(q = await r.read()).done; ) {
    parts.push(q.value);
    n += q.value.length;
    tell(q.value.length, all);
  }
  const u = new Uint8Array(n);
  let p = 0;
  for (const a of parts) (u.set(a, p), (p += a.length));
  return u;
}

async function download(url, tell) {
  const c = await opened();
  const had = await c?.match(url).catch(() => null);
  if (had) return new Uint8Array(await had.arrayBuffer());
  for (let i = 0; ; i++) {
    let sum = 0;
    const stop = new AbortController();
    let t = setTimeout(() => stop.abort(), 15000); // 十五秒完全沒有進度才算斷線，慢慢來的不打斷
    try {
      const res = await fetch(url, { signal: stop.signal });
      if (!res.ok) throw new Error(`${res.status}`);
      const u = await drain(res, (n, all) => {
        clearTimeout(t);
        t = setTimeout(() => stop.abort(), 15000);
        sum += n;
        tell?.(n, all);
      });
      c?.put(url, new Response(u)).catch(() => {});
      return u;
    } catch (e) {
      if (sum) tell?.(-sum, 1.5e6);
      if (i + 1 >= TRY) throw new Error(`下載不到 ${url.split('/').pop()}（${e.message}）`);
      await wait(500 * 2 ** i);
    } finally {
      clearTimeout(t);
    }
  }
}

/** 拿一個檔案的內容。包在遊戲裡的馬上就有 */
export function bytes(url, tell) {
  if (inside(url)) {
    const s = atob(url.slice(url.indexOf(',') + 1));
    const u = new Uint8Array(s.length);
    for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i);
    return Promise.resolve(u);
  }
  let j = got.get(url);
  if (!j) {
    got.set(url, (j = download(url, tell)));
    j.catch(() => got.delete(url)); // 失敗的不留，下次再試
  }
  return j;
}

/** 這張地圖的模型。解開以後就交出去，不留兩份 */
const models = new Map();
export const packOf = (id) => models.get(id);
export const usedPack = (id) => models.set(id, null);
export const PACKED = Object.keys(BIN);

/** 進地圖前把它的模型準備好。tell(0～1)：下載到哪裡了，包在遊戲裡的不會叫 */
export async function need(id, tell) {
  const url = BIN[id];
  if (!url || models.has(id)) return;
  let n = 0;
  const u = await bytes(url, tell && ((d, all) => tell(Math.min(1, Math.max(0, (n += d)) / all))));
  got.delete(url);
  if (!models.has(id)) models.set(id, u);
}

/** 先偷偷下載：停在選角或等候室的時候，把等一下要用的拿好。失敗也沒關係，進去的時候會再試 */
export function fetchAhead(id) {
  need(id).catch(() => {});
  const s = songOf(id);
  if (s && !inside(s)) bytes(s).catch(() => {});
}
