// kit.js: the film's drawing kit. Journal-and-stickers look: paper cards, tape labels, die-cut stickers,
// a magnifier for the game's own HUD, and frame-exact playback of the recorded gameplay sequences.
import * as M from './lib/motion.js';

export const { W, H, TAU, E, prog, lerp, clamp, bump, spring, springU, springKeys, SPRING, wobble, ring, kf, hash01, noise1, mix,
  fill, rrect, cover, zoomAbout, layout, fitSize } = M;

// The game's own palette (its :root tokens). One accent: robin orange.
export const C = {
  paper: '#fffafc', ink: '#3b3142', ink2: '#6e6377', robin: '#e2683a', robin2: '#fde4d6',
  navy: '#2f3b52', navy2: '#1f2940', sea: '#2b7d86', pink: '#f3b9cd', white: '#ffffff',
};
export const HN = 'Huninn', FR = 'Fraunces';
export const F = (size, fam = HN, weight = 400) => `${weight} ${Math.round(size)}px ${fam}`;
const SHADOW = 'rgba(59,49,66,0.22)';

// ------------------------------------------------------------------ type
// Huninn ships one weight; emphasis is a same-colour stroke ("bold" as a fraction of the size).
export function tw(ctx, str, size, o = {}) {
  ctx.font = F(size, o.fam, o.weight); ctx.letterSpacing = `${o.track || 0}px`;
  const w = ctx.measureText(str).width - (o.track || 0);
  ctx.letterSpacing = '0px';
  return w;
}
export function tx(ctx, str, x, y, size, color, o = {}) {
  ctx.save();
  if (o.alpha !== undefined) ctx.globalAlpha *= clamp(o.alpha);
  ctx.font = F(size, o.fam, o.weight); ctx.textAlign = o.align || 'left'; ctx.letterSpacing = `${o.track || 0}px`;
  ctx.fillStyle = color;
  if (o.bold) { ctx.lineJoin = 'round'; ctx.lineWidth = size * o.bold; ctx.strokeStyle = color; ctx.strokeText(str, x, y); }
  ctx.fillText(str, x, y);
  ctx.restore();
}
// Mixed runs: CJK in Huninn, digits and Latin in Fraunces (the game sets its numerals the same way).
const LAT = /([\x21-\x7e][\x20-\x7e]*[\x21-\x7e]|[\x21-\x7e])/;
const runsCache = new Map();
export function runs(str) {
  if (!runsCache.has(str)) runsCache.set(str, str.split(LAT).filter((s) => s !== '').map((s) => ({ s, lat: /^[\x20-\x7e]+$/.test(s) })));
  return runsCache.get(str);
}
const runOpt = (r, o) => (r.lat ? { fam: FR, weight: o.lw || 600, track: o.ltrack || 0 } : { track: o.track || 0 });
export function mtw(ctx, str, size, o = {}) {
  let w = 0;
  for (const r of runs(str)) w += tw(ctx, r.s, r.lat ? size * (o.ls || 1.04) : size, runOpt(r, o));
  return w;
}
export function mtx(ctx, str, x, y, size, color, o = {}) {
  const total = mtw(ctx, str, size, o);
  let cx = o.align === 'center' ? x - total / 2 : o.align === 'right' ? x - total : x;
  for (const r of runs(str)) {
    const sz = r.lat ? size * (o.ls || 1.04) : size, ro = runOpt(r, o);
    tx(ctx, r.s, cx, y, sz, r.lat && o.lcolor ? o.lcolor : color, { ...ro, bold: r.lat ? 0 : o.bold, alpha: o.alpha });
    cx += tw(ctx, r.s, sz, ro);
  }
  return total;
}
// Glyph-by-glyph spring reveal (each glyph rises a touch later than the one before it).
export function typeUp(ctx, str, x, y, size, color, u, u0, o = {}) {
  const { per = 0.06, bold = 0, cfg = SPRING.bouncy, rise = 0.55, align = 'left', track = 0, fam = HN, weight = 400, out = null } = o;
  const f = F(size, fam, weight), L = layout(ctx, str, f, track);
  const x0 = align === 'center' ? x - L.width / 2 : align === 'right' ? x - L.width : x;
  ctx.save();
  ctx.font = f; ctx.textAlign = 'center'; ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.lineWidth = size * bold;
  const a0 = ctx.globalAlpha;
  L.glyphs.forEach((g, j) => {
    const k = springU(u, u0 + j * per, cfg);
    if (k <= 0.001) return;
    const ex = out === null ? 0 : E.inCubic(prog(u, out + j * 0.02, out + 0.3 + j * 0.02));
    if (ex >= 1) return;
    ctx.globalAlpha = a0 * clamp(k * 4) * (1 - ex);
    const gy = y + (1 - k) * size * rise - ex * size * 0.5;
    if (bold) ctx.strokeText(g.ch, x0 + g.cx, gy);
    ctx.fillText(g.ch, x0 + g.cx, gy);
  });
  ctx.restore();
  return L.width;
}
// A line that slides up from behind its own baseline mask.
export function slideUp(ctx, draw, x, y, size, k, w = W) {
  if (k <= 0.001) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(x - 20, y - size * 1.15, w + 40, size * 1.5); ctx.clip();
  ctx.translate(0, (1 - clamp(k, 0, 1.2)) * size * 1.2);
  draw();
  ctx.restore();
}

// ------------------------------------------------------------------ tape labels
// A strip of paper tape with a line of type. (x, y) = the tape's left edge and the text baseline.
// k (0..1+) grows the strip from its left end; the type is masked by the strip.
export function tape(ctx, str, x, y, size, o = {}) {
  const { bg = C.paper, fg = C.ink, rot = 0, k = 1, bold = 0.03, align = 'left', padX = 0.42, padY = 0.26, mixed = false, shadow = true } = o;
  const w = (mixed ? mtw : tw)(ctx, str, size, o), pw = size * padX, hgt = size * (1.08 + 2 * padY), full = w + 2 * pw;
  if (k <= 0.002) return full;
  const x0 = align === 'center' ? x - full / 2 : align === 'right' ? x - full : x;
  const kw = clamp(k, 0, 1.15), top = -size * (0.9 + padY);
  ctx.save();
  ctx.translate(x0, y); ctx.rotate(rot);
  if (shadow) { ctx.fillStyle = SHADOW; rrect(ctx, 5, top + 9, full * kw, hgt, 9); ctx.fill(); }
  ctx.fillStyle = bg; rrect(ctx, 0, top, full * kw, hgt, 9); ctx.fill();
  ctx.beginPath(); ctx.rect(0, top, full * Math.min(1, kw), hgt); ctx.clip();
  (mixed ? mtx : tx)(ctx, str, pw, 0, size, fg, { ...o, bold, align: 'left', alpha: undefined });
  ctx.restore();
  return full;
}
export const tapeK = (u, u0) => springU(u, u0, SPRING.snappy);

// ------------------------------------------------------------------ stickers
let IMG = {}, META = {};
export function setAssets(img, meta) { IMG = img; META = meta; }
export const im = (k) => IMG[k];
// A die-cut character sticker standing at (x, y) (its feet), body height hgt px.
export function sticker(ctx, name, x, y, hgt, o = {}) {
  const img = IMG['s_' + name], m = META[name];
  if (!img || !m) return;
  const { rot = 0, sx = 1, sy = 1, flip = false, alpha = 1 } = o;
  if (sx <= 0.002 || sy <= 0.002) return;
  const s = hgt / (m.ay - m.top);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sx * s * (flip ? -1 : 1), sy * s);
  ctx.drawImage(img, -m.ax, -m.ay);
  ctx.restore();
}
// Squash-and-stretch pop: x and y ride two different springs, so the sticker stretches up, then settles.
export function pop(u, u0) {
  return { sy: springU(u, u0, SPRING.bouncy), sx: springU(u, u0 + 0.02, { stiffness: 300, damping: 22 }) };
}
// The same sticker cropped to a round head badge.
export function headBadge(ctx, name, cx, cy, r, o = {}) {
  const img = IMG['s_' + name], m = META[name];
  if (!img || !m) return;
  const k = o.k ?? 1;
  if (k <= 0.002) return;
  const [hx, hy, hr] = m.head, s = r / (hr * 1.2);
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(o.rot || 0); ctx.scale(k, k);
  ctx.fillStyle = SHADOW; ctx.beginPath(); ctx.arc(3, 9, r * 1.07, 0, TAU); ctx.fill();
  ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(0, 0, r * 1.07, 0, TAU); ctx.fill();
  ctx.fillStyle = o.bg || C.robin2; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.clip();
  ctx.drawImage(img, -hx * s, -(hy - hr * 0.06) * s, m.w * s, m.h * s);
  ctx.restore();
}
// A car cut-out (cropped PNG with anchors in META), wheels on y.
export function carSticker(ctx, name, x, y, wid, o = {}) {
  const img = IMG['c_' + name], m = META['car_' + name];
  if (!img || !m) return;
  const s = wid / m.w;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.scale((o.flip ? -1 : 1) * s * (o.sx ?? 1), s * (o.sy ?? 1));
  ctx.drawImage(img, -m.ax, -m.ay);
  ctx.restore();
}

// ------------------------------------------------------------------ paper
const tiles = {};
// journal dot grid, cached as a pattern tile
export function paper(ctx, color = C.paper, dot = 'rgba(59,49,66,0.10)', ox = 0, oy = 0) {
  fill(ctx, color);
  const key = dot;
  if (!tiles[key]) {
    const t = document.createElement('canvas'); t.width = t.height = 48;
    const c = t.getContext('2d'); c.fillStyle = dot; c.beginPath(); c.arc(24, 24, 2.2, 0, TAU); c.fill();
    tiles[key] = t;
  }
  ctx.save();
  ctx.translate(ox % 48, oy % 48);
  ctx.fillStyle = ctx.createPattern(tiles[key], 'repeat');
  ctx.fillRect(-48, -48, W + 96, H + 96);
  ctx.restore();
}
// The road's double centre line, the film's through-line. Drawn from x0 to x1 at y.
export function roadLine(ctx, x0, x1, y, color = C.robin, t = 9, gap = 9) {
  if (x1 - x0 < 1) return;
  ctx.fillStyle = color;
  ctx.fillRect(x0, y - gap / 2 - t, x1 - x0, t);
  ctx.fillRect(x0, y + gap / 2, x1 - x0, t);
}
// short radial burst lines (a "pop!" accent); k 0..1 is its life
export function burst(ctx, x, y, r0, r1, n, k, color = C.robin, lw = 7, a0 = 0) {
  if (k <= 0 || k >= 1) return;
  const e = E.outCubic(k), inner = lerp(r0, r1, e), outer = lerp(r0, r1, Math.min(1, e + 0.28 * (1 - k)));
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = lw * (1 - k); ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner); ctx.lineTo(x + Math.cos(a) * outer, y + Math.sin(a) * outer); ctx.stroke();
  }
  ctx.restore();
}
// a round rubber stamp with a word in it
export function stamp(ctx, str, x, y, r, k, o = {}) {
  if (k <= 0.002) return;
  const s = lerp(2.2, 1, E.outExpo(clamp(k))) * (1 + 0.05 * wobble(k * 1.2, 2, 4));
  ctx.save();
  ctx.translate(x, y); ctx.rotate(o.rot ?? -0.14); ctx.scale(s, s);
  ctx.globalAlpha *= clamp(k * 5);
  ctx.fillStyle = o.bg || C.paper; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = o.color || C.robin; ctx.lineWidth = r * 0.09;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, TAU); ctx.stroke();
  ctx.lineWidth = r * 0.03; ctx.beginPath(); ctx.arc(0, 0, r * 0.76, 0, TAU); ctx.stroke();
  const lines = str.split('\n'), size = o.size || r * 0.42;
  lines.forEach((ln, i) => tx(ctx, ln, 0, (i - (lines.length - 1) / 2) * size * 1.12 + size * 0.36, size, o.color || C.robin, { align: 'center', bold: 0.04 }));
  ctx.restore();
}

// ------------------------------------------------------------------ recorded gameplay
// Sequences live in assets/seq/<name>/: c_#####.jpg (the game canvas), h_#####.png (its HUD, transparent),
// log.json (the game state at each frame). A clip maps beats to a frame; seek() loads what a frame needs first.
export const SEQ = {};
const bmp = new Map();
const MAXB = 14;
const clips = [];
const fkey = (name, layer, i) => `${name}/${layer}_${String(i).padStart(5, '0')}`;
export async function seqInit(list) {
  await Promise.all(list.map(async ([name, hud]) => {
    try {
      const log = await (await fetch(`assets/seq/${name}/log.json`)).json();
      SEQ[name] = { n: log.length, hud, log };
    } catch { console.error(`sequence "${name}" is missing`); }
  }));
}
// first frame whose state passes the test (or dflt)
export function findFrame(name, test, dflt = 0, from = 0) {
  const s = SEQ[name]; if (!s) return dflt;
  for (let i = from; i < s.n; i++) if (test(s.log[i], i, s.log)) return i;
  return dflt;
}
export function clip(seq, u0, u1, map, o = {}) { const c = { seq, u0, u1, map, ...o }; clips.push(c); return c; }
const frameAt = (c, u) => { const s = SEQ[c.seq]; return s ? clamp(Math.floor(c.map(u) + 1e-6), 0, s.n - 1) : -1; };
function need(u, into) {
  for (const c of clips) {
    if (u < c.u0 - 0.7 || u > c.u1 + 0.7) continue;
    const i = frameAt(c, u); if (i < 0) continue;
    into.add(fkey(c.seq, 'c', i));
    if (SEQ[c.seq].hud && c.hud !== false) into.add(fkey(c.seq, 'h', i));
  }
}
async function load(k) {
  if (bmp.has(k)) return;
  try {
    const r = await fetch(`assets/seq/${k}.${k.includes('/c_') ? 'jpg' : 'png'}`);
    bmp.set(k, await createImageBitmap(await r.blob()));
  } catch { /* a missing frame draws nothing */ }
}
export function installSeek() {
  const base = window.seek;
  const fps = Number(new URLSearchParams(location.search).get('fps') || 60);
  window.seek = async (t) => {
    const keys = new Set(), t0 = t + 0.5 / fps;
    for (const dt of [0, 0.25 / fps, 0.5 / fps]) need(M.U(t0 + dt), keys);
    await Promise.all([...keys].map(load));
    for (const k of keys) { const b = bmp.get(k); if (b) { bmp.delete(k); bmp.set(k, b); } }
    while (bmp.size > Math.max(MAXB, keys.size + 4)) { const [k, b] = bmp.entries().next().value; b.close(); bmp.delete(k); }
    base(t);
  };
}
// HUD regions (frame px) and the edge each one arrives from.
const HUD_PARTS = [
  [0, 0, 720, 160, -1, -0.3, 0.0],       // status icons + speed
  [1540, 0, 380, 280, 0.6, -1, 0.12],    // minimap
  [380, 160, 1160, 200, 0, -0.5, 0.3],   // the line being spoken
  [0, 900, 1440, 180, -0.3, 1, 0.2],     // fuel and lamps (the takes are recorded with the game's guidance off)
];
function drawHud(ctx, hb, k) {
  if (k >= 0.999) { ctx.drawImage(hb, 0, 0, W, H); return; }
  const q = hb.width / W;
  // whatever lies outside the named regions simply fades in
  ctx.save(); ctx.globalAlpha *= clamp(k * 1.5 - 0.5);
  ctx.beginPath(); ctx.rect(0, 0, W, H);
  for (const [x, y, w, h] of HUD_PARTS) ctx.rect(x, y, w, h);
  ctx.clip('evenodd'); ctx.drawImage(hb, 0, 0, W, H); ctx.restore();
  for (const [x, y, w, h, dx, dy, d] of HUD_PARTS) {
    const p = E.outBack(clamp((k - d) / 0.55), 1.3);
    if (p <= 0) continue;
    ctx.save(); ctx.globalAlpha *= clamp(p * 2);
    ctx.drawImage(hb, x * q, y * q, w * q, h * q, x + dx * 120 * (1 - p), y + dy * 120 * (1 - p), w, h);
    ctx.restore();
  }
}
// Paint a clip's frame at beat u into the 1920x1080 frame. hud: 0 none .. 1 assembled.
// cam(ctx): a transform for the 3-D picture alone (the HUD stays put, as it would in the game).
export function drawClip(ctx, c, u, o = {}) {
  const i = frameAt(c, u); if (i < 0) return false;
  const cb = bmp.get(fkey(c.seq, 'c', i));
  if (!cb) return false;
  if (o.cam) { ctx.save(); o.cam(ctx); ctx.drawImage(cb, 0, 0, W, H); ctx.restore(); } else ctx.drawImage(cb, 0, 0, W, H);
  const hud = o.hud ?? 1;
  if (hud > 0.001 && SEQ[c.seq].hud && c.hud !== false) { const hb = bmp.get(fkey(c.seq, 'h', i)); if (hb) drawHud(ctx, hb, hud); }
  return true;
}
export const clipState = (c, u) => { const i = frameAt(c, u); return i < 0 ? null : SEQ[c.seq].log[i]; };

// A magnifier over the game's own picture: src rect (frame px) is repainted, enlarged, in a white-rimmed card
// at dst [x, y, w]. paint(ctx) must draw the full frame at identity. k springs it open.
export function loupe(ctx, paint, src, dst, k, o = {}) {
  if (k <= 0.002) return;
  const [sx, sy, sw, sh] = src, [dx, dy, dw] = dst, z = dw / sw, dh = sh * z, r = o.r ?? 28, rim = o.rim ?? 10;
  // marker around the source, and a leader to the card
  if (o.mark !== false) {
    ctx.save();
    ctx.globalAlpha *= clamp(k * 2);
    ctx.strokeStyle = C.robin; ctx.lineWidth = 6; ctx.lineJoin = 'round';
    rrect(ctx, sx - 8, sy - 8, sw + 16, sh + 16, 14); ctx.stroke();
    // leader between the two rectangles' facing edges
    const scx = sx + sw / 2, scy = sy + sh / 2, dcx = dx + dw / 2, dcy = dy + dh / 2;
    const edge = (cx, cy, hw, hh, px, py) => { const vx = px - cx, vy = py - cy, s = Math.min(hw / Math.abs(vx || 1e-6), hh / Math.abs(vy || 1e-6)); return [cx + vx * s, cy + vy * s]; };
    const [ax, ay] = edge(scx, scy, sw / 2 + 8, sh / 2 + 8, dcx, dcy), [bx, by] = edge(dcx, dcy, dw / 2, dh / 2, scx, scy);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(lerp(ax, bx, clamp(k)), lerp(ay, by, clamp(k))); ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(dx + dw / 2, dy + dh / 2); ctx.rotate(o.rot || 0); ctx.scale(k, k); ctx.translate(-dw / 2, -dh / 2);
  ctx.fillStyle = SHADOW; rrect(ctx, 6 - rim, 14 - rim, dw + 2 * rim, dh + 2 * rim, r + rim); ctx.fill();
  ctx.fillStyle = C.white; rrect(ctx, -rim, -rim, dw + 2 * rim, dh + 2 * rim, r + rim); ctx.fill();
  rrect(ctx, 0, 0, dw, dh, r); ctx.clip();
  ctx.scale(z, z); ctx.translate(-sx, -sy);
  paint(ctx);
  ctx.restore();
}

// ------------------------------------------------------------------ weather
// Rain as seeded slanted streaks (the storm chapters' overlay).
export function rain(ctx, u, n = 90, alpha = 0.35, color = '#dfe8f5', seed = 7) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const sp = 2.2 + hash01(i, seed) * 1.6, ph = hash01(i, seed + 1);
    const t = (u * sp * 0.55 + ph) % 1;
    const x = hash01(i, seed + 2) * (W + 500) - 100 - t * 380, y = t * (H + 300) - 150, len = 70 + hash01(i, seed + 3) * 90;
    ctx.globalAlpha = alpha * (0.4 + 0.6 * hash01(i, seed + 4));
    ctx.lineWidth = 2 + hash01(i, seed + 5) * 2.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len * 0.33, y + len); ctx.stroke();
  }
  ctx.restore();
}
