// 電音配樂引擎：鼓、低音、厚鋸齒波、撥音全部在程式裡算成取樣，再用 Web Audio 即時編曲。
// 五首歌刻意什麼都不一樣，閉著眼睛也分得出來：
//   標題＝放克（碎拍、彈舌貝斯、銅管，和弦幾乎不動）　森林＝部落三連音（一拍三格，拇指琴、木琴、手鼓，沒有拍手和鈸）
//   城市＝甩尾 Phonk（半速、牛鈴、破音重低音，陰沉的小調）　童話＝旋轉木馬搖擺（低音號一拍、風琴一拍，爵士和弦）
//   海上＝前衛浩室（四四拍大鼓、厚鋸齒、鋪陳再爆發）　← 厚鋸齒和四四拍只有這首可以用
// 改歌之後跑 node tools/songs.mjs，會量兩兩像不像。騰空時悶住、開氮氣時整個打開。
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
  /* ---- 森林 */
  /** 木琴：低一點、圓一點 */
  marimba: (n) => {
    const w = TAU * f(n);
    return mono(0.55, (t) => (Math.sin(w * t) * Math.exp(-t * 7) + Math.sin(w * 3.98 * t) * 0.3 * Math.exp(-t * 32) + Math.sin(w * 9.1 * t) * 0.1 * Math.exp(-t * 80) + rnd() * 0.12 * Math.exp(-t * 300)) * Math.min(1, t * 1400) * fadeOut(t, 0.55, 0.08));
  },
  /** 拇指琴：鐵片撥動，帶一點沙沙的共鳴 */
  kalimba: (n) => {
    const w = TAU * f(n);
    return mono(0.8, (t) => {
      const a = Math.sin(w * t) * Math.exp(-t * 5.2) + Math.sin(w * 5.42 * t) * 0.2 * Math.exp(-t * 26) + Math.sin(w * 2 * t) * 0.12 * Math.exp(-t * 9);
      return (a + Math.max(0, Math.sin(w * t)) ** 6 * rnd() * 0.16 * Math.exp(-t * 11)) * Math.min(1, t * 1600) * fadeOut(t, 0.8, 0.1);
    });
  },
  /** 兩根木棒敲一下 */
  claves: () => mono(0.09, (t) => (Math.sin(TAU * 2480 * t) + Math.sin(TAU * 1730 * t) * 0.5) * 0.6 * Math.exp(-t * 62) * Math.min(1, t * 3000)),
  /** 手鼓拍邊緣：短、乾、亮 */
  slap: () => {
    let a = 0;
    return mono(0.12, (t) => {
      const w = rnd();
      a += (w - a) * 0.35;
      return ((w - a) * 0.75 * Math.exp(-t * 62) + Math.sin(TAU * 415 * t) * 0.55 * Math.exp(-t * 40)) * fadeOut(t, 0.12, 0.03);
    });
  },
  /** 空心木頭的低音：往下掉的圓音 */
  log: (n) => {
    let ph = 0;
    return mono(0.42, (t) => {
      ph += (f(n) * (1 + 1.1 * Math.exp(-t * 55))) / SR;
      return Math.tanh(Math.sin(ph * TAU) * 1.9 * Math.exp(-t * 5)) * 0.85 * Math.min(1, t * 700) * fadeOut(t, 0.42, 0.08);
    });
  },
  /** 風穿過樹林的長音 */
  drone: (n) => {
    const L = [0, 7, 12].map((k) => (TAU * f(n + k)));
    return mono(2.1, (t) => L.reduce((a, w, k) => a + Math.sin(w * t + 0.7 * Math.sin(TAU * (0.6 + k * 0.23) * t)) / (k + 1.4), 0) * 0.42 * Math.min(1, t * 2.4) * fadeOut(t, 2.1, 0.7));
  },

  /* ---- 城市 */
  /** 808 牛鈴：兩支走音的方波 */
  cowbell: (n) => {
    const d = f(n) / SR;
    let a = 0;
    let b = 0.3;
    let hp = 0;
    let lp = 0;
    return mono(0.36, (t) => {
      a = (a + d) % 1;
      b = (b + d * 1.482) % 1;
      const v = (a < 0.5 ? 1 : -1) + (b < 0.5 ? 1 : -1);
      lp += (v - lp) * 0.5;
      hp += (lp - hp) * 0.075;
      return Math.tanh((lp - hp) * 1.1) * (0.35 * Math.exp(-t * 60) + 0.65 * Math.exp(-t * 9.5)) * fadeOut(t, 0.36, 0.05);
    });
  },
  /** 破音 808：手機喇叭放不出最低音，靠破音的泛音聽見 */
  b808: (n, len = 0.95) => {
    let ph = 0;
    let lp = 0;
    return mono(len, (t) => {
      ph += (f(n) * (1 + 1.6 * Math.exp(-t * 45))) / SR;
      const v = Math.tanh(Math.sin(ph * TAU) * (3.4 + 5 * Math.exp(-t * 7)) + 0.25);
      lp += (v - lp) * 0.16;
      return lp * 0.78 * Math.min(1, t * 500) * Math.exp(-t * 1.5) * fadeOut(t, len, 0.12);
    });
  },
  /** 削到破掉的大鼓 */
  hardkick: () => {
    let ph = 0;
    return mono(0.24, (t) => {
      ph += (54 + 260 * Math.exp(-t * 46)) / SR;
      return Math.max(-0.82, Math.min(0.82, Math.sin(ph * TAU) * 3.4 * Math.exp(-t * 13))) * fadeOut(t, 0.24, 0.05);
    });
  },
  /** 又扁又厚的拍手小鼓 */
  crack: () => {
    const ch = () => {
      let hp = 0;
      return mono(0.3, (t) => {
        const w = rnd();
        hp += (w - hp) * 0.16;
        const e = t < 0.022 ? 0.8 : Math.exp(-(t - 0.022) * 15);
        return Math.tanh(((w - hp) * 1.5 + Math.sin(TAU * 172 * t) * 0.9 * Math.exp(-t * 30)) * e * 1.5) * 0.85 * fadeOut(t, 0.3, 0.06);
      })[0];
    };
    return [ch(), ch()];
  },
  tick: () => noise(0.035, 150, 0.7),
  /** 深夜的長笛聲：細細的高音，滑進來 */
  whine: (n, len = 1.1) => {
    let ph = 0;
    let l = 0;
    return mono(len, (t) => {
      const d = (f(n) * 2 ** ((-2.2 * Math.exp(-t * 16) + 0.22 * Math.sin(TAU * 5.1 * t) * Math.min(1, t * 2.6)) / 12)) / SR;
      ph = (ph + d) % 1;
      const v = Math.sin(ph * TAU) * 0.75 + (ph * 2 - 1 - blep(ph, d)) * 0.35;
      l += (v - l) * 0.3;
      return l * 0.7 * Math.min(1, t * 60) * Math.exp(-t * 0.9) * fadeOut(t, len, 0.18);
    });
  },
  /** 悶悶的老錄音帶和弦 */
  dusk: (n, len = 1.7) => {
    const ch = (c) => {
      const d = [c, c + 0.09].map((x) => (f(n) * 2 ** (x / 12)) / SR);
      const q = [0, 0.4];
      let l1 = 0;
      let l2 = 0;
      return mono(len, (t) => {
        let v = 0;
        const wow = 1 + 0.004 * Math.sin(TAU * 1.3 * t);
        for (let k = 0; k < 2; k++) {
          q[k] = (q[k] + d[k] * wow) % 1;
          v += q[k] * 2 - 1;
        }
        l1 += (v - l1) * 0.07;
        l2 += (l1 - l2) * 0.07;
        return l2 * 0.6 * Math.min(1, t * 14) * fadeOut(t, len, 0.4);
      })[0];
    };
    return [ch(-0.07), ch(0.04)];
  },

  /* ---- 童話 */
  /** 低音號：嘟、嘟 */
  tuba: (n) => {
    const d = f(n) / SR;
    let q = 0;
    let l = 0;
    let l2 = 0;
    return mono(0.3, (t) => {
      q = (q + d) % 1;
      const c = 0.02 + 0.075 * Math.min(1, t * 26) * Math.exp(-t * 5);
      l += (q * 2 - 1 - blep(q, d) - l) * c * 1.6;
      l2 += (l - l2) * c * 2.4;
      return Math.tanh(l2 * 2.6 + Math.sin(TAU * f(n) * t) * 0.55) * 0.75 * Math.min(1, t * 90) * Math.exp(-t * 3) * fadeOut(t, 0.3, 0.08);
    });
  },
  /** 旋轉木馬的汽笛風琴 */
  pipe: (n, len = 0.24) => {
    const w = TAU * f(n);
    let br = 0;
    return mono(len, (t) => {
      br += (rnd() - br) * 0.4;
      const v = 1 + 0.05 * Math.sin(TAU * 6.8 * t);
      return (Math.sin(w * t) * 0.62 + Math.sin(w * 2 * t + 0.3) * 0.34 + Math.sin(w * 3 * t) * 0.2 + Math.sin(w * 4 * t) * 0.12 + br * 0.09) * v * 0.62 * Math.min(1, t * 130) * fadeOut(t, len, 0.05);
    });
  },
  /** 刷子刷小鼓 */
  brush: () => {
    const [a, b] = noise(0.15, 19, 0.5);
    for (const o of [a, b]) for (let i = 0; i < 500; i++) o[i] *= i / 500;
    return [a, b];
  },
  /** 疊音鈸：叮 */
  ride: () => mono(0.3, (t) => ([3170, 4230, 5410, 6890, 8370].reduce((a, h, k) => a + Math.sin(TAU * h * t + k), 0) * 0.13 + rnd() * 0.18 * Math.exp(-t * 60)) * Math.exp(-t * 13) * fadeOut(t, 0.3, 0.05)),
  /** 滑哨：咻——往上 */
  slide: (len, from, to) => {
    let ph = 0;
    return mono(len, (t) => {
      const u = t / len;
      ph += (f(from + (to - from) * u * u * (3 - 2 * u)) * (1 + 0.012 * Math.sin(TAU * 7 * t))) / SR;
      return Math.sin(ph * TAU) * 0.6 * Math.min(1, t * 40) * fadeOut(t, len, 0.05);
    });
  },

  /* ---- 標題 */
  /** 放克的真鼓：短、結實 */
  tight: () => {
    let ph = 0;
    return mono(0.2, (t) => {
      ph += (62 + 120 * Math.exp(-t * 60)) / SR;
      return (Math.sin(ph * TAU) * 1.15 * Math.exp(-t * 17) + rnd() * 0.4 * Math.exp(-t * 420)) * fadeOut(t, 0.2, 0.05);
    });
  },
  rim: () => {
    const ch = () => {
      let hp = 0;
      return mono(0.2, (t) => {
        const w = rnd();
        hp += (w - hp) * 0.24;
        return ((w - hp) * 0.85 * Math.exp(-t * 24) + (Math.sin(TAU * 215 * t) + Math.sin(TAU * 338 * t) * 0.6) * 0.5 * Math.exp(-t * 32)) * fadeOut(t, 0.2, 0.05);
      })[0];
    };
    return [ch(), ch()];
  },
  tamb: () => mono(0.12, (t) => ([6100, 7450, 8900, 10300].reduce((a, h, k) => a + Math.sin(TAU * h * t + k * 2), 0) * 0.12 + rnd() * 0.32) * Math.exp(-t * 32) * Math.min(1, t * 500) * fadeOut(t, 0.12, 0.03)),
  /** 彈舌貝斯：大拇指敲、食指勾，pop 是勾的那一下 */
  slapbass: (n, pop = 0) => {
    const d = f(n) / SR;
    let q = 0;
    let l1 = 0;
    let l2 = 0;
    let hp = 0;
    return mono(0.26, (t) => {
      q = (q + d) % 1;
      const o = (q + 0.72) % 1;
      const v = q * 2 - 1 - blep(q, d) - (o * 2 - 1 - blep(o, d)) * 0.8;
      const c = 0.05 + (pop ? 0.75 : 0.5) * Math.exp(-t * (pop ? 34 : 24));
      l1 += (v - l1) * c;
      l2 += (l1 - l2) * c;
      const w = rnd() * 0.5 * Math.exp(-t * 380);
      hp += (w - hp) * 0.1;
      return Math.tanh((l2 * 1.7 + (w - hp)) * (pop ? 1.5 : 1.2)) * 0.72 * Math.min(1, t * 900) * Math.exp(-t * (pop ? 9 : 5)) * fadeOut(t, 0.26, 0.05);
    });
  },
  /** 電翼琴：又短又咬字 */
  clav: (n) => {
    const d = f(n) / SR;
    let q = 0;
    let lo = 0;
    let bd = 0;
    return mono(0.17, (t) => {
      q = (q + d) % 1;
      const o = (q + 0.87) % 1;
      const v = q * 2 - 1 - blep(q, d) - (o * 2 - 1 - blep(o, d));
      const c = 0.16 + 0.3 * Math.exp(-t * 26); // 哇哇踏板
      const hi = v - lo - bd * 0.45;
      bd += hi * c;
      lo += bd * c;
      return bd * 0.6 * Math.min(1, t * 1500) * Math.exp(-t * 11) * fadeOut(t, 0.17, 0.03);
    });
  },
  /** 銅管三重奏：先悶再亮 */
  brass: (n, len = 0.3) => {
    const ch = (c, w) => {
      let q = w;
      let g = w + 0.4;
      let l1 = 0;
      let l2 = 0;
      return mono(len, (t) => {
        const b = 2 ** ((c - 0.5 * Math.exp(-t * 42) + 0.1 * Math.sin(TAU * 5.4 * t) * Math.min(1, t * 3)) / 12);
        const d = (f(n) * b) / SR;
        q = (q + d) % 1;
        g = (g + d * 1.0045) % 1;
        const v = q * 2 - 1 - blep(q, d) + (g * 2 - 1 - blep(g, d));
        const k = 0.07 + 0.36 * Math.min(1, t * 22) * (0.55 + 0.45 * Math.exp(-t * 6));
        l1 += (v - l1) * k;
        l2 += (l1 - l2) * k;
        return Math.tanh(l2 * 0.9) * 0.6 * Math.min(1, t * 110) * fadeOut(t, len, 0.06);
      })[0];
    };
    return [ch(-0.05, 0.1), ch(0.05, 0.6)];
  },

  /* ---- 海上 */
  /** 一道浪打上來又退下去 */
  wash: (len) => {
    const ch = (o) => {
      let a = 0;
      let b = 0;
      return mono(len, (t) => {
        const u = t / len;
        const e = u < 0.42 ? (u / 0.42) ** 2 : ((1 - u) / 0.58) ** 1.6;
        const w = rnd();
        a += (w - a) * (0.06 + 0.42 * e);
        b += (a - b) * 0.02;
        return (a - b) * e * (0.85 + 0.15 * Math.sin(TAU * 0.7 * t + o));
      })[0];
    };
    return [ch(0), ch(2)];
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
};

/* 其他四首：一段一段寫明白哪些樂器在響，彼此不共用編排。
   L 是樂器列表。v 音色（後面可以加音色參數 a）　g 音量　s 送去延遲(1)／殘響(2)　bus 走哪一軌
   p 每小節輪流的樂句：hit 是力道字串；其餘是一格一個音，abs＝音高、root＝相對根音、chord＝和弦第幾個音（x＝整個和弦）
   p2 第二輪換的樂句　on／off 只在（不在）每 8 小節的第幾小節響　mono 新的音出來就把上一個按掉　pump 每一下讓其他聲音讓開多少 */
const song = (o) => {
  for (const x of Object.values(o.L)) for (const k of ['p', 'p2']) if (x[k]) x[k] = [x[k]].flat().map((b) => (x.hit ? b : b.trim().split(/\s+/).map((c) => (c === '.' ? null : c === 'x' ? 'x' : +c))));
  o.len = o.grid * o.form.reduce((a, q) => a + q.bars, 0);
  return o;
};
const R = (s, n = 8) => Array(n).fill(s);
Object.assign(SONGS, {
  /* 標題：E 小調放克。一直踩在同一個和弦上，靠節奏和銅管說話 */
  zoom: song({
    grid: 16, bpm: 113, swing: 0.16, echo: 0.12, room: 0.13, gain: 0.9,
    ch: [{ r: 40, v: [62, 67, 71, 76] }, { r: 40, v: [62, 67, 71, 76] }, { r: 45, v: [61, 67, 71, 76] }, { r: 40, v: [62, 67, 71, 76] }, { r: 40, v: [62, 67, 71, 76] }, { r: 45, v: [61, 67, 71, 76] }, { r: 36, v: [64, 67, 70, 74] }, { r: 47, v: [63, 69, 73, 78] }],
    L: {
      kick: { v: 'tight', bus: 'drums', g: 1.1, hit: 1, pump: 0.72, p: ['9..4......9..5..', '9.....9...9.....'] },
      snare: { v: 'rim', bus: 'drums', g: 0.8, s: 2, hit: 1, p: ['....9..2.2..9..3', '....9..2.3..9.2.'] },
      hat: { v: 'hat', bus: 'drums', g: 1.15, hit: 1, p: ['9365936593659365', '936593659365936.'] },
      open: { v: 'open', bus: 'drums', g: 1.0, hit: 1, p: ['................', '..............9.'] },
      tamb: { v: 'tamb', bus: 'drums', g: 0.62, hit: 1, p: ['..7...7...7...7.'] },
      fill: { v: 'rim', bus: 'drums', g: 0.8, s: 2, hit: 1, on: 7, p: ['..........7.7889'] },
      bass: { v: 'slapbass', bus: 'low', rel: 'root', g: 1.0, mono: 1, p: ['0 . . . . . 0 . . . 0 . 3 . 5 .', '0 . . . . . 0 . . . 7 . 5 . 3 .', '0 . . . . . 0 . . . 0 . 3 . 4 .', '0 . . . . . 0 . 5 . 6 . 7 . 10 .'] },
      pop: { v: 'slapbass', a: [1], bus: 'low', rel: 'root', g: 0.8, p: ['. . . 12 . . . . 12 . . . . . . 10', '. . . 12 . . . 10 . . . . . . . 12'] },
      clav: { v: 'clav', rel: 'root', up: 24, g: 0.2, p: ['0 . 3 0 . 7 . 5 . 3 . 0 . -2 0 .', '. 0 . 3 . 0 5 . 6 5 . 3 0 . . -2'] },
      clav2: { v: 'clav', rel: 'root', up: 36, g: 0.15, s: 1, p: ['. . . . 0 . . . . . . 3 . . 0 .', '. . . . 0 . . 3 . . . . . . . .'] },
      stab: { v: 'brass', a: [0.16], rel: 'chord', g: 0.2, s: 2, p: ['. . . . . . . . . . . . . . . .', '. . . . . . . . . . x . . x . .', '. . . . . . . . . . . . . . . .', '. . . . . . . . . . x . x . . x'] },
      tune: {
        v: 'brass', rel: 'abs', g: 0.44, s: 2,
        p: ['. . . . 76 . 79 76 . . 74 . 76 . . .', '. . . . 76 . 79 81 . 79 . . . . . .', '. . . . 81 . 83 81 . . 79 . 76 . . .', '. . 74 . 76 . . . . . . . . . . .', '. . . . 76 . 79 76 . . 74 . 76 . . .', '. . . . 81 . 83 86 . 83 . . . . . .', '88 . . 86 . . 84 . . 82 . . 79 . . .', '81 . . 81 . . 78 . 83 . . . . . . .'],
        p2: ['88 . . 86 . 83 . . 86 . 83 . 79 . . .', '. . 76 . 79 . 81 . 83 . . 81 . 79 . .', '85 . . 83 . 81 . . 83 . 81 . 79 . . .', '. . 76 . 74 . 76 . . . . . . . . .', '88 . . 86 . 83 . . 86 . 83 . 79 . . .', '. . 81 . 83 . 86 . 88 . . 86 . 83 . .', '88 . 88 . 86 . 84 . 82 . 79 . 76 . . .', '78 . . 81 . . 83 . 87 . . . . . . .'],
      },
    },
    form: [
      { bars: 8, on: 'kick snare hat open bass pop clav fill', base: [5200, 7000] },
      { bars: 8, on: 'kick snare hat open bass pop clav stab tune fill', base: 9500 },
      { bars: 8, on: 'kick snare tamb bass clav clav2 stab fill', base: [3200, 8000] },
      { bars: 8, on: 'kick snare hat open tamb bass pop clav clav2 stab tune fill', base: 11000 },
    ],
  }),

  /* 森林：一小節 12 格、一拍三格的部落舞。D 調但第七音降半音，沒有「正常」的流行和弦 */
  forest: song({
    grid: 12, bpm: 122, echo: 0.2, room: 0.34, gain: 1.12, tail: 3,
    ch: [{ r: 38 }, { r: 36 }, { r: 43 }, { r: 38 }, { r: 38 }, { r: 36 }, { r: 43 }, { r: 38 }],
    L: {
      taiko: { v: 'tom', a: [36, 0.55], bus: 'drums', g: 0.9, s: 2, hit: 1, pump: 0.6, p: ['9....6..9...', '9....6..9.7.'] },
      dum: { v: 'tom', a: [48, 0.3], bus: 'drums', g: 0.95, s: 2, hit: 1, p: ['..7..7.7..7.', '..7.77.7..77'] },
      tone: { v: 'tom', a: [60, 0.2], bus: 'drums', g: 0.95, s: 2, hit: 1, p: ['.7..7....7.7', '.7..7..7.7..'] },
      slap: { v: 'slap', bus: 'drums', g: 0.8, s: 2, hit: 1, p: ['...9.....9..', '...9.....9.5'] },
      bell: { v: 'claves', bus: 'drums', g: 0.46, s: 2, hit: 1, p: ['9.6.96.6.9.6'] },
      shaker: { v: 'shaker', bus: 'drums', g: 2.9, hit: 1, p: ['945945945945'] },
      roll: { v: 'tom', a: [57, 0.25], bus: 'drums', g: 0.85, s: 2, hit: 1, on: 7, p: ['......789...'] },
      roll2: { v: 'tom', a: [45, 0.35], bus: 'drums', g: 1.0, s: 2, hit: 1, on: 7, p: ['.........899'] },
      bass: { v: 'log', bus: 'low', rel: 'root', g: 0.85, mono: 1, p: ['0 . . . . 0 . 0 . . 12 .', '0 . . . . 0 . 0 . 7 . 10', '0 . . . . 0 . 0 . . 12 .', '0 . . 0 . . 7 . 5 . 0 .'] },
      drone: { v: 'drone', rel: 'root', up: 12, g: 0.15, s: 2, p: ['0 . . . . . . . . . . .'] },
      thumb: {
        v: 'kalimba', rel: 'abs', g: 0.15, s: 1,
        p: ['74 . 69 . 78 . 69 74 . 66 69 .', '72 . 67 . 76 . 67 72 . 64 67 .', '74 . 67 . 79 . 71 74 . 67 71 .', '74 . 69 . 78 . 81 78 . 74 69 .'],
      },
      thumb2: { v: 'kalimba', rel: 'abs', g: 0.1, s: 3, p: ['. 86 . 81 . . . . 90 . . 86', '. 84 . 79 . . . . 88 . . 84', '. 86 . 79 . . . . 91 . . 86', '. 86 . 81 . . 90 . . 86 . .'] },
      tune: {
        v: 'marimba', rel: 'abs', g: 0.22, s: 2,
        p: ['78 . 78 81 . 78 76 . 74 . . .', '76 . 76 79 . 76 74 . 72 . . .', '74 . 76 79 . 83 . . 81 79 . 76', '78 . . 74 . . . . . 69 71 74', '78 . 78 81 . 78 86 . 83 . 81 .', '84 . 81 . . 79 . 76 . 79 . .', '83 . 83 81 . 79 78 . 76 . 74 .', '74 . . 74 . 76 78 . . . . .'],
        p2: ['86 . 81 . 78 . 81 . 78 74 . 69', '72 . 76 79 . 84 . . 79 76 . 72', '71 . 74 79 . 83 . . 86 83 . 79', '81 . . 78 . . 81 . 78 74 . .', '86 86 . 81 81 . 78 78 . 81 . .', '84 84 . 79 79 . 76 76 . 79 . .', '83 . 86 . 83 . 79 . 83 . 86 .', '86 . . . . . 69 71 74 76 78 81'],
      },
      flute: {
        v: 'flute', rel: 'abs', g: 0.17, s: 3,
        p: ['81 . . . . . 78 . . 76 . .', '79 . . . . . 76 . . 74 . .', '74 . . 79 . . 83 . . 81 . .', '78 . . . . . . . . . . .', '86 . . . . . 83 . . 81 . .', '79 . . 76 . . 79 . . 84 . .', '83 . . . . . 81 . . 79 . .', '81 . . . . . . . . . . .'],
      },
    },
    form: [
      { bars: 8, on: 'taiko dum tone slap bell shaker bass thumb tune roll roll2', base: 12000 },
      { bars: 8, on: 'taiko dum tone slap shaker bass thumb thumb2 flute drone roll roll2', base: 9000 },
      { bars: 8, on: 'dum bell shaker thumb thumb2 flute drone roll2', base: [2600, 7000] },
      { bars: 8, on: 'taiko dum tone slap bell shaker bass thumb thumb2 tune flute roll roll2', base: 15000 },
    ],
    lite: 'shaker bell thumb thumb2 drone dum', liteBase: 5000,
  }),

  /* 城市：E 和聲小調的甩尾 Phonk。小鼓一小節只落一下，聽起來又慢又重又壞 */
  city: song({
    grid: 16, bpm: 148, echo: 0.1, room: 0.2, gain: 1.13,
    ch: [{ r: 28, v: [52, 55, 59] }, { r: 28, v: [52, 55, 59] }, { r: 36, v: [52, 55, 60] }, { r: 35, v: [51, 54, 59] }],
    L: {
      kick: { v: 'hardkick', bus: 'drums', g: 0.78, hit: 1, pump: 0.3, p: ['9.....9...9.....', '9.....9...9..9..'] },
      snare: { v: 'crack', bus: 'drums', g: 0.78, s: 2, hit: 1, p: ['........9.......'] },
      ghost: { v: 'crack', bus: 'drums', g: 0.7, hit: 1, on: 7, p: ['............5.79'] },
      hat: { v: 'tick', bus: 'drums', g: 2.0, hit: 1, p: ['9.5.9.5.9.5.9.5.', '9.5.9.5.9.565656'] },
      ride: { v: 'open', bus: 'drums', g: 0.8, hit: 1, p: ['....9.......9...'] },
      bass: { v: 'b808', bus: 'low', rel: 'root', g: 0.88, mono: 1, p: ['0 . . . . . 0 . . . 0 . . . . .', '0 . . . . . 0 . . . 0 . . 3 . .', '0 . . . . . 0 . . . 0 . . . . .', '0 . . . . . 0 . . . 1 . . 0 . .'] },
      dusk: { v: 'dusk', rel: 'chord', g: 0.15, s: 2, p: ['x . . . . . . . . . . . . . . .'] },
      bell: {
        v: 'cowbell', rel: 'abs', g: 0.2, s: 2,
        p: ['76 . . 76 . . 75 . 76 . . 71 . . 72 .', '71 . . 71 . . 70 . 71 . . 67 . . 64 .', '72 . . 72 . . 71 . 72 . . 76 . . 79 .', '78 . 76 . 75 . 72 . 71 . . . . . 75 .', '76 . . 76 . . 75 . 76 . 79 . 76 . 72 .', '71 . . 71 . . 70 . 71 . 76 . 71 . 67 .', '72 . . 72 . . 71 . 72 . 79 . 76 . 72 .', '71 . 75 . 78 . 75 . 71 . 71 71 . 71 71 .'],
        p2: ['64 . 67 . 71 . . 76 . . 75 . 76 . . .', '64 . 67 . 71 . . 79 . . 78 . 76 . . .', '64 . 67 . 72 . . 76 . . 75 . 76 . . .', '63 . 66 . 71 . . 78 . . 76 . 75 . . .', '88 . . 87 . . 88 . . 83 . . 84 . 83 .', '79 . . 78 . . 79 . . 76 . . 75 . 76 .', '84 . . 83 . . 84 . . 79 . . 76 . 72 .', '71 71 . 75 75 . 78 78 . 81 81 . 83 . 87 .'],
      },
      bell2: { v: 'cowbell', rel: 'abs', g: 0.12, s: 3, p: ['. . . . . . . . . . . . 88 . . .', '. . . . . . . . . . . . 83 . 88 .', '. . . . . . . . . . . . 84 . . .', '. . . . . . . . . . . . 87 . 90 .'] },
      whine: {
        v: 'whine', rel: 'abs', g: 0.23, s: 3, mono: 1,
        p: ['83 . . . . . . . 79 . . . 78 . . .', '76 . . . . . . . . . . . 78 . 79 .', '79 . . . . . . . 76 . . . 72 . . .', '75 . . . . . . . . . . . . . . .', '83 . . . . . . . 84 . . . 83 . . .', '88 . . . . . . . 87 . . . 83 . . .', '84 . . . . . . . 83 . . . 79 . . .', '78 . . . . . . . 75 . . . 71 . . .'],
      },
    },
    form: [
      { bars: 8, on: 'kick snare ghost hat ride bass bell dusk', base: 15000 },
      { bars: 8, on: 'kick snare ghost hat bass whine bell2 dusk', base: 9000 },
      { bars: 8, on: 'snare hat dusk bell', base: [900, 5000] },
      { bars: 8, on: 'kick snare ghost hat ride bass bell bell2 dusk', base: 17000 },
    ],
    lite: 'dusk bell hat snare', liteBase: 1700,
  }),

  /* 童話：C 大調搖擺。低音號、風琴一來一往，和弦像老遊樂園（C A7 Dm G7） */
  tale: song({
    grid: 12, bpm: 148, echo: 0.1, room: 0.16, gain: 1.1, tail: 3,
    ch: [{ r: 36, v: [64, 67, 72] }, { r: 33, v: [61, 64, 67] }, { r: 38, v: [62, 65, 69] }, { r: 31, v: [62, 65, 71] }, { r: 36, v: [64, 67, 72] }, { r: 41, v: [60, 65, 69] }, { r: 38, v: [60, 66, 69] }, { r: 31, v: [62, 65, 71] }],
    L: {
      kick: { v: 'softKick', bus: 'drums', g: 0.8, hit: 1, pump: 0.8, p: ['9.....9.....'] },
      four: { v: 'softKick', bus: 'drums', g: 0.85, hit: 1, pump: 0.7, p: ['9..9..9..9..'] },
      brush: { v: 'brush', bus: 'drums', g: 1.6, s: 2, hit: 1, p: ['...9.4...9..', '...9.4...9.6'] },
      ride: { v: 'ride', bus: 'drums', g: 0.6, hit: 1, p: ['9..8.69..8.6'] },
      block: { v: 'claves', bus: 'drums', g: 0.42, hit: 1, p: ['..7..7..7..7', '9.7..7..7.79'] },
      clap: { v: 'clap', bus: 'drums', g: 0.75, s: 2, hit: 1, p: ['...9.....9..'] },
      tuba: { v: 'tuba', bus: 'low', rel: 'root', g: 1.25, mono: 1, p: ['0 . . . . . 7 . . . . .', '0 . . . . . 7 . . . . .', '0 . . . . . 7 . . . . .', '0 . . . . . 7 . . . . .', '0 . . . . . 7 . . . . .', '0 . . . . . -5 . . . . .', '0 . . . . . 7 . . . . .', '0 . . 2 . . 4 . . 5 . .'] },
      oom: { v: 'pipe', a: [0.13], rel: 'chord', g: 0.17, s: 2, p: ['. . . x . . . . . x . .'] },
      tune: {
        v: 'bell', rel: 'abs', g: 0.23, s: 1,
        p: ['84 . 83 84 . 88 91 . . 88 . .', '85 . 84 85 . 88 93 . . . . .', '89 . 88 89 . 86 81 . . 86 . .', '83 . 86 89 . 86 83 . 81 79 . .', '84 . 83 84 . 88 91 . . 96 . .', '93 . . 89 . 93 96 . . 93 . .', '90 . 91 93 . 90 86 . 84 81 . .', '83 . . 86 . . 89 . . 86 . .'],
        p2: ['91 . 90 91 . 88 84 . 88 91 . .', '93 . 92 93 . 91 88 . . 85 . .', '86 . 85 86 . 89 93 . . 89 . .', '91 . 89 86 . 83 79 . 83 86 . .', '88 . 87 88 . 91 96 . . 91 . .', '93 . 96 93 . 89 84 . . 89 . .', '86 . 90 93 . 90 86 . 90 93 . .', '95 . 93 91 . 89 86 . . 83 . .'],
      },
      organ: {
        v: 'pipe', a: [0.3], rel: 'abs', g: 0.17, s: 2,
        p: ['79 . . 76 . 79 84 . . . . .', '81 . . 79 . 76 73 . . . . .', '74 . . 77 . 81 86 . . 84 . .', '83 . 81 79 . 77 74 . . . . .', '76 . . 79 . 84 88 . . 86 . .', '84 . . 81 . 77 72 . . . . .', '78 . . 81 . 84 86 . . 84 . .', '83 . . 79 . . 77 . . 79 . .'],
      },
      chip: { v: 'chip', rel: 'chord', up: 24, g: 0.1, s: 1, p: ['0 1 2 1 2 0 2 1 0 1 0 2'] },
      slide: { v: 'slide', a: [0.5, 67, 91], g: 0.2, s: 2, rel: 'abs', fixed: 1, on: 7, p: ['. . . . . . . . 1 . . .'] },
    },
    form: [
      { bars: 8, on: 'kick brush ride tuba oom tune block slide', base: 14000 },
      { bars: 8, on: 'kick brush ride tuba oom organ clap', base: 9000 },
      { bars: 8, on: 'brush block tuba oom chip slide', base: [3000, 8000] },
      { bars: 8, on: 'four brush ride clap tuba oom tune organ chip slide', base: 16000 },
    ],
    lite: 'tuba oom block tune', liteBase: 4200,
  }),
});
const MODES = { title: {}, select: {}, race: {}, final: { bpm: 8, up: 2 }, result: {} };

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
    this.last = {};
    this.room.connect(rev).connect(this.duck);
    this.mode = null;
    this.open = 1;
    // 先乾跑一遍樂譜，把會用到的取樣列出來；載入時就全部算好，比賽中才不會卡
    this.queue = [];
    this.dry = new Map(); // 取樣 → 哪幾首歌要用
    this.ready = new Set();
    this.load('zoom');
  }

  /** 乾跑一首歌，把會用到的取樣排進待算清單。標題曲一直留著，地圖的歌只留兩首，手機記憶體才夠 */
  load(map) {
    if (!SONGS[map] || this.ready.has(map)) return;
    if (this.ready.size > 2) {
      const old = [...this.ready].find((k) => k !== 'zoom' && k !== this.key);
      this.ready.delete(old);
      for (const [k, who] of this.dry) if (who.delete(old) && !who.size) this.dry.delete(k), this.cache.delete(k);
      this.queue = this.queue.filter((q) => this.dry.has(q.k));
    }
    this.ready.add(map);
    const was = { mode: this.mode, map: this.map, song: this.song, key: this.key, race: this.race, step: this.step, next: this.next, loop: this.loop, dt: this.dt, rate: this.rate, base: this.base };
    this.listing = map;
    for (const mode of ['select', 'race']) {
      this.#set(mode, map);
      for (; this.loop < 2; this.loop++) for (let i = 0; i < this.len; i++) this.#play(i, 0);
    }
    this.listing = '';
    Object.assign(this, was);
  }

  /** 每次算一個取樣，回傳還剩幾個 */
  prepare() {
    this.queue.shift()?.go();
    return this.queue.length;
  }

  #b(name, ...a) {
    const k = name + a.join();
    if (this.listing) {
      if (!this.dry.has(k)) {
        this.dry.set(k, new Set());
        this.queue.push({ k, go: () => this.#b(name, ...a) });
      }
      this.dry.get(k).add(this.listing);
      return null;
    }
    let b = this.cache.get(k);
    if (!b) {
      const s = V[name](...a);
      const two = s[0] !== s[1]; // 左右一樣的只存一份，省一半記憶體
      b = this.ctx.createBuffer(two ? 2 : 1, s[0].length, SR);
      b.getChannelData(0).set(s[0]);
      if (two) b.getChannelData(1).set(s[1]);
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
    return g;
  }

  /** 標題有自己的歌；選角和結算聽到的是那張地圖的歌，只留主旋律和一點節奏 */
  #set(mode, map) {
    this.key = mode === 'title' ? 'zoom' : SONGS[map] ? map : 'sea';
    const S = (this.song = SONGS[this.key]);
    const m = MODES[mode] ?? {};
    this.race = mode === 'race' || mode === 'final';
    this.lite = !this.race && this.key !== 'zoom';
    this.len = S.len ?? 512;
    this.step = this.loop = this.next = 0;
    this.dt = 60 / ((this.lite && S.soft ? S.soft : S.bpm) + (m.bpm ?? 0)) / (S.grid === 12 ? 3 : 4);
    this.rate = 2 ** ((m.up ?? 0) / 12);
    return S;
  }

  play(mode, map = 'sea') {
    if (this.mode === mode && (!mode || mode === 'title' || this.map === map)) return;
    if (mode) this.load(mode === 'title' ? 'zoom' : map);
    this.map = map;
    this.mode = mode;
    if (!mode) return;
    const S = this.#set(mode, map);
    this.last = {};
    this.delay.delayTime.value = this.dt * (S.tail ?? 3);
    this.echo.gain.value = S.echo ?? 0.3;
    this.room.gain.value = S.room ?? 0.22;
    this.out.gain.value = (S.gain ?? 1) * (this.lite ? (S.form ? 0.62 : 1.7) : 1); // 選角時小動物要講話，音樂退後一點
  }

  /** 遊戲狀態：開氮氣整個打開，騰空時悶住，落水那一下再放開 */
  react({ nitro = 0, air = 0 } = {}) {
    if (!this.mode) return;
    const want = Math.min(this.ctx.sampleRate * 0.45, !this.race && this.key !== 'zoom' ? this.base ?? 3000 : air ? 650 : nitro ? 19000 : this.base ?? 12000);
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
      if (++this.step === this.len) {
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
      if (name === 'kick') this.#pump(t, 0.16);
    }
  }

  /** 樂譜寫明的四首：看現在是哪一段，把那一段的樂器一格一格放出來 */
  #score(i, t) {
    const S = this.song;
    const e = i % S.grid;
    const bar = Math.floor(i / S.grid);
    let k = 0;
    let from = 0;
    while (bar >= from + S.form[k].bars) from += S.form[k++].bars;
    const F = S.form[k];
    const u = (i / S.grid - from) / F.bars;
    this.base = this.lite ? S.liteBase * (0.85 + 0.3 * Math.sin((i / this.len) * TAU * 4) ** 2) : Array.isArray(F.base) ? F.base[0] * (F.base[1] / F.base[0]) ** u : F.base;
    const ch = S.ch[bar % S.ch.length];
    if (i === 0 && !this.lite && this.loop) this.#hit(this.#b('crash'), t, 0.4, this.drums, 2);
    for (const id of (this.lite ? S.lite : F.on).split(' ')) {
      const x = S.L[id];
      if ((x.on !== undefined && bar % 8 !== x.on) || (x.off !== undefined && bar % 8 === x.off)) continue;
      const pats = x.p2 && this.loop % 2 ? x.p2 : x.p;
      const c = pats[bar % pats.length][e];
      if (c === null || c === '.' || c === undefined) continue;
      const bus = this[x.bus ?? 'synth'];
      const a = x.a ?? [];
      if (x.hit) {
        this.#hit(this.#b(x.v, ...a), t, (x.g * c) / 9, bus, x.s);
        if (x.pump) this.#pump(t, x.pump);
        continue;
      }
      if (x.fixed) {
        this.#hit(this.#b(x.v, ...a), t, x.g, bus, x.s, this.rate);
        continue;
      }
      const up = x.up ?? 0;
      const notes = c === 'x' ? ch.v.map((n) => n + up) : [(x.rel === 'root' ? ch.r : x.rel === 'chord' ? ch.v[c] - c : 0) + c + up];
      if (x.mono && !this.listing) this.last[id]?.gain.setTargetAtTime(0, t, 0.012);
      for (const n of notes) {
        const g = this.#hit(this.#b(x.v, n, ...a), t, x.g, bus, x.s, this.rate);
        if (x.mono) this.last[id] = g;
      }
    }
  }

  #play(i, t) {
    if (this.song.form) return this.#score(i, t);
    const e = i % 16;
    const bar = i >> 4; // 0～31，以下只有海上在用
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
      // 選角與結算：深沉的律動，濾波器慢慢開合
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
    if (i % 128 === 64) this.#hit(this.#b('wash', 5), t, 0.5, this.out, 0); // 每 8 小節打上來一道浪

    if (sec === 'drop') {
      this.base = 15000;
      this.#drums(S.drop, bar, e, t);
      if (tune === 7) this.#drums(S.fill, 0, e, t);
      bass(S.bass.drop);
      if (S.stab.pat[bar % S.stab.pat.length][e] === 'x') for (const n of ch.v) saw(n, S.stab.gain, S.stab.len, S.stab.dec);
      const m = (this.loop % 2 ? S.hook2 : S.hook)[tune][e];
      if (m) {
        sing(m, 1);
        if (S.octave && bar >= 8) saw(m - 12, S.octave, 0.36, 4.2, 2);
      }
      if (bar >= 8) arp(S.arp.drop);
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
      if (m && b < 6) tone('pluck', m, 0.26);
    }
  }
}
