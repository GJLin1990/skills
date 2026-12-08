// 航進人海 宣傳動畫: a pure function of time. window.seek(t) paints frame t (lib/motion.js).
// Timing is in beats (u) on the measured beat grid (beats.json); docs/shotlist.md is the plan this follows.
// Every picture of the game is the game: 60 fps plates captured from the real build, its own
// art cards, its own job slips, its own cast (assets/). Type and paper props are ours.
import * as M from './lib/motion.js';
import { C, DISPLAY, UI, MARK, sticker, stickerLine, lineWidth, photo, slip, chip, caption, cutout, heart, crane, dropShadow,
  MAN, USE, pframe, pget, ensurePlates, plate, punch, TR } from './kit.js';

const { W, H, E, prog, lerp, clamp, springU, SPRING, wobble, bump, kf, font, layout, fill, rrect, hash01, noise1, TAU } = M;

// ---------------------------------------------------------------- assets
const CUTS = ['me', 'me_r', 'me_wave', 'robin', 'robin_l', 'robin_wave', 'cat', 'zhang', 'kai', 'lin', 'wang', 'fang', 'zhe', 'kui', 'de',
  'yixiu', 'yixiu_joy', 'liu', 'an', 'chen', 'huang', 'qing', 'qing_joy', 'zihao', 'peishan', 'zhou', 'qmom', 'librarian', 'uncle', 'anC',
  'xie7', 'lan7', 'john7', 'hai7', 'qin7', 'adi7', 'zhu7', 'xu8', 'adi8', 'boss8', 'zhao8', 'cai8', 'li8', 'lin8', 'zhou9', 'xiang9', 'wen9', 'bear9', 'yu9', 'qi9'];
const ARTS = ['c_count', 'c_scale', 'r_menu', 'i_rcA', 'y_complaint', 'q_group', 'i_letter', 'k_seat', 'i_robin6', 'x_photo', 'x_ferry', 'i_letter7',
  'n_wang', 'n_lin', 'n_zhao', 's_receipt', 's_photo', 'i_card', 's_cranes', 'i_bookmark', 's_robin6', 's_chop', 's_grp8', 's_paint9'];
const images = { brand: 'assets/ui/brand.png', logo: 'assets/logo/cavis_bold_white.svg' };
CUTS.forEach((k) => { images['cut_' + k] = `assets/cut/${k}.png`; });
ARTS.forEach((k) => { images['art_' + k] = `assets/art/${k}.jpg`; });
for (let n = 1; n <= 10; n++) images['job' + n] = `assets/ui/job${String(n).padStart(2, '0')}.png`;

// ---------------------------------------------------------------- the ten commissions (the game's own words)
// In every title the animal is the orange word.
const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const CH = [
  { n: 1, a: 'c1a_gate', b: 'c1b_zhang', title: ['老鼠在哪裡？'], loc: '東港市場', style: 'scurry', accent: [0, 1] },
  { n: 2, a: 'c2a_cafe', b: 'c2b_kui', title: ['鑲金的', '墨魚燉飯'], loc: '潮汐小館', style: 'drop', accent: [3, 4] },
  { n: 3, a: 'c3a_store', b: 'c3b_yixiu', title: ['紙做的老虎'], loc: '好日便利商店', style: 'roar', accent: [3, 4] },
  { n: 4, a: 'c4a_campus', b: 'c4b_qing', title: ['雞群的白鶴'], loc: '濱海大學', style: 'flock', accent: [3, 4] },
  { n: 5, a: 'c5a_lib', b: 'c5b_robin', title: ['書中聞啼鳥'], loc: '市立圖書館', style: 'typeV', accent: [4], vertical: true },
  { n: 6, a: 'v3_island', b: 'c6b_deck', title: ['亂點', '鴛鴦譜'], loc: '彼岸小島', style: 'bob', accent: [2, 3] },
  { n: 7, a: 'c7a_west', b: 'c7b_crab', title: ['螃蟹真的會', '共進退嗎？'], loc: '西港・蟹撈粄', style: 'crab', accent: [0, 1], size: 172 },
  { n: 8, a: 'c8a_rain', b: 'c8b_hall', title: ['52赫茲的', '鯨魚們'], loc: '聽濤安養院', style: 'sonar', accent: [5, 6] },
  { n: 9, a: 'c9a_wide', b: 'c9b_robin', title: ['風捎來鳥啼聲'], loc: '雲端 Cloud', style: 'wind', accent: [3] },
  { n: 10, a: 'v10_night', teaser: true },   // the last commission is a surprise: no place, no title, no client
];
CH.forEach((c) => { c.u0 = 16 + 8 * (c.n - 1); });
const U_FIN = 96, U_CROWD = 104, U_END = 112;

function setupUses() {
  USE.v4a = { k: 'v4_top_a', u0: 4, f0: 0, rate: 1, ua: 1.8, ub: 8.05 };
  USE.v4 = { k: 'v4_top', u0: 4, f0: 0, rate: 1, ua: 3.9, ub: 8.05 };
  USE.v5 = { k: 'v5_harbor', u0: 8, f0: 0, rate: 1, ua: 7.9, ub: 11.05 };
  USE.two = { k: 'i2_two', u0: 11, f0: 58, rate: 1, ua: 10.3, ub: 13.55 };
  for (const c of CH) {
    if (c.teaser) { USE['a' + c.n] = { k: c.a, u0: c.u0 - 1, f0: 0, rate: 1, ua: c.u0 - 1.1, ub: c.u0 + 8.05 }; continue; }   // one long take
    USE['a' + c.n] = { k: c.a, u0: c.u0 - 1, f0: 0, rate: 1, ua: c.u0 - 1.1, ub: c.u0 + 4.02 };
    USE['b' + c.n] = { k: c.b, u0: c.u0 + 4, f0: 6, rate: 1, ua: c.u0 + 3.95, ub: c.u0 + 8.05 };
  }
  USE.end = { k: 'o2_cockpit', u0: U_END, f0: 0, rate: 1, ua: U_END - 0.05, ub: 126 };
}

// Every visual accent: [beat, label, sfx, opts]. scripts/sfx.mjs voices exactly these.
const HITS = [
  [0, '人 lands', 'thud', { pitch: 150, to: 70 }],
  [0.6, 'people ring 1', 'pop', { pitch: 'E5' }], [0.85, 'people ring 2', 'pop', { pitch: 'G5', gain: 0.28 }],
  [1.1, 'people ring 3', 'pop', { pitch: 'A5', gain: 0.24 }], [1.35, 'people ring 4', 'pop', { pitch: 'C6', gain: 0.2 }],
  [2, 'sea floods', 'whoosh', { len: 0.5, from: 300, to: 1800 }],
  [3, 'boat sails in', 'swell', { len: 0.7, gain: 0.2 }],
  [4, 'title 航進人海', 'impact'],
  [4.5, 'subtitle on the water', 'type', { len: 0.8, n: 12, gain: 0.12 }],
  [6, 'underline wave', 'whoosh', { len: 0.35, from: 900, to: 2600, gain: 0.18 }],
  [8, 'cut: harbour', 'thud'], [8.1, '一艘小船屋', 'pop', { pitch: 'A4' }],
  [11, 'whip to the two', 'whoosh', { len: 0.45, from: 500, to: 2400, pan: 0.3 }],
  [11.6, 'tag 尋介', 'tok', { pitch: 'D5', pan: 0.3 }], [12.1, 'tag 羅賓', 'tok', { pitch: 'A5', pan: -0.3 }],
  [13.5, 'cards scene', 'whoosh', { len: 0.4, from: 1800, to: 500 }],
  ...Array.from({ length: 10 }, (_, i) => [13.32 + i * 0.13, 'job card ' + (10 - i), 'click', { gain: 0.2, pan: 0.25 }]),
  [14.75, 'ten jobs are ten stories', 'bell', { pitch: 'A5', gain: 0.22 }], [15.2, '接下委託', 'blip', { pitch: 'A6' }], [15.3, 'through the button', 'riser', { len: 0.3, gain: 0.25 }],
  // chapters: slate lands on the downbeat, the second shot on the bar line
  [16, 'ch1 東港市場', 'impact', { gain: 0.5 }], [16.3, 'title scurries', 'type', { len: 0.5, n: 6, gain: 0.16 }], [18, 'pen circles 老鼠', 'whoosh', { len: 0.3, from: 1500, to: 3000, gain: 0.16 }],
  [20, 'ch1 shot B', 'click'], [20.6, 'evidence 1', 'thud', { gain: 0.3 }], [21.3, 'evidence 2', 'thud', { gain: 0.26, pan: 0.3 }],
  [22, '？', 'boing', { pitch: 'E5' }], [22.5, '？？', 'boing', { pitch: 'G5', gain: 0.24 }],
  [24, 'ch2 潮汐小館', 'whoosh', { len: 0.5, from: 500, to: 2400 }], [24.1, 'title drops', 'coins', { gain: 0.22 }],
  [28, 'ch2 shot B', 'click'], [28.6, 'menu', 'thud', { gain: 0.3 }], [29.3, 'receipt', 'thud', { gain: 0.26 }],
  [30, '280 → 480', 'bell', { pitch: 'E6' }], [30.5, '+200', 'coins'],
  [32, 'ch3 好日便利商店', 'thud'], [32.1, 'title roars', 'sub', { len: 0.5 }],
  [34.5, 'paper flops', 'boing', { pitch: 'A4', to: 'D4' }],
  [36, 'ch3 shot B', 'click'], [36.8, 'paper tiger rises', 'riser', { len: 0.5, gain: 0.2 }], [37, 'roar', 'sub', { len: 0.5, gain: 0.4 }],
  [38.5, 'tiger folds flat', 'boing', { pitch: 'G4', to: 'C4' }], [38.9, 'slap', 'thud', { gain: 0.3 }],
  [40, 'ch4 濱海大學', 'click', { gain: 0.4 }], [40.2, 'flock pops', 'type', { len: 0.4, n: 5, gain: 0.16 }], [41, '白鶴 rises', 'bell', { pitch: 'A6', gain: 0.2 }],
  [44, 'ch4 shot B', 'click'], [44.6, 'group chat', 'thud', { gain: 0.3 }], [45.4, 'letter', 'thud', { gain: 0.26 }],
  [46, 'one dot leaves the group', 'pop', { pitch: 'E5', to: 'E4' }],
  [47.5, 'crane crosses', 'whoosh', { len: 0.7, from: 700, to: 2600, gain: 0.22 }],
  [48, 'ch5 市立圖書館', 'bell', { pitch: 'C6', gain: 0.22 }],
  [48.5, 'title glyph', 'tick'], [49, 'title glyph', 'tick'], [49.5, 'title glyph', 'tick'], [50, 'title glyph', 'tick'],
  [52, 'ch5 shot B', 'tick'], [52.5, 'anonymous slip', 'thud', { gain: 0.24 }], [53.5, 'call number', 'type', { len: 0.9, n: 9, gain: 0.16 }],
  [55.4, 'book opens', 'whoosh', { len: 0.6, from: 400, to: 1600, gain: 0.2 }],
  [56, 'ch6 出海', 'impact', { gain: 0.45 }], [56.2, 'title bobs up', 'pop', { pitch: 'G5' }],
  [60, 'ch6 shot B', 'click'], [60.6, 'seat cards', 'thud', { gain: 0.3 }], [61.4, 'robin photo', 'thud', { gain: 0.26 }],
  [61.5, 'heart', 'pop', { pitch: 'A5' }], [62, 'heart', 'pop', { pitch: 'C6', gain: 0.25 }], [62.5, 'heart', 'pop', { pitch: 'E6', gain: 0.2 }],
  [63.5, 'swell', 'whoosh', { len: 0.8, from: 300, to: 1400, gain: 0.26 }],
  [64, 'ch7 西港', 'thud'], [64.2, 'crab walk', 'type', { len: 0.8, n: 10, gain: 0.16 }], [65.5, '共進退 shuffle', 'tok', { pitch: 'D5', gain: 0.2 }], [66.5, 'shuffle', 'tok', { pitch: 'D5', gain: 0.2 }],
  [68, 'ch7 shot B', 'click'], [68.6, 'letter', 'thud', { gain: 0.3 }], [69.3, 'old photo', 'thud', { gain: 0.26 }], [70, 'ferry ticket', 'thud', { gain: 0.26 }],
  [71.5, 'rain falls', 'whoosh', { len: 0.7, from: 2400, to: 500, gain: 0.22 }],
  [72, 'ch8 聽濤安養院', 'sub', { len: 0.8 }], [73.5, '52 Hz ping', 'blip', { pitch: 'G5', gain: 0.16 }], [75, '52 Hz ping', 'blip', { pitch: 'G5', gain: 0.14 }],
  [76, 'ch8 shot B', 'tick'], [76.6, 'note', 'tick'], [77.2, 'note', 'tick'], [77.8, 'note', 'tick'],
  [79.5, 'echo opens', 'swell', { len: 0.7, gain: 0.26 }],
  [80, 'ch9 雲端', 'impact', { gain: 0.5 }], [80.2, 'wind', 'whoosh', { len: 0.5, from: 600, to: 2800, gain: 0.2 }],
  [84, 'ch9 shot B', 'click'], [84.5, 'job #0009', 'thud', { gain: 0.32 }], [86.5, 'echo ring from 迴響', 'blip', { pitch: 'D6', gain: 0.16 }], [86.75, 'echo', 'blip', { pitch: 'D6', gain: 0.1 }], [87, 'echo', 'blip', { pitch: 'D6', gain: 0.06 }],
  [87.5, 'clock sweeps', 'whoosh', { len: 0.6, from: 500, to: 2200, gain: 0.22 }],
  [88, 'ch10, sealed', 'thud'], [88, '？', 'boing', { pitch: 'E5', gain: 0.22 }], [88.5, '？？', 'boing', { pitch: 'G5', gain: 0.2 }], [89, '？？？', 'boing', { pitch: 'B5', gain: 0.18 }],
  [91.7, 'the slate drops away', 'whoosh', { len: 0.4, from: 1800, to: 500, gain: 0.16 }],
  [92.5, 'job #0010, inked out', 'thud', { gain: 0.32 }], [94, 'stamped ？', 'thud', { gain: 0.26 }],
  [95.3, 'through the slip', 'whoosh', { len: 0.6, from: 500, to: 2000, gain: 0.22 }],
  ...Array.from({ length: 9 }, (_, i) => [96 + i * 0.5, 'souvenir ' + (i + 1), 'thud', { gain: 0.3, pitch: 130 + (i % 3) * 20, pan: (i % 5 - 2) * 0.25 }]),
  [100.5, 'the tenth stays a secret', 'boing', { pitch: 'E5', gain: 0.2 }], [100.5, '十件委託 十樣紀念品', 'bell', { pitch: 'D6', gain: 0.22 }], [102.1, 'roll call along the shelf', 'type', { len: 0.55, n: 10, gain: 0.13 }],
  [103.6, 'push to the crowd', 'whoosh', { len: 0.5, from: 500, to: 2200 }],
  [104, 'crowd rises', 'impact', { gain: 0.45 }], [104.4, 'crowd pops', 'type', { len: 1.2, n: 22, gain: 0.14 }],
  [104.3, 'every one of them', 'pop', { pitch: 'G5' }], [105.1, 'names, one by one', 'type', { len: 5.2, n: 41, gain: 0.1 }], [106.5, 'has a story', 'pop', { pitch: 'B5' }],
  [110.4, 'the two of them', 'bell', { pitch: 'G5', gain: 0.2 }],
  [108, 'a wave through the crowd', 'whoosh', { len: 0.9, from: 400, to: 1500, gain: 0.14 }],
  [111.2, 'night falls', 'swell', { len: 0.8, gain: 0.3 }],
  [112, 'end card', 'impact'], [113, 'subtitle', 'tick'], [114, 'tagline 1', 'type', { len: 0.5, n: 8, gain: 0.12 }], [115, 'tagline 2', 'type', { len: 0.5, n: 8, gain: 0.12 }],
  [116, 'studio mark', 'bell', { pitch: 'D6', gain: 0.3 }], [116.2, 'logo', 'pop', { pitch: 'A5', gain: 0.2 }], [120, 'heart', 'pop', { pitch: 'A5', gain: 0.3 }],
];
// The gentle cut: nothing slams. Impacts become soft thuds; risers, subs and crashes go.
const SOFT = HITS.filter((h) => !['riser', 'sub', 'crash'].includes(h[2]))
  .map(([b, l, sfx, o = {}]) => (sfx === 'impact' ? [b, l, 'thud', { ...o, gain: 0.3, pitch: 120, to: 70 }] : [b, l, sfx, o]));

// ---------------------------------------------------------------- S0  人 → 人海   (u 0..4)
// One person. Then everyone. Then the crowd is a sea, and a houseboat sails into it.
function sceneSea(ctx, u) {
  fill(ctx, C.cream);
  const flipR = E.outCubic(prog(u, 2, 2.7)) * 1250;
  if (flipR > 0) { ctx.fillStyle = C.sea; ctx.beginPath(); ctx.arc(W / 2, H / 2, flipR, 0, TAU); ctx.fill(); }
  const cell = Math.exp(lerp(Math.log(900), Math.log(132), E.inOutCubic(prog(u, 0.5, 2.1))));
  const size = cell * 0.74, amp = E.inOutCubic(prog(u, 1.7, 2.6));
  const bdx = -((4 - u) * 66 + 1150 * (1 - E.outCubic(prog(u, 2.15, 3.6))));
  const bx = 551 + bdx, by = 615, brx = 360, bry = 160, boatOn = u > 2.1;
  const nx = Math.ceil(W / 2 / cell) + 1, ny = Math.ceil(H / 2 / (cell * 0.9)) + 1;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = font(size, 700, DISPLAY);
  const heroS = 1 + 0.46 * (1 - springU(u, -0.03, { stiffness: 150, damping: 11 })) + 0.012 * Math.sin(u * 5);   // it lands on frame 0 and keeps breathing
  for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
    const r = Math.max(Math.abs(i), Math.abs(j)), hero = r === 0;
    const k = hero ? 1 : springU(u, 0.5 + r * 0.1 + hash01(i * 31 + j * 17, 3) * 0.12, SPRING.bouncy);
    if (k <= 0.01) continue;
    let x = W / 2 + (i + (j & 1 ? 0.5 : 0)) * cell, y = H / 2 + j * cell * 0.9, rot = 0, s = hero ? heroS : 1;
    const ph = i * 0.8 + j * 0.55 - u * 2.4;
    y += Math.sin(ph) * cell * 0.14 * amp; rot += Math.cos(ph) * 0.14 * amp;
    if (boatOn) {
      const ex = (x - bx) / brx, ey = (y - by) / bry, d = Math.hypot(ex, ey) || 1e-3;
      if (d < 1.55) { const f = (1.55 - d) / 1.55; x += (ex / d) * f * cell * 1.0; y += (ey / d) * f * cell * 0.9; rot += f * (ey > 0 ? 1 : -1) * 0.9; s *= 1 - 0.55 * f; }
      else if (x < bx - brx * 0.7 && Math.abs(y - by) < bry * 1.0) {   // the wake: the lane the boat has cut
        const f = 1 - clamp((bx - brx * 0.7 - x) / 620);
        rot += Math.sin(u * 9 + i * 1.7) * 0.6 * f; s *= 1 - 0.45 * f; y += Math.sin(u * 7 + i) * 10 * f;
      }
    }
    const wet = Math.hypot(x - W / 2, y - H / 2) < flipR;
    ctx.fillStyle = hero ? C.accent : wet ? (hash01(i * 13 + j * 7, 9) < 0.42 ? 'rgba(255,255,255,0.94)' : '#86C0E0') : C.ink;
    ctx.save(); ctx.translate(x, y + size * 0.36); ctx.rotate(rot); ctx.scale(k * s, k * s); ctx.fillText('人', 0, 0); ctx.restore();
  }
  if (boatOn) { ctx.save(); ctx.translate(bdx, 0); plate(ctx, 'v4a', 4); ctx.restore(); }
}

// ---------------------------------------------------------------- S1  title on the real sea   (u 4..8)
const TITLE = ['航', '進', '人', '海'];
function sceneTitle(ctx, u) {
  plate(ctx, 'v4', u);
  // the English line lies on the water: the boat sails over it
  ctx.save();
  ctx.font = font(46, 400, UI); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const sub = 'SAILING THROUGH LIVES';
  let x = 1016;
  [...sub].forEach((ch, i) => {
    const w = ctx.measureText(ch).width + 13, k = springU(u, 4.45 + i * 0.045, SPRING.snappy);
    if (k > 0.01) { ctx.globalAlpha = 0.92 * clamp(k); ctx.fillStyle = '#FFFFFF'; ctx.fillText(ch, x, 672 + Math.sin(u * 1.6 + i * 0.5) * 3 + (1 - k) * 18); }
    x += w;
  });
  ctx.restore();
  plate(ctx, 'v4a', u);
  // 航進人海: three glyphs surface; 人 is the one from the cold open, carried over
  const size = 290, y0 = 348, xs = [480, 800, 1120, 1440];
  TITLE.forEach((ch, i) => {
    const bob = Math.sin(u * 1.15 + i * 1.3) * 5;
    if (i === 2) {
      const k = springU(u, 3.92, { stiffness: 210, damping: 15 }), s = lerp(98 / size, 1, k);
      sticker(ctx, ch, lerp(960, xs[i], k), lerp(575, y0, k) + bob, size, { sx: s, sy: s, fill: C.accent, res: 1 });
    } else {
      const ord = i < 2 ? i : 2, k = springU(u, 3.95 + ord * 0.11, SPRING.bouncy);
      if (k <= 0.01) return;
      sticker(ctx, ch, xs[i], y0 + (1 - k) * 300 + bob, size, { sx: lerp(0.7, 1, k), sy: lerp(0.7, 1, k), rot: (1 - k) * (i % 2 ? 0.3 : -0.3) });
    }
  });
  // a wave drawn under the name, on the half bar
  const p = E.outCubic(prog(u, 6, 6.7));
  if (p > 0) {
    ctx.save(); ctx.strokeStyle = C.accent; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    const x0 = 700, x1 = 700 + 520 * p;
    for (let xx = x0; xx <= x1; xx += 6) { const yy = 404 + Math.sin((xx - x0) * 0.048 - u * 2) * 9; xx === x0 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy); }
    ctx.stroke(); ctx.restore();
  }
}

// ---------------------------------------------------------------- S2  一艘小船屋   (u 8..11)
const popIn = (u, t0, i, step = 0.09) => {
  const k = springU(u, t0 + i * step, SPRING.bouncy);
  return k <= 0.01 ? null : { sx: lerp(0.5, 1, k), sy: k, dy: (1 - k) * 90 };
};
function sceneHarbor(ctx, u) {
  plate(ctx, 'v5', u, { zoom: punch(u, 8, 0.04) });
  stickerLine(ctx, '一艘小船屋', 110, 950, 184, { track: 8, tf: (i) => popIn(u, 7.93, i), accent: [2, 3, 4] });
}
// ---------------------------------------------------------------- S3  兩個人   (u 11..13.5)
function sceneTwo(ctx, u) {
  plate(ctx, 'two', u, { zoom: punch(u, 11, 0.03) });
  stickerLine(ctx, '兩個人', 110, 950, 184, { track: 8, tf: (i) => popIn(u, 10.95, i), accent: [0] });
  const tag = (name, x, y, t0, align, dot) => {
    const k = springU(u, t0, SPRING.bouncy);
    if (k <= 0.01) return;
    ctx.save(); ctx.translate(x, y + (1 - k) * 30); ctx.rotate((1 - k) * (align === 'right' ? 0.2 : -0.2));
    chip(ctx, name, 0, 0, 96, { bg: C.paper, fg: C.ink, ring: C.ink, align, family: DISPLAY, weight: 700, sx: k, sy: k });
    ctx.fillStyle = dot; ctx.beginPath(); ctx.arc(align === 'right' ? 26 : -26, 0, 13 * k, 0, TAU); ctx.fill();
    ctx.restore();
  };
  tag('尋介', 1590, 330, 11.6, 'left', '#2F5D50');
  tag('羅賓', 400, 250, 12.1, 'right', C.accent);
}
// The real #0010 slip with everything that would give the last chapter away inked out (title, client, brief, fee).
let JOB10R = null;
function sealedSlip(IMG) {
  if (!JOB10R && IMG.job10) {
    const im = IMG.job10, cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    const g = cv.getContext('2d'); g.drawImage(im, 0, 0); g.fillStyle = C.ink;
    for (const [x, y, w, h] of [[40, 104, 110, 58], [178, 164, 80, 42], [42, 228, 706, 46], [42, 291, 626, 46], [198, 382, 120, 48]]) { rrect(g, x, y, w, h, 9); g.fill(); }
    JOB10R = cv;
  }
  return JOB10R;
}

// ---------------------------------------------------------------- S4  十件委託   (u 13.5..16)
// The real job slips from the game's 小船屋 site, #0010 at the bottom of the pile, #0001 on top.
const CARD = { w: 960, cx: 1345, cy: 650, step: 47 };
const cardK = 960 / 2022;
const BTN = [CARD.cx - 480 + 45 * cardK, CARD.cy - (630 * cardK) / 2 + 468 * cardK, 281 * cardK, 125 * cardK];   // 接下委託 on #0001
function sceneCards(ctx, u, IMG) {
  fill(ctx, C.cream);
  let landed = 0;
  for (let n = 10; n >= 1; n--) {
    const t0 = 13.22 + (10 - n) * 0.13, k = springU(u, t0, { stiffness: 300, damping: 24 });
    if (k <= 0.005) continue;
    if (u >= t0 + 0.08) landed++;
    const im = n === 10 ? sealedSlip(IMG) : IMG['job' + n];
    const jx = n === 1 ? 0 : (hash01(n, 4) - 0.5) * 34, rot = n === 1 ? 0 : (hash01(n, 6) - 0.5) * 0.045;
    const top = CARD.cy - (630 * cardK) / 2 - (n - 1) * CARD.step;       // every slip's top edge steps up the pile
    const h = im ? CARD.w * im.height / im.width : 300;
    slip(ctx, im, CARD.cx + jx, top + h / 2 + (1 - k) * 1000, CARD.w, rot + (1 - k) * 0.12);
  }
  // the count runs with the pile
  const num = String(clamp(landed, 1, 10));
  const tch = 13.22 + (clamp(landed, 1, 10) - 1) * 0.13 + 0.08, q = 1 + 0.22 * wobble(u - tch, 3.2, 9);
  stickerLine(ctx, num, 360, 560, 400, { align: 'center', family: UI, weight: 400, fill: C.accent, track: -10, tf: () => ({ sx: q, sy: 2 - q }), swk: 0.05 });
  // 十件委託 turns over: 十個故事
  const flip = (i) => prog(u, 14.7 + i * 0.09, 15.05 + i * 0.09);
  stickerLine(ctx, '件委託', 110, 800, 190, { track: 6, tf: (i) => { const p = flip(i); if (p >= 0.5) return null; const a = popIn(u, 13.42, i, 0.1); return a && { ...a, sy: a.sy * (1 - 2 * p) }; } });
  stickerLine(ctx, '個故事', 110, 800, 190, { track: 6, accent: true, tf: (i) => { const p = flip(i); return p < 0.5 ? null : { sy: 1 - (1 - (2 * p - 1)) ** 2 * 1 + 0.12 * Math.sin((2 * p - 1) * Math.PI) }; } });
  const kb = springU(u, 14.3, SPRING.snappy);
  if (kb > 0.01 && IMG.brand) slip(ctx, IMG.brand, 110 + 330 - (1 - kb) * 800, 915, 660, 0, { radius: 14 });
  // press 接下委託
  const pr = prog(u, 15.2, 15.6);
  if (pr > 0 && pr < 1) {
    ctx.save(); ctx.strokeStyle = C.accent; ctx.lineWidth = 10 * (1 - pr); const g = 8 + pr * 46;
    rrect(ctx, BTN[0] - g, BTN[1] - g, BTN[2] + g * 2, BTN[3] + g * 2, 30 + g); ctx.stroke(); ctx.restore();
  }
}

// ---------------------------------------------------------------- chapter slates
// Each title has its own way of arriving; the slate itself (chip, chapter, place, title) stays put.
const STYLES = {
  scurry: (gi, b) => { const t0 = -0.05 + gi * 0.09; if (b < t0) return null; const p = E.outCubic(prog(b, t0, t0 + 0.7)); return { dx: (1 - p) * 1500, dy: -Math.abs(Math.sin(p * Math.PI * 4)) * 46 * (1 - p), rot: (1 - p) * 0.35, sy: 1 - 0.18 * wobble(b - (t0 + 0.7), 2.2, 6) }; },
  drop: (gi, b) => { const t0 = -0.12 + gi * 0.1; if (b < t0) return null; const p = E.outBounce(prog(b, t0, t0 + 0.8)); return { dy: -(1 - p) * 900, rot: (1 - p) * (gi % 2 ? 0.3 : -0.3) }; },
  roar: (gi, b) => {
    const t0 = -0.12 + gi * 0.07, k = springU(b, t0, { stiffness: 300, damping: 14 }); if (k <= 0.01) return null;
    const s = lerp(2.6, 1, k), amp = 11 * Math.exp(-Math.max(0, b - 0.5) * 1.3) * (b < 2.45 ? 1 : 0);
    const fk = springU(b, 2.5 + gi * 0.05, SPRING.wobbly);
    return { sx: s, sy: s * lerp(1, 0.8, fk), dx: noise1(b * 30 + gi * 7, 2) * amp, dy: noise1(b * 30 + gi * 7, 5) * amp + fk * 20, rot: fk * (hash01(gi, 8) - 0.5) * 0.3 };
  },
  flock: (gi, b, acc) => {
    const t0 = acc ? 0.95 + gi * 0.06 : -0.1 + gi * 0.07, k = springU(b, t0, SPRING.bouncy); if (k <= 0.01) return null;
    return { sx: k, sy: k, dy: acc ? -springU(b, 1.3, SPRING.gentle) * 30 + Math.sin(b * 1.6 + gi) * 7 : 0, rot: acc ? Math.sin(b * 1.6 + gi) * 0.03 : (hash01(gi, 3) - 0.5) * 0.06 };
  },
  typeV: (gi, b) => { const t0 = gi * 0.5; if (b < t0) return null; const k = springU(b, t0, SPRING.snappy); return { sx: lerp(1.3, 1, k), sy: lerp(1.3, 1, k) }; },
  bob: (gi, b) => { const k = springU(b, -0.1 + gi * 0.1, SPRING.bouncy); if (k <= 0.01) return null; const ph = b * Math.PI * 0.5 + gi * 0.9; return { dy: (1 - k) * 280 + Math.sin(ph) * 12, rot: Math.sin(ph + 1) * 0.05 }; },
  crab: (gi, b) => {
    const t0 = -0.1 + gi * 0.06; if (b < t0) return null;
    const p = prog(b, t0, t0 + 0.8), st = Math.min(5, Math.floor(p * 5)), ps = (st + E.outCubic(clamp(p * 5 - st))) / 5, live = b > 1.3;
    return { dx: (1 - Math.min(1, ps)) * 1300 + (live ? Math.round(Math.sin(b * Math.PI)) * 22 : 0), rot: p < 1 ? (st % 2 ? 0.14 : -0.14) : 0, dy: live ? -Math.abs(Math.sin(b * Math.PI * 2)) * 9 : 0 };
  },
  sonar: (gi, b) => { const k = springU(b, -0.1 + gi * 0.07, SPRING.gentle); if (k <= 0.01) return null; const s = 1 + 0.13 * bump(b, 1.5 + gi * 0.16, 0.45) + 0.13 * bump(b, 3 + gi * 0.16, 0.45); return { dy: -(1 - k) * 220, sx: s, sy: s }; },
  wind: (gi, b) => { const k = springU(b, -0.1 + gi * 0.08, { stiffness: 140, damping: 11 }); if (k <= 0.01) return null; return { dx: -(1 - k) * 900, dy: -(1 - k) * 130 * Math.sin(gi + 1), rot: -(1 - k) * 1.2 + 0.05 * Math.sin(b * 3 + gi) * Math.exp(-b * 0.5) }; },
};
function slate(ctx, b, c) {
  const size = c.size || 190, lead = size * 1.13, st = STYLES[c.style];
  const kc = springU(b, -0.12, SPRING.bouncy), kl = springU(b, 0.2, SPRING.snappy);
  if (c.vertical) {   // the quiet chapter: the title set like a book spine, right of frame
    const x = 1700, y0 = 250;
    stickerLine(ctx, c.title[0], x, y0, 178, { vertical: true, lead: 1.07, accent: c.accent, tf: (i) => st(i, b, c.accent.includes(i)) });
    if (kc > 0.01) chip(ctx, '#' + String(c.n).padStart(4, '0'), x - 150, 108, 78, { align: 'right', sx: kc, sy: kc, bold: true });
    if (kl > 0.01) chip(ctx, `第${NUM[c.n - 1]}章・${c.loc}`, x - 150 + (1 - kl) * 60, 204, 74, { bg: C.paper, fg: C.ink, ring: C.ink, align: 'right', family: DISPLAY, weight: 700, alpha: clamp(kl * 2) });
    return;
  }
  const x = 110, yLast = 955, n = c.title.length, yTop = yLast - (n - 1) * lead - size * 0.98;
  let gi = 0;
  c.title.forEach((line, li) => {
    const base = gi;
    stickerLine(ctx, line, x, yLast - (n - 1 - li) * lead, size, {
      track: 6, fill: c.fill, stroke: c.stroke, accentFill: c.accentFill, accentStroke: c.accentStroke,
      accent: c.accent.filter((a) => a >= base && a < base + [...line].length).map((a) => a - base),
      tf: (i) => st(base + i, b, c.accent.includes(base + i)),
    });
    gi += [...line].length;
  });
  if (kc > 0.01) {
    const w = chip(ctx, '#' + String(c.n).padStart(4, '0'), x + 4, yTop - 50, 78, { sx: kc, sy: kc, bold: true });
    if (kl > 0.01) chip(ctx, `第${NUM[c.n - 1]}章・${c.loc}`, x + 4 + w + 22 - (1 - kl) * 60, yTop - 50, 74, { bg: C.paper, fg: C.ink, ring: C.ink, family: DISPLAY, weight: 700, alpha: clamp(kl * 2) });
  }
}
// a print tossed onto the frame
function toss(ctx, im, b, t0, cx, cy, w, rot, from = [600, -500], o = {}) {
  const k = springU(b, t0, { stiffness: 210, damping: 18 });
  if (k <= 0.005) return;
  photo(ctx, im, cx + from[0] * (1 - k), cy + from[1] * (1 - k), w * lerp(1.3, 1, k), rot + (1 - k) * (from[0] > 0 ? 0.5 : -0.5), o);
}
function tossSlip(ctx, im, b, t0, cx, cy, w, rot, from = [900, -200], o = {}) {
  const k = springU(b, t0, { stiffness: 200, damping: 19 });
  if (k <= 0.005) return;
  slip(ctx, im, cx + from[0] * (1 - k), cy + from[1] * (1 - k), w * lerp(1.2, 1, k), rot + (1 - k) * 0.3, o);
}
const CAP = { x: 104, y: 948, size: 86 };
const R9 = { x: 900, y: 190 };   // where 迴響 sits on the slide in the chapter 9 plate

// what each second shot adds: one line in the game's words, the game's own evidence, one idea in motion
const BAR_A = {
  1: (ctx, b) => {          // a red pen circles the suspect
    const p = E.outCubic(prog(b, 2, 2.6));
    if (p <= 0) return;
    ctx.save(); ctx.strokeStyle = C.accent; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.translate(110 + 196, 955 - 70); ctx.rotate(-0.05); ctx.beginPath();
    for (let a = 0; a <= p * TAU * 1.08; a += 0.05) { const r = 1 + 0.035 * Math.sin(a * 3), xx = Math.cos(a - 2.4) * 232 * r, yy = Math.sin(a - 2.4) * 132 * r; a === 0 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy); }
    ctx.stroke(); ctx.restore();
  },
  8: (ctx, b) => wave52(ctx, b, 250, 0.0),
};
function wave52(ctx, b, y, t0) {   // one tone nobody else is tuned to
  const p = E.outCubic(prog(b, t0 + 0.3, t0 + 1.4));
  if (p <= 0) return;
  ctx.save(); ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = 0.95;
  ctx.beginPath();
  const x0 = 110, x1 = x0 + 1700 * p;
  for (let x = x0; x <= x1; x += 5) {
    const env = bump(x, 110 + ((b * 420) % 1900), 260) + 0.25;
    const yy = y + Math.sin(x * 0.052 - b * 5) * 34 * env;
    x === x0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
  }
  ctx.stroke(); ctx.restore();
  const kc = springU(b, t0 + 0.6, SPRING.bouncy);
  if (kc > 0.01) chip(ctx, '52 Hz', 114, y - 86, 62, { bg: C.accent, ring: '#FFFFFF', sx: kc, sy: kc, bold: true });
}
function rainLines(ctx, u, a = 0.5) {
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,' + a + ')'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const x = hash01(i, 21) * (W + 300) - 100, sp = 2.2 + hash01(i, 22) * 1.6, y = ((hash01(i, 23) + u * sp * 0.5) % 1) * (H + 300) - 150, l = 60 + hash01(i, 24) * 80;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - l * 0.22, y + l); ctx.stroke();
  }
  ctx.restore();
}
const BAR_B = {
  1: (ctx, b, IMG) => {
    toss(ctx, IMG.art_c_count, b, 4.6, 1520, 300, 560, 0.06);
    toss(ctx, IMG.art_c_scale, b, 5.3, 1130, 220, 380, -0.09, [300, -600]);
    [[1690, 700, 190, 6.0, 0.2], [1820, 590, 130, 6.25, -0.25], [1560, 640, 110, 6.5, 0.1]].forEach(([x, y, s, t0, r], i) => {
      const k = springU(b, t0, SPRING.wobbly); if (k <= 0.01) return;
      sticker(ctx, '？', x, y, s, { fill: C.accent, sx: k, sy: k, rot: r + Math.sin(b * 3 + i) * 0.08 });
    });
    caption(ctx, b, 4.25, '老鼠哪搬得動高麗菜？', CAP.x, CAP.y, CAP.size, { name: '張阿姨', faces: [IMG.cut_zhang] });
  },
  2: (ctx, b, IMG) => {
    toss(ctx, IMG.art_r_menu, b, 4.6, 400, 300, 540, -0.07, [-700, -400]);
    toss(ctx, IMG.art_i_rcA, b, 5.3, 800, 205, 400, 0.08, [-300, -600]);
    // the price on the menu, and the price on the bill
    const kd = springU(b, 5.3, SPRING.bouncy);
    if (kd > 0.01) {
      const roll = E.inOutCubic(prog(b, 5.9, 6.25)), x = 250, y = 850, size = 250;
      ctx.save(); ctx.beginPath(); ctx.rect(x - 110, y - size * 1.05, 220, size * 1.36); ctx.clip();
      sticker(ctx, '2', x, y - roll * size * 1.3, size, { family: UI, weight: 400, sx: kd, sy: kd, swk: 0.055 });
      sticker(ctx, '4', x, y + (1 - roll) * size * 1.3, size, { family: UI, weight: 400, fill: C.accent, swk: 0.055 });
      ctx.restore();
      const q = 1 + 0.16 * wobble(b - 6.25, 3, 8);
      sticker(ctx, '8', x + 150, y, size, { family: UI, weight: 400, sx: kd * q, sy: kd * (2 - q), fill: roll >= 1 ? C.accent : C.paper, swk: 0.055 });
      sticker(ctx, '0', x + 300, y, size, { family: UI, weight: 400, sx: kd * q, sy: kd * (2 - q), fill: roll >= 1 ? C.accent : C.paper, swk: 0.055 });
    }
    const kp = springU(b, 6.5, SPRING.wobbly);
    if (kp > 0.01) chip(ctx, '+200', 640, 610, 96, { bg: C.accent, ring: C.ink, sx: kp, sy: kp, rot: -0.1, align: 'center', bold: true });
    caption(ctx, b, 4.25, '我卻找不到錢去了哪裡。', W - CAP.x, CAP.y, CAP.size, { name: '方店長', align: 'right', faces: [IMG.cut_fang] });
  },
  3: (ctx, b, IMG) => {
    toss(ctx, IMG.art_y_complaint, b, 4.6, 420, 300, 560, -0.06, [-700, -400]);
    // the loudest man in the shop is made of paper
    const im = IMG.cut_huang, kr = springU(b, 4.85, { stiffness: 230, damping: 13 });
    if (kr > 0.01) {
      const fold = E.inCubic(prog(b, 6.5, 6.9)), amp = 12 * (1 - prog(b, 6.3, 6.5)) * (b < 6.5 ? 1 : 0);
      const hgt = 880, x = 1540 + noise1(b * 34, 3) * amp, y = H + 60 + (1 - kr) * 900 + noise1(b * 34, 7) * amp;
      cutout(ctx, im, x, y, hgt, { sy: lerp(1, 0.05, fold), sx: 1 + fold * 0.12, rot: fold * 0.06 });
    }
    caption(ctx, b, 4.25, '那天到底發生了什麼事。', CAP.x, CAP.y, CAP.size, { name: '怡秀', faces: [IMG.cut_yixiu] });
  },
  4: (ctx, b, IMG) => {
    toss(ctx, IMG.art_q_group, b, 4.6, 380, 205, 460, -0.06, [-700, -400]);
    toss(ctx, IMG.art_i_letter, b, 5.4, 740, 178, 360, 0.07, [-300, -600]);
    // thirty-five in the group. Then thirty-four.
    const x0 = 1320, y0 = 560, gap = 70;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) {
      const id = j * 7 + i, k = springU(b, 5.0 + (i + j) * 0.035, SPRING.bouncy); if (k <= 0.01) continue;
      const out = id === 17, fall = out ? E.inQuad(prog(b, 6.0, 6.9)) : 0, nud = out ? Math.sin(prog(b, 5.75, 6.0) * Math.PI) * 10 : 0;
      ctx.fillStyle = out ? '#FFFFFF' : C.ink; ctx.strokeStyle = out ? C.ink : C.paper; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(x0 + i * gap + nud + fall * 130, y0 + j * gap + fall * 620, 22 * k, 0, TAU); ctx.fill(); ctx.stroke();
    }
    caption(ctx, b, 4.25, '問她，她就把房門關上。', W - CAP.x, CAP.y, CAP.size, { name: '晴暄媽媽', align: 'right', faces: [IMG.cut_qmom] });
  },
  5: (ctx, b, IMG) => {
    tossSlip(ctx, IMG.job5, b, 4.5, 1380, 212, 940, 0.035, [1100, -100], { crop: [0, 0, 2022, 410] });
    // the only clue: a call number
    [['435.2', 430], ['8337', 620]].forEach(([str, y], li) => stickerLine(ctx, str, 112, y, 178, { family: UI, weight: 400, fill: C.accent, swk: 0.055, track: 4,
      tf: (i) => { const t0 = 5.5 + li * 0.5 + i * 0.09; if (b < t0) return null; const k = springU(b, t0, SPRING.snappy); return { sx: lerp(1.5, 1, k), sy: lerp(1.5, 1, k) }; } }));
    caption(ctx, b, 4.3, '請替我找回一個遲到了很久的答案。', CAP.x, CAP.y, 74, { name: '（沒有署名）', tabColor: C.ink2, faces: [null], faceBg: C.ink2 });
  },
  6: (ctx, b, IMG) => {
    toss(ctx, IMG.art_k_seat, b, 4.6, 410, 290, 540, -0.06, [-700, -400]);
    toss(ctx, IMG.art_i_robin6, b, 5.4, 1570, 290, 400, 0.07, [600, -400]);
    for (let i = 0; i < 6; i++) {   // somebody drew hearts on the seat cards
      const t0 = 5.5 + i * 0.5, p = prog(b, t0, t0 + 2.2); if (p <= 0 || p >= 1) continue;
      const k = springU(b, t0, SPRING.bouncy), x = 430 + (hash01(i, 31) - 0.5) * 520 + Math.sin(b * 2 + i) * 22, y = 620 - p * 420;
      ctx.save(); ctx.globalAlpha = 1 - E.inCubic(p); heart(ctx, x, y, 110 * k * (0.7 + hash01(i, 32) * 0.6), C.accent, Math.sin(b * 2 + i) * 0.2); ctx.restore();
    }
    caption(ctx, b, 4.25, '二樓的房間看得到海喔！', CAP.x, CAP.y, CAP.size, { name: '晴暄媽媽', faces: [IMG.cut_qmom] });
  },
  7: (ctx, b, IMG) => {
    toss(ctx, IMG.art_i_letter7, b, 4.6, 400, 290, 520, -0.07, [-700, -400]);
    toss(ctx, IMG.art_x_photo, b, 5.3, 1500, 300, 540, 0.06);
    toss(ctx, IMG.art_x_ferry, b, 6.0, 950, 205, 400, -0.04, [0, -700]);
    caption(ctx, b, 4.25, '請把這封信親手交給他。', CAP.x, CAP.y, CAP.size, { name: '約翰', faces: [IMG.cut_john7] });
  },
  8: (ctx, b, IMG) => {
    toss(ctx, IMG.art_n_wang, b, 4.6, 1480, 310, 500, 0.05);
    toss(ctx, IMG.art_n_lin, b, 5.2, 1040, 185, 360, -0.07, [300, -600]);
    toss(ctx, IMG.art_n_zhao, b, 5.8, 1640, 640, 400, -0.04, [600, 400]);
    wave52(ctx, b, 560, 5.6);
    caption(ctx, b, 4.25, '今天，有人聽我們說了。', CAP.x, CAP.y, CAP.size, { name: '聽濤安養院', faces: [IMG.cut_lin8, IMG.cut_zhao8, IMG.cut_li8] });
  },
  9: (ctx, b, IMG) => {
    // 迴響: every word said gets an echo. The rings open from the word on her slide; this time the client is him.
    for (let i = 0; i < 3; i++) { const p = prog(b, 6.5 + i * 0.25, 7.6 + i * 0.25); if (p <= 0 || p >= 1) continue; ctx.save(); ctx.strokeStyle = C.accent; ctx.globalAlpha = 1 - p; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(R9.x, R9.y, 120 + E.outCubic(p) * 640, 0, TAU); ctx.stroke(); ctx.restore(); }
    tossSlip(ctx, IMG.job9, b, 4.45, 430, 168, 760, -0.03, [-1100, -100], { crop: [0, 0, 1100, 400] });
    caption(ctx, b, 5.0, '今晚，請準時回家吃飯。', W - CAP.x, CAP.y, CAP.size, { name: '尋介', align: 'right', tabColor: '#2F5D50', faces: [IMG.cut_me] });
  },
};
function chapter(c) {
  return (ctx, u, IMG) => {
    const b = u - c.u0;
    if (b < 4) {
      plate(ctx, 'a' + c.n, u, { zoom: punch(u, c.u0, 0.035) });
      if (c.n === 8) rainLines(ctx, u, 0.35);
      BAR_A[c.n]?.(ctx, b);
      slate(ctx, b, c);
    } else {
      plate(ctx, 'b' + c.n, u, { zoom: punch(u, c.u0 + 4, 0.045) });
      BAR_B[c.n](ctx, b, IMG);
    }
  };
}

// ---------------------------------------------------------------- chapter ten keeps its secret   (u 88..96)
// One long take: the houseboat sailing on into the night. No place, no title, no client. The slip stays sealed.
const SEAL = { x: 1330, y: 250, w: 1040, rot: -0.025 };
const SEAL_RECT = [SEAL.x - SEAL.w / 2, SEAL.y - SEAL.w * 504 / 2022 / 2, SEAL.w, SEAL.w * 504 / 2022];
function chapterTen(c) {
  const TILT = [-0.07, 0.05, -0.03];
  return (ctx, u, IMG) => {
    const b = u - c.u0, x = 110, y = 955, size = 236, yTop = y - size * 0.98;
    plate(ctx, 'a' + c.n, u, { zoom: punch(u, c.u0, 0.035) });
    // the slate: a number and a chapter, and where the title should be, three question marks, one to a half beat
    if (b < 4.3) {
      stickerLine(ctx, '？？？', x, y, size, { track: 6, accent: true, tf: (i) => {
        const k = springU(b, -0.08 + i * 0.5, SPRING.bouncy); if (k <= 0.01) return null;
        const o = E.inCubic(prog(b, 3.6 + i * 0.07, 3.98 + i * 0.07)), nod = Math.sin(b * Math.PI * 0.5 + i * 1.1);
        return { sx: k, sy: k, rot: TILT[i] + nod * 0.06 + o * (i % 2 ? 0.5 : -0.5), dy: nod * 6 + o * 460 };
      } });
      const kc = springU(b, -0.12, SPRING.bouncy), kl = springU(b, 0.2, SPRING.snappy), oc = E.inCubic(prog(b, 3.55, 3.95)) * 1000;
      if (kc > 0.01) {
        const w = chip(ctx, '#0010', x + 4 - oc, yTop - 50, 78, { sx: kc, sy: kc, bold: true });
        if (kl > 0.01) chip(ctx, '第十章', x + 4 + w + 22 - (1 - kl) * 60 - oc, yTop - 50, 74, { bg: C.paper, fg: C.ink, ring: C.ink, family: DISPLAY, weight: 700, alpha: clamp(kl * 2) });
      }
    }
    // the slip itself, inked out, and stamped
    tossSlip(ctx, sealedSlip(IMG), b, 4.45, SEAL.x, SEAL.y, SEAL.w, SEAL.rot, [1100, -100]);
    const ks = springU(b, 5.95, { stiffness: 260, damping: 15 });
    if (ks > 0.01) sticker(ctx, '？', SEAL.x + 250, SEAL.y + 150, 330, { fill: C.accent, sx: lerp(2.4, 1, ks), sy: lerp(2.4, 1, ks), rot: 0.2 + Math.sin(b * 1.7) * 0.03, alpha: clamp(ks * 4) });
    caption(ctx, b, 4.6, '最後一件委託，留給你親自打開。', CAP.x, CAP.y, CAP.size);
  };
}

// ---------------------------------------------------------------- finale 1  紀念品   (u 96..104)
// Every commission leaves one thing on the shelf. These are the game's own souvenir cards.
const SOUV = ['s_receipt', 's_photo', 'i_card', 's_cranes', 'i_bookmark', 's_robin6', 's_chop', 's_grp8', 's_paint9'];
const slot = (n) => { const i = (n - 1) % 5, j = Math.floor((n - 1) / 5); return [234 + i * 363, 470 + j * 345, 322, (hash01(n, 41) - 0.5) * 0.09]; };
let QCARD = null;
function secretCard() {   // the tenth souvenir: same print, nothing on it but a question mark
  if (!QCARD) {
    QCARD = document.createElement('canvas'); QCARD.width = 1200; QCARD.height = 900;
    const g = QCARD.getContext('2d'); g.fillStyle = '#F1E7D6'; g.fillRect(0, 0, 1200, 900);
    sticker(g, '？', 600, 690, 640, { fill: C.accent, rot: 0.06 });
  }
  return QCARD;
}
function sceneSouv(ctx, u, IMG) {
  fill(ctx, C.cream);
  const z = 1 + 0.03 * prog(u, U_FIN, U_CROWD);
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
  for (let n = 1; n <= 10; n++) {
    const [x, y0, w, rot] = slot(n), t0 = U_FIN + (n - 1) * 0.5 - 0.06;
    const k = springU(u, t0, { stiffness: 320, damping: 22 });
    if (k <= 0.005) continue;
    const beat = 0.012 * Math.sin((u + n * 0.37) * Math.PI), lift = bump(u, U_FIN + 6.05 + n * 0.115, 0.3);   // a roll call runs along the shelf
    const s = lerp(1.9, 1, k) * (1 + 0.08 * lift), r = rot + (1 - k) * (n % 2 ? 0.5 : -0.5) + beat + lift * (n % 2 ? 0.035 : -0.035), y = y0 - lift * 34;
    const im = n === 10 ? secretCard() : IMG['art_' + SOUV[n - 1]];
    photo(ctx, im, x, y - (1 - k) * 120, (w + w * 0.09) * s, r, n === 5 ? { crop: [30, 200, 720, 540] } : {});
    const kc = springU(u, t0 + 0.12, SPRING.bouncy);
    if (kc > 0.01) chip(ctx, '#' + String(n).padStart(4, '0'), x, y + 150, 46, { align: 'center', sx: kc, sy: kc, bold: true });
  }
  ctx.restore();
  stickerLine(ctx, '十件委託', 110, 200, 150, { track: 4, tf: (i) => popIn(u, U_FIN - 0.12, i, 0.07), accent: [0] });
  stickerLine(ctx, '十樣紀念品', W - 110, 200, 150, { align: 'right', track: 4, tf: (i) => popIn(u, U_FIN + 4.42, i, 0.07), accent: [0] });
}

// ---------------------------------------------------------------- finale 2  人海   (u 104..112)
// The sea of people, for real this time: everyone you meet in the game.
const ROWS = [
  { y: 770, h: 300, d: 0.45, list: ['lin8', 'zhao8', 'cai8', 'li8', 'boss8', 'adi8', 'zhou9', 'bear9', 'xiang9', 'wen9', 'yu9', 'qi9', 'hai7', 'zhu7', 'adi7', 'qin7'] },
  { y: 915, h: 400, d: 0.7, list: ['wang', 'lin', 'kai', 'de', 'zhe', 'kui', 'fang', 'liu', 'an', 'chen', 'huang', 'zhou', 'peishan', 'zihao', 'librarian'] },
  { y: 1110, h: 500, d: 1, list: ['zhang', 'yixiu_joy', 'qmom', 'uncle', 'xie7', null, null, 'lan7', 'john7', 'qing_joy', 'xu8', 'cat'] },
];
// names as the game gives them
const NAMES = { zhang: '張阿姨', kai: '阿凱', lin: '林伯', wang: '王婆婆', fang: '方店長', zhe: '阿哲', kui: '小葵', de: '阿德', yixiu: '怡秀', liu: '劉店長', an: '小安',
  chen: '陳阿伯', huang: '黃先生', qing: '晴暄', zihao: '子豪', peishan: '佩珊', zhou: '周老師', qmom: '晴暄媽媽', librarian: '鄭館員', uncle: '舅舅',
  xie7: '謝老闆', lan7: '嵐俊', john7: '約翰', hai7: '阿海', qin7: '秀琴姐', adi7: '阿弟', zhu7: '阿珠', xu8: '許社工', adi8: '阿蒂', boss8: '黃主任',
  zhao8: '趙爺爺', cai8: '蔡爺爺', li8: '李奶奶', lin8: '林阿嬤', zhou9: '老周', xiang9: '阿翔', wen9: '小雯', bear9: '大熊', yu9: '品妤', qi9: '美琪' };
const TAGS = [];
const HORIZON = [[366, 46, 0.2], [410, 62, 0.32], [468, 84, 0.46]];   // the crowd goes on as 人, all the way back
function sceneCrowd(ctx, u, IMG) {
  fill(ctx, C.sky);
  const dusk = E.inOutCubic(prog(u, U_END - 1.3, U_END - 0.05));
  const z = Math.exp(Math.log(1.075) * prog(u, U_CROWD - 1, U_END));               // a slow dolly in
  const waveAmp = E.inOutCubic(prog(u, U_CROWD + 3.2, U_CROWD + 4));
  const swell = (x, ph) => Math.max(0, Math.sin(u * Math.PI / 2 - x * 0.0034 - ph)) ** 3 * waveAmp;   // a wave passes through them
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = C.navy;
  HORIZON.forEach(([y, size, a], gi) => {
    ctx.font = font(size, 700, DISPLAY);
    const step = size * 1.42, n = Math.ceil(W / step) + 3, zz = 1 + (z - 1) * (0.12 + gi * 0.1);
    for (let i = 0; i < n; i++) {
      const x0 = (i - 1 + (gi & 1 ? 0.5 : 0)) * step, x = W / 2 + (x0 - W / 2) * zz;
      const k = springU(u, U_CROWD - 1.0 + gi * 0.1 + hash01(i + gi * 40, 71) * 0.3, SPRING.bouncy);
      if (k <= 0.01) continue;
      const ph = x0 * 0.006 - u * 1.6 + gi;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y + Math.sin(ph) * size * 0.1 - swell(x0, 0.9 - gi * 0.2) * size * 0.35); ctx.rotate(Math.cos(ph) * 0.1);
      ctx.scale(k * zz, k * zz); ctx.fillText('人', 0, 0); ctx.restore();
    }
  });
  ROWS.forEach((row, ri) => {
    const n = row.list.length, zz = 1 + (z - 1) * row.d;
    row.list.forEach((key, i) => {
      if (!key) return;
      const x0 = lerp(-40, W + 40, (i + 0.5) / n) + (ri === 1 ? 30 : 0), cdist = Math.abs(x0 - W / 2) / (W / 2);
      const t0 = U_CROWD - 0.85 + ri * 0.18 + cdist * 0.45 + hash01(i + ri * 20, 51) * 0.12, k = springU(u, t0, SPRING.bouncy);
      if (k <= 0.01) return;
      const im = IMG['cut_' + key], beat = Math.sin((u + hash01(i + ri * 20, 52)) * Math.PI) * 0.018, sw = swell(x0, (2 - ri) * 0.25);
      const hgt = (key === 'cat' ? row.h * 0.42 : row.h * (im ? Math.min(1.12, im.height / 780) : 1)) * zz;
      const px = W / 2 + (x0 - W / 2) * zz, py = row.y + (row.y - 800) * (zz - 1) + (1 - k) * 420 - sw * 52 * row.d;
      if (NAMES[key.split('_')[0]] && x0 > 70 && x0 < W - 70) TAGS.push({ name: NAMES[key.split('_')[0]], x: px, y: py - hgt, x0: x0 + ri });
      cutout(ctx, im, px, py, hgt,
        { sy: lerp(0.6, 1, k) * (1 + beat + sw * 0.05), sx: lerp(1.2, 1, k) * (1 - beat - sw * 0.03), rot: sw * 0.035 * (i % 2 ? 1 : -1) });
    });
    if (ri < 2) { ctx.fillStyle = 'rgba(205,235,238,0.34)'; ctx.fillRect(0, 0, W, H); }   // air between the rows
  });
  // the two of them, last and in front
  [['me_wave', 852, 0], ['robin_wave', 1080, 0.14]].forEach(([key, x, d]) => {
    const k = springU(u, U_CROWD + 1.45 + d, SPRING.bouncy); if (k <= 0.01) return;
    const beat = Math.sin((u + d * 3) * Math.PI) * 0.02, zz = 1 + (z - 1) * 1.25, sw = swell(x, 0);
    TAGS.push({ name: key === 'me_wave' ? '尋介' : '羅賓', x: W / 2 + (x - W / 2) * zz + (key === 'me_wave' ? -30 : 30), y: 1150 - sw * 40 - (key === 'me_wave' ? 690 : 650) * zz + 20, lead: key === 'me_wave' ? 1 : 2, x0: x });
    cutout(ctx, IMG['cut_' + key], W / 2 + (x - W / 2) * zz, 1150 + (1 - k) * 600 - sw * 40, (key === 'me_wave' ? 690 : 650) * zz,
      { sy: lerp(0.6, 1, k) * (1 + beat), sx: lerp(1.2, 1, k) * (1 - beat) });
  });
  // a roll call: every one of them has a name
  // names surface all over the crowd, never two neighbours in a row
  TAGS.sort((p, q) => p.x0 - q.x0);
  const turn = TAGS.map((g, i) => [hash01(i, 91), i]).sort((p, q) => p[0] - q[0]).reduce((m, [, i], n) => (m[i] = n, m), []);
  TAGS.forEach((g, i) => {
    const lead = g.lead, t0 = lead ? U_CROWD + 6.3 + g.lead * 0.25 : U_CROWD + 1.1 + turn[i] * 0.128, kin = springU(u, t0, SPRING.bouncy);
    if (kin <= 0.01) return;
    const kout = lead ? 0 : E.inCubic(prog(u, t0 + 1.0, t0 + 1.25)); if (kout >= 1) return;
    const sc = kin * (1 - kout);
    chip(ctx, g.name, g.x, g.y - 34 - (1 - kin) * 30, lead ? 78 : 60, { bg: lead ? C.accent : C.paper, fg: lead ? '#FFFFFF' : C.ink, ring: C.ink, align: 'center', family: DISPLAY, weight: 700, sx: sc, sy: sc, rot: (hash01(i, 77) - 0.5) * 0.08 });
  });
  TAGS.length = 0;
  stickerLine(ctx, '這座城市的每個人，', W / 2, 150, 106, { align: 'center', track: 4, tf: (i) => popIn(u, U_CROWD + 0.25, i, 0.05), accent: [5, 6, 7] });
  stickerLine(ctx, '都有自己的故事。', W / 2, 284, 106, { align: 'center', track: 4, tf: (i) => popIn(u, U_CROWD + 2.45, i, 0.05), accent: [5, 6] });
  if (dusk > 0) { ctx.fillStyle = `rgba(35,42,71,${0.86 * dusk})`; ctx.fillRect(0, 0, W, H); }   // night comes on
}

// ---------------------------------------------------------------- end card   (u 112..)
const TAGV = [['在人海中接受委託', 1802, 222, 2, [1, 2]], ['在故事裡尋找歸處', 1694, 222 + 86, 3, [6, 7]]];
const CREDIT = '原案・企劃　林君潔　｜　林君潔 × 知更鳥　製作';
function sceneEnd(ctx, u, IMG) {
  const pe = prog(u, U_END + 4.4, 124.6), push = Math.exp(Math.log(1.065) * pe * pe * (3 - 2 * pe));   // the dolly never quite stops
  plate(ctx, 'end', u, { zoom: punch(u, U_END, 0.05) * push, fy: 0.42 });
  stickerLine(ctx, '航進人海', 215, 320, 204, { vertical: true, lead: 1.07, accent: [2],
    tf: (i) => { const k = springU(u, U_END - 0.06 + i * 0.09, SPRING.bouncy); if (k <= 0.01) return null; const s = lerp(1.9, 1, k);
      const bob = i === 2 ? Math.sin(u * Math.PI / 2) : 0;   // the 人 rides the swell
      return { sx: s, sy: s, rot: (1 - k) * (i % 2 ? 0.25 : -0.25) + bob * 0.035, dy: Math.sin(u * 0.8 + i) * 3 + bob * 5 }; } });
  // the English name runs down the spine of the title
  const ks = springU(u, U_END + 1, SPRING.snappy);
  if (ks > 0.01) {
    const str = 'SAILING THROUGH LIVES';
    ctx.save(); ctx.translate(374, 168 - (1 - ks) * 90); ctx.rotate(Math.PI / 2); ctx.globalAlpha = clamp(ks * 1.5);
    ctx.font = font(28, 400, UI); ctx.letterSpacing = '9px'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.strokeStyle = C.ink; ctx.lineWidth = 9; ctx.strokeText(str, 0, 0);
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(str, 0, 0); ctx.letterSpacing = '0px'; ctx.restore();
  }
  // the line the game opens with, set the way it would be on a book cover
  TAGV.forEach(([str, x, y, t0, acc]) => stickerLine(ctx, str, x, y, 76, { vertical: true, lead: 1.09, swk: 0.1, accent: acc, tf: (i) => popIn(u, U_END + t0, i, 0.07) }));
  // one heart, the way the game draws them
  const kh = springU(u, U_END + 7.94, SPRING.wobbly);
  if (kh > 0.01) heart(ctx, 952, 408 - Math.sin((u - U_END - 8) * 0.9) * 8, 118 * kh, C.accent, Math.sin(u * 1.3) * 0.08);
  // credits, as the game signs itself
  const kc = springU(u, U_END + 3.94, { stiffness: 250, damping: 19 });
  if (kc > 0.01) {
    const h = 104, R = 1846, yc = 980, tile = 80;
    ctx.save(); ctx.translate(0, (1 - kc) * 200);
    ctx.font = font(37, 400, DISPLAY); const tw = ctx.measureText(CREDIT).width;
    ctx.font = font(46, 600, MARK); const cw = ctx.measureText('Cavis').width;
    const w = 20 + tile + 14 + Math.max(cw, 150) + 34 + 34 + tw + 44, x0 = R - w;
    dropShadow(ctx, x0, yc - h / 2, w, h, 30, 12, 0.3);
    ctx.fillStyle = C.gold; rrect(ctx, x0 - 4, yc - h / 2 - 4, w + 8, h + 8, 34); ctx.fill();
    ctx.fillStyle = C.navy; rrect(ctx, x0, yc - h / 2, w, h, 30); ctx.fill();
    const kl = springU(u, U_END + 4.2, SPRING.bouncy);
    if (IMG.logo && kl > 0.01) { ctx.save(); ctx.translate(x0 + 20 + tile / 2, yc); ctx.scale(kl, kl); ctx.rotate((1 - kl) * -0.5); ctx.drawImage(IMG.logo, -tile / 2, -tile / 2, tile, tile); ctx.restore(); }
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const xw = x0 + 20 + tile + 14;
    ctx.font = font(46, 600, MARK); ctx.fillText('Cavis', xw, yc + 6);
    ctx.font = font(14, 400, UI); ctx.letterSpacing = '5px'; ctx.fillText('INDIE STUDIO', xw + 2, yc + 30); ctx.letterSpacing = '0px';
    const xd = xw + Math.max(cw, 150) + 34;
    ctx.fillStyle = C.gold; ctx.fillRect(xd - 1, yc - 24, 2, 48);
    ctx.fillStyle = '#FFFFFF'; ctx.font = font(37, 400, DISPLAY); ctx.fillText(CREDIT, xd + 34, yc + 13);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- the cut
const SEG = [
  { u0: 0, draw: sceneSea }, { u0: 4, draw: sceneTitle }, { u0: 8, draw: sceneHarbor }, { u0: 11, draw: sceneTwo }, { u0: 13.5, draw: sceneCards },
  ...CH.map((c) => ({ u0: c.u0, draw: c.teaser ? chapterTen(c) : chapter(c) })),
  { u0: U_FIN, draw: sceneSouv }, { u0: U_CROWD, draw: sceneCrowd }, { u0: U_END, draw: sceneEnd },
];
// transition INTO segment i, ending on its downbeat: [segment index, length in beats, fn]
const craneLead = (ctx, x, y, p) => crane(ctx, x, y, 330, -0.25 + Math.sin(p * 9) * 0.06, Math.sin(p * 22));
const TRANS = new Map([
  [3, [0.6, TR.whip(1)]], [4, [0.45, TR.push()]], [5, [0.7, TR.portal(BTN)]],
  [6, [0.6, TR.whip(1)]], [7, [0.7, TR.feed()]], [8, [0.8, TR.tiles(4, 3)]], [9, [0.9, TR.slant(craneLead)]], [10, [0.8, TR.book()]],
  [11, [1.0, TR.wave()]], [12, [0.9, TR.rain(24)]], [13, [0.8, TR.echo(W / 2, H / 2)]], [14, [0.8, TR.clock()]],
  [15, [0.8, TR.portal(SEAL_RECT)]], [16, [0.5, TR.push()]],
]);
function draw(ctx, u, t, IMG) {
  let i = SEG.length - 1;
  while (i > 0 && u < SEG[i].u0) i--;
  const next = SEG[i + 1], tr = next && TRANS.get(i + 1);
  if (tr && u >= next.u0 - tr[0]) {
    const p = (u - (next.u0 - tr[0])) / tr[0];
    tr[1](ctx, p, (c) => SEG[i].draw(c, u, IMG), (c) => next.draw(c, u, IMG));
  } else SEG[i].draw(ctx, u, IMG);
}

// a breath of grain over everything, after the shutter average so it stays crisp
let GRAIN = null;
function post(ctx, u, t) {
  if (!GRAIN) {
    GRAIN = document.createElement('canvas'); GRAIN.width = 512; GRAIN.height = 512;
    const g = GRAIN.getContext('2d'), d = g.createImageData(512, 512), r = M.mulberry32(7);
    for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() - 0.5) * 110; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  const f = Math.round(t * 60), ox = Math.floor(hash01(f, 61) * 512), oy = Math.floor(hash01(f, 62) * 512);
  ctx.save(); ctx.globalAlpha = 0.045; ctx.globalCompositeOperation = 'overlay';
  for (let y = -oy; y < H; y += 512) for (let x = -ox; x < W; x += 512) ctx.drawImage(GRAIN, x, y);
  ctx.restore();
}

await M.film({
  draw, post, hits: SOFT,
  fonts: ['700 100px Display', '400 100px Display', '400 100px UI', '600 100px Mark'],
  images,
  samples: (t) => (t > 81 ? 8 : 14),
  async init() {
    Object.assign(MAN, await fetch('assets/plates/manifest.json').then((r) => r.json()));
    setupUses();
  },
});
// plates are decoded on demand; the renderer awaits seek, so the frames are there before the draw
{
  const base = window.seek;
  window.seek = async (t) => { await ensurePlates(t); base(t); };
  await window.seek(0);
}
