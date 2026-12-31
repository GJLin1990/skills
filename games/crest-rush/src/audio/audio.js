// 音效與音樂：所有聲音都由 ZzFX 即時合成，沒有任何音檔。
import { ZZFX } from 'zzfx';
import { clamp, lerp } from '../sim/world.js';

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

const note = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI

// 十六小節，D 大調。A 段輕快、B 段往上推
const LEAD = [
  '78 . 81 . 83 81 . 78', '74 . 78 . 76 . 74 71', '74 . 71 74 . 76 . 79', '76 . . 73 76 . 81 .',
  '78 . 81 . 86 . 83 81', '78 . 76 78 . 74 . .', '79 . 78 . 76 . 74 .', '76 . 78 . 76 . . .',
  '79 . . 76 79 . 83 .', '81 . . 78 81 . 85 .', '83 . 81 . 79 . 78 .', '76 . 78 . 79 . 81 .',
  '83 . . 78 83 . 86 .', '85 . . 81 85 . 88 .', '86 . 83 . 79 . 83 .', '81 . . . 81 83 85 .',
].map((b) => b.split(' ').map((x) => (x === '.' ? 0 : +x)));
const CHORD = [[50, 66, 69, 74], [47, 62, 66, 71], [43, 62, 67, 71], [45, 61, 64, 69], [50, 66, 69, 74], [47, 62, 66, 71], [43, 62, 67, 71], [45, 61, 64, 69], [52, 64, 67, 71], [54, 66, 69, 73], [43, 62, 67, 71], [45, 64, 69, 73], [47, 66, 71, 74], [45, 64, 69, 73], [43, 62, 67, 74], [45, 61, 64, 69]];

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
    this.apply();
  }

  apply(v = this.vol) {
    this.vol = v;
    this.sfxBus.gain.value = v.sfx * 0.62;
    this.loopBus.gain.value = v.sfx * 0.5;
    this.musicBus.gain.value = v.music * 0.36;
  }

  unlock() {
    if (this.ctx.state !== 'running') this.ctx.resume?.().catch(() => {});
    if (!this.loops) this.#buildLoops();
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

  #buildLoops() {
    // 引擎：整數週期，天然無縫
    const per = 800;
    const eng = Z(0.55, 0, SR / per, 0, (per * 24) / SR, 0, 2, 1.35).slice(per * 2, per * 20);
    const buzz = Z(0.4, 0, SR / (per / 4), 0, (per * 24) / SR, 0, 3, 0.8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 2600).slice(per * 6, per * 20);
    const water = loopify(Z(0.9, 0, 900, 0, 2.6, 0, 4, 1.5, 0, 0, 0, 0, 0, 6, 0, 0, 0, 1, 0, 0, 2600));
    const wind = loopify(Z(0.9, 0, 300, 0, 3.1, 0, 4, 1.1, 0, 0, 0, 0, 0, 9, 0, 0, 0, 1, 0, 0, 700));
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
  #buf(key, make) {
    let b = this.cache.get(key);
    if (!b) {
      const s = make();
      b = this.ctx.createBuffer(1, s.length, SR);
      b.getChannelData(0).set(s);
      this.cache.set(key, b);
    }
    return b;
  }

  #hit(buf, t, vol, pan = 0) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    const p = new StereoPannerNode(this.ctx, { pan });
    s.connect(g).connect(p).connect(this.musicBus);
    s.start(t);
  }

  music(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.beat = 0;
    this.next = 0;
  }

  /** 每幀呼叫：提前 0.25 秒排好音符 */
  tickMusic() {
    if (!this.mode || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (!this.next || this.next < now - 0.4) this.next = now + 0.06;
    const bpm = { title: 104, race: 136, final: 146, result: 112 }[this.mode];
    const step = 60 / bpm / 2;
    while (this.next < now + 0.25) {
      this.#step(this.beat, this.next, step);
      this.beat = (this.beat + 1) % 128;
      this.next += step;
    }
  }

  #step(i, t, step) {
    const bar = (i >> 3) % 16;
    const e = i % 8;
    const calm = this.mode === 'title' || this.mode === 'result';
    const pluck = (n, v, pan) => this.#hit(this.#buf('p' + n, () => Z(0.8, 0, note(n), 0.002, 0.02, 0.42, 0, 1.4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.45, 0.09)), t, v, pan);
    const pad = (n, v, pan) => this.#hit(this.#buf('c' + n, () => Z(0.5, 0, note(n), 0.004, 0.03, 0.2, 1, 1.2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.05)), t, v, pan);
    const bass = (n, v) => this.#hit(this.#buf('b' + n, () => Z(0.9, 0, note(n), 0.004, 0.09, 0.12, 1, 1.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0.05)), t, v);
    const ch = CHORD[bar];
    const lead = LEAD[bar][e];
    if (lead && !(calm && bar % 4 === 3 && e > 4)) {
      pluck(lead, calm ? 0.4 : 0.5, 0.12);
      if (!calm) pluck(lead - 12, 0.18, -0.2);
    }
    if (calm ? e === 0 || e === 3 || e === 6 : [0, 2, 3, 5, 6].includes(e)) bass(ch[0] - (e === 6 ? 0 : 0) + (e === 5 || e === 6 ? 12 : 0), calm ? 0.42 : 0.6);
    if (e % 2 === 1 || calm) pad(ch[1 + (calm ? e % 3 : (e >> 1) % 3)], calm ? 0.16 : 0.24, e % 4 < 2 ? -0.35 : 0.35);
    const kick = () => this.#hit(this.#buf('k', () => Z(1.2, 0, 118, 0.001, 0.03, 0.16, 0, 1.2, -22, 5)), t, 0.7);
    const snare = (v) => this.#hit(this.#buf('s', () => Z(0.9, 0, 320, 0.001, 0.02, 0.13, 4, 1.4, -4, 0, 0, 0, 0, 5, 0, 0, 0, 0.6, 0.03, 0, -900)), t, v);
    const hat = (v) => this.#hit(this.#buf('h', () => Z(0.6, 0, 5200, 0.001, 0.004, 0.035, 4, 1.3, 0, 0, 0, 0, 0, 9, 0, 0, 0, 0.5, 0.01, 0, -5200)), t, v, 0.25);
    if (calm) {
      if (e === 0) kick();
      if (e % 2 === 0) hat(0.12);
      if (e === 4) snare(0.12);
    } else {
      if (e === 0 || e === 4 || (e === 3 && bar % 2)) kick();
      if (e === 2 || e === 6) snare(0.42);
      hat(e % 2 ? 0.26 : 0.14);
      if (bar % 8 === 7 && e > 4) snare(0.3);
    }
    void step;
  }
}
export const SFX_NAMES = Object.keys(SFX);
void lerp;
