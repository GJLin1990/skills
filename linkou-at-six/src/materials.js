// Shared material library. All surfaces are painted on canvases at load: no image files.
// Convention: UVs are in metres; most materials use vertex colours as a tint so one texture serves many buildings.
import * as THREE from 'three';
import { RNG, fbm, clamp } from './lib/util.js';
import { makeCanvas, canvasTexture, css, shade, mottle, strokes, heightToNormal, roundRect, paintPixels, wrapDraw } from './lib/tex.js';

// ---- painters -------------------------------------------------------------------------------------------------
function tileGrid(size, { cols, rows, stagger = 0, gap = 3, grout = [142, 140, 132], color, bevel = 0.07, seed = 1, round = 2, chip = 0 }) {
  const c = makeCanvas(size), hc = makeCanvas(size), rc = makeCanvas(size);
  const ctx = c.getContext('2d'), hx = hc.getContext('2d'), rx = rc.getContext('2d');
  ctx.fillStyle = css(grout); ctx.fillRect(0, 0, size, size);
  hx.fillStyle = '#4a4a4a'; hx.fillRect(0, 0, size, size);
  rx.fillStyle = '#e6e6e6'; rx.fillRect(0, 0, size, size);
  const tw = size / cols, th = size / rows;
  for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) {
    const off = (j % 2) * stagger * tw; const x = i * tw + off, y = j * th;
    const ii = ((i % cols) + cols) % cols; const r2 = new RNG(seed * 1000 + j * 131 + ii * 17 + 5);
    const col = color(r2, ii, j);
    const g = ctx.createLinearGradient(0, y, 0, y + th);
    g.addColorStop(0, css(shade(col, 1 + bevel))); g.addColorStop(0.45, css(col)); g.addColorStop(1, css(shade(col, 1 - bevel * 1.4)));
    ctx.fillStyle = g; roundRect(ctx, x + gap / 2, y + gap / 2, tw - gap, th - gap, round); ctx.fill();
    // a soft hand-painted highlight along the top-left edge
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + gap / 2 + 1, y + th - gap); ctx.lineTo(x + gap / 2 + 1, y + gap / 2 + 1); ctx.lineTo(x + tw - gap, y + gap / 2 + 1); ctx.stroke();
    const missing = chip > 0 && r2.chance(chip);
    hx.fillStyle = missing ? '#5a5a5a' : `rgb(${200 + r2.int(-12, 12)},0,0)`; hx.fillStyle = missing ? '#5a5a5a' : '#d0d0d0';
    roundRect(hx, x + gap / 2 + 1, y + gap / 2 + 1, tw - gap - 2, th - gap - 2, round); hx.fill();
    hx.fillStyle = missing ? '#5a5a5a' : '#f2f2f2'; roundRect(hx, x + gap / 2 + 3, y + gap / 2 + 3, tw - gap - 6, th - gap - 6, round); hx.fill();
    rx.fillStyle = missing ? '#e6e6e6' : `rgb(0,${r2.int(52, 84)},0)`; roundRect(rx, x + gap / 2, y + gap / 2, tw - gap, th - gap, round); rx.fill();
    if (missing) { ctx.fillStyle = css(shade(grout, 0.85)); roundRect(ctx, x + gap / 2, y + gap / 2, tw - gap, th - gap, round); ctx.fill(); }
  }
  return { c, hc, rc };
}

function finishSet(set, { seed = 1, amp = 0.07, scale = 3, normal = 1.6, strokeAlpha = 0.05, repeat = 1, rough = true }) {
  mottle(set.c, { amp, scale, seed, grain: 0.02, warm: 0.025 });
  const rng = new RNG(seed + 99);
  strokes(set.c, rng, { count: 140, color: r => (r.chance(0.5) ? 'rgb(255,250,240)' : 'rgb(60,70,80)'), alpha: strokeAlpha, len: [30, 120], wid: [6, 22] });
  const map = canvasTexture(set.c); const normalMap = canvasTexture(heightToNormal(set.hc, normal), { srgb: false });
  const out = { map, normalMap };
  if (rough && set.rc) out.roughnessMap = canvasTexture(set.rc, { srgb: false });
  for (const t of Object.values(out)) t.repeat.set(repeat, repeat);
  return out;
}

function paintConcrete(size, seed) {
  const c = makeCanvas(size), hc = makeCanvas(size); const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(232,230,224)'; ctx.fillRect(0, 0, size, size);
  mottle(c, { amp: 0.075, scale: 3, oct: 5, seed, grain: 0.03, warm: 0.025 });
  const rng = new RNG(seed);
  strokes(c, rng, { count: 200, color: r => (r.chance(0.55) ? 'rgb(250,248,240)' : 'rgb(120,128,132)'), alpha: 0.05, len: [40, 160], wid: [10, 34] });
  // faint vertical weather streaks
  strokes(c, rng, { count: 40, color: () => 'rgb(70,78,80)', alpha: 0.06, len: [120, 300], wid: [4, 12], angle: Math.PI / 2, spread: 0.08 });
  // hairline cracks
  ctx.strokeStyle = 'rgba(90,90,90,0.16)'; ctx.lineWidth = 1;
  for (let k = 0; k < 2; k++) { let x = rng.range(0, size), y = rng.range(0, size); ctx.beginPath(); ctx.moveTo(x, y); for (let s = 0; s < 14; s++) { x += rng.range(-14, 14); y += rng.range(4, 18); ctx.lineTo(x, y); } ctx.stroke(); }
  paintPixels(hc, (u, v) => { const n = fbm(u * 24, v * 24, 3, seed + 3, 24); const g = 120 + n * 110; return [g, g, g]; });
  return { c, hc };
}

function paintAsphalt(size, seed) {
  const c = makeCanvas(size), hc = makeCanvas(size); const ctx = c.getContext('2d'), hx = hc.getContext('2d');
  ctx.fillStyle = 'rgb(74,76,80)'; ctx.fillRect(0, 0, size, size);
  hx.fillStyle = '#707070'; hx.fillRect(0, 0, size, size);
  const rng = new RNG(seed);
  for (let i = 0; i < 9000; i++) {
    const x = rng.range(0, size), y = rng.range(0, size), r = rng.range(0.6, 2.2); const k = rng.range(0.55, 1.5);
    ctx.fillStyle = `rgba(${(78 * k) | 0},${(80 * k) | 0},${(84 * k) | 0},0.8)`;
    wrapDraw(ctx, size, size, x, y, r, (px, py) => { ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); });
    const hv = (110 + (k - 1) * 150) | 0; hx.fillStyle = `rgb(${hv},${hv},${hv})`;
    wrapDraw(hx, size, size, x, y, r, (px, py) => { hx.beginPath(); hx.arc(px, py, r, 0, 7); hx.fill(); });
  }
  mottle(c, { amp: 0.16, scale: 3, oct: 4, seed, grain: 0.05, warm: 0.015 });
  strokes(c, rng, { count: 120, color: r => (r.chance(0.5) ? 'rgb(120,124,130)' : 'rgb(30,32,36)'), alpha: 0.09, len: [60, 220], wid: [10, 40] });
  ctx.strokeStyle = 'rgba(26,26,28,0.55)'; ctx.lineWidth = 1.5;
  for (let k = 0; k < 4; k++) { let x = rng.range(0, size), y = rng.range(0, size); ctx.beginPath(); ctx.moveTo(x, y); for (let s = 0; s < 18; s++) { x += rng.range(-22, 22); y += rng.range(-6, 26); ctx.lineTo(x, y); } ctx.stroke(); }
  return { c, hc };
}

function paintCorrugated(size, ribs, seed, horizontal = false) {
  const c = makeCanvas(size), hc = makeCanvas(size); const ctx = c.getContext('2d'), hx = hc.getContext('2d');
  const img = ctx.createImageData(size, size), him = hx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const t = (horizontal ? y : x) / size * ribs; const s = Math.sin(t * Math.PI * 2);
    const prof = horizontal ? Math.pow(Math.abs(Math.sin(t * Math.PI)), 0.5) : s * 0.5 + 0.5;
    const o = (y * size + x) * 4; const k = 0.84 + prof * 0.16; const v = 236 * k;
    img.data[o] = v; img.data[o + 1] = v; img.data[o + 2] = v; img.data[o + 3] = 255;
    const hv = prof * 255; him.data[o] = hv; him.data[o + 1] = hv; him.data[o + 2] = hv; him.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); hx.putImageData(him, 0, 0);
  mottle(c, { amp: 0.08, scale: 3, seed, grain: 0.02, warm: 0.02 });
  const rng = new RNG(seed);
  strokes(c, rng, { count: 60, color: r => (r.chance(0.6) ? 'rgb(120,84,56)' : 'rgb(60,66,70)'), alpha: 0.10, len: [60, 260], wid: [3, 14], angle: Math.PI / 2, spread: 0.1 });
  return { c, hc };
}

function paintWood(size, seed) {
  const c = makeCanvas(size), hc = makeCanvas(size); const ctx = c.getContext('2d'), hx = hc.getContext('2d');
  const rng = new RNG(seed); const planks = 8; const ph = size / planks;
  hx.fillStyle = '#b0b0b0'; hx.fillRect(0, 0, size, size);
  for (let j = 0; j < planks; j++) {
    const k = rng.range(0.86, 1.06); ctx.fillStyle = `rgb(${(214 * k) | 0},${(182 * k) | 0},${(146 * k) | 0})`; ctx.fillRect(0, j * ph, size, ph);
    for (let s = 0; s < 26; s++) { const y = j * ph + rng.range(2, ph - 2); ctx.strokeStyle = `rgba(${rng.int(110, 160)},${rng.int(78, 110)},${rng.int(48, 70)},${rng.range(0.1, 0.35)})`; ctx.lineWidth = rng.range(0.6, 2); ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(size * 0.3, y + rng.range(-3, 3), size * 0.7, y + rng.range(-3, 3), size, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(60,40,26,0.75)'; ctx.fillRect(0, j * ph, size, 2); hx.fillStyle = '#404040'; hx.fillRect(0, j * ph, size, 3);
  }
  mottle(c, { amp: 0.08, scale: 3, seed, grain: 0.025, warm: 0.03 });
  return { c, hc };
}

function paintTerrazzo(size, seed) {
  const c = makeCanvas(size), hc = makeCanvas(size); const ctx = c.getContext('2d'), hx = hc.getContext('2d');
  ctx.fillStyle = 'rgb(176,180,170)'; ctx.fillRect(0, 0, size, size); hx.fillStyle = '#c0c0c0'; hx.fillRect(0, 0, size, size);
  const rng = new RNG(seed); const cols = ['rgb(236,232,220)', 'rgb(60,62,64)', 'rgb(168,120,84)', 'rgb(132,150,140)', 'rgb(214,196,160)', 'rgb(120,70,60)'];
  for (let i = 0; i < 2600; i++) {
    const x = rng.range(0, size), y = rng.range(0, size), r = rng.range(1.2, 4.6), a = rng.range(0, 6.3);
    ctx.fillStyle = rng.pick(cols); ctx.globalAlpha = rng.range(0.6, 1);
    wrapDraw(ctx, size, size, x, y, r * 2, (px, py) => { ctx.beginPath(); for (let k = 0; k < 5; k++) { const aa = a + k * 1.256 + rng.range(-0.3, 0.3), rr = r * rng.range(0.6, 1.2); ctx.lineTo(px + Math.cos(aa) * rr, py + Math.sin(aa) * rr); } ctx.fill(); });
  }
  ctx.globalAlpha = 1;
  // brass divider strips every 0.5 m
  ctx.fillStyle = 'rgb(150,128,74)'; hx.fillStyle = '#707070';
  for (const p of [0, size / 2]) { ctx.fillRect(p - 1.5, 0, 3, size); ctx.fillRect(0, p - 1.5, size, 3); hx.fillRect(p - 2, 0, 4, size); hx.fillRect(0, p - 2, size, 4); }
  mottle(c, { amp: 0.07, scale: 3, seed, grain: 0.02, warm: 0.02 });
  return { c, hc };
}

function paintBark(size, seed) {
  const c = makeCanvas(size), hc = makeCanvas(size); const ctx = c.getContext('2d'), hx = hc.getContext('2d');
  ctx.fillStyle = 'rgb(108,96,84)'; ctx.fillRect(0, 0, size, size); hx.fillStyle = '#808080'; hx.fillRect(0, 0, size, size);
  const rng = new RNG(seed);
  for (let i = 0; i < 420; i++) {
    const x = rng.range(0, size), y = rng.range(0, size), L = rng.range(30, 140), w = rng.range(1.5, 6); const dark = rng.chance(0.55);
    ctx.strokeStyle = dark ? `rgba(50,42,38,${rng.range(0.25, 0.6)})` : `rgba(160,150,132,${rng.range(0.15, 0.4)})`; ctx.lineWidth = w; ctx.lineCap = 'round';
    hx.strokeStyle = dark ? 'rgba(30,30,30,0.6)' : 'rgba(230,230,230,0.5)'; hx.lineWidth = w; hx.lineCap = 'round';
    wrapDraw(ctx, size, size, x, y, L, (px, py) => { for (const cx of [ctx, hx]) { cx.beginPath(); cx.moveTo(px, py - L / 2); cx.quadraticCurveTo(px + rng.range(-8, 8), py, px + rng.range(-4, 4), py + L / 2); cx.stroke(); } });
  }
  mottle(c, { amp: 0.14, scale: 4, seed, grain: 0.03, warm: 0.04 });
  // moss
  strokes(c, rng, { count: 30, color: () => 'rgb(96,120,70)', alpha: 0.16, len: [20, 70], wid: [10, 30] });
  return { c, hc };
}

function paintCloth(size, seed) {
  const c = makeCanvas(size), hc = makeCanvas(size); const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(238,236,230)'; ctx.fillRect(0, 0, size, size);
  paintPixels(hc, (u, v, x, y) => { const g = 128 + 50 * Math.sin(x * 0.9) * Math.sin(y * 0.9); return [g, g, g]; });
  mottle(c, { amp: 0.09, scale: 3, seed, grain: 0.04, warm: 0.02 });
  strokes(c, new RNG(seed), { count: 80, color: r => (r.chance(0.5) ? 'rgb(255,255,250)' : 'rgb(90,96,100)'), alpha: 0.06, len: [40, 160], wid: [8, 26] });
  return { c, hc };
}

// ---- library --------------------------------------------------------------------------------------------------
export function createMaterials({ quality = 1 } = {}) {
  const S = quality >= 1 ? 512 : 256;
  const std = (name, tex, p = {}) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, ...tex, ...p });
    m.name = name; return m;
  };
  const near = (base, v) => r => shade(base, 1 + r.range(-v, v));

  const tSmall = finishSet(tileGrid(S, { cols: 9, rows: 16, stagger: 0.5, gap: 3, color: near([244, 241, 233], 0.05), seed: 11, chip: 0.004 }), { seed: 11, normal: 1.4 });
  const tSquare = finishSet(tileGrid(S, { cols: 10, rows: 10, gap: 3, color: near([243, 242, 236], 0.045), seed: 12, chip: 0.006 }), { seed: 12, normal: 1.4 });
  const tLong = finishSet(tileGrid(S, { cols: 4, rows: 16, stagger: 0.5, gap: 4, color: near([240, 232, 222], 0.14), seed: 13, bevel: 0.1 }), { seed: 13, normal: 1.8 });
  const brickCol = r => { const k = r.range(0.78, 1.12); return r.chance(0.12) ? [112 * k, 62 * k, 50 * k] : [168 * k, 84 * k, 62 * k]; };
  const tBrick = finishSet(tileGrid(S, { cols: 4, rows: 16, stagger: 0.5, gap: 5, grout: [176, 168, 152], color: brickCol, seed: 14, bevel: 0.12, round: 1 }), { seed: 14, normal: 2.2, amp: 0.1, rough: false });
  const tRedFloor = finishSet(tileGrid(S, { cols: 4, rows: 4, gap: 5, grout: [92, 84, 78], color: r => { const k = r.range(0.86, 1.1); return [170 * k, 88 * k, 66 * k]; }, seed: 15, bevel: 0.03, round: 3 }), { seed: 15, normal: 1.2 });
  const tPaver = finishSet(tileGrid(S, { cols: 5, rows: 10, stagger: 0.5, gap: 3, grout: [96, 96, 94], color: r => { const k = r.range(0.85, 1.1); return r.chance(0.22) ? [176 * k, 128 * k, 116 * k] : [160 * k, 162 * k, 158 * k]; }, seed: 16, bevel: 0.03, round: 2 }), { seed: 16, normal: 1.3, rough: false });
  const tGrayFloor = finishSet(tileGrid(S, { cols: 3, rows: 3, gap: 4, grout: [84, 86, 86], color: near([182, 184, 180], 0.06), seed: 17, bevel: 0.02, round: 2 }), { seed: 17, normal: 1.0 });
  const conc = (() => { const s = paintConcrete(S, 21); return { map: canvasTexture(s.c), normalMap: canvasTexture(heightToNormal(s.hc, 0.7), { srgb: false }) }; })();
  conc.map.repeat.set(0.5, 0.5); conc.normalMap.repeat.set(0.5, 0.5);
  const asph = (() => { const s = paintAsphalt(S * 2 > 1024 ? 1024 : S * 2, 22); return { map: canvasTexture(s.c), normalMap: canvasTexture(heightToNormal(s.hc, 1.6), { srgb: false }) }; })();
  asph.map.repeat.set(0.4, 0.4); asph.normalMap.repeat.set(0.4, 0.4);
  const corr = (() => { const s = paintCorrugated(S, 12, 23); return { map: canvasTexture(s.c), normalMap: canvasTexture(heightToNormal(s.hc, 2.2), { srgb: false }) }; })();
  const shut = (() => { const s = paintCorrugated(S, 12, 24, true); return { map: canvasTexture(s.c), normalMap: canvasTexture(heightToNormal(s.hc, 2.6), { srgb: false }) }; })();
  const wood = (() => { const s = paintWood(S, 25); return { map: canvasTexture(s.c), normalMap: canvasTexture(heightToNormal(s.hc, 1.2), { srgb: false }) }; })();
  const terr = (() => { const s = paintTerrazzo(S, 26); return { map: canvasTexture(s.c), normalMap: canvasTexture(heightToNormal(s.hc, 0.5), { srgb: false }) }; })();
  const bark = (() => { const s = paintBark(S, 27); return { map: canvasTexture(s.c), normalMap: canvasTexture(heightToNormal(s.hc, 2.0), { srgb: false }) }; })();
  const cloth = (() => { const s = paintCloth(S / 2, 28); return { map: canvasTexture(s.c), normalMap: canvasTexture(heightToNormal(s.hc, 0.6), { srgb: false }) }; })();
  cloth.map.repeat.set(2, 2); cloth.normalMap.repeat.set(2, 2);

  const mat = {
    // --- building skins (tint with vertex colours) ---
    tileSmall: std('tileSmall', tSmall, { roughness: 1.0 }),      // 小口磚
    tileSquare: std('tileSquare', tSquare, { roughness: 1.0 }),   // 方磚
    tileLong: std('tileLong', tLong, { roughness: 1.0 }),         // 二丁掛
    brick: std('brick', tBrick, { roughness: 0.72 }),             // 清水紅磚
    concrete: std('concrete', conc, { roughness: 0.78 }),         // 水泥／洗石子／油漆牆
    corrugated: std('corrugated', corr, { roughness: 0.45, metalness: 0.35 }), // 鐵皮
    shutter: std('shutter', shut, { roughness: 0.42, metalness: 0.5 }),        // 鐵捲門
    wood: std('wood', wood, { roughness: 0.7 }),
    cloth: std('cloth', cloth, { roughness: 0.85, side: THREE.DoubleSide }),   // 帆布、布條
    bark: std('bark', bark, { roughness: 0.9 }),
    // --- ground skins (the street module swaps these for wet/reflective variants) ---
    asphalt: std('asphalt', asph, { roughness: 0.85 }),
    terrazzo: std('terrazzo', terr, { roughness: 0.4 }),          // 磨石子
    redFloor: std('redFloor', tRedFloor, { roughness: 1.0 }),     // 紅鋼磚
    grayFloor: std('grayFloor', tGrayFloor, { roughness: 1.0 }),
    paver: std('paver', tPaver, { roughness: 0.75 }),             // 高壓磚
    // --- untextured generics, all tinted by vertex colours ---
    paint: std('paint', {}, { roughness: 0.32, metalness: 0.05 }),      // glossy painted metal / plastic (scooters, signs, mailboxes)
    plastic: std('plastic', {}, { roughness: 0.5 }),                    // matte plastic (stools, crates, pipes)
    metal: std('metal', {}, { roughness: 0.48, metalness: 0.55 }),      // painted / galvanised metal (poles, frames, railings)
    steel: std('steel', {}, { roughness: 0.28, metalness: 0.95 }),      // stainless (water towers, stall counters)
    chrome: std('chrome', {}, { roughness: 0.12, metalness: 1.0 }),
    rubber: std('rubber', {}, { roughness: 0.9 }),
    matte: std('matte', {}, { roughness: 0.92 }),                       // paper, cardboard, food, soil
    skinless: std('matteDouble', {}, { roughness: 0.9, side: THREE.DoubleSide }),
    // --- glass ---
    glass: std('glass', {}, { roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 1.6 }),            // shop fronts: clear
    glassTint: std('glassTint', {}, { roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.72, depthWrite: false, envMapIntensity: 1.8 }),    // upper windows: dark, reflective
    plasticClear: std('plasticClear', {}, { roughness: 0.12, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.2 }), // clear umbrellas, bags, raincoats
    // --- light emitters: unlit, vertex colours are HDR (values > 1 bloom) ---
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    glowDouble: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }),
  };
  mat.glow.name = 'glow'; mat.glowDouble.name = 'glowDouble';
  for (const k of ['glass', 'glassTint', 'plasticClear', 'glow', 'glowDouble']) mat[k].userData.noCast = true;
  mat.glass.userData.renderOrder = 5; mat.glassTint.userData.renderOrder = 4; mat.plasticClear.userData.renderOrder = 6;
  mat._tex = { tSmall, tSquare, tLong, tBrick, tRedFloor, tPaver, tGrayFloor, conc, asph, corr, shut, wood, terr, bark, cloth };
  return mat;
}

// Handy sRGB palette for vertex tints.
export const PAL = {
  cream: 0xdccfa8, mint: 0xa9cdb8, pink: 0xd9aea2, skyblue: 0x9fbbd0, white: 0xd6d8d4, ochre: 0xc89a5a, brown: 0x8d5238, olive: 0x9a9f82,
  concrete: 0xa7aaa6, concreteDark: 0x7d817e, concreteWarm: 0xb7ae9c,
  ironBlue: 0x3f6f9a, ironGreen: 0x3f7d68, ironRed: 0x9a4a3c, ironGray: 0x8a9096, rust: 0x8a5a3c,
  alu: 0xb9c0c4, aluDark: 0x5d666c, black: 0x16181a, tyre: 0x1b1c1e,
  lanternRed: 0xd8301c, lanternGold: 0xf2b23a, signRed: 0xc8281e, signYellow: 0xf2c230, signBlue: 0x1f5fae, signGreen: 0x1f8a5a,
  warmBulb: [5.2, 3.0, 1.2], coolTube: [2.6, 3.0, 3.2], warmTube: [3.4, 2.8, 1.9], neonPink: [4.2, 0.9, 2.0], neonGreen: [0.8, 4.0, 1.6], neonBlue: [0.7, 2.0, 4.6], redLamp: [4.5, 0.5, 0.3],
};
