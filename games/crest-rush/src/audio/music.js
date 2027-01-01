// 配樂：八首錄好的歌，一個畫面一首。標題有人聲，七張地圖是純音樂。
// 標題曲用 ACE-Step 1.5（MIT 授權）做的（tools/music/build.py）；七張地圖的旋律是自己寫的譜，用取樣樂器演奏（tools/music/compose.py）。
// 每個檔案都是「前面多一點＋循環本體＋接回開頭的一小段」，所以從 end 跳回 start 聽不出接縫，
// 也不怕各家瀏覽器解 MP3 時前面多出幾毫秒。
import title from '../assets/music/title.mp3?inline';
import forest from '../assets/music/forest.mp3?inline';
import city from '../assets/music/city.mp3?inline';
import tale from '../assets/music/tale.mp3?inline';
import sea from '../assets/music/sea.mp3?inline';
import huadong from '../assets/music/huadong.mp3?inline';
import egypt from '../assets/music/egypt.mp3?inline';
import ruins from '../assets/music/ruins.mp3?inline';
import CUES from '../assets/music/cues.json';

const FILES = { title, forest, city, tale, sea, huadong, egypt, ruins };
/** 解碼後的取樣率：手機喇叭聽不出差別，記憶體省一半。地圖的歌長但音色柔，可以再低一點 */
const RATE = { title: 32000, map: 24000 };

export class Music {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = Math.min(19000, ctx.sampleRate * 0.45);
    this.filter.Q.value = 0.7;
    this.filter.connect(this.out).connect(out);
    this.songs = new Map(); // 歌名 → 解碼好的聲音（或還在解碼的承諾）
    this.mode = null;
  }

  /** 先把歌解碼好。標題那首一直留著，地圖的歌只留最近一首，手機記憶體才夠 */
  load(key) {
    if (!FILES[key]) return Promise.resolve();
    const had = this.songs.get(key);
    if (had) return Promise.resolve(had);
    for (const k of this.songs.keys()) if (k !== 'title' && k !== this.key && key !== 'title') this.songs.delete(k);
    const url = FILES[key];
    const bin = atob(url.slice(url.indexOf(',') + 1));
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const job = new Promise((ok, no) => {
      let dec = this.ctx;
      try {
        const C = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
        dec = new C(2, 1, RATE[key] ?? RATE.map);
      } catch {
        // 太舊的瀏覽器不支援這麼低，就用裝置自己的取樣率解
      }
      setTimeout(no, 9000, new Error('解碼逾時')); // 不讓一首歌卡住整個載入
      dec.decodeAudioData(u8.buffer, ok, no);
    })
      .then((b) => {
        if (this.songs.get(key) === job) this.songs.set(key, b);
        return b;
      })
      .catch((e) => {
        this.songs.delete(key);
        console.warn('這首歌放不出來，遊戲照常', key, e);
      });
    this.songs.set(key, job);
    return job;
  }

  /** mode：title 標題、select 選角與嗆聲、race 比賽、final 最後一圈、result 結算、null 安靜 */
  play(mode, map = 'sea') {
    const key = mode === 'title' ? 'title' : FILES[map] ? map : 'sea';
    if (this.mode === mode && (!mode || this.key === key)) return;
    const was = this.mode;
    this.mode = mode;
    if (!mode) return this.#stop(0.25);
    this.race = mode === 'race' || mode === 'final';
    this.want = 0;
    const same = this.key === key && this.src;
    this.key = key;
    // 選角到比賽從頭放；最後一圈接著放，只是變快變高
    if (same && mode === 'final') {
      this.src.playbackRate.setTargetAtTime(CUES[key].final, this.ctx.currentTime, 0.25);
      return;
    }
    if (same && mode === 'result' && was !== null) {
      this.src.playbackRate.setTargetAtTime(1, this.ctx.currentTime, 0.3);
      this.#level();
      return;
    }
    this.#stop(mode === 'race' ? 0.05 : 0.35);
    const go = (b) => {
      if (!b || this.key !== key || this.mode === null || this.src) return;
      const c = CUES[key];
      const s = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      s.buffer = b;
      s.loop = true;
      s.loopStart = c.start;
      s.loopEnd = c.end;
      s.playbackRate.value = this.mode === 'final' ? c.final : 1;
      s.connect(g).connect(this.filter);
      const t = this.ctx.currentTime;
      g.gain.setValueAtTime(this.race ? 1 : 0, t);
      if (!this.race) g.gain.linearRampToValueAtTime(1, t + 0.4);
      s.start(t, this.race ? c.go : c.start);
      this.src = s;
      this.env = g;
      this.#level(true);
    };
    const b = this.songs.get(key);
    if (b && !b.then) go(b);
    else this.load(key).then(go);
  }

  /** 選角時小動物要講話，音樂退到後面 */
  #level(now = false) {
    const v = (CUES[this.key].gain ?? 1) * ({ select: 0.6, result: 0.8 }[this.mode] ?? 1);
    if (now) this.out.gain.value = v;
    else this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.2);
  }

  #stop(fade) {
    const { src, env } = this;
    if (!src) return;
    const t = this.ctx.currentTime;
    env.gain.cancelScheduledValues(t);
    env.gain.setTargetAtTime(0, t, fade / 3);
    src.stop(t + fade + 0.05);
    src.onended = () => env.disconnect();
    this.src = this.env = null;
  }

  /** 遊戲狀態：騰空時悶住，落水那一下再放開；開氮氣時整個打開 */
  react({ nitro = 0, air = 0 } = {}) {
    if (!this.mode) return;
    const top = this.ctx.sampleRate * 0.45;
    const want = Math.min(top, this.mode === 'select' ? 5200 : !this.race ? 19000 : air ? 700 : nitro ? 19000 : 14000);
    if (want === this.want) return;
    this.want = want;
    this.filter.frequency.setTargetAtTime(want, this.ctx.currentTime, air ? 0.09 : 0.05);
    this.filter.Q.setTargetAtTime(air ? 2.4 : 0.7, this.ctx.currentTime, 0.08);
  }
}
