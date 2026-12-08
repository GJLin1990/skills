// kit.js: the film's own vocabulary on top of lib/motion.js.
// Sticker type, paper props (photo prints, caption strips, chips), plate playback, transitions.
// Everything here is a pure function of its arguments; caches hold only derived pixels.
import * as M from './lib/motion.js';
const { W, H, E, lerp, clamp, prog, springU, SPRING, font, layout, rrect, TAU, hash01 } = M;

// The game's own palette (its CSS variables), one accent: 知更鳥 orange.
export const C = {
  paper: '#FFFAFC', cream: '#FBF6EF', ink: '#3B3142', ink2: '#6E6377', accent: '#E2683A', accent2: '#FDE4D6',
  sky: '#CDEBEE', sea: '#1E79AE', seaDeep: '#155D85', foam: '#BFE3F2', navy: '#173F63', gold: '#C9A15A', night: '#232A47',
};
export const DISPLAY = 'Display', UI = 'UI', MARK = 'Mark';

// ------------------------------------------------------------------ sticker type
// A glyph cut out of paper: fill + a fat ink outline, drawn once into a sprite, then moved freely.
const SPR = new Map();
export function stickerSprite(ch, size, fill = C.paper, stroke = C.ink, weight = 700, family = DISPLAY, swk = 0.075) {
  const key = `${ch}|${size}|${fill}|${stroke}|${weight}|${family}|${swk}`;
  let s = SPR.get(key);
  if (s) return s;
  const sw = Math.max(3, size * swk), pad = Math.ceil(sw + 6);
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d');
  c.font = font(size, weight, family);
  const adv = c.measureText(ch).width;
  cv.width = Math.ceil(adv) + pad * 2; cv.height = Math.ceil(size * 1.34) + pad * 2;
  const c2 = cv.getContext('2d');
  c2.font = font(size, weight, family); c2.textAlign = 'left'; c2.textBaseline = 'alphabetic'; c2.lineJoin = 'round'; c2.lineCap = 'round';
  const bx = pad, by = pad + size * 1.02;
  if (stroke) { c2.strokeStyle = stroke; c2.lineWidth = sw * 2; c2.strokeText(ch, bx, by); }
  c2.fillStyle = fill; c2.fillText(ch, bx, by);
  s = { cv, ox: pad + adv / 2, oy: by, adv, size };
  SPR.set(key, s);
  return s;
}
// Draw one sticker glyph centred on x, baseline y. o: {rot, sx, sy, alpha, shadow, fill, stroke, weight, family, res}
export function sticker(ctx, ch, x, y, size, o = {}) {
  const { rot = 0, sx = 1, sy = 1, alpha = 1, shadow = 0.22, fill = C.paper, stroke = C.ink, weight = 700, family = DISPLAY, res = 1, swk = 0.075 } = o;
  if (alpha <= 0.003 || Math.abs(sx) < 1e-3 || Math.abs(sy) < 1e-3) return;
  const rs = Math.round(size * res);
  const s = stickerSprite(ch, rs, fill, stroke, weight, family, swk);
  const k = size / rs;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (shadow > 0 && stroke) {   // the cut-paper shadow: same silhouette, dropped a little
    const sh = stickerSprite(ch, rs, '#2A2233', '#2A2233', weight, family, swk);
    ctx.save(); ctx.globalAlpha *= shadow; ctx.translate(x + size * 0.03, y + size * 0.055); ctx.rotate(rot); ctx.scale(sx * k, sy * k);
    ctx.drawImage(sh.cv, -sh.ox, -sh.oy); ctx.restore();
  }
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sx * k, sy * k);
  ctx.drawImage(s.cv, -s.ox, -s.oy);
  ctx.restore();
}
// A line of stickers. tf(i, n) -> {dx, dy, rot, sx, sy, alpha} | null. Returns the laid-out width.
export function stickerLine(ctx, str, x, y, size, o = {}) {
  const { align = 'left', track = 0, tf = null, accent = null, vertical = false, lead = 1.08 } = o;
  const L = layout(ctx, str, font(size, o.weight || 700, o.family || DISPLAY), track);
  const n = L.glyphs.length;
  const x0 = vertical ? x : align === 'center' ? x - L.width / 2 : align === 'right' ? x - L.width : x;
  L.glyphs.forEach((g, i) => {
    const t = tf ? tf(i, n) : null;
    if (tf && !t) return;
    const gx = vertical ? x : x0 + g.cx, gy = vertical ? y + i * size * lead : y;
    const isA = accent && (accent === true || accent.includes(i));
    sticker(ctx, g.ch, gx + (t?.dx || 0), gy + (t?.dy || 0), size, {
      ...o, rot: t?.rot || 0, sx: t?.sx ?? 1, sy: t?.sy ?? 1, alpha: t?.alpha ?? 1,
      fill: isA ? (o.accentFill || C.accent) : (o.fill || C.paper), stroke: isA ? (o.accentStroke || o.stroke || C.ink) : (o.stroke ?? C.ink),
    });
  });
  return L.width;
}
export const lineWidth = (ctx, str, size, track = 0, weight = 700, family = DISPLAY) => layout(ctx, str, font(size, weight, family), track).width;

// ------------------------------------------------------------------ paper props
// Soft-ish contact shadow without shadowBlur (which is slow and smears under motion blur).
export function dropShadow(ctx, x, y, w, h, r, d = 14, a = 0.2) {
  ctx.save();
  ctx.fillStyle = '#2A2233';
  for (let i = 0; i < 3; i++) { ctx.globalAlpha = (a / 3) * (1 + i * 0.25); const g = (2 - i) * 5; rrect(ctx, x - g + d * 0.25, y - g + d, w + g * 2, h + g * 2, r + g); ctx.fill(); }
  ctx.restore();
}
// A photo print of the game's own art. (cx, cy) centre, w width; image area 4:3.
export function photo(ctx, img, cx, cy, w, rot = 0, o = {}) {
  if (!img) return;
  const { border = 0.045, tall = 0, alpha = 1, crop = null, bg = '#FFFDF8' } = o;
  const b = w * border, iw = w - b * 2, ih = iw * (crop ? crop[3] / crop[2] : img.height / img.width), h = ih + b * 2 + w * tall;
  ctx.save();
  ctx.globalAlpha *= alpha; ctx.translate(cx, cy); ctx.rotate(rot);
  dropShadow(ctx, -w / 2, -h / 2, w, h, 6, w * 0.03, 0.24);
  ctx.fillStyle = bg; rrect(ctx, -w / 2, -h / 2, w, h, 6); ctx.fill();
  if (crop) ctx.drawImage(img, crop[0], crop[1], crop[2], crop[3], -iw / 2, -h / 2 + b, iw, ih);
  else ctx.drawImage(img, -iw / 2, -h / 2 + b, iw, ih);
  ctx.restore();
  return h;
}
// A real UI card (job slip) drawn as a paper object. w = drawn width; crop = source rect or null.
export function slip(ctx, img, cx, cy, w, rot = 0, o = {}) {
  if (!img) return 0;
  const { crop = null, alpha = 1, radius = 10 } = o;
  const sw = crop ? crop[2] : img.width, sh = crop ? crop[3] : img.height, h = w * sh / sw;
  ctx.save();
  ctx.globalAlpha *= alpha; ctx.translate(cx, cy); ctx.rotate(rot);
  dropShadow(ctx, -w / 2, -h / 2, w, h, radius, w * 0.016, 0.22);
  rrect(ctx, -w / 2, -h / 2, w, h, radius); ctx.clip();
  ctx.drawImage(img, crop ? crop[0] : 0, crop ? crop[1] : 0, sw, sh, -w / 2, -h / 2, w, h);
  ctx.restore();
  return h;
}
// Pill chip, like the "#0001" chip on the site's job cards.
export function chip(ctx, str, x, y, hgt, o = {}) {
  const { bg = C.navy, fg = '#FFFFFF', ring = C.gold, align = 'left', family = UI, weight = 400, alpha = 1, sx = 1, sy = 1, rot = 0, track = 0 } = o;
  const fs = hgt * 0.56, f = font(fs, weight, family);
  ctx.save();
  ctx.font = f; ctx.letterSpacing = `${track}px`;
  const tw = ctx.measureText(str).width - track, w = tw + hgt * 0.9;
  const x0 = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
  ctx.globalAlpha *= alpha; ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sx, sy);
  if (ring) { ctx.fillStyle = ring; rrect(ctx, x0 - 4, -hgt / 2 - 4, w + 8, hgt + 8, hgt); ctx.fill(); }
  ctx.fillStyle = bg; rrect(ctx, x0, -hgt / 2, w, hgt, hgt); ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x0 + hgt * 0.45, fs * 0.36);
  if (o.bold) { ctx.strokeStyle = fg; ctx.lineWidth = fs * 0.045; ctx.lineJoin = 'round'; ctx.strokeText(str, x0 + hgt * 0.45, fs * 0.36); }
  ctx.letterSpacing = '0px';
  ctx.restore();
  return w;
}
// Caption strip: a paper strip with ink type, optional speaker tab. Springs open from its anchor side.
// u = current beat, u0 = when it opens. Returns nothing; all motion is inside.
export function caption(ctx, u, u0, str, x, y, size, o = {}) {
  const { name = null, align = 'left', tabColor = C.accent, rot = 0, weight = 700, out = 1e9, faces = null } = o;
  const k = springU(u, u0, SPRING.snappy);
  if (k <= 0.001) return;
  const kout = E.inCubic(prog(u, out, out + 0.3));
  if (kout >= 1) return;
  const f = font(size, weight, DISPLAY);
  const L = layout(ctx, str, f, size * 0.02);
  // whoever is speaking rides the leading end of the strip, in a paper disc
  const nf = faces ? faces.length : 0, D = size * 2.1, step = D * 0.6, faceW = nf ? D * 0.56 + (nf - 1) * step : 0;
  const padX = size * 0.55, w = L.width + padX * 2 + faceW, h = size * 1.62, r = size * 0.36;
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const ax = align === 'right' ? x0 + w : align === 'center' ? x0 + w / 2 : x0;
  ctx.save();
  ctx.translate(ax, y + (1 - k) * 60 + kout * 160); ctx.rotate(rot + (1 - k) * (align === 'right' ? 0.05 : -0.05));
  ctx.scale(lerp(0.55, 1, k), lerp(0.7, 1, k)); ctx.translate(-ax, -y);
  ctx.globalAlpha *= 1 - kout;
  dropShadow(ctx, x0, y - h / 2, w, h, r, 12, 0.22);
  ctx.fillStyle = C.paper; rrect(ctx, x0, y - h / 2, w, h, r); ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(4, size * 0.055); rrect(ctx, x0, y - h / 2, w, h, r); ctx.stroke();
  // type sets on a glyph at a time, fast enough to be read at once
  ctx.font = f; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = C.ink;
  L.glyphs.forEach((g, i) => {
    const kg = springU(u, u0 + 0.12 + i * 0.035, SPRING.snappy);
    if (kg <= 0.01) return;
    ctx.save(); ctx.translate(x0 + faceW + padX + g.cx, y + size * 0.35 + (1 - kg) * size * 0.3); ctx.scale(lerp(0.6, 1, kg), lerp(0.6, 1, kg));
    ctx.fillText(g.ch, 0, 0); ctx.restore();
  });
  for (let i = nf - 1; i >= 0; i--) {
    const kf2 = springU(u, u0 + 0.1 + i * 0.1, SPRING.bouncy);
    if (kf2 <= 0.01) continue;
    const im = faces[i], cx = x0 + D * 0.16 + i * step, cy = y - size * 0.1, R = D / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(kf2, kf2); ctx.rotate((1 - kf2) * -0.5);
    ctx.fillStyle = 'rgba(40,30,50,0.2)'; ctx.beginPath(); ctx.arc(5, 9, R, 0, TAU); ctx.fill();
    ctx.fillStyle = o.faceBg || C.sky; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    if (im) {
      const sw = Math.min(im.width, im.height * 0.56), sx0 = (im.width - sw) / 2, dw = D * 1.04;
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R - 1, 0, TAU); ctx.clip();
      ctx.drawImage(im, sx0, 0, sw, sw, -dw / 2, -R + D * 0.09, dw, dw); ctx.restore();
    } else sticker(ctx, '？', 0, size * 0.42, size * 1.2, { fill: C.paper, stroke: C.ink, shadow: false });
    ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(5, size * 0.07); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  if (name) {
    const kn = springU(u, u0 + 0.08, SPRING.bouncy);
    if (kn > 0.01) {
      const th = size * 0.62;
      chip(ctx, name, align === 'right' ? x0 + w - size * 0.5 : x0 + faceW + size * 0.4, y - h / 2 - th * 0.12, th,
        { bg: tabColor, ring: C.ink, fg: '#FFFFFF', align: align === 'right' ? 'right' : 'left', sx: kn, sy: kn, family: DISPLAY, weight: 700 });
    }
  }
  ctx.restore();
}
// A character cut-out, anchored bottom-centre.
export function cutout(ctx, img, x, yBottom, hgt, o = {}) {
  if (!img) return;
  const { rot = 0, sx = 1, sy = 1, flip = false, alpha = 1 } = o;
  const s = hgt / img.height;
  ctx.save();
  ctx.globalAlpha *= alpha; ctx.translate(x, yBottom); ctx.rotate(rot); ctx.scale((flip ? -1 : 1) * sx * s, sy * s);
  ctx.drawImage(img, -img.width / 2, -img.height);
  ctx.restore();
}
export function heart(ctx, x, y, s, color = C.accent, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(0, 0.32);
  ctx.bezierCurveTo(-0.62, -0.1, -0.5, -0.62, -0.22, -0.62); ctx.bezierCurveTo(-0.08, -0.62, 0, -0.5, 0, -0.38);
  ctx.bezierCurveTo(0, -0.5, 0.08, -0.62, 0.22, -0.62); ctx.bezierCurveTo(0.5, -0.62, 0.62, -0.1, 0, 0.32);
  ctx.fillStyle = color; ctx.fill(); ctx.restore();
}
// Origami crane, facets in two paper tones. Unit box about 1 wide, centred.
export function crane(ctx, x, y, s, rot = 0, flap = 0, light = '#FFFFFF', shade = '#DCE7F2', line = C.ink) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.lineJoin = 'round'; ctx.lineWidth = 0.022; ctx.strokeStyle = line;
  const poly = (pts, col) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.stroke(); };
  const wy = -0.42 - flap * 0.16;
  poly([[-0.05, 0.02], [0.1, wy], [0.3, -0.02]], shade);                      // far wing
  poly([[-0.48, -0.05], [-0.05, 0.02], [0.02, 0.2]], light);                  // tail
  poly([[-0.05, 0.02], [0.3, -0.02], [0.14, 0.24], [0.02, 0.2]], shade);      // body
  poly([[0.3, -0.02], [0.52, -0.3], [0.2, 0.1]], light);                      // neck
  poly([[0.52, -0.3], [0.66, -0.22], [0.5, -0.2]], shade);                    // head
  poly([[-0.12, 0.0], [-0.2, wy - 0.06], [0.22, 0.0]], light);                // near wing
  ctx.restore();
}

// ------------------------------------------------------------------ plates (real game footage, 60 fps)
// Frames are decoded on demand: window.seek is wrapped so the frames a time needs are in memory
// before the synchronous draw runs (the renderer awaits seek).
export const MAN = {};
const PC = new Map(), PCAP = 14;
const purl = (k, i) => `assets/plates/${k}/${String(i).padStart(4, '0')}.${MAN[k].ext}`;
export function pget(k, i) { const key = k + '/' + i, im = PC.get(key); if (im) { PC.delete(key); PC.set(key, im); } return im || null; }
async function pload(k, i) {
  const key = k + '/' + i;
  if (PC.has(key)) return;
  const im = new Image(); im.src = purl(k, i);
  try { await im.decode(); } catch { console.error('plate frame missing', purl(k, i)); return; }
  PC.set(key, im);
  while (PC.size > PCAP) PC.delete(PC.keys().next().value);
}
export const USE = {};   // id -> {k, u0, f0, rate, ua, ub}: plate k plays from frame f0 at beat u0, on screen within [ua, ub]
export function pframe(s, u) { return clamp(Math.floor(s.f0 + (u - s.u0) * M.GRID.period * 60 * s.rate + 1e-6), 0, MAN[s.k].n - 1); }
export async function ensurePlates(t, fps = 60, shutter = 0.5) {
  const t0 = t + 0.5 / fps, need = new Map();
  for (const tt of [t0, t0 + shutter / fps]) {
    const u = M.U(tt);
    for (const id in USE) { const s = USE[id]; if (u >= s.ua && u <= s.ub) { const i = pframe(s, u); need.set(s.k + '/' + i, [s.k, i]); } }
  }
  await Promise.all([...need.values()].map(([k, i]) => pload(k, i)));
}
// Draw plate `id` at beat u, full frame, scaled by `zoom` about (fx, fy) in 0..1.
export function plate(ctx, id, u, o = {}) {
  const s = USE[id], im = s && pget(s.k, pframe(s, u));
  const { zoom = 1, fx = 0.5, fy = 0.5, dx = 0, dy = 0, alpha = 1 } = o;
  if (!im) { if (!MAN[s?.k]?.ext?.includes('png')) { ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, H); } return; }
  const w = W * zoom, h = H * zoom;
  if (alpha !== 1) { ctx.save(); ctx.globalAlpha *= alpha; ctx.drawImage(im, (W - w) * fx + dx, (H - h) * fy + dy, w, h); ctx.restore(); }
  else ctx.drawImage(im, (W - w) * fx + dx, (H - h) * fy + dy, w, h);
}
// The little settle after a cut: the new shot arrives a hair large and lands.
export const punch = (u, u0, amt = 0.04) => 1 + amt * (1 - springU(u, u0, SPRING.snappy)) * (u >= u0 ? 1 : 0) + (u < u0 ? amt : 0);

// ------------------------------------------------------------------ transitions
// fn(ctx, p, A, B): p 0..1 across the window that ENDS on the downbeat. A() and B() paint full frames.
const LA = document.createElement('canvas'), LB = document.createElement('canvas');
LA.width = LB.width = W; LA.height = LB.height = H;
const la = LA.getContext('2d', { alpha: false }), lb = LB.getContext('2d', { alpha: false });
function bake(c, fn) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic'; fn(c); c.restore(); }
export const TR = {
  // push through a rectangle of A (a button): it grows to fill the frame and B is inside it
  portal: (rect) => (ctx, p, A, B) => {
    const e = E.inOutCubic(p), [bx, by, bw, bh] = rect;
    const s = Math.exp(lerp(0, Math.log(W / bw), e));
    const cx = lerp(bx + bw / 2, W / 2, e), cy = lerp(by + bh / 2, H / 2, e);
    const rw = bw * s, rh = lerp(bh * s, H, e);
    // A zooms about the rectangle, clamped so it always covers the frame (a rectangle near an edge would otherwise pull A off it)
    const ax = Math.min(0, Math.max(W - s * W, cx - s * (bx + bw / 2))), ay = Math.min(0, Math.max(H - s * H, cy - s * (by + bh / 2)));
    ctx.save(); ctx.translate(ax, ay); ctx.scale(s, s); A(ctx); ctx.restore();
    ctx.save(); rrect(ctx, cx - rw / 2, cy - rh / 2, rw, rh, lerp(bh * 0.45, 0, E.inQuad(p)) * s * (1 - e) + 0.01); ctx.clip();
    const sb = lerp(1.25, 1, e); ctx.translate(W / 2, H / 2); ctx.scale(sb, sb); ctx.translate(-W / 2, -H / 2); B(ctx); ctx.restore();
  },
  // whip: a pan with both shots on screen; taps along the travel stand in for a longer shutter
  whip: (dir = 1) => (ctx, p, A, B) => {
    bake(la, A); bake(lb, B);
    const taps = 5, ease = E.inOutCubic;
    for (let i = 0; i < taps; i++) {
      const pp = clamp(p + (i - (taps - 1) / 2) * 0.03), x = ease(pp) * W * dir;
      ctx.globalAlpha = 1 / (i + 1);
      ctx.drawImage(LA, -x, 0); ctx.drawImage(LB, dir * W - x, 0);
    }
    ctx.globalAlpha = 1;
  },
  // vertical push with a strip of paper feeding through the seam (a receipt)
  feed: () => (ctx, p, A, B) => {
    const e = E.inOutCubic(p), y = e * H;
    ctx.save(); ctx.translate(0, -y); A(ctx); ctx.restore();
    ctx.save(); ctx.translate(0, H - y); B(ctx); ctx.restore();
    const sy = H - y, th = 46;                              // torn edge riding the seam
    ctx.fillStyle = '#FFFDF8'; ctx.beginPath(); ctx.moveTo(0, sy - th);
    for (let x = 0; x <= W; x += 24) ctx.lineTo(x, sy - th + (x / 24 % 2 ? 12 : 0));
    ctx.lineTo(W, sy + 8); ctx.lineTo(0, sy + 8); ctx.closePath(); ctx.fill();
  },
  // A breaks into a wall of monitors that switch off one by one
  tiles: (cols = 4, rows = 3) => (ctx, p, A, B) => {
    B(ctx); bake(la, A);
    const tw = W / cols, th = H / rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const d = hash01(i * 7 + j * 13, 5) * 0.45, k = E.inCubic(clamp((p - d) / 0.5));
      if (k >= 1) continue;
      const s = 1 - k, cx = i * tw + tw / 2, cy = j * th + th / 2;
      ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s * (1 - k * 0.6));
      ctx.drawImage(LA, i * tw, j * th, tw, th, -tw / 2, -th / 2, tw, th);
      if (k > 0) { ctx.strokeStyle = C.ink; ctx.lineWidth = 10 / Math.max(0.2, s); ctx.strokeRect(-tw / 2, -th / 2, tw, th); }
      ctx.restore();
    }
  },
  // a slanted paper edge crosses the frame, led by `lead(ctx, x, y, p)` (the crane)
  slant: (lead) => (ctx, p, A, B) => {
    A(ctx);
    const e = E.inOutCubic(p), sl = 420, x = lerp(-sl - 60, W + 60, e);
    ctx.save(); ctx.beginPath(); ctx.moveTo(-10, -10); ctx.lineTo(x + sl, -10); ctx.lineTo(x, H + 10); ctx.lineTo(-10, H + 10); ctx.closePath(); ctx.clip(); B(ctx); ctx.restore();
    ctx.save(); ctx.strokeStyle = C.paper; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(x + sl, -10); ctx.lineTo(x, H + 10); ctx.stroke(); ctx.restore();
    if (lead) lead(ctx, x + sl * 0.55, H * 0.45 - e * 80, p);
  },
  // A opens like a book: two leaves swing away from the spine
  book: () => (ctx, p, A, B) => {
    const e = E.inOutCubic(p);
    ctx.save(); const sb = lerp(1.12, 1, e); ctx.translate(W / 2, H / 2); ctx.scale(sb, sb); ctx.translate(-W / 2, -H / 2); B(ctx); ctx.restore();
    bake(la, A);
    for (const side of [-1, 1]) {
      const w = (W / 2) * (1 - e), x = side < 0 ? 0 : W - w, skew = side * e * 0.22;
      if (w < 1) continue;
      ctx.save(); ctx.setTransform(1, skew, 0, 1, 0, side < 0 ? 0 : -skew * W);
      ctx.drawImage(LA, side < 0 ? 0 : W / 2, 0, W / 2, H, x, 0, w, H);
      ctx.fillStyle = `rgba(42,34,51,${0.45 * e})`; ctx.fillRect(x, 0, w, H);
      ctx.restore();
    }
  },
  // a swell rises through the frame; B is under the water behind it
  wave: (col = C.sea, foam = C.foam) => (ctx, p, A, B) => {
    A(ctx);
    const e = E.inOutCubic(p), band = H * 0.55, yTop = lerp(H + 90, -band - 130, e), ph = p * 9;
    const edge = (y0, amp, f) => { ctx.beginPath(); ctx.moveTo(-20, H + 40); ctx.lineTo(-20, y0); for (let x = -20; x <= W + 20; x += 20) ctx.lineTo(x, y0 + Math.sin(x * 0.006 + f) * amp + Math.sin(x * 0.017 + f * 1.7) * amp * 0.35); ctx.lineTo(W + 20, H + 40); ctx.closePath(); };
    ctx.fillStyle = foam; edge(yTop, 54, ph); ctx.fill();
    ctx.fillStyle = col; edge(yTop + 28, 54, ph + 0.4); ctx.fill();
    ctx.fillStyle = C.seaDeep; edge(yTop + band * 0.55, 40, ph + 1.3); ctx.fill();
    ctx.save(); edge(yTop + band, 46, ph + 2); ctx.clip(); B(ctx); ctx.restore();
  },
  // A falls away in columns, like rain running down glass
  rain: (n = 24) => (ctx, p, A, B) => {
    B(ctx); bake(la, A);
    const cw = W / n;
    for (let i = 0; i < n; i++) {
      const d = hash01(i, 11) * 0.5, k = E.inCubic(clamp((p - d) / 0.5));
      if (k >= 1) continue;
      ctx.drawImage(LA, i * cw, 0, cw, H, i * cw, k * (H + 40), cw + 0.6, H);
    }
  },
  // an echo: rings open from a point and B is inside them
  echo: (cx = W / 2, cy = H / 2, col = C.accent) => (ctx, p, A, B) => {
    A(ctx);
    const R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 40, e = E.inOutCubic(p);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, e * R, 0, TAU); ctx.clip(); B(ctx); ctx.restore();
    ctx.save(); ctx.strokeStyle = col;
    for (let i = 0; i < 3; i++) { const r = E.outCubic(clamp(p * 1.15 - i * 0.07)) * R * (1 + i * 0.09); ctx.lineWidth = 18 - i * 5; ctx.globalAlpha = 1 - i * 0.25; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); }
    ctx.restore();
  },
  // the minute hand sweeps a full turn and B is behind it
  clock: (col = C.ink) => (ctx, p, A, B) => {
    A(ctx);
    const e = E.inOutCubic(p), a0 = -Math.PI / 2, a1 = a0 + e * TAU, R = 1400;
    ctx.save(); ctx.beginPath(); ctx.moveTo(W / 2, H / 2); ctx.arc(W / 2, H / 2, R, a0, a1); ctx.closePath(); ctx.clip(); B(ctx); ctx.restore();
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 22; ctx.lineCap = 'round';
    for (const a of [a0, a1]) { ctx.beginPath(); ctx.moveTo(W / 2, H / 2); ctx.lineTo(W / 2 + Math.cos(a) * R, H / 2 + Math.sin(a) * R); ctx.stroke(); }
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(W / 2, H / 2, 30, 0, TAU); ctx.fill();
    ctx.restore();
  },
  // A becomes a photo print: it shrinks to a slot (x, y, w, rot) while B is laid out around it
  print: (cx, cy, w, rot) => (ctx, p, A, B) => {
    B(ctx); bake(la, A);
    const e = E.inOutCubic(p), s = Math.exp(lerp(0, Math.log(w / W), e));
    const x = lerp(W / 2, cx, e), y = lerp(H / 2, cy, e), b = lerp(0, 0.05 * W, e);
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot * e); ctx.scale(s, s);
    dropShadow(ctx, -W / 2 - b, -H / 2 - b, W + b * 2, H + b * 2, 12, 60 * e, 0.24 * e);
    ctx.fillStyle = '#FFFDF8'; ctx.fillRect(-W / 2 - b, -H / 2 - b, W + b * 2, H + b * 2);
    ctx.drawImage(LA, -W / 2, -H / 2);
    ctx.restore();
  },
  // plain upward push
  push: () => (ctx, p, A, B) => {
    const y = E.inOutCubic(p) * H;
    ctx.save(); ctx.translate(0, -y); A(ctx); ctx.restore();
    ctx.save(); ctx.translate(0, H - y); B(ctx); ctx.restore();
  },
};
