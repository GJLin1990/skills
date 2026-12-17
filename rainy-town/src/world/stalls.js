// Vendor stalls, street-food carts, seating, market clutter and shopfront displays.
// Everything is authored in local space (metres, origin on the ground, customer side = +Z, vendor side = -Z)
// and merged into a Batcher:  builder(batcher, matrix, opts).
import * as THREE from 'three';
import { M, gradY, box, boxB, quad, floorQuad, setQuadUV, cyl, cylB, bar, tube, toColor } from '../lib/geo.js';
import { RNG, TAU, lerp, fbm } from '../lib/util.js';
import { FONT, addSign } from '../atlas.js';

const WARM = [5.2, 3.0, 1.2];          // HDR bulb colour (blooms)
const TUBE = [3.4, 2.8, 1.9];          // warm-white fluorescent tube
const EMBER = [2.1, 0.4, 0.07];
const LIGHT_WARM = [1.0, 0.74, 0.45];  // suggested point-light colour for a bulb
const STEEL = 0xc9ced1, STEEL_D = 0x9aa0a4, DARK = 0x1c1d1f, PAPER = 0xf3ecd8, KRAFT = 0xb8905a;

// ---- tiny geometry helpers local to this module ------------------------------------------------------------------
const sph = (r, ws = 8, hs = 5) => new THREE.SphereGeometry(r, ws, hs);
const dome = (r, ws = 10, hs = 3) => new THREE.SphereGeometry(r, ws, hs, 0, TAU, 0, Math.PI / 2);
const caps = (r, len, radial = 6) => new THREE.CapsuleGeometry(r, len, 2, radial);
const cone = (r, h, seg = 8) => new THREE.ConeGeometry(r, h, seg);
const disc = (r, seg = 12) => new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2);
const torus = (R, r, rs = 5, ts = 14) => new THREE.TorusGeometry(R, r, rs, ts);
const mul = (c, k) => toColor(c).clone().multiplyScalar(k);

// Triangle fan through 3D points (first point is the hub); CCW = front.
function fan(pts) {
  const pos = [], uv = [];
  const ax = pts[1][0] - pts[0][0], ay = pts[1][1] - pts[0][1], az = pts[1][2] - pts[0][2], L = pts[pts.length - 1];
  const bx = L[0] - pts[0][0], by = L[1] - pts[0][1], bz = L[2] - pts[0][2];
  const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const flat = Math.abs(ny) > 0.7 * Math.hypot(nx, ny, nz);
  for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) { pos.push(p[0], p[1], p[2]); if (flat) uv.push(p[0], p[2]); else uv.push(p[0] + p[2], p[1]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); return g;
}
// Scalloped canvas flap hanging from the edge P0 -> P1.
function flap(P0, P1, val) {
  const pts = [P0]; const N = 5;
  for (let j = 0; j <= N; j++) { const a = j / N * Math.PI, t = 0.5 - 0.5 * Math.cos(a); pts.push([lerp(P0[0], P1[0], t), lerp(P0[1], P1[1], t) - val * 0.55 - val * 0.45 * Math.sin(a), lerp(P0[2], P1[2], t)]); }
  pts.push(P1); return fan(pts);
}
// Two-colour gradient along an axis baked into vertex colours.
function gradC(geo, c0, c1, axis = 1, pow = 1) {
  const pos = geo.attributes.position; geo.computeBoundingBox(); const bb = geo.boundingBox;
  const mn = bb.min.getComponent(axis), mx = bb.max.getComponent(axis); const a = toColor(c0), b = toColor(c1);
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const t = Math.pow(Math.min(1, Math.max(0, (pos.getComponent(i, axis) - mn) / Math.max(1e-6, mx - mn))), pow); col[i * 3] = a.r + (b.r - a.r) * t; col[i * 3 + 1] = a.g + (b.g - a.g) * t; col[i * 3 + 2] = a.b + (b.b - a.b) * t; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo;
}
// Sub-rectangle of an atlas region (centre fraction f) – used to map round food art onto rectangular pans.
const inner = (r, f = 0.66) => { const cu = (r.u0 + r.u1) / 2, cv = (r.v0 + r.v1) / 2, hu = (r.u1 - r.u0) / 2 * f, hv = (r.v1 - r.v0) / 2 * f; return { u0: cu - hu, u1: cu + hu, v0: cv - hv, v1: cv + hv }; };

class Kit {
  constructor(batcher, matrix) { this.b = batcher; this.m = matrix ? matrix.clone() : new THREE.Matrix4(); }
  add(material, geo, local, color) { this.b.add(material, geo, local ? this.m.clone().multiply(local) : this.m, color); return this; }
  at(local) { return new Kit(this.b, this.m.clone().multiply(local)); }
  p(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }
  yaw() { const e = this.m.elements; return Math.atan2(e[8], e[10]); }
}

// ---- atlas painters ------------------------------------------------------------------------------------------------
function paintMenu(ctx, w, h, { title, items, bg = '#f6efdc', fg = '#3a2a20', accent = '#c8281e', chalk = false, note = '' }) {
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  const rng = new RNG(title.length * 31 + items.length * 7 + 3);
  if (chalk) {
    for (let i = 0; i < 40; i++) { ctx.strokeStyle = `rgba(255,255,255,${rng.range(0.02, 0.07)})`; ctx.lineWidth = rng.range(4, 18); ctx.beginPath(); const y = rng.range(0, h); ctx.moveTo(rng.range(-20, w * 0.4), y); ctx.lineTo(rng.range(w * 0.6, w + 20), y + rng.range(-12, 12)); ctx.stroke(); }
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(120,90,50,0.16)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent; ctx.lineWidth = Math.max(2, w * 0.014); ctx.strokeRect(w * 0.03, w * 0.03, w * 0.94, h - w * 0.06);
  }
  ctx.textBaseline = 'middle';
  const th = h * 0.17; ctx.font = `700 ${th * 0.7}px ${FONT.kai}`; ctx.textAlign = 'center'; ctx.fillStyle = accent; ctx.fillText(title, w / 2, th * 0.64, w * 0.86);
  ctx.strokeStyle = accent; ctx.lineWidth = Math.max(1.5, h * 0.008); ctx.beginPath(); ctx.moveTo(w * 0.1, th * 1.1); ctx.quadraticCurveTo(w * 0.5, th * 1.16, w * 0.9, th * 1.08); ctx.stroke();
  const foot = note ? h * 0.1 : h * 0.03; const n = items.length; const rowH = (h - th * 1.22 - foot) / n; const fs = Math.min(rowH * 0.74, w * 0.135);
  items.forEach(([name, price], i) => {
    const y = th * 1.22 + rowH * (i + 0.5);
    ctx.font = `700 ${fs}px ${FONT.kai}`; ctx.textAlign = 'left'; ctx.fillStyle = fg; ctx.fillText(name, w * 0.09, y, w * 0.6);
    ctx.textAlign = 'right'; ctx.fillStyle = accent; ctx.fillText(String(price), w * 0.92, y, w * 0.24);
  });
  if (note) { ctx.font = `700 ${foot * 0.62}px ${FONT.kai}`; ctx.textAlign = 'center'; ctx.fillStyle = fg; ctx.fillText(note, w / 2, h - foot * 0.62, w * 0.86); }
}

function paintCard(ctx, w, h, { name, price, bg = '#fff06a', fg = '#d01818' }) {
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, w - 2, h - 2);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (price) {
    ctx.font = `700 ${h * 0.36}px ${FONT.kai}`; ctx.fillStyle = '#1e1e1e'; ctx.fillText(name, w / 2, h * 0.28, w * 0.9);
    ctx.font = `900 ${h * 0.42}px ${FONT.sans}`; ctx.fillStyle = fg; ctx.fillText(price, w / 2, h * 0.71, w * 0.9);
  } else { ctx.font = `700 ${h * 0.56}px ${FONT.kai}`; ctx.fillStyle = fg; ctx.fillText(name, w / 2, h * 0.52, w * 0.9); }
}

const FOOD = {
  pancake: { base: '#dba648', rim: '#a8691f', specks: [['#4f8a2c', 30, 3], ['#8a4a14', 26, 5], ['#f2d27e', 18, 6]] },
  eggpancake: { base: '#f4d458', rim: '#b9792a', specks: [['#fff6d0', 9, 13], ['#4f8a2c', 24, 3], ['#c98a2a', 12, 5]] },
  wheelcake: { base: '#dc9e3c', rim: '#96561a', specks: [['#f2c466', 7, 9], ['#a8641e', 9, 6]] },
  batter: { base: '#f6de92', rim: '#d9b45a', specks: [['#fff2be', 10, 5], ['#e0bf6a', 8, 4]] },
  douhua: { base: '#fcf7e8', rim: '#e4d9bc', specks: [['#ffffff', 7, 14], ['#ebe0c6', 7, 10]] },
  pearls: { base: '#2a180e', rim: '#120a05', specks: [['#4e2e18', 80, 5], ['#9a7048', 40, 1.5]] },
  redbean: { base: '#6e2428', rim: '#3e1216', specks: [['#8e3a3c', 70, 4], ['#b86868', 26, 1.4]] },
  peanut: { base: '#d8b27a', rim: '#a8824e', specks: [['#ecd09c', 60, 5], ['#b58c58', 34, 4]] },
  mung: { base: '#93a04c', rim: '#5e6a2c', specks: [['#afbd6c', 70, 3.5], ['#6e7a38', 34, 3]] },
  taro: { base: '#b79ac8', rim: '#8a6aa0', specks: [['#d4bce0', 22, 8], ['#f0a040', 12, 7], ['#f2da72', 12, 7]] },
  jelly: { base: '#1c1716', rim: '#0b0909', specks: [['#3c3432', 22, 8], ['#746a66', 12, 1.8]] },
  broth: { base: '#ead9a8', rim: '#c6b07a', specks: [['#f8efd2', 12, 11], ['#5a9a3a', 26, 2.5], ['#f2da92', 18, 3]] },
  braise: { base: '#4c2a18', rim: '#28140a', specks: [['#6e4226', 20, 10], ['#946234', 12, 4]] },
  scallion: { base: '#5e9c3c', rim: '#3a6e28', specks: [['#90cc62', 80, 3.5], ['#eaf2d2', 44, 3], ['#3a7a2c', 44, 3]] },
  syrup: { base: '#7c4618', rim: '#48240a', specks: [['#aa6a2c', 8, 12], ['#d6a664', 5, 3]] },
  chili: { base: '#c62a1c', rim: '#7e140c', specks: [['#e8543c', 50, 3], ['#f2c84a', 30, 1.6]] },
  pickle: { base: '#b9a83a', rim: '#7e7222', specks: [['#d8cc66', 50, 3.5], ['#8a7c28', 30, 3]] },
  greens: { base: '#4f9440', rim: '#2e6a2a', specks: [['#84c85c', 40, 7], ['#2f6e2c', 30, 6], ['#b6e088', 16, 4]] },
  noodle: { base: '#ecd07a', rim: '#c9a850', specks: [['#f8e6a4', 10, 6]] },
  orangecut: { base: '#f6a22c', rim: '#f08a1c', specks: [['#ffd070', 16, 5]] },
};
function paintFood(ctx, w, h, kind) {
  const R = Math.min(w, h) / 2, cx = w / 2, cy = h / 2; const rng = new RNG(kind.length * 977 + kind.charCodeAt(0) * 13);
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
  if (kind === 'watermelon' || kind === 'dragonfruit' || kind === 'papaya' || kind === 'guavacut') {
    const stops = { watermelon: [[0, '#f0403c'], [0.72, '#e8322e'], [0.84, '#f6b0a0'], [0.9, '#eef2d8'], [0.94, '#5ea83c'], [1, '#1e5a28']],
      dragonfruit: [[0, '#fbfbf6'], [0.84, '#f4f2ea'], [0.9, '#e8408a'], [1, '#c81e66']],
      papaya: [[0, '#3a2a1c'], [0.3, '#4a3420'], [0.36, '#f08a2c'], [0.9, '#f6a23c'], [0.96, '#f2c860'], [1, '#6ea83c']],
      guavacut: [[0, '#fbeee4'], [0.5, '#f6d6cc'], [0.86, '#f0f4d2'], [1, '#9cc45a']] }[kind];
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R); for (const [t, c] of stops) g.addColorStop(t, c); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const seeds = kind === 'watermelon' ? 26 : kind === 'dragonfruit' ? 150 : kind === 'papaya' ? 30 : 40;
    for (let i = 0; i < seeds; i++) {
      const a = rng.range(0, TAU); let rr = kind === 'watermelon' ? rng.range(0.3, 0.68) : kind === 'papaya' ? rng.range(0, 0.28) : rng.range(0, 0.8);
      const x = cx + Math.cos(a) * rr * R, y = cy + Math.sin(a) * rr * R; const s = kind === 'dragonfruit' ? R * 0.016 : R * 0.035;
      ctx.fillStyle = kind === 'guavacut' ? '#e8c8a0' : '#1a1210'; ctx.beginPath(); ctx.ellipse(x, y, s, s * 1.7, a + Math.PI / 2, 0, TAU); ctx.fill();
    }
  } else {
    const f = FOOD[kind] || FOOD.batter;
    const g = ctx.createRadialGradient(cx - R * 0.15, cy - R * 0.15, R * 0.1, cx, cy, R); g.addColorStop(0, f.base); g.addColorStop(0.72, f.base); g.addColorStop(1, f.rim); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (const [c, n, s] of f.specks) for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), rr = Math.sqrt(rng.next()) * 0.96; const x = cx + Math.cos(a) * rr * R, y = cy + Math.sin(a) * rr * R; const sz = s * R / 56 * rng.range(0.6, 1.3);
      ctx.globalAlpha = rng.range(0.55, 1); ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, sz, sz * rng.range(0.6, 1), rng.range(0, 3), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (kind === 'noodle') {   // coiled strands
      ctx.lineCap = 'round';
      for (let i = 0; i < 26; i++) { const a = rng.range(0, TAU), rr = rng.range(0.12, 0.9) * R; ctx.strokeStyle = i % 3 ? 'rgba(250,236,170,0.9)' : 'rgba(176,140,60,0.55)'; ctx.lineWidth = R * 0.06; ctx.beginPath(); ctx.arc(cx + rng.range(-0.1, 0.1) * R, cy + rng.range(-0.1, 0.1) * R, rr, a, a + rng.range(1.2, 3.4)); ctx.stroke(); }
    }
    if (kind === 'pancake' || kind === 'eggpancake' || kind === 'wheelcake') {   // toasted swirl
      ctx.strokeStyle = 'rgba(140,72,20,0.35)'; ctx.lineWidth = R * 0.09; ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) { const a = rng.range(0, TAU), rr = rng.range(0.25, 0.8) * R; ctx.beginPath(); ctx.arc(cx, cy, rr, a, a + rng.range(0.5, 1.4)); ctx.stroke(); }
    }
  }
  // painterly highlight + soft rim shadow
  const hl = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, 0, cx - R * 0.35, cy - R * 0.4, R * 0.7); hl.addColorStop(0, 'rgba(255,255,255,0.28)'); hl.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = hl; ctx.fillRect(0, 0, w, h);
  const sh = ctx.createRadialGradient(cx, cy, R * 0.75, cx, cy, R); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.22)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// Row of hanging acrylic menu strips (麵店價目牌): transparent gaps, so place with the alpha-cut material.
function paintStrips(ctx, w, h, items) {
  const n = items.length, cw = w / n;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  items.forEach(([name, price], i) => {
    const x = i * cw + cw * 0.08, sw = cw * 0.84; const red = i % 2 === 0;
    ctx.fillStyle = red ? '#c8281e' : '#fbf6e6'; ctx.fillRect(x, 0, sw, h);
    ctx.strokeStyle = red ? '#f2c230' : '#c8281e'; ctx.lineWidth = Math.max(1.5, sw * 0.05); ctx.strokeRect(x + sw * 0.06, sw * 0.06, sw * 0.88, h - sw * 0.12);
    const chars = [...name]; const top = h * 0.07, bot = h * 0.74; const cell = Math.min((bot - top) / chars.length, sw * 0.8); const fs = cell * 0.92;
    ctx.font = `900 ${fs}px ${FONT.sans}`; ctx.fillStyle = red ? '#fff8e6' : '#b3261c';
    const y0 = top + ((bot - top) - cell * chars.length) / 2; chars.forEach((ch, j) => ctx.fillText(ch, x + sw / 2, y0 + cell * (j + 0.5)));
    ctx.font = `900 ${sw * 0.5}px ${FONT.sans}`; ctx.fillStyle = red ? '#f2c230' : '#1e1e1e'; ctx.fillText(String(price), x + sw / 2, h * 0.86, sw * 0.8);
  });
}
function paintBoxPrint(ctx, w, h, text, ink = '#2f6a3a') {
  ctx.fillStyle = '#b98f58'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2, h * 0.04); ctx.strokeRect(w * 0.06, h * 0.12, w * 0.88, h * 0.76);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink; ctx.font = `900 ${h * 0.44}px ${FONT.sans}`; ctx.fillText(text, w / 2, h * 0.52, w * 0.8);
}
function paintNewspaper(ctx, w, h, title) {
  ctx.fillStyle = '#e9e4d6'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#b3261c'; ctx.fillRect(w * 0.05, h * 0.06, w * 0.34, h * 0.2);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.font = `900 ${h * 0.15}px ${FONT.serif}`; ctx.fillText(title, w * 0.22, h * 0.165, w * 0.3);
  ctx.fillStyle = '#2a2a2a'; ctx.fillRect(w * 0.43, h * 0.08, w * 0.52, h * 0.05); ctx.fillRect(w * 0.43, h * 0.17, w * 0.4, h * 0.035);
  ctx.fillStyle = '#8fa4b0'; ctx.fillRect(w * 0.05, h * 0.32, w * 0.42, h * 0.3);
  ctx.fillStyle = 'rgba(40,40,40,0.55)';
  for (let i = 0; i < 9; i++) { ctx.fillRect(w * 0.52, h * (0.33 + i * 0.07), w * (0.3 + ((i * 37) % 13) / 100), h * 0.022); }
  for (let i = 0; i < 4; i++) { ctx.fillRect(w * 0.05, h * (0.68 + i * 0.07), w * (0.3 + ((i * 53) % 12) / 100), h * 0.022); }
}
function paintBags(ctx, w, h) {    // bundle of red-striped plastic bags
  ctx.fillStyle = '#f6f0ea'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { ctx.fillStyle = i % 2 ? 'rgba(214,40,40,0.85)' : 'rgba(214,40,40,0.0)'; ctx.fillRect(i * w / 9, 0, w / 9, h); }
  const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(0,0,0,0.18)'); g.addColorStop(0.3, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0.2)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

// =====================================================================================================================
export function createStalls(mat, atlas) {
  const R = {};
  const reg = (key, make) => (R[key] ??= make());
  const sign = (key, w, h, spec, ppm = 300) => reg('s:' + key, () => ({ r: addSign(atlas, w, h, spec, ppm), w, h }));
  const art = (key, w, h, ppm, draw, text = '') => reg('a:' + key, () => ({ r: atlas.add(w * ppm, h * ppm, draw, text), w, h }));
  const menu = (key, w, h, o, ppm = 440) => art('m:' + key, w, h, ppm, (c, W, H) => paintMenu(c, W, H, o), o.title + o.items.map(i => i[0] + i[1]).join('') + (o.note || ''));
  const card = (name, price = '', bg) => art('c:' + name + price + (bg || ''), 0.13, 0.09, 640, (c, W, H) => paintCard(c, W, H, { name, price, bg }), name + price);
  const food = kind => art('f:' + kind, 0.2, 0.2, 560, (c, W, H) => paintFood(c, W, H, kind));
  // cut:true = free-standing card (plain paper back); alpha:true = alpha-tested, double-sided (art with transparent gaps)
  const place = (k, a, x, y, z, { ry = 0, rx = 0, rz = 0, lit = false, cut = false, alpha = false, s = 1, back = PAPER } = {}) => {
    const kk = k.at(M(x, y, z, ry, rx, rz));
    kk.add(lit ? atlas.lit(a.r) : alpha ? atlas.cut(a.r) : atlas.matte(a.r), atlas.quad(a.r, a.w * s, a.h * s));
    if (cut && !alpha) kk.add(mat.matte, quad(a.w * s, a.h * s), M(0, 0, -0.002, Math.PI), back);
  };
  const foodDisc = (k, kind, r, x, y, z, seg = 12) => { const f = food(kind); k.add(atlas.matte(f.r), setQuadUV(disc(r, seg), f.r), M(x, y, z)); };
  const foodRect = (k, kind, w, d, x, y, z) => { const f = food(kind); k.add(atlas.matte(f.r), setQuadUV(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), inner(f.r)), M(x, y, z)); };

  // ---- shared parts ------------------------------------------------------------------------------------------------
  function bulb(k, x, y, z, drop = 0.25, lights = null, hdr = WARM) {
    if (drop > 0.01) k.add(mat.matte, box(0.008, drop, 0.008, 0), M(x, y - drop / 2, z), 0x111111);
    k.add(mat.plastic, cyl(0.02, 0.016, 0.04, 6), M(x, y - drop - 0.02, z), 0x1a1a1a);
    k.add(mat.glow, sph(0.036, 7, 5), M(x, y - drop - 0.07, z), hdr);
    if (lights) lights.push({ pos: k.p(x, y - drop - 0.09, z), color: LIGHT_WARM, intensity: 9, distance: 6 });
  }
  function lightbox(k, a, x, y, z, { depth = 0.1, ry = 0, both = true, frame = 0x2a2d30 } = {}) {
    const kk = k.at(M(x, y, z, ry));
    kk.add(mat.metal, box(a.w + 0.03, a.h + 0.03, depth, 0), null, frame);
    kk.add(atlas.lit(a.r), atlas.quad(a.r, a.w, a.h), M(0, 0, depth / 2 + 0.003));
    if (both) kk.add(atlas.lit(a.r), atlas.quad(a.r, a.w, a.h), M(0, 0, -depth / 2 - 0.003, Math.PI));
  }
  function wheel(k, x, y, z, r, w = 0.05, seg = 12, axisZ = false) {
    const rot = g => (axisZ ? g.rotateX(Math.PI / 2) : g.rotateZ(Math.PI / 2));
    k.add(mat.rubber, rot(cyl(r, r, w, seg)), M(x, y, z), 0x1b1c1e);
    if (r >= 0.07) k.add(mat.metal, rot(cyl(r * 0.66, r * 0.66, w * 1.08, r < 0.1 ? 6 : seg)), M(x, y, z), 0xb4babd);
    if (r >= 0.1) k.add(mat.metal, rot(cyl(r * 0.2, r * 0.2, w * 1.5, 6)), M(x, y, z), 0x5a5f63);
  }
  function caster(k, x, z, top = 0.14) {
    wheel(k, x, 0.055, z, 0.055, 0.03, 8);
    k.add(mat.steel, box(0.045, top - 0.05, 0.06, 0), M(x, 0.05 + (top - 0.05) / 2, z), STEEL_D);
  }
  function spokeWheel(k, x, y, z, r) {   // bicycle-style wheel, axis along Z
    k.add(mat.rubber, torus(r, 0.024, 5, 20), M(x, y, z), 0x1b1c1e);
    k.add(mat.steel, cyl(0.035, 0.035, 0.08, 6).rotateX(Math.PI / 2), M(x, y, z), STEEL_D);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI; k.add(mat.steel, bar([x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x - Math.cos(a) * r, y - Math.sin(a) * r, z], 0.008), null, STEEL); }
  }
  function canopy(k, { w, zB, zF, yB, yF, c1, c2 = 0xf0ece0, n = 9, val = 0.2, postX = 0, postZ = [], y0 = 0.9, frame = STEEL_D }) {
    const x0 = -w / 2, sw = w / n;
    for (let i = 0; i < n; i++) {
      const xa = x0 + i * sw, xb = xa + sw, c = i % 2 ? c2 : c1;
      k.add(mat.cloth, fan([[xa, yB, zB], [xa, yF, zF], [xb, yF, zF], [xb, yB, zB]]), null, c);
      k.add(mat.cloth, flap([xa, yF, zF], [xb, yF, zF], val), null, c);
    }
    const m = 3;
    for (const sx of [-1, 1]) for (let j = 0; j < m; j++) {
      const t0 = j / m, t1 = (j + 1) / m; const P0 = [sx * w / 2, lerp(yB, yF, t0), lerp(zB, zF, t0)], P1 = [sx * w / 2, lerp(yB, yF, t1), lerp(zB, zF, t1)];
      k.add(mat.cloth, sx > 0 ? flap(P1, P0, val * 0.8) : flap(P0, P1, val * 0.8), null, sx > 0 ? ((n - 1) % 2 ? c2 : c1) : c1);
    }
    k.add(mat.metal, bar([-w / 2, yF - 0.014, zF - 0.012], [w / 2, yF - 0.014, zF - 0.012], 0.022, 0.022, 0), null, frame);
    k.add(mat.metal, bar([-w / 2, yB - 0.014, zB + 0.012], [w / 2, yB - 0.014, zB + 0.012], 0.022, 0.022, 0), null, frame);
    for (const sx of [-1, 1]) k.add(mat.metal, bar([sx * (w / 2 - 0.012), yB - 0.014, zB], [sx * (w / 2 - 0.012), yF - 0.014, zF], 0.022, 0.022, 0), null, frame);
    if (postX) for (const sx of [-1, 1]) for (const z of postZ) { const t = (z - zB) / (zF - zB); k.add(mat.metal, bar([sx * postX, y0, z], [sx * postX, lerp(yB, yF, t) - 0.02, z], 0.026, 0.026, 0), null, frame); }
  }
  function parasol(k, { x = 0, z = 0, h = 2.35, r = 1.25, colors = [0xc8281e, 0xf2c230, 0x1f5fae, 0xf0ece0, 0x1f8a5a, 0xf2c230, 0xc8281e, 0xf0ece0], tilt = 0, tiltDir = 0, base = true, drop = 0.3, panels = 8 } = {}) {
    if (base) k.add(mat.matte, gradY(cylB(0.24, 0.27, 0.11, 10), 0.7, 1), M(x, 0, z), 0x8b8d88);
    const kk = k.at(M(x, 0, z, tiltDir, tilt));
    kk.add(mat.metal, cylB(0.019, 0.019, h + 0.05, 6), null, STEEL);
    const rim = h - drop;
    for (let i = 0; i < panels; i++) {
      const a0 = i / panels * TAU, a1 = (i + 1) / panels * TAU, c = colors[i % colors.length];
      const P0 = [Math.sin(a0) * r, rim, Math.cos(a0) * r], P1 = [Math.sin(a1) * r, rim, Math.cos(a1) * r];
      kk.add(mat.cloth, fan([[0, h, 0], P0, P1]), null, c);
      kk.add(mat.cloth, fan([P0, [P0[0], rim - 0.1, P0[2]], [P1[0], rim - 0.1, P1[2]], P1]), null, mul(c, 0.92));
      kk.add(mat.metal, bar([0, h - 0.02, 0], [P0[0] * 0.98, rim - 0.014, P0[2] * 0.98], 0.012, 0.012, 0), null, STEEL_D);
    }
    kk.add(mat.metal, cyl(0.03, 0.03, 0.05, 6), M(0, h + 0.02, 0), STEEL_D);
    return kk;
  }
  function guard(k, x0, x1, T, zF, { h = 0.34, sides = true, zBack = -0.05, top = false } = {}) {
    const w = x1 - x0, cx = (x0 + x1) / 2, G = 0xcfe8e4;
    k.add(mat.glass, box(w, h, 0.006, 0), M(cx, T + h / 2, zF), G);
    k.add(mat.steel, box(w + 0.02, 0.015, 0.02, 0), M(cx, T + h + 0.0075, zF), STEEL);
    for (const x of [x0, x1]) {
      k.add(mat.steel, box(0.015, h, 0.02, 0), M(x, T + h / 2, zF), STEEL);
      if (sides) k.add(mat.glass, box(0.006, h, zF - zBack, 0), M(x, T + h / 2, (zF + zBack) / 2), G);
    }
    if (top) k.add(mat.glass, box(w, 0.006, zF - zBack, 0), M(cx, T + h + 0.003, (zF + zBack) / 2), G);
  }
  function bowl(k, x, y, z, r, { color = 0xf4f2ea, fill = null, rim = null } = {}) {
    const hh = r * 0.62;
    k.add(fill ? mat.paint : mat.skinless, gradY(cyl(r, r * 0.5, hh, 8, 0, true), 0.8, 1), M(x, y + hh / 2, z), color);
    if (rim) k.add(mat.paint, cyl(r + 0.002, r + 0.002, 0.008, 8, 0, true), M(x, y + hh - 0.004, z), rim);
    if (fill) foodDisc(k, fill, r * 0.94, x, y + hh * 0.88, z, 8); else k.add(mat.paint, disc(r * 0.5, 8), M(x, y + 0.003, z), mul(color, 0.85));
  }
  function tub(k, x, y, z, r, h, fill, seg = 8) {    // steel pot/tub with its contents visible at the top
    k.add(mat.steel, gradY(cyl(r, r * 0.92, h, seg, 0, true), 0.75, 1), M(x, y + h / 2, z), STEEL);
    if (fill) foodDisc(k, fill, r * 0.97, x, y + h - 0.012, z, seg);
  }
  function ladle(k, x, y, z, ry = 0, len = 0.3) {
    const kk = k.at(M(x, y, z, ry));
    kk.add(mat.steel, bar([0, 0, 0], [len * 0.55, len * 0.8, 0], 0.01, 0.006, 0), null, STEEL);
  }
  function stackBowls(k, x, y, z, n = 6, r = 0.075, color = 0xf4f2ea, rim = 0x2a5fa8) {
    for (let i = 0; i < n; i++) k.add(mat.paint, gradY(cyl(r, r * 0.5, r * 0.6, 8, 0, true), 0.8, 1), M(x, y + r * 0.3 + i * 0.016, z), color);
    k.add(mat.paint, cyl(r + 0.002, r + 0.002, 0.008, 8, 0, true), M(x, y + r * 0.6 + (n - 1) * 0.016 - 0.004, z), rim);
    k.add(mat.paint, disc(r * 0.9, 8), M(x, y + r * 0.42 + (n - 1) * 0.016, z), mul(color, 0.9));
  }
  function paperBags(k, x, y, z, ry = 0) { k.add(mat.matte, gradY(box(0.15, 0.06, 0.22, 0), 0.8, 1), M(x, y + 0.03, z, ry), 0xe6d8b8); }
  function bottle(k, x, y, z, color, cap = 0xc8281e, h = 0.16, r = 0.028) {
    k.add(mat.paint, gradY(cyl(r, r, h * 0.72, 6), 0.8, 1), M(x, y + h * 0.36, z), color);
    k.add(mat.paint, cyl(r * 0.35, r * 0.95, h * 0.2, 6, 0, true), M(x, y + h * 0.82, z), color);
    k.add(mat.plastic, cyl(r * 0.42, r * 0.42, h * 0.1, 6), M(x, y + h * 0.95, z), cap);
  }

  // ---- seating & clutter ----------------------------------------------------------------------------------------------
  // kind: 'plastic' (45 cm) | 'low' (27 cm) | 'steel' (tall round bar stool)
  function addStool(batcher, matrix, { kind = 'plastic', color = 0xc8281e } = {}) {
    const k = new Kit(batcher, matrix);
    if (kind === 'steel') {
      const h = 0.62;
      k.add(mat.paint, gradY(cyl(0.155, 0.15, 0.05, 12), 0.8, 1), M(0, h - 0.025, 0), color);
      k.add(mat.steel, cyl(0.15, 0.15, 0.012, 12, 0, true), M(0, h - 0.056, 0), STEEL);
      for (let i = 0; i < 4; i++) {
        const a = i * TAU / 4 + TAU / 8, a1 = a + TAU / 4, c = Math.cos(a), s = Math.sin(a);
        k.add(mat.steel, bar([c * 0.11, h - 0.06, s * 0.11], [c * 0.18, 0, s * 0.18], 0.018, 0.018, 0), null, STEEL);
        k.add(mat.steel, bar([c * 0.157, 0.2, s * 0.157], [Math.cos(a1) * 0.157, 0.2, Math.sin(a1) * 0.157], 0.013, 0.013, 0), null, STEEL);
      }
      return;
    }
    const h = kind === 'low' ? 0.27 : 0.45, rt = 0.142, rb = kind === 'low' ? 0.17 : 0.19;
    k.add(mat.plastic, gradY(cyl(rt + 0.012, rt + 0.004, 0.03, 10), 0.85, 1), M(0, h - 0.015, 0), color);
    k.add(mat.plastic, disc(0.034, 8), M(0, h + 0.001, 0), mul(color, 0.55));
    k.add(mat.plastic, cyl(rt, rt + 0.01, 0.06, 10, 0, true), M(0, h - 0.06, 0), mul(color, 0.9));
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + TAU / 8, a1 = a + TAU / 4, c = Math.cos(a), s = Math.sin(a), ym = h * 0.42, rm = lerp(rb, rt, ym / h);
      k.add(mat.plastic, gradY(bar([c * rt, h - 0.03, s * rt], [c * rb, 0, s * rb], 0.04, 0.04, 0), 0.7, 1), null, color);
      k.add(mat.plastic, bar([c * rm, ym, s * rm], [Math.cos(a1) * rm, ym, Math.sin(a1) * rm], 0.03, 0.012, 0), null, mul(color, 0.85));
    }
  }

  // Square folding table (steel legs, laminate top). set:true lays it for a meal.
  function addFoldingTable(batcher, matrix, { size = 0.8, set = false, top = 0xe6e0cf, seed = 1 } = {}) {
    const k = new Kit(batcher, matrix); const h = 0.74, s = size, rng = new RNG(seed * 13 + 1);
    k.add(mat.paint, gradY(box(s, 0.024, s, 0), 0.9, 1), M(0, h - 0.012, 0), top);
    k.add(mat.steel, box(s + 0.014, 0.016, s + 0.014, 0), M(0, h - 0.02, 0), STEEL_D);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) k.add(mat.steel, bar([sx * (s / 2 - 0.06), h - 0.03, sz * (s / 2 - 0.06)], [sx * (s / 2 - 0.03), 0, sz * (s / 2 - 0.03)], 0.024, 0.024, 0), null, STEEL);
      k.add(mat.steel, bar([sx * (s / 2 - 0.045), 0.32, -(s / 2 - 0.045)], [sx * (s / 2 - 0.045), 0.32, s / 2 - 0.045], 0.018, 0.018, 0), null, STEEL_D);
    }
    if (!set) return;
    const T = h;
    bowl(k, -0.16, T, 0.2, 0.085, { fill: 'broth', rim: 0x2a5fa8 });
    bowl(k, 0.2, T, -0.14, 0.085, { fill: rng.chance(0.5) ? 'douhua' : 'broth', rim: 0xc8281e });
    k.add(mat.paint, cyl(0.09, 0.06, 0.018, 8, 0, true), M(0.18, T + 0.009, 0.2), 0xf4f2ea); foodDisc(k, 'greens', 0.088, 0.18, T + 0.0185, 0.2, 8);
    k.add(mat.steel, gradY(cyl(0.038, 0.034, 0.11, 8, 0, true), 0.75, 1), M(-0.05, T + 0.055, -0.05), STEEL);
    for (let i = 0; i < 3; i++) k.add(mat.wood, bar([-0.05 + i * 0.012 - 0.012, T + 0.01, -0.05], [-0.05 + (i - 1) * 0.03, T + 0.24, -0.05 + (i - 1) * 0.015], 0.006, 0.006, 0), null, 0xd8b888);
    bottle(k, -0.14, T, -0.08, 0x2a1408, 0xc8281e, 0.15, 0.024);
    k.add(mat.paint, cyl(0.03, 0.03, 0.07, 6), M(-0.1, T + 0.035, -0.16), 0xb8281c);
    k.add(mat.matte, box(0.13, 0.07, 0.11, 0), M(0.03, T + 0.035, -0.22, 0.3), 0x6aa8c8); k.add(mat.matte, cone(0.03, 0.05, 4), M(0.03, T + 0.09, -0.22), 0xffffff);
  }

  // Plastic produce crate (52×36×30 cm). fill: null | 'greens' | 'oranges'
  function addCrate(batcher, matrix, { color = 0x1f5fae, stack = 1, fill = null, seed = 1 } = {}) {
    const k = new Kit(batcher, matrix); const w = 0.52, d = 0.36, h = 0.3, t = 0.02, rng = new RNG(seed * 31 + 7);
    let kk = k;
    for (let s = 0; s < stack; s++) {
      kk = k.at(M(s ? rng.range(-0.015, 0.015) : 0, s * (h + 0.004), s ? rng.range(-0.015, 0.015) : 0, s ? rng.range(-0.06, 0.06) : 0));
      const dark = mul(color, 0.3);
      kk.add(mat.plastic, box(w - 0.01, t, d - 0.01, 0), M(0, t / 2 + 0.01, 0), mul(color, 0.7));
      for (const sz of [-1, 1]) {
        kk.add(mat.plastic, gradY(box(w, h, t, 0), 0.72, 1), M(0, h / 2, sz * (d / 2 - t / 2)), color);
        for (const y of [0.1, 0.2]) kk.add(mat.plastic, quad(w * 0.8, 0.045), M(0, y, sz * (d / 2 + 0.002), sz > 0 ? 0 : Math.PI), dark);
      }
      for (const sx of [-1, 1]) {
        kk.add(mat.plastic, gradY(box(t, h, d - t * 2, 0), 0.72, 1), M(sx * (w / 2 - t / 2), h / 2, 0), color);
        kk.add(mat.plastic, quad(d * 0.45, 0.045), M(sx * (w / 2 + 0.002), 0.2, 0, sx * Math.PI / 2), dark);
      }
    }
    if (fill === 'greens') { foodRect(kk, 'greens', w - 0.05, d - 0.05, 0, h - 0.05, 0); for (let i = 0; i < 4; i++) kk.add(mat.matte, gradC(sph(0.085, 6, 4), 0x3a7a30, 0x9cd070), M(-0.13 + (i % 2) * 0.26, h - 0.04, -0.08 + (i >> 1) * 0.16, i, 0, 0, 1, 0.7, 1)); }
    else if (fill === 'oranges') { for (let i = 0; i < 11; i++) kk.add(mat.matte, gradC(sph(0.042, 6, 3), 0xd8701a, 0xf6a02c), M(-0.19 + (i % 4) * 0.125 + (i > 7 ? 0.06 : 0), h - 0.06 + (i > 7 ? 0.06 : 0), -0.11 + ((i >> 2) % 2) * 0.2 - (i > 7 ? -0.1 : 0))); }
    else kk.add(mat.plastic, floorQuad(w - 0.05, d - 0.05, 0), M(0, t + 0.012, 0), mul(color, 0.5));
  }

  const BOXPRINTS = ['愛文芒果', '高山高麗菜', '鮮雞蛋', '台灣香蕉'];
  function addCardboardBoxes(batcher, matrix, { n = 3, seed = 1, print = true } = {}) {
    const k = new Kit(batcher, matrix); const rng = new RNG(seed * 7 + 3); let y = 0, pw = 0.54, pd = 0.4;
    for (let i = 0; i < n; i++) {
      const w = Math.min(pw, rng.range(0.38, 0.54)), d = Math.min(pd, rng.range(0.3, 0.4)), h = rng.range(0.22, 0.32);
      const kk = k.at(M(i ? rng.range(-0.03, 0.03) : 0, y, i ? rng.range(-0.03, 0.03) : 0, rng.range(-0.22, 0.22)));
      kk.add(mat.matte, gradY(box(w, h, d, 0), 0.76, 1), M(0, h / 2, 0), mul(KRAFT, rng.range(0.86, 1.08)));
      kk.add(mat.matte, floorQuad(w, 0.05, 0), M(0, h + 0.002, 0), 0xd9c9a2);
      if (print) { const t = rng.pick(BOXPRINTS); const a = art('bp:' + t, 0.3, 0.11, 320, (c, W, H) => paintBoxPrint(c, W, H, t, rng.chance(0.5) ? '#2f6a3a' : '#a8321e'), t); place(kk, a, 0, h * 0.52, d / 2 + 0.003); }
      y += h; pw = w; pd = d;
    }
  }

  function addBucket(batcher, matrix, { color = 0xc8281e, water = true } = {}) {
    const k = new Kit(batcher, matrix);
    k.add(mat.skinless, gradY(cyl(0.15, 0.11, 0.26, 10, 0, true), 0.72, 1), M(0, 0.13, 0), color);
    k.add(mat.plastic, disc(0.11, 10), M(0, 0.004, 0), mul(color, 0.55));
    if (water) k.add(mat.paint, disc(0.143, 10), M(0, 0.2, 0), 0x47585c);
    const H = [[-0.152, 0.25, 0], [-0.09, 0.16, 0.13], [0.09, 0.16, 0.13], [0.152, 0.25, 0]];
    for (let i = 0; i < 3; i++) k.add(mat.metal, bar(H[i], H[i + 1], 0.008, 0.008, 0), null, STEEL_D);
  }

  // 20 kg LPG cylinder
  function addGasCylinder(batcher, matrix, { color = 0xa9b6ba } = {}) {
    const k = new Kit(batcher, matrix);
    k.add(mat.metal, cyl(0.14, 0.14, 0.05, 10, 0, true), M(0, 0.025, 0), mul(color, 0.6));
    k.add(mat.paint, gradY(cyl(0.155, 0.155, 0.42, 12, 0, true), 0.65, 1), M(0, 0.25, 0), color);
    k.add(mat.paint, dome(0.155, 12, 3), M(0, 0.46, 0, 0, 0, 0, 1, 0.6, 1), color);
    k.add(mat.skinless, cyl(0.1, 0.1, 0.11, 10, 0, true), M(0, 0.575, 0), mul(color, 0.85));
    k.add(mat.metal, box(0.04, 0.07, 0.04, 0), M(0, 0.575, 0), 0xb89a4a);
    k.add(mat.plastic, cyl(0.035, 0.035, 0.015, 8), M(0, 0.62, 0), 0xc8281e);
    k.add(mat.paint, quad(0.16, 0.09), M(0, 0.3, 0.157), 0xc8281e);
  }

  function addParasol(batcher, matrix, opts = {}) { const k = new Kit(batcher, matrix); parasol(k, opts); }

  // A-frame chalk board, or a wheeled standing lightbox (kind:'lit').
  function addMenuBoard(batcher, matrix, { kind = 'chalk', title = '今日特餐', items = [['滷肉飯', 35], ['貢丸湯', 30], ['燙青菜', 30]], note = '', text = '營業中', sub = 'OPEN', bg = '#c8281e', fg = '#fff8e6' } = {}) {
    const k = new Kit(batcher, matrix);
    if (kind === 'lit') {
      const a = sign('mb:' + text + sub + bg, 0.46, 1.05, { text, sub, bg, fg, accent: '#f2c230', vertical: true });
      k.add(mat.metal, gradY(box(0.5, 0.04, 0.36, 0), 0.8, 1), M(0, 0.07, 0), 0x3a3d40);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(k, sx * 0.2, 0.035, sz * 0.14, 0.035, 0.025, 6);
      k.add(mat.metal, box(0.05, 0.12, 0.05, 0), M(0, 0.15, 0), 0x3a3d40);
      lightbox(k, a, 0, 0.21 + 1.08 / 2, 0, { depth: 0.12 });
      return { lights: [{ pos: k.p(0, 0.8, 0.3), color: [1, 0.6, 0.45], intensity: 4, distance: 4 }] };
    }
    const a = menu('mb:' + title + items.map(i => i.join('')).join(''), 0.44, 0.74, { title, items, note, chalk: true, bg: '#22332c', fg: '#f4f1e4', accent: '#ffd76a' });
    for (const s of [-1, 1]) {
      const kk = k.at(M(0, 0, s * 0.2, s > 0 ? 0 : Math.PI, -0.22));
      kk.add(mat.wood, gradY(box(0.5, 0.86, 0.02), 0.75, 1), M(0, 0.44, 0), 0x9a6a42);
      place(kk, a, 0, 0.47, 0.012);
    }
    return {};
  }

  function addCooler(batcher, matrix, { tape = 0x2a6fb8 } = {}) {
    const k = new Kit(batcher, matrix);
    k.add(mat.matte, gradY(box(0.6, 0.34, 0.42, 0), 0.8, 1), M(0, 0.17, 0), 0xf2f1ec);
    k.add(mat.matte, gradY(box(0.63, 0.07, 0.45, 0), 0.9, 1), M(0.01, 0.375, 0.005, 0.04), 0xf6f5f0);
    k.add(mat.plastic, box(0.635, 0.03, 0.455, 0), M(0.01, 0.37, 0.005, 0.04), tape);
  }

  // Flat hand truck. loaded:true stacks boxes on it.
  function addTrolley(batcher, matrix, { loaded = true, color = 0x2a5fa8, seed = 1 } = {}) {
    const k = new Kit(batcher, matrix);
    k.add(mat.paint, gradY(box(0.9, 0.035, 0.6, 0), 0.8, 1), M(0, 0.155, 0), color);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) wheel(k, sx * 0.36, 0.06, sz * 0.24, 0.06, 0.035, 8, true);
    const H = [[-0.44, 0.17, -0.24], [-0.47, 0.9, -0.24], [-0.47, 0.9, 0.24], [-0.44, 0.17, 0.24]];
    for (let i = 0; i < 3; i++) k.add(mat.steel, bar(H[i], H[i + 1], 0.024, 0.024, 0), null, STEEL);
    if (loaded) addCardboardBoxes(batcher, k.m.clone().multiply(M(0.05, 0.175, 0)), { n: 3, seed });
  }

  // ---- street-food carts ----------------------------------------------------------------------------------------------
  function cartBase(k, { W, D, H = 0.86, panel = STEEL, panelMat = mat.steel, front = null, wheels = 'caster', handle = 1, shelf = true }) {
    const T = H + 0.03, y0 = 0.14;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(mat.steel, boxB(0.04, H - y0, 0.04, 0), M(sx * (W / 2 - 0.02), y0, sz * (D / 2 - 0.02)), STEEL_D);
    k.add(mat.steel, gradY(box(W + 0.05, 0.03, D + 0.05, 0), 0.8, 1), M(0, H + 0.015, 0), STEEL);
    if (shelf) k.add(mat.steel, box(W - 0.04, 0.02, D - 0.04, 0), M(0, 0.27, 0), STEEL_D);
    const ph = H - 0.3, py = 0.29 + ph / 2;
    k.add(panelMat, gradY(box(W - 0.02, ph, 0.016, 0), 0.7, 1), M(0, py, D / 2 - 0.008), panel);
    for (const sx of [-1, 1]) k.add(panelMat, gradY(box(0.016, ph, D - 0.02, 0), 0.7, 1), M(sx * (W / 2 - 0.008), py, 0), panel);
    if (front) place(k, front, 0, py, D / 2 + 0.003);
    if (wheels === 'caster') { for (const sx of [-1, 1]) for (const sz of [-1, 1]) caster(k, sx * (W / 2 - 0.08), sz * (D / 2 - 0.07), y0); }
    else for (const sz of [-1, 1]) { wheel(k, -handle * (W / 2 - 0.34), 0.2, sz * (D / 2 + 0.03), 0.2, 0.04, 18, true); caster(k, handle * (W / 2 - 0.08), sz * (D / 2 - 0.07), y0); }
    if (handle) {
      const hx = handle * W / 2, Hh = [[hx, H - 0.08, -(D / 2 - 0.1)], [hx + handle * 0.2, H - 0.02, -(D / 2 - 0.1)], [hx + handle * 0.2, H - 0.02, D / 2 - 0.1], [hx, H - 0.08, D / 2 - 0.1]];
      for (let i = 0; i < 3; i++) k.add(mat.steel, bar(Hh[i], Hh[i + 1], 0.022, 0.022, 0), null, STEEL);
    }
    return T;
  }
  function hangMenu(k, a, x, y, z, top) {
    place(k, a, x, y, z, { cut: true });
    for (const sx of [-1, 1]) k.add(mat.matte, box(0.006, Math.max(0.02, top - (y + a.h / 2)), 0.006, 0), M(x + sx * a.w * 0.4, (top + y + a.h / 2) / 2, z), 0x222222);
  }
  const cards = (k, list, y, z, x0, dx) => list.forEach(([n, p], i) => place(k, card(n, p, i % 2 ? '#ffd0dc' : '#fff06a'), x0 + i * dx, y, z, { cut: true }));

  function cartWheelcake(k, info) {
    const W = 1.7, D = 0.76, zF = D / 2 + 0.42, zB = -D / 2 - 0.28, yB = 2.24, yF = 2.04; const roofY = z => lerp(yB, yF, (z - zB) / (zF - zB));
    const T = cartBase(k, { W, D, panel: 0xb8281c, panelMat: mat.paint, wheels: 'cart', front: sign('wc-front', 1.3, 0.38, { text: '現烤車輪餅', bg: '#f6e7b8', fg: '#b3261c', accent: '#b3261c', style: 'board', font: 'kai', weight: 700 }, 240) });
    canopy(k, { w: W + 0.4, zB, zF, yB, yF, c1: 0xc8281e, postX: W / 2 - 0.03, postZ: [-D / 2 + 0.03, D / 2 - 0.03], y0: T });
    lightbox(k, sign('wc-box', 1.5, 0.36, { text: '阿福車輪餅', sub: '紅豆・奶油・芋頭', bg: '#f2c230', fg: '#b3261c', accent: '#b3261c' }), 0, yF + 0.23, zF - 0.08);
    // cast-iron mould with cakes at three stages
    const gx = -0.33, gz = -0.02;
    k.add(mat.metal, gradY(box(0.86, 0.05, 0.42, 0), 0.75, 1), M(gx, T + 0.025, gz), 0x242426);
    const fill = [0x6e2428, 0xf6e3a0, 0xb79ac8];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
      const x = gx - 0.345 + c * 0.138, z = gz - 0.13 + r * 0.13, y = T + 0.051;
      k.add(mat.matte, disc(0.054, 8), M(x, y, z), 0x0e0e0e);
      if (c < 2) { k.add(mat.matte, gradY(cyl(0.05, 0.05, 0.034, 8, 0, true), 0.7, 1), M(x, y + 0.017, z), 0xd09238); foodDisc(k, 'wheelcake', 0.05, x, y + 0.035, z, 8); }
      else if (c < 4) { foodDisc(k, 'batter', 0.047, x, y + 0.004, z, 8); k.add(mat.matte, dome(0.024, 6, 2), M(x, y + 0.004, z, 0, 0, 0, 1, 0.7, 1), fill[r]); }
      else if ((r + c) % 2 === 0) foodDisc(k, 'batter', 0.047, x, y + 0.004, z, 8);
    }
    guard(k, -0.8, 0.12, T, D / 2 - 0.02, { h: 0.3, zBack: 0.1 });
    // filling tubs + batter kettle
    const fk = ['redbean', 'batter', 'taro'];
    for (let i = 0; i < 3; i++) { tub(k, 0.22, T, -0.26 + i * 0.16, 0.062, 0.085, fk[i]); k.add(mat.steel, bar([0.22, T + 0.07, -0.26 + i * 0.16], [0.27, T + 0.16, -0.3 + i * 0.16], 0.008, 0.008, 0), null, STEEL); }
    k.add(mat.steel, gradY(cyl(0.05, 0.062, 0.15, 8), 0.75, 1), M(0.21, T + 0.075, 0.27), STEEL);
    k.add(mat.steel, bar([0.21, T + 0.1, 0.27], [0.12, T + 0.17, 0.27], 0.016, 0.016, 0), null, STEEL);
    // warm display case with stacks of finished cakes
    const cx = 0.57, cz = 0.06;
    k.add(mat.steel, box(0.46, 0.02, 0.4, 0), M(cx, T + 0.01, cz), STEEL);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const n = 3 - ((i + j) % 2), x = cx - 0.14 + i * 0.14, z = cz - 0.085 + j * 0.17;
      for (let s = 0; s < n; s++) k.add(mat.matte, gradY(cyl(0.05, 0.05, 0.033, 8, 0, true), 0.72, 1), M(x, T + 0.037 + s * 0.035, z), s % 2 ? 0xc98a30 : 0xdc9e3e);
      foodDisc(k, 'wheelcake', 0.05, x, T + 0.021 + n * 0.035, z, 8);
    }
    guard(k, cx - 0.24, cx + 0.24, T, cz + 0.21, { h: 0.3, zBack: cz - 0.21, top: true });
    k.add(mat.glow, box(0.4, 0.012, 0.012, 0), M(cx, T + 0.285, cz + 0.19), TUBE);
    paperBags(k, cx, T + 0.31, cz, 0.2);
    cards(k, [['紅豆', '15元'], ['奶油', '15元'], ['芋頭', '20元']], T + 0.13, D / 2 - 0.012, -0.62, 0.29);
    hangMenu(k, menu('wc', 0.36, 0.5, { title: '車輪餅', items: [['紅豆', 15], ['奶油', 15], ['芋頭', 20], ['菜脯', 20], ['起司玉米', 25]], note: '買五送一' }), 0.6, 1.62, D / 2 + 0.03, roofY(D / 2 + 0.03) - 0.02);
    bulb(k, -0.42, roofY(0.08) - 0.02, 0.08, 0.3, info.lights); bulb(k, 0.12, roofY(0.12) - 0.02, 0.12, 0.34, info.lights);
    info.steam.push(k.p(gx, T + 0.2, gz));
    addGasCylinder(k.b, k.m.clone().multiply(M(-0.6, 0, -D / 2 - 0.24)));
    return { W, D, vx: 0.15 };
  }

  function cartScallion(k, info) {
    const W = 1.7, D = 0.76, zF = D / 2 + 0.42, zB = -D / 2 - 0.28, yB = 2.24, yF = 2.04; const roofY = z => lerp(yB, yF, (z - zB) / (zF - zB));
    const T = cartBase(k, { W, D, panel: 0x2f7a4a, panelMat: mat.paint, wheels: 'cart', handle: -1, front: sign('sc-front', 1.3, 0.38, { text: '古早味蔥油餅', bg: '#f6efd2', fg: '#1f6a42', accent: '#1f6a42', style: 'board', font: 'kai', weight: 700 }, 240) });
    canopy(k, { w: W + 0.4, zB, zF, yB, yF, c1: 0x2f8a56, postX: W / 2 - 0.03, postZ: [-D / 2 + 0.03, D / 2 - 0.03], y0: T });
    lightbox(k, sign('sc-box', 1.5, 0.36, { text: '巷口蔥油餅', sub: '酥脆・加蛋・九層塔', bg: '#1f8a5a', fg: '#fff8e6', accent: '#f2c230' }), 0, yF + 0.23, zF - 0.08);
    // round flat griddle on a burner
    const gx = -0.4, gz = 0, gy = T + 0.13;
    k.add(mat.steel, gradY(cyl(0.27, 0.29, 0.1, 14, 0, true), 0.7, 1), M(gx, T + 0.05, gz), STEEL_D);
    k.add(mat.metal, gradY(cyl(0.32, 0.32, 0.03, 16), 0.8, 1), M(gx, T + 0.115, gz), 0x1e1e20);
    foodDisc(k, 'pancake', 0.105, gx - 0.13, gy + 0.004, gz - 0.07); foodDisc(k, 'eggpancake', 0.105, gx + 0.12, gy + 0.004, gz + 0.1); foodDisc(k, 'pancake', 0.085, gx + 0.1, gy + 0.004, gz - 0.16);
    k.add(mat.steel, box(0.09, 0.004, 0.11, 0), M(gx - 0.12, gy + 0.012, gz + 0.19, 0.5), STEEL); k.add(mat.wood, bar([gx - 0.14, gy + 0.014, gz + 0.24], [gx - 0.26, gy + 0.07, gz + 0.36], 0.022, 0.022, 0), null, 0x8a5a36);
    // dough tray
    k.add(mat.steel, gradY(box(0.44, 0.03, 0.32, 0), 0.8, 1), M(0.42, T + 0.015, -0.16), STEEL);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) k.add(mat.paint, gradC(sph(0.037, 6, 4), 0xe2d2ae, 0xf8f0da), M(0.27 + c * 0.1, T + 0.05, -0.26 + r * 0.1, 0, 0, 0, 1, 0.7, 1));
    // finished stack on paper
    k.add(mat.matte, disc(0.15, 10), M(0.05, T + 0.004, 0.2), 0xf4efe2);
    for (let i = 0; i < 5; i++) k.add(mat.matte, cyl(0.115, 0.115, 0.012, 10, 0, true), M(0.05 + (i % 2) * 0.008, T + 0.012 + i * 0.012, 0.2 - (i % 3) * 0.005), i % 2 ? 0xc48a34 : 0xdba648);
    foodDisc(k, 'pancake', 0.115, 0.05, T + 0.066, 0.2);
    tub(k, 0.06, T, -0.27, 0.07, 0.08, 'scallion');
    // eggs, oil, sauce
    k.add(mat.matte, box(0.17, 0.03, 0.12, 0), M(0.7, T + 0.015, 0.22), 0xb8a888);
    for (let i = 0; i < 6; i++) k.add(mat.matte, gradC(sph(0.022, 6, 4), 0xd8b890, 0xf4e0c4), M(0.65 + (i % 3) * 0.05, T + 0.045, 0.195 + (i >> 1 > 0 && i > 2 ? 0.05 : 0), 0, 0, 0, 1, 1.25, 1));
    bottle(k, 0.74, T, -0.02, 0xe8c040, 0xc8281e, 0.22, 0.036);
    tub(k, 0.48, T, 0.22, 0.045, 0.07, 'braise', 6); k.add(mat.wood, bar([0.48, T + 0.06, 0.22], [0.56, T + 0.17, 0.26], 0.012, 0.012, 0), null, 0xb88a56);
    guard(k, -0.8, 0.32, T, D / 2 - 0.02, { h: 0.3, zBack: 0.12 });
    paperBags(k, 0.3, T, 0.24, 0.1);
    cards(k, [['原味', '30元'], ['加蛋', '40元'], ['九層塔', '45元']], T + 0.13, D / 2 - 0.012, -0.62, 0.3);
    hangMenu(k, menu('sc', 0.36, 0.5, { title: '蔥油餅', items: [['原味', 30], ['加蛋', 40], ['九層塔', 45], ['起司', 50], ['玉米加蛋', 50]], note: '現擀現煎' }), 0.6, 1.62, D / 2 + 0.03, roofY(D / 2 + 0.03) - 0.02);
    bulb(k, -0.42, roofY(0.08) - 0.02, 0.08, 0.3, info.lights); bulb(k, 0.2, roofY(0.12) - 0.02, 0.12, 0.34, info.lights);
    info.steam.push(k.p(gx, gy + 0.12, gz));
    addGasCylinder(k.b, k.m.clone().multiply(M(0.62, 0, -D / 2 - 0.24)));
    return { W, D, vx: -0.25 };
  }

  function cartSausage(k, info) {
    const W = 1.5, D = 0.7;
    const T = cartBase(k, { W, D, panel: 0x232527, panelMat: mat.paint, wheels: 'cart', front: sign('ss-front', 1.15, 0.38, { text: '炭烤香腸', bg: '#1c1c1e', fg: '#f2c230', accent: '#c8281e', style: 'board', font: 'serif' }, 240) });
    // goal-post frame carrying the sign and the raw-sausage rail
    const px = W / 2 - 0.03, pz = -D / 2 + 0.03, top = 1.98;
    for (const sx of [-1, 1]) { k.add(mat.metal, bar([sx * px, T, pz], [sx * px, top, pz], 0.028, 0.028, 0), null, STEEL_D); k.add(mat.metal, bar([sx * 0.55, top, pz], [sx * 0.55, top - 0.04, 0.16], 0.02, 0.02, 0), null, STEEL_D); }
    k.add(mat.metal, bar([-px, top, pz], [px, top, pz], 0.028, 0.028, 0), null, STEEL_D);
    k.add(mat.metal, bar([-px, 1.72, pz], [px, 1.72, pz], 0.02, 0.02, 0), null, STEEL_D);
    lightbox(k, sign('ss-box', 1.3, 0.34, { text: '阿榮伯烤香腸', sub: '炭火現烤・大腸包小腸', bg: '#c8281e', fg: '#fff8e6', accent: '#f2c230' }), 0, top + 0.2, pz + 0.02);
    parasol(k, { x: 0.5, z: -D / 2 - 0.42, h: 2.8, r: 1.4, tilt: 0.1, base: true });
    // charcoal grill
    const gx = -0.2, gz = 0.02, gy = T + 0.145;
    k.add(mat.metal, gradY(box(0.84, 0.14, 0.38, 0), 0.7, 1), M(gx, T + 0.07, gz), 0x1c1c1e);
    k.add(mat.glow, floorQuad(0.76, 0.3, 0), M(gx, T + 0.142, gz), EMBER);
    for (let i = 0; i < 7; i++) k.add(mat.matte, sph(0.03, 5, 3), M(gx - 0.33 + i * 0.11, T + 0.138, gz + ((i * 7) % 5 - 2) * 0.05, i), 0x15100e);
    for (let i = 0; i < 6; i++) k.add(mat.steel, bar([gx - 0.41, gy + 0.006, gz - 0.14 + i * 0.056], [gx + 0.41, gy + 0.006, gz - 0.14 + i * 0.056], 0.007, 0.007, 0), null, 0x5a5c5e);
    const sc = [0xb0432a, 0x9a3320, 0x8a2a1c, 0xc05a30], rng = new RNG(77);
    for (let i = 0; i < 8; i++) {
      const x = gx - 0.35 + i * 0.074, z = gz + 0.02 + rng.range(-0.02, 0.02), ry = rng.range(-0.12, 0.12);
      k.add(mat.paint, gradC(caps(0.018, 0.1).rotateX(Math.PI / 2), mul(rng.pick(sc), 0.75), rng.pick(sc), 1), M(x, gy + 0.03, z, ry));
      k.add(mat.wood, bar([x, gy + 0.03, z - 0.06], [x + Math.sin(-ry) * 0.2, gy + 0.035, z - 0.25], 0.006, 0.006, 0), null, 0xd8c090);
    }
    for (let i = 0; i < 2; i++) k.add(mat.paint, gradC(caps(0.028, 0.12).rotateX(Math.PI / 2), 0xcdb98a, 0xf0e4c4, 1), M(gx + 0.27 + i * 0.085, gy + 0.04, gz + 0.01, 0.08 - i * 0.2));
    // raw links hanging from the rail
    for (let i = 0; i < 7; i++) {
      const x = -0.6 + i * 0.2;
      k.add(mat.matte, box(0.005, 0.06, 0.005, 0), M(x, 1.69, pz), 0xe8e0d0);
      for (let j = 0; j < 2; j++) k.add(mat.paint, gradC(caps(0.018, 0.085), 0xa82a2a, 0xd0504a, 1), M(x + (j ? 0.012 : -0.008), 1.6 - j * 0.135, pz, 0, 0, j ? 0.12 : -0.1));
    }
    // garlic, sauce, dice bowl
    bowl(k, 0.44, T, -0.14, 0.075, { color: 0xf4f2ea, rim: 0x2a5fa8 });
    for (let i = 0; i < 6; i++) k.add(mat.matte, sph(0.017, 5, 3), M(0.44 + Math.cos(i * 1.1) * 0.035, T + 0.03 + (i % 2) * 0.012, -0.14 + Math.sin(i * 1.1) * 0.035), 0xf2ecd8);
    k.add(mat.paint, gradY(cyl(0.04, 0.04, 0.09, 8), 0.75, 1), M(0.62, T + 0.045, -0.16), 0x5a2a12); k.add(mat.wood, bar([0.62, T + 0.08, -0.16], [0.68, T + 0.2, -0.12], 0.012, 0.012, 0), null, 0xb88a56);
    bowl(k, 0.53, T, 0.15, 0.11, { color: 0xf4f2ea, rim: 0x2a5fa8 });
    for (let i = 0; i < 3; i++) k.add(mat.matte, box(0.022, 0.022, 0.022, 0), M(0.5 + i * 0.03, T + 0.018, 0.14 + (i % 2) * 0.03, i * 0.7), 0xfafafa);
    paperBags(k, 0.3, T, 0.24, 0.05);
    cards(k, [['香腸', '40元'], ['大腸', '50元'], ['大腸包小腸', '70元']], T + 0.075, gz + 0.194, gx - 0.28, 0.28);
    bulb(k, -0.55, top - 0.045, 0.16, 0.14, info.lights); bulb(k, 0.55, top - 0.045, 0.16, 0.14, info.lights);
    info.steam.push(k.p(gx, gy + 0.15, gz));
    addBucket(k.b, k.m.clone().multiply(M(-0.72, 0, -D / 2 - 0.2)), { color: 0x2a6fb8 });
    return { W, D, vx: -0.35 };
  }

  function cartDouhua(k, info) {
    const W = 1.8, D = 0.76, zF = D / 2 + 0.42, zB = -D / 2 - 0.28, yB = 2.24, yF = 2.04; const roofY = z => lerp(yB, yF, (z - zB) / (zF - zB));
    const T = cartBase(k, { W, D, wheels: 'caster', front: sign('dh-front', 1.3, 0.38, { text: '手工豆花', bg: '#f4f4ee', fg: '#1f5fae', accent: '#1f5fae', style: 'board', font: 'kai', weight: 700 }, 240) });
    canopy(k, { w: W + 0.4, zB, zF, yB, yF, c1: 0x2a6fb8, postX: W / 2 - 0.03, postZ: [-D / 2 + 0.03, D / 2 - 0.03], y0: T });
    lightbox(k, sign('dh-box', 1.6, 0.36, { text: '阿滿姨豆花', sub: '傳統手工・花生・粉圓', bg: '#1f5fae', fg: '#fff8e6', accent: '#f2c230' }), 0, yF + 0.23, zF - 0.08);
    // two insulated vats: one lidded, one open
    for (const [i, x] of [[0, -0.6], [1, -0.15]]) {
      k.add(mat.steel, gradY(cyl(0.2, 0.2, 0.26, 14, 0, true), 0.7, 1), M(x, T + 0.13, -0.04), STEEL);
      k.add(mat.steel, cyl(0.21, 0.21, 0.014, 14, 0, true), M(x, T + 0.255, -0.04), STEEL_D);
      if (i === 0) { k.add(mat.steel, dome(0.205, 14, 3), M(x, T + 0.26, -0.04, 0, 0, 0, 1, 0.32, 1), STEEL); k.add(mat.plastic, cyl(0.02, 0.025, 0.03, 6), M(x, T + 0.34, -0.04), DARK); }
      else { foodDisc(k, 'douhua', 0.196, x, T + 0.232, -0.04, 14); k.add(mat.steel, disc(0.036, 8), M(x + 0.07, T + 0.236, -0.02), STEEL_D); ladle(k, x + 0.08, T + 0.236, -0.02, -0.5, 0.34); }
    }
    // topping pans
    const wx = 0.54;
    k.add(mat.steel, gradY(box(0.66, 0.045, 0.4, 0), 0.8, 1), M(wx, T + 0.0225, -0.03), STEEL);
    const tops = ['peanut', 'pearls', 'redbean', 'mung', 'taro', 'jelly'];
    tops.forEach((t, i) => {
      const x = wx + (i % 3 - 1) * 0.21, z = -0.03 + (i < 3 ? -0.095 : 0.095);
      foodRect(k, t, 0.185, 0.165, x, T + 0.047, z);
      k.add(mat.steel, bar([x + 0.03, T + 0.05, z], [x + 0.075, T + 0.15, z - 0.04], 0.008, 0.008, 0), null, STEEL);
      if (t === 'taro') { const tc = [0xb79ac8, 0xf0a040, 0xf2da72]; for (let j = 0; j < 7; j++) k.add(mat.matte, sph(0.016, 5, 3), M(x - 0.06 + (j % 4) * 0.04, T + 0.055, z - 0.04 + (j >> 2) * 0.06 + (j % 2) * 0.02), tc[j % 3]); }
    });
    tub(k, 0.1, T, -0.27, 0.07, 0.1, 'syrup'); ladle(k, 0.1, T + 0.09, -0.27, 0.8, 0.26);
    stackBowls(k, 0.08, T, 0.2, 6); stackBowls(k, -0.38, T, 0.26, 4, 0.065, 0xf4f2ea, 0xc8281e);
    k.add(mat.plastic, gradY(cyl(0.045, 0.034, 0.3, 8), 0.8, 1), M(-0.8, T + 0.15, 0.24), 0xf2f4f2);
    guard(k, -0.86, 0.88, T, D / 2 - 0.02, { h: 0.3, zBack: 0.16 });
    cards(k, [['花生', '40元'], ['粉圓', '40元'], ['紅豆', '45元']], T + 0.13, D / 2 - 0.012, 0.33, 0.21);
    hangMenu(k, menu('dh', 0.38, 0.52, { title: '豆花', items: [['花生豆花', 40], ['粉圓豆花', 40], ['紅豆豆花', 45], ['綜合豆花', 50], ['薑汁熱豆花', 45]], note: '冷熱皆宜' }), -0.6, 1.6, D / 2 + 0.03, roofY(D / 2 + 0.03) - 0.02);
    bulb(k, -0.2, roofY(0.1) - 0.02, 0.1, 0.32, info.lights); bulb(k, 0.5, roofY(0.1) - 0.02, 0.1, 0.3, info.lights);
    info.steam.push(k.p(-0.15, T + 0.32, -0.04));
    addCooler(k.b, k.m.clone().multiply(M(0.3, 0.28, 0, 0, 0, 0, 0.85)));
    return { W, D, vx: 0.2 };
  }

  function drink(k, x, y, z, tea, strawC) {
    k.add(mat.paint, cyl(0.033, 0.03, 0.035, 8, 0, true), M(x, y + 0.0175, z), 0x24140c);
    k.add(mat.paint, cyl(0.04, 0.033, 0.095, 8, 0, true), M(x, y + 0.0825, z), tea);
    k.add(mat.plastic, disc(0.041, 8), M(x, y + 0.131, z), 0xf4f4f0);
    k.add(mat.plastic, cyl(0.006, 0.006, 0.1, 5, 0, true), M(x + 0.008, y + 0.15, z, 0, 0, 0.12), strawC);
  }
  function cartBubbletea(k, info) {
    const W = 1.8, D = 0.72, zF = D / 2 + 0.38, zB = -D / 2 - 0.14, ry = 2.14;
    const T = cartBase(k, { W, D, panel: 0x1f8a86, panelMat: mat.paint, wheels: 'caster', handle: 0, front: sign('bt-front', 1.4, 0.38, { text: '手搖鮮茶', sub: '現泡・微糖・去冰', bg: '#f6f1de', fg: '#12807c', accent: '#e8863a', style: 'board' }, 240) });
    // rigid roof with a full-width lit fascia
    k.add(mat.paint, gradY(box(W + 0.3, 0.06, zF - zB, 0), 0.85, 1), M(0, ry, (zF + zB) / 2), 0xe8e6de);
    for (const sx of [-1, 1]) for (const z of [-D / 2 + 0.03, D / 2 - 0.03]) k.add(mat.metal, bar([sx * (W / 2 - 0.03), T, z], [sx * (W / 2 - 0.03), ry - 0.03, z], 0.03, 0.03, 0), null, STEEL);
    lightbox(k, sign('bt-box', 2.0, 0.42, { text: '雨前茶舖', sub: '珍珠奶茶・手搖鮮茶', bg: '#12a5a0', fg: '#ffffff', accent: '#fff06a' }), 0, ry - 0.13, zF + 0.02, { both: false, depth: 0.08 });
    k.add(mat.glow, box(1.3, 0.025, 0.035, 0), M(0, ry - 0.045, 0.05), TUBE);
    info.lights.push({ pos: k.p(0, ry - 0.2, 0.1), color: [1.0, 0.9, 0.75], intensity: 12, distance: 7 });
    // tall menu lightbox standing beside the cart
    const mx = -W / 2 - 0.36;
    const m = art('m:bt-tall', 0.5, 1.3, 330, (c, w, h) => paintMenu(c, w, h, { title: '茶單', items: [['珍珠奶茶', 50], ['冬瓜檸檬', 40], ['高山青茶', 30], ['芋頭鮮奶', 60], ['百香綠茶', 45], ['仙草凍奶', 50], ['檸檬紅茶', 35]], note: '大杯 700cc', bg: '#f2e6c4', fg: '#2a2a2a', accent: '#12807c' }), '茶單珍珠奶茶冬瓜檸檬高山青茶芋頭鮮奶百香綠茶仙草凍奶檸檬紅茶大杯700cc5040306045350123456789');
    k.add(mat.metal, gradY(box(0.46, 0.05, 0.4, 0), 0.8, 1), M(mx, 0.025, 0.2), 0x3a3d40); k.add(mat.metal, box(0.06, 0.5, 0.06, 0), M(mx, 0.3, 0.2), 0x3a3d40);
    lightbox(k, m, mx, 0.55 + 0.665, 0.2, { depth: 0.12, ry: 0.25 });
    // tea dispensers
    const teas = [0x6a2e10, 0xc9a074, 0xa8a83a];
    teas.forEach((c, i) => {
      const x = -0.62 + i * 0.26, z = -0.17;
      k.add(mat.steel, box(0.21, 0.05, 0.23, 0), M(x, T + 0.025, z), STEEL);
      k.add(mat.paint, gradY(box(0.17, 0.2, 0.18, 0), 0.75, 1), M(x, T + 0.15, z), c);
      k.add(mat.plasticClear, box(0.195, 0.3, 0.205, 0), M(x, T + 0.2, z), 0xe8f4f4);
      k.add(mat.steel, box(0.21, 0.028, 0.23, 0), M(x, T + 0.364, z), STEEL);
      k.add(mat.plastic, box(0.028, 0.035, 0.06, 0), M(x, T + 0.075, z + 0.135), DARK);
    });
    // sealing machine
    const sx0 = 0.58, sz0 = -0.1;
    k.add(mat.paint, gradY(box(0.3, 0.34, 0.38, 0), 0.8, 1), M(sx0, T + 0.17, sz0), 0xe9e8e2);
    k.add(mat.plastic, quad(0.22, 0.14), M(sx0, T + 0.12, sz0 + 0.192), 0x26282a);
    k.add(mat.plastic, cyl(0.05, 0.05, 0.22, 8).rotateZ(Math.PI / 2), M(sx0, T + 0.39, sz0 - 0.08), 0xcfe6ee);
    k.add(mat.steel, bar([sx0 + 0.16, T + 0.3, sz0], [sx0 + 0.2, T + 0.42, sz0 + 0.16], 0.016, 0.016, 0), null, STEEL); k.add(mat.plastic, sph(0.022, 5, 3), M(sx0 + 0.2, T + 0.42, sz0 + 0.16), 0xc8281e);
    // cups, shakers, pearls, samples
    for (let i = 0; i < 2; i++) k.add(mat.plastic, gradY(cyl(0.046, 0.034, 0.34, 8), 0.8, 1), M(0.22 + i * 0.11, T + 0.17, -0.22), 0xf4f4f0);
    for (let i = 0; i < 2; i++) k.add(mat.steel, gradY(cyl(0.042, 0.032, 0.17, 8), 0.7, 1), M(0.2 + i * 0.1, T + 0.085, -0.02 + i * 0.05), STEEL);
    tub(k, 0.02, T, 0.16, 0.1, 0.1, 'pearls', 10); ladle(k, 0.04, T + 0.09, 0.16, 0.4, 0.28);
    const dc = [[0xc9a074, 0x2a2a2a], [0x8fb45a, 0xe8408a], [0xb79ac8, 0x2a2a2a], [0xf0a030, 0x1f8a5a]];
    dc.forEach(([t, s], i) => drink(k, -0.7 + i * 0.13, T, 0.24, t, s));
    k.add(mat.steel, cyl(0.04, 0.035, 0.1, 6, 0, true), M(0.3, T + 0.05, 0.25), STEEL);
    const stc = [0xe8408a, 0x1f8a5a, 0x2a2a2a, 0xf2c230]; for (let i = 0; i < 4; i++) k.add(mat.plastic, cyl(0.006, 0.006, 0.2, 4, 0, true), M(0.3 + (i - 1.5) * 0.012, T + 0.13, 0.25 + (i % 2) * 0.012, 0, 0.1 * (i - 1.5), 0.08 * (i - 1.5)), stc[i]);
    guard(k, -0.82, -0.24, T, D / 2 - 0.02, { h: 0.2, sides: false });
    // syrup bottles + a bowl of lemons
    const syr = [0xe8408a, 0xf2a030, 0x7ac244, 0x8a4a22]; syr.forEach((c, i) => bottle(k, 0.2 + i * 0.065, T, -0.3, c, 0xf4f2ea, 0.2, 0.026));
    bowl(k, -0.2, T, 0.02, 0.08, { color: 0xf4f2ea, rim: 0x12807c, fill: 'batter' });
    for (let i = 0; i < 4; i++) k.add(mat.matte, gradC(sph(0.03, 6, 4), 0xd8b820, 0xf6e04a), M(-0.2 + Math.cos(i * 1.7) * 0.035, T + 0.06 + (i === 3 ? 0.03 : 0), 0.02 + Math.sin(i * 1.7) * 0.035, i, 0, 0, 1.2, 1, 1));
    place(k, card('今日推薦', '珍奶50', '#fff06a'), 0.04, T + 0.2, 0.3, { cut: true, s: 1.2 });
    info.steam.push(k.p(0.02, T + 0.2, 0.16));
    return { W, D, vx: 0.1 };
  }

  function cartSweetpotato(k, info) {
    const W = 1.25, D = 0.75, dy = 0.42;
    // deck, wheels, handle
    k.add(mat.paint, gradY(box(1.2, 0.05, 0.7, 0), 0.75, 1), M(0, dy, 0), 0x2f5a44);
    for (const sz of [-1, 1]) { spokeWheel(k, 0.2, 0.29, sz * (D / 2 + 0.04), 0.27); k.add(mat.metal, bar([0.2, 0.29, sz * (D / 2 - 0.02)], [0.2, dy, sz * (D / 2 - 0.05)], 0.03, 0.03, 0), null, STEEL_D); }
    wheel(k, -0.5, 0.09, 0, 0.09, 0.04, 10, true); k.add(mat.metal, bar([-0.5, 0.09, 0], [-0.5, dy, 0], 0.03, 0.03, 0), null, STEEL_D);
    const Hh = [[0.6, dy, -0.28], [0.86, 0.95, -0.28], [0.86, 0.95, 0.28], [0.6, dy, 0.28]]; for (let i = 0; i < 3; i++) k.add(mat.steel, bar(Hh[i], Hh[i + 1], 0.024, 0.024, 0), null, STEEL);
    // oil-drum oven
    const dx = -0.22, top = dy + 0.025 + 0.8;
    k.add(mat.metal, gradY(cylB(0.3, 0.3, 0.8, 16, 0, true), 0.6, 1), M(dx, dy + 0.025, 0), 0x57453a);
    for (const y of [0.02, 0.4, 0.78]) k.add(mat.metal, cyl(0.308, 0.308, 0.025, 16, 0, true), M(dx, dy + 0.025 + y, 0), 0x3a2e28);
    k.add(mat.metal, gradY(cyl(0.31, 0.31, 0.03, 16), 0.8, 1), M(dx, top + 0.015, 0), 0x3e322c);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
      const a = (-0.9 + i * 0.6), x = dx + Math.sin(a) * 0.3, z = Math.cos(a) * 0.3;
      k.add(mat.metal, gradY(box(0.15, 0.11, 0.03, 0), 0.75, 1), M(x, dy + 0.28 + r * 0.26, z, a), 0x6a564a);
      k.add(mat.steel, box(0.05, 0.014, 0.02, 0), M(dx + Math.sin(a) * 0.322, dy + 0.3 + r * 0.26, Math.cos(a) * 0.322, a), STEEL);
    }
    k.add(mat.glow, quad(0.12, 0.05), M(dx, dy + 0.1, 0.302), EMBER);
    k.add(mat.metal, cylB(0.04, 0.04, 0.42, 8, 0, true), M(dx - 0.18, top, -0.16), 0x3a2e28); k.add(mat.metal, cone(0.07, 0.06, 8), M(dx - 0.18, top + 0.46, -0.16), 0x3a2e28);
    // sweet potatoes keeping warm on the lid
    const rng = new RNG(5), skins = [0x8a3a4c, 0xa2603a, 0x7a3440, 0xb0703e];
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU + 0.3, rr = 0.17 + (i % 2) * 0.04, x = dx + Math.cos(a) * rr, z = Math.sin(a) * rr, c = rng.pick(skins);
      k.add(mat.matte, gradC(sph(0.045, 7, 4), mul(c, 0.7), c), M(x, top + 0.065, z, rng.range(0, 3), 0, 0, rng.range(1.5, 1.9), 0.9, 1));
      if (i === 2 || i === 5) k.add(mat.matte, disc(0.036, 8), M(x, top + 0.094, z, 0, 0, 0, 1.5, 1, 0.8), 0xf4a428);
    }
    // scale + paper bags + tongs
    k.add(mat.paint, gradY(box(0.22, 0.2, 0.2, 0), 0.75, 1), M(0.36, dy + 0.125, -0.1), 0xc8281e);
    k.add(mat.matte, cyl(0.085, 0.085, 0.01, 10).rotateX(Math.PI / 2), M(0.36, dy + 0.13, 0.002), 0xf6f4ec);
    k.add(mat.matte, box(0.008, 0.07, 0.004, 0), M(0.37, dy + 0.15, 0.01, 0, 0, -0.6), 0xc8281e);
    k.add(mat.steel, cyl(0.14, 0.11, 0.03, 10), M(0.36, dy + 0.27, -0.1), STEEL); k.add(mat.steel, box(0.03, 0.04, 0.03, 0), M(0.36, dy + 0.24, -0.1), STEEL_D);
    paperBags(k, 0.36, dy + 0.025, 0.2, 0.2);
    // hand-painted board + small lightbox on a post, parasol, bulb
    const px = 0.56, pz = -0.3;
    k.add(mat.metal, bar([px, dy, pz], [px, 2.12, pz], 0.03, 0.03, 0), null, STEEL_D);
    const b = sign('sp-board', 0.34, 0.95, { text: '烤地瓜', sub: '香甜鬆軟', bg: '#f2c230', fg: '#b3261c', accent: '#b3261c', font: 'kai', style: 'board', weight: 700, vertical: true }, 260);
    k.add(mat.wood, box(0.37, 0.98, 0.02), M(px, 1.42, pz + 0.03), 0x8a5a36); place(k, b, px, 1.42, pz + 0.042);
    lightbox(k, sign('sp-box', 0.6, 0.24, { text: '蜜地瓜', bg: '#c8281e', fg: '#f2c230', accent: '#f2c230' }), px - 0.1, 2.08, pz + 0.04, { depth: 0.08 });
    parasol(k, { x: -0.62, z: -0.36, h: 2.5, r: 1.25, tilt: 0.12, tiltDir: 0.9, base: false, colors: [0xf2c230, 0xc8281e] });
    k.add(mat.metal, bar([px, 1.98, pz], [0.1, 1.95, 0.12], 0.018, 0.018, 0), null, STEEL_D); bulb(k, 0.1, 1.95, 0.12, 0.22, info.lights);
    place(k, card('烤地瓜', '一斤60', '#fff06a'), 0.36, dy + 0.38, -0.1, { cut: true, s: 1.3 });
    info.steam.push(k.p(dx, top + 0.25, 0));
    return { W, D, vx: 0.3 };
  }

  // ---- hero carts: bright, saturated, the colour accents of the street -------------------------------------------------
  const candyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0, envMapIntensity: 1.6 }); candyMat.name = 'candy';
  const fluffMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.0 }); fluffMat.name = 'fluff';
  fluffMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.22;'); };
  // A lumpy, soft ball: cotton candy, balloons of fluff. seed keeps the lumps different per ball.
  function fluffBall(r, seed, squash = 0.92) {
    const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position; const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const n = fbm(v.x * 1.7 + seed, v.y * 1.7 + v.z * 1.3, 3, seed | 0); const d = r * (0.84 + 0.32 * n); p.setXYZ(i, v.x * d, v.y * d * squash, v.z * d); }
    g.computeVertexNormals(); return g;
  }
  function cartCottonCandy(k, info) {
    const W = 1.7, D = 0.76, zF = D / 2 + 0.46, zB = -D / 2 - 0.28, yB = 2.3, yF = 2.08; const roofY = z => lerp(yB, yF, (z - zB) / (zF - zB));
    const T = cartBase(k, { W, D, panel: 0xf7c2d8, panelMat: mat.paint, wheels: 'cart', front: sign('cc-front', 1.34, 0.4, { text: '棉花糖', bg: '#fff1f6', fg: '#d23a7a', accent: '#e86aa0', style: 'board', font: 'kai', weight: 700 }, 240) });
    // pink-and-white striped skirt panels under the counter
    for (let i = 0; i < 8; i++) k.add(mat.paint, box(W / 8 - 0.004, 0.1, 0.012, 0), M(-W / 2 + (i + 0.5) * W / 8, 0.2, D / 2 + 0.006), i % 2 ? 0xffffff : 0xf07aab);
    canopy(k, { w: W + 0.4, zB, zF, yB, yF, c1: 0xf6a2c4, c2: 0xfffaf6, postX: W / 2 - 0.03, postZ: [-D / 2 + 0.03, D / 2 - 0.03], y0: T });
    lightbox(k, sign('cc-box', 1.5, 0.38, { text: '手作棉花糖', sub: '草莓・葡萄・彩虹・汽水', bg: '#ff7eb3', fg: '#ffffff', accent: '#fff3a0' }), 0, yF + 0.24, zF - 0.08);
    // the spinning machine: steel drum with a cloud of pink sugar inside
    const mx = -0.38; tub(k, mx, T, 0, 0.24, 0.2, null, 14);
    k.add(mat.steel, gradY(cyl(0.12, 0.16, 0.12, 10), 0.7, 1), M(mx, T + 0.06, 0), STEEL_D);
    k.add(fluffMat, fluffBall(0.2, 3, 0.55), M(mx, T + 0.17, 0), 0xffb3d1);
    k.add(mat.paint, gradY(box(0.3, 0.2, 0.28, 0), 0.75, 1), M(mx, T + 0.1 - 0.2, 0), 0xf6f2ea);
    // a rack of finished candy floss on sticks, every colour of the rainbow
    const cols = [0xffa6c9, 0x9fd8ff, 0xc9a6ff, 0xfff0a0, 0xffffff, 0xff8fb1, 0xa6f0d0, 0xffc29f];
    k.add(mat.wood, gradY(box(0.66, 0.06, 0.16, 0), 0.75, 1), M(0.4, T + 0.03, -0.12), 0xd9b98a);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
      const x = 0.15 + i * 0.1, z = -0.17 + j * 0.1, h = 0.42 + ((i + j) % 3) * 0.08;
      k.add(mat.wood, cylB(0.006, 0.006, h, 4), M(x, T + 0.04, z), 0xe8dcc0);
      k.add(fluffMat, fluffBall(0.085 + ((i * 3 + j) % 3) * 0.01, i * 7 + j * 3 + 1), M(x, T + 0.04 + h + 0.06, z), cols[(i + j * 3) % cols.length]);
    }
    // bagged floss hanging along the canopy front: plump clear bags with colour inside
    for (let i = 0; i < 7; i++) {
      const x = -W / 2 + 0.12 + i * (W - 0.24) / 6, z = zF - 0.12, y = roofY(z) - 0.34 - (i % 2) * 0.06;
      k.add(mat.matte, box(0.006, 0.12, 0.006, 0), M(x, y + 0.2, z), 0xf2f2f2);
      k.add(fluffMat, fluffBall(0.1, 40 + i, 1.25), M(x, y, z), cols[(i * 3) % cols.length]);
      k.add(mat.plasticClear, fluffBall(0.115, 60 + i, 1.28), M(x, y, z), 0xffffff);
      k.add(mat.paint, cyl(0.018, 0.03, 0.04, 6), M(x, y + 0.15, z), 0xf07aab);
    }
    // balloons tied to the cart corner, bobbing above the canopy
    const bal = [0xff6fa8, 0x7fd1ff, 0xffe06a, 0xb98cff, 0x7ee0b0, 0xff9f6a];
    const bx = W / 2 + 0.05, bz = D / 2 + 0.05;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU, top = [bx + 0.05 + Math.cos(a) * 0.22, 2.55 + (i % 3) * 0.14, bz + Math.sin(a) * 0.2];
      k.add(mat.matte, tube([[bx, T + 0.05, bz], [bx + Math.cos(a) * 0.08, (T + top[1]) / 2, bz + Math.sin(a) * 0.07], [top[0], top[1] - 0.17, top[2]]], 0.003, 3, 8), null, 0xf2f2f2);
      const g = new THREE.SphereGeometry(0.14, 12, 9).scale(1, 1.2, 1); k.add(candyMat, gradY(g, 0.78, 1.08), M(top[0], top[1], top[2]), bal[i]);
      k.add(candyMat, cone(0.02, 0.03, 6), M(top[0], top[1] - 0.17, top[2]), bal[i]);
    }
    cards(k, [['草莓', '40元'], ['彩虹', '60元'], ['汽水', '50元']], T + 0.13, D / 2 - 0.012, -0.62, 0.29);
    bulb(k, -0.4, roofY(0.05) - 0.02, 0.05, 0.28, info.lights); bulb(k, 0.35, roofY(0.1) - 0.02, 0.1, 0.32, info.lights);
    return { W, D, vx: -0.3 };
  }
  function cartTanghulu(k, info) {
    const W = 1.8, D = 0.76, zF = D / 2 + 0.46, zB = -D / 2 - 0.3, yB = 2.34, yF = 2.1; const roofY = z => lerp(yB, yF, (z - zB) / (zF - zB));
    const T = cartBase(k, { W, D, panel: 0xb8201a, panelMat: mat.paint, wheels: 'cart', handle: -1, front: sign('th-front', 1.4, 0.4, { text: '冰糖葫蘆', bg: '#c8281e', fg: '#fff3c4', accent: '#f2c230', style: 'board', font: 'kai', weight: 700 }, 240) });
    for (let i = 0; i < 9; i++) k.add(mat.paint, box(W / 9 - 0.004, 0.1, 0.012, 0), M(-W / 2 + (i + 0.5) * W / 9, 0.2, D / 2 + 0.006), i % 2 ? 0xf2c230 : 0xc8281e);
    canopy(k, { w: W + 0.4, zB, zF, yB, yF, c1: 0xc8281e, c2: 0xf2c230, postX: W / 2 - 0.03, postZ: [-D / 2 + 0.03, D / 2 - 0.03], y0: T });
    lightbox(k, sign('th-box', 1.6, 0.4, { text: '紅寶石糖葫蘆', sub: '草莓・番茄蜜餞・山楂', bg: '#c8281e', fg: '#fff3c4', accent: '#f2c230' }), 0, yF + 0.25, zF - 0.08);
    // the big display board: rows of glossy candied fruit on skewers, the red wall of the cart
    const bw = 1.36, bh = 0.86, bz = -0.12, by = T + 0.06;
    k.add(mat.wood, gradY(box(bw + 0.08, bh + 0.08, 0.1, 0), 0.7, 1), M(0, by + bh / 2, bz), 0x8a3a22);
    k.add(mat.cloth, box(bw, bh, 0.012, 0), M(0, by + bh / 2, bz + 0.056), 0x5a1410);
    const fruit = [0xd81e1e, 0xc4161c, 0xe0302a, 0xb5121a];
    const rng = new RNG(77);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 11; c++) {
      if (rng.chance(0.05)) continue;
      const x = -bw / 2 + 0.07 + c * (bw - 0.14) / 10 + (r % 2) * 0.03, y = by + 0.08 + r * 0.135, tilt = -0.42 + rng.range(-0.08, 0.08);
      const kk = k.at(M(x, y, bz + 0.06, 0, tilt, rng.range(-0.08, 0.08)));
      kk.add(mat.wood, cylB(0.004, 0.004, 0.3, 4), M(0, 0, 0, 0, Math.PI / 2), 0xe8dcc0);
      const kind = rng.next(); const n = kind < 0.2 ? 3 : 4;
      for (let s = 0; s < n; s++) {
        const rr = kind < 0.2 ? 0.032 : 0.026 + rng.range(0, 0.004); const zz = 0.08 + s * (rr * 2 + 0.006);
        kk.add(candyMat, new THREE.SphereGeometry(rr, 8, 6).scale(1, kind < 0.2 ? 1.15 : 1, 1), M(0, 0, zz), kind < 0.2 ? 0xd8263a : kind < 0.55 ? fruit[s % 4] : 0xe0402a);
        if (kind < 0.2) kk.add(mat.matte, cone(0.012, 0.014, 5), M(0, 0, zz - rr), 0x3f8a2a);
      }
    }
    // skewers laid out on the counter under glass, a pot of syrup, a jar of sugar
    for (let i = 0; i < 8; i++) {
      const x = -0.6 + i * 0.07, z = 0.18; const kk = k.at(M(x, T + 0.03, z, 0.1, 0, 0));
      kk.add(mat.wood, cylB(0.004, 0.004, 0.32, 4), M(0, 0, -0.14, 0, Math.PI / 2), 0xe8dcc0);
      for (let s = 0; s < 4; s++) kk.add(candyMat, new THREE.SphereGeometry(0.027, 8, 6), M(0, 0.015, -0.1 + s * 0.06), fruit[(i + s) % 4]);
    }
    guard(k, -0.72, -0.05, T, D / 2 - 0.02, { h: 0.26, zBack: 0.06 });
    tub(k, 0.42, T, 0.15, 0.13, 0.12, null, 12); k.add(candyMat, new THREE.CircleGeometry(0.12, 12).rotateX(-Math.PI / 2), M(0.42, T + 0.1, 0.15), 0xd99a2a);
    k.add(mat.steel, gradY(cyl(0.1, 0.11, 0.06, 10), 0.6, 1), M(0.42, T - 0.03, 0.15), 0x2a2a2a);
    k.add(mat.glass, cyl(0.06, 0.06, 0.16, 8), M(0.68, T + 0.08, 0.2), 0xe8f2f0); k.add(mat.matte, cyl(0.055, 0.055, 0.09, 8), M(0.68, T + 0.045, 0.2), 0xfaf6ee);
    cards(k, [['草莓', '50元'], ['番茄', '40元'], ['綜合', '60元']], T + 0.13, D / 2 - 0.012, -0.66, 0.3);
    bulb(k, -0.55, roofY(0.3) - 0.02, 0.3, 0.2, info.lights); bulb(k, 0.55, roofY(0.3) - 0.02, 0.3, 0.2, info.lights);
    info.steam.push(k.p(0.42, T + 0.2, 0.15));
    return { W, D, vx: 0.2 };
  }

  const CARTS = { cottoncandy: cartCottonCandy, tanghulu: cartTanghulu, wheelcake: cartWheelcake, scallion: cartScallion, sausage: cartSausage, douhua: cartDouhua, bubbletea: cartBubbletea, sweetpotato: cartSweetpotato };
  // kind: 'wheelcake' | 'scallion' | 'sausage' | 'douhua' | 'bubbletea' | 'sweetpotato'
  function addCart(batcher, matrix, { kind = 'wheelcake' } = {}) {
    const k = new Kit(batcher, matrix); const info = { kind, lights: [], steam: [] };
    const { D, vx } = (CARTS[kind] || cartWheelcake)(k, info);
    info.vendorSpot = k.p(vx, 0, -D / 2 - 0.45); info.vendorFacing = k.yaw();
    info.customerSpots = [k.p(-0.35, 0, D / 2 + 0.8), k.p(0.45, 0, D / 2 + 0.95)];
    return info;
  }

  // ---- shopfront displays ---------------------------------------------------------------------------------------------
  function melon(r, ws = 10, hs = 6) {
    const g = sph(r, ws, hs), n = g.attributes.position.count, col = new Float32Array(n * 3), a = toColor(0x1c5428), b = toColor(0x5ea63e);
    for (let i = 0; i < n; i++) { const c = (i % (ws + 1)) % 2 ? a : b; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  }
  function priceTag(k, name, price, x, y, z, i = 0, h = 0.16) {
    k.add(mat.wood, box(0.008, h, 0.008, 0), M(x, y + h / 2, z), 0xd8c090);
    place(k, card(name, price, ['#fff06a', '#ffd0dc', '#c8f2a0', '#ffe0a0'][i % 4]), x, y + h + 0.035, z + 0.005, { cut: true, rx: -0.2, s: 1.15 });
  }

  // 好時光水果行 – ~3 m wide tiered fruit display. Returns { lights, vendorSpot, vendorFacing, customerSpots }.
  function addFruitDisplay(batcher, matrix, { seed = 1, banner = true } = {}) {
    const k = new Kit(batcher, matrix), rng = new RNG(seed * 101 + 9), info = { lights: [], steam: [] };
    const WOOD = 0xa87a4e;
    // back table
    k.add(mat.wood, gradY(box(3.0, 0.04, 0.52), 0.85, 1), M(0, 0.95, -0.3), WOOD);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(mat.wood, boxB(0.06, 0.93, 0.06), M(sx * 1.42, 0, -0.3 + sz * 0.21), mul(WOOD, 0.8));
    k.add(mat.wood, gradY(box(2.9, 0.5, 0.02), 0.6, 1), M(0, 0.68, -0.06), mul(WOOD, 0.75));
    // three sloped trays
    const trays = [-1.0, 0, 1.0].map(x => {
      const tk = k.at(M(x, 0.6, 0.3, 0, 0.3));
      tk.add(mat.wood, gradY(box(0.96, 0.03, 0.64), 0.85, 1), null, WOOD);
      tk.add(mat.wood, box(0.96, 0.07, 0.022), M(0, 0.03, 0.32), mul(WOOD, 0.85));
      for (const sx of [-1, 1]) { tk.add(mat.wood, box(0.022, 0.07, 0.64), M(sx * 0.48, 0.03, 0), mul(WOOD, 0.85)); k.add(mat.wood, boxB(0.05, 0.42, 0.05), M(x + sx * 0.42, 0, 0.5), mul(WOOD, 0.8)); }
      tk.add(mat.cloth, floorQuad(0.92, 0.6, 1), M(0, 0.017, 0), [0x2f7a46, 0xd8c08c, 0x2a6a4a][Math.round(x + 1)]);
      return tk;
    });
    const Y = 0.018;
    // mangoes
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) trays[0].add(mat.paint, gradC(sph(0.055, 8, 5), 0xf2c232, 0xd43a26, 0, 0.8), M(-0.33 + c * 0.22 + rng.range(-0.015, 0.015), Y + 0.05, -0.2 + r * 0.2, rng.range(-0.5, 0.5) + (rng.chance(0.3) ? Math.PI : 0), 0, rng.range(-0.2, 0.2), 1.32, 0.95, 0.92));
    // guavas + wax apples
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      trays[1].add(mat.matte, gradC(sph(0.05, 7, 5), 0x93bc52, 0xd2e88e), M(-0.36 + c * 0.125, Y + 0.052, -0.2 + r * 0.2 + (c % 2) * 0.03, rng.range(0, 3), 0, rng.range(-0.3, 0.3), 1, 1.12, 1));
      trays[1].add(mat.paint, gradC(cyl(0.02, 0.043, 0.078, 7), 0xa8142c, 0xe8667a), M(0.1 + c * 0.125, Y + 0.04, -0.2 + r * 0.2 + (c % 2) * 0.03, rng.range(0, 3), rng.range(-0.25, 0.25), rng.range(-0.25, 0.25)));
    }
    // dragon fruit + oranges
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const x = -0.34 + c * 0.17, z = -0.19 + r * 0.19, ry = rng.range(-0.4, 0.4);
      trays[2].add(mat.paint, gradC(sph(0.06, 8, 5), 0xd01c66, 0xf05a92, 0), M(x, Y + 0.056, z, ry, 0, 0, 1.22, 0.95, 1));
      for (let s = 0; s < 4; s++) trays[2].add(mat.matte, gradC(cone(0.016, 0.055, 4), 0xe04888, 0x7cc244), M(x + (s - 1.5) * 0.035, Y + 0.1, z + ((s % 2) - 0.5) * 0.04, ry, ((s % 2) - 0.5) * 0.9, -(s - 1.5) * 0.45));
    }
    for (let i = 0; i < 9; i++) trays[2].add(mat.matte, gradC(sph(0.041, 7, 4), 0xdc7418, 0xf8a630), M(0.2 + (i % 3) * 0.088 + (i > 5 ? 0.044 : 0), Y + 0.04 + (i > 5 ? 0.06 : 0), -0.22 + Math.floor(i / 3) * 0.088 - (i > 5 ? 0.12 : 0) + (i > 5 ? (i - 6) * 0.0 : 0)));
    priceTag(trays[0], '愛文芒果', '3斤100', -0.36, Y, -0.29, 0); priceTag(trays[1], '芭樂', '一斤35', -0.36, Y, -0.29, 2); priceTag(trays[1], '蓮霧', '一盒80', 0.36, Y, -0.29, 1);
    priceTag(trays[2], '火龍果', '一斤45', -0.36, Y, -0.29, 1); priceTag(trays[2], '柳丁', '10粒100', 0.36, Y, -0.29, 3);
    // back table: pineapples, watermelons, cut fruit under film
    const TY = 0.97;
    for (let i = 0; i < 3; i++) {
      const x = -1.28 + i * 0.24, z = -0.3 + (i % 2) * 0.08;
      k.add(mat.matte, gradC(sph(0.085, 8, 5), 0xb87a22, 0xecc050), M(x, TY + 0.11, z, i, 0, 0, 1, 1.3, 1));
      for (let j = 0; j < 5; j++) k.add(mat.matte, gradC(cone(0.024, 0.13, 4), 0x2f6e34, 0x6fae4c), M(x + Math.cos(j * 1.26) * 0.02, TY + 0.265, z + Math.sin(j * 1.26) * 0.02, j * 1.26, 0.38, 0));
    }
    priceTag(k, '鳳梨', '一顆70', -1.04, TY, -0.1, 3, 0.12);
    k.add(mat.paint, melon(0.15), M(-0.36, TY + 0.15, -0.32, 0.3, 0, Math.PI / 2, 1, 1.15, 1));
    k.add(mat.paint, melon(0.14), M(-0.02, TY + 0.14, -0.36, -0.5, 0, Math.PI / 2, 1, 1.15, 1));
    { const hk = k.at(M(0.36, TY + 0.15, -0.3, 0.15, 0.95));   // halved melon, cut face tipped towards the customer
      hk.add(mat.paint, gradC(dome(0.15, 10, 3).rotateX(Math.PI), 0x1c5428, 0x4e9638), null); foodDisc(hk, 'watermelon', 0.15, 0, 0.002, 0, 14); }
    priceTag(k, '西瓜', '一斤25', -0.18, TY, -0.1, 2, 0.12);
    k.add(mat.matte, box(0.5, 0.02, 0.34, 0), M(0.95, TY + 0.01, -0.3), 0xf4f4f0);
    { const cut = [['dragonfruit', 0xd01c66, 0.065, 1.2], ['dragonfruit', 0xd01c66, 0.065, 1.2], ['papaya', 0xf09a34, 0.07, 1.7], ['guavacut', 0x9cc45a, 0.055, 1]];
      cut.forEach(([kind, c, r, sx], i) => { const hk = k.at(M(0.78 + (i % 2) * 0.3, TY + 0.02 + r * 0.55, -0.37 + (i >> 1) * 0.15, 0.2 - i * 0.2, 0.5, 0, sx, 1, 1));
        hk.add(mat.matte, dome(r, 8, 2).rotateX(Math.PI), null, c); foodDisc(hk, kind, r, 0, 0.002, 0, 10); }); }
    k.add(mat.plasticClear, box(0.48, 0.1, 0.32, 0), M(0.95, TY + 0.07, -0.3), 0xf2fafa);
    // rail with bananas, scale, bag bundle, banner
    const RY = 2.05, HY = 1.74, pz = -0.52;
    for (const sx of [-1, 1]) { k.add(mat.metal, bar([sx * 1.46, 0, pz], [sx * 1.46, RY, pz], 0.035, 0.035, 0), null, STEEL_D); k.add(mat.metal, bar([sx * 1.46, RY, pz], [sx * 1.46, RY - 0.03, 0.42], 0.025, 0.025, 0), null, STEEL_D); }
    k.add(mat.metal, bar([-1.46, RY, pz], [1.46, RY, pz], 0.03, 0.03, 0), null, STEEL_D);
    k.add(mat.metal, bar([-1.46, HY, pz], [1.46, HY, pz], 0.022, 0.022, 0), null, STEEL_D);
    k.add(mat.metal, bar([-1.46, RY - 0.03, 0.42], [1.46, RY - 0.03, 0.42], 0.016, 0.016, 0), null, STEEL_D);
    for (const bx of [-0.45, 0.25]) {
      k.add(mat.matte, box(0.012, 0.1, 0.012, 0), M(bx, HY - 0.05, pz), 0x6a5a30);
      for (let j = 0; j < 6; j++) { const a = (j - 2.5) * 0.42, c = Math.sin(a), s = Math.cos(a) * 0.6 + 0.4;
        k.add(mat.matte, gradC(tube([[bx, HY - 0.1, pz], [bx + c * 0.07, HY - 0.16, pz + s * 0.05], [bx + c * 0.12, HY - 0.26, pz + s * 0.08], [bx + c * 0.11, HY - 0.36, pz + s * 0.05]], 0.017, 5, 4), 0xf6d636, 0xb9c04a)); }
    }
    place(k, card('香蕉', '一串50', '#fff06a'), -0.1, HY - 0.2, pz + 0.02, { cut: true, s: 1.2 }); k.add(mat.matte, box(0.004, 0.15, 0.004, 0), M(-0.1, HY - 0.075, pz + 0.02), 0x333333);
    { const sx = 0.95;   // hanging dial scale
      k.add(mat.matte, box(0.006, 0.16, 0.006, 0), M(sx, HY - 0.08, pz), 0x333333);
      k.add(mat.paint, gradY(cyl(0.11, 0.11, 0.06, 12).rotateX(Math.PI / 2), 0.8, 1), M(sx, HY - 0.27, pz), 0xc8281e);
      k.add(mat.matte, disc(0.095, 12).rotateX(Math.PI / 2), M(sx, HY - 0.27, pz + 0.032), 0xf6f4ec); k.add(mat.matte, box(0.008, 0.08, 0.004, 0), M(sx + 0.01, HY - 0.25, pz + 0.036, 0, 0, -0.5), 0xc8281e);
      for (const s of [-1, 1]) k.add(mat.matte, bar([sx + s * 0.03, HY - 0.37, pz], [sx + s * 0.12, HY - 0.56, pz], 0.005, 0.005, 0), null, 0x555555);
      k.add(mat.steel, cyl(0.15, 0.1, 0.04, 10), M(sx, HY - 0.58, pz), STEEL); }
    place(k, art('bags', 0.22, 0.4, 300, paintBags), -1.15, HY - 0.26, pz + 0.01, { alpha: true });
    k.add(mat.matte, box(0.006, 0.08, 0.006, 0), M(-1.15, HY - 0.03, pz), 0x333333);
    if (banner) place(k, sign('fr-banner', 1.5, 0.3, { text: '產地直送', sub: '今日現採・包甜', bg: '#f2c230', fg: '#c8281e', accent: '#c8281e', style: 'board', font: 'kai', weight: 700 }, 260), 0, RY - 0.17, pz + 0.03, { cut: true, back: 0xe0b030 });
    for (const bx of [-0.95, 0, 0.95]) bulb(k, bx, RY - 0.04, 0.42, 0.3, info.lights);
    // crate of melons on the floor
    addCrate(batcher, k.m.clone().multiply(M(1.22, 0, 0.98, 0.25)), { color: 0xc8281e });
    k.add(mat.paint, melon(0.14), M(1.14, 0.28, 0.95, 1.2, 0, Math.PI / 2, 1, 1.15, 1)); k.add(mat.paint, melon(0.13), M(1.36, 0.27, 1.03, 0.4, 0, Math.PI / 2, 1, 1.1, 1));
    info.vendorSpot = k.p(1.75, 0, 0.1); info.vendorFacing = k.yaw() - 0.9;
    info.customerSpots = [k.p(-0.6, 0, 1.3), k.p(0.4, 0, 1.35)];
    return info;
  }

  // 福來麵店 front cooking counter, 2.4 m wide. Returns { lights, steam, vendorSpot, vendorFacing, customerSpots }.
  function addNoodleStation(batcher, matrix, opts = {}) {
    const k = new Kit(batcher, matrix), info = { lights: [], steam: [] }; const W = 2.4, D = 0.7, H = 0.85, T = H + 0.03;
    const tile = mat.tileSquare || mat.steel;
    k.add(tile, gradY(box(W, H, D, 1), 0.72, 1), M(0, H / 2, 0), 0xe8e6de);
    k.add(mat.steel, gradY(box(W + 0.06, 0.03, D + 0.06, 0), 0.8, 1), M(0, H + 0.015, 0), STEEL);
    // noodle nests + greens
    k.add(mat.steel, box(0.34, 0.025, 0.46, 0), M(-0.98, T + 0.0125, 0), STEEL);
    for (let i = 0; i < 6; i++) { const x = -1.06 + (i % 2) * 0.15, z = -0.15 + (i >> 1) * 0.15; k.add(mat.matte, gradY(cyl(0.05, 0.062, 0.035, 8, 0, true), 0.75, 1), M(x, T + 0.042, z), 0xe2c468); foodDisc(k, 'noodle', 0.052, x, T + 0.061, z, 8); }
    // greens basket, soy bottles, kettle, notice
    k.add(mat.plastic, gradY(box(0.3, 0.07, 0.2, 0), 0.75, 1), M(-0.98, T + 0.035, 0.24 - 0.5), 0x2f8a56);
    bottle(k, 0.36, T, 0.24, 0x2a1408, 0xc8281e, 0.2, 0.03); bottle(k, 0.44, T, 0.26, 0x8a2a14, 0xf2c230, 0.18, 0.028);
    place(k, card('內用・外帶', '', '#fff06a'), -0.75, 0.55, D / 2 + 0.004, { s: 2.6 }); place(k, card('加麵', '免費', '#ffd0dc'), 0.2, 0.5, D / 2 + 0.004, { s: 2.0 });
    // two stock pots
    for (const [i, x] of [[0, -0.5], [1, 0.02]]) {
      k.add(mat.steel, gradY(cyl(0.23, 0.23, 0.24, 14, 0, true), 0.7, 1), M(x, T + 0.12, 0), STEEL);
      k.add(mat.steel, cyl(0.24, 0.24, 0.014, 14, 0, true), M(x, T + 0.236, 0), STEEL_D);
      foodDisc(k, i ? 'braise' : 'broth', 0.226, x, T + 0.2, 0, 14);
      for (const s of [-1, 1]) k.add(mat.steel, box(0.03, 0.02, 0.08, 0), M(x + s * 0.245, T + 0.2, 0), STEEL_D);
      info.steam.push(k.p(x, T + 0.3, 0));
    }
    k.add(mat.skinless, cyl(0.07, 0.045, 0.1, 8, 0, true), M(-0.56, T + 0.2, 0.06), 0x9aa0a4); k.add(mat.steel, bar([-0.56, T + 0.24, 0.0], [-0.72, T + 0.5, -0.26], 0.012, 0.012, 0), null, STEEL); k.add(mat.wood, bar([-0.72, T + 0.5, -0.26], [-0.78, T + 0.6, -0.36], 0.024, 0.024, 0), null, 0x8a5a36);
    ladle(k, 0.1, T + 0.2, 0.05, 2.4, 0.5);
    // condiments
    ['chili', 'scallion', 'pickle'].forEach((c, i) => tub(k, 0.36, T, -0.2 + i * 0.13, 0.045, 0.06, c, 6));
    // 滷味 glass case
    const cx = 0.86, cz = 0.14;
    k.add(mat.steel, box(0.62, 0.02, 0.36, 0), M(cx, T + 0.01, cz), STEEL);
    for (const px of [-0.15, 0.15]) k.add(mat.paint, cyl(0.13, 0.1, 0.02, 10), M(cx + px, T + 0.03, cz), 0xf4f2ea);
    for (let i = 0; i < 4; i++) k.add(mat.matte, gradY(box(0.05, 0.045, 0.05, 0), 0.75, 1), M(cx - 0.2 + (i % 2) * 0.06, T + 0.065 + (i > 1 ? 0.045 : 0), cz - 0.04 + (i % 2) * 0.03, i * 0.4), 0x7a4e28);
    for (let i = 0; i < 5; i++) k.add(mat.paint, gradC(sph(0.026, 6, 4), 0x5a3418, 0x9a6230), M(cx - 0.1 + (i % 3) * 0.05, T + 0.066 + (i > 2 ? 0.04 : 0), cz + 0.06 - (i % 2) * 0.02, 0, 0, 0, 1, 1.2, 1));
    for (let i = 0; i < 3; i++) k.add(mat.matte, box(0.07, 0.018, 0.03, 0), M(cx + 0.1 + i * 0.03, T + 0.052 + i * 0.016, cz - 0.05, i * 0.5), 0x1e3c24);
    for (let i = 0; i < 3; i++) k.add(mat.matte, gradY(box(0.08, 0.02, 0.06, 0), 0.75, 1), M(cx + 0.17, T + 0.052 + i * 0.02, cz + 0.05, i * 0.25), 0x9a6a36);
    guard(k, cx - 0.31, cx + 0.31, T, cz + 0.19, { h: 0.3, zBack: cz - 0.19, top: true });
    k.add(mat.glow, box(0.5, 0.012, 0.012, 0), M(cx, T + 0.285, cz + 0.17), TUBE);
    // bowls, board, cleaver
    stackBowls(k, 0.62, T, -0.22, 7, 0.085); stackBowls(k, 0.81, T, -0.22, 5, 0.085, 0xf4f2ea, 0xc8281e);
    k.add(mat.wood, gradY(box(0.3, 0.03, 0.22), 0.85, 1), M(1.04, T + 0.015, -0.2), 0xc49a66);
    k.add(mat.steel, box(0.19, 0.004, 0.09, 0), M(1.02, T + 0.034, -0.2, 0.3), STEEL); k.add(mat.wood, box(0.1, 0.02, 0.025, 0), M(1.14, T + 0.04, -0.245, 0.3), 0x5a3a22);
    // frame, hood, lights, menu strips
    const top = 2.12, pz = -D / 2 + 0.03, fz = D / 2 + 0.04;
    for (const sx of [-1, 1]) { k.add(mat.metal, bar([sx * (W / 2 - 0.03), T, pz], [sx * (W / 2 - 0.03), top, pz], 0.035, 0.035, 0), null, STEEL_D); k.add(mat.metal, bar([sx * (W / 2 - 0.03), top, pz], [sx * (W / 2 - 0.03), top, fz], 0.03, 0.03, 0), null, STEEL_D); }
    k.add(mat.metal, bar([-W / 2, top, pz], [W / 2, top, pz], 0.035, 0.035, 0), null, STEEL_D); k.add(mat.metal, bar([-W / 2, top, fz], [W / 2, top, fz], 0.03, 0.03, 0), null, STEEL_D);
    k.add(mat.steel, gradY(box(1.2, 0.26, 0.64, 0), 0.7, 1), M(-0.24, top - 0.24, -0.02), STEEL); k.add(mat.steel, cylB(0.1, 0.1, 0.24, 8, 0, true), M(-0.24, top - 0.11, -0.12), STEEL_D);
    k.add(mat.glow, box(0.9, 0.028, 0.04, 0), M(-0.24, top - 0.385, 0.2), TUBE);
    info.lights.push({ pos: k.p(-0.24, top - 0.5, 0.25), color: [1.0, 0.86, 0.66], intensity: 12, distance: 7 });
    const items = [['陽春麵', 35], ['餛飩麵', 55], ['榨菜肉絲麵', 60], ['滷肉飯', 35], ['貢丸湯', 30], ['燙青菜', 30], ['滷蛋', 10], ['豆干', 10], ['海帶', 20], ['嘴邊肉', 60]];
    place(k, art('strips', 2.1, 0.5, 300, (c, w, h) => paintStrips(c, w, h, items), items.map(i => i[0] + i[1]).join('')), 0, top - 0.28, fz, { alpha: true });
    bulb(k, 0.86, top - 0.015, fz - 0.2, 0.7, info.lights);
    info.vendorSpot = k.p(-0.3, 0, -D / 2 - 0.45); info.vendorFacing = k.yaw();
    info.customerSpots = [k.p(0.5, 0, D / 2 + 0.8), k.p(-0.6, 0, D / 2 + 0.9)];
    return info;
  }

  // Bamboo steamers for 包子 on a gas cabinet, top lid lifted. Returns { steam }.
  function addSteamerStack(batcher, matrix, { levels = 4 } = {}) {
    const k = new Kit(batcher, matrix), info = { lights: [], steam: [] };
    k.add(mat.metal, gradY(box(0.72, 0.62, 0.62, 0), 0.65, 1), M(0, 0.31, 0), 0xc4c9cc);
    place(k, sign('st-front', 0.6, 0.3, { text: '手工包子', sub: '鮮肉・菜包・饅頭', bg: '#f6efd2', fg: '#b3261c', accent: '#b3261c', style: 'board', font: 'kai', weight: 700 }, 260), 0, 0.36, 0.313);
    k.add(mat.steel, gradY(cyl(0.3, 0.25, 0.12, 14), 0.75, 1), M(0, 0.68, 0), STEEL_D);
    const y0 = 0.74, B = 0xcaa56c, Bd = 0x8e6c3c;
    for (let i = 0; i < levels; i++) {
      k.add(mat.wood, gradY(cyl(0.27, 0.27, 0.1, 14, 0, true), 0.8, 1), M(0, y0 + 0.05 + i * 0.1, 0), B);
      for (const dy of [0.012, 0.088]) k.add(mat.wood, cyl(0.277, 0.277, 0.02, 14, 0, true), M(0, y0 + dy + i * 0.1, 0), Bd);
    }
    const ty = y0 + levels * 0.1;
    k.add(mat.matte, disc(0.262, 14), M(0, ty - 0.03, 0), 0xf0ead8);
    for (let i = 0; i < 7; i++) { const a = i * TAU / 6, r = i === 6 ? 0 : 0.165, x = Math.cos(a) * r, z = Math.sin(a) * r;
      k.add(mat.matte, gradC(sph(0.062, 7, 4), 0xe2d6bc, 0xfffdf6), M(x, ty + 0.012, z, i, 0, 0, 1, 0.78, 1)); k.add(mat.matte, cone(0.014, 0.02, 5), M(x, ty + 0.064, z), 0xf2ead6); }
    { const lk = k.at(M(0, ty + 0.02, -0.27, 0, -0.75));    // lid hinged open at the back
      lk.add(mat.wood, gradY(cone(0.285, 0.09, 14), 0.8, 1), M(0, 0.065, 0.27), 0xb8935a); lk.add(mat.wood, cyl(0.287, 0.287, 0.03, 14, 0, true), M(0, 0.012, 0.27), Bd); lk.add(mat.skinless, disc(0.28, 14), M(0, 0.0, 0.27), 0xc8a878); }
    place(k, card('鮮肉包', '20元', '#fff06a'), -0.2, 0.6, 0.315, { s: 1.2 }); place(k, card('饅頭', '12元', '#ffd0dc'), 0.2, 0.6, 0.315, { s: 1.2 });
    info.steam.push(k.p(0, ty + 0.2, 0));
    return info;
  }

  // 早餐店 front counter with flat-top griddle, toaster and tea urns (2.0 m). Returns { lights, steam, vendorSpot, ... }.
  function addBreakfastGriddle(batcher, matrix, opts = {}) {
    const k = new Kit(batcher, matrix), info = { lights: [], steam: [] }; const W = 2.0, D = 0.7, H = 0.85, T = H + 0.03;
    k.add(mat.paint, gradY(box(W, H, D, 0), 0.7, 1), M(0, H / 2, 0), 0xf0c84a);
    k.add(mat.steel, gradY(box(W + 0.06, 0.03, D + 0.06, 0), 0.8, 1), M(0, H + 0.015, 0), STEEL);
    place(k, sign('bf-front', 1.6, 0.42, { text: '現煎蛋餅', sub: '漢堡・吐司・蘿蔔糕', bg: '#fff3c4', fg: '#d0481e', accent: '#d0481e', style: 'board' }, 240), 0, 0.5, D / 2 + 0.003);
    // griddle
    const gx = -0.5, gy = T + 0.031;
    k.add(mat.metal, gradY(box(0.9, 0.03, 0.5, 0), 0.8, 1), M(gx, T + 0.015, 0), 0x1e1e20);
    k.add(mat.steel, box(0.92, 0.1, 0.015, 0), M(gx, T + 0.05, -0.257), STEEL); for (const s of [-1, 1]) k.add(mat.steel, box(0.015, 0.06, 0.5, 0), M(gx + s * 0.457, T + 0.03, 0), STEEL);
    foodDisc(k, 'eggpancake', 0.11, gx - 0.28, gy + 0.003, -0.08); foodDisc(k, 'eggpancake', 0.11, gx - 0.03, gy + 0.003, 0.1);
    k.add(mat.matte, gradC(cyl(0.03, 0.03, 0.2, 6).rotateZ(Math.PI / 2), 0xe2bc58, 0xf8e08c), M(gx - 0.28, gy + 0.03, 0.17, 0.15));
    for (let i = 0; i < 3; i++) k.add(mat.paint, box(0.16, 0.007, 0.036, 0), M(gx + 0.24, gy + 0.004, -0.17 + i * 0.05, 0.05 * i), i % 2 ? 0x9a3c2e : 0xb85040);
    for (let i = 0; i < 2; i++) k.add(mat.matte, gradY(cyl(0.05, 0.05, 0.016, 8), 0.8, 1), M(gx + 0.33, gy + 0.008, 0.06 + i * 0.12), 0x5a3420);
    for (let i = 0; i < 4; i++) { const x = gx + 0.1 + (i % 2) * 0.085, z = -0.16 + (i >> 1) * 0.065; k.add(mat.matte, box(0.07, 0.018, 0.05, 0), M(x, gy + 0.009, z), 0xf4efe0); k.add(mat.matte, floorQuad(0.064, 0.044, 0), M(x, gy + 0.0185, z), 0xd9a548); }
    k.add(mat.steel, box(0.09, 0.004, 0.11, 0), M(gx + 0.12, gy + 0.012, 0.2, -0.4), STEEL); k.add(mat.wood, bar([gx + 0.14, gy + 0.014, 0.25], [gx + 0.22, gy + 0.07, 0.38], 0.022, 0.022, 0), null, 0x8a5a36);
    guard(k, gx - 0.46, gx + 0.46, T, D / 2 - 0.02, { h: 0.28, zBack: 0.2 });
    // toaster
    k.add(mat.steel, gradY(box(0.3, 0.2, 0.18, 0), 0.7, 1), M(0.2, T + 0.1, -0.16), STEEL);
    for (const s of [-1, 1]) { k.add(mat.matte, floorQuad(0.22, 0.03, 0), M(0.2, T + 0.2015, -0.16 + s * 0.04), 0x1a1a1a); k.add(mat.matte, gradY(box(0.11, 0.1, 0.016, 0), 0.9, 1), M(0.2 + s * 0.03, T + 0.22 + (s > 0 ? 0.02 : 0), -0.16 + s * 0.04), 0xe2b06c); }
    // eggs + sauces
    k.add(mat.matte, box(0.17, 0.05, 0.12, 0), M(0.1, T + 0.025, 0.18), 0xb8a888);
    for (let i = 0; i < 6; i++) k.add(mat.matte, gradC(sph(0.022, 6, 4), 0xd8b890, 0xf4e0c4), M(0.05 + (i % 3) * 0.05, T + 0.065, 0.155 + (i > 2 ? 0.05 : 0), 0, 0, 0, 1, 1.25, 1));
    bottle(k, 0.27, T, 0.2, 0xc8281e, 0xf4f2ea, 0.18, 0.026); bottle(k, 0.34, T, 0.24, 0xf2e6b0, 0xc8281e, 0.18, 0.026); bottle(k, 0.33, T, 0.14, 0x4a2a14, 0xf2c230, 0.18, 0.026);
    // urns
    ['紅茶', '奶茶', '豆漿'].forEach((n, i) => {
      const x = 0.52 + i * 0.2, z = -0.1;
      k.add(mat.steel, gradY(cyl(0.092, 0.092, 0.36, 12, 0, true), 0.65, 1), M(x, T + 0.21, z), STEEL); k.add(mat.steel, cyl(0.06, 0.08, 0.03, 8, 0, true), M(x, T + 0.015, z), STEEL_D);
      k.add(mat.steel, dome(0.094, 12, 2), M(x, T + 0.39, z, 0, 0, 0, 1, 0.45, 1), STEEL); k.add(mat.plastic, cyl(0.015, 0.02, 0.03, 6), M(x, T + 0.445, z), DARK);
      k.add(mat.plastic, box(0.025, 0.03, 0.05, 0), M(x, T + 0.08, z + 0.11), DARK);
      place(k, card(n, '', '#fff06a'), x, T + 0.25, z + 0.097, { s: 0.9 });
    });
    for (let i = 0; i < 2; i++) k.add(mat.plastic, gradY(cyl(0.042, 0.032, 0.26, 8), 0.8, 1), M(0.6 + i * 0.1, T + 0.13, 0.22), 0xf4f4f0);
    paperBags(k, 0.86, T, 0.2, 0.1);
    // frame, tube light, menu
    const top = 2.08, pz = -D / 2 + 0.03, fz = D / 2 + 0.04;
    for (const sx of [-1, 1]) { k.add(mat.metal, bar([sx * (W / 2 - 0.03), T, pz], [sx * (W / 2 - 0.03), top, pz], 0.032, 0.032, 0), null, STEEL_D); k.add(mat.metal, bar([sx * (W / 2 - 0.03), top, pz], [sx * (W / 2 - 0.03), top, fz], 0.028, 0.028, 0), null, STEEL_D); }
    k.add(mat.metal, bar([-W / 2, top, fz], [W / 2, top, fz], 0.028, 0.028, 0), null, STEEL_D); k.add(mat.metal, bar([-W / 2, top, pz], [W / 2, top, pz], 0.032, 0.032, 0), null, STEEL_D);
    k.add(mat.glow, box(1.2, 0.028, 0.04, 0), M(-0.1, top - 0.04, fz - 0.06), TUBE);
    info.lights.push({ pos: k.p(-0.1, top - 0.2, fz - 0.1), color: [1.0, 0.88, 0.7], intensity: 11, distance: 7 });
    hangMenu(k, menu('bf', 0.5, 0.56, { title: '早安！', items: [['原味蛋餅', 30], ['起司蛋餅', 40], ['蘿蔔糕', 30], ['豬肉漢堡', 40], ['奶酥厚片', 30], ['紅茶・奶茶', 20]], note: '加蛋 +10' }), 0.62, top - 0.42, fz, top);
    info.steam.push(k.p(gx, gy + 0.15, 0));
    info.vendorSpot = k.p(-0.3, 0, -D / 2 - 0.45); info.vendorFacing = k.yaw();
    info.customerSpots = [k.p(-0.4, 0, D / 2 + 0.8), k.p(0.5, 0, D / 2 + 0.9)];
    return info;
  }

  function addNewspaperRack(batcher, matrix, { title = '霧雨日報' } = {}) {
    const k = new Kit(batcher, matrix); const a = art('np:' + title, 0.34, 0.26, 300, (c, w, h) => paintNewspaper(c, w, h, title), title);
    for (const sx of [-1, 1]) { k.add(mat.metal, bar([sx * 0.24, 0, 0.16], [sx * 0.24, 1.0, -0.14], 0.02, 0.02, 0), null, 0x3a3d40); k.add(mat.metal, bar([sx * 0.24, 0, -0.18], [sx * 0.24, 0.7, -0.06], 0.02, 0.02, 0), null, 0x3a3d40); }
    for (let i = 0; i < 3; i++) {
      const y = 0.22 + i * 0.27, z = 0.1 - i * 0.08; const sk = k.at(M(0, y, z, 0, 0.5));
      sk.add(mat.metal, box(0.5, 0.012, 0.3, 0), null, 0x3a3d40); sk.add(mat.metal, box(0.5, 0.04, 0.012, 0), M(0, 0.02, 0.15), 0x3a3d40);
      sk.add(mat.matte, gradY(box(0.36, 0.03 + i * 0.008, 0.27, 0), 0.85, 1), M((i - 1) * 0.02, 0.022, 0), 0xe6e1d2);
      sk.add(atlas.matte(a.r), atlas.quad(a.r, 0.34, 0.26), M((i - 1) * 0.02, 0.04 + i * 0.008, 0, 0, -Math.PI / 2));
    }
  }

  // Bucket of wet courtesy umbrellas by a shop door.
  function addUmbrellaStand(batcher, matrix, { n = 4, seed = 1, label = '愛心傘' } = {}) {
    const k = new Kit(batcher, matrix), rng = new RNG(seed * 17 + 5);
    k.add(mat.skinless, gradY(cyl(0.16, 0.14, 0.42, 10, 0, true), 0.7, 1), M(0, 0.21, 0), 0x8a9296);
    k.add(mat.metal, disc(0.14, 10), M(0, 0.01, 0), 0x3a3d40);
    place(k, card(label, '', '#fff06a'), 0, 0.26, 0.156, { s: 1.3 });
    const cols = [0x1f5fae, 0xc8281e, 0x26282a, 0xf2c230, 0x2f8a56, 0xd8d8d8];
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rng.range(-0.3, 0.3), lean = rng.range(0.08, 0.2); const uk = k.at(M(Math.cos(a) * 0.06, 0.03, Math.sin(a) * 0.06, -a + Math.PI / 2, lean));
      uk.add(mat.cloth, gradY(cyl(0.03, 0.01, 0.6, 6, 0, true), 0.8, 1), M(0, 0.32, 0), rng.pick(cols));
      uk.add(mat.plastic, box(0.014, 0.14, 0.014, 0), M(0, 0.69, 0), DARK); uk.add(mat.plastic, box(0.014, 0.014, 0.06, 0), M(0, 0.76, 0.025), DARK);
    }
  }

  function addHangingBulb(batcher, matrix, { drop = 0.3 } = {}) { const k = new Kit(batcher, matrix), lights = []; bulb(k, 0, 0, 0, drop, lights); return { lights }; }

  return {
    CART_KINDS: Object.keys(CARTS),
    addCart, addStool, addFoldingTable, addCrate, addCardboardBoxes, addBucket, addGasCylinder, addParasol, addMenuBoard, addCooler, addTrolley,
    addFruitDisplay, addNoodleStation, addSteamerStack, addBreakfastGriddle, addNewspaperRack, addUmbrellaStand, addHangingBulb,
  };
}
