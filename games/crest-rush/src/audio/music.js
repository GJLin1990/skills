// 電音配樂引擎：鼓、低音、厚鋸齒波、撥音全部在程式裡算成取樣，再用 Web Audio 即時編曲。
// 每張地圖一首自己的歌：海上＝前衛浩室、城市＝鼓打貝斯、森林＝部落浩室、童話＝糖果未來貝斯。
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
  /** 鼓打貝斯的小鼓：又脆又厚 */
  snap: () => {
    const ch = () => {
      let hp = 0;
      let ph = 0;
      return mono(0.26, (t) => {
        const w = rnd();
        hp += (w - hp) * 0.28;
        ph += (182 + 120 * Math.exp(-t * 60)) / SR;
        return Math.tanh((w - hp) * 1.1 * Math.exp(-t * 17) + Math.sin(ph * TAU) * 1.1 * Math.exp(-t * 22)) * fadeOut(t, 0.26, 0.05);
      })[0];
    };
    return [ch(), ch()];
  },
  shaker: () => {
    const [a, b] = noise(0.09, 34, 0.75);
    for (const o of [a, b]) for (let i = 0; i < 700; i++) o[i] *= i / 700;
    return [a, b];
  },
  /** 手鼓與大鼓皮：n 是音高 */
  tom: (n, len = 0.26) => {
    let ph = 0;
    return mono(len, (t) => {
      ph += (f(n) * (1 + 0.55 * Math.exp(-t * 42))) / SR;
      return (Math.sin(ph * TAU) * Math.exp(-t * (3 / len)) + rnd() * 0.3 * Math.exp(-t * 190)) * Math.min(1, t * 900) * fadeOut(t, len, 0.05);
    });
  },
  /** 厚重拍動的低音：三支走音的鋸齒互相打架 */
  reese: (n, len = 0.36) => {
    const d = [-0.17, 0, 0.19].map((c) => (f(n) * 2 ** (c / 12)) / SR);
    const q = [0.1, 0.55, 0.8];
    let l1 = 0;
    let l2 = 0;
    return mono(len, (t) => {
      let v = 0;
      for (let k = 0; k < 3; k++) {
        q[k] += d[k];
        if (q[k] >= 1) q[k] -= 1;
        v += q[k] * 2 - 1 - blep(q[k], d[k]);
      }
      const c = 0.055 + 0.10 * Math.exp(-t * 9) + 0.035 * Math.sin(t * 31);
      l1 += (v - l1) * c;
      l2 += (l1 - l2) * c;
      return Math.tanh(l2 * 1.5) * 0.7 * Math.min(1, t * 240) * fadeOut(t, len, 0.05);
    });
  },
  /** 霓虹主奏：會抖動的脈衝波 */
  neon: (n) => {
    const ch = (c, w0) => {
      let p = 0;
      let l = 0;
      return mono(0.5, (t) => {
        const d = (f(n) * 2 ** ((c + 0.16 * Math.sin(TAU * 5.6 * t) * Math.min(1, t * 5)) / 12)) / SR;
        p = (p + d) % 1;
        const w = w0 + 0.14 * Math.sin(TAU * 1.7 * t);
        const o = (p + 1 - w) % 1;
        const s = p * 2 - 1 - blep(p, d) - (o * 2 - 1 - blep(o, d));
        l += (s - l) * (0.22 + 0.5 * Math.exp(-t * 9));
        return l * 0.55 * Math.min(1, t * 300) * Math.exp(-t * 3) * fadeOut(t, 0.5, 0.08);
      })[0];
    };
    return [ch(-0.06, 0.34), ch(0.06, 0.42)];
  },
  /** 木笛：帶一點氣音 */
  flute: (n) => {
    let ph = 0;
    let br = 0;
    return mono(0.62, (t) => {
      ph += (f(n) * (1 + 0.006 * Math.sin(TAU * 5.4 * t) * Math.min(1, t * 4))) / SR;
      br += (rnd() - br) * 0.3;
      const e = Math.min(1, t * 38) * Math.exp(-t * 2.1);
      return (Math.sin(ph * TAU) * 0.72 + Math.sin(ph * TAU * 2) * 0.2 + Math.sin(ph * TAU * 3) * 0.07 + br * (0.10 + 0.5 * Math.exp(-t * 40))) * e * fadeOut(t, 0.62, 0.12);
    });
  },
  /** 電玩方波 */
  chip: (n) => {
    const d = f(n) / SR;
    let p = 0;
    return mono(0.2, (t) => {
      p = (p + d) % 1;
      const o = (p + 0.75) % 1;
      return (p * 2 - 1 - blep(p, d) - (o * 2 - 1 - blep(o, d))) * 0.42 * Math.min(1, t * 900) * Math.exp(-t * 11) * fadeOut(t, 0.2, 0.03);
    });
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

/* ------------------------------------------------------------ 樂譜：每小節 16 格 */
const p = (s) => s.trim().split(/\s+/).map((x) => (x === '.' ? null : +x));
const ps = (...a) => a.map(p);
const ARP = p('0 1 2 3 2 1 3 2 0 2 1 3 2 3 1 2');
// ch：和弦（r 低音、v 和聲）　hold：一個和弦幾小節　hook：旋律，第二輪換 hook2
// 鼓：[取樣, 音量, 殘響, 一小節一小節輪流的節奏]，數字是力道 1～9；fill：每 8 小節最後一小節換成這個
// bass：相對根音的半音　stab：和弦切分　arp：和弦內第幾個音
const SONGS = {
  /* 海上：升 F 小調，四四拍前衛浩室，浪一波一波推上來 */
  sea: {
    bpm: 140, soft: 122,
    ch: [{ r: 42, v: [61, 66, 69, 73] }, { r: 38, v: [62, 66, 69, 74] }, { r: 45, v: [61, 64, 69, 76] }, { r: 40, v: [59, 64, 68, 71] }],
    hook: ps(
      '81 . . 81 . . 85 . . . 83 . 81 . . .', '78 . . 78 . . 81 . . . 83 . 81 . 78 .', '76 . . 76 . . 81 . . . 80 . 81 . 83 .', '80 . . 80 . . 83 . . . 85 . 83 . 80 .',
      '85 . . 85 . . 88 . . . 85 . 83 . 81 .', '81 . . 81 . . 83 . . . 85 . 86 . 85 .', '85 . . 83 . . 81 . . . 83 . 85 . 88 .', '88 . . 85 . . 83 . . . 80 . 83 . 80 .',
    ),
    hook2: ps(
      '85 . 85 . 88 . 85 . 83 . 85 . 81 . 83 .', '81 . 81 . 86 . 85 . 83 . 81 . 78 . 81 .', '85 . 85 . 88 . 90 . 88 . 85 . 83 . 85 .', '83 . 83 . 88 . 86 . 88 . . . 83 85 86 88',
      '90 . . 88 . . 85 . . . 88 . 85 . 83 .', '86 . . 85 . . 81 . . . 83 . 85 . 86 .', '88 . . 85 . . 88 . . . 90 . 88 . 85 .', '85 . . 88 . . 83 . . . 80 83 85 86 88 .',
    ),
    lead: [['saw', 0.36, 0.36, 4.2]], octave: 0.2,
    drop: [['kick', 0.68, 0, ['9...9...9...9...']], ['clap', 0.8, 2, ['....9.......9...']], ['open', 0.85, 0, ['..9...9...9...9.']], ['hat', 0.54, 0, ['5979597959795979']]],
    fill: [['kick', 0.68, 0, ['............9.9.']], ['snare', 0.44, 0, ['............4679']]],
    groove: [['kick', 0.68, 0, ['9...9...9...9...']], ['clap', 0.8, 2, ['....9.......9...']], ['open', 0.6, 0, ['..9...9...9...9.']], ['hat', 0.44, 0, ['5979597959795979']]],
    bass: { voice: 'bass', sub: 1, drop: ps('. 0 0 0 . 0 0 12 . 0 0 0 . 0 0 12', '. 0 0 12 . 0 0 12 . 0 0 12 . 0 0 12'), groove: ps('. . 0 0 . . 0 0 . . 0 0 . . 0 0'), build: ps('. . 0 . . . 0 . . . 0 . . . 0 .'), gain: 0.6 },
    stab: { pat: ['x..x..x...x.x...'], gain: 0.25, len: 0.42, dec: 3.6 },
    arp: { voice: 'pluck', pat: [ARP], up: 12, drop: 0.13, groove: 0.3 },
  },
  /* 城市：A 小調，170 拍的鼓打貝斯，霓虹燈一路往後飛 */
  city: {
    bpm: 170, soft: 116, hold: 2, duck: 0.45,
    ch: [{ r: 45, v: [60, 64, 67, 71] }, { r: 41, v: [60, 65, 69, 72] }, { r: 48, v: [60, 64, 67, 74] }, { r: 43, v: [59, 62, 67, 74] }],
    hook: ps(
      '76 . . . 79 . . 76 . . 74 . 72 . . .', '69 . . 72 . . 74 . 76 . . . 74 . 72 .', '77 . . . 76 . . 72 . . 69 . 72 . . .', '65 . . 69 . . 72 . 74 . . . 76 . 77 .',
      '79 . . . 76 . . 72 . . 76 . 79 . . .', '84 . . 83 . . 79 . 76 . . . 74 . 76 .', '74 . . . 71 . . 74 . . 79 . 77 . . .', '76 . . 74 . . 71 . 74 . . . 76 . 79 .',
    ),
    hook2: ps(
      '81 . 79 . 76 . 79 . 81 . . 84 . . 83 .', '81 . 79 . 76 . 74 . 76 . . 72 . . 74 .', '77 . 76 . 72 . 76 . 77 . . 81 . . 79 .', '77 . 76 . 72 . 69 . 72 . . 74 . . 76 .',
      '79 . 76 . 72 . 76 . 79 . . 84 . . 86 .', '88 . 86 . 84 . 79 . 76 . . 79 . . 76 .', '83 . 79 . 74 . 79 . 83 . . 86 . . 84 .', '83 . 84 . 83 . 79 . 74 . 76 . 79 . 83 .',
    ),
    lead: [['neon', 0.26], ['saw', 0.16, 0.36, 4.2]],
    drop: [['kick', 0.74, 0, ['9.........8.....', '9..6......9.....']], ['snap', 0.62, 2, ['....9.......9...']], ['snap', 0.16, 0, ['.......5.4.....6', '.......5.4....6.']], ['hat', 0.6, 0, ['9.6.9.6.9.6.9.69', '9.6.9.669.6.9.6.']], ['open', 0.42, 0, ['..9...9...9...9.']]],
    fill: [['snap', 0.4, 2, ['..........6.6789']]],
    groove: [['kick', 0.7, 0, ['9.........8.....']], ['snap', 0.5, 2, ['............9...']], ['hat', 0.55, 0, ['9.6.9.6.9.6.9.66']]],
    bass: { voice: 'reese', sub: 1, drop: ps('0 . . . . . 0 . . . 0 . . 12 . .', '0 . . 0 . . . . 0 . 0 . . 7 . 10'), groove: ps('0 . . . . . . . . . 0 . . . . .'), build: ps('0 . . . . . . . 0 . . . . . . .'), gain: 0.62 },
    stab: { pat: ['x.....x.........', '..x.....x.......'], gain: 0.15, len: 0.42, dec: 3.6 },
    arp: { voice: 'chip', pat: [p('0 . 2 . 3 . 1 . 2 . 3 . 0 . 2 3')], up: 12, drop: 0.09, groove: 0.17 },
  },
  /* 森林：D 大調，部落浩室，木琴跟手鼓在林子裡互相回應 */
  forest: {
    bpm: 128, soft: 110, swing: 0.14, duck: 0.4, gain: 0.84,
    ch: [{ r: 38, v: [62, 66, 69, 74] }, { r: 47, v: [62, 66, 71, 74] }, { r: 43, v: [62, 67, 71, 74] }, { r: 45, v: [61, 64, 69, 73] }],
    hook: ps(
      '78 . . . 81 . 78 . 76 . 74 . . . 76 .', '78 . . . 76 . 74 . 71 . . . . . 71 74', '74 . . . 79 . 78 . 76 . 74 . . . 71 .', '73 . 76 . 81 . . . 79 . 76 . . . . .',
      '78 . . . 81 . 83 . 81 . 78 . . . 76 .', '74 . 76 . 78 . . . 76 . 74 . 71 . . .', '71 . 74 . 79 . . . 78 . 76 . 74 . . .', '76 . . 78 . . 76 . 73 . . . 69 . 73 .',
    ),
    hook2: ps(
      '86 . 81 . 78 . 81 . 83 . 81 . 78 . 76 .', '78 . 74 . 71 . 74 . 78 . 83 . 81 . 78 .', '83 . 79 . 74 . 79 . 81 . 83 . 86 . 83 .', '81 . 76 . 73 . 76 . 81 . 83 . 85 . 88 .',
      '90 . . 86 . . 81 . 83 . 86 . 83 . 81 .', '83 . . 78 . . 74 . 78 . 81 . 78 . 76 .', '79 . . 83 . . 86 . 83 . 79 . 78 . 76 .', '76 . 78 . 79 . 81 . 83 . 85 . 86 . 88 .',
    ),
    lead: [['flute', 0.24], ['wood', 0.15]],
    drop: [['kick', 0.68, 0, ['9...9...9...9...']], ['clap', 0.5, 2, ['....9.......9..4']], ['shaker', 1.1, 0, ['5396539653965396']], ['tom', 0.34, 2, ['..7..7....7..7..', '..7..7..7.7..7.7'], 62, 0.2], ['tom', 0.36, 2, ['7..7....8..7....', '7..7....8..7..6.'], 55, 0.26], ['tom', 0.36, 2, ['......9.......9.', '......9.....9.9.'], 45, 0.34]],
    fill: [['tom', 0.42, 2, ['........9.9.....'], 57, 0.3], ['tom', 0.44, 2, ['..........9.9...'], 50, 0.34], ['tom', 0.5, 2, ['............9.99'], 43, 0.4]],
    groove: [['kick', 0.6, 0, ['9...9...9...9...']], ['shaker', 1, 0, ['5396539653965396']], ['tom', 0.36, 2, ['..7..7....7..7..'], 62, 0.2], ['tom', 0.38, 2, ['7..7....8..7....'], 55, 0.26]],
    bass: { voice: 'bass', sub: 1, drop: ps('. . 0 . . . 0 . . . 0 . . 7 0 .', '. . 0 . . 0 0 . . . 0 . 12 . 7 .'), groove: ps('. . 0 . . . 0 . . . 0 . . . 0 .'), build: ps('. . 0 . . . 0 . . . 0 . . . 0 .'), gain: 0.62 },
    stab: { pat: ['..x...x...x...x.'], gain: 0.11, len: 0.2, dec: 9 },
    arp: { voice: 'wood', pat: [p('0 . 2 1 . 3 . 2 0 . 2 . 3 1 . 2'), p('0 . 2 1 . 3 . 2 3 . 2 . 1 2 . 0')], up: 12, drop: 0.1, groove: 0.16, all: true },
  },
  /* 童話：C 大調，音樂盒加電玩方波，和弦一彈一彈像棉花糖 */
  tale: {
    bpm: 150, soft: 124, duck: 0.12,
    ch: [{ r: 41, v: [65, 69, 72, 76] }, { r: 43, v: [67, 71, 74, 79] }, { r: 40, v: [64, 67, 71, 74] }, { r: 45, v: [64, 69, 72, 76] }, { r: 41, v: [65, 69, 72, 76] }, { r: 43, v: [67, 71, 74, 79] }, { r: 48, v: [64, 67, 72, 76] }, { r: 48, v: [64, 67, 72, 79] }],
    hook: ps(
      '84 . 81 . 84 . 88 . . . 86 . 84 . . .', '86 . 83 . 86 . 91 . . . 88 . 86 . . .', '88 . 86 . 83 . 79 . . . 83 . 86 . . .', '84 . 88 . 84 . 81 . . . 84 . 88 . . .',
      '89 . 88 . 84 . 81 . . . 84 . 89 . . .', '91 . 88 . 86 . 83 . . . 86 . 91 . . .', '91 . . 88 . . 84 . . 86 . . 88 . . .', '84 . . . 79 . 84 . 88 . 91 . 96 . . .',
    ),
    hook2: ps(
      '77 81 84 . 81 84 89 . 84 81 84 . 88 . 86 .', '79 83 86 . 83 86 91 . 86 83 86 . 88 . 86 .', '76 79 83 . 79 83 88 . 86 83 79 . 83 . 86 .', '76 81 84 . 81 84 88 . 84 81 84 . 88 . 84 .',
      '77 81 84 . 89 . 88 . 84 . 81 . 84 . 86 .', '79 83 86 . 91 . 88 . 86 . 83 . 86 . 88 .', '84 . 88 . 91 . 96 . 95 . 91 . 88 . 86 .', '84 . 79 . 84 . 88 . 91 . 93 . 95 . 96 .',
    ),
    lead: [['bell', 0.32], ['chip', 0.13]],
    drop: [['kick', 0.72, 0, ['9.....7...6.....', '9.....7...6..6..']], ['snap', 0.5, 2, ['........9.......']], ['clap', 0.7, 2, ['........9.......']], ['hat', 0.55, 0, ['9.6.9.6.9.6.9999', '9.669.6.9.6.9.66']]],
    // 後半段改成踩滿四拍，跳得更開心
    drop2: [['kick', 0.68, 0, ['9...9...9...9...']], ['clap', 0.74, 2, ['....9.......9...']], ['open', 0.75, 0, ['..9...9...9...9.']], ['hat', 0.5, 0, ['5979597959795979']]],
    fill: [['snare', 0.4, 0, ['........4.5.6789']]],
    groove: [['kick', 0.6, 0, ['9.......9.......']], ['clap', 0.5, 2, ['........9.......']], ['hat', 0.5, 0, ['9.6.9.6.9.6.9.6.']]],
    bass: { voice: 'bass', sub: 1, drop: ps('0 . 0 0 . . 0 . 0 . . 0 . . 0 .', '0 . 0 0 . . 0 . 0 . . 0 . 12 0 .'), groove: ps('0 . . . . . 0 . . . . . 0 . . .'), build: ps('. . 0 . . . 0 . . . 0 . . . 0 .'), gain: 0.56 },
    stab: { pat: ['x..x..x.x..x..x.', 'x..x..x.x..x.xx.'], gain: 0.23, len: 0.24, dec: 7 },
    arp: { voice: 'chip', pat: [ARP], up: 12, drop: 0.08, groove: 0.17 },
  },
};
const MODES = { title: {}, race: {}, final: { bpm: 8, up: 2 }, result: {} };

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
    this.ready = new Set();
    this.load('sea');
  }

  /** 乾跑一首歌，把會用到的取樣排進待算清單。換地圖時舊的就丟掉，手機記憶體才夠 */
  load(map) {
    if (!SONGS[map] || this.ready.has(map)) return;
    if (this.ready.size > 1) {
      this.ready.clear();
      this.dry.clear();
      this.cache.clear();
      this.queue.length = 0;
    }
    this.ready.add(map);
    const was = [this.mode, this.map];
    this.listing = true;
    for (const mode of ['title', 'race']) {
      this.play(null);
      for (this.play(mode, map); this.loop < 2; this.loop++) for (let i = 0; i < 512; i++) this.#play(i, 0);
    }
    this.listing = false;
    this.play(null);
    if (was[0]) this.play(...was);
  }

  /** 每次算一個取樣，回傳還剩幾個 */
  prepare() {
    this.queue.shift()?.();
    return this.queue.length;
  }

  #b(name, ...a) {
    const k = name + a.join();
    if (this.listing) {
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
    if (mode) this.load(map);
    this.map = map;
    this.song = SONGS[map] ?? SONGS.sea;
    const race = mode === 'race' || mode === 'final';
    this.mode = mode;
    this.step = 0;
    this.next = 0;
    this.loop = 0;
    if (mode) {
      const m = MODES[mode];
      this.dt = 60 / ((race ? this.song.bpm : this.song.soft) + (m.bpm ?? 0)) / 4;
      this.rate = 2 ** ((m.up ?? 0) / 12);
      this.delay.delayTime.value = this.dt * 3;
      this.out.gain.value = this.song.gain ?? 1;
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
      this.#play(this.step, this.next + (this.step % 2 ? (this.song.swing ?? 0) * this.dt : 0));
      this.next += this.dt;
      if (++this.step === 512) {
        this.step = 0;
        this.loop++;
      }
    }
  }

  #pump(t, deep) {
    if (this.listing) return;
    for (const [n, lo, len] of [[this.duck, deep, 0.24], [this.lowDuck, deep * 0.4, 0.17]]) {
      n.gain.setValueAtTime(lo, t);
      n.gain.linearRampToValueAtTime(1, t + len);
    }
  }

  /** 一組鼓：節奏字串的數字是力道 */
  #drums(set, bar, e, t) {
    for (const [name, vol, sends, pats, ...a] of set ?? []) {
      const v = pats[bar % pats.length][e];
      if (v === '.') continue;
      this.#hit(this.#b(name, ...a), t, (vol * v) / 9, this.drums, sends);
      if (name === 'kick') this.#pump(t, this.song.duck ?? 0.16);
    }
  }

  #play(i, t) {
    const e = i % 16;
    const bar = i >> 4; // 0～31
    const S = this.song;
    const tune = bar % 8;
    const ch = S.ch[Math.floor(bar / (S.hold ?? 1)) % S.ch.length];
    const { rate, synth, drums, low, dt } = this;
    const saw = (n, v, len = 0.42, dec = 3.6, sends = 2) => this.#hit(this.#b('saw', n, len, dec), t, v, synth, sends, rate);
    const tone = (id, n, v, sends = 3, ...a) => this.#hit(this.#b(id, n, ...a), t, v, synth, sends, rate);
    const drum = (k, v, sends = 0, r = 1) => this.#hit(this.#b(k), t, v, drums, sends, r);
    const sing = (n, k) => {
      for (const [id, v, ...a] of S.lead) tone(id, n, v * k, 3, ...a);
    };
    const arp = (v, up = S.arp.up) => {
      const n = S.arp.pat[bar % S.arp.pat.length][e];
      if (n !== null) tone(S.arp.voice, ch.v[n] + up, v);
    };
    const bass = (pats, k = 1) => {
      const n = pats[bar % pats.length][e];
      if (n === null) return;
      this.#hit(this.#b(S.bass.voice, ch.r + n), t, S.bass.gain * k, low, 0, rate);
      if (k === 1) this.#hit(this.#b('sub', ch.r - 12 + (ch.r < 41 ? 12 : 0)), t, 0.17, low, 0, rate);
    };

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
      if (S.lead[0][0] !== 'saw' && bar % 16 > 7) {
        const m = S.hook[tune][e];
        if (m) tone(S.lead[0][0], m, S.lead[0][1] * 0.8);
      }
      if (e % 2 === 0 || bar % 8 > 3) tone('pluck', ch.v[ARP[e]] + 12, 0.1 + 0.07 * swell);
      return;
    }

    const sec = bar < 16 ? 'drop' : bar < 24 ? 'groove' : 'build';
    const last = bar === 31;
    if (i === 0) {
      drum('crash', 0.75, 2);
      drum('boom', 0.36);
    }
    if (i === 128 || i === 256) drum('crash', 0.5, 2);

    if (sec === 'drop') {
      this.base = 15000;
      this.#drums(bar > 7 && S.drop2 ? S.drop2 : S.drop, bar, e, t);
      if (tune === 7) this.#drums(S.fill, 0, e, t);
      bass(S.bass.drop);
      if (S.stab.pat[bar % S.stab.pat.length][e] === 'x') for (const n of ch.v) saw(n, S.stab.gain, S.stab.len, S.stab.dec);
      const m = (this.loop % 2 ? S.hook2 : S.hook)[tune][e];
      if (m) {
        sing(m, 1);
        if (S.octave && bar >= 8) saw(m - 12, S.octave, 0.36, 4.2, 2);
      }
      if (bar >= 8 || S.arp.all) arp(S.arp.drop);
    } else if (sec === 'groove') {
      const u = (i - 256) / 128;
      this.base = 1500 + 4200 * u;
      this.#drums(S.groove, bar, e, t);
      bass(S.bass.groove, 0.83);
      arp(S.arp.groove);
      if (bar >= 20 && e % 4 === 0) tone(S.arp.voice, ch.v[ARP[(e >> 2) + 3]], S.arp.groove * 0.8);
      if (e === 0) for (const n of ch.v) saw(n, 0.12, 1.4, 1.5);
    } else {
      // 鋪陳：小鼓滾奏越來越密，最後半小節全部停掉，下一拍爆開
      const u = (i - 384) / 128;
      const b = bar - 24;
      this.base = 1200 + 13000 * u * u;
      if (i === 24 * 16) this.#hit(this.#b('riser', 12.857), t, 0.5, drums, 0, 12.857 / (dt * 120));
      if (b < 6 && e % 4 === 0) {
        drum('kick', 0.52);
        this.#pump(t, 0.3);
      }
      if (b < 6 && e % 4 === 2) drum('open', 0.6);
      if (b < 4) drum('hat', (e % 4 === 0 ? 0.1 : e % 2 ? 0.17 : 0.13) * 2.6);
      if ((b < 4 ? e % 8 === 4 : b < 6 ? e % 4 === 0 : e % 2 === 0 || b === 7) && !(last && e > 7)) drum('snare', 0.16 + b * 0.045, 2, 1 + b * 0.035);
      if (b === 6 && e % 2 === 1 && e > 8) drum('snare', 0.3, 2, 1.2);
      if (b < 4) bass(S.bass.build, 0.83);
      if (last && e > 11) return;
      if (e % (b < 4 ? 4 : 2) === 0) for (const n of ch.v) saw(n, 0.14 + 0.1 * u);
      tone('pluck', ch.v[ARP[e]] + (b > 3 ? 24 : 12), 0.16 + 0.1 * u);
      const m = S.hook[tune][e];
      if (m && b < 6) S.lead[0][0] === 'saw' ? tone('pluck', m, 0.26) : sing(m, 0.6);
    }
  }
}
