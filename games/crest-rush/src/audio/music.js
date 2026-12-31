// 電音配樂引擎：鼓、低音、厚鋸齒波、撥音全部在程式裡算成取樣，再用 Web Audio 即時編曲。
// 曲式：爆發（16 小節）→ 律動（8）→ 鋪陳（8）→ 回到爆發。騰空時悶住、開氮氣時整個打開。
const SR = 44100;
const f = (n) => 440 * 2 ** ((n - 69) / 12);
const TAU = Math.PI * 2;

/* ------------------------------------------------------------ 取樣合成（回傳 [左, 右]） */
const mono = (len, fn) => {
  const n = Math.round(len * SR);
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = fn(i / SR, i);
  return [o, o];
};
let seed = 1;
const rnd = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
  return seed / 2147483648;
};
/** 反鋸齒的鋸齒波：高音才不會有數位雜訊 */
const blep = (p, d) => {
  if (p < d) {
    const t = p / d;
    return t + t - t * t - 1;
  }
  if (p > 1 - d) {
    const t = (p - 1) / d;
    return t * t + t + t + 1;
  }
  return 0;
};
const fadeOut = (t, len, r = 0.01) => Math.min(1, Math.max(0, (len - t) / r));

const V = {
  kick: () => {
    let ph = 0;
    return mono(0.34, (t) => {
      ph += (51 + 190 * Math.exp(-t * 32) + 900 * Math.exp(-t * 320)) / SR;
      return Math.tanh(Math.sin(ph * TAU) * 2.1 * Math.exp(-t * 8.5) + rnd() * 0.35 * Math.exp(-t * 520)) * fadeOut(t, 0.34, 0.05);
    });
  },
  softKick: () => {
    let ph = 0;
    return mono(0.3, (t) => {
      ph += (48 + 90 * Math.exp(-t * 30)) / SR;
      return Math.sin(ph * TAU) * Math.exp(-t * 9) * fadeOut(t, 0.3, 0.05);
    });
  },
  clap: () => {
    const ch = () => {
      let lp = 0;
      let hp = 0;
      return mono(0.3, (t) => {
        const e = t < 0.03 ? Math.exp(-((t % 0.0105) * 260)) : Math.exp(-(t - 0.03) * 17);
        const w = rnd();
        lp += (w - lp) * 0.42;
        hp += (lp - hp) * 0.1;
        return (lp - hp) * e * 1.5 * fadeOut(t, 0.3, 0.05);
      })[0];
    };
    return [ch(), ch()];
  },
  snare: () => {
    let hp = 0;
    return mono(0.16, (t) => {
      const w = rnd();
      hp += (w - hp) * 0.2;
      return ((w - hp) * 0.8 * Math.exp(-t * 26) + Math.sin(TAU * 196 * t) * 0.5 * Math.exp(-t * 34)) * fadeOut(t, 0.16, 0.03);
    });
  },
  hat: () => noise(0.05, 95, 0.62),
  open: () => noise(0.2, 17, 0.62),
  crash: () => noise(1.8, 2.8, 0.5),
  boom: () => {
    let ph = 0;
    return mono(1.3, (t) => {
      ph += (34 + 60 * Math.exp(-t * 9)) / SR;
      return Math.tanh(Math.sin(ph * TAU) * 1.8) * Math.exp(-t * 2.9) * 0.8 * fadeOut(t, 1.3, 0.1);
    });
  },
  /** 上行噪音：鋪陳用 */
  riser: (len) => {
    let a = 0;
    let b = 0;
    let ph = 0;
    return mono(len, (t) => {
      const u = t / len;
      const w = rnd();
      const k = 0.05 + 0.75 * u * u;
      a += (w - a) * k;
      b += (a - b) * k * 0.35;
      ph += (220 * 2 ** (u * 2.6)) / SR;
      return ((a - b) * 0.85 + (((ph % 1) * 2 - 1) * 0.16)) * (0.08 + 0.92 * u * u) * fadeOut(t, len, 0.02);
    });
  },
  /** 滾動低音：鋸齒 + 方波，濾波器快速關上，再加飽和 */
  bass: (n) => {
    const d = f(n) / SR;
    let p = 0;
    let q = 0.5;
    let l1 = 0;
    let l2 = 0;
    let l3 = 0;
    return mono(0.17, (t) => {
      p = (p + d) % 1;
      q = (q + d * 0.5) % 1;
      const s = p * 2 - 1 - blep(p, d) + (q < 0.5 ? 0.55 : -0.55);
      const c = 0.05 + 0.42 * Math.exp(-t * 30);
      l1 += (s - l1) * c;
      l2 += (l1 - l2) * c;
      l3 += (l2 - l3) * Math.min(1, c * 1.6);
      return Math.tanh(l3 * 2.6) * 0.72 * Math.min(1, t * 400) * fadeOut(t, 0.17, 0.035);
    });
  },
  sub: (n) => mono(0.17, (t) => Math.sin(TAU * f(n) * t) * 0.8 * Math.min(1, t * 200) * fadeOut(t, 0.17, 0.04)),
  /** 七支微微走音的鋸齒波疊在一起，左右散開 */
  saw: (n, len, dec) => {
    const N = Math.round(len * SR);
    const L = new Float32Array(N);
    const R = new Float32Array(N);
    const det = [-0.19, -0.115, -0.05, 0, 0.055, 0.12, 0.185];
    det.forEach((c, k) => {
      const d = (f(n) * 2 ** (c / 12)) / SR;
      let p = (k * 0.377 + n * 0.13) % 1;
      const g = k === 3 ? 0.3 : 0.2;
      const pan = 0.5 + (k % 2 ? 1 : -1) * (Math.abs(k - 3) / 3) * 0.42;
      const gl = g * Math.cos((pan * Math.PI) / 2);
      const gr = g * Math.sin((pan * Math.PI) / 2);
      for (let i = 0; i < N; i++) {
        p += d;
        if (p >= 1) p -= 1;
        const s = p * 2 - 1 - blep(p, d);
        L[i] += s * gl;
        R[i] += s * gr;
      }
    });
    for (const o of [L, R]) {
      let hp = 0;
      let lp = 0;
      for (let i = 0; i < N; i++) {
        const t = i / SR;
        hp += (o[i] - hp) * 0.035;
        const c = 0.42 + 0.5 * Math.exp(-t * dec * 1.3);
        lp += (o[i] - hp - lp) * c;
        o[i] = lp * Math.min(1, t * 260) * Math.exp(-t * dec) * fadeOut(t, len, 0.03);
      }
    }
    return [L, R];
  },
  /** 音樂盒：童話國的主奏 */
  bell: (n) => {
    const w = TAU * f(n);
    return mono(0.9, (t) => (Math.sin(w * t + 1.5 * Math.exp(-t * 9) * Math.sin(w * 3.01 * t)) * 0.62 + Math.sin(w * 2 * t) * 0.2 * Math.exp(-t * 7)) * Math.min(1, t * 900) * Math.exp(-t * 4.6) * fadeOut(t, 0.9, 0.08));
  },
  /** 木琴：森林的主奏 */
  wood: (n) => {
    const w = TAU * f(n);
    return mono(0.42, (t) => (Math.sin(w * t) * 0.85 * Math.exp(-t * 9) + Math.sin(w * 3.93 * t) * 0.34 * Math.exp(-t * 34) + rnd() * 0.16 * Math.exp(-t * 260)) * Math.min(1, t * 1200) * fadeOut(t, 0.42, 0.06));
  },
  pluck: (n) => {
    const ch = (c) => {
      const d = (f(n) * 2 ** (c / 12)) / SR;
      const d2 = d * 1.0059;
      let p = 0;
      let q = 0.3;
      let l1 = 0;
      let l2 = 0;
      return mono(0.36, (t) => {
        p = (p + d) % 1;
        q = (q + d2) % 1;
        const s = p * 2 - 1 - blep(p, d) + (q * 2 - 1 - blep(q, d2));
        const c2 = 0.05 + 0.7 * Math.exp(-t * 22);
        l1 += (s - l1) * c2;
        l2 += (l1 - l2) * c2;
        return l2 * 0.5 * Math.min(1, t * 700) * Math.exp(-t * 7.5) * fadeOut(t, 0.36, 0.05);
      })[0];
    };
    return [ch(-0.04), ch(0.05)];
  },
};
function noise(len, dec, k) {
  const ch = () => {
    let a = 0;
    let b = 0;
    return mono(len, (t) => {
      const w = rnd();
      a += (w - a) * k;
      b += (w - a - b) * k;
      return (w - a - b) * Math.exp(-t * dec) * Math.min(1, t * 900) * fadeOut(t, len, 0.02);
    })[0];
  };
  return [ch(), ch()];
}

/* ------------------------------------------------------------ 樂譜：升 F 小調，每小節 16 格 */
const CH = [
  { r: 42, v: [61, 66, 69, 73] }, // F#m
  { r: 38, v: [62, 66, 69, 74] }, // D
  { r: 45, v: [61, 64, 69, 76] }, // A
  { r: 40, v: [59, 64, 68, 71] }, // E
];
const p = (s) => s.split(' ').map((x) => (x === '.' ? 0 : +x));
const HOOK = [
  '81 . . 81 . . 85 . . . 83 . 81 . . .', '78 . . 78 . . 81 . . . 83 . 81 . 78 .', '76 . . 76 . . 81 . . . 80 . 81 . 83 .', '80 . . 80 . . 83 . . . 85 . 83 . 80 .',
  '85 . . 85 . . 88 . . . 85 . 83 . 81 .', '81 . . 81 . . 83 . . . 85 . 86 . 85 .', '85 . . 83 . . 81 . . . 83 . 85 . 88 .', '88 . . 85 . . 83 . . . 80 . 83 . 80 .',
].map(p);
const HOOK2 = [
  '85 . 85 . 88 . 85 . 83 . 85 . 81 . 83 .', '81 . 81 . 86 . 85 . 83 . 81 . 78 . 81 .', '85 . 85 . 88 . 90 . 88 . 85 . 83 . 85 .', '83 . 83 . 88 . 86 . 88 . . . 83 85 86 88',
  '90 . . 88 . . 85 . . . 88 . 85 . 83 .', '86 . . 85 . . 81 . . . 83 . 85 . 86 .', '88 . . 85 . . 88 . . . 90 . 88 . 85 .', '85 . . 88 . . 83 . . . 80 83 85 86 88 .',
].map((s) => p(s).slice(0, 16));
const STAB = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0];
const ARP = [0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2];
// lead 主奏音色　up 移調（半音）　bpm 加減　turn 從第幾個和弦開始　swing 後半拍往後拖，聽起來會蹦蹦跳跳
const STYLE = {
  sea: {},
  city: { up: 1, bpm: 4 },
  forest: { lead: 'wood', up: -2, bpm: -6, turn: 1, swing: 0.16 },
  tale: { lead: 'bell', up: 3, bpm: 2, turn: 2, swing: 0.2 },
};
const MODES = { title: { bpm: 122 }, race: { bpm: 140 }, final: { bpm: 148, up: 2 }, result: { bpm: 122 } };

export class Music {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.cache = new Map();
    const g = (v = 1) => {
      const n = ctx.createGain();
      n.gain.value = v;
      return n;
    };
    this.out = g(1);
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -10;
    glue.ratio.value = 3;
    glue.attack.value = 0.004;
    glue.release.value = 0.12;
    // 最低的低頻切掉（喇叭放不出來只會吃掉音量），高頻提亮
    const cut = ctx.createBiquadFilter();
    cut.type = 'highpass';
    cut.frequency.value = 42;
    const air = ctx.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 2600;
    air.gain.value = 3.5;
    this.out.connect(cut).connect(air).connect(glue).connect(out);
    this.drums = g(0.8);
    this.drums.connect(this.out);
    // 合成器全部過側鏈：大鼓一響就讓開，這就是電音的「抽吸感」
    this.duck = g(1);
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 9000;
    this.filter.Q.value = 0.9;
    this.duck.connect(this.filter).connect(this.out);
    this.low = g(0.5);
    this.lowDuck = g(1);
    this.low.connect(this.lowDuck).connect(this.out);
    this.synth = g(2.3);
    this.synth.connect(this.duck);
    // 空間：附點八分延遲 + 短殘響
    this.delay = ctx.createDelay(1);
    const fb = g(0.36);
    this.echo = g(0.3);
    const tone = ctx.createBiquadFilter();
    tone.type = 'bandpass';
    tone.frequency.value = 1900;
    tone.Q.value = 0.5;
    this.echo.connect(this.delay).connect(tone).connect(this.duck);
    tone.connect(fb).connect(this.delay);
    const rev = ctx.createConvolver();
    // 殘響的取樣率一定要和裝置相同（手機多半是 48kHz），否則瀏覽器會直接報錯
    const sr = ctx.sampleRate;
    const n = Math.round(sr * 1.5);
    const ir = ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let l = 0;
      for (let i = 0; i < n; i++) {
        l += (rnd() - l) * (0.6 - 0.4 * (i / n));
        d[i] = l * Math.exp((-i / sr) * 4.6);
      }
    }
    rev.buffer = ir;
    this.room = g(0.22);
    this.room.connect(rev).connect(this.duck);
    this.mode = null;
    this.open = 1;
    // 先乾跑一遍樂譜，把會用到的取樣列出來；載入時就全部算好，比賽中才不會卡
    this.queue = [];
    this.dry = new Set();
    for (const map of Object.keys(STYLE))
      for (const mode of ['title', 'race']) {
        this.play(null);
        for (this.play(mode, map); this.loop < 2; this.loop++) for (let i = 0; i < 512; i++) this.#play(i, 0);
      }
    this.dry = null;
    this.play(null);
  }

  /** 每次算一個取樣，回傳還剩幾個 */
  prepare() {
    this.queue.shift()?.();
    return this.queue.length;
  }

  #b(name, ...a) {
    const k = name + a.join();
    if (this.dry) {
      if (!this.dry.has(k)) {
        this.dry.add(k);
        this.queue.push(() => this.#b(name, ...a));
      }
      return null;
    }
    let b = this.cache.get(k);
    if (!b) {
      const s = V[name](...a);
      b = this.ctx.createBuffer(2, s[0].length, SR);
      b.getChannelData(0).set(s[0]);
      b.getChannelData(1).set(s[1]);
      this.cache.set(k, b);
    }
    return b;
  }

  #hit(buf, t, vol, bus, sends = 0, rate = 1) {
    if (!buf) return;
    const s = this.ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    s.connect(g).connect(bus);
    if (sends & 1) g.connect(this.echo);
    if (sends & 2) g.connect(this.room);
    s.start(t);
    s.onended = () => g.disconnect();
  }

  play(mode, map = 'sea') {
    if (this.mode === mode && (!mode || this.map === map)) return;
    this.map = map;
    this.style = STYLE[map] ?? {};
    const race = mode === 'race' || mode === 'final';
    this.mode = mode;
    this.step = 0;
    this.next = 0;
    this.loop = 0;
    if (mode) {
      const m = MODES[mode];
      const { bpm = 0, up = 0 } = this.style;
      this.dt = 60 / (m.bpm + bpm) / 4;
      this.rate = 2 ** (((m.up ?? 0) + up) / 12);
      this.delay.delayTime.value = this.dt * 3;
      this.race = race;
    }
  }

  /** 遊戲狀態：開氮氣整個打開，騰空時悶住，落水那一下再放開 */
  react({ nitro = 0, air = 0 } = {}) {
    if (!this.mode) return;
    const want = Math.min(this.ctx.sampleRate * 0.45, !this.race ? this.base ?? 3000 : air ? 650 : nitro ? 19000 : this.base ?? 12000);
    if (Math.abs(want - (this.want ?? 0)) < want * 0.03) return;
    this.want = want;
    this.filter.frequency.setTargetAtTime(want, this.ctx.currentTime, air ? 0.09 : 0.05);
    this.filter.Q.setTargetAtTime(air ? 3 : 0.9, this.ctx.currentTime, 0.08);
  }

  /** 每幀呼叫：排好接下來 ahead 秒的音，並趁空檔先算好取樣 */
  tick(ahead = 0.3) {
    if (this.queue.length) this.prepare();
    if (!this.mode) return;
    const now = this.ctx.currentTime;
    if (!this.next || this.next < now - 0.4) this.next = now + 0.05;
    while (this.next < now + ahead) {
      this.#play(this.step, this.next + (this.step % 2 ? (this.style.swing ?? 0) * this.dt : 0));
      this.next += this.dt;
      if (++this.step === 512) {
        this.step = 0;
        this.loop++;
      }
    }
  }

  #pump(t, deep) {
    if (this.dry) return;
    for (const [n, lo, len] of [[this.duck, deep, 0.24], [this.lowDuck, deep * 0.4, 0.17]]) {
      n.gain.setValueAtTime(lo, t);
      n.gain.linearRampToValueAtTime(1, t + len);
    }
  }

  #play(i, t) {
    const e = i % 16;
    const bar = i >> 4; // 0～31
    const { lead, turn = 0 } = this.style;
    const tune = (bar % 8 & 4) | ((bar + turn) % 4); // 換和弦起點時旋律跟著換，永遠對得上
    const ch = CH[tune % 4];
    const { rate, synth, drums, low, dt } = this;
    const saw = (n, v, len = 0.42, dec = 3.6, sends = 2) => this.#hit(this.#b('saw', n, len, dec), t, v, synth, sends, rate);
    const pluck = (n, v, sends = 3) => this.#hit(this.#b('pluck', n), t, v, synth, sends, rate);
    const solo = (n, v, sends = 3) => this.#hit(this.#b(lead, n), t, v, synth, sends, rate);
    const drum = (k, v, sends = 0, r = 1) => this.#hit(this.#b(k), t, v, drums, sends, r);

    if (!this.race) {
      // 標題與結算：深沉的律動，濾波器慢慢開合
      const swell = 0.5 - 0.5 * Math.cos((i / 256) * TAU);
      this.base = 1500 + swell * 5000;
      if (e % 4 === 0) {
        this.#hit(this.#b('softKick'), t, 0.4, drums);
        this.#pump(t, 0.45);
      }
      if (e % 4 === 2) drum('hat', 0.5);
      if (e % 2) drum('hat', 0.2);
      if (e % 8 === 4) drum('clap', 0.32, 2);
      if (e === 0) for (const n of ch.v) saw(n, 0.16, 1.4, 1.5, 2);
      if (e === 6 || e === 11) for (const n of ch.v.slice(1)) saw(n, 0.09);
      if ([2, 3, 6, 10, 11, 14].includes(e)) this.#hit(this.#b('bass', ch.r + (e === 14 ? 12 : 0)), t, 0.3, low, 0, rate);
      if (lead && bar % 16 > 7) {
        const m = HOOK[tune][e];
        if (m) solo(m, 0.26);
      }
      if (e % 2 === 0 || bar % 8 > 3) pluck(ch.v[ARP[e]] + 12, 0.1 + 0.07 * swell);
      return;
    }

    const sec = bar < 16 ? 'drop' : bar < 24 ? 'groove' : 'build';
    const last = bar === 31;
    const fill = bar % 8 === 7;
    if (i === 0) {
      drum('crash', 0.75, 2);
      drum('boom', 0.36);
    }
    if (i === 128 || i === 256) drum('crash', 0.5, 2);

    // ---- 鼓
    const kick = sec === 'build' ? bar < 30 && (bar < 28 ? e % 4 === 0 : e % 4 === 0) : e % 4 === 0 || (sec === 'drop' && fill && e === 14);
    if (kick) {
      drum('kick', sec === 'build' ? 0.52 : 0.68);
      this.#pump(t, sec === 'drop' ? 0.16 : 0.3);
    }
    if (sec !== 'build' && e % 8 === 4) drum('clap', 0.8, 2);
    if (e % 4 === 2 && !(sec === 'build' && bar > 29)) drum('open', sec === 'drop' ? 0.85 : 0.6);
    if (sec !== 'build' || bar < 28) drum('hat', (e % 4 === 0 ? 0.1 : e % 2 ? 0.17 : 0.13) * (sec === 'drop' ? 3.2 : 2.6));
    if (sec === 'drop' && fill && e > 11) drum('snare', 0.2 + (e - 12) * 0.08);
    if (sec === 'build') {
      // 小鼓滾奏越來越密，最後半小節全部停掉
      const b = bar - 24;
      if (i === 24 * 16) this.#hit(this.#b('riser', 12.857), t, 0.5, drums, 0, 12.857 / (dt * 120));
      const hit = b < 4 ? e % 8 === 4 : b < 6 ? e % 4 === 0 : e % 2 === 0 || b === 7;
      if (hit && !(last && e > 7)) drum('snare', 0.16 + b * 0.045, 2, 1 + b * 0.035);
      if (b === 6 && e % 2 === 1 && e > 8) drum('snare', 0.3, 2, 1.2);
    }

    // ---- 低音：避開大鼓的三連滾動
    if (sec === 'drop' ? e % 4 !== 0 : sec === 'groove' ? e % 4 !== 0 && (e % 4 !== 1 || bar > 19) : bar < 28 && e % 4 === 2) {
      const n = ch.r + (sec === 'drop' && (e % 8 === 7 || (e % 8 === 3 && bar % 2)) ? 12 : 0);
      this.#hit(this.#b('bass', n), t, sec === 'drop' ? 0.6 : 0.5, low, 0, rate);
      if (sec === 'drop') this.#hit(this.#b('sub', ch.r - 12 + (ch.r < 41 ? 12 : 0)), t, 0.17, low, 0, rate);
    }

    // ---- 和弦與主旋律
    if (sec === 'drop') {
      this.base = 15000;
      if (STAB[e]) for (const n of ch.v) saw(n, 0.25);
      const m = (this.loop % 2 ? HOOK2 : HOOK)[tune][e];
      if (m) {
        if (lead) solo(m, 0.62);
        saw(m, lead ? 0.17 : 0.36, 0.36, 4.2, 3);
        if (bar >= 8) saw(m - 12, 0.2, 0.36, 4.2, 2);
      }
      if (bar >= 8) pluck(ch.v[ARP[e]] + 12, 0.13);
    } else if (sec === 'groove') {
      const u = (i - 256) / 128;
      this.base = 1500 + 4200 * u;
      pluck(ch.v[ARP[e]] + 12, 0.3);
      if (bar >= 20 && e % 4 === 0) pluck(ch.v[ARP[(e >> 2) + 3]], 0.24);
      if (e === 0) for (const n of ch.v) saw(n, 0.12, 1.4, 1.5);
    } else {
      const u = (i - 384) / 128;
      this.base = 1200 + 13000 * u * u;
      if (last && e > 11) return;
      if (e % (bar < 28 ? 4 : 2) === 0) for (const n of ch.v) saw(n, 0.14 + 0.1 * u);
      pluck(ch.v[ARP[e]] + (bar > 27 ? 24 : 12), 0.16 + 0.1 * u);
      const m = HOOK[tune][e];
      if (m && bar < 30) lead ? solo(m, 0.4) : pluck(m, 0.26);
    }
  }
}
