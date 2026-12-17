// Procedural townspeople for 雨日知更街.
// One SkinnedMesh per person (lofted body, vertex-coloured clothing, canvas-painted face atlas), plus an optional
// clear-umbrella canopy mesh. Characters face +Z, feet on y = 0, units are metres. Left side of the body is +X.
import * as THREE from 'three';
import { RNG, clamp, lerp, smoothstep, TAU } from '../lib/util.js';
import { makeCanvas } from '../lib/tex.js';

// ---------------------------------------------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------------------------------------------
const col = (hex) => { if (Array.isArray(hex)) return hex; const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const cmul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const cmix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHITE = [1, 1, 1];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Hermite interpolation through a table (xs ascending).
function interp(xs, ys, x) {
  const n = xs.length; if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
  let k = 0; while (k < n - 2 && x > xs[k + 1]) k++;
  const x0 = xs[k], x1 = xs[k + 1], h = x1 - x0, t = (x - x0) / h;
  const m0 = k > 0 ? (ys[k + 1] - ys[k - 1]) / (x1 - xs[k - 1]) : (ys[k + 1] - ys[k]) / h;
  const m1 = k < n - 2 ? (ys[k + 2] - ys[k]) / (xs[k + 2] - x0) : (ys[k + 1] - ys[k]) / h;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * ys[k] + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * ys[k + 1] + (t3 - t2) * h * m1;
}

// ---------------------------------------------------------------------------------------------------------------
// atlas layout (2048², 512 cells). Cells 0-11 and 13-15 are faces; cell 12 holds the white texel block and pattern swatches
// ---------------------------------------------------------------------------------------------------------------
const ATLAS = 2048, CELL = 512;
const faceCell = (i) => (i < 12 ? i : i + 1);
const cellXY = (c) => [(c % 4) * CELL, Math.floor(c / 4) * CELL];
const px2uv = (x, y) => [x / ATLAS, 1 - y / ATLAS];
const WHITE_UV = px2uv(60, 3 * CELL + 128);
const SWATCH = { // pixel rects {x,y,w,h}
  bag: { x: 256 + 8, y: 3 * CELL + 8, w: 240, h: 240 },
  plaid: { x: 8, y: 3 * CELL + 256 + 8, w: 240, h: 240 },
  floral: { x: 256 + 8, y: 3 * CELL + 256 + 8, w: 240, h: 240 },
  breton: { x: 128 + 8, y: 3 * CELL + 8, w: 104, h: 240 },
};
const swUV = (name, u, v) => { const r = SWATCH[name]; return px2uv(r.x + clamp(u) * r.w, r.y + (1 - clamp(v)) * r.h); };

// ---- face painting -------------------------------------------------------------------------------------------
const FACES = [
  /* 0 young woman, soft crease  */ { skin: '#efc9ad', g: 'f', age: 0.0, eyeW: 1.06, eyeH: 1.12, tilt: 0.10, lid: 'crease', brow: 0.78, browTilt: 0.04, lip: '#cf8d84', blush: 0.26, smile: 0.35, lash: 1.0 },
  /* 1 young woman, monolid      */ { skin: '#f1cdb3', g: 'f', age: 0.0, eyeW: 1.0, eyeH: 0.98, tilt: 0.16, lid: 'mono', brow: 0.72, browTilt: 0.02, lip: '#cc8a84', blush: 0.20, smile: 0.15, lash: 1.0 },
  /* 2 young woman, sun-kissed   */ { skin: '#e6bb9c', g: 'f', age: 0.0, eyeW: 1.08, eyeH: 1.08, tilt: 0.12, lid: 'crease', brow: 0.85, browTilt: 0.05, lip: '#c4817a', blush: 0.24, smile: 0.55, lash: 0.9 },
  /* 3 young man, monolid        */ { skin: '#ecc5a6', g: 'm', age: 0.0, eyeW: 0.98, eyeH: 0.86, tilt: 0.14, lid: 'mono', brow: 1.2, browTilt: 0.08, lip: '#c08a7a', blush: 0.08, smile: 0.2, lash: 0.7 },
  /* 4 young man, inner crease   */ { skin: '#e3b693', g: 'm', age: 0.05, eyeW: 1.0, eyeH: 0.9, tilt: 0.10, lid: 'crease', brow: 1.3, browTilt: 0.06, lip: '#b98272', blush: 0.06, smile: 0.4, lash: 0.7 },
  /* 5 mum                       */ { skin: '#efcbb0', g: 'f', age: 0.3, eyeW: 1.0, eyeH: 0.98, tilt: 0.10, lid: 'crease', brow: 0.8, browTilt: 0.03, lip: '#c9777a', blush: 0.16, smile: 0.45, lash: 0.9 },
  /* 6 office woman              */ { skin: '#efcbb1', g: 'f', age: 0.2, eyeW: 1.0, eyeH: 0.94, tilt: 0.15, lid: 'mono', brow: 0.75, browTilt: 0.05, lip: '#c4575c', blush: 0.14, smile: 0.1, lash: 1.1 },
  /* 7 office man                */ { skin: '#e8be9e', g: 'm', age: 0.35, eyeW: 0.96, eyeH: 0.82, tilt: 0.10, lid: 'mono', brow: 1.25, browTilt: 0.05, lip: '#b78474', blush: 0.04, smile: 0.1, lash: 0.6 },
  /* 8 vendor man, tanned        */ { skin: '#cf9a74', g: 'm', age: 0.5, eyeW: 0.98, eyeH: 0.8, tilt: 0.08, lid: 'crease', brow: 1.4, browTilt: 0.03, lip: '#a8715f', blush: 0.05, smile: 0.6, lash: 0.6, stubble: 0.18 },
  /* 9 grandma                   */ { skin: '#e4b999', g: 'f', age: 0.95, eyeW: 0.92, eyeH: 0.72, tilt: 0.06, lid: 'crease', brow: 0.6, browTilt: 0.0, lip: '#b87770', blush: 0.14, smile: 0.7, lash: 0.5, browCol: '#6b625c' },
  /* 10 grandpa                  */ { skin: '#cc9870', g: 'm', age: 1.0, eyeW: 0.9, eyeH: 0.66, tilt: 0.04, lid: 'crease', brow: 1.1, browTilt: 0.0, lip: '#a06e5e', blush: 0.04, smile: 0.3, lash: 0.5, browCol: '#8d8782' },
  /* 11 child                    */ { skin: '#f3d2ba', g: 'f', age: -0.4, eyeW: 1.16, eyeH: 1.3, tilt: 0.06, lid: 'mono', brow: 0.6, browTilt: -0.02, lip: '#d6918a', blush: 0.34, smile: 0.6, lash: 0.8 },
  /* 12 teen girl                */ { skin: '#eec8ad', g: 'f', age: -0.1, eyeW: 1.08, eyeH: 1.16, tilt: 0.12, lid: 'mono', brow: 0.7, browTilt: 0.02, lip: '#d0908a', blush: 0.24, smile: 0.3, lash: 0.9 },
  /* 13 teen boy                 */ { skin: '#e9c1a2', g: 'm', age: -0.1, eyeW: 1.02, eyeH: 0.96, tilt: 0.12, lid: 'mono', brow: 1.05, browTilt: 0.06, lip: '#c18b7c', blush: 0.1, smile: 0.25, lash: 0.7 },
  /* 14 vendor auntie            */ { skin: '#e2b592', g: 'f', age: 0.6, eyeW: 0.96, eyeH: 0.84, tilt: 0.08, lid: 'crease', brow: 0.7, browTilt: 0.02, lip: '#bd6f6c', blush: 0.16, smile: 0.65, lash: 0.7 },
];
const FACE_SLOTS = FACES.length;   // 15 painted cells

// Feature landmarks shared by the painter and the head geometry (t = 0 chin .. 1 crown; fx = x / headHalfWidth).
const LM = { eyeT: 0.475, eyeX: 0.40, browT: 0.575, noseT: 0.365, mouthT: 0.222, mapW: 1.06 };

function paintFace(ctx, x0, y0, S, f, rng) {
  const U = S * 0.5 / LM.mapW;                       // pixels per half-head-width
  const X = (fx) => x0 + S * 0.5 + fx * U;
  const Y = (t) => y0 + S * (1 - (0.02 + 0.96 * t));
  const young = f.age <= 0.1, kid = f.age < -0.2;
  const eyeT = LM.eyeT - (kid ? 0.03 : 0), mouthT = LM.mouthT + (kid ? 0.005 : 0);
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, S, S); ctx.clip();
  ctx.fillStyle = f.skin; ctx.fillRect(x0, y0, S, S);
  const soft = (fx, t, rx, ry, rgba0, rgba1 = null) => {
    const cx = X(fx), cy = Y(t); ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * U); g.addColorStop(0, rgba0); g.addColorStop(1, rgba1 || rgba0.replace(/[\d.]+\)$/, '0)'));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx * U, 0, TAU); ctx.fill(); ctx.restore();
  };
  // soft painterly modelling (all fades back to the flat skin tone before |fx| ≈ 0.8 so the seam stays invisible)
  soft(0, 0.70, 0.55, 0.30, 'rgba(255,246,236,0.16)');                                  // forehead light
  for (const s of [-1, 1]) {
    soft(s * LM.eyeX, eyeT + 0.01, 0.30, 0.20, 'rgba(150,84,70,0.13)');                 // eye socket warmth
    soft(s * 0.50, 0.325, 0.30, 0.22, `rgba(236,116,110,${f.blush})`);                  // blush
    soft(s * 0.20, 0.40, 0.10, 0.20, 'rgba(140,84,66,0.07)');                           // side of nose
  }
  soft(0, 0.42, 0.055, 0.24, 'rgba(255,250,240,0.20)');                                 // nose bridge light
  soft(0, 0.16, 0.20, 0.07, 'rgba(140,80,64,0.12)');                                    // under lower lip
  if (f.stubble) { soft(0, 0.19, 0.52, 0.26, `rgba(70,74,84,${f.stubble})`); }
  // nose: tip shadow + nostrils
  soft(0, LM.noseT - 0.028, 0.13, 0.035, 'rgba(120,60,48,0.30)');
  for (const s of [-1, 1]) soft(s * 0.072, LM.noseT - 0.022, 0.034, 0.02, 'rgba(84,40,34,0.50)');
  soft(-0.02, LM.noseT + 0.012, 0.05, 0.03, 'rgba(255,255,255,0.22)');
  // age lines
  if (f.age > 0.25) {
    const a = Math.min(1, (f.age - 0.2) * 1.1); ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(120,70,56,${0.34 * a})`; ctx.lineWidth = S * 0.006;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(X(s * 0.15), Y(LM.noseT + 0.0)); ctx.quadraticCurveTo(X(s * 0.30), Y(0.30), X(s * 0.30), Y(mouthT - 0.03)); ctx.stroke();      // nasolabial
      ctx.beginPath(); ctx.moveTo(X(s * 0.22), Y(eyeT - 0.065)); ctx.quadraticCurveTo(X(s * 0.40), Y(eyeT - 0.09), X(s * 0.56), Y(eyeT - 0.06)); ctx.stroke();  // eye bag
      if (f.age > 0.7) for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(X(s * 0.60), Y(eyeT + 0.005 - k * 0.012)); ctx.lineTo(X(s * 0.70), Y(eyeT + 0.02 - k * 0.026)); ctx.stroke(); }
    }
    if (f.age > 0.6) { ctx.strokeStyle = `rgba(120,70,56,${0.22 * a})`; for (const t of [0.665, 0.705, 0.745]) { ctx.beginPath(); ctx.moveTo(X(-0.36), Y(t)); ctx.quadraticCurveTo(X(0), Y(t + 0.012), X(0.36), Y(t)); ctx.stroke(); } }
  }
  // brows
  const browCol = f.browCol || (f.g === 'm' ? '#1d1614' : '#2a1d19');
  for (const s of [-1, 1]) {
    const w = 0.40 * U, th = 0.052 * U * f.brow, cx = X(s * (LM.eyeX + 0.02)), cy = Y(eyeT + (LM.browT - LM.eyeT) * (kid ? 0.92 : 1));
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, 1); ctx.rotate(-f.browTilt);
    ctx.fillStyle = browCol; ctx.globalAlpha = 0.9; ctx.shadowColor = browCol; ctx.shadowBlur = S * 0.006;
    ctx.beginPath(); ctx.moveTo(-w / 2, th * 0.55); ctx.quadraticCurveTo(-w / 2 - th * 0.3, -th * 0.2, -w / 2 + th * 0.4, -th * 0.6);
    ctx.quadraticCurveTo(w * 0.12, -th * 1.0, w / 2, -th * 0.15);
    ctx.quadraticCurveTo(w * 0.12, th * 0.05, -w / 2, th * 0.55); ctx.fill(); ctx.restore();
  }
  // eyes
  for (const s of [-1, 1]) {
    const w = 0.43 * U * f.eyeW, h = 0.205 * U * f.eyeH; const cx = X(s * LM.eyeX), cy = Y(eyeT);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s, 1); ctx.rotate(-f.tilt * 0.55);
    const inX = -w / 2, outX = w / 2, inY = h * 0.20, outY = -h * 0.12;
    const upper = () => ctx.bezierCurveTo(-w * 0.30, -h * 0.56, w * 0.16, -h * 0.70, outX, outY);
    ctx.beginPath(); ctx.moveTo(inX, inY); upper(); ctx.bezierCurveTo(w * 0.30, h * 0.42, -w * 0.20, h * 0.48, inX, inY);
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#f4eeea'; ctx.fillRect(-w, -h * 1.5, 2 * w, 3 * h);
    const ir = h * 0.60, ix = -w * 0.01, iy = -h * 0.08;
    let g = ctx.createRadialGradient(ix, iy + ir * 0.35, ir * 0.05, ix, iy, ir);
    g.addColorStop(0, '#7a4c2a'); g.addColorStop(0.5, '#43281a'); g.addColorStop(0.86, '#1f130d'); g.addColorStop(1, '#0e0806');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, TAU); ctx.fill();
    ctx.fillStyle = '#090504'; ctx.beginPath(); ctx.arc(ix, iy, ir * 0.44, 0, TAU); ctx.fill();
    g = ctx.createLinearGradient(0, -h * 0.7, 0, h * 0.12); g.addColorStop(0, 'rgba(36,18,18,0.62)'); g.addColorStop(1, 'rgba(36,18,18,0)');
    ctx.fillStyle = g; ctx.fillRect(-w, -h * 1.5, 2 * w, 3 * h);
    ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.beginPath(); ctx.arc(ix - s * ir * 0.34, iy - ir * 0.30, ir * 0.20, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(ix + s * ir * 0.30, iy + ir * 0.34, ir * 0.09, 0, TAU); ctx.fill();
    ctx.restore();
    // upper lash line with a small outer wing
    const T = 0.20 * f.lash;
    ctx.fillStyle = '#1a1110'; ctx.beginPath(); ctx.moveTo(inX - w * 0.025, inY + h * 0.05);
    ctx.bezierCurveTo(-w * 0.30, -h * 0.56, w * 0.16, -h * 0.70, outX + w * 0.07 * f.lash, outY - h * 0.16 * f.lash);
    ctx.bezierCurveTo(w * 0.18, -h * (0.74 + T), -w * 0.32, -h * (0.60 + T), inX - w * 0.025, inY + h * 0.05); ctx.fill();
    // lower lid hint
    ctx.strokeStyle = 'rgba(92,48,40,0.42)'; ctx.lineWidth = Math.max(1, h * 0.06); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(outX, outY); ctx.bezierCurveTo(w * 0.30, h * 0.42, -w * 0.02, h * 0.46, -w * 0.16, h * 0.40); ctx.stroke();
    if (f.lid === 'crease') { ctx.strokeStyle = 'rgba(110,60,50,0.45)'; ctx.lineWidth = Math.max(1, h * 0.06); ctx.beginPath(); ctx.moveTo(-w * 0.30, -h * 0.60); ctx.bezierCurveTo(-w * 0.06, -h * 0.98, w * 0.26, -h * 0.96, outX + w * 0.02, outY - h * 0.34); ctx.stroke(); }
    else { ctx.fillStyle = 'rgba(255,240,228,0.10)'; ctx.beginPath(); ctx.ellipse(0, -h * 0.95, w * 0.42, h * 0.3, 0, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  // mouth
  {
    const w = 0.40 * U * (f.g === 'm' ? 1.04 : 0.94) * (kid ? 0.86 : 1), cx = X(0), cy = Y(mouthT); const full = f.g === 'm' ? 0.8 : 1.0;
    const hu = w * 0.12 * full, hl = w * 0.17 * full, cyc = -w * 0.07 * f.smile; const m = new THREE.Color(f.lip), sk = new THREE.Color(f.skin);
    const lipC = f.g === 'm' ? m.clone().lerp(sk, 0.55) : m; const hex = (c, k = 1) => `rgb(${Math.round(c.r * 255 * k)},${Math.round(c.g * 255 * k)},${Math.round(c.b * 255 * k)})`;
    ctx.save(); ctx.translate(cx, cy);
    ctx.fillStyle = hex(lipC, 1.04); ctx.beginPath(); ctx.moveTo(-w / 2, cyc); ctx.quadraticCurveTo(0, w * 0.05 * f.smile + hl * 2.1, w / 2, cyc); ctx.quadraticCurveTo(0, w * 0.06 * f.smile, -w / 2, cyc); ctx.fill();
    ctx.fillStyle = hex(lipC, 0.88); ctx.beginPath(); ctx.moveTo(-w / 2, cyc); ctx.quadraticCurveTo(-w * 0.26, -hu * 0.9, -w * 0.10, -hu); ctx.quadraticCurveTo(0, -hu * 0.55, w * 0.10, -hu); ctx.quadraticCurveTo(w * 0.26, -hu * 0.9, w / 2, cyc); ctx.quadraticCurveTo(0, w * 0.07 * f.smile, -w / 2, cyc); ctx.fill();
    ctx.strokeStyle = 'rgba(96,36,36,0.85)'; ctx.lineWidth = Math.max(1.2, w * 0.022); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-w / 2 - w * 0.02, cyc - w * 0.012 * f.smile); ctx.quadraticCurveTo(0, w * 0.075 * f.smile + w * 0.01, w / 2 + w * 0.02, cyc - w * 0.012 * f.smile); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.beginPath(); ctx.ellipse(-w * 0.05, hl * 0.62, w * 0.14, hl * 0.2, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // a few loose brush marks so the skin doesn't look airbrushed
  for (let i = 0; i < 14; i++) {
    const fx = rng.range(-0.6, 0.6), t = rng.range(0.08, 0.80); if (Math.abs(t - eyeT) < 0.06 && Math.abs(Math.abs(fx) - LM.eyeX) < 0.26) continue;
    ctx.strokeStyle = rng.chance(0.5) ? 'rgba(255,244,232,0.05)' : 'rgba(170,96,76,0.035)'; ctx.lineWidth = S * rng.range(0.012, 0.03); ctx.lineCap = 'round';
    const x = X(fx), y = Y(t), a = rng.range(-0.6, 0.6), L = S * rng.range(0.03, 0.07);
    ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * L, y - Math.sin(a) * L); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke();
  }
  ctx.restore();
}

function paintAtlas() {
  const c = makeCanvas(ATLAS); const ctx = c.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, ATLAS, ATLAS);
  const rng = new RNG(4242);
  for (let slot = 0; slot < FACE_SLOTS; slot++) { const [x, y] = cellXY(faceCell(slot)); paintFace(ctx, x, y, CELL, FACES[slot], rng); }
  // red-white striped market bag
  { const r = SWATCH.bag; ctx.fillStyle = '#f4f0ea'; ctx.fillRect(r.x - 8, r.y - 8, 256, 256); ctx.fillStyle = '#d8453c'; for (let i = 0; i < 12; i++) ctx.fillRect(r.x - 8 + i * 256 / 12, r.y - 8, 256 / 24, 256); }
  // plaid flannel
  { const r = SWATCH.plaid; ctx.fillStyle = '#b8463c'; ctx.fillRect(r.x - 8, r.y - 8, 256, 256);
    for (let i = 0; i < 8; i++) { ctx.fillStyle = 'rgba(30,34,48,0.55)'; ctx.fillRect(r.x - 8 + i * 32, r.y - 8, 14, 256); ctx.fillRect(r.x - 8, r.y - 8 + i * 32, 256, 14); ctx.fillStyle = 'rgba(245,235,210,0.5)'; ctx.fillRect(r.x - 8 + i * 32 + 22, r.y - 8, 2, 256); ctx.fillRect(r.x - 8, r.y - 8 + i * 32 + 22, 256, 2); } }
  // auntie floral
  { const r = SWATCH.floral; ctx.fillStyle = '#6d4a86'; ctx.fillRect(r.x - 8, r.y - 8, 256, 256); const fr = new RNG(77);
    for (let i = 0; i < 70; i++) { const x = r.x + fr.range(0, r.w), y = r.y + fr.range(0, r.h), s = fr.range(5, 10); ctx.fillStyle = fr.pick(['#f0c8d8', '#f4e2a0', '#e58aa8', '#ffffff', '#9fd0b0']);
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(x + Math.cos(k * 1.257) * s * 0.6, y + Math.sin(k * 1.257) * s * 0.6, s * 0.42, 0, TAU); ctx.fill(); } ctx.fillStyle = '#e0a030'; ctx.beginPath(); ctx.arc(x, y, s * 0.3, 0, TAU); ctx.fill(); } }
  // breton stripes (white / navy)
  { const r = SWATCH.breton; ctx.fillStyle = '#f2f0ea'; ctx.fillRect(r.x - 8, r.y - 8, 120, 256); ctx.fillStyle = '#27365a'; for (let i = 0; i < 14; i++) ctx.fillRect(r.x - 8, r.y - 8 + i * 256 / 14 + 3, 120, 256 / 14 * 0.42); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

// ---------------------------------------------------------------------------------------------------------------
// skinned geometry accumulation
// ---------------------------------------------------------------------------------------------------------------
const BN = ['hips', 'spine', 'chest', 'neck', 'head', 'uaL', 'faL', 'haL', 'uaR', 'faR', 'haR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR', 'propR', 'propL', 'ground'];
const B = Object.fromEntries(BN.map((n, i) => [n, i]));
const W1 = (b) => [[b, 1]];
const W2 = (a, b, t) => (t <= 0 ? [[a, 1]] : t >= 1 ? [[b, 1]] : [[a, 1 - t], [b, t]]);

class SkinGeo {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.si = []; this.sw = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  // verts: [{ p:[x,y,z], c:[r,g,b], w:[[bone,weight]..], uv?:[u,v], k?:shade multiplier, share?:index }]
  part({ verts, tris }, { shade = 0.22, invert = false } = {}) {
    const n = verts.length, base = this.count; const nrm = new Float32Array(n * 3);
    for (let t = 0; t < tris.length; t += 3) {
      if (invert) { const tmp = tris[t + 1]; tris[t + 1] = tris[t + 2]; tris[t + 2] = tmp; }
      const a = tris[t], b = tris[t + 1], c = tris[t + 2]; const A = verts[a].p, Bp = verts[b].p, Cp = verts[c].p;
      const ux = Bp[0] - A[0], uy = Bp[1] - A[1], uz = Bp[2] - A[2], vx = Cp[0] - A[0], vy = Cp[1] - A[1], vz = Cp[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const i of [a, b, c]) { const j = verts[i].share ?? i; nrm[j * 3] += nx; nrm[j * 3 + 1] += ny; nrm[j * 3 + 2] += nz; }
    }
    for (let i = 0; i < n; i++) {
      const v = verts[i], j = v.share ?? i; let nx = nrm[j * 3], ny = nrm[j * 3 + 1], nz = nrm[j * 3 + 2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const k = (1 - shade + shade * (ny * 0.5 + 0.5) * 1.25) * (v.k ?? 1);       // baked sky-occlusion: undersides go darker
      this.pos.push(v.p[0], v.p[1], v.p[2]); this.nor.push(nx, ny, nz); this.col.push(v.c[0] * k, v.c[1] * k, v.c[2] * k);
      const uv = v.uv || WHITE_UV; this.uv.push(uv[0], uv[1]);
      const w = v.w; let s = 0; for (let q = 0; q < w.length && q < 4; q++) s += w[q][1];
      for (let q = 0; q < 4; q++) { if (q < w.length) { this.si.push(w[q][0]); this.sw.push(w[q][1] / s); } else { this.si.push(0); this.sw.push(0); } }
    }
    for (let t = 0; t < tris.length; t++) this.idx.push(base + tris[t]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx); return g;
  }
}

// Loft a surface through rings. ring = { pts:[[x,y,z]..], c: colour | (i,p)=>colour, w: weights | (i,p)=>weights, uv?: (i,p,frac)=>[u,v], k?: number | (i,p)=>number }
function loft(rings, { closed = true, capStart = false, capEnd = false, seam = false, flip = null, double = false, innerK = 0.6 } = {}) {
  const n = rings[0].pts.length; const cols = (closed && seam) ? n + 1 : n; const verts = [], tris = [];
  const val = (f, i, p, fr) => (typeof f === 'function' ? f(i, p, fr) : f);
  for (let j = 0; j < rings.length; j++) {
    const r = rings[j];
    for (let i = 0; i < cols; i++) {
      const ii = i % n, p = r.pts[ii]; const v = { p, c: val(r.c, ii, p), w: val(r.w, ii, p), k: val(r.k, ii, p) };
      if (r.uv) v.uv = val(r.uv, i, p, i / (closed ? n : n - 1));
      if (seam && closed && i === n) v.share = j * cols;
      verts.push(v);
    }
  }
  const wrap = closed && !seam; const quads = closed ? n : n - 1;
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < quads; i++) {
    const i1 = wrap ? (i + 1) % n : i + 1; const a = j * cols + i, b = j * cols + i1, c = (j + 1) * cols + i, d = (j + 1) * cols + i1;
    tris.push(a, b, c, b, d, c);
  }
  const cap = (j, start) => {
    const r = rings[j]; const ctr = [0, 0, 0]; for (const p of r.pts) { ctr[0] += p[0] / n; ctr[1] += p[1] / n; ctr[2] += p[2] / n; }
    const ci = verts.length; verts.push({ p: ctr, c: val(r.c, 0, ctr), w: val(r.w, 0, ctr), k: val(r.k, 0, ctr), uv: r.uv ? val(r.uv, 0, ctr, 0) : undefined });
    for (let i = 0; i < n; i++) { const a = j * cols + i, b = j * cols + (wrap ? (i + 1) % n : i + 1); if (start) tris.push(ci, b, a); else tris.push(ci, a, b); }
  };
  if (capStart) cap(0, true); if (capEnd) cap(rings.length - 1, false);
  // orientation: closed lofts are auto-oriented outwards; open sheets use `flip`
  let doFlip = flip === true;
  if (flip === null && closed && rings.length > 1) {
    let s = 0;
    for (let j = 0; j < rings.length - 1; j++) {
      const r = rings[j]; const ctr = [0, 0, 0]; for (const p of r.pts) { ctr[0] += p[0] / n; ctr[1] += p[1] / n; ctr[2] += p[2] / n; }
      const r2 = rings[j + 1]; const ctr2 = [0, 0, 0]; for (const p of r2.pts) { ctr2[0] += p[0] / n; ctr2[1] += p[1] / n; ctr2[2] += p[2] / n; }
      const mid = mul3(add3(ctr, ctr2), 0.5);
      for (let i = 0; i < n; i += 1) { const A = r.pts[i], Bp = r.pts[(i + 1) % n], Cp = r2.pts[i]; const nn = cross3(sub3(Bp, A), sub3(Cp, A)); s += dot3(nn, sub3(mul3(add3(add3(A, Bp), Cp), 1 / 3), mid)); }
    }
    doFlip = s < 0;
  }
  if (doFlip) for (let t = 0; t < tris.length; t += 3) { const tmp = tris[t + 1]; tris[t + 1] = tris[t + 2]; tris[t + 2] = tmp; }
  if (double) {
    const nv = verts.length, nt = tris.length;
    for (let i = 0; i < nv; i++) { const v = verts[i]; verts.push({ p: v.p, c: v.c, w: v.w, uv: v.uv, k: (v.k ?? 1) * innerK }); }
    for (let t = 0; t < nt; t += 3) tris.push(tris[t] + nv, tris[t + 2] + nv, tris[t + 1] + nv);
  }
  return { verts, tris };
}

// circle / ellipse ring around `c` in the plane spanned by u, v
const ringUV = (c, u, v, ru, rv, n, phase = 0) => { const r = []; for (let i = 0; i < n; i++) { const a = phase + i / n * TAU, ca = Math.cos(a) * ru, sa = Math.sin(a) * rv; r.push([c[0] + u[0] * ca + v[0] * sa, c[1] + u[1] * ca + v[1] * sa, c[2] + u[2] * ca + v[2] * sa]); } return r; };

// Tube along a polyline. r may be a number or (t 0..1) => radius or [ru, rv] via rFn returning array.
function tube(points, r, color, w, { sides = 5, caps = true, hint = [0.31, 0.2, 0.93] } = {}) {
  const m = points.length; const rings = []; let nrm = null;
  for (let i = 0; i < m; i++) {
    const t = norm3(sub3(points[Math.min(m - 1, i + 1)], points[Math.max(0, i - 1)]));
    if (!nrm) { nrm = norm3(cross3(t, Math.abs(dot3(t, hint)) > 0.95 ? [1, 0, 0] : hint)); } else { nrm = norm3(sub3(nrm, mul3(t, dot3(nrm, t)))); }
    const bn = cross3(t, nrm); const rr = typeof r === 'function' ? r(i / (m - 1)) : r; const ru = Array.isArray(rr) ? rr[0] : rr, rv = Array.isArray(rr) ? rr[1] : rr;
    rings.push({ pts: ringUV(points[i], nrm, bn, ru, rv, sides), c: typeof color === 'function' ? color(i / (m - 1)) : color, w: typeof w === 'function' ? w(i / (m - 1), points[i]) : w });
  }
  return loft(rings, { capStart: caps, capEnd: caps });
}

// Flat band following a path; normals[i] is the outward direction of the band's face at point i.
function band(points, normals, width, thick, color, w) {
  const m = points.length; const rings = [];
  for (let i = 0; i < m; i++) {
    const t = norm3(sub3(points[Math.min(m - 1, i + 1)], points[Math.max(0, i - 1)])); const nn = norm3(normals[i] || normals[normals.length - 1]); const side = norm3(cross3(t, nn));
    const p = points[i], hw = width / 2, ht = thick / 2;
    rings.push({ pts: [add3(add3(p, mul3(side, hw)), mul3(nn, ht)), add3(add3(p, mul3(side, -hw)), mul3(nn, ht)), add3(add3(p, mul3(side, -hw)), mul3(nn, -ht)), add3(add3(p, mul3(side, hw)), mul3(nn, -ht))], c: color, w: typeof w === 'function' ? w(i / (m - 1), p) : w });
  }
  return loft(rings, { capStart: true, capEnd: true });
}

// Lat-long ellipsoid.
function ball(c, rad, color, w, { seg = 10, rings = 7, k } = {}) {
  const rs = [];
  for (let j = 1; j < rings; j++) { const ph = j / rings * Math.PI, y = Math.cos(ph), rr = Math.sin(ph); const pts = []; for (let i = 0; i < seg; i++) { const a = i / seg * TAU; pts.push([c[0] + Math.sin(a) * rr * rad[0], c[1] - y * rad[1], c[2] + Math.cos(a) * rr * rad[2]]); } rs.push({ pts, c: color, w, k }); }
  const g = loft(rs, { capStart: true, capEnd: true });
  // push cap centres out to the poles
  const nv = g.verts.length; g.verts[nv - 2].p = [c[0], c[1] - rad[1], c[2]]; g.verts[nv - 1].p = [c[0], c[1] + rad[1], c[2]];
  return g;
}

// Box (optionally tapered) from a centre and half sizes, as a 4-ring loft with soft-ish edges.
function slab(c, hx, hy, hz, color, w, { bevel = 0.25, n = 12, k, uv } = {}) {
  const ring = (y, s) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * TAU + TAU / (2 * n); const e = 0.35; const sx = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), e), cz = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), e); pts.push([c[0] + sx * hx * s, c[1] + y, c[2] + cz * hz * s]); } return { pts, c: color, w, k, uv }; };
  const b = Math.min(hy, Math.min(hx, hz)) * bevel;
  return loft([ring(-hy, 1 - bevel * 0.5), ring(-hy + b, 1), ring(hy - b, 1), ring(hy, 1 - bevel * 0.5)], { capStart: true, capEnd: true });
}

// ---------------------------------------------------------------------------------------------------------------
// proportions
// ---------------------------------------------------------------------------------------------------------------
const TF = [0.462, 0.49, 0.52, 0.56, 0.61, 0.67, 0.72, 0.77, 0.805, 0.826, 0.838, 0.848];
const TORSO = {   // half-widths / half-depths in metres for a 1.70 m adult, sampled at the TF height fractions
  m: { wx: [0.080, 0.150, 0.166, 0.158, 0.142, 0.148, 0.158, 0.165, 0.170, 0.150, 0.104, 0.060], zf: [0.055, 0.088, 0.092, 0.095, 0.094, 0.098, 0.106, 0.104, 0.088, 0.070, 0.060, 0.052], zb: [0.065, 0.098, 0.106, 0.098, 0.086, 0.090, 0.100, 0.104, 0.096, 0.080, 0.068, 0.058] },
  f: { wx: [0.080, 0.156, 0.170, 0.158, 0.122, 0.128, 0.138, 0.144, 0.148, 0.130, 0.092, 0.054], zf: [0.052, 0.086, 0.090, 0.090, 0.082, 0.092, 0.110, 0.102, 0.082, 0.066, 0.056, 0.048], zb: [0.065, 0.100, 0.108, 0.096, 0.080, 0.084, 0.092, 0.096, 0.090, 0.075, 0.063, 0.054] },
};
const uniformAngles = (n, start = 0) => { const a = []; for (let i = 0; i < n; i++) a.push(start + i / n * TAU); return a; };
const ringXZ = (cx, y, cz, rx, rz, n, e = 1) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, sn = Math.sin(a), cs = Math.cos(a); p.push([cx + Math.sign(sn) * Math.pow(Math.abs(sn), e) * rx, y, cz + Math.sign(cs) * Math.pow(Math.abs(cs), e) * rz]); } return p; };

function makeProportions(spec) {
  const H = spec.height, g = spec.gender === 'f' ? 'f' : 'm', child = spec.age === 'child', elder = spec.age === 'elder';
  const s = H / 1.70, bw = spec.build ?? 1;
  const hh = H / (child ? 5.5 : g === 'f' ? 7.15 : 7.4);
  const R = child ? { sh: 0.772, crotch: 0.435, hip: 0.49, knee: 0.262, ankle: 0.054, elbow: 0.605, wrist: 0.470 }
    : { sh: 0.815, crotch: 0.462, hip: 0.52, knee: 0.283, ankle: 0.046, elbow: 0.628, wrist: 0.482 };
  const P = { H, s, g, child, elder, bw, hh, chinY: H - hh, R };
  P.wide = child ? 1.2 : 1;
  for (const k of Object.keys(R)) P[k + 'Y'] = R[k] * H;
  P.ty = (f) => P.crotchY + (f - 0.462) * (P.shY - P.crotchY) / (0.815 - 0.462);
  P.tf = (y) => 0.462 + (y - P.crotchY) * (0.815 - 0.462) / (P.shY - P.crotchY);
  P.shX = (g === 'f' ? 0.146 : 0.168) * s * P.wide * (0.55 + 0.45 * bw);
  P.hipX = (g === 'f' ? 0.086 : 0.083) * s * P.wide * (0.6 + 0.4 * bw);
  P.ankX = P.hipX * 0.86;
  P.tl = P.hipY - P.kneeY; P.sl = P.kneeY - P.ankleY;
  P.limb = s * P.wide * (0.45 + 0.55 * bw);
  P.arm = P.limb * (g === 'f' ? 0.86 : 1);
  P.hand = s * (child ? 0.95 : 1) * (g === 'f' ? 0.9 : 1);
  P.foot = s * (child ? 1.08 : 1) * (g === 'f' ? 0.93 : 1);
  P.neckR = (g === 'f' ? 0.045 : 0.054) * s * (child ? 1.22 : 1);
  P.hipsBoneY = P.hipY + 0.012 * H; P.spineY = P.ty(0.60); P.chestY = P.ty(0.70); P.neckY = P.ty(0.838); P.headY = P.chinY + 0.22 * hh;
  P.torso = (y) => {
    const f = P.tf(y), T = TORSO[g], sc = s * P.wide;
    let wx = interp(TF, T.wx, f) * sc * (0.5 + 0.5 * bw), zf = interp(TF, T.zf, f) * sc * (0.35 + 0.65 * bw), zb = interp(TF, T.zb, f) * sc * (0.6 + 0.4 * bw);
    if (spec.belly) zf += spec.belly * s * Math.exp(-(((f - 0.60) / 0.075) ** 2));
    return { wx, zf, zb };
  };
  return P;
}

function torsoRing(P, y, ease, angles, e = 0.80, garment = false) {
  const { wx, zf, zb } = P.torso(garment ? Math.max(y, P.ty(0.52)) : y); const pts = [];
  for (const a of angles) { const sn = Math.sin(a), cs = Math.cos(a); pts.push([Math.sign(sn) * Math.pow(Math.abs(sn), e) * (wx + ease), y, Math.sign(cs) * Math.pow(Math.abs(cs), e) * ((cs > 0 ? zf : zb) + ease)]); }
  return pts;
}
function torsoW(P, y) {
  const f = P.tf(y);
  if (f < 0.555) return W1(B.hips); if (f < 0.645) return W2(B.hips, B.spine, smoothstep(0.555, 0.645, f));
  if (f < 0.66) return W1(B.spine); if (f < 0.74) return W2(B.spine, B.chest, smoothstep(0.66, 0.74, f)); return W1(B.chest);
}
// Below the hips, long garments hang from the hip line and partly follow each thigh.
function skirtRing(P, y, ease, flare, angles, pleat = 0, zk = 0.9) {
  const hipY = P.ty(0.52); const { wx, zf, zb } = P.torso(hipY); const d = Math.max(0, hipY - y), e = 0.86; const pts = [];
  angles.forEach((a, i) => { const sn = Math.sin(a), cs = Math.cos(a); const pl = pleat ? ((i % 2) ? pleat : -pleat) * Math.min(1, d / 0.08) : 0;
    pts.push([Math.sign(sn) * Math.pow(Math.abs(sn), e) * (wx + ease + flare * d + pl), y, Math.sign(cs) * Math.pow(Math.abs(cs), e) * ((cs > 0 ? zf : zb) + ease + flare * d * zk + pl)]); });
  return pts;
}
function skirtW(P, y, amount = 0.62) {
  const d = P.ty(0.50) - y; const wl = smoothstep(0, 0.2 * P.H, d) * amount;
  return (i, p) => { if (wl <= 0.001) return W1(B.hips); const sl = clamp(0.5 + p[0] / (0.07 * P.s * P.wide), 0, 1); return [[B.hips, 1 - wl], [B.thL, wl * sl], [B.thR, wl * (1 - sl)]]; };
}

// Hems that end just below the hip joints give a little with each thigh so trousers never poke through.
function hemW(P, y, amount = 0.5) {
  const wl = smoothstep(P.ty(0.56), P.ty(0.47), y) * amount;
  return (i, p) => { if (wl <= 0.001) return torsoW(P, y); const sl = clamp(0.5 + p[0] / (0.20 * P.s * P.wide), 0, 1), w2 = wl * Math.min(1, Math.abs(p[2]) / (0.05 * P.s)); return [[B.hips, 1 - w2], [B.thL, w2 * sl], [B.thR, w2 * (1 - sl)]]; };
}

// ---------------------------------------------------------------------------------------------------------------
// head, face, hair
// ---------------------------------------------------------------------------------------------------------------
const HT = [0, 0.04, 0.10, 0.18, 0.28, 0.38, 0.48, 0.58, 0.70, 0.82, 0.92, 0.98, 1.0];
const HW = [0.26, 0.46, 0.66, 0.80, 0.90, 0.96, 1.00, 1.00, 0.98, 0.88, 0.66, 0.34, 0.0];
const HF = [0.66, 0.80, 0.90, 0.96, 1.00, 1.00, 0.97, 0.98, 0.96, 0.84, 0.60, 0.30, 0.0];
const HB = [-0.36, -0.10, 0.22, 0.52, 0.74, 0.88, 0.96, 1.00, 1.00, 0.93, 0.70, 0.36, 0.0];

function makeHead(P, spec) {
  const hh = P.hh, g = P.g, kid = P.child;
  const hd = { hh, chinY: P.chinY, W: 0.335 * hh * (kid ? 1.05 : g === 'f' ? 0.985 : 1.02), F: 0.415 * hh, Bk: 0.445 * hh, z0: 0.03 * P.s * (kid ? 0.7 : 1),
    jawK: kid ? 1.04 : g === 'f' ? (P.elder ? 1.0 : 0.90) : 1.06, sq: g === 'm' ? 0.86 : 0.92, nose: kid ? 0.55 : g === 'm' ? 1.1 : 0.9, k: hh / 0.23 };
  const bump = (x, t) => {
    const fx = x / hd.W; let d = 0;
    const ridge = t > LM.noseT ? Math.max(0, 1 - (t - LM.noseT) / 0.17) : Math.max(0, 1 - (LM.noseT - t) / 0.05);
    const tip = t > LM.noseT ? Math.pow(ridge, 1.7) * 0.82 + 0.18 * ridge : ridge;
    d += 0.085 * hh * hd.nose * tip * Math.exp(-((fx / (0.10 + 0.10 * ridge)) ** 2));
    d -= 0.016 * hh * Math.exp(-(((Math.abs(fx) - LM.eyeX) / 0.24) ** 2)) * Math.exp(-(((t - LM.eyeT) / 0.05) ** 2));
    d += 0.006 * hh * Math.exp(-((fx / 0.7) ** 2)) * Math.exp(-(((t - 0.59) / 0.04) ** 2));
    d += 0.016 * hh * Math.exp(-((fx / 0.30) ** 2)) * Math.exp(-(((t - LM.mouthT) / 0.04) ** 2));
    d += 0.010 * hh * Math.exp(-((fx / 0.3) ** 2)) * Math.exp(-(((t - 0.07) / 0.05) ** 2));
    d += 0.008 * hh * Math.exp(-(((Math.abs(fx) - 0.5) / 0.3) ** 2)) * Math.exp(-(((t - 0.32) / 0.1) ** 2));
    return d;
  };
  hd.surf = (a, t, off = 0, detail = true) => {
    const tt = clamp(t, 0, 1); const jaw = tt < 0.30 ? lerp(hd.jawK, 1, tt / 0.30) : 1;
    const w = interp(HT, HW, tt) * hd.W * jaw + off, f = interp(HT, HF, tt) * hd.F, b = interp(HT, HB, tt) * hd.Bk;
    const zc = hd.z0 + (f - b) / 2, hz = (f + b) / 2 + off; const sn = Math.sin(a), cs = Math.cos(a), e = hd.sq;
    const x = Math.sign(sn) * Math.pow(Math.abs(sn), e) * w; let z = zc + Math.sign(cs) * Math.pow(Math.abs(cs), e) * hz;
    if (detail && cs > 0) z += bump(x, tt) * Math.min(1, cs * 1.6);
    return [x, hd.chinY + tt * hh + off * smoothstep(0.6, 1.0, tt), z];
  };
  hd.backZ = (y) => -(P.torso(Math.min(y, P.ty(0.80))).zb + 0.034 * P.s);
  // hair hangs straight below ear level instead of following the jaw inwards; long hair settles onto the back
  hd.hair = (a, t, off, flare = 0) => {
    const tr = Math.max(t, 0.36); const p = hd.surf(a, tr, off, false);
    if (t < 0.36) {
      const d = 0.36 - t; p[1] = hd.chinY + t * hh; const k = 1 + flare * d; p[0] *= k; p[2] = hd.z0 + (p[2] - hd.z0) * k;
      const cs = Math.cos(a); if (cs < 0 && t < 0.15) { const u = smoothstep(0.15, -0.5, t); p[2] = lerp(p[2], Math.min(p[2], hd.backZ(p[1]) * Math.pow(-cs, 0.5)), u); p[0] *= 1 + 0.25 * u; }
    }
    return p;
  };
  return hd;
}

const HEAD_N = 30;
const headAngles = () => { const a = []; for (let i = 0; i < HEAD_N; i++) { const th = i / HEAD_N * TAU; a.push(th - 0.42 * Math.sin(th)); } return a; };

function buildHead(G, P, hd, skin, faceSlot) {
  const n = HEAD_N, ang = headAngles(); const hh = hd.hh;
  const ts = [0, 0.035, 0.07, 0.105, 0.14, 0.18, 0.215, 0.25, 0.29, 0.33, 0.365, 0.40, 0.44, 0.475, 0.51, 0.55, 0.59, 0.64, 0.70, 0.78, 0.86, 0.93, 0.975];
  const m = ts.length, wH = W1(B.head), verts = [], tris = []; const [cx0, cy0] = cellXY(faceCell(faceSlot));
  const id = (j, i) => j * n + (i % n);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) verts.push({ p: hd.surf(ang[i], ts[j]), c: skin, w: wH, k: ts[j] < 0.12 ? lerp(0.84, 1, ts[j] / 0.12) : 1 });
  const fmap = new Map();
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (Math.cos(ang[i]) > 0.2 && ts[j] <= 0.87) {
    const v = verts[id(j, i)], fx = v.p[0] / hd.W;
    fmap.set(id(j, i), verts.length);
    verts.push({ p: v.p, c: WHITE, w: wH, k: v.k, uv: px2uv(cx0 + CELL * 0.5 + fx * CELL * 0.5 / LM.mapW, cy0 + CELL * (1 - (0.02 + 0.96 * ts[j]))), share: id(j, i) });
  }
  const tri = (a, b, c) => { if (fmap.has(a) && fmap.has(b) && fmap.has(c)) tris.push(fmap.get(a), fmap.get(b), fmap.get(c)); else tris.push(a, b, c); };
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const a = id(j, i), b = id(j, i + 1), c = id(j + 1, i), d = id(j + 1, i + 1); tri(a, b, c); tri(b, d, c); }
  const ctr = [0, 0, 0]; for (let i = 0; i < n; i++) { const p = verts[i].p; ctr[0] += p[0] / n; ctr[1] += p[1] / n; ctr[2] += p[2] / n; }
  const cb = verts.length; verts.push({ p: [ctr[0], ctr[1] - 0.004 * hd.k, ctr[2]], c: skin, w: wH, k: 0.84 });
  const ct = verts.length; verts.push({ p: hd.surf(0, 1), c: skin, w: wH });
  for (let i = 0; i < n; i++) { tris.push(cb, id(0, i + 1), id(0, i)); tris.push(ct, id(m - 1, i), id(m - 1, i + 1)); }
  G.part({ verts, tris }, { shade: 0.16 });
  // ears
  for (const sd of [-1, 1]) { const e = hd.surf(sd * Math.PI / 2, 0.455, 0, false); G.part(ball([e[0] + sd * 0.001 * hd.k, e[1], e[2] - 0.016 * hd.k], [0.008 * hd.k, 0.026 * hd.k, 0.014 * hd.k], [skin[0] * 1.0, skin[1] * 0.93, skin[2] * 0.92], wH, { seg: 8, rings: 5 })); }
}

const HAIR_A = [0, 30, 60, 90, 120, 150, 180];
const HAIR = {
  short: { line: [0.80, 0.79, 0.64, 0.50, 0.36, 0.26, 0.22], off: [0.027, 0.008], jag: 0.012, locks: 'swept' },
  crop: { line: [0.87, 0.84, 0.72, 0.53, 0.38, 0.28, 0.24], off: [0.006, 0.003], jag: 0.0 },
  sidepart: { line: [0.80, 0.78, 0.62, 0.50, 0.36, 0.26, 0.22], off: [0.027, 0.008], jag: 0.012, locks: 'part' },
  bob: { line: [0.66, 0.65, 0.26, 0.03, -0.02, -0.04, -0.04], off: [0.022, 0.016], jag: 0.012, flare: -0.22, locks: 'bangs' },
  long: { line: [0.80, 0.70, 0.16, -0.30, -0.98, -1.18, -1.22], off: [0.022, 0.013], jag: 0.01, locks: 'curtain' },
  longbangs: { line: [0.66, 0.65, 0.20, -0.30, -0.92, -1.10, -1.15], off: [0.022, 0.013], jag: 0.012, locks: 'bangs' },
  pony: { line: [0.80, 0.76, 0.60, 0.48, 0.36, 0.28, 0.24], off: [0.018, 0.007], jag: 0.012, tail: true, locks: 'wisps' },
  bun: { line: [0.80, 0.77, 0.61, 0.48, 0.36, 0.28, 0.24], off: [0.018, 0.007], jag: 0.01, bun: true, locks: 'wisps' },
  perm: { line: [0.745, 0.72, 0.56, 0.42, 0.30, 0.24, 0.22], off: [0.027, 0.021], jag: 0.02, lumpy: 0.007 },
  bowl: { line: [0.66, 0.65, 0.50, 0.42, 0.30, 0.22, 0.20], off: [0.022, 0.014], jag: 0.008, locks: 'bangs' },
  // head wear built with the same shell machinery
  capDome: { line: [0.70, 0.69, 0.67, 0.65, 0.63, 0.61, 0.60], off: [0.024, 0.022], jag: 0 },
  helmet: { line: [0.68, 0.66, 0.47, 0.38, 0.30, 0.26, 0.26], off: [0.036, 0.032], jag: 0 },
  hood: { line: [0.86, 0.84, 0.28, -0.25, -0.36, -0.40, -0.40], off: [0.034, 0.030], jag: 0 },
};

function buildShell(G, hd, style, color, { seed = 1, offScale = 1, chestBlend = 0.9, highlight = 0.3, rows = 8, shade = 0.3 } = {}) {
  const S = HAIR[style]; const n = HEAD_N, ang = headAngles(); const k = hd.k; const rings = []; const rng = new RNG(seed * 97 + 3);
  const strand = ang.map(() => rng.range(-1, 1)); const asymSide = rng.sign();
  const lineAt = (a) => {
    let aa = Math.abs(((a + Math.PI) % TAU + TAU) % TAU - Math.PI); const deg = aa * 180 / Math.PI; let t = interp(HAIR_A, S.line, deg);
    if (S.jag && deg < 75) t += S.jag * Math.sin(a * 11 + seed) * 0.6 + S.jag * 0.5 * Math.sin(a * 23 + seed * 2);
    if (S.asym && deg < 80) t -= S.asym * 0.5 * (1 + asymSide * Math.sin(a)) * smoothstep(80, 20, deg);
    return t;
  };
  const ends = ang.map(lineAt);
  for (let r = 0; r <= rows; r++) {
    const s = r / rows; const pts = [], cs = [], ws = [];
    for (let i = 0; i < n; i++) {
      const t = lerp(0.985, ends[i], Math.pow(s, 0.92)); let off = lerp(S.off[0], S.off[1], s) * k * offScale;
      if (S.lumpy) off += S.lumpy * k * Math.sin(i * 2.1 + r * 1.7 + seed) * Math.sin(i * 0.9 - r * 2.3);
      const p = hd.hair(ang[i], t, off, S.flare ? S.flare * 8 : 0); pts.push(p);
      const hl = Math.exp(-(((t - 0.84) / 0.07) ** 2)) * highlight; const edge = s > 0.85 ? 0.9 : 1;
      cs.push(cmul(color, (0.92 + hl + strand[i] * 0.05) * edge));
      ws.push(t < 0 ? W2(B.head, B.chest, smoothstep(0, -0.6, t) * chestBlend) : W1(B.head));
    }
    rings.push({ pts, c: (i) => cs[i], w: (i) => ws[i] });
  }
  // tuck the rim back towards the scalp so the shell reads as a solid mass
  { const pts = [], ws = []; for (let i = 0; i < n; i++) { const p = hd.hair(ang[i], ends[i] + 0.004, S.off[1] * k * offScale * 0.15, S.flare ? S.flare * 8 : 0); pts.push(p); ws.push(ends[i] < 0 ? W2(B.head, B.chest, smoothstep(0, -0.6, ends[i]) * chestBlend) : W1(B.head)); }
    rings.push({ pts, c: cmul(color, 0.6), w: (i) => ws[i] }); }
  const g = loft(rings, { capStart: true, flip: null });
  g.verts[g.verts.length - 1].p = hd.surf(0, 1, S.off[0] * k * offScale, false);
  G.part(g, { shade });
  return { S, lineAt };
}

function buildHair(G, P, hd, spec, hairCol) {
  const h = spec.hair || {}; const style = HAIR[h.style] ? h.style : 'short'; const hat = spec.hat && spec.hat.type; const k = hd.k;
  const hooded = spec._hoodUp;
  const offScale = hat || hooded ? 0.55 : 1;
  const { S } = buildShell(G, hd, style, hairCol, { seed: spec.seed || 1, offScale });
  const back = (t, off) => hd.surf(Math.PI, t, off, false);
  // locks: flattened tapered strands laid over the shell to give the fringe a hand-drawn, layered silhouette
  const rng = new RNG((spec.seed || 1) * 131 + 7); const dir = rng.sign(); const os = offScale;
  const lock = (a0, t0, a1, t1, wid, lift = 1, tipOff = 0.010, out = false) => {
    const pts = [], N = out ? 6 : 4; for (let i = 0; i <= N; i++) { const u = i / N, a = lerp(a0, a1, out ? 1 - Math.pow(1 - u, 2.6) : u * u * 0.6 + u * 0.4), t = lerp(t0, t1, out ? Math.pow(u, 1.5) : u); const off = (lerp(S.off[0] * 0.9, tipOff, u) + Math.sin(u * Math.PI) * 0.010 * lift) * k * os; pts.push(hd.hair(a, t, off)); }
    const am = (a0 + a1) / 2; const hint = [Math.sin(am), 0.25, Math.cos(am)]; const shadeK = rng.range(0.9, 1.12);
    G.part(tube(pts, (u) => [wid * k * lerp(1, 0.25, Math.pow(u, 1.6)) * (0.6 + 0.4 * Math.sin(Math.min(1, u * 3) * Math.PI / 2)), 0.0065 * k * lerp(1, 0.4, u)], (u) => cmul(hairCol, shadeK * (0.95 + 0.25 * Math.exp(-(((u - 0.45) / 0.25) ** 2)))), W1(B.head), { sides: 5, hint }), { shade: 0.3 });
  };
  if (!hooded && S.locks) {
    const L = S.locks; const top = hat ? 0.74 : 0.92;
    if (L === 'swept') { for (let i = 0; i < 9; i++) { const a = lerp(-1.0, 1.0, i / 8) + rng.range(-0.05, 0.05); lock(a - dir * 0.10, top, a + dir * rng.range(0.10, 0.28), rng.range(0.665, 0.735), rng.range(0.016, 0.024), 1.2); } }
    else if (L === 'part') { for (let i = 0; i < 9; i++) { const u = i / 8, a = lerp(-0.75, 0.95, u) * dir; lock(-dir * 0.55 + a * 0.35, top, a + dir * 0.30, lerp(0.74, 0.66, Math.sin(u * Math.PI)) + rng.range(-0.02, 0.02), rng.range(0.018, 0.026), 1.5); } }
    else if (L === 'bangs') { for (let i = 0; i < 11; i++) { const a = lerp(-0.95, 0.95, i / 10) + rng.range(-0.03, 0.03); lock(a * 0.85, top, a, rng.range(0.60, 0.635) + Math.abs(a) * 0.03, rng.range(0.022, 0.028), 0.8, 0.012); } }
    else if (L === 'curtain') { for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) { const u = i / 3; lock(sd * (0.05 + 0.12 * u), 0.94, sd * lerp(0.80, 1.12, u), lerp(0.42, 0.22, u) + rng.range(-0.03, 0.03), rng.range(0.022, 0.03), 0.9, 0.016, true); } }
    else if (L === 'wisps') { for (const sd of [-1, 1]) for (let i = 0; i < 2; i++) lock(sd * (0.10 + 0.25 * i), 0.90, sd * (0.55 + 0.30 * i), rng.range(0.56, 0.68), 0.016, 1.0); }
  }
  if (S.tail && !hooded) {
    const p0 = back(0.66, 0.0); const pts = [p0, add3(p0, [0, -0.004 * k, -0.032 * k]), add3(p0, [0, -0.05 * k, -0.056 * k]), add3(p0, [0, -0.13 * k, -0.06 * k]), add3(p0, [0, -0.21 * k, -0.05 * k]), add3(p0, [0, -0.27 * k, -0.044 * k])];
    G.part(tube(pts, (t) => (t < 0.2 ? 0.017 : lerp(0.026, 0.009, smoothstep(0.3, 1, t))) * k, (t) => cmul(hairCol, 0.95 + 0.2 * Math.sin(t * 9)), (t) => W2(B.head, B.chest, smoothstep(0.5, 1, t) * 0.5), { sides: 7 }), { shade: 0.3 });
    G.part(ball(pts[1], [0.024 * k, 0.014 * k, 0.02 * k], col(h.tie || '#c94f5c'), W1(B.head), { seg: 8, rings: 4 }));
  }
  if (S.bun && !hooded && hat !== 'helmet') { const p0 = back(0.80, 0.022 * k); G.part(ball(p0, [0.044 * k, 0.04 * k, 0.04 * k], cmul(hairCol, 1.05), W1(B.head), { seg: 10, rings: 6 }), { shade: 0.3 }); }
}

function buildHat(G, P, hd, spec) {
  const hat = spec.hat; if (!hat || !hat.type) return; const c = col(hat.color || '#2d4a7a'), k = hd.k, wH = W1(B.head);
  if (hat.type === 'cap') {
    buildShell(G, hd, 'capDome', c, { seed: 5, highlight: 0.12, rows: 6, shade: 0.25 });
    const rIn = [], rOut = [], rMid = []; const N = 9;
    for (let i = 0; i < N; i++) { const a = lerp(-1.05, 1.05, i / (N - 1)); const p = hd.surf(a, 0.685, 0.022 * k, false); const f = Math.cos(a * 1.25); rIn.push(p); rMid.push([p[0] * 1.05, p[1] - 0.006 * k, p[2] + 0.045 * k * f]); rOut.push([p[0] * 1.02, p[1] - 0.016 * k, p[2] + 0.085 * k * f]); }
    G.part(loft([{ pts: rIn, c, w: wH }, { pts: rMid, c, w: wH }, { pts: rOut, c: cmul(c, 0.9), w: wH }], { closed: false, flip: true, double: true, innerK: 0.55 }));
    G.part(ball(hd.surf(0, 1, 0.026 * k, false), [0.012 * k, 0.006 * k, 0.012 * k], cmul(c, 0.85), wH, { seg: 6, rings: 3 }));
  } else if (hat.type === 'helmet') {
    buildShell(G, hd, 'helmet', c, { seed: 6, highlight: 0.45, rows: 7, shade: 0.3 });
    for (const sd of [-1, 1]) { const a = hd.surf(sd * 1.25, 0.37, 0.03 * k, false), b = hd.surf(sd * 0.7, 0.06, 0.006 * k, false), d = hd.surf(0, 0.0, 0.004 * k, false); G.part(tube([a, b, [d[0], d[1] - 0.004 * k, d[2] - 0.02 * k]], 0.004 * k, col('#22252a'), wH, { sides: 4 })); }
    // short visor
    const rIn = [], rOut = []; for (let i = 0; i < 7; i++) { const a = lerp(-0.8, 0.8, i / 6); const p = hd.surf(a, 0.68, 0.036 * k, false); rIn.push(p); rOut.push([p[0] * 1.03, p[1] - 0.006 * k, p[2] + 0.032 * k * Math.cos(a * 1.6)]); }
    G.part(loft([{ pts: rIn, c: col('#30343a'), w: wH }, { pts: rOut, c: col('#262a30'), w: wH }], { closed: false, flip: true, double: true, innerK: 0.6 }));
  }
}

function buildFaceExtras(G, P, hd, spec) {
  const k = hd.k, wH = W1(B.head);
  if (spec.glasses) {
    const c = col(spec.glasses === true ? '#1c1c20' : spec.glasses); const y = hd.chinY + (LM.eyeT - 0.004) * hd.hh; const fr = [];
    for (const sd of [-1, 1]) {
      const cx = sd * LM.eyeX * hd.W, zc = hd.surf(sd * 0.42, LM.eyeT, 0, false)[2] + 0.014 * k; const pts = [];
      for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU; const ex = Math.cos(a), ey = Math.sin(a); const sx = Math.sign(ex) * Math.pow(Math.abs(ex), 0.7), sy = Math.sign(ey) * Math.pow(Math.abs(ey), 0.7); pts.push([cx + sx * 0.0255 * k, y + sy * 0.019 * k, zc - Math.abs(sx) * 0.004 * k * (sd * sx > 0 ? 1.6 : 0.2)]); }
      G.part(tube(pts, 0.0017 * k, c, wH, { sides: 4, caps: false }));
      const e = hd.surf(sd * Math.PI / 2, 0.47, 0.006 * k, false); G.part(tube([[cx + sd * 0.0255 * k, y + 0.004 * k, zc - 0.006 * k], [e[0], e[1] + 0.004 * k, e[2] + 0.012 * k], [e[0], e[1], e[2] - 0.03 * k]], 0.0014 * k, c, wH, { sides: 4 }));
      fr.push([cx - sd * 0.0255 * k, y + 0.004 * k, zc]);
    }
    G.part(tube([fr[0], [0, y + 0.007 * k, fr[0][2] + 0.003 * k], fr[1]], 0.0015 * k, c, wH, { sides: 4 }));
  }
  if (spec.mask) {
    const c = col(spec.mask === true ? '#bfe0ea' : spec.mask); const rows = [0.405, 0.34, 0.27, 0.19, 0.11, 0.035, -0.01]; const N = 11; const rings = [];
    rows.forEach((t, j) => { const pts = []; for (let i = 0; i < N; i++) { const a = lerp(-1.02, 1.02, i / (N - 1)); const p = hd.surf(a, Math.max(t, 0.0), 0.005 * k, false); const tent = Math.exp(-((a / 0.42) ** 2)) * (0.020 * Math.exp(-(((t - 0.33) / 0.14) ** 2)) + 0.008) * k; p[2] += tent * Math.cos(a); if (t < 0) { p[1] += t * hd.hh; p[2] -= 0.012 * k; } pts.push(p); } rings.push({ pts, c: cmul(c, j % 2 ? 0.93 : 1.0), w: wH }); });
    G.part(loft(rings, { closed: false, flip: true }), { shade: 0.12 });
    for (const sd of [-1, 1]) { const e = hd.surf(sd * 1.75, 0.50, 0.004 * k, false); const a = hd.surf(sd * 1.02, 0.40, 0.006 * k, false), b = hd.surf(sd * 1.02, 0.04, 0.006 * k, false); G.part(tube([a, e, b], 0.0013 * k, cmul(c, 1.1), wH, { sides: 3 })); }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// wardrobe
// ---------------------------------------------------------------------------------------------------------------
const TOPS = {
  tee: { sleeve: 0.34, ease: 0.010, sleeveEase: 0.013, hem: 0.512, neck: 'crew' },
  polo: { sleeve: 0.34, ease: 0.010, sleeveEase: 0.013, hem: 0.512, neck: 'collar' },
  tank: { sleeve: 0.0, ease: 0.006, sleeveEase: 0, hem: 0.50, neck: 'scoop' },
  shirt: { sleeve: 1.0, ease: 0.012, sleeveEase: 0.012, hem: 0.508, neck: 'collar' },
  shirtS: { sleeve: 0.37, ease: 0.012, sleeveEase: 0.015, hem: 0.508, neck: 'collar' },
  blouse: { sleeve: 0.72, ease: 0.014, sleeveEase: 0.015, hem: 0.49, neck: 'crew' },
  hoodie: { sleeve: 1.0, ease: 0.022, sleeveEase: 0.018, hem: 0.49, neck: 'crew', hood: 'down' },
  jacket: { sleeve: 1.0, ease: 0.022, sleeveEase: 0.017, hem: 0.496, neck: 'collar' },
  cardigan: { sleeve: 1.0, ease: 0.018, sleeveEase: 0.014, hem: 0.47, neck: 'scoop', open: true },
  raincoat: { sleeve: 1.0, ease: 0.030, sleeveEase: 0.022, hem: 0.31, neck: 'crew', hood: 'up', flare: 0.15 },
  dress: { sleeve: 0.30, ease: 0.010, sleeveEase: 0.013, hem: 0.27, neck: 'crew', flare: 0.30 },
  coat: { sleeve: 1.0, ease: 0.024, sleeveEase: 0.017, hem: 0.37, neck: 'collar', flare: 0.10 },
};

function resolveLook(spec, P) {
  const s = P.s; const skin = col(FACES[spec.face ?? 0].skin);
  const top = { ...TOPS[(spec.top && spec.top.type) || 'tee'], ...(spec.top || {}) };
  top.c = col(top.color || '#d9d6cf'); top.c2 = col(top.color2 || '#f1efe9');
  top.hemY = top.hem >= 0.462 ? P.ty(top.hem) : P.crotchY - (0.462 - top.hem) * P.H; top.long = top.hemY < P.crotchY - 0.01;
  top.ease *= s; top.sleeveEase *= s; top.sleeveV = top.sleeve >= 1 ? 0.965 : top.sleeve;
  if (spec.bottom && spec.bottom.type === 'skirt' && !top.long) { top.hemY = P.ty(0.612); top.tucked = true; }   // blouses tuck into skirts
  const bottom = { type: top.type === 'dress' ? 'none' : 'jeans', color: '#3d5170', fit: 'straight', ...(spec.bottom || {}) }; bottom.c = col(bottom.color);
  const long = bottom.type === 'jeans' || bottom.type === 'trousers';
  bottom.pants = long || bottom.type === 'shorts';
  bottom.hemY = long ? P.ankleY + (bottom.crop ?? 0.028) * P.H : bottom.type === 'shorts' ? (bottom.hem ?? 0.355) * P.H : 0;
  bottom.ease = (bottom.fit === 'slim' ? 0.006 : 0.011) * s;
  bottom.minR = (y) => { if (bottom.type === 'shorts') return 0.062 * s * P.wide * (0.6 + 0.4 * P.bw) + (P.crotchY - y) * 0.10; if (bottom.fit === 'wide') return lerp(0.072, 0.098, clamp((P.crotchY - y) / (P.crotchY - P.ankleY))) * s; if (bottom.fit === 'straight') return 0.058 * s * P.wide; return 0; };
  const shoes = { type: 'sneakers', color: '#f2f2ee', sole: '#d6d2c8', ...(spec.shoes || {}) }; shoes.c = col(shoes.color); shoes.sc = col(shoes.sole);
  shoes.bootTopY = shoes.type === 'boots' ? (shoes.top ?? 0.19) * P.H : 0;
  const legSkin = spec.legs ? col(spec.legs) : skin;
  const L = { skin, top, bottom, shoes, legSkin };
  const coverY = top.long ? top.hemY : (bottom.type === 'skirt' ? (bottom.hem ?? 0.30) * P.H : 0);
  const slim = (y) => (coverY ? lerp(1, 0.64, smoothstep(coverY + 0.004 * P.H, coverY + 0.05 * P.H, y)) : 1);
  L.leg = (y) => {
    if (shoes.bootTopY && y <= shoes.bootTopY) return { c: shoes.c, r: (r) => Math.max(r + 0.010 * s, 0.050 * s * P.wide), k: 1 };
    if (bottom.pants && y >= bottom.hemY) return { c: bottom.c, r: (r) => (coverY && y > coverY + 0.004 * P.H ? (r + bottom.ease * 0.5) * slim(y) : Math.max(r + bottom.ease, bottom.minR(y))), k: 1 };
    return { c: legSkin, r: (r) => r * slim(y), k: 1 };
  };
  L.sleeveCover = spec.sleeves ? col(spec.sleeves) : null;
  L.arm = (v) => {
    if (top.sleeveV > 0 && v <= top.sleeveV) { const flare = top.sleeve < 1 ? smoothstep(top.sleeveV - 0.2, top.sleeveV, v) * 0.008 * s : (v > 0.9 && top.cuff ? -0.006 * s : 0); return { c: (top.cuff && v > 0.9) ? col(top.cuff) : (top.sleeveColor ? col(top.sleeveColor) : top.c), r: (r) => r + top.sleeveEase * (v < 0.1 ? lerp(0.35, 1, smoothstep(-0.052, 0.1, v)) : 1) + flare, pat: top.pattern }; }
    if (L.sleeveCover && v > 0.50) return { c: L.sleeveCover, r: (r) => r + 0.004 * s };
    return { c: skin, r: (r) => r };
  };
  return L;
}

function buildNeck(G, P, L) {
  const n = 12; const skin = L.skin; const y0 = P.ty(0.795), y1 = P.ty(0.826), y2 = P.ty(0.848), yc = P.chinY; const t0 = P.torso(y0), t1 = P.torso(y1);
  const w = (y) => (y <= P.neckY ? W1(B.chest) : y < P.headY ? W2(B.neck, B.head, smoothstep(P.neckY, P.headY, y) * 0.9) : W1(B.head));
  const mk = (y, rx, rz, cz, k = 1) => ({ pts: ringXZ(0, y, cz, rx, rz, n), c: skin, w: w(y), k });
  G.part(loft([mk(y0, t0.wx * 0.80, (t0.zf + t0.zb) * 0.43, (t0.zf - t0.zb) * 0.5), mk(y1, t1.wx * 0.9, (t1.zf + t1.zb) * 0.47, (t1.zf - t1.zb) * 0.5), mk(y2, P.neckR * 1.14, P.neckR * 1.1, 0.002),
    mk(lerp(y2, yc, 0.55), P.neckR, P.neckR, 0.008 * P.s, 0.95), mk(yc + 0.05 * P.hh, P.neckR * 0.98, P.neckR * 0.98, 0.016 * P.s, 0.86), mk(yc + 0.30 * P.hh, P.neckR * 0.95, P.neckR * 0.95, 0.02 * P.s, 0.86)], {}), { shade: 0.14 });
}

const AV = [-0.052, -0.028, 0.0, 0.14, 0.34, 0.50, 0.56, 0.64, 0.80, 0.93, 1.0];
const AR = [0.020, 0.040, 0.048, 0.047, 0.043, 0.039, 0.0375, 0.040, 0.035, 0.028, 0.0255];
function buildArm(G, P, L, side) {
  const n = 12; const ua = side > 0 ? B.uaL : B.uaR, fa = side > 0 ? B.faL : B.faR, ha = side > 0 ? B.haL : B.haR;
  const len = P.shY - P.wristY, ve = (P.shY - P.elbowY) / len; const top = L.top;
  let vs = [-0.052, -0.028, 0, 0.08, 0.17, 0.27, 0.37, 0.46, 0.52, ve, 0.61, 0.67, 0.77, 0.87, 0.94, 1.0];
  const bounds = []; if (top.sleeveV > 0 && top.sleeveV < 1) bounds.push(top.sleeveV); if (L.sleeveCover && !(top.sleeveV > 0.5)) bounds.push(0.50); if (top.cuff && top.sleeve >= 1) bounds.push(0.90);
  for (const bv of bounds) vs = vs.filter(v => Math.abs(v - bv) > 0.025); vs = vs.concat(bounds).sort((a, b) => a - b);
  const rings = [];
  const mk = (v, vStyle) => {
    const st = L.arm(vStyle); const y = P.shY - v * len; const r0 = interp(AV, AR, v) * P.arm; const r = st.r(r0);
    const flat = v > 0.85 ? (v - 0.85) / 0.15 : 0; const cx = side * (P.shX - (v < 0.06 ? 0.022 * P.s * (1 - smoothstep(-0.052, 0.06, v)) : 0));
    let w; if (v < 0.12) { const t = smoothstep(-0.052, 0.12, v) * 0.62 + 0.38; w = W2(B.chest, ua, t); } else if (Math.abs(v - ve) < 0.09) w = W2(ua, fa, smoothstep(ve - 0.09, ve + 0.09, v)); else if (v > 0.94) w = W2(fa, ha, smoothstep(0.94, 1.0, v) * 0.5); else w = W1(v < ve ? ua : fa);
    const ring = { pts: ringXZ(cx, y, 0, r * (1 - 0.18 * flat), r * (1 + 0.1 * flat), n), c: st.c, w, k: st.pat ? 1 : lerp(1.03, 0.95, clamp(v)) };
    if (st.pat) { ring.c = WHITE; ring.uv = (i, p, fr) => swUV(st.pat, st.pat === 'breton' ? 0.5 : 0.25 * (1 - Math.abs(2 * fr - 1)), st.pat === 'breton' ? 0.55 + v * 0.5 : 0.1 + v * 0.8); }
    return ring;
  };
  for (const v of vs) { if (bounds.includes(v)) { rings.push(mk(v, v - 1e-3)); const b = mk(v, v + 1e-3); if (v === top.sleeveV) { const c = mk(v, v - 1e-3); c.pts = b.pts.map((p, i) => [lerp(p[0], c.pts[i][0], 0.35), p[1] + 0.006, lerp(p[2], c.pts[i][2], 0.35)]); c.k = 0.5; rings.push(c); } rings.push(b); } else rings.push(mk(v, v)); }
  G.part(loft(rings, { capStart: true, capEnd: true }), { shade: 0.2 });
}

// hand-local point: lx = towards the palm side, ly = up (fingers hang along -ly), lz = towards the thumb (front)
const handPt = (P, side) => (lx, ly, lz) => [side * P.shX - side * lx * P.hand, P.wristY + ly * P.hand, lz * P.hand];
function buildHand(G, P, L, side, curl) {
  const hp = handPt(P, side), hs = P.hand, w = W1(side > 0 ? B.haL : B.haR), skin = L.skin;
  const pr = (ly, rx, rz) => ({ pts: ringXZ(hp(0, ly, 0.004)[0], hp(0, ly, 0)[1], 0.004 * hs, rx * hs, rz * hs, 10), c: skin, w });
  G.part(loft([pr(0.006, 0.019, 0.026), pr(-0.02, 0.0165, 0.034), pr(-0.055, 0.0135, 0.0415), pr(-0.084, 0.0118, 0.040), pr(-0.094, 0.008, 0.034)], { capEnd: true }), { shade: 0.16 });
  const bz = [0.0285, 0.0098, -0.0088, -0.0262], bl = [0.068, 0.076, 0.070, 0.054], br = [0.0084, 0.0086, 0.0082, 0.0072];
  for (let f = 0; f < 4; f++) {
    const c1 = lerp(0.14, 1.30, curl), c2 = c1 + lerp(0.28, 1.55, curl), c3 = c2 + lerp(0.26, 1.0, curl); const Lf = bl[f];
    let x = 0.001, y = f === 3 ? -0.084 : -0.091; const pts = [hp(x, y + 0.006, bz[f])];
    for (const [a, l] of [[c1, 0.45], [c2, 0.30], [c3, 0.25]]) { x += Math.sin(a) * Lf * l; y -= Math.cos(a) * Lf * l; pts.push(hp(x, y, bz[f] * (1 - 0.04 * curl))); }
    pts.splice(1, 0, hp(0.001 + Math.sin(c1) * Lf * 0.2, (f === 3 ? -0.084 : -0.091) - Math.cos(c1) * Lf * 0.2, bz[f]));
    G.part(tube(pts, (t) => br[f] * hs * lerp(1, 0.76, t), cmul(skin, 0.98), w, { sides: 5 }), { shade: 0.16 });
  }
  const tp = [hp(0.004, -0.026, 0.034), hp(0.010 + curl * 0.012, -0.050, 0.050 - curl * 0.010), hp(0.014 + curl * 0.030, -0.073 + curl * 0.014, 0.055 - curl * 0.030), hp(0.016 + curl * 0.046, -0.088 + curl * 0.030, 0.054 - curl * 0.044)];
  G.part(tube(tp, (t) => 0.0108 * hs * lerp(1, 0.74, t), skin, w, { sides: 5 }), { shade: 0.16 });
}

const LU = [0, 0.10, 0.25, 0.38, 0.50, 0.565, 0.64, 0.80, 1.0, 1.20];
const LEGR = { m: [0.034, 0.036, 0.046, 0.054, 0.048, 0.052, 0.056, 0.072, 0.087, 0.078], f: [0.031, 0.033, 0.042, 0.049, 0.045, 0.049, 0.054, 0.073, 0.089, 0.078] };
function buildLeg(G, P, L, side) {
  const n = 14; const th = side > 0 ? B.thL : B.thR, sh = side > 0 ? B.shL : B.shR, ft = side > 0 ? B.ftL : B.ftR;
  const span = P.crotchY - P.ankleY; const yOf = (u) => P.ankleY + u * span; const kb = 0.036 * P.H;
  let ys = [1.2, 1.08, 0.96, 0.86, 0.76, 0.68, 0.62, (P.kneeY - P.ankleY) / span, 0.52, 0.46, 0.38, 0.28, 0.18, 0.08, 0.0].map(yOf);
  const bounds = []; if (L.bottom.pants && L.bottom.hemY > P.ankleY + 0.004) bounds.push(L.bottom.hemY); if (L.shoes.bootTopY) bounds.push(L.shoes.bootTopY);
  for (const b of bounds) ys = ys.filter(y => Math.abs(y - b) > 0.018 * P.H); ys = ys.concat(bounds).sort((a, b) => b - a);
  const mk = (y, yStyle) => {
    const u = (y - P.ankleY) / span; const st = L.leg(yStyle); const r0 = interp(LU, LEGR[P.g], u) * P.limb; const r = st.r(r0);
    const cx = side * lerp(P.ankX, P.hipX, clamp(u)); const cz = (-0.006 * Math.exp(-(((u - 0.36) / 0.12) ** 2)) + 0.004 * Math.exp(-(((u - 0.85) / 0.2) ** 2))) * P.s;
    let w; if (y > P.crotchY - 0.012 * P.H) w = W2(th, B.hips, smoothstep(P.crotchY - 0.012 * P.H, P.crotchY + 0.07 * P.H, y)); else if (Math.abs(y - P.kneeY) < kb) w = W2(th, sh, smoothstep(P.kneeY + kb, P.kneeY - kb, y)); else if (y < P.ankleY + 0.012 * P.H) w = W2(sh, ft, 0.35); else w = W1(y > P.kneeY ? th : sh);
    return { pts: ringXZ(cx, y, cz, r, r * (u > 0.75 ? 1.04 : 1), n), c: st.c, w, k: lerp(0.93, 1.0, clamp(u * 1.3)) };
  };
  const rings = [];
  for (const y of ys) { if (bounds.includes(y)) { const a = mk(y, y + 1e-3), b = mk(y, y - 1e-3); rings.push(a); const c = mk(y, y + 1e-3); c.pts = b.pts.map((p, i) => [lerp(p[0], a.pts[i][0], 0.3), p[1] + 0.008, lerp(p[2], a.pts[i][2], 0.3)]); c.k = 0.45; rings.push(c); rings.push(b); } else rings.push(mk(y, y)); }
  G.part(loft(rings, { capStart: true, capEnd: true }), { shade: 0.2 });
}

function buildShoe(G, P, L, side) {
  const S = L.shoes, fs = P.foot, w = W1(side > 0 ? B.ftL : B.ftR), cx = side * P.ankX; const type = S.type;
  const LZ = [-0.062, -0.05, -0.02, 0.025, 0.07, 0.115, 0.155, 0.182, 0.193];
  const HWt = [0.014, 0.030, 0.038, 0.042, 0.046, 0.047, 0.042, 0.030, 0.012];
  const bare = type === 'flipflops' || type === 'sandals';
  const TOP = bare ? [0.030, 0.056, 0.078, 0.070, 0.050, 0.037, 0.029, 0.023, 0.017] : type === 'boots' ? [0.05, 0.095, 0.108, 0.105, 0.078, 0.060, 0.050, 0.041, 0.03] : type === 'loafers' ? [0.04, 0.066, 0.076, 0.070, 0.056, 0.046, 0.039, 0.032, 0.022] : [0.045, 0.078, 0.094, 0.090, 0.072, 0.056, 0.047, 0.038, 0.027];
  const soleH = bare ? 0.016 : type === 'loafers' ? 0.014 : type === 'boots' ? 0.018 : 0.024; const wk = bare ? 0.9 : 1;
  const sec = (i, y0, y1, grow, c, e = 0.55) => { const hw = (HWt[i] * wk + grow) * fs, yc = (y0 + y1) / 2 * fs, hh = (y1 - y0) / 2 * fs; const pts = []; const N = 10; for (let q = 0; q < N; q++) { const a = q / N * TAU + TAU / (2 * N), sn = Math.sin(a), cs = Math.cos(a); pts.push([cx + Math.sign(sn) * Math.pow(Math.abs(sn), e) * hw, yc + Math.sign(cs) * Math.pow(Math.abs(cs), e) * hh, LZ[i] * fs]); } return { pts, c, w }; };
  const upC = (i) => bare ? L.legSkin : (type === 'sneakers' && i >= 6 ? cmix(S.c, S.sc, 0.7) : S.c);
  G.part(loft(LZ.map((z, i) => sec(i, soleH * 0.8, TOP[i], 0, upC(i))), { capStart: true, capEnd: true }), { shade: 0.22 });
  const soleC = bare ? S.sc : S.sc;
  G.part(loft(LZ.map((z, i) => sec(i, 0, soleH, bare ? 0.007 : 0.004, soleC, 0.35)), { capStart: true, capEnd: true }), { shade: 0.3 });
  if (bare) {
    const f = (x, y, z) => [cx + x * fs * side, y * fs, z * fs]; const sc = S.c;
    for (const sd of [-1, 1]) G.part(tube([f(0.006, 0.03, 0.135), f(sd * 0.022, 0.046, 0.10), f(sd * 0.042, 0.050, 0.06), f(sd * 0.047, 0.018, 0.028)], type === 'sandals' ? [0.004 * fs, 0.011 * fs] : 0.0045 * fs, sc, w, { sides: 5 }));
  }
}

function buildPelvis(G, P, L) {
  const n = 20, ang = uniformAngles(n); const b = L.bottom; const c = b.pants ? b.c : (b.type === 'skirt' ? b.c : L.top.c); const e = b.pants ? b.ease + 0.002 : 0.002;
  const rings = [0.462, 0.478, 0.50, 0.52, 0.56, 0.598, 0.60, 0.628].map((f, i) => { const y = P.ty(f); return { pts: torsoRing(P, y, e * (i === 0 ? 0.3 : 1) + (f >= 0.60 ? 0.006 * P.s : 0), ang), c: (b.belt && f > 0.60) ? col(b.belt) : c, w: torsoW(P, y), k: 1 }; });
  G.part(loft(rings, { capStart: true, capEnd: true }), { shade: 0.2 });
}

function buildSkirt(G, P, L) {
  const b = L.bottom; const n = b.pleat ? 24 : 20, ang = uniformAngles(n); const hemY = (b.hem ?? 0.30) * P.H, topY = P.ty(0.622); const flare = L.top.long ? Math.min(b.flare ?? 0.32, (L.top.flare ?? 0.08) * 0.5) : (b.flare ?? 0.32); const rings = [];
  const N = 7; for (let j = 0; j <= N; j++) { const y = lerp(topY, hemY, j / N); const hipY = P.ty(0.52); const se = (L.top.long ? 0.004 : 0.016) * P.s; const pts = y > hipY ? torsoRing(P, y, se, ang) : skirtRing(P, y, se, flare, ang, b.pleat ? 0.008 * P.s : 0);
    rings.push({ pts, c: b.pleat ? ((i) => cmul(b.c, i % 2 ? 0.86 : 1.04)) : b.c, w: y > P.ty(0.50) ? torsoW(P, y) : skirtW(P, y), k: lerp(1.03, 0.92, j / N) }); }
  const last = rings[rings.length - 1]; rings.push({ pts: last.pts.map(p => [p[0] * 0.9, p[1] + 0.01, p[2] * 0.9]), c: cmul(b.c, 0.5), w: last.w, k: 0.6 });
  G.part(loft(rings, {}), { shade: 0.22 });
}

function buildTop(G, P, L, spec) {
  const T = L.top; const s = P.s; const pat = T.pattern; let angles, innerFlag = null;
  if (T.open) { const aO = T.openAngle ?? 0.30; angles = [0, aO, aO]; innerFlag = [true, true, false]; const m = 17; for (let i = 1; i < m; i++) { angles.push(aO + (TAU - 2 * aO) * i / m); innerFlag.push(false); } angles.push(TAU - aO, TAU - aO); innerFlag.push(false, true); }
  else angles = uniformAngles(20, pat ? Math.PI : 0);
  const fTop = (T.neck === 'scoop') ? 0.834 : 0.850; const fs = [];
  if (T.long) { const N = 5; for (let j = 0; j < N; j++) fs.push({ y: lerp(T.hemY, P.ty(0.52), j / N), skirt: true }); for (const f of [0.52, 0.56, 0.61, 0.67, 0.72, 0.77, 0.805, 0.826, 0.838, fTop]) fs.push({ y: P.ty(f) }); }
  else { const hf = P.tf(T.hemY); fs.push({ y: T.hemY }); for (const f of [0.49, 0.52, 0.56, 0.61, 0.67, 0.72, 0.77, 0.805, 0.826, 0.838, fTop]) if (f > hf + 0.012) fs.push({ y: P.ty(f) }); }
  const y0 = fs[0].y, y1 = fs[fs.length - 1].y;
  const rings = fs.map((r, j) => {
    const f = P.tf(r.y); let ease = f > 0.80 ? lerp(T.ease, T.ease * 0.45, smoothstep(0.80, 0.85, f)) : T.ease + (j === 0 ? 0.003 * s : 0);
    if (T.tucked && f < 0.64) ease = Math.min(ease, 0.006 * s);
    if (f < 0.66 && !T.tucked) ease = Math.max(ease, (L.bottom.pants ? L.bottom.ease : L.bottom.type === 'skirt' ? 0.012 * s : 0) + 0.009 * s);
    let pts = r.skirt ? skirtRing(P, r.y, ease, T.flare ?? 0.08, angles, 0, 2.5) : torsoRing(P, r.y, ease, angles, 0.80, true);
    if (innerFlag) pts = pts.map((p, i) => innerFlag[i] ? [p[0] * 0.985, p[1], p[2] - 0.004 * s] : (i === 2 || i === angles.length - 2 ? [p[0], p[1], p[2] + 0.006 * s] : p));
    const kk = lerp(0.92, 1.03, (r.y - y0) / (y1 - y0));
    const ring = { pts, c: innerFlag ? ((i) => innerFlag[i] ? T.c2 : T.c) : T.c, w: r.skirt ? skirtW(P, r.y, 0.9) : (f < 0.555 && !T.tucked ? hemW(P, r.y) : torsoW(P, r.y)), k: kk };
    if (pat) { ring.c = WHITE; ring.uv = (i, p, fr) => swUV(pat, pat === 'breton' ? 0.5 : 1 - Math.abs(2 * fr - 1), (r.y - y0) / (y1 - y0)); }
    return ring;
  });
  const first = rings[0]; rings.unshift({ pts: first.pts.map(p => [p[0] * 0.975, p[1] + 0.003 * s, p[2] * 0.975]), c: cmul(T.c, 0.45), w: first.w, k: 0.6, uv: undefined });
  G.part(loft(rings, { seam: false }), { shade: 0.22 });
  // collar / hood
  const cy = P.ty(0.842), nr = P.neckR;
  if (T.neck === 'collar' && T.hood !== 'down') {
    const N = 13, lo = [], hi = []; for (let i = 0; i < N; i++) { const a = lerp(0.42, TAU - 0.42, i / (N - 1)); const front = Math.pow(Math.abs(Math.cos(a / 2)), 3); lo.push([Math.sin(a) * (nr + 0.036 * s), cy - 0.004 * s - front * 0.022 * s, Math.cos(a) * (nr + 0.034 * s) + 0.004]); hi.push([Math.sin(a) * (nr + 0.010 * s), cy + 0.034 * s, Math.cos(a) * (nr + 0.010 * s) + 0.006]); }
    const cc = T.collar ? col(T.collar) : cmul(T.c, 1.06);
    G.part(loft([{ pts: lo, c: cc, w: W1(B.chest) }, { pts: hi, c: cc, w: W2(B.chest, B.neck, 0.4) }], { closed: false, flip: false, double: true, innerK: 0.8 }), { shade: 0.15 });
  }
  if (T.hood === 'down') {
    const zb = P.torso(P.ty(0.81)).zb + T.ease; G.part(ball([0, P.ty(0.806), -zb - 0.006 * s], [0.118 * s, 0.070 * s, 0.046 * s], cmul(T.c, 0.97), W1(B.chest), { seg: 12, rings: 6 }), { shade: 0.3 });
    const N = 14, lo = [], hi = []; for (let i = 0; i < N; i++) { const a = i / N * TAU; lo.push([Math.sin(a) * (nr + 0.035 * s), cy - 0.012 * s, Math.cos(a) * (nr + 0.033 * s) + 0.004]); hi.push([Math.sin(a) * (nr + 0.014 * s), cy + 0.022 * s, Math.cos(a) * (nr + 0.014 * s) + 0.004]); }
    G.part(loft([{ pts: lo, c: T.c, w: W1(B.chest) }, { pts: hi, c: cmul(T.c, 0.9), w: W1(B.chest) }, { pts: hi.map(p => [p[0] * 0.8, p[1] - 0.012 * s, p[2] * 0.8]), c: cmul(T.c, 0.5), w: W1(B.chest) }], {}), { shade: 0.25 });
  }
}

function buildApron(G, P, L, spec) {
  const c = col(spec.apron), s = P.s; const N = 9; const e = L.top.ease + 0.012 * s; const rings = [];
  const rows = [[0.345 * P.H, 1.08, true], [0.43 * P.H, 1.08, true], [P.ty(0.52), 1.08, false], [P.ty(0.60), 1.05, false], [P.ty(0.632), 1.0, false], [P.ty(0.634), 0.50, false], [P.ty(0.70), 0.48, false], [P.ty(0.752), 0.44, false]];
  for (const [y, ha, sk] of rows) { const ang = []; for (let i = 0; i < N; i++) ang.push(lerp(-ha, ha, i / (N - 1))); rings.push({ pts: sk ? skirtRing(P, y, e + 0.018 * s, 0.10, ang, 0, 2.6) : torsoRing(P, y, e + (y < P.ty(0.60) ? 0.014 * s : 0), ang, 0.80, true), c, w: sk ? skirtW(P, y, 0.92) : (y < P.ty(0.555) ? hemW(P, y, 0.7) : torsoW(P, y)), k: 1 }); }
  G.part(loft(rings, { closed: false, flip: false, double: true, innerK: 0.7 }), { shade: 0.2 });
  // waist tie + neck strap
  const ang = uniformAngles(16); const yb = P.ty(0.626);
  G.part(loft([{ pts: torsoRing(P, yb - 0.012 * s, e + 0.003 * s, ang), c: cmul(c, 0.82), w: torsoW(P, yb) }, { pts: torsoRing(P, yb + 0.012 * s, e + 0.003 * s, ang), c: cmul(c, 0.82), w: torsoW(P, yb) }], {}), { shade: 0.2 });
  const tb = torsoRing(P, P.ty(0.752), e, [-0.42, 0.42]);
  for (const sd of [0, 1]) { const p = tb[sd], x = Math.sign(p[0]); G.part(tube([p, [x * 0.07 * s, P.ty(0.835), 0.03 * s], [x * 0.045 * s, P.ty(0.85), -0.045 * s], [0, P.ty(0.845), -0.062 * s]], 0.006 * s, cmul(c, 0.85), W1(B.chest), { sides: 4 })); }
}

// ---------------------------------------------------------------------------------------------------------------
// carried things
// ---------------------------------------------------------------------------------------------------------------
function buildBackpack(G, P, L, spec, big) {
  const s = P.s, c = col(spec.bagColor || '#2c3e5c'), w = W1(B.chest); const e = L.top.ease;
  const yT = P.ty(big ? 0.845 : 0.81), yB = P.ty(big ? 0.57 : 0.60), hy = (yT - yB) / 2; const zb = P.torso(P.ty(0.72)).zb + e; const hz = (big ? 0.15 : 0.062) * s, hx = (big ? 0.185 : 0.135) * s;
  G.part(slab([0, yB + hy, -zb - hz - 0.004], hx, hy, hz, c, w, { bevel: big ? 0.12 : 0.5 }), { shade: 0.28 });
  if (big) G.part(slab([0, yT + 0.012 * s, -zb - hz - 0.004], hx * 1.02, 0.014 * s, hz * 1.02, cmul(c, 0.8), w, { bevel: 0.2 }));
  else { G.part(slab([0, yB + hy * 0.62, -zb - hz * 2 - 0.012 * s], hx * 0.78, hy * 0.5, 0.022 * s, cmul(c, 0.86), w, { bevel: 0.6 }), { shade: 0.28 });
    if (spec.emblem) G.part(ball([0, yB + hy * 1.45, -zb - hz * 2 - 0.006 * s], [0.03 * s, 0.03 * s, 0.008 * s], col(spec.emblem), w, { seg: 10, rings: 4 }), { shade: 0.1 }); }
  for (const sd of [-1, 1]) {
    const eo = e + 0.008 * s; const on = (f, a) => torsoRing(P, P.ty(f), eo, [sd * a], 0.80, f < 0.52)[0]; const rad = (a) => [Math.sin(sd * a), 0.08, Math.cos(sd * a)];
    const pts = [[sd * 0.085 * s, yT - 0.02 * s, -zb - 0.01], [sd * P.torso(P.ty(0.826)).wx * 0.74, P.ty(0.838) + eo + 0.004 * s, -0.012 * s]]; const nr = [[0, 0.5, -0.8], [0, 1, 0.1]];
    for (const f of [0.80, 0.77, 0.74, 0.71, 0.68]) { pts.push(on(f, 0.50)); nr.push(rad(0.50)); }
    for (const [f, a] of [[0.655, 0.85], [0.635, 1.35], [0.62, 1.95], [0.612, 2.45]]) { pts.push(on(f, a)); nr.push(rad(a)); }
    G.part(band(pts, nr, 0.034 * s, 0.008 * s, cmul(c, 0.7), (t, p) => torsoW(P, Math.min(p[1], P.ty(0.80)))), { shade: 0.2 });
  }
}

function buildCrossbody(G, P, L, spec) {
  const s = P.s, c = col(spec.bagColor || '#3a3a3e'), e = L.top.ease + 0.008 * s; const tf = (f) => P.torso(P.ty(f));
  // strap runs from the right shoulder, across the chest, to the left hip and back up the back
  const pts = [], nr = []; const N = 7;
  const on = (f, a) => torsoRing(P, P.ty(f), e, [a], 0.80, f < 0.52)[0];
  pts.push([-tf(0.826).wx * 0.74, P.ty(0.838) + e + 0.004 * s, 0]); nr.push([0, 1, 0]);
  for (let i = 1; i <= N; i++) { const u = i / N, f = lerp(0.81, 0.585, u), a = lerp(-0.62, 1.35, u); pts.push(on(f, a)); nr.push([Math.sin(a), 0.08, Math.cos(a)]); }
  for (let i = 1; i <= N; i++) { const u = i / N, f = lerp(0.585, 0.81, u), a = lerp(1.35, TAU - 2.5, u * 0.0) + lerp(0, Math.PI + 0.62 - 1.35, u); pts.push(on(f, a)); nr.push([Math.sin(a), 0.08, Math.cos(a)]); }
  pts.push([-tf(0.826).wx * 0.74, P.ty(0.838) + e + 0.004 * s, 0]); nr.push([0, 1, 0]);
  G.part(band(pts, nr, 0.026 * s, 0.006 * s, cmul(c, 0.8), (t, p) => torsoW(P, p[1])), { shade: 0.2 });
  const hp = on(0.565, 1.2); G.part(slab([hp[0] + 0.028 * s, P.ty(0.545), hp[2] + 0.01 * s], 0.034 * s, 0.072 * s, 0.098 * s, c, W1(B.hips), { bevel: 0.5 }), { shade: 0.28 });
}

// items hanging from / held in the left hand, authored around the bind position `g` of the propL bone
function buildLeftItem(G, P, L, spec, g, kind) {
  const s = P.s, w = W1(B.propL);
  if (kind === 'plastic') {
    const rows = [[0.0, 0.010], [-0.05, 0.020], [-0.11, 0.060], [-0.19, 0.098], [-0.27, 0.108], [-0.33, 0.092], [-0.365, 0.05]]; const n = 12;
    const rings = rows.map(([y, r]) => ({ pts: ringXZ(g[0], g[1] + y * s, g[2], r * s * 0.8, r * s, n), c: WHITE, w, uv: (i, p, fr) => swUV('bag', fr, 0.5), k: y < -0.3 ? 0.85 : 1 }));
    G.part(loft(rings, { seam: true, capEnd: true }), { shade: 0.25 });
  } else if (kind === 'tote') {
    const c = col(spec.bagColor || '#d9c9a3'); G.part(slab([g[0], g[1] - 0.36 * s, g[2]], 0.042 * s, 0.165 * s, 0.155 * s, c, w, { bevel: 0.3 }), { shade: 0.25 });
    for (const sd of [-1, 1]) G.part(tube([[g[0], g[1] - 0.20 * s, g[2] + sd * 0.09 * s], [g[0], g[1] - 0.06 * s, g[2] + sd * 0.035 * s], [g[0], g[1] + 0.004, g[2]]], 0.006 * s, cmul(c, 0.8), w, { sides: 4 }));
  } else if (kind === 'drink') {
    const rows = [[-0.075, 0.033, '#3a2418'], [-0.045, 0.035, '#3a2418'], [-0.04, 0.0355, '#c9a47c'], [0.055, 0.041, '#cfae88'], [0.058, 0.043, '#f4f1ea'], [0.066, 0.043, '#f4f1ea']];
    G.part(loft(rows.map(([y, r, c]) => ({ pts: ringXZ(g[0], g[1] + y * s, g[2], r * s, r * s, 10), c: col(c), w })), { capStart: true, capEnd: true }), { shade: 0.2 });
    G.part(tube([[g[0], g[1] - 0.05 * s, g[2]], [g[0] + 0.006, g[1] + 0.12 * s, g[2] + 0.012]], 0.0045 * s, col(spec.strawColor || '#e2607a'), w, { sides: 5 }));
  } else if (kind === 'bowl') {
    const rows = [[-0.03, 0.028], [-0.022, 0.045], [0.0, 0.066], [0.022, 0.074]];
    G.part(loft(rows.map(([y, r]) => ({ pts: ringXZ(g[0], g[1] + y * s, g[2], r * s, r * s, 12), c: col('#f1ede4'), w })), { capStart: true }), { shade: 0.25 });
    G.part(ball([g[0], g[1] + 0.016 * s, g[2]], [0.066 * s, 0.012 * s, 0.066 * s], col('#d8b47a'), w, { seg: 10, rings: 4 }), { shade: 0.1 });
  }
}

// umbrella: returns { clearGeo } when the canopy is the separate transparent mesh
function buildUmbrella(G, P, spec, g, shaftLen) {
  const U = spec.umbrella; const clear = U.type === 'clear'; const s = P.child ? 0.78 : 1; const w = W1(B.propR);
  const R = (U.radius ?? (clear ? 0.53 : 0.52)) * s, D = R * 0.40; const apex = [g[0], g[1] + shaftLen, g[2]];
  const c = col(U.color || '#3f6f8f'), c2 = U.color2 ? col(U.color2) : cmul(c, 0.88); const metal = clear ? col('#e8e8ea') : col('#2a2c30');
  G.part(tube([[g[0], g[1] - 0.07, g[2]], apex], 0.0055, metal, w, { sides: 6 }));
  G.part(tube([apex, [apex[0], apex[1] + 0.05, apex[2]]], (t) => lerp(0.008, 0.003, t), metal, w, { sides: 5 }));
  const hc = clear ? col('#f4f4f2') : col(U.handle || '#3a2a22');
  G.part(tube([[g[0], g[1] + 0.06, g[2]], [g[0], g[1] - 0.085, g[2]], [g[0], g[1] - 0.118, g[2] + 0.012], [g[0], g[1] - 0.13, g[2] + 0.035], [g[0], g[1] - 0.12, g[2] + 0.056], [g[0], g[1] - 0.098, g[2] + 0.06]], 0.0105, hc, w, { sides: 6 }));
  const surf = (a, q, mid) => { const rr = R * q * (mid ? 1 - 0.07 * q * q : 1); return [apex[0] + Math.sin(a) * rr, apex[1] - D * Math.pow(q, 1.75) + (mid ? 0.014 * q * s : 0), apex[2] + Math.cos(a) * rr]; };
  const qs = [0.05, 0.38, 0.72, 1.0]; let clearGeo = null; const cp = [], ci = [];
  for (let p = 0; p < 8; p++) {
    const a0 = p * TAU / 8, a1 = (p + 1) * TAU / 8, am = (a0 + a1) / 2;
    if (clear) { const base = cp.length / 3; for (const q of qs) for (const [a, mid] of [[a0, false], [am, true], [a1, false]]) { const pt = surf(a, q, mid); cp.push(pt[0] - g[0], pt[1] - g[1], pt[2] - g[2]); } for (let j = 0; j < qs.length - 1; j++) for (let i = 0; i < 2; i++) { const A = base + j * 3 + i, Bq = A + 1, Cq = A + 3, Dq = Cq + 1; ci.push(A, Cq, Bq, Bq, Cq, Dq); } }
    else { const pc = p % 2 ? c2 : c; G.part(loft(qs.map(q => ({ pts: [surf(a0, q, false), surf(am, q, true), surf(a1, q, false)], c: pc, w })), { closed: false, flip: true, double: true, innerK: 0.5 }), { shade: 0.3 }); }
    // rib + tip
    const rib = qs.map(q => { const pt = surf(a0, q, false); return [pt[0], pt[1] - 0.005, pt[2]]; });
    if (clear) G.part(tube(rib, 0.0028, col('#f2f2f0'), w, { sides: 3 }));
    const tipP = surf(a0, 1.0, false); G.part(ball(tipP, [0.007, 0.007, 0.007], clear ? col('#f2f2f0') : cmul(c, 0.5), w, { seg: 4, rings: 2 }));
  }
  if (clear) {
    const rim = []; for (let i = 0; i <= 16; i++) { const a = i * TAU / 16; rim.push(surf(a, 1.0, i % 2 === 1)); }
    G.part(tube(rim, 0.0045, col('#f6f6f4'), w, { sides: 4, caps: false }));
    clearGeo = new THREE.BufferGeometry(); clearGeo.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); clearGeo.setIndex(ci); clearGeo.computeVertexNormals();
    const n = cp.length / 3; const cc = new Float32Array(n * 3).fill(1); clearGeo.setAttribute('color', new THREE.BufferAttribute(cc, 3)); clearGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  return { clearGeo, R, apexY: shaftLen };
}

function buildTrolley(G, P, spec, hand) {
  const w = W1(B.ground), c = col(spec.bagColor || '#b8463c'); const x = hand[0] + 0.02, z = hand[2] - 0.20;
  const y0 = 0.14, y1 = 0.62;
  G.part(slab([x, (y0 + y1) / 2, z], 0.15, (y1 - y0) / 2, 0.105, WHITE, w, { bevel: 0.35, uv: (i, p, fr) => swUV('plaid', 1 - Math.abs(2 * fr - 1), (p[1] - y0) / (y1 - y0)) }), { shade: 0.28 });
  G.part(slab([x, y1 + 0.015, z], 0.155, 0.02, 0.11, cmul(c, 0.7), w, { bevel: 0.4 }));
  for (const sd of [-1, 1]) {
    G.part(tube([[x + sd * 0.145, 0.065, z - 0.085], [x + sd * 0.175, 0.065, z - 0.085]], 0.065, col('#2a2a2c'), w, { sides: 10 }));
    G.part(tube([[x + sd * 0.12, 0.07, z - 0.10], [x + sd * 0.12, 0.60, z - 0.125], [x + sd * 0.10, hand[1] - 0.04, hand[2] - 0.06], [x + sd * 0.06, hand[1], hand[2]]], 0.009, col('#b9bdc2'), w, { sides: 5 }));
  }
  G.part(tube([[x - 0.075, hand[1], hand[2]], [x + 0.075, hand[1], hand[2]]], 0.012, col('#2a2a2c'), w, { sides: 6 }));
  G.part(tube([[x, 0.02, z + 0.09], [x, 0.14, z + 0.09]], 0.01, col('#b9bdc2'), w, { sides: 5 }));
}

// ---------------------------------------------------------------------------------------------------------------
// person: skeleton, mesh assembly and procedural animation
// ---------------------------------------------------------------------------------------------------------------
const PARENT = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', uaL: 'chest', faL: 'uaL', haL: 'faL', uaR: 'chest', faR: 'uaR', haR: 'faR', thL: 'hips', shL: 'thL', ftL: 'shL', thR: 'hips', shR: 'thR', ftR: 'shR', propR: 'haR', propL: 'haL' };
const D_STANCE = 0.62;
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3();

// Ankle path of one foot in body space for cycle phase ph (0 = heel strike). Stance feet move back at exactly body speed.
function footTraj(P, ph, stride, out, lift) {
  const fs = P.foot, aH = P.ankleY, heel = 0.05 * fs, ballZ = 0.125 * fs, half = stride * D_STANCE / 2, c0 = 0.02 * P.s;
  const zs = c0 + half, ze = c0 - half, pOff = 0.85, pOn = -0.30;
  const offZ = (ze + ballZ) + (-ballZ * Math.cos(pOff) + aH * Math.sin(pOff)), offY = ballZ * Math.sin(pOff) + aH * Math.cos(pOff);
  const onZ = (zs - heel) + (heel * Math.cos(pOn) + aH * Math.sin(pOn)), onY = -heel * Math.sin(pOn) + aH * Math.cos(pOn);
  if (ph < D_STANCE) {
    const u = ph / D_STANCE, zc = lerp(zs, ze, u);
    if (u < 0.14) { const p = pOn * (1 - u / 0.14); out.p = p; out.z = (zc - heel) + (heel * Math.cos(p) + aH * Math.sin(p)); out.y = -heel * Math.sin(p) + aH * Math.cos(p); }
    else if (u > 0.60) { const v = (u - 0.60) / 0.40, p = pOff * v * v; out.p = p; out.z = (zc + ballZ) + (-ballZ * Math.cos(p) + aH * Math.sin(p)); out.y = ballZ * Math.sin(p) + aH * Math.cos(p); }
    else { out.p = 0; out.z = zc; out.y = aH; }
  } else {
    const u = (ph - D_STANCE) / (1 - D_STANCE), e = u * u * (3 - 2 * u);
    out.z = lerp(offZ, onZ, e); out.y = lerp(offY, onY, e) + lift * Math.sin(Math.PI * u); out.p = lerp(pOff, pOn, smoothstep(0, 0.85, u));
  }
}

class Person {
  constructor(spec, ctx) {
    this.spec = spec; this.height = spec.height; const P = this.P = makeProportions(spec); const L = this.L = resolveLook(spec, P);
    const rng = new RNG((spec.seed || 1) * 7919 + 11);
    this.pose = spec.pose || 'walk'; this.phase = rng.next(); this.time = rng.range(0, 20); this.ph0 = rng.range(0, TAU);
    this.stepK = (P.elder ? 0.82 : 1) * (L.top.long ? 0.82 : L.bottom.type === 'skirt' ? 0.88 : 1);
    this.umbrella = !!spec.umbrella;
    const sitSpec = this.pose === 'sit';
    this.leftItem = spec.hold || (sitSpec ? 'bowl' : (['plastic', 'tote', 'trolley'].includes(spec.bag) ? spec.bag : null));
    if (this.pose === 'phone' && !this.leftItem) this.leftItem = 'phone';
    this.rightItem = this.umbrella ? 'umbrella' : (sitSpec ? 'chopsticks' : null);

    // --- skeleton -------------------------------------------------------------------------------------------
    const kneeX = lerp(P.ankX, P.hipX, (P.kneeY - P.ankleY) / (P.crotchY - P.ankleY));
    const hpR = handPt(P, -1), hpL = handPt(P, 1);
    const gripR = hpR(0.024, -0.078, 0.004);
    const gripL = (this.leftItem === 'drink' || this.leftItem === 'bowl') ? hpL(0.034, -0.072, 0.006) : hpL(0.012, -0.102, 0.0);
    const bp = {
      hips: [0, P.hipsBoneY, 0], spine: [0, P.spineY, 0], chest: [0, P.chestY, 0], neck: [0, P.neckY, 0.004], head: [0, P.headY, 0.014 * P.s],
      uaL: [P.shX, P.shY, 0], faL: [P.shX, P.elbowY, 0], haL: [P.shX, P.wristY, 0], uaR: [-P.shX, P.shY, 0], faR: [-P.shX, P.elbowY, 0], haR: [-P.shX, P.wristY, 0],
      thL: [P.hipX, P.hipY, 0], shL: [kneeX, P.kneeY, 0], ftL: [P.ankX, P.ankleY, 0], thR: [-P.hipX, P.hipY, 0], shR: [-kneeX, P.kneeY, 0], ftR: [-P.ankX, P.ankleY, 0],
      propR: gripR, propL: gripL, ground: [0, 0, 0],
    };
    const bones = this.b = BN.map((n) => { const bn = new THREE.Bone(); bn.name = n; bn.rotation.order = 'YXZ'; return bn; });
    BN.forEach((n, i) => { const par = PARENT[n]; const p = bp[n]; if (par) { const pp = bp[par]; bones[i].position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]); bones[B[par]].add(bones[i]); } else bones[i].position.set(p[0], p[1], p[2]); });
    this.bind = bp;
    const holder = new THREE.Group(); holder.add(bones[B.hips]); holder.add(bones[B.ground]);
    // where do the hands end up in the carrying poses? (needed to size the umbrella / place the trolley)
    const probe = (set, bone) => { set(); holder.updateMatrixWorld(true); const v = bones[bone].getWorldPosition(new THREE.Vector3()); for (const bn of bones) bn.rotation.set(0, 0, 0); holder.updateMatrixWorld(true); return [v.x, v.y, v.z]; };
    const R = (i, x, y, z) => bones[i].rotation.set(x, y, z);

    // --- geometry -------------------------------------------------------------------------------------------
    const G = new SkinGeo(); const hd = makeHead(P, spec); const hoodUp = L.top.hood === 'up';
    buildPelvis(G, P, L); if (L.bottom.type === 'skirt') buildSkirt(G, P, L);
    for (const sd of [1, -1]) { buildLeg(G, P, L, sd); buildShoe(G, P, L, sd); }
    buildTop(G, P, L, spec); if (spec.apron) buildApron(G, P, L, spec);
    buildNeck(G, P, L);
    const curlL = ({ plastic: 0.8, tote: 0.8, trolley: 0.85, drink: 0.55, bowl: 0.45, phone: 0.42 })[this.leftItem] ?? 0.22;
    const curlR = this.rightItem === 'umbrella' ? 0.95 : this.rightItem === 'chopsticks' ? 0.7 : 0.22;
    for (const sd of [1, -1]) { buildArm(G, P, L, sd); buildHand(G, P, L, sd, sd > 0 ? curlL : curlR); }
    buildHead(G, P, hd, L.skin, spec.face ?? 0);
    const hairCol = col((spec.hair && spec.hair.color) || '#1b1614');
    if (!(spec.hair && spec.hair.style === 'none')) buildHair(G, P, hd, { ...spec, _hoodUp: hoodUp }, hairCol);
    if (hoodUp) buildShell(G, hd, 'hood', L.top.c, { seed: 9, highlight: 0.08, rows: 8, chestBlend: 0.85, shade: 0.26 });
    buildHat(G, P, hd, spec); buildFaceExtras(G, P, hd, spec);
    if (spec.bag === 'backpack') buildBackpack(G, P, L, spec, false); else if (spec.bag === 'thermal') buildBackpack(G, P, L, spec, true); else if (spec.bag === 'crossbody') buildCrossbody(G, P, L, spec);
    if (this.leftItem === 'trolley') { this.trolleyArm = [0.40, 0, 0.10, -0.10]; const hnd = probe(() => { R(B.spine, P.elder ? 0.11 : 0.06, 0, 0); R(B.chest, P.elder ? 0.08 : 0.01, 0, 0); R(B.uaL, this.trolleyArm[0], 0, this.trolleyArm[2]); R(B.faL, this.trolleyArm[3], 0, 0); }, B.propL); hnd[1] -= 0.012 * P.H; buildTrolley(G, P, spec, hnd); }
    else if (this.leftItem === 'phone') {
      const c = hpL(0.020, -0.078, 0.008), hs = P.hand; G.part(slab(c, 0.0045 * hs, 0.074 * hs, 0.036 * hs, col('#1d2026'), W1(B.haL), { bevel: 0.5 }), { shade: 0.1 });
      G.part(slab([c[0] - 0.0052 * hs, c[1], c[2]], 0.0008 * hs, 0.068 * hs, 0.032 * hs, [0.75, 0.9, 1.15], W1(B.haL), { bevel: 0.3 }), { shade: 0 });
    } else if (this.leftItem) buildLeftItem(G, P, L, spec, gripL, this.leftItem);
    if (this.rightItem === 'chopsticks') { const hs = P.hand; for (const o of [0, 0.007]) G.part(tube([hpR(0.014 + o, -0.07, -0.05), hpR(0.02 + o * 0.3, -0.085, 0.17)], 0.0028 * hs, col('#c9a36a'), W1(B.haR), { sides: 4 })); }
    let clearGeo = null;
    if (this.umbrella) {
      this.umbArm = [-0.10, 0.10, -0.15, -1.92];
      const gp = probe(() => { R(B.uaR, this.umbArm[0], this.umbArm[1], this.umbArm[2]); R(B.faR, this.umbArm[3], 0, 0); }, B.propR);
      const shaft = clamp((P.H + (P.child ? 0.2 : 0.30) * P.s) - gp[1], 0.5, 0.95);
      clearGeo = buildUmbrella(G, P, spec, gripR, shaft).clearGeo;
    }

    // --- mesh -------------------------------------------------------------------------------------------------
    const geo = G.build(); this.tris = geo.index.count / 3;
    const mesh = this.mesh = new THREE.SkinnedMesh(geo, ctx.bodyMat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'person:' + (spec.name || '');
    mesh.add(bones[B.hips]); mesh.add(bones[B.ground]); mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, P.H * 0.6, 0), P.H * 0.75 + 0.9); mesh.boundingSphere = geo.boundingSphere.clone();
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(-1.2, -0.1, -1.2), new THREE.Vector3(1.2, P.H + 0.9, 1.2)); mesh.boundingBox = geo.boundingBox.clone();
    this.root = new THREE.Group(); this.root.name = spec.name || 'person'; this.root.add(mesh); this.draws = 1;
    if (clearGeo) { const cm = new THREE.Mesh(clearGeo, ctx.clearMat); cm.renderOrder = 6; cm.castShadow = false; cm.receiveShadow = false; bones[B.propR].add(cm); this.canopy = cm; this.tris += clearGeo.index.count / 3; this.draws = 2; }

    // --- animation state ----------------------------------------------------------------------------------------
    this.E = new Float32Array(BN.length * 3); this.from = BN.map(() => new THREE.Quaternion()); this.fromPos = new THREE.Vector3(); this.fade = 1; this.key = null;
    this.fL = { z: 0, y: P.ankleY, p: 0 }; this.fR = { z: 0, y: P.ankleY, p: 0 }; this.hj = P.hipY;
    this.update(0, 0);
  }

  setPose(name) { this.pose = name; return this; }

  update(dt, speed = 0) {
    const P = this.P, b = this.b, E = this.E; dt = Math.min(Math.max(dt || 0, 0), 0.1); this.time += dt; const t = this.time;
    const sit = this.pose === 'sit', walking = speed > 0.05 && !sit;
    const key = walking ? 'walk' : (this.pose === 'walk' ? 'stand' : this.pose);
    if (key !== this.key) { if (this.key !== null) { for (let i = 0; i < b.length; i++) this.from[i].copy(b[i].quaternion); this.fromPos.copy(b[0].position); this.fade = 0; } this.key = key; }
    E.fill(0);
    const S = (i, x = 0, y = 0, z = 0) => { E[i * 3] = x; E[i * 3 + 1] = y; E[i * 3 + 2] = z; };
    const A = (i, x = 0, y = 0, z = 0) => { E[i * 3] += x; E[i * 3 + 1] += y; E[i * 3 + 2] += z; };
    const fL = this.fL, fR = this.fR, aH = P.ankleY; let hjT = P.hipY, hipX = 0, hipZ = 0, hipsYaw = 0, hipsRoll = 0, hipsPitch = 0, ph = this.phase, amp = 0;
    const breathe = Math.sin(t * 1.7 + this.ph0), look = Math.sin(t * 0.31 + this.ph0 * 3) * 0.6 + Math.sin(t * 0.83 + this.ph0) * 0.4;

    if (walking) {
      const step = P.H * (0.215 + 0.125 * Math.min(speed, 1.9)) * this.stepK, stride = 2 * step;
      this.phase = ph = (this.phase + dt * speed / stride) % 1;
      footTraj(P, ph, stride, fL, 0.035 * P.s); footTraj(P, (ph + 0.5) % 1, stride, fR, 0.035 * P.s);
      const c = Math.cos(TAU * ph), s2 = Math.sin(TAU * (ph - 0.06)); amp = clamp(speed / 1.3, 0.45, 1.3) * this.stepK;
      hipsYaw = -0.075 * c * amp; hipsRoll = 0.034 * s2 * amp; hipX = 0.015 * s2 * P.s; hjT = P.hipY - 0.012 * P.H * amp;
      S(B.spine, 0.035 + 0.02 * speed, -hipsYaw * 0.8, -hipsRoll * 0.6); S(B.chest, 0.01 + 0.008 * breathe, -hipsYaw * 0.9, -hipsRoll * 0.5);
      S(B.neck, -0.02, hipsYaw * 0.35, 0); S(B.head, 0.015 * Math.sin(2 * TAU * ph) - 0.02, hipsYaw * 0.35 + 0.05 * look, 0);
      for (const sd of [1, -1]) { const fwd = -sd * c; const ua = sd > 0 ? B.uaL : B.uaR, fa = sd > 0 ? B.faL : B.faR; S(ua, 0.05 - 0.36 * amp * fwd, 0, sd * 0.075); S(fa, -(0.24 + 0.22 * Math.max(0, fwd) * amp), 0, 0); S(sd > 0 ? B.haL : B.haR, 0, 0, sd * -0.05); }
    } else if (sit) {
      const s = P.s; hjT = 0.45 + 0.088 * s; fL.z = P.tl * 0.93; fL.y = aH; fL.p = 0; fR.z = P.tl * 0.84; fR.y = aH; fR.p = 0;
      S(B.spine, 0.16 + 0.01 * breathe, 0, 0); S(B.chest, 0.12, 0, 0); S(B.neck, 0.06, 0, 0); S(B.head, 0.14, 0.06 * look, 0);
      const u = (t % 3.4) / 3.4, m = smoothstep(0.08, 0.26, u) * (1 - smoothstep(0.42, 0.62, u));
      S(B.uaL, -0.50, -0.30, 0.10); S(B.faL, -1.50, 0, 0); S(B.haL, 0, 0.9, 0);
      S(B.uaR, -0.55 - 0.32 * m, 0.30 + 0.12 * m, -0.16); S(B.faR, -1.50 - 0.62 * m, 0, 0); S(B.haR, 0.1, -0.7, 0);
      A(B.head, 0.10 * m, 0, 0);
    } else {
      fL.z = 0.018 * P.s; fL.y = aH; fL.p = 0; fR.z = -0.012 * P.s; fR.y = aH; fR.p = 0; hipX = 0.006 * Math.sin(t * 0.7 + this.ph0) * P.s;
      S(B.spine, 0.02, 0, 0); S(B.chest, 0.012 * breathe, 0, 0); S(B.neck, 0, 0.06 * look, 0); S(B.head, 0.02 * Math.sin(t * 0.23), 0.18 * look, 0);
      for (const sd of [1, -1]) { S(sd > 0 ? B.uaL : B.uaR, 0.03, 0, sd * 0.075); S(sd > 0 ? B.faL : B.faR, -0.16, 0, 0); }
      if (this.pose === 'vendor') {
        for (const sd of [1, -1]) { const w = Math.sin(t * 2.6 + (sd > 0 ? 0 : 1.9)); S(sd > 0 ? B.uaL : B.uaR, -0.34 + 0.05 * w, sd * -0.20, sd * 0.10); S(sd > 0 ? B.faL : B.faR, -1.12 + 0.16 * w, 0, 0); S(sd > 0 ? B.haL : B.haR, 0.1, sd * 0.5, 0); }
        const up = smoothstep(0.55, 0.9, Math.sin(t * 0.37 + this.ph0)); S(B.neck, 0.08 * (1 - up), 0, 0); S(B.head, 0.20 * (1 - up) - 0.02, 0.22 * up * Math.sin(this.ph0 * 5), 0); A(B.spine, 0.05, 0, 0);
      }
    }
    if (P.elder) { A(B.spine, 0.05, 0, 0); A(B.chest, 0.07, 0, 0); A(B.neck, -0.06, 0, 0); A(B.head, -0.04, 0, 0); }

    // --- carried items override the arms ---
    if (this.rightItem === 'umbrella') {
      const u = this.umbArm, bob = walking ? 0.03 * Math.sin(2 * TAU * ph) : 0.008 * breathe;
      S(B.uaR, u[0], u[1], u[2]); S(B.faR, u[3] + bob, 0, 0); S(B.haR, -(Math.PI / 2) - (u[0] + u[3] + bob) - E[B.spine * 3] - E[B.chest * 3], 0, 0);
    }
    const li = this.leftItem;
    if (li === 'drink') { S(B.uaL, -0.16, -0.26, 0.09); S(B.faL, -1.42 + (walking ? 0.03 * Math.sin(2 * TAU * ph) : 0), 0, 0); S(B.haL, 0, 0.25, 0); }
    else if (li === 'phone' && !sit) { S(B.uaL, -0.40, -0.36, 0.10); S(B.faL, -1.82, 0, 0); S(B.haL, 0.12, 1.15, 0); A(B.neck, 0.12, 0, 0); S(B.head, 0.26, 0, 0); }
    else if (li === 'plastic' || li === 'tote') { E[B.uaL * 3] *= 0.3; E[B.uaL * 3] += 0.02; S(B.faL, -0.10, 0, 0); }
    else if (li === 'trolley') { const a = this.trolleyArm; S(B.uaL, a[0], a[1], a[2]); S(B.faL, a[3], 0, 0); S(B.haL, 0, 0, 0); }

    // --- pelvis height from leg reach, then 2-bone IK in the sagittal plane ---
    const tl = P.tl, sl = P.sl, Lmax = (tl + sl) * 0.998;
    for (const f of [fL, fR]) { const dz = f.z - hipZ; hjT = Math.min(hjT, f.y + Math.sqrt(Math.max(1e-4, Lmax * Lmax - dz * dz))); }
    this.hj = (dt > 0 && walking && this.fade >= 1) ? this.hj + (hjT - this.hj) * (1 - Math.exp(-dt * 34)) : hjT;
    const hj = Math.min(this.hj, hjT + 0.004);
    S(B.hips, hipsPitch, hipsYaw, hipsRoll);
    for (const sd of [1, -1]) {
      const f = sd > 0 ? fL : fR; const dz = f.z - hipZ, dy = f.y - hj; const d = clamp(Math.hypot(dz, dy), 0.05, Lmax);
      const g = Math.atan2(dz, -dy), k = Math.PI - Math.acos(clamp((tl * tl + sl * sl - d * d) / (2 * tl * sl), -1, 1)), be = Math.acos(clamp((tl * tl + d * d - sl * sl) / (2 * tl * d), -1, 1));
      const thx = -(g + be) - hipsPitch; const toe = sit ? 0.10 : 0.09;
      S(sd > 0 ? B.thL : B.thR, thx, sd * toe - hipsYaw * 0.85, -hipsRoll); S(sd > 0 ? B.shL : B.shR, k, 0, 0); S(sd > 0 ? B.ftL : B.ftR, f.p - (thx + hipsPitch + k), 0, 0);
    }

    // --- apply, cross-fading whenever the state changes ---
    for (let i = 0; i < 17; i++) b[i].rotation.set(E[i * 3], E[i * 3 + 1], E[i * 3 + 2]);
    b[0].position.set(hipX, hj + (P.hipsBoneY - P.hipY), hipZ);
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / 0.28); const k = this.fade * this.fade * (3 - 2 * this.fade);
      for (let i = 0; i < 17; i++) { _q.copy(b[i].quaternion); b[i].quaternion.copy(this.from[i]).slerp(_q, k); }
      _v.copy(b[0].position); b[0].position.copy(this.fromPos).lerp(_v, k);
    }
    // --- props keep their own world orientation (umbrella stays upright, bags hang) ---
    if (this.rightItem === 'umbrella') {
      _q.copy(b[B.hips].quaternion).multiply(b[B.spine].quaternion).multiply(b[B.chest].quaternion).multiply(b[B.uaR].quaternion).multiply(b[B.faR].quaternion).multiply(b[B.haR].quaternion).invert();
      _e.set(-0.12 + (walking ? 0.014 * Math.sin(2 * TAU * ph + 0.6) : 0.006 * breathe), 0, -0.15 + (walking ? 0.016 * Math.sin(TAU * ph) : 0)); b[B.propR].quaternion.copy(_q).multiply(_q2.setFromEuler(_e));
    }
    if (li && li !== 'phone' && li !== 'trolley') {
      _q.copy(b[B.hips].quaternion).multiply(b[B.spine].quaternion).multiply(b[B.chest].quaternion).multiply(b[B.uaL].quaternion).multiply(b[B.faL].quaternion).multiply(b[B.haL].quaternion).invert();
      const hang = li === 'plastic' || li === 'tote'; _e.set(hang && walking ? 0.10 * Math.sin(TAU * ph + 2.2) * amp : 0, 0, hang && walking ? 0.03 * Math.sin(2 * TAU * ph) : 0); b[B.propL].quaternion.copy(_q).multiply(_q2.setFromEuler(_e));
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// casting
// ---------------------------------------------------------------------------------------------------------------
const HC = { black: '#1a1513', soft: '#261c18', brown: '#4a2f22', tea: '#6d4630', grey: '#8d8984', silver: '#bdb9b2', dyed: '#3d2823' };

function makePresets() {
  const list = [
    { name: '女大生', gender: 'f', age: 'young', height: 1.61, build: 0.95, face: 0, hair: { style: 'long', color: HC.tea }, top: { type: 'hoodie', color: '#ebe1cc' }, bottom: { type: 'jeans', color: '#7391b6', fit: 'wide' }, shoes: { type: 'sneakers', color: '#f4f2ec' }, hold: 'drink', umbrella: { type: 'clear' }, speed: 1.05 },
    { name: '男大生', gender: 'm', age: 'young', height: 1.75, build: 0.97, face: 3, glasses: '#1c1c20', hair: { style: 'short', color: HC.black }, top: { type: 'jacket', color: '#35526e', open: true, color2: '#eeeae0' }, bottom: { type: 'trousers', color: '#b3a281', fit: 'straight' }, shoes: { type: 'sneakers', color: '#f1f0ea' }, bag: 'backpack', bagColor: '#2f333b', umbrella: { type: 'solid', color: '#2f6b57' }, speed: 1.25 },
    { name: '上班族小姐', gender: 'f', age: 'adult', height: 1.60, build: 0.95, face: 6, mask: '#f2f2ee', hair: { style: 'bob', color: HC.black }, top: { type: 'coat', color: '#c8ad84', collar: '#bfa278' }, bottom: { type: 'skirt', color: '#2c3550', hem: 0.40, flare: 0.14 }, legs: '#2b2b31', shoes: { type: 'loafers', color: '#1f1d1c', sole: '#141312' }, bag: 'tote', bagColor: '#3a3d47', umbrella: { type: 'solid', color: '#b8392f', color2: '#a22f27' }, speed: 1.2 },
    { name: '上班族先生', gender: 'm', age: 'adult', height: 1.72, build: 1.0, face: 7, hair: { style: 'sidepart', color: HC.black }, top: { type: 'shirt', color: '#eef0f2', hem: 0.60, ease: 0.008, tucked: true }, bottom: { type: 'trousers', color: '#2e3440', fit: 'straight', belt: '#191818' }, shoes: { type: 'loafers', color: '#22201e', sole: '#151413' }, bag: 'crossbody', bagColor: '#2b2c30', hold: 'phone', umbrella: { type: 'solid', color: '#23272d' }, speed: 1.3 },
    { name: '阿嬤', gender: 'f', age: 'elder', height: 1.52, build: 1.12, belly: 0.02, face: 9, hair: { style: 'perm', color: HC.dyed }, top: { type: 'blouse', pattern: 'floral' }, bottom: { type: 'trousers', color: '#3b3650', fit: 'straight' }, shoes: { type: 'sandals', color: '#7a4a3a', sole: '#5a3a30' }, bag: 'trolley', bagColor: '#b8463c', umbrella: { type: 'solid', color: '#b25580', color2: '#c96a94' }, speed: 0.72 },
    { name: '阿公', gender: 'm', age: 'elder', height: 1.63, build: 1.04, belly: 0.035, face: 10, hair: { style: 'crop', color: HC.silver }, top: { type: 'tank', color: '#efede6' }, bottom: { type: 'shorts', color: '#6c7176', hem: 0.345 }, shoes: { type: 'flipflops', color: '#2d62b0', sole: '#f2f0ea' }, bag: 'plastic', umbrella: { type: 'solid', color: '#2a2d33' }, speed: 0.8 },
    { name: '媽媽', gender: 'f', age: 'adult', height: 1.59, build: 1.0, face: 5, hair: { style: 'pony', color: HC.soft, tie: '#3f6fa0' }, top: { type: 'shirt', color: '#a9c4dc', sleeve: 0.72 }, bottom: { type: 'jeans', color: '#3f5676', fit: 'slim' }, shoes: { type: 'sneakers', color: '#d9d9d6' }, bag: 'crossbody', bagColor: '#8a5a3c', umbrella: { type: 'solid', color: '#e7b93c', color2: '#f0cb5e', radius: 0.58 }, speed: 0.85 },
    { name: '小孩', gender: 'f', age: 'child', height: 1.10, build: 1.0, face: 11, hair: { style: 'bowl', color: HC.black }, top: { type: 'raincoat', color: '#f2c22c', hem: 0.33 }, bottom: { type: 'shorts', color: '#4a5a78', hem: 0.36 }, shoes: { type: 'boots', color: '#d2403a', sole: '#a82f2b', top: 0.2 }, speed: 0.85 },
    { name: '外送員', gender: 'm', age: 'young', height: 1.73, build: 1.0, face: 4, hat: { type: 'helmet', color: '#e9e9e6' }, hair: { style: 'short', color: HC.black }, top: { type: 'jacket', color: '#e06a2c', collar: '#2b2f36' }, bottom: { type: 'shorts', color: '#2b2f36', hem: 0.34 }, shoes: { type: 'sneakers', color: '#33363c', sole: '#e8e8e4' }, bag: 'thermal', bagColor: '#2a8f7e', hold: 'phone', speed: 1.45 },
    { name: '豆花阿姨', gender: 'f', age: 'adult', height: 1.56, build: 1.08, belly: 0.012, face: 14, hair: { style: 'bun', color: HC.soft }, top: { type: 'tee', color: '#d8837a' }, sleeves: '#5f84ab', apron: '#2f5d57', bottom: { type: 'trousers', color: '#3a3a44', fit: 'straight' }, shoes: { type: 'sneakers', color: '#e6e3da' }, pose: 'vendor' },
    { name: '攤販大哥', gender: 'm', age: 'adult', height: 1.70, build: 1.1, belly: 0.03, face: 8, hat: { type: 'cap', color: '#b53a2e' }, hair: { style: 'short', color: HC.black }, top: { type: 'tee', color: '#efece3' }, apron: '#27405e', bottom: { type: 'shorts', color: '#4b5046', hem: 0.345 }, shoes: { type: 'flipflops', color: '#2d62b0', sole: '#f2f0ea' }, pose: 'vendor' },
    { name: '高中女生', gender: 'f', age: 'teen', height: 1.58, build: 0.93, face: 12, hair: { style: 'pony', color: HC.black, tie: '#f2f2ee' }, top: { type: 'shirtS', color: '#f3f3ef' }, bottom: { type: 'skirt', color: '#27314f', hem: 0.315, flare: 0.36, pleat: true }, shoes: { type: 'sneakers', color: '#f4f4f0' }, bag: 'backpack', bagColor: '#7a2f3a', umbrella: { type: 'clear' }, speed: 1.1 },
    { name: '高中男生', gender: 'm', age: 'teen', height: 1.70, build: 0.92, face: 13, hair: { style: 'short', color: HC.black }, top: { type: 'shirtS', color: '#f3f3ef' }, bottom: { type: 'trousers', color: '#26304d', fit: 'straight' }, shoes: { type: 'sneakers', color: '#26272b', sole: '#ecece8' }, bag: 'backpack', bagColor: '#2b3f38', umbrella: { type: 'solid', color: '#3b6ea8' }, speed: 1.2 },
    { name: '情侶女孩', gender: 'f', age: 'young', height: 1.60, build: 0.93, face: 1, hair: { style: 'longbangs', color: HC.soft }, top: { type: 'dress', color: '#d9a59f' }, shoes: { type: 'sneakers', color: '#f4f2ec' }, bag: 'crossbody', bagColor: '#6b4a3a', group: 'couple', speed: 1.0 },
    { name: '情侶男孩', gender: 'm', age: 'young', height: 1.78, build: 0.98, face: 4, hat: { type: 'cap', color: '#2d2f36' }, hair: { style: 'short', color: HC.black }, top: { type: 'tee', pattern: 'breton', ease: 0.016 }, bottom: { type: 'shorts', color: '#8a7f66', hem: 0.345 }, shoes: { type: 'sneakers', color: '#f1f0ea' }, umbrella: { type: 'solid', color: '#2c3f63', radius: 0.6 }, group: 'couple', speed: 1.0 },
    { name: '雨衣路人', gender: 'm', age: 'adult', height: 1.68, build: 1.02, face: 7, hair: { style: 'short', color: HC.black }, top: { type: 'raincoat', color: '#3f78b5' }, bottom: { type: 'trousers', color: '#30343c', fit: 'straight' }, shoes: { type: 'boots', color: '#1f2a44', sole: '#141a2c', top: 0.17 }, bag: 'plastic', speed: 1.1 },
    { name: '吃麵客人', gender: 'm', age: 'young', height: 1.74, build: 1.0, face: 3, hair: { style: 'sidepart', color: HC.brown }, top: { type: 'tee', color: '#5d7f6b' }, bottom: { type: 'shorts', color: '#3a3f4a', hem: 0.35 }, shoes: { type: 'flipflops', color: '#2d62b0', sole: '#f2f0ea' }, pose: 'sit' },
    { name: '滑手機女孩', gender: 'f', age: 'young', height: 1.63, build: 0.95, face: 2, mask: '#bfe0ea', hair: { style: 'bob', color: HC.brown }, top: { type: 'hoodie', color: '#8fa7c4' }, bottom: { type: 'shorts', color: '#e9e4d6', hem: 0.40 }, shoes: { type: 'sneakers', color: '#f4f2ec' }, bag: 'crossbody', bagColor: '#2d2f36', pose: 'phone', hold: 'phone' },
  ];
  list.forEach((s, i) => { s.seed = i + 1; });
  return list;
}

const PLAYER = { name: '旅人', gender: 'm', age: 'young', height: 1.74, build: 0.98, face: 4, seed: 99, hair: { style: 'short', color: HC.black }, top: { type: 'raincoat', color: '#f6c419', hood: 'down', hem: 0.36 }, bottom: { type: 'jeans', color: '#2d3a52', fit: 'straight' }, shoes: { type: 'boots', color: '#7a4a2c', sole: '#4a2c1a', top: 0.22 }, bag: 'backpack', bagColor: '#2f7f86', emblem: '#f6c419', umbrella: null, speed: 1.4 };

/**
 * createPeople(mat, { seed }) -> { presets, playerSpec, make(spec), atlas, bodyMat }
 *   mat: result of createMaterials() (only mat.plasticClear is used, for clear umbrella canopies).
 *
 * Person = make(spec):
 *   root      THREE.Group, metres, facing +Z. Feet on y = 0 at the origin (for pose 'sit' the origin is the stool centre:
 *             pelvis above it on a 0.45 m seat, feet in front).
 *   height, spec, tris, draws (1, or 2 with a clear umbrella), mesh (SkinnedMesh), canopy (clear umbrella Mesh | undefined)
 *   update(dt, speed)  every frame. speed > 0.05 m/s plays the walk cycle (stance feet travel back at exactly `speed`, so
 *                      moving root by speed*dt along its facing gives no foot sliding); 0 holds the current idle pose.
 *   setPose(name)      'walk' | 'stand' | 'phone' | 'vendor' | 'sit'  (state changes cross-fade over ~0.3 s)
 *
 * Spec fields (all optional except gender/height):
 *   name, seed, gender 'f'|'m', age 'child'|'teen'|'young'|'adult'|'elder', height (m), build (0.9 slim .. 1.15), belly (m),
 *   face 0..14 (index into FACES; also fixes the skin tone), glasses colour|true, mask colour|true,
 *   hair { style: short|crop|sidepart|bob|long|longbangs|pony|bun|perm|bowl|none, color, tie }, hat { type: cap|helmet, color },
 *   top { type: tee|polo|tank|shirt|shirtS|blouse|hoodie|jacket|cardigan|raincoat|dress|coat, color, color2 (lining when open),
 *         open, hood 'down'|'up', collar colour, cuff colour, pattern 'breton'|'plaid'|'floral', sleeve 0..1, hem, ease, flare, tucked },
 *   bottom { type: jeans|trousers|shorts|skirt|none, color, fit slim|straight|wide, hem, flare, pleat, belt colour }, legs (tights colour),
 *   shoes { type: sneakers|boots|loafers|flipflops|sandals, color, sole, top }, apron colour, sleeves (arm-cover colour),
 *   bag backpack|thermal|crossbody|tote|plastic|trolley, bagColor, emblem colour, hold 'drink'|'phone',
 *   umbrella { type 'clear'|'solid', color, color2, radius, handle }, pose (default pose), speed (suggested walking speed), group.
 */
export function createPeople(mat, { seed = 7 } = {}) {
  const atlas = paintAtlas();
  const bodyMat = new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, roughness: 0.72, metalness: 0.0, envMapIntensity: 0.75 }); bodyMat.name = 'people';
  const clearMat = (mat && mat.plasticClear) || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const ctx = { bodyMat, clearMat, seed };
  return { presets: makePresets(), playerSpec: { ...PLAYER }, make: (spec) => new Person(spec, ctx), atlas, bodyMat };
}
