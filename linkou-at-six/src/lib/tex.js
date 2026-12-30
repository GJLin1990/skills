// Canvas-based texture painting helpers: everything in the game is painted procedurally at load.
import * as THREE from 'three';
import { fbm, clamp } from './util.js';

export function makeCanvas(w, h = w) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

export function canvasTexture(canvas, { srgb = true, repeat = true, aniso = 8, mip = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  t.generateMipmaps = mip;
  t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  return t;
}

export function rgb(c) {
  if (Array.isArray(c)) return c;
  const col = new THREE.Color(c);
  // work in display (sRGB) space for canvas painting
  const s = col.clone().convertLinearToSRGB();
  return [s.r * 255, s.g * 255, s.b * 255];
}
export const css = (c, a = 1) => { const [r, g, b] = rgb(c); return `rgba(${r | 0},${g | 0},${b | 0},${a})`; };
export function mixc(a, b, t) { const A = rgb(a), B = rgb(b); return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; }
export function shade(c, k) { const A = rgb(c); return [clamp(A[0] * k, 0, 255), clamp(A[1] * k, 0, 255), clamp(A[2] * k, 0, 255)]; }

// Per-pixel painter. fn(u, v, x, y) -> [r,g,b] (0..255) or [r,g,b,a].
export function paintPixels(canvas, fn) {
  const ctx = canvas.getContext('2d'); const w = canvas.width, h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4; const c = fn(x / w, y / h, x, y, d, o);
    if (c) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = c.length > 3 ? c[3] : 255; }
  }
  ctx.putImageData(img, 0, 0);
}

// Tileable, hand-painted looking mottling: large soft blotches + fine grain, multiplied over what is there.
export function mottle(canvas, { amp = 0.12, scale = 4, oct = 4, seed = 1, grain = 0.03, warm = 0.02 } = {}) {
  const ctx = canvas.getContext('2d'); const w = canvas.width, h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  let s = seed * 7919 + 13;
  const rnd = () => { s = (Math.imul(s, 1103515245) + 12345) | 0; return ((s >>> 8) & 0xffff) / 65535; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    const n = fbm(x / w * scale, y / h * scale, oct, seed, scale) - 0.5;
    const n2 = fbm(x / w * scale * 2 + 9.1, y / h * scale * 2 + 3.3, 2, seed + 51, scale * 2) - 0.5;
    const k = 1 + n * 2 * amp + (rnd() - 0.5) * 2 * grain;
    d[o] = clamp(d[o] * (k + n2 * warm * 2), 0, 255);
    d[o + 1] = clamp(d[o + 1] * k, 0, 255);
    d[o + 2] = clamp(d[o + 2] * (k - n2 * warm * 2), 0, 255);
  }
  ctx.putImageData(img, 0, 0);
}

// Draw something that may cross the edge so the texture stays seamless.
export function wrapDraw(ctx, w, h, x, y, r, fn) {
  for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
    const px = x + ox * w, py = y + oy * h;
    if (px + r < 0 || px - r > w || py + r < 0 || py - r > h) continue;
    fn(px, py);
  }
}

// Loose brush strokes for a painterly surface. color(rng) -> css string.
export function strokes(canvas, rng, { count = 200, color, alpha = 0.08, len = [20, 80], wid = [3, 10], angle = 0, spread = Math.PI } = {}) {
  const ctx = canvas.getContext('2d'); const w = canvas.width, h = canvas.height;
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rng.range(0, w), y = rng.range(0, h);
    const L = rng.range(len[0], len[1]), W = rng.range(wid[0], wid[1]);
    const a = angle + rng.range(-spread, spread) * 0.5;
    ctx.globalAlpha = alpha * rng.range(0.4, 1);
    ctx.strokeStyle = color(rng); ctx.lineWidth = W;
    wrapDraw(ctx, w, h, x, y, L, (px, py) => {
      ctx.beginPath(); ctx.moveTo(px - Math.cos(a) * L / 2, py - Math.sin(a) * L / 2);
      ctx.quadraticCurveTo(px + rng.range(-W, W), py + rng.range(-W, W), px + Math.cos(a) * L / 2, py + Math.sin(a) * L / 2); ctx.stroke();
    });
  }
  ctx.restore();
}

// Tangent-space normal map from a grayscale height canvas (tileable Sobel).
export function heightToNormal(src, strength = 2) {
  const w = src.width, h = src.height;
  const sd = src.getContext('2d').getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h); const octx = out.getContext('2d'); const img = octx.createImageData(w, h); const d = img.data;
  const H = (x, y) => sd[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
    const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const o = (y * w + x) * 4;
    d[o] = (nx * 0.5 + 0.5) * 255; d[o + 1] = (ny * 0.5 + 0.5) * 255; d[o + 2] = (nz * 0.5 + 0.5) * 255; d[o + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return out;
}

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
