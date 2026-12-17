// Taiwanese shophouses (透天厝) with arcades (騎樓): tiled columns, shopfronts, upper floors with iron-grille windows
// or laundry balconies, rooftop tin sheds and water towers, and the signage that makes the street.
// Local frame of one building: X along the street, +Z toward the road, origin on the ground at the middle of the facade line.
import * as THREE from 'three';
import { box, boxB, quad, floorQuad, cylB, tint, gradY, toColor, bar } from '../lib/geo.js';
import { RNG } from '../lib/util.js';
import { makeCanvas } from '../lib/tex.js';
import { PAL } from '../materials.js';
import { addSign, FONT } from '../atlas.js';
import { SHOPS, UPPER_SIGNS, COUPLETS, BACKDROPS } from './shops.js';

export const DIM = { H0: 3.8, FH: 3.15, ARC: 3.2, DEPTH: 11, CURB: 0.15 };
const PASTEL = [0xd9c9a8, 0xa8c0c9, 0xc9a8a8, 0xb7c9a8, 0xe0dccf, 0x9fb0c4, 0xd8b88a, 0xc4b0cf];
const AWNING = [[0x2f8f5e, 0xf2efe6], [0xb3362a, 0xf2efe6], [0x2c5f9e, 0xf2efe6], [0xe0a52e, 0xf2efe6], [0x2f8f5e, 0xe0a52e], [0x7a4a2c, 0xf0e2c0]];

function makeGrime() {
  const S = 256; const c = makeCanvas(S); const ctx = c.getContext('2d'); const rng = new RNG(77);
  const top = ctx.createLinearGradient(0, 0, 0, S); top.addColorStop(0, 'rgba(34,42,38,0.55)'); top.addColorStop(0.12, 'rgba(34,42,38,0.18)'); top.addColorStop(0.5, 'rgba(34,42,38,0)');
  ctx.fillStyle = top; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {
    const x = rng.range(4, S - 4), L = rng.range(S * 0.3, S * 0.98), wd = rng.range(3, 16);
    const g = ctx.createLinearGradient(0, 0, 0, L); g.addColorStop(0, `rgba(30,38,34,${rng.range(0.35, 0.7)})`); g.addColorStop(1, 'rgba(30,38,34,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - wd / 2, 0); ctx.lineTo(x + wd / 2, 0); ctx.lineTo(x + wd * 0.2 + rng.range(-3, 3), L); ctx.lineTo(x - wd * 0.2, L); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.95, vertexColors: true });
  m.name = 'grime'; m.userData.noCast = true; m.userData.renderOrder = 1; return m;
}

// Wall slab (w × h, thickness `depth`, front face at z=0) with rectangular or arched openings. UVs are in metres.
export function wallWithHoles(w, h, holes, depth = 0.2) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  for (const o of holes) {
    const p = new THREE.Path(); const x0 = o.x - o.w / 2, x1 = o.x + o.w / 2;
    if (o.arch) { const yc = o.y + o.h - o.w / 2; p.moveTo(x0, o.y); p.lineTo(x1, o.y); p.lineTo(x1, yc); p.absarc(o.x, yc, o.w / 2, 0, Math.PI, false); p.lineTo(x0, o.y); }
    else { p.moveTo(x0, o.y); p.lineTo(x1, o.y); p.lineTo(x1, o.y + o.h); p.lineTo(x0, o.y + o.h); p.closePath(); }
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -depth); return g;
}

export function createBuildingKit(env) {
  const { B, mat, atlas } = env; const furn = env.furn || {};
  const grime = makeGrime(); mat.grime = grime;
  const _v = new THREE.Vector3();
  const world = (base, x, y, z) => _v.set(x, y, z).applyMatrix4(base).clone();

  // place a piece: rotate about Y, translate (building-local), tint, bake a soft top-to-bottom shade, merge.
  function P(base, m, g, x = 0, y = 0, z = 0, color, ry = 0, shade = true) {
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    if (color !== undefined && color !== null) tint(g, color);
    if (shade) gradY(g, 0.78, 1.0, 0.0, 8.0);
    B.add(m, g, base);
  }
  const backdropCache = new Map();
  function backdrop(kind, seed, wM, hM) {
    const key = kind + ':' + (seed % 3);
    if (!backdropCache.has(key)) backdropCache.set(key, atlas.add(420, 260, (ctx, w, h) => BACKDROPS[kind](ctx, w, h, new RNG(seed + 5)), '雨前青茶霧里紅珍珠奶冬瓜檸檬桂花烏龍仙草凍飲金桔綠芋頭鮮陽春麵滷肉飯餛飩湯燙菜貢丸乾拌0123456789'));
    return backdropCache.get(key);
  }
  const coupletCache = new Map();
  function couplet(text) {
    if (!coupletCache.has(text)) coupletCache.set(text, atlas.add(46, 46 * text.length * 1.02 + 10, (ctx, w, h) => {
      ctx.fillStyle = '#c3281c'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, h * 0.8, w, h * 0.2);
      ctx.fillStyle = '#f3d27a'; ctx.font = `700 ${w * 0.8}px ${FONT.kai}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      [...text].forEach((ch, i) => ctx.fillText(ch, w / 2, 8 + (i + 0.5) * (h - 12) / text.length));
    }, text));
    return coupletCache.get(text);
  }
  let fuRegion = null;
  function fuDiamond() {
    if (!fuRegion) fuRegion = atlas.add(96, 96, (ctx, w, h) => { ctx.fillStyle = '#c3281c'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#f3d27a'; ctx.lineWidth = 4; ctx.strokeRect(6, 6, w - 12, h - 12); ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-Math.PI / 4); ctx.fillStyle = '#f3d27a'; ctx.font = `700 ${w * 0.62}px ${FONT.kai}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('福', 0, 2); ctx.restore(); }, '福');
    return fuRegion;
  }

  // ---- a glazed opening: frame, glass, something behind it ----
  function windowUnit(base, rng, x, y, ww, wh, { z = -0.1, frame, lit = false, curtain = true, mull = 0.7, arch = false, door = false } = {}) {
    const fc = frame; const zf = z;
    P(base, mat.metal, box(ww, 0.05, 0.07), x, y + 0.025, zf, fc); if (!arch) P(base, mat.metal, box(ww, 0.05, 0.07), x, y + wh - 0.025, zf, fc);
    P(base, mat.metal, box(0.05, wh, 0.07), x - ww / 2 + 0.025, y + wh / 2, zf, fc); P(base, mat.metal, box(0.05, wh, 0.07), x + ww / 2 - 0.025, y + wh / 2, zf, fc);
    const n = Math.max(1, Math.round(ww / mull)); for (let i = 1; i < n; i++) P(base, mat.metal, box(0.04, wh, 0.06), x - ww / 2 + ww * i / n, y + wh / 2, zf, fc);
    if (!door && wh > 1.6) P(base, mat.metal, box(ww, 0.04, 0.06), x, y + wh * 0.72, zf, fc);
    const hh = arch ? wh - ww / 2 : wh;
    P(base, mat.glassTint, quad(ww - 0.06, hh - 0.06), x, y + hh / 2, zf, [0.42, 0.56, 0.58], 0, false);
    if (arch) { const cg = new THREE.CircleGeometry(ww / 2 - 0.03, 12, 0, Math.PI); P(base, mat.glassTint, cg, x, y + hh, zf, [0.42, 0.56, 0.58], 0, false); const cb = new THREE.CircleGeometry(ww / 2, 12, 0, Math.PI); P(base, mat.matte, cb, x, y + hh, zf - 0.09, 0x1a2226, 0, false); }
    if (lit) P(base, mat.glow, quad(ww, hh), x, y + hh / 2, zf - 0.09, [1.5 * rng.range(0.6, 1), 1.0 * rng.range(0.6, 1), 0.52], 0, false);
    else P(base, mat.matte, quad(ww, hh), x, y + hh / 2, zf - 0.09, 0x1a2226, 0, false);
    if (curtain && rng.chance(0.7)) { const cw = ww * rng.range(0.3, 0.5), sx = rng.sign(); P(base, mat.cloth, quad(cw, hh - 0.08), x + sx * (ww / 2 - cw / 2 - 0.03), y + hh / 2, zf - 0.05, rng.pick(PASTEL), 0, false); }
  }

  function addShophouse(base, spec) {
    const rng = new RNG(spec.seed || 1);
    const { H0, FH, ARC, DEPTH, CURB } = DIM;
    const w = spec.w, hw = w / 2; const floors = spec.floors; const top = H0 + (floors - 1) * FH;
    const skin = mat[spec.skin || 'tileSmall']; const skinCol = toColor(spec.tint || PAL.cream);
    const trim = toColor(spec.trim || 0xb9b6aa); const frame = toColor(spec.frame || PAL.alu);
    const sideCol = toColor(spec.side || 0x9b9c94); const far = !!spec.far;
    const p = (m, g, x, y, z, c, ry, shade) => P(base, m, g, x, y, z, c, ry, shade);
    const shop = spec.shop ? SHOPS[spec.shop] : null;
    const signSide = spec.signSide || (rng.chance(0.5) ? 1 : -1);
    const info = { shop, lights: [], w, top, front: world(base, 0, 0, 0) };

    // ================= arcade =================
    const colW = 0.38, colD = 0.5;
    for (const sx of [-1, 1]) {
      const cx = sx * (hw - colW / 2);
      p(skin, boxB(colW, H0 - 1.15, colD, 1), cx, 1.15, -colD / 2, skinCol);
      p(mat.tileSquare, boxB(colW + 0.05, 1.15, colD + 0.05, 1), cx, 0, -colD / 2, spec.dado || 0x8a908c);
      p(mat.concrete, boxB(colW + 0.09, 0.07, colD + 0.09, 1), cx, 1.15, -colD / 2, trim);
    }
    p(skin, boxB(w, 0.62, colD, 1), 0, H0 - 0.62, -colD / 2, skinCol);
    p(mat.concrete, boxB(w, 0.14, ARC - colD + 0.2, 1), 0, H0 - 0.47, -colD - (ARC - colD) / 2, 0x62686a, 0, false);
    const fh = CURB + (spec.step || 0);
    P(base, env.floors[spec.floor || 'grayFloor'], boxB(w, fh, ARC, 1, rng.range(0, 1), rng.range(0, 1)), 0, 0, -ARC / 2, spec.floorTint || ({ grayFloor: 0xbfc2be, terrazzo: 0xcfcfc8, redFloor: 0xe2dbd4 })[spec.floor || 'grayFloor'], 0, false);
    // fluorescent tube under the arcade
    const tubeCol = shop ? (shop.light[2] > 0.8 ? PAL.coolTube : PAL.warmTube) : PAL.coolTube;
    if (shop || rng.chance(0.4)) {
      p(mat.paint, box(1.3, 0.05, 0.12), 0, H0 - 0.5, -ARC * 0.5, 0xdfe2e0); P(base, mat.glow, box(1.2, 0.035, 0.05), 0, H0 - 0.545, -ARC * 0.5, tubeCol, 0, false);
    }

    // ================= shopfront =================
    const zf = -ARC; const sfH = H0 - 0.47;
    const front = shop ? shop.front : (spec.front || 'home');
    if (front === 'glass' || front === 'open') {
      const depth = far ? 2.4 : 5.2; const wallC = 0xd8d0bc;
      p(mat.concrete, floorQuad(w - 0.3, depth, 1), 0, fh + 0.004, zf - depth / 2, 0xa9a59a, 0, false);
      for (const sx of [-1, 1]) p(mat.concrete, boxB(0.15, sfH, depth, 1), sx * (hw - 0.075), 0, zf - depth / 2, wallC, 0, false);
      p(mat.concrete, boxB(w, H0, 0.2, 1), 0, 0, zf - depth - 0.1, sideCol);
      p(mat.concrete, box(w - 0.3, 0.1, depth, 1), 0, sfH - 0.05, zf - depth / 2, 0xcfc9b8, 0, false);
      const r = backdrop(shop.backdrop, spec.seed || 1, w, sfH);
      const lm = atlas.lit(r);
      P(base, lm, atlas.quad(r, w - 0.3, sfH - fh - 0.1), 0, fh + (sfH - fh - 0.1) / 2, zf - depth + 0.02, [0.62, 0.6, 0.56], 0, false);
      if (!far && ['books', 'store', 'pharmacy', 'hardware'].includes(shop.backdrop)) for (const sx of [-1, 1]) P(base, lm, atlas.quad(r, Math.min(3.4, depth - 0.8), 2.3), sx * (hw - 0.16), fh + 1.2, zf - depth / 2 - 0.3, [0.45, 0.44, 0.4], -sx * Math.PI / 2, false);
      for (let i = 0; i < (far ? 1 : 2); i++) P(base, mat.glow, box(1.2, 0.03, 0.22), (i - 0.5) * (far ? 0 : 1.6), sfH - 0.11, zf - 1.2 - i * 1.6, [shop.light[0] * 3.2, shop.light[1] * 3.0, shop.light[2] * 2.8], 0, false);
      if (!far) { p(mat.wood, boxB(1.5, 0.95, 0.55, 1), hw * 0.42 - 0.4, fh, zf - 2.2, 0xb08a62); p(mat.paint, boxB(1.56, 0.04, 0.6, 1), hw * 0.42 - 0.4, fh + 0.95, zf - 2.2, 0xe9e2d0); }
      if (front === 'glass') {
        const gh = 2.62, fw = w - 0.3; const fc = spec.shopFrame || 0x3a4246;
        p(mat.metal, box(fw, 0.1, 0.09), 0, fh + 0.05, zf, fc); p(mat.metal, box(fw, 0.08, 0.09), 0, fh + gh, zf, fc);
        const xs = [-fw / 2 + 0.03, fw / 2 - 0.03, -0.9, 0.9, 0]; if (fw > 4.4) xs.push(-fw / 4 - 0.45, fw / 4 + 0.45);
        for (const x of xs) p(mat.metal, box(0.06, gh, 0.08), x, fh + gh / 2, zf, fc);
        P(base, mat.glass, quad(fw - 0.06, gh - 0.1), 0, fh + gh / 2, zf, [0.72, 0.9, 0.88], 0, false);
        p(mat.paint, box(fw, sfH - gh - fh - 0.02, 0.06), 0, fh + gh + (sfH - gh - fh) / 2, zf, shop.bg);
        for (const sx of [-1, 1]) p(mat.chrome, box(0.025, 0.5, 0.025), sx * 0.09, fh + 1.15, zf + 0.06, 0xd8dcde);
        p(mat.rubber, box(1.6, 0.015, 0.7), 0, fh + 0.008, zf + 0.5, 0x5a3a2e, 0, false);
      } else {
        p(mat.metal, box(w - 0.3, 0.34, 0.34), 0, sfH - 0.17, zf + 0.15, 0x7d8488);
        for (const sx of [-1, 1]) p(mat.metal, box(0.08, sfH, 0.1), sx * (hw - 0.2), sfH / 2, zf + 0.05, 0x7d8488);
      }
      info.lights.push({ pos: world(base, 0, 2.7, -ARC * 0.7), color: shop.light, intensity: 0.8, distance: 9, kind: 'shop' });
      info.inside = world(base, 0, fh, zf - 1.5);
    } else if (front === 'shutter') {
      const sw = w - 1.3; const sc = spec.shutterTint || rng.pick([0x9aa3a6, 0x7e9aa0, 0x8d9c86, 0xa39a8c]);
      p(mat.concrete, wallWithHoles(w, sfH, [{ x: 0, y: fh, w: sw, h: 2.95 }], 0.2), 0, 0, zf, spec.groundTint || 0xc9c5b8);
      p(mat.shutter, box(sw, 2.95, 0.04, 1), 0, fh + 1.475, zf - 0.1, sc);
      for (const sx of [-1, 1]) p(mat.metal, box(0.07, 2.95, 0.1), sx * (sw / 2), fh + 1.475, zf - 0.06, 0x6c7377);
      p(mat.metal, box(sw, 0.09, 0.07), 0, fh + 0.06, zf - 0.07, 0x5e6569);
      p(mat.concrete, boxB(w, H0, 0.2, 1), 0, 0, zf - 0.5, sideCol);
      const tx = rng.pick(COUPLETS), tx2 = rng.pick(COUPLETS);
      [tx, tx2].forEach((t, i) => { const r = couplet(t); const hM = 0.23 * t.length; P(base, atlas.matte(r), atlas.quad(r, 0.22, hM), (i ? 1 : -1) * (sw / 2 + 0.3), fh + 1.9, zf + 0.012, [0.9, 0.9, 0.9], 0, false); });
      if (furn.addMeterBox && !far) furn.addMeterBox(B, base.clone().multiply(new THREE.Matrix4().makeTranslation(-(sw / 2 + 0.3), fh + 0.75, zf + 0.0)), {});
    } else { // 'home': a lived-in ground floor with the classic red iron door
      const dx = -w * 0.18, wx = w * 0.22;
      p(mat.tileSquare, wallWithHoles(w, sfH, [{ x: dx, y: fh, w: 1.05, h: 2.2 }, { x: wx, y: fh + 1.0, w: 1.3, h: 1.25 }], 0.2), 0, 0, zf, spec.groundTint || rng.pick([0xd9d6c8, 0xb8ccc0, 0xd5bfae]));
      const dc = spec.doorTint || rng.pick([0xa8322a, 0xa8322a, 0x5d7f6c, 0x8d9499]);
      p(mat.paint, box(1.05, 2.2, 0.06), dx, fh + 1.1, zf - 0.12, dc);
      for (let i = 0; i < 3; i++) p(mat.paint, box(0.9, 0.03, 0.02), dx, fh + 0.5 + i * 0.6, zf - 0.08, dc);
      p(mat.chrome, box(0.04, 0.22, 0.05), dx + 0.4, fh + 1.1, zf - 0.07, 0xd8dcde);
      windowUnit(base, rng, wx, fh + 1.0, 1.3, 1.25, { z: zf - 0.1, frame, lit: rng.chance(0.4) });
      if (furn.addWindowGrille && !far) furn.addWindowGrille(B, base.clone().multiply(new THREE.Matrix4().makeTranslation(wx, fh + 0.95, zf)), { w: 1.5, h: 1.35, d: 0.22, color: rng.pick([0x6d8fa0, 0xa8a8a0, 0x7a9a86]) });
      p(mat.concrete, boxB(w, H0, 0.2, 1), 0, 0, zf - 0.5, sideCol);
      const r = couplet(rng.pick(COUPLETS)), r2 = couplet(rng.pick(COUPLETS));
      P(base, atlas.matte(r), atlas.quad(r, 0.2, 1.0), dx - 0.68, fh + 1.5, zf + 0.012, [0.9, 0.9, 0.9], 0, false); P(base, atlas.matte(r2), atlas.quad(r2, 0.2, 1.0), dx + 0.68, fh + 1.5, zf + 0.012, [0.9, 0.9, 0.9], 0, false);
      const fr = fuDiamond(); P(base, atlas.matte(fr), atlas.quad(fr, 0.34, 0.34).rotateZ(Math.PI / 4), dx, fh + 1.55, zf - 0.085, [0.9, 0.9, 0.9], 0, false);
    }

    // ================= signs =================
    if (shop) {
      const sw = w - 0.5, sh = 0.95; const PX = far ? 80 : 150;
      const r = addSign(atlas, Math.round(sw * 2) / 2, sh, { text: shop.name, sub: shop.sub, bg: shop.bg, fg: shop.fg, accent: shop.accent, font: shop.font, vertical: false }, PX);
      p(mat.metal, box(sw + 0.1, sh + 0.1, 0.22), 0, H0 - 0.14, 0.13, 0x2a2e30);
      P(base, atlas.lit(r), atlas.quad(r, sw, sh), 0, H0 - 0.14, 0.245, null, 0, false);
      const vh = Math.round(Math.min(top - H0 - 0.5, spec.vsign || rng.range(2.6, 3.8)) * 2) / 2;
      if (vh > 1.6 && spec.vsign !== 0) {
        const sx = signSide; const vx = sx * (hw - 0.6), vw = 0.8, vz = 0.78, y = H0 + 0.85 + vh / 2;
        const r2 = addSign(atlas, vw, vh, { text: shop.name, sub: '', bg: shop.bg, fg: shop.fg, accent: shop.accent, font: shop.font, vertical: true }, PX);
        p(mat.metal, box(0.2, vh + 0.1, vw + 0.1), vx, y, vz, 0x2a2e30);
        for (const s of [-1, 1]) P(base, atlas.lit(r2), atlas.quad(r2, vw, vh), vx + s * 0.105, y, vz, null, s * Math.PI / 2, false);
        for (const yy of [y + vh / 2 - 0.2, y - vh / 2 + 0.2]) p(mat.metal, box(0.05, 0.05, 0.45), vx, yy, 0.16, 0x44494c);
        info.vsign = world(base, vx, y, vz);
      }
      // small lit sign hanging in the arcade, facing the people who walk through it
      if (!far) { const r3 = addSign(atlas, 0.9, 0.36, { text: shop.v, bg: shop.bg, fg: shop.fg, accent: shop.accent, font: shop.font, vertical: false, border: false }, 170);
        const ax = -hw + 0.9; p(mat.metal, box(0.06, 0.4, 0.94), ax, H0 - 0.95, -ARC * 0.42, 0x2a2e30); for (const s of [-1, 1]) P(base, atlas.lit(r3), atlas.quad(r3, 0.9, 0.36), ax + s * 0.035, H0 - 0.95, -ARC * 0.42, null, s * Math.PI / 2, false);
        for (const dz of [-0.35, 0.35]) p(mat.metal, box(0.015, 0.3, 0.015), ax, H0 - 0.62, -ARC * 0.42 + dz, 0x44494c); }
      // striped canvas awning reaching out over the kerb
      if (spec.awning) {
        const [c1, c2] = AWNING[spec.awning % AWNING.length]; const aw = w - 0.2, n = Math.round(aw / 0.45), out = spec.awningOut || 1.7; const y1 = H0 - 0.7, y0 = y1 - 0.55;
        for (let i = 0; i < n; i++) {
          const x0 = -aw / 2 + aw * i / n, x1 = -aw / 2 + aw * (i + 1) / n; const col = i % 2 ? c2 : c1;
          const g = new THREE.BufferGeometry(); const sag = 0.05;
          const v = [x0, y1, 0.02, x1, y1, 0.02, x1, y0 + sag, out, x0, y1, 0.02, x1, y0 + sag, out, x0, y0 + sag, out,
            x0, y0 + sag, out, x1, y0 + sag, out, x1, y0 - 0.2, out + 0.02, x0, y0 + sag, out, x1, y0 - 0.2, out + 0.02, (x0 + x1) / 2, y0 - 0.27, out + 0.02, x0, y0 + sag, out, (x0 + x1) / 2, y0 - 0.27, out + 0.02, x0, y0 - 0.2, out + 0.02];
          g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(v.filter((_, k) => k % 3 !== 1), 2)); g.computeVertexNormals();
          P(base, mat.cloth, g, 0, 0, 0, col, 0, false);
        }
        for (const sx of [-1, 1]) { p(mat.metal, bar([sx * (aw / 2 - 0.05), y0 + 0.03, out - 0.02], [sx * (aw / 2 - 0.05), y1 - 0.02, 0.04], 0.03), 0, 0, 0, 0x8d9499); p(mat.metal, bar([sx * (aw / 2 - 0.05), y0 + 0.03, out - 0.02], [sx * (hw - 0.19), 2.2, 0.02], 0.03), 0, 0, 0, 0x8d9499); }
        p(mat.metal, bar([-aw / 2, y0 + 0.03, out - 0.02], [aw / 2, y0 + 0.03, out - 0.02], 0.03), 0, 0, 0, 0x8d9499);
        info.awning = { y: y0, out };
      }
    }
    if (spec.tenant !== undefined && top - H0 > 3.3) {
      const t = UPPER_SIGNS[spec.tenant % UPPER_SIGNS.length]; const vh = Math.round(Math.min(top - H0 - 0.6, 2.2 + t.text.length * 0.3) * 2) / 2, sx = -signSide, vx = sx * (hw - 0.55), vw = 0.62, vz = 0.62, y = H0 + FH * 0.55 + vh / 2;
      const r2 = addSign(atlas, vw, vh, { ...t, vertical: true }, far ? 80 : 150);
      p(mat.metal, box(0.16, vh + 0.08, vw + 0.08), vx, y, vz, 0x2a2e30);
      for (const s of [-1, 1]) P(base, atlas.lit(r2), atlas.quad(r2, vw, vh), vx + s * 0.085, y, vz, [0.8, 0.8, 0.8], s * Math.PI / 2, false);
      for (const yy of [y + vh / 2 - 0.2, y - vh / 2 + 0.2]) p(mat.metal, box(0.04, 0.04, 0.4), vx, yy, 0.15, 0x44494c);
    }

    // ================= upper floors =================
    for (let f = 1; f < floors; f++) {
      const y0 = H0 + (f - 1) * FH; const style = spec.upper[(f - 1) % spec.upper.length];
      p(mat.concrete, box(w + 0.05, 0.14, 0.3, 1), 0, y0, -0.1, trim);
      P(base, grime, quad(w, 0.9), 0, y0 - 0.5, 0.012, [0.75, 0.8, 0.75], 0, false);
      if (style === 'balcony') {
        const rec = 1.35;
        p(mat.concrete, boxB(w, FH, DEPTH - rec, 1), 0, y0, -rec - (DEPTH - rec) / 2, sideCol);
        const dxx = -w * 0.1, wx = w * 0.3;
        p(mat.concrete, wallWithHoles(w, FH, [{ x: dxx, y: 0.1, w: 1.9, h: 2.2 }, { x: wx, y: 1.05, w: 0.8, h: 1.0 }], 0.12), 0, y0, -rec, spec.inner || 0xd9d4c4);
        windowUnit(base, rng, dxx, y0 + 0.1, 1.9, 2.2, { z: -rec - 0.06, frame, lit: rng.chance(0.42), mull: 0.95, door: true });
        windowUnit(base, rng, wx, y0 + 1.05, 0.8, 1.0, { z: -rec - 0.06, frame, lit: rng.chance(0.25), curtain: false });
        for (const sx of [-1, 1]) p(skin, boxB(0.16, FH, rec, 1), sx * (hw - 0.08), y0, -rec / 2, skinCol);
        p(mat.concrete, box(w, 0.16, rec, 1), 0, y0 + 0.02, -rec / 2, trim);
        if (spec.rail === 'bars' || (spec.rail === undefined && rng.chance(0.45))) {
          const rc = spec.railTint || rng.pick([0x394246, 0x8a5a3c, 0xd7d9d5, 0x4a6f66]);
          p(mat.metal, box(w - 0.32, 0.05, 0.05), 0, y0 + 1.1, -0.05, rc); p(mat.metal, box(w - 0.32, 0.04, 0.04), 0, y0 + 0.2, -0.05, rc);
          const n = Math.floor((w - 0.4) / 0.15); for (let i = 0; i <= n; i++) p(mat.metal, box(0.018, 0.9, 0.018), -(w - 0.4) / 2 + (w - 0.4) * i / n, y0 + 0.65, -0.05, rc);
        } else {
          p(skin, boxB(w - 0.32, 1.0, 0.12, 1), 0, y0 + 0.1, -0.06, skinCol); p(mat.concrete, box(w - 0.3, 0.07, 0.2, 1), 0, y0 + 1.13, -0.06, trim);
          P(base, grime, quad(w - 0.4, 0.8), 0, y0 + 0.7, 0.006, [0.8, 0.85, 0.8], 0, false);
        }
        if (!far) { // laundry day never stops, even in the rain
          const ly = y0 + 2.35; p(mat.chrome, bar([-hw + 0.5, ly, -0.5], [hw - 0.5, ly, -0.5], 0.025), 0, 0, 0, 0xcfd3d5);
          const n = rng.int(3, 6); for (let i = 0; i < n; i++) { const cx = -hw + 0.9 + (w - 1.8) * (i + rng.range(0.1, 0.9)) / n; const ch = rng.range(0.5, 0.8), cw = rng.range(0.38, 0.55);
            P(base, mat.cloth, quad(cw, ch), cx, ly - 0.05 - ch / 2, -0.5, rng.pick([0xe8e4da, 0xb9cfe0, 0xe0b9b9, 0xf0d98a, 0x9fc5a8, 0x55657a, 0xd98c6a, 0xffffff]), rng.range(-0.3, 0.3), false); }
          if (furn.addACUnit && rng.chance(0.7)) furn.addACUnit(B, base.clone().multiply(new THREE.Matrix4().makeTranslation(hw - 0.9, y0 + 0.12, -rec + 0.02)), { floor: true });
        }
        if (f === floors - 1) { const g = box(w - 0.1, 0.035, rec + 0.75, 1); g.rotateX(0.2); p(mat.corrugated, g, 0, y0 + FH - 0.32, -rec / 2 + 0.3, spec.shedTint || rng.pick([PAL.ironGreen, PAL.ironBlue, 0xc9d2d0])); }
      } else {
        const rec = 0.2; p(mat.concrete, boxB(w, FH, DEPTH - rec, 1), 0, y0, -rec - (DEPTH - rec) / 2, sideCol);
        const holes = [];
        if (style === 'strip') holes.push({ x: 0, y: 0.85, w: w - 0.8, h: 1.75 });
        else if (style === 'old') { for (const sx of [-1, 1]) holes.push({ x: sx * w * 0.24, y: 0.7, w: 1.05, h: 2.0, arch: true }); }
        else { const n = w > 5.3 ? 3 : 2; const ww = n === 3 ? 1.2 : 1.5; for (let i = 0; i < n; i++) holes.push({ x: (i - (n - 1) / 2) * (w / n), y: 0.95, w: ww, h: 1.4 }); }
        p(skin, wallWithHoles(w, FH, holes, rec), 0, y0, 0, skinCol);
        for (const h of holes) {
          windowUnit(base, rng, h.x, y0 + h.y, h.w, h.h, { frame, lit: rng.chance(style === 'strip' ? 0.7 : 0.36), arch: h.arch, mull: style === 'strip' ? 1.0 : 0.75, curtain: style !== 'strip' });
          p(mat.concrete, box(h.w + 0.26, 0.07, 0.17, 1), h.x, y0 + h.y - 0.035, 0.045, trim);
          P(base, grime, quad(h.w + 0.2, 0.85), h.x, y0 + h.y - 0.5, 0.014, [0.7, 0.75, 0.7], 0, false);
          if (h.arch) { const tg = new THREE.TorusGeometry(h.w / 2 + 0.07, 0.07, 6, 14, Math.PI); p(mat.concrete, tg, h.x, y0 + h.y + h.h - h.w / 2, 0.02, 0xe2dccb); p(mat.concrete, box(0.16, 0.24, 0.12), h.x, y0 + h.y + h.h + 0.1, 0.03, 0xe2dccb); }
          if (far || style !== 'windows') continue;
          const roll = rng.next();
          if (roll < 0.34 && furn.addWindowGrille) furn.addWindowGrille(B, base.clone().multiply(new THREE.Matrix4().makeTranslation(h.x, y0 + h.y - 0.08, 0)), { w: h.w + 0.24, h: h.h + 0.16, d: 0.42, color: rng.pick([0x6d8fa0, 0xa8aaa2, 0x7a9a86, 0x8a6a52, 0xd7d9d5]) });
          else if (roll < 0.62) { const g = box(h.w + 0.5, 0.03, 0.75, 1); g.rotateX(0.38); p(mat.corrugated, g, h.x, y0 + h.y + h.h + 0.2, 0.34, rng.pick([PAL.ironGreen, PAL.ironBlue, 0xd0d6d2, 0xb98a5a]));
            for (const sx of [-1, 1]) p(mat.metal, bar([h.x + sx * (h.w / 2 + 0.2), y0 + h.y + h.h + 0.08, 0.66], [h.x + sx * (h.w / 2 + 0.2), y0 + h.y + h.h - 0.3, 0.02], 0.025), 0, 0, 0, 0x8d9499); }
          if (rng.chance(0.42) && furn.addACUnit) furn.addACUnit(B, base.clone().multiply(new THREE.Matrix4().makeTranslation(h.x + rng.range(-0.2, 0.2), y0 + h.y - 0.62, 0.0)), { pipe: f > 1 ? 'down' : 'left', pipeLen: 0.8 });
        }
        if (style === 'strip' && !far) { // tutoring-school style window lettering, one character per pane
          const txt = spec.stripText || '英數理化'; const cw = (w - 0.8) / txt.length;
          [...txt].forEach((ch, i) => { const r = addSign(atlas, 0.6, 0.6, { text: ch, bg: '#f7f3e3', fg: i % 2 ? '#1f4f9a' : '#b3261e', border: false, vertical: false, style: 'paper' }, 150); P(base, atlas.lit(r), atlas.quad(r, 0.62, 0.62), -(w - 0.8) / 2 + cw * (i + 0.5), y0 + 1.5, -0.13, [0.55, 0.55, 0.55], 0, false); });
        }
      }
    }

    // ================= roof =================
    if (spec.upper.includes('old')) { // brick gable with a white crest
      const s = new THREE.Shape(); s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(hw, 0.9); s.lineTo(hw * 0.55, 0.9); s.quadraticCurveTo(hw * 0.4, 1.9, 0, 2.0); s.quadraticCurveTo(-hw * 0.4, 1.9, -hw * 0.55, 0.9); s.lineTo(-hw, 0.9); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -0.22); p(skin, g, 0, top, 0, skinCol);
      p(mat.concrete, box(w + 0.1, 0.1, 0.34, 1), 0, top + 0.02, -0.1, 0xe2dccb);
      const cg = new THREE.CylinderGeometry(0.42, 0.42, 0.06, 20).rotateX(Math.PI / 2); p(mat.concrete, cg, 0, top + 1.2, 0.02, 0xe2dccb);
      const r = addSign(atlas, 0.5, 0.5, { text: spec.crest || '林', bg: '#e2dccb', fg: '#7a2a1c', border: false, vertical: false, font: 'serif', style: 'paper' }, 150);
      P(base, atlas.matte(r), atlas.quad(r, 0.5, 0.5), 0, top + 1.2, 0.055, null, 0, false);
      for (const sx of [-1, 1]) { p(mat.concrete, cylB(0.09, 0.12, 0.35, 8), sx * (hw - 0.14), top + 0.9, -0.11, 0xe2dccb); p(mat.concrete, new THREE.SphereGeometry(0.13, 8, 6), sx * (hw - 0.14), top + 1.34, -0.11, 0xe2dccb); }
    } else {
      p(skin, boxB(w, 0.95, 0.16, 1), 0, top, -0.08, skinCol); p(mat.concrete, box(w + 0.08, 0.08, 0.26, 1), 0, top + 0.99, -0.08, trim);
      P(base, grime, quad(w, 0.8), 0, top + 0.55, 0.008, [0.75, 0.8, 0.75], 0, false);
    }
    for (const sx of [-1, 1]) p(mat.concrete, boxB(0.14, 0.9, DEPTH - 0.2, 1), sx * (hw - 0.07), top, -DEPTH / 2 - 0.1, sideCol);
    p(mat.concrete, floorQuad(w - 0.28, DEPTH - 0.4, 1), 0, top + 0.03, -DEPTH / 2, 0x6e7270, 0, false);
    // weather streaks down the exposed party walls
    for (const sx of [-1, 1]) P(base, grime, quad(DEPTH - 0.6, Math.min(3.2, top - H0)), sx * (hw + 0.012), top - Math.min(3.2, top - H0) / 2, -DEPTH / 2, [0.7, 0.75, 0.7], sx * Math.PI / 2, false);
    const roof = spec.roof || 'plain';
    if (roof.includes('shed')) {
      const sc = spec.shedTint || rng.pick([PAL.ironBlue, PAL.ironGreen, PAL.ironRed, PAL.ironGray]); const sw2 = w - 0.6, sd = 5.4, shH = 2.3, z0 = -2.6 - sd / 2;
      p(mat.corrugated, boxB(sw2, shH, sd, 1), 0, top, z0, sc);
      const rg = box(sw2 + 0.5, 0.05, sd + 0.9, 1); rg.rotateX(-0.13); p(mat.corrugated, rg, 0, top + shH + 0.12, z0, toColor(sc).clone().multiplyScalar(0.8));
      windowUnit(base, rng, rng.range(-0.6, 0.6), top + 0.9, 1.3, 0.9, { z: z0 + sd / 2 + 0.02, frame, lit: rng.chance(0.3), curtain: false });
    }
    if (roof.includes('tank') && furn.addWaterTower) furn.addWaterTower(B, base.clone().multiply(new THREE.Matrix4().makeTranslation(rng.range(-hw + 1.2, hw - 1.2), top + 0.03, roof.includes('shed') ? -9.2 : -3.2 - rng.range(0, 3))), { seed: spec.seed });
    if (!far && rng.chance(0.5) && furn.addRoofAntenna) furn.addRoofAntenna(B, base.clone().multiply(new THREE.Matrix4().makeTranslation(rng.range(-hw + 0.6, hw - 0.6), top + 0.03, -1.2)), {});
    // grey PVC downpipe on the facade
    const px = signSide * (hw - 0.33) * (spec.tenant !== undefined ? 0.55 : -1); p(mat.plastic, cylB(0.05, 0.05, top - H0 + 0.9, 8), px, H0 - 0.6, 0.06, 0x8f9698);
    for (let yy = H0 + 0.6; yy < top; yy += 1.6) p(mat.metal, box(0.14, 0.03, 0.05), px, yy, 0.03, 0x6c7377);
    return info;
  }

  return { addShophouse, P, world, windowUnit, grime, couplet };
}
