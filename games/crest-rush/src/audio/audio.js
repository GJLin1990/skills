// 音效由 ZzFX 即時合成；配樂在 music.js。沒有任何音檔。
import { ZZFX } from 'zzfx';
import { Music } from './music.js';
import { clamp } from '../sim/world.js';

const SR = 44100;
const Z = (...p) => ZZFX.buildSamples(...p);

// ZzFX 參數順序：volume, randomness, frequency, attack, sustain, release, shape, shapeCurve,
// slide, deltaSlide, pitchJump, pitchJumpTime, repeat, noise, modulation, bitCrush, delay, sustainVolume, decay, tremolo, filter
const SFX = {
  tick: () => Z(0.5, 0, 660, 0, 0.01, 0.05, 1, 1.4),
  ok: () => Z(0.7, 0, 523.25, 0, 0.05, 0.16, 1, 1.6, 0, 0, 261.6, 0.05, 0, 0, 0, 0, 0, 0.7, 0.02),
  back: () => Z(0.55, 0, 440, 0, 0.03, 0.1, 1, 1.4, 0, 0, -110, 0.04),
  beep: () => Z(0.9, 0, 440, 0.004, 0.13, 0.12, 1, 1.2, 0, 0, 0, 0, 0, 0, 0, 0, 0.03, 0.8, 0.02),
  go: () => Z(1, 0, 880, 0.004, 0.38, 0.32, 1, 1.1, 0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.8, 0.04),
  pickup: () => Z(0.8, 0.02, 1046.5, 0.002, 0.05, 0.36, 0, 1, 0, 0, 523.25, 0.055, 0, 0, 0, 0, 0.07, 0.6, 0.05),
  nitro: () => Z(1, 0.05, 130, 0.03, 0.18, 0.6, 2, 1.8, 5, -4, 0, 0, 0, 1.1, 0, 0, 0, 0.7, 0.1, 0, 1500),
  mini: () => Z(0.9, 0.05, 260, 0.01, 0.08, 0.34, 2, 1.5, 9, -14, 0, 0, 0, 0.5, 0, 0, 0, 0.7, 0.05, 0, 2400),
  lv1: () => Z(0.55, 0, 587.3, 0.002, 0.04, 0.13, 1, 1.3, 4),
  lv2: () => Z(0.6, 0, 784, 0.002, 0.04, 0.15, 1, 1.3, 5),
  lv3: () => Z(0.7, 0, 1046.5, 0.002, 0.06, 0.24, 1, 1.3, 6, 0, 261.6, 0.06),
  splash: () => Z(1, 0.2, 520, 0.015, 0.07, 0.55, 4, 1.6, -3, 0.5, 0, 0, 0, 3.5, 0, 0, 0, 0.5, 0.12, 0, 1900),
  splashBig: () => Z(1.3, 0.2, 240, 0.02, 0.14, 0.95, 4, 1.4, -1.5, 0.2, 0, 0, 0, 3, 0, 0, 0.09, 0.5, 0.2, 0, 1300),
  rock: () => Z(1.5, 0.1, 82, 0.002, 0.04, 0.3, 4, 1.7, -2, 0, 0, 0, 0, 1.4, 0, 0.12, 0, 0.6, 0.05, 0, 900),
  buoy: () => Z(1.1, 0.06, 176, 0.002, 0.05, 0.3, 0, 1.6, -5, 0.6, 70, 0.04, 0, 0, 0, 0, 0, 0.5, 0.06),
  clack: () => Z(1.2, 0.12, 190, 0.001, 0.02, 0.15, 3, 1.5, -6, 0, 0, 0, 0, 0.7, 0, 0.05, 0, 0.6, 0.03, 0, 1700),
  respawn: () => Z(0.8, 0, 330, 0.02, 0.12, 0.3, 0, 1, 6, 0, 165, 0.08, 0, 0, 0, 0, 0.06, 0.7, 0.05),
  lap: () => Z(0.9, 0, 784, 0.003, 0.14, 0.42, 1, 1.3, 0, 0, 392, 0.1, 0, 0, 0, 0, 0.09, 0.7, 0.05),
  final: () => Z(1, 0, 659.3, 0.003, 0.3, 0.5, 1, 1.2, 0, 0, 329.6, 0.12, 0.24, 0, 0, 0, 0.1, 0.7, 0.05),
  wrong: () => Z(0.8, 0, 220, 0.003, 0.14, 0.12, 5, 0.6, 0, 0, -55, 0.09, 0, 0, 0, 0, 0, 0.7, 0.03, 0, 1500),
  win: () => Z(1, 0, 523.25, 0.004, 0.5, 0.9, 1, 1.2, 0, 0, 130.8, 0.13, 0, 0, 0, 0, 0.12, 0.7, 0.06),
};

/** 頭尾交叉淡化，做成無縫循環 */
function loopify(s, fade = 6000) {
  const n = s.length - fade;
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = i < fade ? s[i] * Math.sqrt(i / fade) + s[n + i] * Math.sqrt(1 - i / fade) : s[i];
  return o;
}

export class GameAudio {
  constructor() {
    const c = (this.ctx = ZZFX.audioContext);
    ZZFX.volume = 1;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    this.master.connect(comp).connect(c.destination);
    this.sfxBus = c.createGain();
    this.loopBus = c.createGain();
    this.musicBus = c.createGain();
    this.sfxBus.connect(this.master);
    this.loopBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.vol = { sfx: 0.8, music: 0.5 };
    this.cache = new Map();
    this.voices = 0;
    this.loops = null;
    this.duck = 1;
    try {
      this.score = new Music(c, this.musicBus);
    } catch (e) {
      console.warn('配樂沒有啟用，音效照常', e);
    }
    this.apply();
  }

  apply(v = this.vol) {
    this.vol = v;
    this.sfxBus.gain.value = v.sfx * 0.62;
    this.loopBus.gain.value = v.sfx * 0.5;
    this.musicBus.gain.value = v.music * 0.34;
  }

  unlock() {
    if (this.ctx.state !== 'running') this.ctx.resume?.().catch(() => {});
    if (!this.loops) this.#startLoops();
  }

  suspend(on) {
    if (on) this.ctx.suspend?.().catch(() => {});
    else this.ctx.resume?.().catch(() => {});
  }

  /** 依名稱播放；distance 讓遠處的聲音變小 */
  play(name, vol = 1, rate = 1, pan = 0) {
    if (this.ctx.state !== 'running' || this.voices > 18 || vol < 0.02) return;
    let s = this.cache.get(name);
    if (!s) this.cache.set(name, (s = SFX[name]()));
    const src = ZZFX.playSamples([s], vol, rate, clamp(pan, -1, 1));
    src.gainNode.disconnect();
    src.gainNode.connect(this.sfxBus);
    this.voices++;
    src.onended = () => {
      this.voices--;
      src.gainNode.disconnect();
    };
  }

  #loop(samples, filterHz, type = 'lowpass') {
    const src = ZZFX.playSamples([samples], 0, 1, 0, true);
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = filterHz;
    src.gainNode.disconnect();
    src.gainNode.gain.value = 0;
    src.gainNode.connect(f).connect(this.loopBus);
    return { src, gain: src.gainNode.gain, rate: src.playbackRate, freq: f.frequency };
  }

  /** 引擎、水聲、風聲的波形（比較花時間，載入時先算） */
  #loopSamples() {
    if (this.raw) return this.raw;
    // 引擎：整數週期，天然無縫
    const per = 800;
    const eng = Z(0.55, 0, SR / per, 0, (per * 24) / SR, 0, 2, 1.35).slice(per * 2, per * 20);
    const buzz = Z(0.4, 0, SR / (per / 4), 0, (per * 24) / SR, 0, 3, 0.8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 2600).slice(per * 6, per * 20);
    const water = loopify(Z(0.9, 0, 900, 0, 2.6, 0, 4, 1.5, 0, 0, 0, 0, 0, 6, 0, 0, 0, 1, 0, 0, 2600));
    const wind = loopify(Z(0.9, 0, 300, 0, 3.1, 0, 4, 1.1, 0, 0, 0, 0, 0, 9, 0, 0, 0, 1, 0, 0, 700));
    return (this.raw = { eng, buzz, water, wind });
  }

  /** 要等玩家點過畫面才能啟動，否則瀏覽器會擋 */
  #startLoops() {
    const { eng, buzz, water, wind } = this.#loopSamples();
    this.loops = {
      eng: this.#loop(eng, 900),
      buzz: this.#loop(buzz, 1500),
      water: this.#loop(water, 3200),
      wind: this.#loop(wind, 800),
      nitro: this.#loop(water, 1100),
      sea: this.#loop(wind, 420),
    };
  }

  /** 每幀依玩家狀態調整循環音 */
  drive(s, dt) {
    const L = this.loops;
    if (!L) return;
    const now = this.ctx.currentTime;
    const set = (p, v, k = 0.06) => p.setTargetAtTime(v, now, k);
    const on = s ? 1 : 0;
    const sp = s ? clamp(s.speed / 34, 0, 1.4) : 0;
    const thr = s ? s.throttle : 0;
    const air = s?.air ? 1 : 0;
    const nitro = s?.nitro ?? 0;
    const rev = 0.75 + sp * 1.25 + thr * 0.28 + air * 0.42 + nitro * 0.3 + (s?.drift ? 0.12 : 0);
    set(L.eng.rate, rev);
    set(L.buzz.rate, rev);
    set(L.eng.freq, 480 + sp * 1300 + thr * 500 + nitro * 900);
    set(L.eng.gain, on * (0.13 + thr * 0.11 + sp * 0.05));
    set(L.buzz.gain, on * (0.015 + thr * 0.035 + nitro * 0.03));
    set(L.water.gain, on * (1 - air) * sp * (0.12 + (s?.slip ?? 0) * 0.34));
    set(L.water.rate, 0.75 + sp * 0.4);
    set(L.wind.gain, on * sp * sp * 0.17);
    set(L.wind.rate, 0.8 + sp * 0.7);
    set(L.nitro.gain, on * nitro * 0.4, 0.05);
    set(L.nitro.rate, 0.55 + nitro * 0.3);
    set(L.sea.gain, 0.12);
    void dt;
  }

  /* ------------------------------------------------------------ 音樂 */
  music(mode) {
    this.score?.play(mode);
  }

  /** 循環音與配樂的取樣先算好（載入畫面時呼叫），每算一點就讓出主執行緒 */
  async prepare() {
    this.#loopSamples();
    let t = performance.now();
    while (this.score?.prepare()) {
      if (performance.now() - t < 14) continue;
      await new Promise((r) => setTimeout(r));
      t = performance.now();
    }
  }

  /** 每幀呼叫 */
  tickMusic(s) {
    if (!this.score || this.ctx.state !== 'running') return;
    this.score.react(s ? { nitro: s.nitro, air: s.air } : undefined);
    this.score.tick();
  }
}
export const SFX_NAMES = Object.keys(SFX);
