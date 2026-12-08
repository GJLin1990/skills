// 計程留聲車: promo film. A pure function of time: window.seek(t) paints frame t (lib/motion.js).
// Timing is in beats (u) on the measured grid (beats.json, 160 bpm); docs/shotlist.md is the plan.
// Everything pictured is the game itself: location plates, character stickers and car cut-outs rendered by
// the game, and gameplay recorded frame by frame with its real HUD (assets/seq, see ../capture).
import * as M from './lib/motion.js';
import * as K from './kit.js';
import { CHAPTERS, LAST, TOWN, MODS, RESCUE } from './data.js';

const { W, H, TAU, E, prog, lerp, clamp, bump, springU, SPRING, wobble, kf, hash01, noise1, fill, rrect, cover, zoomAbout, layout,
  C, HN, FR, F, tx, tw, mtx, mtw, typeUp, slideUp, tape, tapeK, sticker, pop, headBadge, carSticker, paper, roadLine, burst, stamp,
  clip, drawClip, clipState, findFrame, loupe, rain, im } = K;

const FPB60 = 22.5, FPB30 = 11.25;          // source frames per beat at 160 bpm
const SUB = '#b9c4da';                       // secondary text on navy

// ---------------------------------------------------------------- small drawing helpers
function gl(ctx, ch, x, y, size, color, sx = 1, sy = 1, rot = 0, bold = 0.03, fam = HN, weight = 400) {
  if (Math.abs(sx) < 1e-3 || Math.abs(sy) < 1e-3) return;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sx, sy);
  ctx.font = F(size, fam, weight); ctx.textAlign = 'center'; ctx.fillStyle = color;
  if (bold) { ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.lineWidth = size * bold; ctx.strokeText(ch, 0, 0); }
  ctx.fillText(ch, 0, 0);
  ctx.restore();
}
function heart(ctx, x, y, s, color = C.robin) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, 0.34);
  ctx.bezierCurveTo(-0.62, -0.1, -0.5, -0.62, -0.22, -0.62); ctx.bezierCurveTo(-0.08, -0.62, 0, -0.5, 0, -0.4);
  ctx.bezierCurveTo(0, -0.5, 0.08, -0.62, 0.22, -0.62); ctx.bezierCurveTo(0.5, -0.62, 0.62, -0.1, 0, 0.34);
  ctx.fill(); ctx.restore();
}
function check(ctx, x, y, r, k, color = C.paper, ring = true) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color;
  if (ring) { ctx.lineWidth = r * 0.16; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
  const p = clamp(k);
  ctx.lineWidth = r * 0.24; ctx.beginPath(); ctx.moveTo(-r * 0.45, 0.02 * r);
  const a = Math.min(1, p * 2), b = clamp(p * 2 - 1);
  ctx.lineTo(-r * 0.45 + r * 0.33 * a, 0.02 * r + r * 0.34 * a);
  if (b > 0) ctx.lineTo(-r * 0.12 + r * 0.6 * b, r * 0.36 - r * 0.74 * b);
  ctx.stroke(); ctx.restore();
}
// odometer roll between two 2-digit numbers (the taxi meter)
function rollNum(ctx, x, y, size, from, to, k, color, weight = 700) {
  const a = String(from).padStart(2, '0'), b = String(to).padStart(2, '0');
  ctx.save();
  ctx.font = F(size, FR, weight); ctx.fillStyle = color; ctx.textAlign = 'center';
  const dw = ctx.measureText('0').width * 1.02, h = size * 0.98;
  ctx.beginPath(); ctx.rect(x - 8, y - size * 0.86, dw * 2 + 16, size * 1.04); ctx.clip();
  for (let i = 0; i < 2; i++) {
    const cx = x + dw * (i + 0.5);
    if (a[i] === b[i] || k >= 1) { ctx.fillText(b[i], cx, y); continue; }
    const kk = E.outBack(clamp(k * (i === 0 ? 0.85 : 1)), 1.2);
    ctx.fillText(a[i], cx, y - kk * h);
    ctx.fillText(b[i], cx, y + (1 - kk) * h);
  }
  ctx.restore();
  return dw * 2;
}
function card(ctx, x, y, w, h, color, r = 22) {
  ctx.fillStyle = 'rgba(59,49,66,0.22)'; rrect(ctx, x + 8, y + 16, w, h, r); ctx.fill();
  ctx.fillStyle = color; rrect(ctx, x, y, w, h, r); ctx.fill();
}
// a plain two-line label used over gameplay: a big tape and a smaller one under it
function featureLabel(ctx, u, u0, big, small, o = {}) {
  const x = o.x ?? 72, y = o.y ?? 858;
  if (small) tape(ctx, small, x + 26, y + 80, 46, { bg: o.dark ? C.paper : C.ink, fg: o.dark ? C.navy : C.paper, rot: -0.012, k: tapeK(u, u0 + (o.delay ?? 1.6)), mixed: true, bold: 0.02 });
  tape(ctx, big, x, y, o.size ?? 104, { bg: o.dark ? C.navy : C.paper, fg: o.dark ? C.paper : C.ink, rot: -0.03, k: tapeK(u, u0 - 0.12), mixed: true, bold: 0.035 });
}

// ---------------------------------------------------------------- clips (set up once the logs are in)
const CL = {};
function defineClips() {
  CL.hookA = clip('hook_a', 0, 4, (u) => 3 + u * FPB60);
  CL.hookB = clip('hook_b', 4, 8, (u) => 3 + (u - 4) * FPB60);
  // chase view; the game's own V-key view toggle (source frame 150) lands on beat 70
  CL.chase = clip('drive', 64, 70, (u) => 150 - (70 - u) * FPB60);
  CL.cock = clip('drive', 70, 76, (u) => 150 + (u - 70) * FPB60 * 0.65);
  // red light: brake to the line, the passenger's plea, the game's own choice card, the answer
  const rS = findFrame('red', (s, i) => i > 10 && s.kmh < 0.5, 136), rC = findFrame('red', (s) => s.safe, 170), rP = findFrame('red', (s) => /安全第一/.test(s.toast), 213);
  CL.red = clip('red', 76, 86, (u) => kf(u, [[76, rS - 64], [78, rS + 2], [80, rC + 3], [84, rP + 2], [86, rP + 2 + 2 * FPB30]], E.linear));
  // running a red: the camera flash on beat 87
  const cF = findFrame('redcam', (s, i, log) => s.red > log[0].red, 40);
  CL.redcam = clip('redcam', 86, 90, (u) => cF + 1 + (u - 87) * FPB30);
  // the lamp post: impact on beat 92
  const cH = findFrame('crash', (s, i, log) => s.bump > log[0].bump, 30);
  CL.crash = clip('crash', 90, 96, (u) => (u < 92 ? cH - (92 - u) * FPB30 * 1.25 : cH + (u - 92) * FPB30));
  CL.crashHit = cH;
  // Sol 改裝坊: every click of the real shop panel lands on a beat
  CL.mod = clip('mod', 128, 144, (u) => kf(u, [[127.5, 0], [128, 6], [129, 31], [130, 49], [131, 67], [132, 85], [133, 95], [134, 113], [135, 131],
    [136, 149], [137, 159], [138, 177], [139, 186], [140, 195], [141, 213], [144, 258]], E.linear));     // roof: ghost, ramen, burger, bubble tea (bought)
  CL.modrun = clip('modrun', 148, 152, (u) => 20 + (u - 148) * FPB60);
  // typhoon day: chase, then the game's view toggle on beat 196 (cockpit, wipers)
  const sV = findFrame('storm', (s, i, log) => s.view !== log[0].view, 92);
  CL.storm = clip('storm', 192, 200, (u) => sV + (u - 196) * FPB30);
  // the rescue run was recorded one frame in four: it plays at twice its speed
  CL.night = clip('night', 200, 208, (u) => 4 + (u - 200) * FPB30 * 1.05);
  // the last ride
  CL.sea = clip('fin_sea', 232, 236, (u) => 2 + (u - 232) * FPB60);
  CL.win = clip('fin_win', 236, 242, (u) => 2 + (u - 236) * FPB60);
  CL.two = clip('fin_two', 242, 246, (u) => 2 + (u - 242) * FPB30);
  CL.sun = clip('fin_sun', 246, 250, (u) => 2 + (u - 246) * FPB60 * 0.82);
}

// ---------------------------------------------------------------- S1 hook: the commission   (u 0..8)
function hookA(ctx, u) {
  if (!drawClip(ctx, CL.hookA, u, { hud: 0 })) fill(ctx, C.navy);
  // already slamming on frame 0
  const k0 = springU(u, -0.34, { stiffness: 420, damping: 22 });
  ctx.save();
  zoomAbout(ctx, lerp(1.5, 1, clamp(k0, 0, 1.1)), 330, 840);
  tape(ctx, '委託', 96, 884, 170, { rot: -0.045, bold: 0.04, k: 1 });
  ctx.restore();
  tape(ctx, '#0011', 524, 908, 144, { bg: C.robin, fg: C.paper, rot: 0.03, k: tapeK(u, 0.5), fam: FR, weight: 700, padY: 0.2 });
  tape(ctx, '委託人：手腕受傷的計程車司機', 122, 1022, 48, { bg: C.ink, fg: C.paper, rot: -0.012, k: tapeK(u, 2), bold: 0.02 });
}
function hookB(ctx, u) {
  if (!drawClip(ctx, CL.hookB, u, { hud: 0 })) fill(ctx, C.navy);
  const k0 = springU(u, 3.7, { stiffness: 420, damping: 22 });
  ctx.save();
  zoomAbout(ctx, lerp(1.4, 1, clamp(k0, 0, 1.1)), 480, 840);
  tape(ctx, '代開計程車', 96, 880, 150, { rot: -0.04, bold: 0.04, k: 1 });
  ctx.restore();
  // the meter counts up to fifteen days
  const n = Math.round(lerp(1, 15, E.outCubic(prog(u, 4.5, 6))));
  const kx = tapeK(u, 4.5);
  if (kx > 0.002) {
    ctx.save();
    ctx.translate(1010, 910); ctx.rotate(0.03); ctx.scale(clamp(kx, 0, 1.2), 1 + 0.12 * wobble(u - 6, 2.4, 6));
    ctx.fillStyle = 'rgba(59,49,66,0.22)'; rrect(ctx, 5, -170 + 9, 470, 218, 9); ctx.fill();
    ctx.fillStyle = C.robin; rrect(ctx, 0, -170, 470, 218, 9); ctx.fill();
    tx(ctx, String(n).padStart(2, '0'), 150, 0, 190, C.paper, { fam: FR, weight: 700, align: 'center' });
    tx(ctx, '天', 300, -6, 150, C.paper, { bold: 0.04 });
    ctx.restore();
  }
  tape(ctx, '司機休養的半個月，換我們出車', 122, 1022, 48, { bg: C.ink, fg: C.paper, rot: -0.012, k: tapeK(u, 6), bold: 0.02 });
}

// ---------------------------------------------------------------- S2 the crew   (u 8..12)
function crew(ctx, u) {
  paper(ctx, C.robin2, 'rgba(226,104,58,0.16)');
  const ground = 980;
  roadLine(ctx, 0, W * E.outCubic(prog(u, 7.7, 8.6)), ground + 14, C.robin);
  const A = pop(u, 7.7), B = pop(u, 8.8);
  const joy = u >= 10, sw = wobble(u - 10, 2.4, 5);
  sticker(ctx, joy ? 'xun_joy' : 'xun_calm', 770, ground, 760, { sx: A.sx * (1 - 0.05 * sw), sy: A.sy * (1 + 0.08 * sw), rot: -0.02 });
  sticker(ctx, joy ? 'robin_laugh_wave' : 'robin_joy', 1150, ground, 700, { sx: B.sx * (1 - 0.05 * sw), sy: B.sy * (1 + 0.08 * sw), rot: 0.025 });
  burst(ctx, 1150, 370, 190, 290, 10, prog(u, 10, 10.9), C.robin, 9, 0.3);
  // name tags
  tape(ctx, '尋介', 140, 700, 150, { rot: -0.03, k: tapeK(u, 8.05), bold: 0.04 });
  tape(ctx, '代班司機', 160, 484, 46, { bg: C.ink, fg: C.paper, rot: -0.02, k: tapeK(u, 8.3), bold: 0.02 });
  tape(ctx, '羅賓', 1440, 700, 150, { rot: 0.025, k: tapeK(u, 9.05), bold: 0.04 });
  tape(ctx, '副駕駛', 1490, 484, 46, { bg: C.ink, fg: C.paper, rot: 0.02, k: tapeK(u, 9.3), bold: 0.02 });
  // 羅賓's line from the game's opening
  const kb = springU(u, 10, SPRING.bouncy);
  if (kb > 0.002) {
    ctx.save();
    ctx.translate(1170, 348); ctx.scale(kb, kb); ctx.rotate(0.02); ctx.translate(20, -112);
    ctx.fillStyle = 'rgba(59,49,66,0.2)'; rrect(ctx, 6, -134, 640, 196, 44); ctx.fill();
    ctx.fillStyle = C.paper; rrect(ctx, 0, -146, 640, 196, 44); ctx.fill();
    ctx.beginPath(); ctx.moveTo(60, 40); ctx.lineTo(-20, 112); ctx.lineTo(140, 46); ctx.fill();
    tx(ctx, '我們的藍色小噗噗？', 44, -70, 52, C.ink, { bold: 0.025 });
    tx(ctx, '……牠要當計程車了耶。', 44, 0, 52, C.ink, { bold: 0.025 });
    ctx.restore();
  }
}

// ---------------------------------------------------------------- S3 東港 in eight photographs   (u 12..16)
function town(ctx, u) {
  if (u > 15.4) title(ctx, u); else paper(ctx);
  const out = E.inCubic(prog(u, 15.45, 16));
  TOWN.forEach(([p, name], i) => {
    const u0 = 12 + i * 0.5 - 0.14, k = springU(u, u0, { stiffness: 320, damping: 19 });
    if (k <= 0.002) return;
    const col = i % 4, row = i < 4 ? 0 : 1;
    const cx = 300 + col * 440 + (hash01(i, 3) - 0.5) * 40, cy = 232 + row * 566 + (hash01(i, 4) - 0.5) * 24;
    const rot = (hash01(i, 5) - 0.5) * 0.13, pw = 376, ph = 262;
    const dx = (cx - W / 2) * 2.4 * out, dy = (cy - H / 2) * 2.6 * out;
    const img = im('p_' + p);
    ctx.save();
    ctx.translate(cx + dx, cy + dy); ctx.rotate(rot + out * (i % 2 ? 0.3 : -0.3)); ctx.scale(lerp(1.5, 1, clamp(k, 0, 1.12)), lerp(1.5, 1, clamp(k, 0, 1.12)));
    ctx.globalAlpha *= clamp(k * 5);
    ctx.fillStyle = 'rgba(59,49,66,0.22)'; rrect(ctx, -pw / 2 - 14 + 8, -ph / 2 - 14 + 16, pw + 28, ph + 92, 10); ctx.fill();
    ctx.fillStyle = C.white; rrect(ctx, -pw / 2 - 14, -ph / 2 - 14, pw + 28, ph + 92, 10); ctx.fill();
    if (img) cover(ctx, img, -pw / 2, -ph / 2, pw, ph, { fx: 0.5, fy: 0.5, zoom: 1.04 + 0.03 * (u - u0) / 4 });
    tx(ctx, name, 0, ph / 2 + 50, 36, C.ink, { align: 'center', bold: 0.02 });
    ctx.restore();
  });
  // header: lands with the first photo
  const kh = springU(u, 11.85, { stiffness: 380, damping: 20 });
  ctx.save();
  // the header sits in the lane between the two rows
  ctx.translate(W / 2, 548); ctx.scale(lerp(1.6, 1, clamp(kh, 0, 1.1)) * (1 - out), lerp(1.6, 1, clamp(kh, 0, 1.1)) * (1 - out));
  tape(ctx, '東港', -500, 42, 124, { bg: C.robin, fg: C.paper, rot: -0.03, bold: 0.045, k: 1 });
  tape(ctx, '半個月，載著大家跑遍每個角落', -120, 24, 46, { bg: C.ink, fg: C.paper, rot: 0.01, bold: 0.02, k: tapeK(u, 14) });
  ctx.restore();
}

// ---------------------------------------------------------------- S4 title   (u 16..32)
function bigTitle(ctx, u, u0, base, size, cx = W / 2) {
  const str = '計程留聲車', L = layout(ctx, str, F(size), size * 0.04);
  const x0 = cx - L.width / 2;
  L.glyphs.forEach((g, i) => {
    const ui = u0 + i * 0.25 - 0.34, k = springU(u, ui, { stiffness: 300, damping: 17 });   // lands on u0 + i/4
    if (k <= 0.002) return;
    const q = 0.2 * wobble(u - ui - 0.22, 2.1, 5.5) * clamp((u - ui) * 6);
    gl(ctx, g.ch, x0 + g.cx, base - (1 - Math.min(k, 1.06)) * 640, size, i === 2 || i === 3 ? C.robin : C.ink, 1 + q, 1 - q, (1 - k) * (i % 2 ? 0.12 : -0.12), 0.04);
  });
  return L.width;
}
function title(ctx, u) {
  paper(ctx);
  const road = 968;
  // the taxi crosses once and lays the road line behind it
  const cx = lerp(-460, W + 560, prog(u, 24, 27.6));
  roadLine(ctx, 0, clamp(cx - 150, 0, W), road, C.robin, 10, 10);
  bigTitle(ctx, u, 16, 400, 260);
  // 15 天・16 段故事・1 本留聲手札
  const parts = [['15', ' 天'], ['16', ' 段故事'], ['1', ' 本留聲手札']];
  let widths = parts.map(([n, s]) => tw(ctx, n, 96, { fam: FR, weight: 700 }) + tw(ctx, s, 56)), gap = 70;
  let x = (W - widths.reduce((a, b) => a + b, 0) - gap * 2) / 2;
  parts.forEach(([n, s], i) => {
    const k = springU(u, 17.9 + i * 0.5, SPRING.bouncy);
    if (k > 0.002) {
      ctx.save();
      ctx.translate(x + widths[i] / 2, 548); ctx.scale(k, k); ctx.translate(-widths[i] / 2, 0);
      tx(ctx, n, 0, 0, 96, C.robin, { fam: FR, weight: 700 });
      tx(ctx, s, tw(ctx, n, 96, { fam: FR, weight: 700 }), -4, 56, C.ink, { bold: 0.025 });
      ctx.restore();
    }
    if (i < 2) { const kd = springU(u, 18.2 + i * 0.5, SPRING.snappy); ctx.fillStyle = C.ink2; ctx.beginPath(); ctx.arc(x + widths[i] + gap / 2, 528, 7 * clamp(kd), 0, TAU); ctx.fill(); }
    x += widths[i] + gap;
  });
  // the game's premise, in its own words
  slideUp(ctx, () => tx(ctx, '以前是我們走進別人的生活。', W / 2, 644, 56, C.ink2, { align: 'center', bold: 0.015 }), 0, 644, 56, E.outQuint(prog(u, 20, 20.8)));
  slideUp(ctx, () => tx(ctx, '這一次，換他們坐進我們的車裡。', W / 2, 736, 68, C.ink, { align: 'center', bold: 0.035 }), 0, 736, 68, E.outQuint(prog(u, 22, 22.8)));
  if (cx > -450 && cx < W + 550) carSticker(ctx, 'navy_none_taxi_d', cx, road - 8 + 4 * Math.sin(u * TAU * 1.5), 450, { rot: 0.008 * Math.sin(u * TAU * 1.5) });
  // the two of them, waiting at the kerb
  const A = pop(u, 27.9), B = pop(u, 28.4), hop = Math.abs(wobble(u - 30, 2.2, 5));
  sticker(ctx, 'xun_joy_wave', 200, road - 6, 290, { sx: A.sx, sy: A.sy, rot: -0.03 });
  sticker(ctx, 'robin_laugh_wave', 372, road - 6 - 26 * hop, 266, { sx: B.sx, sy: B.sy * (1 + 0.06 * hop), rot: 0.03 });
  // 羅賓 calls the start (her line when the meter first runs)
  const kb = springU(u, 29.92, SPRING.bouncy);
  if (kb > 0.002) {
    ctx.save();
    ctx.translate(500, road - 48); ctx.scale(kb, kb); ctx.rotate(-0.03);
    ctx.fillStyle = 'rgba(59,49,66,0.2)'; rrect(ctx, 6, -84, 330, 124, 40); ctx.fill();
    ctx.fillStyle = C.robin; rrect(ctx, 0, -94, 330, 124, 40); ctx.fill();
    ctx.beginPath(); ctx.moveTo(30, -70); ctx.lineTo(-52, -112); ctx.lineTo(8, -20); ctx.fill();    // tail up to 羅賓
    tx(ctx, '出發囉～', 165, -12, 62, C.paper, { align: 'center', bold: 0.035 });
    ctx.restore();
  }
  tape(ctx, 'Cavis Indie Studio  Project 03', W - 96, 1046, 34, { align: 'right', bg: C.ink, fg: C.paper, k: tapeK(u, 28), fam: FR, weight: 600, bold: 0, rot: -0.01 });
}

// ---------------------------------------------------------------- S5 chapter cards   (8 beats each)
function progressDots(ctx, idx, v) {
  const n = 16, gap = 30, x0 = W / 2 - ((n - 1) * gap) / 2, y = 54;
  ctx.save();
  ctx.fillStyle = 'rgba(31,41,64,0.62)'; rrect(ctx, x0 - 26, y - 19, (n - 1) * gap + 52, 38, 19); ctx.fill();
  for (let i = 0; i < n; i++) {
    const cur = i === idx, r = cur ? 9 + 3 * wobble(v, 2, 5) : 5.5;
    ctx.fillStyle = cur ? C.robin : i < idx ? C.paper : 'rgba(255,250,252,0.35)';
    ctx.beginPath(); ctx.arc(x0 + i * gap, y, Math.max(1, r), 0, TAU); ctx.fill();
  }
  ctx.restore();
}
const CLOSE = new Set([1, 2, 5, 6, 9, 10, 12, 13]);     // two wide, two close: with the sides alternating, four layouts in rotation
function chapter(ctx, u, ch) {
  const v = u - ch.u0, L = ch.side === 'L', st = !!ch.storm, sgn = L ? 1 : -1;
  const col = st ? { card: C.navy, text: C.paper, sub: SUB, tBg: C.paper, tFg: C.navy, rule: 'rgba(255,250,252,0.25)' }
    : { card: C.paper, text: C.ink, sub: C.ink2, tBg: C.ink, tFg: C.paper, rule: 'rgba(59,49,66,0.2)' };
  // every other ride is a close-up: the passenger from the waist up, the place behind them out of focus
  const close = CLOSE.has(ch.idx);
  const plate = im('p_' + ch.plate), vv = clamp(v / 8, -0.1, 1.1);
  if (plate) {
    if (close) ctx.filter = 'blur(7px)';
    cover(ctx, plate, 0, 0, W, H, { fx: 0.5 + sgn * 0.5 * vv, fy: 0.55, zoom: (close ? 1.2 : 1.05) * Math.pow(1.09, vv) });
    ctx.filter = 'none';
  } else fill(ctx, C.navy);
  if (st) { ctx.fillStyle = 'rgba(31,41,64,0.34)'; ctx.fillRect(0, 0, W, H); rain(ctx, u, ch.storm === '颱風天' ? 150 : 80, ch.storm === '颱風天' ? 0.5 : 0.32); }
  progressDots(ctx, ch.idx, v);

  // the passenger
  const sxp = L ? (close ? 1490 : 1530) : (close ? 430 : 390), face = v < 4 ? ch.faces[0] : ch.faces[1];
  const land = wobble(v, 2.0, 5), sw = wobble(v - 4, 2.3, 5);
  if (close) burst(ctx, sxp, 440, 330, 480, 14, prog(v, 4, 4.9), C.paper, 12, 0.2);
  else burst(ctx, sxp, 400, 210, 330, 12, prog(v, 4, 4.9), C.paper, 10, 0.2);
  sticker(ctx, `${ch.id}_${face}`, sxp, close ? 1500 : 1050, close ? 1270 : 850, { sx: 1 + 0.04 * land - 0.07 * sw, sy: 1 - 0.05 * land + 0.11 * sw, rot: sgn * 0.022 + 0.01 * Math.sin(v * 0.9) });

  // the journal page
  const cw = 800, chh = 892, cx0 = L ? 84 : W - 84 - cw;
  ctx.save();
  ctx.translate(cx0 + cw / 2, 104 + chh / 2); ctx.rotate(-sgn * 0.012 + sgn * 0.02 * wobble(v, 1.5, 4.5)); ctx.translate(-cw / 2, -chh / 2);
  // index tab behind the page
  const kt = springU(v * M.GRID.period, 0.06, SPRING.bouncy), tabX = cw - 210;
  ctx.fillStyle = C.robin; rrect(ctx, tabX, 20 - 76 * clamp(kt, 0, 1.2), 170, 90, 16); ctx.fill();
  tx(ctx, `No.${ch.no}`, tabX + 85, 20 - 76 * clamp(kt, 0, 1.2) + 46, 38, C.paper, { fam: FR, weight: 600, align: 'center' });
  card(ctx, 0, 0, cw, chh, col.card, 24);
  // punched holes
  ctx.fillStyle = st ? 'rgba(0,0,0,0.3)' : 'rgba(59,49,66,0.16)';
  for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(30, 76 + i * 105, 11, 0, TAU); ctx.fill(); }
  const px = 78;
  // day number: the meter rolls from yesterday
  tx(ctx, 'DAY', px + 2, 84, 30, col.sub, { fam: FR, weight: 600, track: 7 });
  const nw = rollNum(ctx, px - 4, 222, 156, ch.prevDay, ch.day, prog(v, -0.05, 0.75), C.robin);
  tape(ctx, ch.nick, px + nw + 26, 206, 56, { bg: col.tBg, fg: col.tFg, rot: -0.025, k: tapeK(u, ch.u0 + 0.5), bold: 0.03 });
  if (st) tape(ctx, ch.storm, px + nw + 30, 116, 34, { bg: C.robin, fg: C.paper, rot: 0.02, k: tapeK(u, ch.u0 + 0.9), bold: 0.03 });
  // what they said (the journal's own chapter title), opening bracket hung in the margin
  const lines = ch.title, n = lines.length;
  const tx0 = px + 30;      // the opening bracket hangs left of the text column, clear of the punched holes
  const size = Math.min(n === 1 ? 108 : 96, ...lines.map((ln, i) => K.fitSize(ctx, ln + (i === n - 1 ? '」' : ''), 400, HN, cw - tx0 - 50, 200)));
  const lh = size * 1.24, b0 = n === 1 ? 402 : 352;
  let delay = 0;
  lines.forEach((ln, i) => {
    const s = ln + (i === n - 1 ? '」' : '');
    if (i === 0) typeUp(ctx, '「', tx0 - size * 0.97, b0, size, C.robin, u, ch.u0 + 0.95, { bold: 0.035 });
    typeUp(ctx, s, tx0, b0 + i * lh, size, col.text, u, ch.u0 + 1 + delay, { per: 0.055, bold: 0.035 });
    delay += [...s].length * 0.055 + 0.1;
  });
  // route: a dashed lane line and the taxi making its way along it
  const ry = 562, kr = E.outCubic(prog(v, 2.4, 3.2));
  if (kr > 0) {
    const a = tw(ctx, ch.from, 42), b = tw(ctx, ch.to, 42), x0 = px + a + 22, x1 = cw - 56 - b - 22;
    tx(ctx, ch.from, px, ry, 42, col.sub, { alpha: kr, bold: 0.015 });
    tx(ctx, ch.to, cw - 56, ry, 42, col.text, { align: 'right', alpha: prog(v, 2.9, 3.3), bold: 0.02 });
    ctx.save();
    ctx.strokeStyle = col.rule; ctx.lineWidth = 5; ctx.setLineDash([16, 12]); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(x0, ry - 15); ctx.lineTo(lerp(x0, x1, kr), ry - 15); ctx.stroke();
    ctx.restore();
    const kc = E.inOutSine(prog(v, 3, 7.2));
    ctx.fillStyle = C.robin; ctx.beginPath(); ctx.arc(lerp(x0, x1, kc), ry - 15, 13, 0, TAU); ctx.fill();
    ctx.fillStyle = C.paper; ctx.beginPath(); ctx.arc(lerp(x0, x1, kc), ry - 15, 5.5, 0, TAU); ctx.fill();
  }
  // their story in one line
  ch.line.forEach((ln, i) => slideUp(ctx, () => mtx(ctx, ln, px, 654 + i * 72, 56, col.text, { bold: 0.02 }), px, 654 + i * 72, 56, E.outQuint(prog(v, 3 + i * 0.35, 3.8 + i * 0.35)), cw - px));
  // what they ask of the driver
  const kp = springU(u, ch.u0 + 5, SPRING.bouncy);
  if (kp > 0.002) {
    const wNeed = mtw(ctx, ch.need, 48) + 140, hh = 90;
    ctx.save();
    ctx.translate(px + wNeed / 2, 820); ctx.scale(kp, kp); ctx.translate(-wNeed / 2, -hh / 2);
    ctx.fillStyle = C.robin; rrect(ctx, 0, 0, wNeed, hh, hh / 2); ctx.fill();
    check(ctx, 48, hh / 2, 20, prog(v, 6, 6.5), C.paper);
    mtx(ctx, ch.need, 90, hh / 2 + 17, 48, C.paper, { bold: 0.03, lw: 700 });
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- S6 driving: chase, cockpit, red light, camera, collision   (u 64..96)
// Loupe sources are frame px measured on the game's own HUD: speed read-out top left, lamp rows bottom centre.
const HUD_SPEED = [20, 76, 250, 68], HUD_LAMPS = [960, 924, 184, 88];
const hudIn = (u, u0) => prog(u, u0 + 0.05, u0 + 1.5);
const loupeK = (u, u0, u1) => springU(u, u0, SPRING.bouncy) * (1 - E.inCubic(prog(u, u1 - 0.5, u1 - 0.1)));
function chase(ctx, u) {
  const paint = (c, h = 1) => { if (!drawClip(c, CL.chase, u, { hud: h })) fill(c, C.navy); };
  paint(ctx, hudIn(u, 64));
  loupe(ctx, (c) => paint(c), HUD_SPEED, [92, 300, 470], loupeK(u, 66.5, 70), { rot: -0.03 });
  featureLabel(ctx, u, 64, '車外視角', '開著小噗噗，穿過東港的大街小巷');
}
function cockpit(ctx, u) {
  const paint = (c) => { if (!drawClip(c, CL.cock, u, { hud: 1 })) fill(c, C.navy); };
  paint(ctx);
  loupe(ctx, paint, [812, 786, 290, 118], [1380, 340, 460], loupeK(u, 72, 76), { rot: 0.025 });
  featureLabel(ctx, u, 70, '車內視角', '按 V 一鍵切換，儀表板照實顯示');
}
function redLight(ctx, u) {
  // push in on the game's own choice card while the passenger pleads, pull back once it is answered
  const z = 1 + 0.55 * (springU(u, 80, { stiffness: 160, damping: 20 }) - springU(u, 85, { stiffness: 160, damping: 22 }));
  ctx.save();
  zoomAbout(ctx, z, 960, 372);
  if (!drawClip(ctx, CL.red, u, { hud: 1 })) fill(ctx, C.navy);
  ctx.restore();
  // 以辰 in a hurry
  const P = pop(u, 77.9), sw = wobble(u - 84, 2.3, 5);
  sticker(ctx, u < 84 ? 'm02_worry' : 'm02_joy', 1660, 1130, 780, { sx: P.sx * (1 - 0.05 * sw), sy: P.sy * (1 + 0.08 * sw), rot: 0.03 });
  stamp(ctx, '安全\n第一', 560, 520, 132, prog(u, 83.9, 84.5) * (1 - prog(u, 85.5, 85.9)), { rot: -0.16 });
  featureLabel(ctx, u, 76, '紅燈', u < 84 ? '乘客趕時間，拜託你直接衝過去' : '平安送到，比快那一分鐘重要', { delay: u < 84 ? 2 : 8.1 });
}
function redCam(ctx, u) {
  const paint = (c) => { if (!drawClip(c, CL.redcam, u, { hud: 1 })) fill(c, C.navy); };
  paint(ctx);
  const fl = bump(u, 87.05, 0.5);
  if (fl > 0) { ctx.fillStyle = `rgba(255,255,255,${0.45 * fl})`; ctx.fillRect(0, 0, W, H); }     // on top of the game's own flash
  // the report lamps on the HUD: 1 of 3
  loupe(ctx, paint, HUD_LAMPS, [1250, 520, 500], springU(u, 87.3, SPRING.bouncy), { rot: 0.02 });
  featureLabel(ctx, u, 86, u < 87 ? '闖紅燈？' : '被拍到了', '闖紅燈會被檢舉，累積 3 次……', { delay: 1.3 });
}
function crash(ctx, u) {
  const paint = (c) => { if (!drawClip(c, CL.crash, u, { hud: 1 })) fill(c, C.navy); };
  ctx.save();
  M.shake(ctx, u, 92, 34, 5, 0.22);
  ctx.translate(-20, -20); ctx.scale(1 + 40 / W, 1 + 40 / W);     // overscan so the shake never shows an edge
  paint(ctx);
  ctx.restore();
  burst(ctx, 1040, 500, 120, 460, 14, prog(u, 92, 93), C.paper, 16, 0.1);
  // 咚!
  const kd = springU(u, 91.96, { stiffness: 500, damping: 16 });
  if (kd > 0.002 && u < 94.6) {
    ctx.save(); ctx.globalAlpha *= 1 - prog(u, 94.2, 94.6);
    ctx.translate(520, 420); ctx.scale(lerp(2.2, 1, clamp(kd, 0, 1.15)), lerp(2.2, 1, clamp(kd, 0, 1.15)));
    tape(ctx, '咚！', 0, 60, 210, { bg: C.robin, fg: C.paper, align: 'center', rot: -0.07, bold: 0.05 });
    ctx.restore();
  }
  // the six collision lamps on the HUD
  loupe(ctx, paint, HUD_LAMPS, [1250, 520, 500], springU(u, 92.6, SPRING.bouncy), { rot: -0.02 });
  featureLabel(ctx, u, 90, '碰撞', '撞滿六格，就得回阿成車行修車', { delay: 3.4 });
}

// ---------------------------------------------------------------- S7 Sol 改裝坊   (u 128..152)
function modShop(ctx, u) {
  // a slow push on the car, then up to the roof for the ornaments; the shop's own panel stays where the game puts it
  // (the roof stage pushes in about the top edge, so the ornament sits clear below the game's dialogue line)
  const kr = springU(u, 136, SPRING.gentle), z = Math.exp(Math.log(1.05) * prog(u, 128, 136) + Math.log(1.32) * kr);
  const cam = (c) => zoomAbout(c, z, lerp(640, 700, clamp(kr)), lerp(540, 0, clamp(kr)));
  const paint = (c) => { if (!drawClip(c, CL.mod, u, { hud: 1, cam })) fill(c, C.navy); };
  paint(ctx);
  // the three shelves of the shop, the open one lit
  const tabs = [['車身顏色', 128], ['車身花紋', 132], ['車頂裝飾', 136]];
  tabs.forEach(([t, u0], i) => {
    const on = u >= u0 && (i === 2 || u < tabs[i + 1][1]);
    tape(ctx, t, 72 + (on ? 30 * springU(u, u0, SPRING.bouncy) : 0), 470 + i * 96, 52, { bg: on ? C.robin : C.paper, fg: on ? C.paper : C.ink2, rot: 0.012 * (i - 1), k: tapeK(u, 128.3 + i * 0.25), bold: 0.03 });
  });
  // trust, the shop's currency, counting down on the real panel
  loupe(ctx, paint, [1677, 39, 144, 60], [930, 150, 320], springU(u, 130.6, SPRING.bouncy), { rot: -0.03 });
  featureLabel(ctx, u, 128, 'Sol 改裝坊', '用乘客給的信任，換一身新造型', { y: 930, size: 116, delay: 3 });
}
function modMontage(ctx, u) {
  // one car, eight outfits: it changes clothes on every half-beat
  const i = clamp(Math.floor((u - 144) * 2 + 1e-6), 0, MODS.length - 1), u0 = 144 + i * 0.5;
  const alt = Math.floor(i / 2) % 2 === 1;
  paper(ctx, alt ? C.paper : C.robin2, alt ? undefined : 'rgba(226,104,58,0.16)');
  const road = 800;
  roadLine(ctx, 0, W, road + 10, C.robin, 10, 10);
  const [name, label] = MODS[i];
  const k = springU(u, u0 - 0.04, { stiffness: 520, damping: 17 });
  carSticker(ctx, name + '_a', W / 2 - 40, road + 74, 960, { sx: lerp(1.12, 1, k), sy: lerp(0.82, 1, k) });   // lands squashed, springs up
  tape(ctx, label, W / 2, 968, 60, { align: 'center', rot: i % 2 ? 0.012 : -0.012, k: E.outQuint(prog(u, u0 - 0.08, u0 + 0.1)), mixed: true, bold: 0.03 });     // each car is up for half a beat: the name is there at once
  tape(ctx, '改裝你的小噗噗', 96, 176, 96, { rot: -0.03, k: tapeK(u, 143.9), bg: C.ink, fg: C.paper, bold: 0.035 });
  // the meter counts the outfits
  rollNum(ctx, W - 330, 200, 150, i, i + 1, prog(u, u0 - 0.06, u0 + 0.22), C.robin);
  tx(ctx, '/ 08', W - 150, 196, 60, C.ink2, { fam: FR, weight: 600 });
}
function modRun(ctx, u) {
  if (!drawClip(ctx, CL.modrun, u, { hud: hudIn(u, 148) })) fill(ctx, C.navy);
  featureLabel(ctx, u, 148, '改裝好，上路！', null);
}

// ---------------------------------------------------------------- S8 typhoon   (u 192..208)
function stormDay(ctx, u) {
  const paint = (c) => { if (!drawClip(c, CL.storm, u, { hud: 1 })) fill(c, C.navy2); };
  paint(ctx);
  featureLabel(ctx, u, 192, '颱風天', u < 196 ? '風雨交加，路面又濕又滑' : '切到車內，羅賓幫你開好雨刷', { dark: true, delay: u < 196 ? 1.4 : 4.1, x: 80 });
}
function stormNight(ctx, u) {
  const paint = (c) => { if (!drawClip(c, CL.night, u, { hud: 1 })) fill(c, C.navy2); };
  paint(ctx);
  // the game's own mission bar: leg, countdown, distance
  loupe(ctx, paint, [572, 76, 776, 52], [420, 168, 1080], loupeK(u, 200.5, 208), { rot: -0.008, r: 22 });
  // the mission's five legs
  RESCUE.forEach((t, i) => {
    const k = tapeK(u, 201 + i);
    if (k <= 0.002) return;
    const y = 400 + i * 92, x = 1340;
    tape(ctx, `${i + 1}`, x, y, 46, { bg: C.robin, fg: C.paper, fam: FR, weight: 700, bold: 0, k, padX: 0.5 });
    tape(ctx, t, x + 74, y, 46, { bg: C.paper, fg: C.navy, k: tapeK(u, 201.1 + i), bold: 0.025, rot: 0.006 * (i - 2) });
  });
  featureLabel(ctx, u, 200, '颱風夜救援', '強陣風、倒下的路樹、積水，倒數計時', { dark: true, delay: 1 });
}

// ---------------------------------------------------------------- S9 everyone we drove   (u 216..224)
function everyone(ctx, u) {
  paper(ctx);
  const faces = CHAPTERS.map((c) => [`${c.id}_${c.grid}`, c.nick]).concat([['m19_joy', LAST.nick]]);
  const cols = 8, gx = 224, x0 = W / 2 - ((cols - 1) * gx) / 2;
  // a sticker album: sixteen empty slots on the page from the first frame, filled four to the beat
  faces.forEach(([name, nick], i) => {
    const u0 = 216 + i * 0.25 - 0.42, k = springU(u, u0, SPRING.bouncy);
    const cx = x0 + (i % cols) * gx, cy = 236 + Math.floor(i / cols) * 300;
    if (k < 0.9) {
      ctx.save();
      ctx.globalAlpha *= 1 - clamp(k / 0.9);
      ctx.strokeStyle = 'rgba(59,49,66,0.3)'; ctx.lineWidth = 4; ctx.setLineDash([13, 11]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, 92, 0, TAU); ctx.stroke();
      tx(ctx, String(i + 1).padStart(2, '0'), cx, cy + 16, 46, 'rgba(59,49,66,0.26)', { fam: FR, weight: 600, align: 'center' });
      ctx.restore();
    }
    if (k <= 0.002) return;
    headBadge(ctx, name, cx, cy, 98, { k, rot: (hash01(i, 9) - 0.5) * 0.14, bg: i % 2 ? C.robin2 : '#e8eef7' });
    tx(ctx, nick, cx, cy + 152, 34, C.ink, { align: 'center', alpha: prog(u, u0 + 0.3, u0 + 0.55), bold: 0.02 });
  });
  roadLine(ctx, 0, W * E.outCubic(prog(u, 216, 220.4)), 800, C.robin, 9, 9);
  // the meter counts the passengers
  tape(ctx, '我們載過的每一位', 96, 104, 50, { bg: C.ink, fg: C.paper, rot: -0.015, k: tapeK(u, 215.9), bold: 0.03 });
  const fi = clamp(Math.floor((u - 216) * 4 + 1e-6), 0, 15), fu = 216 + fi * 0.25;
  const nw = rollNum(ctx, W - 330, 118, 92, fi, fi + 1, prog(u, fu - 0.06, fu + 0.16), C.robin);
  tx(ctx, '/ 16', W - 330 + nw + 14, 114, 44, C.ink2, { fam: FR, weight: 600 });
  typeUp(ctx, '這半個月，好像把整個東港都載過一遍了。', W / 2, 920, 66, C.ink, u, 220.2, { align: 'center', per: 0.065, bold: 0.03 });
  tape(ctx, '羅賓', W / 2, 1010, 36, { align: 'center', bg: C.ink, fg: C.paper, k: tapeK(u, 222), bold: 0.02, rot: -0.01 });
}

// ---------------------------------------------------------------- S10 the last ride   (u 232..248)
function lastRide(ctx, u) {
  const c = u < 236 ? CL.sea : u < 242 ? CL.win : u < 246 ? CL.two : CL.sun;
  if (!drawClip(ctx, c, u, { hud: 0 })) fill(ctx, C.navy2);
  // soft floor for the type
  const g = ctx.createLinearGradient(0, H - 420, 0, H);
  g.addColorStop(0, 'rgba(31,41,64,0)'); g.addColorStop(1, 'rgba(31,41,64,0.62)');
  ctx.fillStyle = g; ctx.fillRect(0, H - 420, W, 420);
  if (u < 236) {
    tx(ctx, 'DAY', 100, 812, 34, C.paper, { fam: FR, weight: 600, track: 8 });
    rollNum(ctx, 96, 960, 170, 14, 15, prog(u, 231.9, 232.7), C.paper);
    tape(ctx, '最後一趟', 330, 866, 84, { bg: C.robin, fg: C.paper, rot: -0.025, k: tapeK(u, 232.4), bold: 0.035 });
    tape(ctx, '委託人阿祥哥養好了傷', 334, 946, 44, { rot: 0.008, k: tapeK(u, 233.4), bold: 0.02 });
    tape(ctx, '這一次，換他坐進後座', 334, 1010, 44, { rot: -0.006, k: tapeK(u, 234.2), bold: 0.02 });
  } else if (u < 242) {
    LAST.quote.forEach((ln, i) => typeUp(ctx, (i === 0 ? '「' : '') + ln + (i === 1 ? '」' : ''), i === 0 ? 96 : 96 + 66 * 0.62, 880 + i * 92, 66, C.paper, u, 236.3 + i * 1.5, { per: 0.07, bold: 0.03 }));
    tape(ctx, LAST.nick, 1560, 300, 60, { rot: 0.03, k: tapeK(u, 236.6), bold: 0.03 });
    tape(ctx, LAST.need, 1548, 392, 40, { bg: C.robin, fg: C.paper, rot: 0.012, k: tapeK(u, 237.6), bold: 0.025 });
  } else if (u < 246) {
    typeUp(ctx, '「……還有很多路，沒開過。」', 96, 880, 60, C.paper, u, 242.2, { per: 0.06, bold: 0.03 });
    typeUp(ctx, '「那以後，慢慢開。」', 96, 968, 60, C.paper, u, 244, { per: 0.06, bold: 0.03 });
    tape(ctx, '尋介', 990, 884, 34, { bg: C.paper, fg: C.ink, k: tapeK(u, 242.6), bold: 0.02 });
    tape(ctx, '羅賓', 720, 972, 34, { bg: C.robin, fg: C.paper, k: tapeK(u, 244.4), bold: 0.02 });
  }
}

// ---------------------------------------------------------------- S11 end card   (u 248..)
function endCard(ctx, u) {
  // the game's closing shot hands over to paper through its own sun
  const kw = E.inOutCubic(prog(u, 247.2, 248.9));
  if (kw < 1) { if (!drawClip(ctx, CL.sun, u, { hud: 0 })) fill(ctx, C.navy2); }
  if (kw <= 0) return;
  ctx.save();
  ctx.beginPath(); ctx.arc(1010, 250, kw * 2300, 0, TAU); ctx.clip();
  paper(ctx);
  endPage(ctx, u);
  ctx.restore();
}
function endPage(ctx, u) {
  const road = 900;
  // the taxi comes home the other way: right to left
  const cx = lerp(W + 460, -560, E.inOutSine(prog(u, 253.6, 257.4)));
  roadLine(ctx, clamp(cx + 150, 0, W), W, road, C.robin, 10, 10);
  bigTitle(ctx, u, 248, 410, 240);
  slideUp(ctx, () => tx(ctx, '這一次，換他們坐進我們的車裡。', W / 2, 562, 60, C.ink, { align: 'center', bold: 0.03 }), 0, 562, 60, E.outQuint(prog(u, 250, 250.9)));
  const parts = '15 天・16 段故事・1 本留聲手札';
  slideUp(ctx, () => mtx(ctx, parts, W / 2, 664, 46, C.ink2, { align: 'center', lcolor: C.robin, lw: 700, ls: 1.25, bold: 0.015 }), 0, 664, 52, E.outQuint(prog(u, 252, 252.9)));
  if (cx > -450 && cx < W + 550) carSticker(ctx, 'navy_none_taxi_b', cx, road - 8 + 4 * Math.sin(u * TAU * 1.5), 440, { rot: 0.008 * Math.sin(u * TAU * 1.5) });
  // the final hit: the crew, and who made it
  const A = pop(u, 259.62), B = pop(u, 259.92);
  sticker(ctx, 'xun_joy_wave', 280, road - 6, 350, { sx: A.sx, sy: A.sy, rot: -0.03 });
  sticker(ctx, 'robin_laugh_wave', 1640, road - 6, 330, { sx: B.sx, sy: B.sy, rot: 0.03 });
  const kc = springU(u, 260, SPRING.snappy);
  tx(ctx, 'Cavis Indie Studio', W / 2, 984, 52, C.ink, { fam: FR, weight: 600, align: 'center', alpha: kc, track: 1 });
  tx(ctx, '林君潔 × 知更鳥 製作', W / 2, 1040, 42, C.ink2, { align: 'center', alpha: prog(u, 260.4, 261), bold: 0.015 });
}

// ---------------------------------------------------------------- timeline
// out: 'cut' or ['whip', dx, dy] (both shots on screen, landing on the downbeat)
const SC = [];
const add = (u0, u1, draw, out = 'cut') => SC.push({ u0, u1, draw, out });
add(0, 4, hookA);
add(4, 8, hookB, ['whip', -1, 0]);
add(8, 12, crew, ['whip', 0, -1]);
add(12, 16, town);
add(16, 32, title, ['whip', -1, 0]);
const chapterAt = (i, u0, out) => {
  const ch = CHAPTERS[i];
  Object.assign(ch, { u0, idx: i, side: i % 2 ? 'R' : 'L', prevDay: i ? CHAPTERS[i - 1].day : 0, grid: ['joy', 'laugh'].includes(ch.faces[1]) ? ch.faces[1] : 'joy' });
  add(u0, u0 + 8, (ctx, u) => chapter(ctx, u, ch), out);
};
[0, 1, 2, 3].forEach((i) => chapterAt(i, 32 + i * 8, ['whip', i % 2 ? 1 : -1, 0]));
add(64, 70, chase);
add(70, 76, cockpit);
add(76, 86, redLight);
add(86, 90, redCam);
add(90, 96, crash, ['whip', -1, 0]);
[4, 5, 6, 7].forEach((i) => chapterAt(i, 96 + (i - 4) * 8, i === 7 ? 'cut' : ['whip', i % 2 ? 1 : -1, 0]));
add(128, 144, modShop);
add(144, 148, modMontage);
add(148, 152, modRun, ['whip', -1, 0]);
[8, 9, 10].forEach((i) => chapterAt(i, 152 + (i - 8) * 8, ['whip', i === 10 ? 0 : i % 2 ? 1 : -1, i === 10 ? -1 : 0]));
[11, 12].forEach((i) => chapterAt(i, 176 + (i - 11) * 8, i === 12 ? 'cut' : ['whip', 1, 0]));
add(192, 200, stormDay);
add(200, 208, stormNight);
chapterAt(13, 208, ['whip', 0, -1]);
add(216, 224, everyone, ['whip', -1, 0]);
chapterAt(14, 224, 'cut');
add(232, 247.2, lastRide);
add(247.2, 400, endCard);

function shot(ctx, s, u) {
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  s.draw(ctx, u);
  ctx.restore();
}
function whip(ctx, u, a, b) {
  const p = E.inOutCubic(prog(u, a.u1 - 0.45, a.u1 + 0.15)), [, dx, dy] = a.out;
  ctx.save(); ctx.translate(dx * p * W, dy * p * H); shot(ctx, a, u); ctx.restore();
  ctx.save(); ctx.translate(-dx * (1 - p) * W, -dy * (1 - p) * H); shot(ctx, b, u); ctx.restore();
}
function draw(ctx, u) {
  let i = SC.findIndex((s) => u < s.u1);
  if (i < 0) i = SC.length - 1;
  const s = SC[i], prev = SC[i - 1];
  if (prev && Array.isArray(prev.out) && u < prev.u1 + 0.15) return whip(ctx, u, prev, s);
  if (Array.isArray(s.out) && u >= s.u1 - 0.45 && SC[i + 1]) return whip(ctx, u, s, SC[i + 1]);
  shot(ctx, s, u);
}

// ---------------------------------------------------------------- visual accents -> sound
// [beat, label, sfx, opts]. scripts/sfx.mjs puts a sound on each, so picture and sound cannot drift.
const HITS = [
  [0, '委託 slams', 'thud'], [0.5, '#0011', 'pop', { pitch: 'A5' }], [2, 'client tape', 'tick'],
  [4, '代開計程車', 'thud'], [6, '15 天', 'bell', { pitch: 'E6' }],
  [7.75, 'whip to crew', 'whoosh', { len: 0.4 }], [8, '尋介', 'pop', { pitch: 'E5' }], [9, '羅賓', 'pop', { pitch: 'A5' }], [10, '羅賓 speaks', 'tok', { pitch: 'C6' }],
  [11.75, 'whip to 東港', 'whoosh', { len: 0.4 }],
  ...TOWN.map((_, i) => [12 + i * 0.5, `photo ${i + 1}`, 'click']),
  [15.7, 'photos scatter', 'whoosh', { len: 0.5, from: 500, to: 2600 }],
  ...[0, 1, 2, 3, 4].map((i) => [16 + i * 0.25, `title glyph ${i + 1}`, 'pop', { pitch: ['C5', 'E5', 'G5', 'A5', 'C6'][i] }]),
  [18, '15 天', 'bell', { pitch: 'G5' }], [18.5, '16 段故事', 'bell', { pitch: 'A5' }], [19, '1 本手札', 'bell', { pitch: 'C6' }],
  [20, 'premise 1', 'tick'], [22, 'premise 2', 'tick'],
  [25.8, 'taxi crosses', 'whoosh', { len: 1.3, from: 300, to: 1200, pan: 0 }],
  [28, 'crew at the kerb', 'pop', { pitch: 'E5' }], [28.5, '羅賓 waves', 'pop', { pitch: 'A5' }], [30, '出發囉', 'boing', { pitch: 'E5' }],
  ...CHAPTERS.flatMap((ch) => [
    [ch.u0 - 0.2, `whip to No.${ch.no}`, 'whoosh', { len: 0.42, pan: ch.side === 'L' ? -0.3 : 0.3 }],
    [ch.u0, `No.${ch.no} meter rolls`, 'click'],
    [ch.u0 + 1, `No.${ch.no} title types on`, 'type', { n: 7, len: 0.4 }],
    [ch.u0 + 4, `No.${ch.no} face swap`, 'pop', { pitch: 'D6' }],
    [ch.u0 + 5, `No.${ch.no} need`, 'click+blip', { pitch: 'A5', gain: 1.2 }],
  ]),
  [64, '車外視角', 'thud'], [66.5, 'speed loupe', 'pop', { pitch: 'G5', gain: 1.5 }], [70, 'view toggle', 'click'], [72, 'dash loupe', 'pop', { pitch: 'G5' }],
  [76, '紅燈', 'thud'], [78, '以辰', 'boing', { pitch: 'E5' }], [80, 'choice card', 'pop', { pitch: 'C5' }], [84, '安全第一 stamp', 'thud'],
  [86, '闖紅燈？', 'tick'], [87.3, 'lamp loupe', 'blip', { pitch: 'C6' }], [90, '碰撞', 'tick'], [92.6, 'bump lamps', 'pop', { pitch: 'C5' }],
  [95.8, 'whip to No.05', 'whoosh', { len: 0.42 }],
  [128, 'Sol 改裝坊', 'thud'], ...[129, 130, 133, 134, 137, 138, 139, 140].map((b) => [b, 'shop pick', 'click']), ...[131, 135, 141].map((b) => [b, 'bought', 'coins']),
  [136, 'push to the roof', 'whoosh', { len: 0.5 }],
  ...MODS.map((_, i) => [144 + i * 0.5, `mod ${i + 1}`, 'pop', { pitch: ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'][i] }]),
  [148, '上路', 'thud'],
  [192, '颱風天', 'sub', { len: 1.2 }], [196, 'cockpit in the storm', 'click'], [200, '颱風夜救援', 'sub', { len: 1.2 }],
  ...RESCUE.map((_, i) => [201 + i, `leg ${i + 1}`, 'click+blip', { pitch: ['A4', 'C5', 'D5', 'E5', 'A5'][i], gain: 1.3 }]),
  ...Array.from({ length: 16 }, (_, i) => [216 + i * 0.25, `face ${i + 1}`, 'pop', { pitch: ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'][i % 8], gain: 0.85 }]),
  [220.2, 'the line types on', 'type', { n: 16, len: 1.2 }],
  [232, '最後一趟', 'bell', { pitch: 'D6' }], [236.3, 'the quote types on', 'type', { n: 14, len: 1.0 }], [242, '尋介 and 羅賓', 'tick'],
  [247.4, 'sun opens to paper', 'swell'], [248, 'title lands', 'impact'], [250, 'tagline', 'tick'], [255.5, 'taxi drives off', 'whoosh', { len: 1.3, from: 300, to: 1100 }],
  [260, 'crew + credit', 'bell', { pitch: 'D6' }],
];

// ---------------------------------------------------------------- boot
const images = {};
for (const p of new Set([...CHAPTERS.map((c) => c.plate), ...TOWN.map((t) => t[0])])) images['p_' + p] = `assets/plates/${p}.jpg`;
const stk = new Set(['xun_calm', 'xun_joy', 'xun_joy_wave', 'robin_joy', 'robin_laugh_wave', 'm02_worry', 'm02_joy', 'm19_joy']);
CHAPTERS.forEach((c) => { c.faces.forEach((f) => stk.add(`${c.id}_${f}`)); stk.add(`${c.id}_${['joy', 'laugh'].includes(c.faces[1]) ? c.faces[1] : 'joy'}`); });
for (const s of stk) images['s_' + s] = `assets/stk/${s}.png`;
for (const c of ['navy_none_taxi_b', 'navy_none_taxi_d', ...MODS.map((m) => m[0] + '_a')]) images['c_' + c] = `assets/car/${c}.png`;

const FOOTAGE = [[0, 8], [64, 96], [128, 144], [148, 152], [192, 208], [232, 250]];
const WHIPS = SC.filter((s) => Array.isArray(s.out)).map((s) => [s.u1 - 0.5, s.u1 + 0.2]);
await M.film({
  fonts: [F(100, HN), F(100, FR, 600), F(100, FR, 700)],
  images,
  hits: HITS,
  // sub-frame samples: many across a whip (the whole frame travels ~400 px a frame at its peak), few elsewhere
  samples: (t) => { const u = M.U(t); return WHIPS.some(([a, b]) => u >= a && u < b) ? 28 : FOOTAGE.some(([a, b]) => u >= a - 0.5 && u < b + 0.2) ? 8 : 10; },
  async init(ctx, IMG) {
    const meta = await (await fetch('assets/stk/meta.json')).json();
    try { const cm = await (await fetch('assets/car/meta.json')).json(); for (const k in cm) meta['car_' + k] = cm[k]; } catch { console.error('car cut-outs missing'); }
    K.setAssets(IMG, meta);
    await K.seqInit([['hook_a', false], ['hook_b', false], ['drive', true], ['red', true], ['redcam', true], ['crash', true], ['mod', true], ['modrun', true],
      ['storm', true], ['night', true], ['fin_sea', false], ['fin_win', false], ['fin_two', false], ['fin_sun', false]]);
    defineClips();
  },
  draw(ctx, u) { draw(ctx, u); },
});
K.installSeek();
