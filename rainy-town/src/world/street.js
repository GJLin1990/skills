// 霧雨鎮・知更街 — layout of the whole town block: ground, markings, buildings, lantern strings, the street gate,
// the temple square, kerbside life. Street runs along -Z; the player starts near z = +4 looking toward -Z.
import * as THREE from 'three';
import { M, box, boxB, quad, floorQuad, cylB, cyl, tint, gradY, toColor, tube, loft, setQuadUV } from '../lib/geo.js';
import { RNG, TAU, lerp } from '../lib/util.js';
import { makeCanvas, canvasTexture, heightToNormal } from '../lib/tex.js';
import { PAL } from '../materials.js';
import { addSign, FONT } from '../atlas.js';
import { DIM, createBuildingKit } from './buildings.js';
import { BACKDROPS } from './shops.js';

export const ROAD = 4.5;   // half width of the carriageway; facades stand on this line

// ---- extra ground textures ---------------------------------------------------------------------------------------
function makeGutterTex() {
  const S = 256; const c = makeCanvas(S), hc = makeCanvas(S); const ctx = c.getContext('2d'), hx = hc.getContext('2d'); const rng = new RNG(4);
  ctx.fillStyle = 'rgb(150,152,148)'; ctx.fillRect(0, 0, S, S); hx.fillStyle = '#b0b0b0'; hx.fillRect(0, 0, S, S);
  for (let i = 0; i < 1400; i++) { ctx.fillStyle = `rgba(${rng.int(90, 190)},${rng.int(90, 190)},${rng.int(90, 185)},0.35)`; ctx.fillRect(rng.range(0, S), rng.range(0, S), rng.range(1, 3), rng.range(1, 3)); }
  ctx.fillStyle = 'rgba(40,44,44,0.9)'; hx.fillStyle = '#202020';
  for (const y of [0, S / 2]) { ctx.fillRect(0, y, S, 4); hx.fillRect(0, y, S, 5); for (const x of [S * 0.3, S * 0.62]) { ctx.fillRect(x, y + S * 0.12, S * 0.1, S * 0.26); hx.fillRect(x, y + S * 0.12, S * 0.1, S * 0.26); } }
  ctx.fillRect(0, 0, 3, S); ctx.fillRect(S - 3, 0, 3, S);
  const map = canvasTexture(c), normalMap = canvasTexture(heightToNormal(hc, 1.5), { srgb: false }); map.repeat.set(2.5, 2); normalMap.repeat.set(2.5, 2);
  return { map, normalMap };
}
// worn road paint: cells addressed in a 4x4 grid
const PAINT = { white: [0, 0, 2, 1], yellow: [0, 1, 2, 1], red: [0, 2, 2, 1], man: [2, 0, 2, 2], manhole: [0, 3, 1, 1], cover: [1, 3, 1, 1], patch: [2, 2, 2, 2] };
function makeRoadPaint(atlas) {
  const S = 512, C = S / 4; const c = makeCanvas(S); const ctx = c.getContext('2d'); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const paint = () => {
    const rng = new RNG(31); ctx.clearRect(0, 0, S, S);
    const strip = (row, col) => { ctx.fillStyle = col; ctx.fillRect(4, row * C + 6, C * 2 - 8, C - 12); };
    strip(0, 'rgb(226,226,214)'); strip(1, 'rgb(226,176,52)'); strip(2, 'rgb(186,52,40)');
    ctx.fillStyle = 'rgb(226,226,214)'; ctx.font = `900 ${C * 1.7}px ${FONT.sans}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.translate(C * 3, C); ctx.scale(0.8, 1.05); ctx.fillText('慢', 0, 6); ctx.restore();
    // manhole
    const mx = C / 2, my = C * 3.5; ctx.fillStyle = 'rgb(70,66,62)'; ctx.beginPath(); ctx.arc(mx, my, C * 0.46, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgb(112,104,94)'; ctx.lineWidth = 3;
    for (let r = 0.12; r < 0.46; r += 0.1) { ctx.beginPath(); ctx.arc(mx, my, C * r, 0, 7); ctx.stroke(); } for (let a = 0; a < 12; a++) { ctx.beginPath(); ctx.moveTo(mx + Math.cos(a / 12 * TAU) * C * 0.12, my + Math.sin(a / 12 * TAU) * C * 0.12); ctx.lineTo(mx + Math.cos(a / 12 * TAU) * C * 0.44, my + Math.sin(a / 12 * TAU) * C * 0.44); ctx.stroke(); }
    // square utility cover
    ctx.fillStyle = 'rgb(84,80,74)'; ctx.fillRect(C + 8, C * 3 + 8, C - 16, C - 16); ctx.strokeStyle = 'rgb(120,112,100)'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(C + 14 + i * 18, C * 3 + 12); ctx.lineTo(C + 14 + i * 18 - 12, C * 4 - 12); ctx.stroke(); }
    // asphalt patch (soft dark rectangle with a tar seam)
    ctx.fillStyle = 'rgba(30,31,34,0.55)'; ctx.fillRect(C * 2 + 10, C * 2 + 10, C * 2 - 20, C * 2 - 20); ctx.strokeStyle = 'rgba(14,14,16,0.9)'; ctx.lineWidth = 5; ctx.strokeRect(C * 2 + 10, C * 2 + 10, C * 2 - 20, C * 2 - 20);
    // wear: scratch away paint
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2600; i++) { ctx.fillStyle = `rgba(0,0,0,${rng.range(0.2, 0.9)})`; const x = rng.range(0, S), y = rng.range(0, C * 3); if (x > C * 2 && y > C * 2) continue; ctx.fillRect(x, y, rng.range(1, 7), rng.range(1, 3)); }
    for (let i = 0; i < 50; i++) { ctx.strokeStyle = `rgba(0,0,0,${rng.range(0.3, 0.8)})`; ctx.lineWidth = rng.range(1, 3); const x = rng.range(0, S), y = rng.range(0, C * 2); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rng.range(-40, 40), y + rng.range(-20, 20)); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over'; tex.needsUpdate = true;
  };
  atlas.add(2, 2, paint, '慢');
  return tex;
}
function paintQuad(cellKey, w, d) {
  const [cx, cy, cw, ch] = PAINT[cellKey]; const g = floorQuad(w, d, 0); const uv = g.attributes.uv; const n = uv.count;
  // floorQuad with uvs=0 gives zeros: rebuild 0..1 from positions
  const pos = g.attributes.position; for (let i = 0; i < n; i++) { const u = pos.getX(i) / w + 0.5, v = 0.5 - pos.getZ(i) / d; uv.setXY(i, (cx + u * cw) / 4, 1 - (cy + (1 - v) * ch) / 4); }
  return g;
}

// ---- lanterns -----------------------------------------------------------------------------------------------------
function makeLanternKit(env) {
  const { atlas, mat, B } = env;
  const skin = (kind) => atlas.add(256, 200, (ctx, w, h) => {
    const red = kind === 'red';
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (red) { g.addColorStop(0, '#8c1208'); g.addColorStop(0.5, '#ff5a2a'); g.addColorStop(1, '#8c1208'); } else { g.addColorStop(0, '#c2501a'); g.addColorStop(0.4, '#ffd27a'); g.addColorStop(0.6, '#ffd27a'); g.addColorStop(1, '#c2501a'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = red ? 'rgba(90,10,4,0.4)' : 'rgba(150,70,20,0.3)'; ctx.lineWidth = 1.5; for (let y = 10; y < h; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.fillStyle = red ? '#5c0d06' : '#b3261e'; ctx.fillRect(0, 0, w, h * 0.09); ctx.fillRect(0, h * 0.91, w, h * 0.09);
    ctx.fillStyle = red ? '#ffd76a' : '#c3281c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (kind === 'bird') { // a little robin and a raindrop: the emblem of the street
      const cx = w / 2, cy = h / 2; ctx.beginPath(); ctx.ellipse(cx - 4, cy + 4, 34, 26, -0.25, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(cx + 22, cy - 18, 17, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + 36, cy - 20); ctx.lineTo(cx + 52, cy - 15); ctx.lineTo(cx + 36, cy - 10); ctx.fill(); ctx.beginPath(); ctx.moveTo(cx - 30, cy + 2); ctx.lineTo(cx - 62, cy - 10); ctx.lineTo(cx - 34, cy + 20); ctx.fill();
      ctx.fillStyle = '#ffe7a0'; ctx.beginPath(); ctx.arc(cx + 27, cy - 21, 3.5, 0, 7); ctx.fill();
    } else { ctx.font = `900 ${h * 0.5}px ${red ? FONT.kai : FONT.serif}`; ctx.fillText(kind === 'red' ? '雨' : kind, w / 2, h / 2 + 4); }
  }, '雨福安知更');
  const skins = { 雨: skin('雨'), bird: skin('bird'), 福: skin('福'), red: skin('red') };
  const profile = (R, H) => { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(0.07 * R / 0.19 + (R - 0.07 * R / 0.19) * Math.pow(Math.sin(t * Math.PI), 0.72), (t - 0.5) * H)); } return pts; };
  // one lantern hanging below (x,y,z); size scales the standard 38 cm paper lantern
  function addLantern(x, y, z, { kind = '雨', size = 1, boost = 1.38, drop = 0.16 } = {}) {
    const R = 0.19 * size, H = 0.38 * size, cy = y - drop - H / 2; const r = skins[kind] || skins['雨']; const lit = atlas.lit(r);
    for (let hlf = 0; hlf < 2; hlf++) {
      const g = new THREE.LatheGeometry(profile(R, H), 7, hlf * Math.PI, Math.PI); setQuadUV(g, r); g.translate(x, cy, z); tint(g, [boost, boost, boost]); B.add(lit, g);
    }
    for (const s of [-1, 1]) { const g = cylB(0.075 * size, 0.075 * size, 0.035 * size, 8); g.translate(x, cy + s * (H / 2 + 0.005) - (s > 0 ? 0 : 0.035 * size), z); tint(g, 0x2a1a12); B.add(mat.matte, g); }
    const st = cylB(0.004, 0.004, drop, 4); st.translate(x, y - drop, z); tint(st, 0x1a1a1a); B.add(mat.matte, st);
    const ts = cylB(0.012 * size, 0.03 * size, 0.2 * size, 5); ts.translate(x, cy - H / 2 - 0.22 * size, z); tint(ts, kind === 'red' ? 0xe8b23a : 0xb3261e); B.add(mat.matte, ts);
    return new THREE.Vector3(x, cy, z);
  }
  // a sagging string of lanterns between two points
  function addString(a, b, { n = 6, sag = 0.7, kinds = ['雨', 'bird', '雨', '福'], size = 1, seed = 1 } = {}) {
    const rng = new RNG(seed); const pts = []; const N = 14;
    const at = t => new THREE.Vector3(lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t));
    for (let i = 0; i <= N; i++) pts.push(at(i / N));
    const g = tube(pts, 0.012, 4, N * 2); tint(g, 0x1c1c1e); B.add(mat.matte, g);
    const out = [];
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const p = at(t); out.push(addLantern(p.x, p.y, p.z, { kind: kinds[(i + seed) % kinds.length], size: size * rng.range(0.94, 1.06) })); }
    return out;
  }
  return { addLantern, addString };
}

// ---- curved temple roof ----------------------------------------------------------------------------------------------
function addRoof(env, base, { w, d, y, rise = 1.6, eaveDrop = 0.0, upturn = 0.9, over = 0.7, tone = 0xc8622a, ridge = true }) {
  const { B, mat } = env; const hw = w / 2 + over, hd = d / 2 + over; const NX = 14, NZ = 8; const rings = [];
  const up = (x) => upturn * Math.pow(Math.abs(x) / hw, 2.6);
  for (let j = 0; j <= NX; j++) { const x = -hw + 2 * hw * j / NX; const ring = [];
    for (let i = 0; i <= NZ; i++) { const t = i / NZ; const z = hd - 2 * hd * t; const s = 1 - Math.abs(z) / hd; // 0 at eaves, 1 at the ridge
      const prof = Math.pow(s, 1.45); ring.push([x, y + rise * prof + up(x) * (0.55 + 0.45 * (1 - s)) - eaveDrop * (1 - s), z]); }
    rings.push(ring); }
  const g = loft(rings, { closed: false }); const uv = g.attributes.uv; const pos = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * 3.2, uv.getX(i) * d * 0.6);
  const under = g.clone(); tint(g, tone); gradY(g, 0.8, 1.05); g.applyMatrix4(base); B.add(mat.corrugated, g);
  under.translate(0, -0.06, 0); under.index && under.setIndex(Array.from(under.index.array).reverse()); under.computeVertexNormals(); tint(under, 0x7a2218); under.applyMatrix4(base); B.add(mat.matte, under);
  if (ridge) { // swallow-tail ridge
    const rr = []; const NR = 16; for (let j = 0; j <= NR; j++) { const x = -hw * 1.02 + 2.04 * hw * j / NR; const yy = y + rise + up(x) * 1.25 + 0.1; const th = 0.34 * (1 - 0.7 * Math.pow(Math.abs(x) / hw, 3));
      rr.push([[x, yy - 0.1, 0.1], [x, yy + th, 0.06], [x, yy + th, -0.06], [x, yy - 0.1, -0.1]]); }
    const rg = loft(rr, { closed: true, capStart: true, capEnd: true }); tint(rg, 0xe9e2d0); rg.applyMatrix4(base); B.add(mat.concrete, rg);
    const band = []; for (let j = 0; j <= NR; j++) { const x = -hw * 0.9 + 1.8 * hw * j / NR; const yy = y + rise + up(x) * 1.25 + 0.16; band.push([[x, yy, 0.105], [x, yy + 0.14, 0.105], [x, yy + 0.14, 0.095], [x, yy, 0.095]]); }
    for (const s of [1, -1]) { const bg = loft(band.map(r => r.map(p => [p[0], p[1], p[2] * s])), { closed: true }); tint(bg, s > 0 ? 0x2f8f7a : 0x2f8f7a); bg.applyMatrix4(base); B.add(mat.paint, bg); }
    const gourd = new THREE.LatheGeometry([[0, 0], [0.16, 0.05], [0.2, 0.2], [0.1, 0.36], [0.13, 0.48], [0.05, 0.62], [0, 0.7]].map(p => new THREE.Vector2(p[0], p[1])), 10); gourd.translate(0, y + rise + 0.42, 0); tint(gourd, 0xe8b23a); gourd.applyMatrix4(base); B.add(mat.paint, gourd);
  }
}

export function buildTown(env) {
  const { B, mat, atlas, wet, flora, rng } = env;
  const F = env.furn || {}, S = env.stalls || {}, V = env.vehicles || {};
  const { H0, FH, ARC, CURB } = DIM;
  const out = { lights: [], steam: [], statics: [], walkLanes: [], colliders: [], shops: [], lanterns: [] };
  const L = makeLanternKit(env);
  const put = (m, g, x, y, z, c, ry = 0) => { if (ry) g.rotateY(ry); g.translate(x, y, z); if (c !== undefined && c !== null) tint(g, c); B.add(m, g); };

  // ================= ground =================
  const gut = makeGutterTex();
  const gm = { asphalt: wet.patch(mat.asphalt, { puddles: 1, wet: 1 }), gutter: wet.patch(new THREE.MeshStandardMaterial({ ...gut, roughness: 0.8, vertexColors: true }), { puddles: 1.25, wet: 1 }),
    paver: wet.patch(mat.paver, { puddles: 0.8, wet: 1 }), paint: wet.patch(new THREE.MeshStandardMaterial({ map: makeRoadPaint(atlas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 0.6, vertexColors: true }), { puddles: 0.9, wet: 1 }) };
  gm.gutter.name = 'gutter'; gm.paint.name = 'roadPaint'; gm.paint.userData.noCast = true; gm.paint.userData.renderOrder = 2;
  env.floors = { terrazzo: wet.patch(mat.terrazzo, { puddles: 0.45, wet: 0.9, planeY: 0 }), redFloor: wet.patch(mat.redFloor, { puddles: 0.45, wet: 0.9 }), grayFloor: wet.patch(mat.grayFloor, { puddles: 0.45, wet: 0.9 }), paver: gm.paver };
  for (const k of ['asphalt', 'gutter', 'paver', 'paint']) gm[k].userData.noCast = true;
  const Z0 = 46, Z1 = -150;
  for (let z = Z0; z > Z1; z -= 24) {
    put(gm.asphalt, floorQuad(ROAD * 2 - 0.8, 24, 1), 0, 0, z - 12, 0xc6ccd6);
    for (const sx of [-1, 1]) put(gm.gutter, floorQuad(0.4, 24, 1), sx * (ROAD - 0.2), 0.002, z - 12, 0xdadcd6);
  }
  // cross street behind the start, the alley, and a dark base so nothing floats over the void
  put(gm.asphalt, floorQuad(90, 14, 1), 0, -0.004, 53, 0xffffff);
  put(mat.matte, floorQuad(220, 260, 1), 0, -0.05, -50, 0x3a3f3c);
  const ALLEY = { z0: -48.2, z1: -52.4 };
  put(gm.asphalt, floorQuad(30, ALLEY.z0 - ALLEY.z1, 1), -ROAD - 15, 0.001, (ALLEY.z0 + ALLEY.z1) / 2, 0xe8e8e8);
  // fallen blossom and leaves, washed into drifts along the kerbs
  { const petalMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }); petalMat.name = 'petals'; petalMat.userData.noCast = true;
    const prng = new RNG(808); const PC = [0x9a1c2a, 0xa82a3a, 0xb84a5a, 0xa86a2a, 0xa08a2a, 0x4a7a3a, 0x6a8a4a, 0x8a2a20];
    for (let i = 0; i < 900; i++) {
      const edge = prng.chance(0.8); const sx = prng.sign(); const x = edge ? sx * (ROAD - 0.15 - Math.pow(prng.next(), 2.2) * 1.6) : prng.range(-ROAD + 0.6, ROAD - 0.6); const z = prng.range(-62, 24);
      const w = prng.range(0.025, 0.05); const g = new THREE.CircleGeometry(w, 5).scale(1, prng.range(0.45, 0.8), 1).rotateX(-Math.PI / 2).rotateY(prng.range(0, TAU));
      put(petalMat, g, x, 0.008, z, prng.pick(PC));
    } }
  // road paint
  const pq = (key, w, d, x, z, ry = 0, c = 0xffffff) => put(gm.paint, paintQuad(key, w, d), x, 0.004, z, c, ry);
  // double solid yellow centre line, broken only at the zebra crossings
  { const gaps = [[-9.0, -13.4], [-53.3, -57.7]]; let z = 40; const segs = []; for (const [a, b] of gaps) { segs.push([z, a]); z = b; } segs.push([z, -146]);
    for (const [a, b] of segs) for (let z0 = a; z0 > b; z0 -= 12) { const len = Math.min(12, z0 - b); for (const sx of [-1, 1]) pq('yellow', len, 0.11, sx * 0.1, z0 - len / 2, Math.PI / 2); } }
  for (let z = 40; z > -146; z -= 12) for (const sx of [-1, 1]) pq('white', 11.4, 0.12, sx * (ROAD - 0.72), z - 6, Math.PI / 2, 0xe6e6e0);
  for (let i = 0; i < 9; i++) pq('white', 3.2, 0.42, -3.2 + i * 0.8, -11.2, Math.PI / 2);     // zebra crossing before the temple square
  for (let i = 0; i < 9; i++) pq('white', 3.2, 0.42, -3.2 + i * 0.8, -55.5, Math.PI / 2);
  pq('white', 3.6, 0.32, 2.0, -8.6); pq('white', 3.6, 0.32, -2.0, -14.0);
  pq('man', 1.5, 2.3, 2.1, -3.0, 0); pq('man', 1.5, 2.3, -2.1, -19.5, Math.PI); pq('man', 1.5, 2.3, 2.1, -47, 0);
  for (const [x, z] of [[-1.3, 9.5], [1.6, -6.2], [-0.8, -24], [2.2, -33], [-1.9, -41], [0.9, -62], [-1.2, -80]]) pq('manhole', 0.82, 0.82, x, z, rng.range(0, 6));
  for (const [x, z] of [[2.9, 6.5], [-2.9, -15], [3.1, -37], [-3.0, -70]]) pq('cover', 0.6, 0.6, x, z);
  for (const [x, z, w, d] of [[1.4, 13, 2.2, 4.5], [-1.8, 1.5, 1.6, 6], [0.6, -17, 3, 2.2], [-2.0, -29, 1.8, 5], [1.9, -44, 2.4, 3.2], [-0.7, -66, 2.6, 4.4], [1.5, -90, 2.2, 6]]) pq('patch', w, d, x, z, 0, 0xffffff);
  for (const sx of [-1, 1]) for (const [za, zb] of [[-9.5, -13.8], [-46, -53.5]]) pq(sx < 0 && za > -20 ? 'yellow' : 'red', Math.abs(zb - za), 0.14, sx * (ROAD - 0.47), (za + zb) / 2, Math.PI / 2);

  // ================= buildings =================
  const kit = createBuildingKit(env);
  const leftRow = [
    { w: 5.0, floors: 3, skin: 'tileSquare', tint: 0xb9c9bd, upper: ['windows'], front: 'home', roof: 'tank' },
    { w: 5.2, floors: 3, skin: 'tileSmall', tint: PAL.cream, upper: ['balcony', 'windows'], shop: 'grocery', floor: 'terrazzo', roof: 'shed', awning: 5 },
    { w: 4.8, floors: 2, skin: 'concrete', tint: 0xcdd3cf, upper: ['windows'], shop: 'breakfast', floor: 'redFloor', roof: 'shed tank', awning: 3 },
    { w: 5.4, floors: 3, skin: 'brick', tint: 0xffffff, upper: ['old'], shop: 'bookstore', floor: 'terrazzo', frame: 0x2f4640, crest: '書', signSide: -1, trim: 0xe2dccb },
    { w: 5.0, floors: 3, skin: 'tileSmall', tint: PAL.mint, upper: ['balcony'], shop: 'douhua', floor: 'redFloor', rail: 'bars', roof: 'tank', awning: 1, signSide: 1 },
    { w: 5.6, floors: 4, skin: 'tileLong', tint: 0xb9876a, upper: ['windows', 'balcony', 'windows'], shop: 'fruit', floor: 'grayFloor', roof: 'shed', awning: 0, tenant: 0, signSide: -1 },
    { w: 4.8, floors: 2, skin: 'tileSquare', tint: 0xd9dcd6, upper: ['strip'], shop: 'tea', floor: 'terrazzo', roof: 'tank', awning: 4, stripText: '青霧好茶' },
    { w: 5.2, floors: 3, skin: 'tileSmall', tint: PAL.pink, upper: ['windows', 'balcony'], shop: 'noodle', floor: 'redFloor', roof: 'shed tank', awning: 1 },
    { w: 4.6, floors: 3, skin: 'concrete', tint: 0xb8c4c9, upper: ['balcony', 'windows'], front: 'shutter', roof: 'plain', tenant: 3 },
    { w: 9.6, floors: 4, skin: 'tileSquare', tint: 0xdfe0da, upper: ['strip', 'windows', 'windows'], shop: 'mart', floor: 'grayFloor', roof: 'tank', stripText: '文心補習班招生', tenant: 2, signSide: 1 },
    { w: 5.0, floors: 3, skin: 'tileSmall', tint: PAL.skyblue, upper: ['windows'], shop: 'pharmacy', floor: 'terrazzo', roof: 'shed' },
    { w: 4.8, floors: 2, skin: 'tileLong', tint: 0xc9a27a, upper: ['balcony'], shop: 'salon', floor: 'redFloor', roof: 'shed tank' },
    { w: 5.2, floors: 3, skin: 'concrete', tint: 0xd8c9b0, upper: ['windows', 'balcony'], shop: 'claw', floor: 'grayFloor', roof: 'tank', tenant: 1 },
    { gap: ALLEY.z0 - ALLEY.z1 },
    { w: 5.4, floors: 4, skin: 'tileSmall', tint: PAL.cream, upper: ['windows', 'balcony', 'windows'], shop: 'hardware', floor: 'grayFloor', roof: 'shed', awning: 2 },
    { w: 5.0, floors: 3, skin: 'brick', tint: 0xffffff, upper: ['old'], shop: 'herb', floor: 'redFloor', crest: '陳', trim: 0xe2dccb, awning: 0 },
    { w: 4.8, floors: 3, skin: 'tileSquare', tint: PAL.mint, upper: ['windows'], shop: 'lottery', floor: 'terrazzo', roof: 'tank' },
    { w: 5.2, floors: 2, skin: 'concrete', tint: 0xc9cfc9, upper: ['balcony'], front: 'home', roof: 'shed' },
    { w: 5.6, floors: 4, skin: 'tileLong', tint: 0xa9826a, upper: ['windows'], shop: 'bakery', floor: 'grayFloor', roof: 'tank', tenant: 5 },
    { w: 5.0, floors: 3, skin: 'tileSmall', tint: PAL.pink, upper: ['balcony', 'windows'], shop: 'rice', floor: 'redFloor', roof: 'shed' },
    { w: 4.8, floors: 3, skin: 'tileSquare', tint: PAL.skyblue, upper: ['windows'], front: 'shutter', roof: 'tank' },
    { w: 5.4, floors: 4, skin: 'tileSmall', tint: PAL.cream, upper: ['windows', 'balcony'], shop: 'clinic', roof: 'shed', tenant: 4 },
    { w: 5.0, floors: 2, skin: 'concrete', tint: 0xd5c9b9, upper: ['windows'], front: 'home', roof: 'shed tank' },
    { w: 5.2, floors: 3, skin: 'tileLong', tint: 0xb98f72, upper: ['balcony'], shop: 'photo', roof: 'tank' },
    { w: 5.6, floors: 4, skin: 'tileSquare', tint: 0xd6d8d2, upper: ['windows'], front: 'shutter', roof: 'shed' },
    { w: 5.0, floors: 3, skin: 'tileSmall', tint: PAL.mint, upper: ['windows', 'balcony'], front: 'home', roof: 'tank' },
    { w: 5.4, floors: 3, skin: 'concrete', tint: 0xc4cdd2, upper: ['balcony'], front: 'shutter', roof: 'shed' },
  ];
  const PLAZA = { z0: -13.9, z1: -40.1 };
  const rightRow = [
    { w: 5.2, floors: 3, skin: 'tileSmall', tint: PAL.skyblue, upper: ['balcony', 'windows'], front: 'home', roof: 'shed' },
    { w: 5.0, floors: 2, skin: 'concrete', tint: 0xd6cdb8, upper: ['windows'], shop: 'scooter', floor: 'grayFloor', roof: 'shed tank' },
    { w: 5.4, floors: 4, skin: 'tileSquare', tint: 0xd9dcd7, upper: ['windows', 'balcony', 'windows'], shop: 'laundry', floor: 'grayFloor', roof: 'tank', tenant: 6, signSide: -1 },
    { w: 4.8, floors: 3, skin: 'tileLong', tint: 0xb5805f, upper: ['balcony', 'windows'], shop: 'bakery', floor: 'terrazzo', roof: 'shed', awning: 5, signSide: 1 },
    { w: 5.2, floors: 3, skin: 'brick', tint: 0xffffff, upper: ['old'], shop: 'photo', floor: 'terrazzo', frame: 0x3a3230, crest: '林', trim: 0xe2dccb, signSide: -1 },
    { w: 5.0, floors: 2, skin: 'tileSmall', tint: PAL.cream, upper: ['balcony'], shop: 'rice', floor: 'redFloor', roof: 'shed tank', awning: 2, rail: 'bars' },
    { w: 5.3, floors: 3, skin: 'tileSquare', tint: 0xc4d6cd, upper: ['windows'], shop: 'clinic', floor: 'grayFloor', roof: 'tank', signSide: 1 },
    { gap: PLAZA.z0 - PLAZA.z1 },
    { w: 5.2, floors: 3, skin: 'tileSmall', tint: PAL.pink, upper: ['windows', 'balcony'], shop: 'lottery', floor: 'terrazzo', roof: 'shed', signSide: 1 },
    { w: 5.0, floors: 3, skin: 'concrete', tint: 0xcfd6d2, upper: ['balcony'], shop: 'herb', floor: 'redFloor', roof: 'tank', awning: 0 },
    { w: 5.6, floors: 4, skin: 'tileLong', tint: 0xa97f64, upper: ['windows', 'windows', 'balcony'], shop: 'grocery', roof: 'shed', tenant: 7 },
    { w: 4.8, floors: 2, skin: 'tileSquare', tint: 0xd9d6c8, upper: ['windows'], front: 'home', roof: 'shed tank' },
    { w: 5.2, floors: 3, skin: 'tileSmall', tint: PAL.mint, upper: ['balcony'], shop: 'salon', roof: 'tank' },
    { w: 5.0, floors: 3, skin: 'brick', tint: 0xffffff, upper: ['old'], front: 'shutter', crest: '王', trim: 0xe2dccb },
    { w: 5.4, floors: 4, skin: 'tileSquare', tint: 0xcfd9df, upper: ['windows', 'balcony'], shop: 'tea', roof: 'shed', tenant: 0 },
    { w: 5.0, floors: 2, skin: 'concrete', tint: 0xd8cbb2, upper: ['balcony'], front: 'home', roof: 'shed' },
    { w: 5.2, floors: 3, skin: 'tileSmall', tint: PAL.cream, upper: ['windows'], shop: 'noodle', roof: 'tank' },
    { w: 5.6, floors: 4, skin: 'tileLong', tint: 0xb48a6c, upper: ['balcony', 'windows'], front: 'shutter', roof: 'shed tank' },
    { w: 5.0, floors: 3, skin: 'tileSquare', tint: PAL.pink, upper: ['windows'], shop: 'pharmacy', roof: 'shed' },
    { w: 5.2, floors: 3, skin: 'tileSmall', tint: PAL.skyblue, upper: ['balcony'], front: 'home', roof: 'tank' },
    { w: 5.4, floors: 2, skin: 'concrete', tint: 0xc9d0c8, upper: ['windows'], front: 'shutter', roof: 'shed' },
  ];
  const lots = { L: [], R: [] };
  const layRow = (row, side, zStart) => {
    let z = zStart; row.forEach((s, i) => {
      if (s.gap) { z -= s.gap; return; }
      const zc = z - s.w / 2; const far = zc < -64 || zc > 20;
      const base = side < 0 ? M(-ROAD, 0, zc, Math.PI / 2) : M(ROAD, 0, zc, -Math.PI / 2);
      const spec = { ...s, seed: (side < 0 ? 100 : 500) + i * 7, far, step: (i % 3) * 0.012 };
      if (far && spec.shop) { spec.awning = undefined; }
      const info = kit.addShophouse(base, spec); info.z0 = z; info.z1 = z - s.w; info.zc = zc; info.side = side; info.spec = spec;
      lots[side < 0 ? 'L' : 'R'].push(info); if (info.shop) out.shops.push(info);
      for (const l of info.lights) out.lights.push(l);
      z -= s.w;
    }); return z;
  };
  layRow(leftRow, -1, 22); layRow(rightRow, 1, 22);
  // the block across the junction behind the start, so turning around never shows the void
  for (let i = 0; i < 9; i++) { const s = [leftRow[1], rightRow[2], leftRow[4], rightRow[4], leftRow[7], rightRow[3], leftRow[10], rightRow[0], leftRow[5]][i]; kit.addShophouse(M(-22 + i * 5.4, 0, 60.5, Math.PI), { ...s, w: 5.4, seed: 900 + i, far: true, awning: undefined, tenant: undefined }); }
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) kit.addShophouse(sx < 0 ? M(-ROAD - 0.0 - 16 - i * 5.3, 0, 46, 0) : M(ROAD + 16 + i * 5.3, 0, 46, 0), { ...rightRow[i + 9], w: 5.3, seed: 950 + i + sx, far: true, awning: undefined });
  // alley walls get the back-lane clutter
  if (F.addACUnit) for (let i = 0; i < 5; i++) { F.addACUnit(B, M(-ROAD - 3 - i * 2.2, 2.4 + (i % 2) * 3.2, ALLEY.z0 + 0.0, Math.PI), {}); F.addACUnit(B, M(-ROAD - 4 - i * 2.2, 5.6 - (i % 2) * 3.0, ALLEY.z1, 0), {}); }

  // ================= street gate (牌樓) =================
  const GATE_Z = -44.2;
  {
    const base = M(0, 0, GATE_Z, 0); const gp = (m, g, x, y, z, c) => { g.translate(x, y, z); if (c !== undefined) tint(g, c); gradY(g, 0.8, 1.02, 0, 7); g.applyMatrix4(base); B.add(m, g); };
    for (const sx of [-1, 1]) {
      gp(mat.concrete, boxB(0.95, 1.1, 0.95, 1), sx * (ROAD - 0.15), 0, 0, 0xa7a59c); gp(mat.paint, cylB(0.3, 0.33, 5.4, 14), sx * (ROAD - 0.15), 1.1, 0, 0xb3261e);
      gp(mat.paint, cylB(0.36, 0.3, 0.2, 14), sx * (ROAD - 0.15), 6.3, 0, 0xe8b23a); gp(mat.concrete, cylB(0.4, 0.46, 0.18, 14), sx * (ROAD - 0.15), 1.05, 0, 0x8f8d84);
      const t = '風調雨順國泰民安'.slice(sx < 0 ? 0 : 4, sx < 0 ? 4 : 8); const r = kit.couplet(t); const q = atlas.quad(r, 0.3, 1.5); q.translate(sx * (ROAD - 0.15), 3.6, 0.335); q.applyMatrix4(base); B.add(atlas.matte(r), q);
    }
    gp(mat.paint, box(ROAD * 2 + 0.9, 0.55, 0.5), 0, 6.75, 0, 0xb3261e); gp(mat.paint, box(ROAD * 2 + 0.2, 0.3, 0.36), 0, 5.75, 0, 0x2f8f7a); gp(mat.paint, box(ROAD * 2 + 1.3, 0.14, 0.62), 0, 7.08, 0, 0xe8b23a);
    for (const side of [1, -1]) { const r = addSign(atlas, 3.6, 1.05, { text: side > 0 ? '知更老街' : '霧雨鎮', bg: '#17263a', fg: '#f3d27a', accent: '#f3d27a', font: 'kai', vertical: false }, 190);
      const q = atlas.quad(r, 3.6, 1.05); if (side < 0) q.rotateY(Math.PI); q.translate(0, 6.2, side * 0.27); q.applyMatrix4(base); tint(q, [1.15, 1.15, 1.15]); B.add(atlas.lit(r), q); }
    gp(mat.paint, box(3.8, 1.25, 0.5), 0, 6.2, 0, 0x7a1a12);
    addRoof(env, M(0, 0, GATE_Z, 0), { w: ROAD * 2 + 1.0, d: 1.5, y: 7.15, rise: 0.75, upturn: 1.0, over: 0.5, tone: 0xd0672c });
    for (const sx of [-1, 1]) for (const k of [0.36, 0.72]) out.lanterns.push(L.addLantern(sx * ROAD * k, 5.55, GATE_Z + 0.02, { kind: 'red', size: 1.7, boost: 1.9 }));
    out.lights.push({ pos: new THREE.Vector3(0, 4.6, GATE_Z + 1.5), color: [1.0, 0.5, 0.24], intensity: 1.2, distance: 14, kind: 'lantern' });
    out.colliders.push({ x: -ROAD + 0.15, z: GATE_Z, r: 0.6 }, { x: ROAD - 0.15, z: GATE_Z, r: 0.6 });
  }

  // ================= lantern strings across the street =================
  const facadeY = (side, z) => { const lot = lots[side < 0 ? 'L' : 'R'].find(l => z <= l.z0 && z >= l.z1); return lot ? Math.min(lot.top + 0.5, 6.5) : null; };
  let si = 0;
  for (let z = 16.5; z > -104; z -= 6.4) {
    if (Math.abs(z - GATE_Z) < 3) continue;
    const yl = facadeY(-1, z), yr = facadeY(1, z); si++;
    let a = [-ROAD + 0.02, (yl || 6.6), z], b = [ROAD - 0.02, (yr || 6.6), z + (si % 2 ? 0.8 : -0.8)];
    if (!yl) { if (F.addStreetLamp === undefined) { } a = [-ROAD + 0.2, 6.4, z]; put(mat.metal, cylB(0.05, 0.07, 6.5, 8), a[0], 0, z, 0x4a5054); }
    if (!yr) { b = [ROAD - 0.2, 6.4, b[2]]; put(mat.metal, cylB(0.05, 0.07, 6.5, 8), b[0], 0, b[2], 0x4a5054); out.colliders.push({ x: b[0], z: b[2], r: 0.25 }); }
    const ls = L.addString(a, b, { n: 7, sag: 1.35, size: 1.22, seed: si, kinds: si % 2 ? ['red', '雨', 'red', 'bird', 'red', '福'] : ['雨', 'red', 'bird', 'red', '福', 'red'] });
    out.lanterns.push(...ls);
    if (si % 2 === 0) out.lights.push({ pos: new THREE.Vector3(0, 4.3, z), color: [1.0, 0.56, 0.26], intensity: 0.85, distance: 10, kind: 'lantern' });
  }
  // a second, lower row of lanterns under the arcade edge of the busiest shops
  for (const info of out.shops) { if (info.spec.far) continue; const sx = info.side; const n = 3; for (let i = 0; i < n; i++) { const z = info.z1 + (info.z0 - info.z1) * (i + 0.5) / n; out.lanterns.push(L.addLantern(sx * (ROAD + 0.28), H0 - 0.64, z, { kind: i % 2 ? 'bird' : '雨', size: 0.86 })); } }

  // ================= temple square: 雨師宮 =================
  const TZ = (PLAZA.z0 + PLAZA.z1) / 2;
  put(gm.paver, floorQuad(30, PLAZA.z0 - PLAZA.z1, 1), ROAD + 15, 0.004, TZ, 0xe2e0d8);
  {
    const base = M(ROAD + 16.5, 0, TZ, -Math.PI / 2); const tw = 11, td = 7.5, ph = 0.75;
    const tp = (m, g, x, y, z, c, ry = 0, shade = true) => kit.P(base, m, g, x, y, z, c, ry, shade);
    tp(mat.concrete, boxB(tw + 2.4, ph, td + 3.6, 1), 0, 0, -td / 2 + 0.6, 0xa9a79e);
    for (let i = 0; i < 4; i++) tp(mat.concrete, boxB(5.2, ph - (i + 1) * 0.15, 0.36, 1), 0, 0, 2.4 + 0.36 * 0.5 + i * 0.36 + 0.0, 0xb5b3aa);
    for (const x of [-4.6, -1.7, 1.7, 4.6]) { tp(mat.paint, cylB(0.24, 0.26, 3.5, 14), x, ph + 0.3, 1.7, 0xb3261e); tp(mat.concrete, cylB(0.34, 0.4, 0.3, 14), x, ph, 1.7, 0x8f8d84); tp(mat.paint, cylB(0.3, 0.24, 0.16, 14), x, ph + 3.8, 1.7, 0xe8b23a); }
    tp(mat.concrete, kitWall(tw, 4.0, [{ x: 0, y: 0, w: 2.6, h: 3.0 }, { x: -3.6, y: 1.3, w: 1.3, h: 1.3 }, { x: 3.6, y: 1.3, w: 1.3, h: 1.3 }], 0.3), 0, ph, 0, 0xe6dfcf);
    for (const sx of [-1, 1]) { tp(mat.brick, boxB(0.3, 4.0, td, 1), sx * (tw / 2 - 0.15), ph, -td / 2, 0xffffff); const cg = new THREE.CylinderGeometry(0.62, 0.62, 0.08, 8).rotateX(Math.PI / 2); tp(mat.paint, cg, sx * 3.6, ph + 1.95, -0.04, 0x2f8f7a); }
    tp(mat.brick, boxB(tw, 4.0, 0.3, 1), 0, ph, -td, 0xffffff);
    tp(mat.concrete, floorQuad(tw - 0.6, td, 1), 0, ph + 0.01, -td / 2, 0x8a3a2e, 0, false);
    const r = atlas.add(520, 300, (ctx, w, h) => BACKDROPS.temple(ctx, w, h, new RNG(3)), ''); tp(atlas.lit(r), atlas.quad(r, 5.2, 3.0), 0, ph + 1.5, -3.2, [0.9, 0.8, 0.7], 0, false);
    tp(mat.wood, boxB(2.4, 0.95, 0.9, 1), 0, ph, -1.6, 0x8a2a1c);
    tp(mat.paint, box(tw + 0.8, 0.4, 0.4), 0, ph + 4.0, 1.7, 0xb3261e); tp(mat.paint, box(tw + 0.4, 0.28, 0.3), 0, ph + 3.55, 1.7, 0x2f8f7a);
    const pr = addSign(atlas, 3.4, 1.15, { text: '雨師宮', bg: '#17263a', fg: '#f3d27a', accent: '#f3d27a', font: 'kai', vertical: false }, 190);
    tp(mat.paint, box(3.6, 1.32, 0.12), 0, ph + 3.45, 0.2, 0x7a1a12); tp(atlas.lit(pr), atlas.quad(pr, 3.4, 1.15), 0, ph + 3.45, 0.27, [1.15, 1.15, 1.15], 0, false);
    for (const [x, t] of [[-1.7, '雨潤千家'], [1.7, '師恩萬戶']]) { const cr = kit.couplet(t); tp(atlas.matte(cr), atlas.quad(cr, 0.3, 1.7), x, ph + 2.2, 1.7 + 0.27, null, 0, false); }
    addRoof(env, base.clone().multiply(M(0, 0, -td / 2 + 0.85)), { w: tw, d: td + 1.7, y: ph + 4.25, rise: 2.1, upturn: 1.5, over: 0.9, tone: 0xd0672c });
    for (const x of [-3.2, 3.2]) { const p = kit.world(base, x, ph + 3.7, 2.1); out.lanterns.push(L.addLantern(p.x, p.y, p.z, { kind: 'red', size: 2.1, boost: 1.9, drop: 0.2 })); }
    out.lights.push({ pos: kit.world(base, 0, 3.0, 3.2), color: [1.0, 0.52, 0.26], intensity: 1.5, distance: 16, kind: 'temple' });
    // incense burner in the square
    const cz = kit.world(base, 0, 0, 6.2); const lg = new THREE.LatheGeometry([[0.0, 0.55], [0.42, 0.6], [0.6, 0.95], [0.56, 1.25], [0.66, 1.32], [0.6, 1.36], [0.0, 1.3]].map(p => new THREE.Vector2(p[0], p[1])), 14);
    put(mat.metal, lg, cz.x, 0, cz.z, 0x8a6a3a); for (let i = 0; i < 3; i++) put(mat.metal, cylB(0.07, 0.05, 0.62, 6), cz.x + Math.cos(i * 2.094) * 0.36, 0, cz.z + Math.sin(i * 2.094) * 0.36, 0x7a5a30);
    put(mat.matte, cylB(0.5, 0.5, 0.03, 14), cz.x, 1.31, cz.z, 0xb9b2a2); out.steam.push({ pos: new THREE.Vector3(cz.x, 1.5, cz.z), kind: 'incense' }); out.colliders.push({ x: cz.x, z: cz.z, r: 0.9 });
    out.temple = { x: ROAD + 16.5, z: TZ, burner: cz };
  }
  function kitWall(w, h, holes, d) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath(); for (const o of holes) { const p = new THREE.Path(); p.moveTo(o.x - o.w / 2, o.y); p.lineTo(o.x + o.w / 2, o.y); p.lineTo(o.x + o.w / 2, o.y + o.h); p.lineTo(o.x - o.w / 2, o.y + o.h); p.closePath(); s.holes.push(p); } const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d); return g; }
  // the old banyan with its stone ring, and trees around the square
  const BAN = { x: ROAD + 6.2, z: PLAZA.z0 - 7.2 };
  flora.addBanyan(B, BAN.x, BAN.z, { h: 11.5, spread: 7.2, seed: 9 });
  { const ring = new THREE.TorusGeometry(1.9, 0.26, 6, 22).rotateX(Math.PI / 2); put(mat.concrete, ring, BAN.x, 0.3, BAN.z, 0xa9a79e); put(mat.matte, cylB(1.9, 1.9, 0.42, 20), BAN.x, 0, BAN.z, 0x4a4034); out.colliders.push({ x: BAN.x, z: BAN.z, r: 2.3 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; const g = quad(0.07, 0.6); g.rotateY(a); put(mat.cloth, g, BAN.x + Math.cos(a) * 0.95, 1.5 + (i % 3) * 0.2, BAN.z + Math.sin(a) * 0.95, 0xc3281c); } }
  flora.addTree(B, ROAD + 24, PLAZA.z0 - 3, { h: 9, spread: 4, seed: 21, tone: 0x4a8642, blossom: 0xc8283c }); flora.addTree(B, ROAD + 25, PLAZA.z1 + 4, { h: 10, spread: 4.4, seed: 22, tone: 0x447e3e });
  flora.addTree(B, ROAD + 9, PLAZA.z1 + 3.4, { h: 7.5, spread: 3.2, seed: 23, tone: 0x55904a });
  // street trees in kerbside pits (the right foreground one frames the opening shot)
  for (const [x, z, h, sd, sp] of [[ROAD - 0.35, 7.6, 7.8, 31, 3.6], [-ROAD + 0.35, -2.6, 6.8, 41, 3.2], [ROAD - 0.35, -5.4, 6.6, 43, 3.0], [-ROAD + 0.35, -31, 7, 32, 3], [ROAD - 0.35, -47.5, 7.4, 33, 3.2], [-ROAD + 0.35, -63, 7.6, 34, 3.2], [ROAD - 0.35, -72, 7, 35, 3], [-ROAD + 0.3, -88, 8, 36, 3.4], [ROAD - 0.3, -96, 7.5, 37, 3.2], [-ROAD - 9, -50.3, 8, 38, 3.4], [-ROAD - 20, -50.5, 9, 39, 4]]) {
    flora.addTree(B, x, z, { h, spread: sp, seed: sd, tone: sd % 2 ? 0x3d7a3c : 0x467f3e, blossom: sd % 2 ? 0xc8283c : 0 }); put(mat.concrete, boxB(1.0, 0.12, 1.0, 1), x, 0, z, 0x8f918c); out.colliders.push({ x, z, r: 0.42 });
    flora.addDrift([x - 0.3, 0.16, z - 0.3], [x + 0.3, 0.16, z + 0.3], { r: 0.25, kind: 'fern', n: 3, per: 4, size: 0.4, tone: 0xa5c88a, seed: sd });
  }

  // ================= poles and wires =================
  const poles = []; const poleZ = [[1, 15.5], [-1, -10.6], [1, -41.5], [-1, -47.6], [1, -66], [-1, -84], [1, -100]];
  for (const [sx, z] of poleZ) {
    const x = sx * (ROAD - 0.3); let info = null;
    if (F.addUtilityPole) info = F.addUtilityPole(B, M(x, 0, z, sx > 0 ? -Math.PI / 2 : Math.PI / 2), { lampOn: true, seed: Math.round(z + 200) });
    else put(mat.concrete, cylB(0.12, 0.16, 9.5, 10), x, 0, z, 0x9a9c98);
    poles.push({ x, z, sx, info }); out.colliders.push({ x, z, r: 0.3 });
    if (info && info.lights) for (const l of info.lights) out.lights.push({ ...l, kind: 'lamp' });
  }
  if (F.addWire) for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], b = poles[i + 1];
    const A = a.info && a.info.attach ? a.info.attach : null, Bq = b.info && b.info.attach ? b.info.attach : null;
    if (A && Bq) { for (let k = 0; k < Math.min(A.length, Bq.length, 3); k++) F.addWire(B, A[k], Bq[k], { sag: 0.7 + k * 0.12, r: 0.012 }); if (F.addWireBundle && A.length > 3 && Bq.length > 3) F.addWireBundle(B, A[3], Bq[3], { sag: 1.0, seed: i }); }
    else for (let k = 0; k < 3; k++) F.addWire(B, new THREE.Vector3(a.x + (k - 1) * 0.4, 9 - k * 0.1, a.z), new THREE.Vector3(b.x + (k - 1) * 0.4, 9 - k * 0.1, b.z), { sag: 0.8, r: 0.012 });
  }

  // ================= kerbside: signals, signs, machines =================
  const fm = (fn, x, z, ry, o = {}) => { if (F[fn]) { const r = F[fn](B, M(x, 0, z, ry), o); if (r && r.lights) for (const l of r.lights) out.lights.push({ ...l, kind: 'machine' }); return r; } return null; };
  fm('addTrafficLight', ROAD - 0.25, -8.9, Math.PI, { state: 'red' }); out.colliders.push({ x: ROAD - 0.25, z: -8.9, r: 0.25 });
  fm('addTrafficLight', -ROAD + 0.25, -13.9, 0, { state: 'green' }); out.colliders.push({ x: -ROAD + 0.25, z: -13.9, r: 0.25 });
  fm('addStreetNameSign', -ROAD + 0.3, 20.5, Math.PI / 2, { text: '知更街', sub: 'Zhigeng St.' });
  fm('addStreetNameSign', ROAD - 0.3, PLAZA.z0 - 0.6, -Math.PI / 2, { text: '雨師宮', sub: 'Yushi Temple' });
  fm('addRoadSign', ROAD - 0.3, 2.2, Math.PI, { kind: 'speed30' }); fm('addRoadSign', -ROAD + 0.3, -20.8, 0, { kind: 'slow' }); fm('addRoadSign', ROAD - 0.3, -57.5, Math.PI, { kind: 'noParking' });
  fm('addConvexMirror', -ROAD + 0.3, ALLEY.z0 + 0.5, 0.7, {}); fm('addBusStop', ROAD - 0.35, -42.8, -Math.PI / 2, { name: '雨師宮' });
  fm('addHydrant', -ROAD + 0.3, 12.6, 0, {}); fm('addMailboxes', ROAD + 0.75, PLAZA.z0 - 1.6, -Math.PI / 2, {}); out.colliders.push({ x: ROAD + 0.75, z: PLAZA.z0 - 1.6, r: 0.6 });
  fm('addVendingMachine', -ROAD - ARC + 0.5, -20.4, Math.PI / 2, { seed: 1 }); fm('addVendingMachine', -ROAD - ARC + 0.5, -21.5, Math.PI / 2, { seed: 2 });
  fm('addVendingMachine', ROAD + ARC - 0.5, 10.6, -Math.PI / 2, { seed: 3 });
  fm('addGashaponRack', -ROAD - ARC + 0.45, -36.5, Math.PI / 2, {});
  for (let i = 0; i < 3; i++) fm('addClawMachine', -ROAD - ARC - 1.2, -44.0 - i * 1.25, Math.PI / 2, { seed: i });
  for (const z of [PLAZA.z0 - 0.4, PLAZA.z0 - 2.4, PLAZA.z1 + 2.4, PLAZA.z1 + 0.4]) fm('addBollard', ROAD + 0.25, z, 0, {});
  fm('addTrafficCone', -ROAD + 0.55, -8.6, 0.3, {});

  // ================= exposed side walls: faded painted adverts, back windows, pipes, air-cons =================
  const sideWall = (xc, z, yaw, lotInfo, text, sub, colors, seed) => {
    const base = M(xc, 0, z, yaw); const top = lotInfo ? lotInfo.top : 10; const rr = new RNG(seed); const ay = Math.min(top - 1.9, 6.4);
    const r = addSign(atlas, 5.0, 2.5, { text, sub, bg: colors[0], fg: colors[1], accent: colors[1], font: 'kai', vertical: false, style: 'paper' }, 110);
    kit.P(base, atlas.matte(r), atlas.quad(r, 5.0, 2.5), -1.2, ay, 0.02, [0.6, 0.62, 0.6], 0, false);
    kit.P(base, mat.grime, quad(5.2, 2.7), -1.2, ay, 0.03, [0.55, 0.6, 0.55], 0, false);
    kit.P(base, mat.grime, quad(10.6, 3.4), 0, top - 1.7, 0.035, [0.6, 0.66, 0.6], 0, false);
    for (let i = 0; i < 2; i++) { const wx = 2.6 + i * 1.7; kit.windowUnit(base, rr, wx, ay - 0.5, 0.9, 1.1, { z: 0.03, frame: 0x8a9499, lit: i === 1 && rr.chance(0.6), curtain: false }); kit.P(base, mat.concrete, box(1.1, 0.06, 0.14, 1), wx, ay - 0.53, 0.05, 0xb9b6aa); }
    if (F.addACUnit) { F.addACUnit(B, base.clone().multiply(M(2.6, ay - 1.25, 0)), { pipe: 'down', pipeLen: 1.4 }); if (top > 9) F.addACUnit(B, base.clone().multiply(M(-3.9, ay + 1.9, 0)), { pipe: 'down', pipeLen: 2.2, old: true }); }
    kit.P(base, mat.plastic, cylB(0.055, 0.055, top - 0.4, 8), 4.9, 0.3, 0.07, 0x8f9698); kit.P(base, mat.plastic, cylB(0.04, 0.04, top - 3.6, 8), -4.6, 3.5, 0.06, 0x9a9a92);
  };
  const lotAt = (side, z) => lots[side < 0 ? 'L' : 'R'].find(l => z <= l.z0 + 0.3 && z >= l.z1 - 0.3);
  sideWall(ROAD + 5.5, PLAZA.z0 - 0.02, Math.PI, lotAt(1, PLAZA.z0 + 1), '雨師宮', '香火鼎盛・風調雨順', ['#b9a98a', '#7a2a1c'], 11);
  sideWall(ROAD + 5.5, PLAZA.z1 + 0.02, 0, lotAt(1, PLAZA.z1 - 1), '霧雨鎮農會', '在地茶米・安心蔬果', ['#a9b9a6', '#1f5a3a'], 12);
  sideWall(-ROAD - 5.5, ALLEY.z0 - 0.02, Math.PI, lotAt(-1, ALLEY.z0 + 1), '阿滿姨豆花', '巷口直走三十步', ['#c9bfa2', '#8a2b1d'], 13);
  sideWall(-ROAD - 5.5, ALLEY.z1 + 0.02, 0, lotAt(-1, ALLEY.z1 - 1), '順發五金', '水電・油漆・鎖匙', ['#9fb0c4', '#17325e'], 14);
  // the far side of the square and the end of the alley: more town, and trees to close the view
  for (let i = 0; i < 6; i++) { const sp = [rightRow[0], leftRow[4], rightRow[2], leftRow[7], rightRow[11], leftRow[10]][i]; kit.addShophouse(M(ROAD + 34.5, 0, PLAZA.z0 + 4.6 - i * 5.4, -Math.PI / 2), { ...sp, w: 5.4, seed: 1200 + i, far: true, awning: undefined, tenant: undefined }); }
  for (const [x, z, h, sd] of [[ROAD + 29, PLAZA.z0 + 1, 10, 51], [ROAD + 30.5, TZ - 7, 11, 52], [ROAD + 30, TZ + 6.5, 12, 53], [ROAD + 29.5, PLAZA.z1 - 1.5, 10.5, 54], [ROAD + 27.5, TZ, 13, 55]]) flora.addTree(B, x, z, { h, spread: 4.6, seed: sd, tone: sd % 2 ? 0x447e3e : 0x4a8642, trunk: 0.24, dense: 1.2 });
  // rows closing the two long sides of the square
  for (let i = 0; i < 4; i++) { const sa = [leftRow[2], rightRow[4], leftRow[11], rightRow[9]][i], sb = [rightRow[5], leftRow[8], rightRow[12], leftRow[1]][i];
    kit.addShophouse(M(ROAD + 14.2 + i * 5.4, 0, PLAZA.z1 - 0.2, 0), { ...sa, w: 5.4, seed: 1400 + i, far: true, awning: undefined, tenant: undefined });
    kit.addShophouse(M(ROAD + 14.2 + i * 5.4, 0, PLAZA.z0 + 0.2, Math.PI), { ...sb, w: 5.4, seed: 1450 + i, far: true, awning: undefined, tenant: undefined }); }
  for (let i = 0; i < 2; i++) kit.addShophouse(M(-ROAD - 31, 0, ALLEY.z0 + 0.6 - i * 5.4, Math.PI / 2), { ...leftRow[7 - i * 3], w: 5.4, seed: 1300 + i, far: true, awning: undefined, tenant: undefined });

  out.kit = kit; out.L = L; out.lots = lots; out.put = put; out.gm = gm; out.PLAZA = PLAZA; out.ALLEY = ALLEY; out.GATE_Z = GATE_Z; out.BAN = BAN;
  return out;
}
