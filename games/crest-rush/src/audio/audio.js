// 音效由 ZzFX 即時合成；配樂（music.js）和小動物的叫聲（voices.js）是錄音檔。
import './guard.js';
import { ZZFX } from 'zzfx';
import { Fest } from './fest.js';
import { Music } from './music.js';
import { CLIPS, loadVoices } from './voices.js';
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

/** 幾段接在一起：[取樣, 開始秒數] */
const seq = (...parts) => {
  const o = new Float32Array(Math.max(...parts.map(([s, at]) => Math.round(at * SR) + s.length)));
  for (const [s, at] of parts) for (let i = 0, k = Math.round(at * SR); i < s.length; i++) o[i + k] += s[i];
  return Array.from(o);
};
const note = (n) => 440 * 2 ** ((n - 69) / 12);
const run = (notes, gap, f) => seq(...notes.map((n, i) => [f(note(n)), i * gap]));
/** 滑來滑去的單音：f(t) 是這一刻的頻率。像飛碟、像鋸琴 */
const glide = (sec, vol, f, soft = 0.04) => {
  let a = 0;
  return Array.from({ length: Math.round(sec * SR) }, (_, i) => {
    const t = i / SR;
    a += (f(t) * 2 * Math.PI) / SR;
    return vol * 0.3 * (Math.sin(a) + 0.28 * Math.sin(2 * a) + 0.1 * Math.sin(3 * a)) * Math.min(1, t / soft, (sec - t) / (soft * 3));
  });
};
/** 呼呼的風：白雜訊過一道會移動的帶通。f(t) 是中心頻率，g(t) 是大小 */
const wind = (sec, vol, f, g, q = 0.16) => {
  let lo = 0;
  let band = 0;
  let seed = 7;
  return Array.from({ length: Math.round(sec * SR) }, (_, i) => {
    const t = i / SR;
    seed = (seed * 16807) % 2147483647;
    const k = 2 * Math.sin((Math.PI * f(t)) / SR);
    const hi = (seed / 1073741823 - 1) * 0.5 - lo - q * band;
    band += k * hi;
    lo += k * band;
    return vol * band * g(t);
  });
};
/** 粗粗的喉音：鋸齒波被快快慢慢地掐住，混一點氣聲。f(t) 音高，g(t) 大小，cut 嘴巴張多開 */
const growl = (sec, vol, f, g, cut = 1350) => {
  let [a, lp, lp2, seed] = [0, 0, 0, 11];
  const k = 1 - Math.exp((-2 * Math.PI * cut) / SR);
  return Array.from({ length: Math.round(sec * SR) }, (_, i) => {
    const t = i / SR;
    a = (a + f(t) / SR) % 1;
    seed = (seed * 16807) % 2147483647;
    const grip = 0.58 + 0.42 * Math.sin(2 * Math.PI * 23 * t + 2.6 * Math.sin(t * 15));
    lp += k * (Math.tanh(2.4 * (a * 2 - 1)) * grip + (seed / 1073741823 - 1) * 0.42 * grip - lp);
    lp2 += k * (lp - lp2);
    return vol * 0.55 * lp2 * Math.max(0, g(t));
  });
};
/** 悶悶的一下，手機小喇叭也聽得到：低音加上它的泛音 */
const thump = (sec, vol, f) => {
  let a = 0;
  return Array.from({ length: Math.round(sec * SR) }, (_, i) => {
    const t = i / SR;
    a += (f(t) * 2 * Math.PI) / SR;
    return vol * 0.42 * Math.tanh(2.6 * Math.sin(a)) * Math.min(1, t / 0.006) * (1 - t / sec) ** 1.6;
  });
};
const bell = (n, vol, at, tail = 0.35) => [Z(vol, 0, note(n), 0.001, 0.015, tail, 0, 1.2, 0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.5, 0.05), at];

// 陸地賽車、道具賽與小動物的聲音
Object.assign(SFX, {
  thud: () => Z(1.1, 0.12, 96, 0.002, 0.03, 0.2, 0, 1.4, -2, 0, 0, 0, 0, 0.5, 0, 0, 0, 0.6, 0.05, 0, 700),
  // 大怪物：一步「咚」、追上來「嘎喔～」、絆倒「噗通～嗚」
  stomp: () => seq([Z(1.5, 0.06, 74, 0.003, 0.035, 0.24, 0, 1.6, -0.9, 0, 0, 0, 0, 0.45, 0, 0, 0, 0.6, 0.06, 0, 560), 0], [Z(0.5, 0.1, 150, 0.001, 0.01, 0.09, 4, 1.6, -4, 0, 0, 0, 0, 1.2, 0, 0, 0, 0.5, 0.02, 0, 900), 0]),
  // 雙手拍地板「轟——」，碎石掉下來
  slam: () => seq(
    [thump(1.1, 2.1, (t) => 74 * Math.exp(-t * 1.5) + 24), 0],
    [Z(1.7, 0.04, 58, 0.002, 0.07, 0.5, 4, 1.8, -0.5, 0, 0, 0, 0, 0.8, 0, 0, 0, 0.6, 0.1, 0, 520), 0],
    [wind(1.0, 0.9, (t) => 900 - 640 * t, (t) => Math.min(1, t / 0.02) * (1 - t) ** 2.2, 0.25), 0.03],
    [thump(0.7, 1.4, (t) => 66 * Math.exp(-t * 2) + 22), 0.65], // 餘震兩下
    [thump(0.8, 1.0, (t) => 60 * Math.exp(-t * 2) + 20), 1.35],
    [wind(2.6, 0.6, (t) => 210 - 40 * t, (t) => Math.min(1, t / 0.15) * (1 - t / 2.6) ** 1.2, 0.3), 0.1], // 地底隆隆的悶響
    ...[0.24, 0.37, 0.46, 0.62].map((at, i) => [Z(0.42 - 0.07 * i, 0.2, 190 + 60 * i, 0.001, 0.008, 0.05, 4, 1.5, -5, 0, 0, 0, 0, 1.4, 0, 0, 0, 0.5, 0.01, 0, 1500), at])
  ),
  roar: () => seq(
    [growl(1.5, 0.95, (t) => 70 + 62 * Math.sin(Math.min(1, t / 1.25) * Math.PI) - 16 * t, (t) => Math.min(1, t / 0.09, (1.5 - t) / 0.5)), 0],
    [growl(1.15, 0.5, (t) => 176 + 120 * Math.sin(Math.min(1, t / 0.9) * Math.PI) - 70 * t, (t) => Math.min(1, t / 0.14, (1.15 - t) / 0.45)), 0.05]
  ),
  oops: () => seq([Z(1.5, 0.05, 92, 0.002, 0.05, 0.3, 0, 1.6, -1, 0, 0, 0, 0, 0.6, 0, 0, 0, 0.6, 0.06, 0, 700), 0], [glide(0.62, 0.9, (t) => 470 - 330 * t + 34 * Math.sin(t * 46), 0.05), 0.26], [glide(0.4, 0.55, (t) => 300 + 170 * Math.sin(t * 8), 0.05), 0.98]),
  // 心跳「噗通」、喪屍「呃～」、從背後吹過來的冷風
  beat: () => seq([thump(0.18, 1.6, (t) => 104 - 260 * t), 0], [thump(0.2, 1.05, (t) => 88 - 190 * t), 0.21]),
  moan: () => growl(1.35, 0.64, (t) => 92 + 20 * Math.sin(t * 2.5) - 18 * t, (t) => Math.min(1, t / 0.28, (1.35 - t) / 0.55), 620),
  hush: () => wind(1.5, 1.3, (t) => 300 + 620 * Math.sin((t / 1.5) * Math.PI) ** 2, (t) => Math.sin((t / 1.5) * Math.PI) ** 2, 0.1),
  toy: () => Z(0.8, 0.15, 310, 0.001, 0.02, 0.14, 1, 1.4, -7, 0, 0, 0, 0, 0.4, 0, 0, 0, 0.5, 0.03),
  pad: () => run([76, 81, 88], 0.045, (f) => Z(0.55, 0, f, 0.002, 0.04, 0.2, 2, 1.3, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0.6, 0.03, 0, 3200)),
  // 魔王城堡：吐火「呼～」、落地「砰」
  spit: () => seq([wind(0.55, 1.1, (t) => 380 + 1500 * Math.sin((t / 0.55) * Math.PI * 0.6), (t) => Math.sin((t / 0.55) * Math.PI) ** 1.4, 0.3), 0], [glide(0.4, 0.5, (t) => 210 + 260 * t), 0.02]),
  boom: () => seq([thump(0.42, 1.7, (t) => 150 - 250 * t), 0], [Z(1.3, 0.05, 120, 0.002, 0.05, 0.42, 4, 1.5, -3, 0, 0, 0, 0, 1.2, 0, 0.1, 0, 0.6, 0.06, 0, 1400), 0]),
  bounce: () => Z(1, 0, 190, 0.004, 0.08, 0.34, 0, 1.3, 9, -12, 0, 0, 0, 0, 14, 0, 0, 0.7, 0.05),
  // 漩渦：咕嚕嚕地往下捲，再被甩出來
  whirl: () => seq([Z(0.9, 0.05, 90, 0.05, 0.5, 0.35, 4, 1, 1.5, 0, 0, 0, 0, 0.6, 9, 0, 0, 0.7, 0.1, 0.2, -900), 0], ...[0.1, 0.24, 0.36, 0.47, 0.57, 0.66, 0.74].map((at, i) => [Z(0.55, 0.1, 210 + i * 46, 0.005, 0.03, 0.09, 0, 1.4, 7 + i, 0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0.03), at])),
  washed: () => seq([Z(0.8, 0.05, 260, 0.02, 0.08, 0.42, 4, 1.4, -2, 0, 0, 0, 0, 0.9, 0, 0, 0, 0.6, 0.05, 0, -1600), 0]),
  // 花苞彈簧：蹬～一聲彈出去，後面跟著往上飛的滑音
  bud: () => seq([Z(1.1, 0, 110, 0.004, 0.10, 0.42, 0, 1.3, 11, -9, 0, 0, 0, 0, 16, 0, 0, 0.7, 0.06), 0], [Z(0.42, 0, 420, 0.05, 0.5, 0.4, 0, 1, 2.6, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.1, 0.1), 0.08]),
  bloom: () => run([79, 83, 86, 91], 0.055, (f) => Z(0.5, 0, f, 0.002, 0.05, 0.3, 0, 1.2, 0, 0, 0, 0, 0, 0, 0, 0, 0.06, 0.6, 0.04)),
  // 冠軍音樂：小號一路吹上去，落在最後一個長音，配鈴鐺和兩聲拉炮。約三秒
  champ: () => {
    const horn = (n, len, at, v = 0.5) => [
      [Z(v, 0, note(n), 0.012, len, 0.13, 2, 1.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.78, 0.05, 0, -2300), at],
      [Z(v * 0.55, 0, note(n) * 1.004, 0.016, len, 0.15, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.05), at],
    ];
    const chord = (ns, len, at, v = 0.2) => ns.flatMap((n) => horn(n, len, at, v));
    const bell = (n, at, v = 0.32) => [Z(v, 0, note(n), 0.001, 0.02, 0.5, 0, 1.2, 0, 0, 0, 0, 0, 0, 0, 0, 0.09, 0.5, 0.05), at];
    const bass = (n, len, at) => [Z(0.5, 0, note(n), 0.005, len, 0.16, 1, 1.2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.75, 0.06), at];
    const pop = (at) => [[Z(1.5, 0.05, 170, 0.001, 0.012, 0.11, 4, 1.6, -4, 0, 0, 0, 0, 2.2, 0, 0, 0, 0.5, 0.02), at], [Z(0.5, 0.1, 2600, 0.004, 0.05, 0.5, 4, 1.2, -3, 0, 0, 0, 0, 2, 0, 0, 0, 0.35, 0.1, 0, 2600), at + 0.02]];
    const drum = (at, v) => [Z(v, 0.05, 420, 0.001, 0.008, 0.06, 4, 1.4, 0, 0, 0, 0, 0, 1.6, 0, 0, 0, 0.5, 0.02, 0, 1200), at];
    const mix = seq(
      ...pop(0.16), ...pop(0.34),
      ...horn(67, 0.05, 0), ...horn(72, 0.05, 0.14), ...horn(76, 0.05, 0.28), ...horn(79, 0.24, 0.42),
      ...horn(76, 0.06, 0.84), ...horn(81, 0.2, 0.98), ...horn(83, 0.2, 1.4), ...horn(84, 1.0, 1.82, 0.56),
      ...chord([64, 67, 72], 0.24, 0.42), ...chord([65, 69, 72], 0.26, 0.98), ...chord([67, 71, 74], 0.26, 1.4), ...chord([67, 72, 76], 1.0, 1.82),
      bass(48, 0.3, 0.42), bass(41, 0.3, 0.98), bass(43, 0.3, 1.4), bass(48, 0.12, 1.82), bass(43, 0.12, 2.1), bass(48, 0.5, 2.38),
      ...[0, 0.07, 0.14, 0.21, 0.28, 0.35].map((d, i) => drum(1.4 + d, 0.25 + i * 0.07)), drum(0.42, 0.6), drum(0.98, 0.6), drum(1.82, 0.8),
      ...[84, 88, 91, 96, 91, 96, 100, 103].map((n, i) => bell(n, 1.84 + i * 0.105, 0.3)),
    );
    return mix.map((x) => 0.72 * Math.tanh(x * 0.5)); // 好幾個聲部疊在一起，收到跟其他音效差不多大聲
  },
  // 摔車：叩、叩、咚
  tumble: () => seq(...[[190, 0], [150, 0.24], [170, 0.46], [110, 0.7]].map(([f, at]) => [Z(1, 0.1, f, 0.001, 0.03, 0.17, 1, 1.5, -5, 0, 0, 0, 0, 0.5, 0, 0.04, 0, 0.6, 0.03, 0, 1500), at])),
  // 往下掉：一路滑下去的口哨聲
  plunge: () => Z(0.6, 0, 1180, 0.03, 1.5, 0.35, 0, 1, -6.4, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.12, 0.12),
  roll: () => run([84, 88, 91, 84, 88, 91, 84, 88, 91], 0.075, (f) => Z(0.35, 0, f, 0.001, 0.012, 0.05, 1, 1.4)),
  got: () => run([79, 84, 91], 0.06, (f) => Z(0.6, 0, f, 0.002, 0.04, 0.22, 0, 1.2, 0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.6, 0.04)),
  munch: () => seq([Z(0.8, 0.1, 210, 0.002, 0.02, 0.07, 4, 1.5, -4, 0, 0, 0, 0, 1.2, 0, 0, 0, 0.6, 0.02, 0, 1500), 0], [Z(0.7, 0.1, 180, 0.002, 0.02, 0.08, 4, 1.5, -4, 0, 0, 0, 0, 1.2, 0, 0, 0, 0.6, 0.02, 0, 1300), 0.11], [Z(0.55, 0, 1046.5, 0.002, 0.04, 0.2, 0, 1.2, 0, 0, 523, 0.05), 0.2]),
  shoot: () => Z(0.9, 0, 380, 0.004, 0.06, 0.22, 0, 1.2, 14, -30),
  drop: () => Z(0.8, 0, 620, 0.003, 0.05, 0.16, 0, 1.2, -6),
  magnet: () => Z(0.7, 0, 150, 0.02, 0.5, 0.3, 2, 0.8, 1.2, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.05, 0.55, 1700),
  // 用道具：一種道具一個聲音，不用看也知道有人放了什麼。有前搖的長一點，聽到還來得及開盾
  u_snack: () => seq([Z(0.3, 0, 196, 0.005, 0.10, 0.10, 2, 1.1, 26, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.03, 0.35, -3200), 0], [Z(0.36, 0, 1318.5, 0.002, 0.03, 0.16, 1, 1.2, 0, 0, 659, 0.045), 0.13], [Z(0.34, 0.05, 210, 0.01, 0.12, 0.42, 2, 1.5, 9, -5, 0, 0, 0, 0.8, 0, 0, 0, 0.7, 0.05, 0, -2600), 0.17]),
  // 啵、啵、啵丟出三片，最後一聲「咻～」滑下去
  u_banana: () => seq(...[0, 0.085, 0.17].map((t, i) => [Z(0.9, 0, 300 + i * 90, 0.002, 0.012, 0.07, 0, 1.3, 20), t]), [Z(0.6, 0, 1500, 0.01, 0.1, 0.24, 0, 1.1, -4.2, 0.02), 0.27]),
  // 飛碟來了：嗚咿嗚咿嗚咿～
  u_bubble: () => seq([glide(1, 1.1, (t) => 640 + 90 * t + 210 * Math.sin(t * 2 * Math.PI * 5.2)), 0], [glide(1, 0.35, (t) => 1290 + 180 * t + 420 * Math.sin(t * 2 * Math.PI * 5.2)), 0.02]),
  // 電磁鐵通電：嗡～越來越高，帶一點金屬聲
  u_magnet: () => seq([Z(0.7, 0, 110, 0.05, 0.75, 0.25, 2, 0.8, 0.4, 0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.05, 0.5, -1900), 0], ...[0.12, 0.4, 0.68].map((t, i) => [Z(0.4, 0, 1320 + i * 330, 0.002, 0.03, 0.3, 1, 0.9, 0, 0, 0, 0, 0, 0, 0, 0, 0.03, 0.5, 0.05), t])),
  // 暈頭轉向：兩個音搖來搖去，越搖越低
  u_flip: () => run([81, 75, 80, 74, 79, 73, 78, 72, 77, 71], 0.095, (f) => Z(0.95, 0, f, 0.006, 0.05, 0.1, 1, 1.1, 1.4, 0, 0, 0, 0, 0, 0, 0, 0.03, 0.7, 0.03)),
  // 叮鈴鈴～啵，罩起來了
  u_shield: () => seq(...[79, 83, 86, 91, 95].map((n, i) => [Z(0.42, 0, note(n), 0.004, 0.05, 0.3, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.6, 0.05), i * 0.055]), [Z(0.7, 0, 420, 0.004, 0.03, 0.12, 0, 1.2, 14), 0.31]),
  // 冷風呼～地吹過來，帶著一串雪橇鈴
  u_cloud: () => seq([wind(1.25, 0.85, (t) => 620 + 420 * Math.sin(t * 2.6), (t) => Math.sin((Math.PI * t) / 1.25) ** 0.7), 0], ...[0.12, 0.3, 0.48, 0.66, 0.84].flatMap((t, i) => [bell(i % 2 ? 100 : 96, 0.2, t, 0.12), bell(i % 2 ? 103 : 101, 0.15, t + 0.012, 0.12)])),
  // 咚、咚、咚！太鼓三下，越來越大顆
  u_onigiri: () => seq(...[0, 0.17, 0.34].map((t, i) => [Z(0.7 + i * 0.12, 0, 190 - i * 22, 0.002, 0.03, 0.24, 0, 1.5, -1.6, 0, 0, 0, 0, 0.25, 0, 0, 0, 0.7, 0.05, 0, -1500), t]), [Z(0.6, 0, 262, 0.02, 0.22, 0.25, 2, 1.2, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0.05, 0, -2600), 0.42]),
  flip: () => run([84, 72, 81, 69, 78, 66, 75, 63], 0.055, (f) => Z(0.5, 0, f, 0.004, 0.05, 0.12, 0, 1.3, -3, 0, 0, 0, 0, 0, 12, 0, 0.04, 0.7, 0.03)),
  shield: () => run([72, 79, 84, 88], 0.05, (f) => Z(0.45, 0, f, 0.01, 0.08, 0.3, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0.06, 0.6, 0.05)),
  // 結冰：一串玻璃聲往下跑，最後喀一聲凍住
  freeze: () => seq(...[103, 98, 96, 91, 88, 84].map((n, i) => bell(n, 0.36, i * 0.042, 0.3)), [Z(0.9, 0, 1500, 0.001, 0.012, 0.07, 4, 1.8, 0, 0, 0, 0, 0, 1.2, 0, 0.02, 0, 0.5, 0.02, 0, -1400), 0.27]),
  // 冰塊裂開：喀、喀、啵！
  thaw: () => seq(...[0, 0.07, 0.15].map((t, i) => [Z(0.48 + i * 0.13, 0.1, 300 - i * 50, 0.002, 0.02, 0.1 + i * 0.05, 4, 1.6, 0, 0, 0, 0, 0, 2.6, 0, 0, 0, 0.5, 0.03, 0, 2400 - i * 500), t]), [Z(0.5, 0, 420, 0.002, 0.02, 0.1, 0, 1.4, 18), 0.17]),
  // 飛碟一溜煙跑掉
  zip: () => glide(0.34, 1, (t) => 480 + 9000 * t * t + 2400 * t, 0.02),
  // 從半空中放下來：咻～咚
  putdown: () => seq([glide(0.3, 0.9, (t) => 1150 - 2500 * t, 0.02), 0], [glide(0.3, 0.45, (t) => 620 + 7600 * t * t + 2000 * t, 0.02), 0.04], [Z(0.9, 0, 150, 0.002, 0.03, 0.16, 0, 1.5, -2), 0.27]),
  grow: () => run([60, 64, 67, 72, 76, 79], 0.055, (f) => Z(0.55, 0, f, 0.002, 0.05, 0.14, 3, 1.1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0.02, 0, 2200)),
  // 被光吸上去：越升越高的抖音
  trap: () => seq([glide(0.95, 1.1, (t) => 300 + 760 * t + (40 + 50 * t) * Math.sin(t * 2 * Math.PI * 11)), 0], ...[0.2, 0.34, 0.48, 0.62].map((t, i) => bell(84 + i * 4, 0.18, t, 0.25))),
  slip: () => Z(0.9, 0, 1250, 0.004, 0.12, 0.36, 0, 1.1, -5, 0.6),
  pop: () => Z(1.1, 0.1, 540, 0.001, 0.012, 0.09, 0, 1.6, 26, 0, 0, 0, 0, 0.6),
  warn: () => Z(0.6, 0, 1174.7, 0.001, 0.03, 0.05, 1, 1.2),
  v_shiba: () => seq([Z(1.2, 0.03, 560, 0.004, 0.05, 0.08, 2, 1.5, -5, 0, 0, 0, 0, 0.35, 0, 0, 0, 0.8, 0.02, 0, 2300), 0], [Z(1.3, 0.03, 600, 0.004, 0.06, 0.1, 2, 1.5, -5, 0, 0, 0, 0, 0.35, 0, 0, 0, 0.8, 0.02, 0, 2300), 0.19]),
  v_sparrow: () => seq(...[0, 0.1, 0.22].map((t, i) => [Z(0.55, 0.02, 3300 + i * 260, 0.004, 0.02, 0.05, 0, 1, i === 1 ? 24 : -20), t])),
  v_cavy: () => seq(...[0, 0.13, 0.26, 0.39].map((t, i) => [Z(0.6, 0.02, 950 + i * 130, 0.008, 0.04, 0.06, 1, 1.1, 14), t])),
  v_elephant: () => Z(1, 0.02, 290, 0.03, 0.34, 0.24, 2, 0.8, 1.6, -3, 95, 0.08, 0, 0, 38, 0, 0, 0.85, 0.04, 0.1, 2600),
  v_bear: () => Z(1.5, 0.03, 88, 0.05, 0.3, 0.3, 2, 1.2, -0.05, 0, 0, 0, 0, 0.5, 26, 0, 0, 0.8, 0.05, 0.25, 850),
  v_cat: () => Z(1, 0.02, 520, 0.05, 0.16, 0.2, 1, 0.75, 6, -30, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.05, 0, 2400),
});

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
    this.talking = [];
    loadVoices(c).then((b) => (this.tape = b)).catch((e) => console.warn('叫聲沒有載入，改用合成的', e));
    try {
      this.score = new Music(c, this.musicBus);
    } catch (e) {
      console.warn('配樂沒有啟用，音效照常', e);
    }
    this.fest = new Fest(c, this.sfxBus, this.score);
    this.apply();
  }

  apply(v = this.vol) {
    this.vol = v;
    this.sfxBus.gain.value = v.sfx * 0.62;
    this.loopBus.gain.value = v.sfx * 0.5;
    this.musicBus.gain.value = v.music * 0.46;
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
    if (this.tape && name.startsWith('v_')) return void this.#clip(name.slice(2), 0, vol, rate, pan);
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

  /** 比賽中叫一聲：wait 秒後，讓道具或衝刺的聲音先出來 */
  cry(id, vol, pan = 0, wait = 0) {
    if (this.ctx.state !== 'running' || this.voices > 20 || vol < 0.03) return;
    if (this.tape) this.#clip(id, wait, vol, 1.04, pan);
    else this.play(`v_${id}`, vol, 1, pan);
  }

  /** 播一聲錄音，when 秒後開始。回傳這一聲多長 */
  #clip(id, when, vol, rate = 1, pan = 0) {
    const c = this.ctx;
    const list = CLIPS[id];
    let i;
    do i = Math.floor(Math.random() * list.length);
    while (list.length > 1 && i === this.lastClip);
    this.lastClip = i;
    const [at, len] = list[i];
    const src = c.createBufferSource();
    src.buffer = this.tape;
    src.playbackRate.value = rate * (0.95 + Math.random() * 0.12);
    const g = c.createGain();
    g.gain.value = vol * 1.5;
    const p = c.createStereoPanner?.();
    if (p) p.pan.value = clamp(pan, -1, 1);
    src.connect(g);
    (p ? g.connect(p) : g).connect(this.sfxBus);
    src.start(c.currentTime + when, at - 0.02, len + 0.06);
    this.voices++;
    src.onended = () => {
      this.voices--;
      (p ?? g).disconnect();
      this.talking = this.talking.filter((x) => x !== src);
    };
    this.talking.push(src);
    return len / src.playbackRate.value;
  }

  /** 用叫聲「講」一句大約 sec 秒的話。回傳每一聲的 [開始, 結束]，嘴巴照著動 */
  speak(id, sec, pan = 0) {
    this.hush();
    if (this.ctx.state !== 'running' || !this.tape) return null;
    const beats = [];
    let t = 0.05;
    do {
      const d = this.#clip(id, t, 0.95, 1, pan);
      beats.push([t, t + d]);
      t += d + 0.03 + Math.random() * 0.13;
    } while (t < sec);
    return beats;
  }

  hush() {
    for (const s of this.talking) {
      try {
        s.stop();
      } catch {
        /* 已經播完 */
      }
    }
    this.talking.length = 0;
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
      road: this.#loop(water, 520),
      skid: this.#loop(water, 1500, 'bandpass'),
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
    const land = s?.land ? 1 : 0;
    const ice = s?.ice ?? 0; // 冰上輪胎不咬地：滾動聲變小，側滑變成細細的刮冰聲
    const rev = (land ? 1.22 : 1) * (0.75 + sp * 1.25 + thr * 0.28 + air * 0.42 + nitro * 0.3 + (s?.drift ? 0.12 : 0));
    set(L.eng.rate, rev);
    set(L.buzz.rate, rev);
    set(L.eng.freq, 480 + sp * 1300 + thr * 500 + nitro * 900);
    set(L.eng.gain, on * (0.13 + thr * 0.11 + sp * 0.05));
    set(L.buzz.gain, on * (0.015 + thr * 0.035 + nitro * 0.03));
    set(L.road.gain, land * on * (1 - air) * sp * 0.3 * (1 - 0.55 * ice));
    set(L.road.rate, 0.5 + sp * 0.5 + ice * 0.5);
    set(L.skid.gain, land * on * (1 - air) * Math.min(1, sp * 1.6) * Math.max(0, (s?.slip ?? 0) - 0.12) * (s?.drift ? 0.62 : 0.4) * (1 - 0.35 * ice), 0.04);
    set(L.skid.rate, (1.1 + sp * 0.35) * (1 + 0.9 * ice));
    set(L.water.gain, (1 - land) * on * (1 - air) * sp * (0.12 + (s?.slip ?? 0) * 0.34));
    set(L.water.rate, 0.75 + sp * 0.4);
    set(L.wind.gain, on * sp * sp * 0.17);
    set(L.wind.rate, 0.8 + sp * 0.7);
    set(L.nitro.gain, on * nitro * 0.4, 0.05);
    set(L.nitro.rate, 0.55 + nitro * 0.3);
    set(L.sea.gain, s?.eerie ? 0.15 + 0.1 * Math.sin(now * 0.43) * Math.sin(now * 0.19) : land ? 0.03 : 0.12, s?.eerie ? 0.5 : 0.06); // 廢墟裡一直有風
    set(L.sea.rate, s?.eerie ? 0.62 : 1, 0.5);
    void dt;
  }

  /* ------------------------------------------------------------ 音樂 */
  music(mode, map) {
    this.score?.play(mode, map);
  }

  /** 循環音先算好、標題曲與這張地圖的歌先解碼好（載入畫面時呼叫） */
  async prepare(map) {
    this.#loopSamples();
    if (!this.cache.has('champ')) this.cache.set('champ', SFX.champ()); // 得獎音樂比較長，先做好，衝線那一刻才不會頓
    await Promise.all([this.score?.load('title'), map && this.score?.load(map)]);
  }

  /** 每幀呼叫 */
  tickMusic(s) {
    if (!this.score || this.ctx.state !== 'running') return;
    this.score.react(s ? { nitro: s.nitro, air: s.air } : undefined);
  }
}
export const SFX_NAMES = Object.keys(SFX);

/** 測試用：直接拿到合成好的取樣 */
export const sample = (n) => Array.from(SFX[n]());
