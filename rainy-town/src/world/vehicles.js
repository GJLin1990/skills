// Vehicles of 雨日知更街: scooters (the hero prop of any Taiwanese street), the little blue pickup, a compact car / taxi
// and an old lady's bicycle. Everything is lofted procedurally; no boxes stand in for bodywork.
//
// Local space of every vehicle: metres, origin on the ground at the centre of the wheelbase, facing +Z, upright.
// (Facing +Z with Y up means the vehicle's LEFT side is +X.)
import * as THREE from 'three';
import { M, toColor, tint, box, cyl, tube, bar, partsToGroup } from '../lib/geo.js';
import { RNG, TAU, clamp, lerp } from '../lib/util.js';
import { FONT } from '../atlas.js';

// ---- small local geometry kit -------------------------------------------------------------------------------------
const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BLACK = 0x15171a, DGRAY = 0x3a3e43, SILVER = 0xb6babd, LENS = 0xe4e6e2, AMBER = 0xe08a1c, REDLENS = 0xa81f1a;
const HEAD_ON = [4.0, 3.6, 3.0], TAIL_ON = [3.0, 0.3, 0.2], AMBER_ON = [3.2, 1.6, 0.2];

// Make triangles face away from the centroid (signed volume test). Works for closed or tube-like open surfaces.
function orient(g, negateNormals = false) {
  const p = g.attributes.position, idx = g.index.array; const n = p.count;
  let cx = 0, cy = 0, cz = 0; for (let i = 0; i < n; i++) { cx += p.getX(i); cy += p.getY(i); cz += p.getZ(i); } cx /= n; cy /= n; cz /= n;
  let vol = 0;
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k], b = idx[k + 1], c = idx[k + 2];
    const ax = p.getX(a) - cx, ay = p.getY(a) - cy, az = p.getZ(a) - cz, bx = p.getX(b) - cx, by = p.getY(b) - cy, bz = p.getZ(b) - cz, qx = p.getX(c) - cx, qy = p.getY(c) - cy, qz = p.getZ(c) - cz;
    vol += ax * (by * qz - bz * qy) + ay * (bz * qx - bx * qz) + az * (bx * qy - by * qx);
  }
  if (vol < 0) {
    for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
    g.index.needsUpdate = true;
    if (negateNormals && g.attributes.normal) { const a = g.attributes.normal.array; for (let i = 0; i < a.length; i++) a[i] = -a[i]; }
  }
  return g;
}

// One cross-section loop: centre c, in-plane axes Rv / Uv, half width w, half heights up / dn, superellipse power n.
function ring(c, Rv, Uv, w, up, dn = up, n = 2.5, seg = 12) {
  const e = 2 / n; const out = [];
  for (let i = 0; i < seg; i++) {
    const a = -Math.PI / 2 + (i / seg) * TAU; const x = sp(Math.cos(a), e) * w; const s = sp(Math.sin(a), e); const y = s * (s >= 0 ? up : dn);
    out.push([c[0] + Rv[0] * x + Uv[0] * y, c[1] + Rv[1] * x + Uv[1] * y, c[2] + Rv[2] * x + Uv[2] * y]);
  }
  return out;
}

// Skin a closed-loop surface over rings (smooth, seam-welded normals, auto-oriented outward, flat fan caps).
// colors: optional per-ring THREE.Color; capStartColor / capEndColor for the caps.
function skin(rings, o = {}) {
  const { capStart = true, capEnd = true, colors = null, capStartColor = null, capEndColor = null } = o;
  const n = rings[0].length, m = rings.length, cols = n + 1;
  const pos = [], uv = [], col = [], idx = []; const useCol = !!(colors || capStartColor || capEndColor);
  const W = new THREE.Color(1, 1, 1);
  for (let j = 0; j < m; j++) for (let i = 0; i < cols; i++) {
    const p = rings[j][i % n]; pos.push(p[0], p[1], p[2]); uv.push(i / n, j / (m - 1));
    if (useCol) { const c = colors ? colors[j] : W; col.push(c.r, c.g, c.b); }
  }
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1; idx.push(a, c, b, b, c, d); }
  const cap = (j, flip, cc) => {
    const r = rings[j]; let cx = 0, cy = 0, cz = 0; for (const p of r) { cx += p[0]; cy += p[1]; cz += p[2]; } cx /= n; cy /= n; cz /= n;
    const base = pos.length / 3; pos.push(cx, cy, cz); uv.push(0.5, 0.5); const c = cc || (colors ? colors[j] : W); if (useCol) col.push(c.r, c.g, c.b);
    for (let i = 0; i < n; i++) { pos.push(r[i][0], r[i][1], r[i][2]); uv.push(i / n, 0); if (useCol) col.push(c.r, c.g, c.b); }
    for (let i = 0; i < n; i++) { const a = base + 1 + i, b = base + 1 + (i + 1) % n; if (flip) idx.push(base, b, a); else idx.push(base, a, b); }
  };
  if (capStart) cap(0, false, capStartColor);
  if (capEnd) cap(m - 1, true, capEndColor);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (useCol) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); orient(g); g.computeVertexNormals();
  const nr = g.attributes.normal;   // weld the seam column
  for (let j = 0; j < m; j++) {
    const a = j * cols, b = a + n; let x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b); const l = Math.hypot(x, y, z) || 1;
    nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}
// Sections along Z: keys {z, y, w, up, dn, x?}. Rings lie in the XY plane.
function sweepZ(keys, n = 2.6, seg = 12, o) { return skin(keys.map(k => ring([k.x || 0, k.y, k.z], [1, 0, 0], [0, 1, 0], k.w, k.up, k.dn ?? k.up, k.n || n, seg)), o); }
// Sections along X: keys {x, y, z, d (half depth along Z), up, dn}. Rings lie in the YZ plane.
function sweepX(keys, n = 2.4, seg = 10, o) { return skin(keys.map(k => ring([k.x, k.y, k.z], [0, 0, 1], [0, 1, 0], k.d, k.up, k.dn ?? k.up, k.n || n, seg)), o); }
// Band wrapped around a wheel: phi measured from +Z towards +Y, radius r from the axle [y,z].
function sweepArc(axY, axZ, r, phi0, phi1, steps, w, up, dn, n = 3.2, seg = 8, x = 0, taper = 0.82) {
  const rings = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps, phi = lerp(phi0, phi1, t); const cy = Math.sin(phi), cz = Math.cos(phi);
    const e = 1 - taper * Math.pow(Math.abs(t * 2 - 1), 3.5);
    rings.push(ring([x, axY + cy * r, axZ + cz * r], [1, 0, 0], [0, cy, cz], w * e, up * e, dn * e, n, seg));
  }
  return skin(rings);
}
const ellipsoid = (sx, sy, sz, ws = 6, hs = 4) => new THREE.SphereGeometry(1, ws, hs).scale(sx, sy, sz);
const at = (g, x, y, z, ry = 0, rx = 0, rz = 0) => g.applyMatrix4(M(x, y, z, ry, rx, rz));

// Baked soft shading: darker towards the ground and on faces that look down.
function shadeGeo(g, y0 = 0.06, y1 = 0.95, kBot = 0.6) {
  const p = g.attributes.position, nr = g.attributes.normal; const n = p.count;
  if (!g.attributes.color) tint(g, 0xffffff);
  const a = g.attributes.color.array;
  for (let i = 0; i < n; i++) {
    const t = clamp((p.getY(i) - y0) / (y1 - y0)); let k = kBot + (1 - kBot) * t; const ny = nr ? nr.getY(i) : 0;
    k *= ny < 0 ? 1 + ny * 0.38 : 0.95 + 0.05 * ny;
    a[i * 3] *= k; a[i * 3 + 1] *= k; a[i * 3 + 2] *= k;
  }
  return g;
}
const triCount = parts => parts.reduce((s, p) => s + (p.geo.index ? p.geo.index.count : p.geo.attributes.position.count) / 3, 0);

// A body described by stacked superellipse plan sections: keys {y, z0, z1, w}. Angle a: 0 = +X (left), PI/2 = front (+Z).
// Lets windows, lamps and trim be laid exactly onto the surface.
class Shell {
  constructor(keys, n = 5) { this.k = keys.slice().sort((a, b) => a.y - b.y); this.n = n; this.y0 = this.k[0].y; this.y1 = this.k[this.k.length - 1].y; }
  at(y) {
    const k = this.k; if (y <= k[0].y) return k[0]; if (y >= k[k.length - 1].y) return k[k.length - 1];
    for (let i = 0; i < k.length - 1; i++) if (y <= k[i + 1].y) { const t = (y - k[i].y) / (k[i + 1].y - k[i].y); return { y, z0: lerp(k[i].z0, k[i + 1].z0, t), z1: lerp(k[i].z1, k[i + 1].z1, t), w: lerp(k[i].w, k[i + 1].w, t) }; }
    return k[k.length - 1];
  }
  raw(y, a) { const s = this.at(y), e = 2 / this.n; return [s.w * sp(Math.cos(a), e), y, (s.z0 + s.z1) / 2 + (s.z1 - s.z0) / 2 * sp(Math.sin(a), e)]; }
  normal(y, a) {
    const da = 0.012, ya = Math.min(this.y1, y + 0.004), yb = Math.max(this.y0, y - 0.004);
    const p1 = this.raw(y, a + da), p0 = this.raw(y, a - da), q1 = this.raw(ya, a), q0 = this.raw(yb, a);
    const tx = p1[0] - p0[0], ty = p1[1] - p0[1], tz = p1[2] - p0[2], ux = q1[0] - q0[0], uy = q1[1] - q0[1], uz = q1[2] - q0[2];
    let nx = uy * tz - uz * ty, ny = uz * tx - ux * tz, nz = ux * ty - uy * tx; const l = Math.hypot(nx, ny, nz) || 1; return [nx / l, ny / l, nz / l];
  }
  pt(y, a, off = 0) { const p = this.raw(y, a); if (off) { const q = this.normal(y, a); p[0] += q[0] * off; p[1] += q[1] * off; p[2] += q[2] * off; } return p; }
  // angle on the left (+1) or right (-1) flank where the surface reaches the given z
  aSide(y, z, side = 1) { const s = this.at(y); const t = clamp((z - (s.z0 + s.z1) / 2) / ((s.z1 - s.z0) / 2), -1, 1); const a = Math.asin(sp(t, this.n / 2)); return side > 0 ? a : Math.PI - a; }
  // angle on the front (+1) or rear (-1) arc where the surface reaches the given x
  aArc(y, x, front = 1) { const s = this.at(y); const a = Math.acos(sp(clamp(x / s.w, -1, 1), this.n / 2)); return front > 0 ? a : -a; }
  sideX(z, s, y0, y1) { let m = 0; for (let i = 0; i <= 6; i++) { const y = lerp(y0, y1, i / 6); m = Math.max(m, Math.abs(this.raw(y, this.aSide(y, z, s))[0])); } return m; }
  skin(ys, seg = 28, o) { const e = 2 / this.n; return skin(ys.map(y => { const r = []; for (let i = 0; i < seg; i++) r.push(this.raw(y, -Math.PI / 2 + (i / seg) * TAU)); return r; }), o); }
  // Conforming patch between rows ys, from angle a0(y) to a1(y), K columns, pushed out by `off`. flip: face inwards.
  patch(ys, a0, a1, K = 4, off = 0, flip = false) {
    const f0 = typeof a0 === 'function' ? a0 : () => a0, f1 = typeof a1 === 'function' ? a1 : () => a1;
    // rows must include the shell's own key heights, otherwise the patch would cut across its creases
    ys = ys.concat(this.k.map(k => k.y).filter(y => y > ys[0] + 1e-4 && y < ys[ys.length - 1] - 1e-4)).sort((a, b) => a - b).filter((y, i, arr) => i === 0 || y - arr[i - 1] > 1e-4);
    const pos = [], uv = [], idx = []; const rows = ys.length;
    for (let j = 0; j < rows; j++) for (let i = 0; i <= K; i++) { const a = lerp(f0(ys[j]), f1(ys[j]), i / K); const p = this.pt(ys[j], a, off); pos.push(p[0], p[1], p[2]); uv.push(i / K, j / (rows - 1)); }
    // decide winding from the surface normal
    const A = [pos[0], pos[1], pos[2]], B = [pos[3], pos[4], pos[5]], C = [pos[(K + 1) * 3], pos[(K + 1) * 3 + 1], pos[(K + 1) * 3 + 2]];
    const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const fn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const sn = this.normal(ys[0], lerp(f0(ys[0]), f1(ys[0]), 0.5 / K));
    let ccw = fn[0] * sn[0] + fn[1] * sn[1] + fn[2] * sn[2] > 0; if (flip) ccw = !ccw;
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < K; i++) { const a = j * (K + 1) + i, b = a + 1, c = a + K + 1, d = c + 1; if (ccw) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  }
}

// Wheel with its axle on X, centred on the origin. Returns parts.
function wheelParts(mat, { R, width, rimR, rimColor = SILVER, seg = 18, rimSeg = 10, hub = 0.03 }) {
  const parts = []; const hw = width / 2, hr = (R - rimR) / 2 + 0.004, Rc = R - hr; const pts = []; const N = 4, e = 2 / 2.8;
  for (let i = 0; i <= N; i++) { const a = -Math.PI * 0.86 + (i / N) * Math.PI * 1.72; pts.push(new THREE.Vector2(Rc + hr * sp(Math.cos(a), e), hw * sp(Math.sin(a), e))); }
  const tyre = orient(new THREE.LatheGeometry(pts, seg), true).rotateZ(Math.PI / 2);
  parts.push({ mat: mat.rubber, geo: tyre, color: 0x1d1e20 });
  const rw = hw * 0.62, rr = rimR * 1.0;
  const rp = [[0.0005, hub], [rr * 0.34, hub], [rr * 0.84, hub * 0.3], [rr, rw], [rr, -rw], [rr * 0.84, -hub * 0.3], [rr * 0.34, -hub], [0.0005, -hub]].map(p => new THREE.Vector2(p[0], p[1]));
  const rim = orient(new THREE.LatheGeometry(rp, rimSeg), true).rotateZ(Math.PI / 2);
  parts.push({ mat: mat.metal, geo: rim, color: rimColor });
  return parts;
}

// ---- factory ------------------------------------------------------------------------------------------------------
export const SCOOTER_COLORS = [0xe9e7e0, 0x1b1d21, 0xb9bdc2, 0xb2281f, 0x2c5e9e, 0x9fd0c0, 0xf0d87a, 0xe6a4a8, 0x35506a, 0x7d8a5a, 0xd96e2e, 0x6c4a8a];

export function createVehicles(mat, atlas) {
  const prng = new RNG(4242);
  const LET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  // -- licence plates (a small shared pool) --
  const plates = { moto: [], car: [], taxi: [], truck: [] };
  const mkPlate = kind => {
    const text = [0, 1, 2].map(() => LET[prng.int(0, LET.length - 1)]).join('') + '-' + String(prng.int(0, 9999)).padStart(4, '0');
    const [wm, hm] = kind === 'moto' ? [0.26, 0.15] : [0.38, 0.16];
    const fg = kind === 'taxi' ? '#b8241a' : kind === 'truck' ? '#1a6f44' : '#151515';
    const r = atlas.add(wm * 500, hm * 500, (ctx, w, h) => {
      ctx.fillStyle = '#efefe8'; ctx.fillRect(0, 0, w, h);
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(120,128,130,0.28)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = fg; ctx.lineWidth = Math.max(2, h * 0.045); ctx.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
      ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 ${h * 0.54}px ${FONT.sans}`; ctx.fillText(text, w / 2, h * 0.54, w * 0.84);
      ctx.fillStyle = 'rgba(90,96,98,0.8)'; for (const x of [0.22, 0.78]) { ctx.beginPath(); ctx.arc(w * x, h * 0.15, h * 0.035, 0, 7); ctx.fill(); }
    }, text);
    return { r, w: wm, h: hm };
  };
  for (let i = 0; i < 8; i++) plates.moto.push(mkPlate('moto'));
  for (let i = 0; i < 3; i++) plates.car.push(mkPlate('car'));
  for (let i = 0; i < 2; i++) plates.taxi.push(mkPlate('taxi'));
  for (let i = 0; i < 2; i++) plates.truck.push(mkPlate('truck'));
  const plateQuad = (kind, seed) => { const p = plates[kind][Math.abs(seed | 0) % plates[kind].length]; return { mat: atlas.matte(p.r), geo: atlas.quad(p.r, p.w, p.h) }; };
  const taxiLamp = atlas.add(300, 110, (ctx, w, h) => {
    ctx.fillStyle = '#f6d23c'; ctx.fillRect(0, 0, w, h); const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.1, w / 2, h / 2, w * 0.6); g.addColorStop(0, 'rgba(255,255,230,0.6)'); g.addColorStop(1, 'rgba(200,120,0,0.25)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b31d14'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 ${h * 0.6}px ${FONT.sans}`; ctx.fillText('計程車', w / 2, h * 0.54, w * 0.86);
  }, '計程車');
  const letterCache = new Map();
  const lettering = text => {
    if (!letterCache.has(text)) letterCache.set(text, atlas.add(520, 130, (ctx, w, h) => {
      ctx.fillStyle = '#eef0ee'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#1f4f8e'; ctx.lineWidth = h * 0.05; ctx.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
      ctx.fillStyle = '#1f4f8e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 ${h * 0.56}px ${FONT.sans}`; ctx.fillText(text, w / 2, h * 0.54, w * 0.86);
      ctx.fillStyle = 'rgba(60,70,70,0.12)'; ctx.fillRect(0, h * 0.8, w, h * 0.2);
    }, text));
    return letterCache.get(text);
  };

  // ================================================================================================================
  // SCOOTER
  // opts: color, accent, seatColor, style 'classic'|'sport'|'delivery', stand 'side'|'center'|'none', steer (rad, + = left),
  //       helmet false|'seat'|'mirror', helmetColor, raincover false|true|hex, basket, boxColor, lightsOn, seed
  // ================================================================================================================
  function scooterParts(o = {}) {
    const style = o.style || 'classic'; const sport = style === 'sport', delivery = style === 'delivery';
    const seed = o.seed ?? 1; const rng = new RNG(seed * 7 + 3);
    const R = sport ? 0.24 : 0.225, tw = sport ? 0.118 : 0.11, rimR = sport ? 0.15 : 0.13; const zf = 0.64, zr = -0.64;
    const body = toColor(o.color ?? 0x2c5e9e); const accent = toColor(o.accent ?? (sport ? 0x1a1c1f : 0xe6e0d2)); const seatCol = toColor(o.seatColor ?? 0x1e1e20);
    const stand = o.stand || 'side'; const on = !!o.lightsOn;
    const main = [], front = [], wf = [], wr = [];
    const add = (list, m, geo, color, shade = true) => { if (shade) shadeGeo(geo); list.push({ mat: m, geo, color }); return geo; };
    const nb = sport ? 3.3 : 2.7;

    // -- rear body (under-seat + tail) --
    const rb = sport ? [
      { z: -0.012, y: 0.468, w: 0.07, up: 0.085, dn: 0.085 }, { z: -0.03, y: 0.47, w: 0.125, up: 0.145, dn: 0.14 }, { z: -0.075, y: 0.474, w: 0.158, up: 0.178, dn: 0.168 }, { z: -0.17, y: 0.485, w: 0.176, up: 0.195, dn: 0.175 },
      { z: -0.36, y: 0.51, w: 0.186, up: 0.19, dn: 0.165 }, { z: -0.56, y: 0.56, w: 0.176, up: 0.155, dn: 0.14 }, { z: -0.74, y: 0.64, w: 0.14, up: 0.105, dn: 0.10 },
      { z: -0.90, y: 0.705, w: 0.09, up: 0.06, dn: 0.06 }, { z: -0.985, y: 0.745, w: 0.035, up: 0.02, dn: 0.022 },
    ] : [
      { z: -0.012, y: 0.468, w: 0.07, up: 0.085, dn: 0.085 }, { z: -0.03, y: 0.47, w: 0.125, up: 0.145, dn: 0.14 }, { z: -0.075, y: 0.474, w: 0.16, up: 0.178, dn: 0.168 }, { z: -0.17, y: 0.485, w: 0.18, up: 0.195, dn: 0.175 },
      { z: -0.35, y: 0.50, w: 0.19, up: 0.195, dn: 0.165 }, { z: -0.55, y: 0.54, w: 0.184, up: 0.165, dn: 0.14 }, { z: -0.73, y: 0.595, w: 0.158, up: 0.122, dn: 0.10 },
      { z: -0.87, y: 0.64, w: 0.112, up: 0.085, dn: 0.07 }, { z: -0.94, y: 0.66, w: 0.045, up: 0.035, dn: 0.03 },
    ];
    add(main, mat.paint, sweepZ(rb, nb, 12), body);
    const tail = rb[rb.length - 1];

    // -- seat --
    const st = sport ? [
      { z: -0.02, y: 0.70, w: 0.06, up: 0.025, dn: 0.03 }, { z: -0.07, y: 0.708, w: 0.125, up: 0.05, dn: 0.045 }, { z: -0.21, y: 0.712, w: 0.165, up: 0.052, dn: 0.05 },
      { z: -0.36, y: 0.716, w: 0.172, up: 0.05, dn: 0.05 }, { z: -0.44, y: 0.745, w: 0.165, up: 0.066, dn: 0.05 }, { z: -0.60, y: 0.775, w: 0.14, up: 0.062, dn: 0.05 },
      { z: -0.73, y: 0.80, w: 0.10, up: 0.045, dn: 0.04 }, { z: -0.79, y: 0.805, w: 0.045, up: 0.02, dn: 0.02 },
    ] : [
      { z: -0.02, y: 0.70, w: 0.06, up: 0.025, dn: 0.03 }, { z: -0.07, y: 0.708, w: 0.128, up: 0.05, dn: 0.045 }, { z: -0.21, y: 0.714, w: 0.168, up: 0.052, dn: 0.05 },
      { z: -0.36, y: 0.718, w: 0.176, up: 0.05, dn: 0.05 }, { z: -0.45, y: 0.735, w: 0.172, up: 0.06, dn: 0.05 }, { z: -0.60, y: 0.745, w: 0.15, up: 0.06, dn: 0.05 },
      { z: -0.72, y: 0.75, w: 0.112, up: 0.045, dn: 0.04 }, { z: -0.775, y: 0.75, w: 0.05, up: 0.02, dn: 0.02 },
    ];
    add(main, mat.plastic, sweepZ(st, 3.0, 12), seatCol, false);
    const seatTop = st[3].y + st[3].up;

    // -- floorboard, mat, belly --
    add(main, mat.paint, sweepZ([
      { z: 0.40, y: 0.30, w: 0.13, up: 0.04, dn: 0.06 }, { z: 0.32, y: 0.258, w: 0.19, up: 0.062, dn: 0.085 }, { z: 0.0, y: 0.252, w: 0.197, up: 0.064, dn: 0.085 },
      { z: -0.12, y: 0.255, w: 0.19, up: 0.064, dn: 0.085 }, { z: -0.22, y: 0.27, w: 0.16, up: 0.06, dn: 0.08 },
    ], 4.6, 12), body);
    add(main, mat.rubber, at(box(0.30, 0.012, 0.33), 0, 0.321, 0.11), 0x26282a);
    for (let i = 0; i < 4; i++) add(main, mat.rubber, at(box(0.25, 0.006, 0.012), 0, 0.33, 0.0 + i * 0.07), 0x3a3d40);
    add(main, mat.plastic, sweepZ([
      { z: 0.36, y: 0.215, w: 0.10, up: 0.03, dn: 0.03 }, { z: 0.28, y: 0.20, w: 0.165, up: 0.04, dn: 0.052 }, { z: -0.15, y: 0.195, w: 0.17, up: 0.04, dn: 0.055 },
      { z: -0.42, y: 0.21, w: 0.13, up: 0.04, dn: 0.05 }, { z: -0.5, y: 0.22, w: 0.06, up: 0.02, dn: 0.02 },
    ], 4, 10), BLACK);

    // -- front apron (leg shield) --
    const ap = new Shell(sport ? [
      { y: 0.29, z0: 0.215, z1: 0.36, w: 0.175 }, { y: 0.42, z0: 0.265, z1: 0.445, w: 0.20 }, { y: 0.55, z0: 0.30, z1: 0.505, w: 0.208 }, { y: 0.67, z0: 0.305, z1: 0.515, w: 0.19 },
      { y: 0.78, z0: 0.295, z1: 0.47, w: 0.15 }, { y: 0.87, z0: 0.285, z1: 0.415, w: 0.105 }, { y: 0.915, z0: 0.30, z1: 0.37, w: 0.05 },
    ] : [
      { y: 0.29, z0: 0.215, z1: 0.36, w: 0.178 }, { y: 0.42, z0: 0.268, z1: 0.44, w: 0.205 }, { y: 0.55, z0: 0.305, z1: 0.50, w: 0.216 }, { y: 0.68, z0: 0.31, z1: 0.495, w: 0.20 },
      { y: 0.79, z0: 0.298, z1: 0.455, w: 0.158 }, { y: 0.88, z0: 0.285, z1: 0.405, w: 0.105 }, { y: 0.92, z0: 0.30, z1: 0.365, w: 0.05 },
    ], sport ? 3.2 : 2.5);
    add(main, mat.paint, ap.skin(ap.k.map(k => k.y), 14), body);
    const fz = y => ap.raw(y, Math.PI / 2)[2];
    if (sport) {
      // dark nose panel with a wide headlight
      const prof = (pts) => (y) => { for (let i = 0; i < pts.length - 1; i++) if (y <= pts[i + 1][0]) { const t = (y - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return lerp(pts[i][1], pts[i + 1][1], clamp(t)); } return pts[pts.length - 1][1]; };
      const mf = prof([[0.585, 0.16], [0.625, 0.52], [0.70, 0.78], [0.775, 0.78], [0.805, 0.6]]); const W = y => ap.at(y).w;
      add(main, mat.plastic, ap.patch([0.585, 0.625, 0.66, 0.70, 0.74, 0.775, 0.805], y => ap.aArc(y, mf(y) * W(y)), y => ap.aArc(y, -mf(y) * W(y)), 8, 0.004), BLACK);
      for (const s of [1, -1]) {   // two slanted "eyes" and slim indicators above them
        add(main, on ? mat.glow : mat.paint, ap.patch([0.632, 0.69, 0.738], y => ap.aArc(y, s * W(y) * (0.05 + (y - 0.632) * 1.2)), y => ap.aArc(y, s * W(y) * (0.30 + (y - 0.632) * 3.5)), 3, 0.008), on ? HEAD_ON : LENS, !on);
        add(main, on ? mat.glow : mat.paint, ap.patch([0.756, 0.784], y => ap.aArc(y, s * W(y) * 0.42), y => ap.aArc(y, s * W(y) * (0.66 + (y - 0.756) * 1.5)), 2, 0.008), on ? AMBER_ON : AMBER, !on);
      }
    } else {
      // contrasting centre "tie" strip and round indicator pods
      add(main, mat.paint, ap.patch([0.40, 0.50, 0.60, 0.70, 0.79, 0.86], y => ap.aArc(y, 0.036 + (0.86 - y) * 0.02), y => ap.aArc(y, -0.036 - (0.86 - y) * 0.02), 2, 0.006), accent);
      for (const s of [1, -1]) {
        const a = ap.aArc(0.66, s * 0.135); const p = ap.pt(0.66, a, 0.004);
        add(main, mat.metal, at(ellipsoid(0.04, 0.03, 0.022), p[0], p[1], p[2], s * 0.5), SILVER);
        add(main, on ? mat.glow : mat.paint, at(ellipsoid(0.032, 0.023, 0.022), p[0] + s * 0.003, p[1], p[2] + 0.008, s * 0.5), on ? AMBER_ON : AMBER, !on);
      }
    }
    // inner pocket + hook on the rider side
    add(main, mat.plastic, ap.patch([0.50, 0.57, 0.64], y => ap.aArc(y, -0.10, -1), y => ap.aArc(y, 0.10, -1), 3, 0.004), 0x2a2d31);

    // -- front end (steers) --
    for (const s of [1, -1]) add(front, mat.metal, tube([[s * 0.074, R, zf], [s * 0.074, R + 0.2, zf - 0.088]], 0.018, 6, 1), DGRAY);
    add(front, mat.plastic, tube([[0, R + 0.215, zf - 0.09], [0, 0.63, zf - 0.185]], 0.032, 7, 1), BLACK);
    add(front, mat.paint, sweepArc(R, zf, R + (sport ? 0.03 : 0.034), sport ? 0.55 : 0.36, sport ? 2.55 : 2.84, 8, sport ? 0.074 : 0.085, 0.02, sport ? 0.045 : 0.062, 3.4, 8), body);
    // handlebar pod
    const cy = 0.975, cz = 0.315; const pod = [];
    const px = sport ? [-0.19, -0.17, -0.11, -0.05, 0, 0.05, 0.11, 0.17, 0.19] : [-0.205, -0.19, -0.13, -0.06, 0, 0.06, 0.13, 0.19, 0.205];
    const pd = sport ? [0.012, 0.035, 0.06, 0.08, 0.085, 0.08, 0.06, 0.035, 0.012] : [0.014, 0.04, 0.076, 0.10, 0.108, 0.10, 0.076, 0.04, 0.014];
    const ph = sport ? [0.01, 0.03, 0.046, 0.06, 0.064, 0.06, 0.046, 0.03, 0.01] : [0.012, 0.034, 0.058, 0.074, 0.08, 0.074, 0.058, 0.034, 0.012];
    px.forEach((x, i) => pod.push({ x, y: cy, z: cz + 0.02 * (1 - (x / 0.2) ** 2), d: pd[i], up: ph[i], dn: ph[i] * 0.9 }));
    add(front, mat.paint, sweepX(pod, sport ? 3.0 : 2.3, 10), body);
    add(front, mat.plastic, at(ellipsoid(0.075, 0.012, 0.05, 8, 4), 0, cy + (sport ? 0.062 : 0.076), cz - 0.02, 0, -0.25), 0x101214, false);   // speedometer glass
    if (!sport) {
      const hz = cz + 0.02 + 0.092;
      add(front, mat.chrome, at(cyl(0.079, 0.079, 0.03, 12).rotateX(Math.PI / 2), 0, cy, hz), 0xdddddd, false);
      add(front, on ? mat.glow : mat.paint, at(new THREE.SphereGeometry(0.07, 10, 3, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.42), 0, cy, hz + 0.014), on ? HEAD_ON : LENS, false);
    }
    add(front, mat.metal, tube([[-0.30, cy - 0.005, cz - 0.045], [-0.2, cy, cz - 0.02], [0.2, cy, cz - 0.02], [0.30, cy - 0.005, cz - 0.045]], 0.012, 5, 6), DGRAY);
    for (const s of [1, -1]) {
      add(front, mat.rubber, at(cyl(0.02, 0.02, 0.115, 8).rotateZ(Math.PI / 2), s * 0.285, cy - 0.004, cz - 0.043), 0x1a1b1d, false);
      add(front, mat.metal, at(box(0.03, 0.03, 0.035), s * 0.215, cy, cz - 0.01), BLACK);
      add(front, mat.metal, bar([s * 0.215, cy, cz + 0.008], [s * 0.335, cy - 0.006, cz + 0.004], 0.012, 0.008), SILVER, false);
      // mirror
      add(front, mat.metal, tube([[s * 0.185, cy + 0.04, cz - 0.005], [s * 0.25, cy + 0.15, cz - 0.02], [s * 0.285, cy + 0.185, cz - 0.03]], 0.0075, 5, 3), BLACK, false);
      add(front, mat.plastic, at(ellipsoid(0.064, 0.044, 0.02, 8, 4), s * 0.30, cy + 0.20, cz - 0.03, s * -0.15), sport ? BLACK : body, false);
      add(front, mat.chrome, at(new THREE.CircleGeometry(1, 10).scale(0.054, 0.035, 1).rotateY(Math.PI), s * 0.30, cy + 0.20, cz - 0.052, s * -0.15), 0xcfd6da, false);
    }
    // front wheel + brake disc
    for (const p of wheelParts(mat, { R, width: tw, rimR, rimColor: sport ? 0x53575c : SILVER })) wf.push(p);
    wf.push({ mat: mat.steel, geo: at(cyl(rimR * 0.78, rimR * 0.78, 0.005, 12).rotateZ(Math.PI / 2), -0.052, 0, 0), color: 0xc8ccd0 });

    // -- drivetrain (left: CVT case + air box, right: exhaust) --
    add(main, mat.metal, sweepZ([
      { x: 0.118, z: -0.07, y: 0.265, w: 0.02, up: 0.03 }, { x: 0.12, z: -0.13, y: 0.262, w: 0.046, up: 0.072 }, { x: 0.122, z: -0.40, y: 0.25, w: 0.052, up: 0.082 },
      { x: 0.122, z: zr, y: R, w: 0.052, up: 0.075 }, { x: 0.12, z: zr - 0.085, y: R, w: 0.02, up: 0.03 },
    ], 3.2, 8), 0x565a60);
    add(main, mat.plastic, sweepZ([{ x: 0.135, z: -0.27, y: 0.37, w: 0.015, up: 0.02 }, { x: 0.135, z: -0.31, y: 0.372, w: 0.042, up: 0.046 }, { x: 0.137, z: -0.56, y: 0.37, w: 0.042, up: 0.044 }, { x: 0.135, z: -0.60, y: 0.37, w: 0.015, up: 0.02 }], 3.5, 8), BLACK);
    add(main, mat.steel, sweepZ([
      { x: -0.165, z: -0.27, y: 0.245, w: 0.018, up: 0.018 }, { x: -0.168, z: -0.36, y: 0.262, w: 0.05, up: 0.05 }, { x: -0.172, z: -0.80, y: 0.325, w: 0.056, up: 0.056 },
      { x: -0.172, z: -0.86, y: 0.334, w: 0.034, up: 0.034 },
    ], 2, 10), 0xaeb2b6);
    add(main, mat.plastic, at(box(0.01, 0.075, 0.30), -0.23, 0.297, -0.585, 0, 0.142), BLACK);
    add(main, mat.metal, tube([[0.118, 0.27, -0.60], [0.14, 0.56, -0.5]], 0.021, 6, 1), sport ? 0xb02a22 : 0xc2c5c8);
    // rear inner fender, plate hanger
    add(main, mat.plastic, sweepArc(R, zr, R + 0.03, 0.7, 3.0, 7, 0.07, 0.016, 0.03, 3.2, 6), BLACK);
    const pz = tail.z - 0.01, py = tail.y - 0.21;
    add(main, mat.plastic, at(box(0.20, 0.26, 0.014), 0, py + 0.045, pz + 0.035, 0, 0.32), BLACK);
    { const p = plateQuad('moto', seed); p.geo.applyMatrix4(M(0, py, pz - 0.006, Math.PI, -0.32)); main.push(p); }
    add(main, mat.paint, at(box(0.07, 0.022, 0.008), 0, py - 0.098, pz - 0.034, 0, 0.32), REDLENS, false);
    // tail light + indicators
    add(main, on ? mat.glow : mat.paint, at(ellipsoid(sport ? 0.06 : 0.075, 0.036, 0.034, 8, 4), 0, tail.y - 0.004, tail.z - 0.002), on ? TAIL_ON : REDLENS, !on);
    for (const s of [1, -1]) add(main, on ? mat.glow : mat.paint, at(ellipsoid(0.03, 0.024, 0.026), s * (sport ? 0.085 : 0.105), tail.y - 0.022, tail.z + 0.035), on ? AMBER_ON : AMBER, !on);
    // grab rail
    const gy = st[6].y + 0.01, gz = st[7].z;
    add(main, mat.metal, tube([[0.14, gy - 0.035, gz + 0.19], [0.158, gy, gz + 0.02], [0.11, gy + 0.012, gz - 0.11], [0, gy + 0.016, gz - 0.15], [-0.11, gy + 0.012, gz - 0.11], [-0.158, gy, gz + 0.02], [-0.14, gy - 0.035, gz + 0.19]], 0.011, 5, 10), sport ? 0x25272a : SILVER);
    // stands
    if (stand === 'side') {
      add(main, mat.metal, tube([[0.13, 0.19, 0.0], [0.238, -0.034, 0.03]], 0.011, 5, 1), DGRAY, false);
      add(main, mat.metal, at(box(0.055, 0.008, 0.032), 0.243, -0.034, 0.03, 0, 0, 0.16), DGRAY, false);
    } else add(main, mat.metal, tube([[0.13, 0.19, 0.0], [0.15, 0.165, -0.22]], 0.011, 5, 1), DGRAY, false);
    for (const s of [1, -1]) {
      if (stand === 'center') add(main, mat.metal, tube([[s * 0.11, 0.17, -0.28], [s * 0.155, 0.008, -0.36]], 0.012, 5, 1), DGRAY, false);
      else add(main, mat.metal, tube([[s * 0.11, 0.17, -0.28], [s * 0.13, 0.135, -0.47]], 0.012, 5, 1), DGRAY, false);
    }
    // rear wheel
    for (const p of wheelParts(mat, { R, width: tw, rimR, rimColor: sport ? 0x53575c : SILVER })) wr.push(p);

    // -- options --
    const helmetParts = (hc) => {
      const hp = [];
      hp.push({ mat: mat.paint, geo: new THREE.SphereGeometry(0.135, 10, 5, 0, TAU, 0, Math.PI * 0.63).scale(0.95, 1, 1.07), color: hc });
      hp.push({ mat: mat.matte, geo: new THREE.CircleGeometry(0.122, 10).scale(0.95, 1.07, 1).rotateX(Math.PI / 2).translate(0, -0.052, 0), color: 0x202224 });
      hp.push({ mat: mat.plastic, geo: at(box(0.17, 0.012, 0.075), 0, -0.035, 0.145, 0, 0.25), color: 0x1a1c1e });
      hp.push({ mat: mat.rubber, geo: cyl(0.13, 0.125, 0.016, 10, 0, true).scale(0.95, 1, 1.07).translate(0, -0.046, 0), color: 0x1a1c1e });
      return hp;
    };
    if (o.helmet) {
      const hc = toColor(o.helmetColor ?? rng.pick([0xe8e6e0, 0x1c1e22, 0xc23a2e, 0xf0c63c, 0x4a7fb5, 0xe7a0b0]));
      const onMirror = o.helmet === 'mirror';
      const m4 = onMirror ? M(0.30, cy + 0.155, cz - 0.03, 0.4, 0.15, -0.55) : M(0.01, seatTop + 0.062, -0.24, rng.range(-0.6, 0.6), 0.06, 0);
      for (const p of helmetParts(hc)) { p.geo.applyMatrix4(m4); (onMirror ? front : main).push(p); }
    }
    if (o.raincover) {
      const rc = toColor(o.raincover === true ? rng.pick([0xe9c530, 0x3f7fc0, 0xe58aa0, 0x8fa0a8]) : o.raincover);
      const keys = [-0.0, -0.06, -0.22, -0.42, -0.62, -0.76, -0.82]; const rr = [];
      keys.forEach((z, i) => {
        const e = i === 0 || i === keys.length - 1 ? 0.45 : 1; const r = ring([0, 0.725 + (i > 2 ? 0.02 : 0), z], [1, 0, 0], [0, 1, 0], 0.215 * e, 0.075 * e, (0.17 + rng.range(-0.03, 0.05)) * e, 3, 10);
        for (const p of r) { p[0] += rng.range(-0.012, 0.012); p[1] += rng.range(-0.012, 0.012); } rr.push(r);
      });
      add(main, mat.plastic, skin(rr), rc);
    }
    if (o.basket) {
      const bz = fz(0.66) + 0.115, by = 0.60, w = 0.14, d = 0.095, h = 0.17, t = 0.012; const sq = (y, ww, dd) => ring([0, y, bz], [1, 0, 0], [0, 0, 1], ww, dd, dd, 7, 12);
      add(main, mat.metal, skin([sq(by, w * 0.9, d * 0.9), sq(by + h, w, d), sq(by + h, w - t, d - t), sq(by + 0.015, w * 0.9 - t, d * 0.9 - t)]), 0x4a4e52);
      for (const s of [1, -1]) add(main, mat.metal, bar([s * 0.1, by + 0.04, bz - d], [s * 0.1, by + 0.02, fz(0.6) - 0.02], 0.012, 0.012), DGRAY);
    }
    if (delivery) {
      const bc = toColor(o.boxColor ?? 0x24272a); const bz = st[6].z - 0.215, by = st[6].y + 0.07;
      const bx = new Shell([{ y: by, z0: bz - 0.17, z1: bz + 0.17, w: 0.175 }, { y: by + 0.03, z0: bz - 0.185, z1: bz + 0.185, w: 0.195 }, { y: by + 0.23, z0: bz - 0.19, z1: bz + 0.19, w: 0.20 }, { y: by + 0.242, z0: bz - 0.194, z1: bz + 0.194, w: 0.204 }, { y: by + 0.30, z0: bz - 0.18, z1: bz + 0.18, w: 0.19 }, { y: by + 0.325, z0: bz - 0.12, z1: bz + 0.12, w: 0.13 }], 6);
      add(main, mat.plastic, bx.skin(bx.k.map(k => k.y), 16), bc);
      add(main, mat.paint, bx.patch([by + 0.10, by + 0.16], y => bx.aArc(y, 0.12, -1), y => bx.aArc(y, -0.12, -1), 2, 0.003), REDLENS, false);
      add(main, mat.metal, at(box(0.26, 0.016, 0.34), 0, by - 0.008, bz + 0.04), DGRAY);
      for (const s of [1, -1]) add(main, mat.metal, bar([s * 0.1, by - 0.01, bz - 0.1], [s * 0.09, by - 0.13, bz + 0.12], 0.014, 0.014), DGRAY);
      // phone holder on the bar
      add(front, mat.plastic, at(box(0.075, 0.14, 0.012), -0.09, cy + 0.15, cz - 0.03, 0, -0.35), 0x101214, false);
      add(front, mat.metal, tube([[-0.09, cy + 0.05, cz - 0.01], [-0.09, cy + 0.12, cz - 0.02]], 0.006, 4, 1), BLACK, false);
    }

    // steering: turn the whole front end about the raked steering axis
    const steer = o.steer || 0;
    const axis = V(0, R - 0.9, zf - 0.335 + 0.04).normalize().negate();   // from axle up to the head stock
    const head = V(0, 0.9, 0.335);
    const sm = new THREE.Matrix4().makeTranslation(head.x, head.y, head.z).multiply(new THREE.Matrix4().makeRotationAxis(axis, steer)).multiply(new THREE.Matrix4().makeTranslation(-head.x, -head.y, -head.z));
    return { main, front, wf, wr, R, zf, zr, steerMatrix: sm, steer, seatTop, grips: [V(0.285, cy, cz - 0.043), V(-0.285, cy, cz - 0.043)], lights: { head: sport ? V(0, 0.675, fz(0.675) + 0.02) : V(0, cy, cz + 0.13), tail: V(0, tail.y, tail.z - 0.03) } };
  }

  function scooterFlat(o) {
    const s = scooterParts(o); const out = [];
    for (const p of s.main) out.push(p);
    for (const p of s.front) { if (s.steer) p.geo.applyMatrix4(s.steerMatrix); out.push(p); }
    for (const p of s.wf) { p.geo.applyMatrix4(M(0, s.R, s.zf)); if (s.steer) p.geo.applyMatrix4(s.steerMatrix); out.push(p); }
    for (const p of s.wr) { p.geo.applyMatrix4(M(0, s.R, s.zr)); out.push(p); }
    return out;
  }
  const withLean = (matrix, o) => {
    const lean = o.lean ?? 0; const m = matrix ? matrix.clone() : new THREE.Matrix4();
    return lean ? m.multiply(M(0, 0, 0, 0, 0, -lean)) : m;
  };
  const expand = o => (o && o.parked ? { stand: 'side', steer: 0.42, lean: 0.165, ...o } : (o || {}));
  function addScooter(batcher, matrix, opts) {
    const o = expand(opts); const m = withLean(matrix, o); const parts = scooterFlat(o);
    for (const p of parts) batcher.add(p.mat, p.geo, m, p.color);
    return triCount(parts);
  }
  function makeScooter(opts) {
    const o = { stand: 'none', ...expand(opts) }; const s = scooterParts(o);
    const group = new THREE.Group(); group.name = 'scooter';
    const bodyParts = s.main.concat(s.front.map(p => { if (s.steer) p.geo.applyMatrix4(s.steerMatrix); return p; }));
    const body = partsToGroup(bodyParts); body.name = 'body'; group.add(body);
    const wf = partsToGroup(s.wf); wf.position.set(0, s.R, s.zf); wf.name = 'wheelF'; group.add(wf);
    const wr = partsToGroup(s.wr); wr.position.set(0, s.R, s.zr); wr.name = 'wheelR'; group.add(wr);
    group.userData = { wheels: [wf, wr], wheelRadius: s.R, seat: V(0, s.seatTop + 0.02, -0.24), pillion: V(0, s.seatTop + 0.05, -0.55), grips: s.grips, footrest: V(0, 0.33, 0.12), lights: s.lights };
    return group;
  }

  // ================================================================================================================
  // CAR (compact five-door) / TAXI
  // opts: color, taxi, lightsOn, seed
  // ================================================================================================================
  function carParts(o = {}) {
    const taxi = !!o.taxi; const seed = o.seed ?? 1; const on = !!o.lightsOn;
    const body = toColor(o.color ?? (taxi ? 0xf0bf14 : 0xb8bfc6)); const dark = new THREE.Color(0x121416), trim = toColor(0x1a1c1f);
    const main = []; const add = (m, geo, color, shade = true) => { if (shade) shadeGeo(geo, 0.1, 1.5, 0.58); main.push({ mat: m, geo, color }); return geo; };
    const R = 0.31, zA = 1.30, zRr = -1.30;
    const sh = new Shell([
      { y: 0.19, z0: -1.98, z1: 1.96, w: 0.76 }, { y: 0.30, z0: -2.08, z1: 2.07, w: 0.835 }, { y: 0.56, z0: -2.10, z1: 2.10, w: 0.852 }, { y: 0.80, z0: -2.085, z1: 2.07, w: 0.852 },
      { y: 0.87, z0: -2.07, z1: 1.95, w: 0.85 }, { y: 1.00, z0: -2.02, z1: 1.24, w: 0.838 }, { y: 1.44, z0: -1.83, z1: 0.40, w: 0.71 }, { y: 1.51, z0: -1.74, z1: 0.26, w: 0.64 }, { y: 1.535, z0: -1.55, z1: 0.06, w: 0.50 },
    ], 5);
    const yb = 1.00, yr = 1.41;
    // lower body
    const lowY = [0.19, 0.30, 0.56, 0.80, 0.87, 1.00];
    add(mat.paint, sh.skin(lowY, 32, { colors: lowY.map((y, i) => (i === 0 ? body.clone().multiplyScalar(0.5) : body)), capEndColor: dark, capStartColor: dark }));
    // roof
    add(mat.paint, sh.skin([yr, 1.44, 1.51, 1.535], 32, { colors: [body, body, body, body], capStartColor: dark, capEndColor: body }));
    // greenhouse tiling: glass and pillars share exact boundaries
    const gy = [yb, 1.14, 1.28, yr];
    const xw = y => sh.at(y).w - 0.085, aWl = y => sh.aArc(y, xw(y), 1);
    const aA = y => sh.aSide(y, sh.raw(y, aWl(y))[2] - 0.12, 1);
    const zB = -0.12, xr = y => sh.at(y).w - 0.08, aR = y => sh.aArc(y, xr(y), -1);   // aR is negative (rear-left)
    const aC = y => sh.aSide(y, sh.raw(y, aR(y))[2] + 0.12, 1);
    const glassC = 0x20303a, mir = f => (y => Math.PI - f(y));
    add(mat.glassTint, sh.patch(gy, aWl, mir(aWl), 8), glassC, false);                         // windshield
    add(mat.glassTint, sh.patch(gy, y => aR(y) - 0, y => -Math.PI - aR(y), 8), glassC, false);   // rear window
    const side = (f0, f1, m, color, K = 3, shade = true) => { add(m, sh.patch(gy, f0, f1, K), color, shade); add(m, sh.patch(gy, mir(f0), mir(f1), K), color, shade); };
    side(aA, aWl, mat.paint, body, 3);                                                   // A pillars
    side(y => sh.aSide(y, zB + 0.04), aA, mat.glassTint, glassC, 4, false);              // front door glass
    side(y => sh.aSide(y, zB - 0.04), y => sh.aSide(y, zB + 0.04), mat.paint, trim, 1);  // B pillars
    side(aC, y => sh.aSide(y, zB - 0.04), mat.glassTint, glassC, 4, false);              // rear door glass
    side(aR, aC, mat.paint, body, 3);                                                    // C pillars
    // interior: seats, wheel
    const seat = (x, z, w, h) => { add(mat.matte, sweepZ([{ x, z: z + 0.09, y: 0.93 + h / 2, w: w * 0.8, up: h / 2 * 0.9 }, { x, z: z + 0.06, y: 0.93 + h / 2, w, up: h / 2 }, { x, z: z - 0.05, y: 0.93 + h / 2, w, up: h / 2 }, { x, z: z - 0.08, y: 0.93 + h / 2, w: w * 0.8, up: h / 2 * 0.9 }], 4, 8), 0x2b2e33, false); };
    seat(0.37, 0.16, 0.2, 0.38); seat(-0.37, 0.16, 0.2, 0.38); seat(0, -0.95, 0.6, 0.32);
    for (const s of [1, -1]) add(mat.matte, at(ellipsoid(0.1, 0.08, 0.045), s * 0.37, 1.33, 0.14), 0x2b2e33, false);
    add(mat.matte, at(new THREE.TorusGeometry(0.16, 0.016, 5, 12), 0.37, 1.07, 0.66, 0, -0.4), 0x1a1c1f, false);
    add(mat.matte, at(box(1.3, 0.09, 0.34), 0, 1.02, 0.9), 0x1e2023, false);
    // lamps, grille, trim
    for (const m of [f => f, mir]) {
      add(on ? mat.glow : mat.paint, sh.patch([0.67, 0.75, 0.845], m(y => 0.52 + (0.845 - y) * 1.5), m(() => 1.14), 4, 0.006), on ? HEAD_ON : LENS, !on);
      add(on ? mat.glow : mat.paint, sh.patch([0.82, 0.91, 0.995], m(() => -1.08), m(y => -0.46 - (y - 0.82) * 0.5), 4, 0.006), on ? TAIL_ON : REDLENS, !on);
      add(mat.matte, sh.patch([0.35, 0.41], m(() => 0.80), m(() => 1.0), 2, 0.005), 0x0e0f11);                                     // fog-lamp recess
      for (const z of [0.98, zB, -1.05]) add(mat.matte, sh.patch([z < 0 && z < zB ? 0.66 : z > 0.5 ? 0.66 : 0.30, 0.8, 0.995], m(y => sh.aSide(y, z - 0.007)), m(y => sh.aSide(y, z + 0.007)), 1, 0.003), 0x0b0c0d, false);
    }
    add(mat.matte, sh.patch([0.36, 0.45, 0.55], y => sh.aArc(y, 0.52), y => sh.aArc(y, -0.52), 6, 0.005), 0x0e0f11);                // lower grille
    add(mat.matte, sh.patch([0.585, 0.60], y => sh.aArc(y, 0.68, -1), y => sh.aArc(y, -0.68, -1) , 6, 0.004), 0x0b0c0d, false);      // hatch seam
    add(mat.matte, sh.patch([0.30, 0.42], y => sh.aArc(y, 0.6, -1), y => sh.aArc(y, -0.6, -1), 6, 0.005), 0x15171a);                 // rear valance
    add(mat.chrome, sh.patch([0.76, 0.79], y => sh.aArc(y, 0.3, -1), y => sh.aArc(y, -0.3, -1), 4, 0.006), 0xd8dde0, false);
    add(mat.matte, sh.patch([0.70, 0.77], y => sh.aArc(y, 0.36), y => sh.aArc(y, -0.36), 4, 0.005), 0x0e0f11);                     // upper slot
    add(mat.chrome, sh.patch([0.715, 0.755], y => sh.aArc(y, 0.07), y => sh.aArc(y, -0.07), 2, 0.009), 0xd8dde0, false);
    for (const s of [1, -1]) {
      for (const z of [zB + 0.14, -0.94]) { const a = sh.aSide(0.92, z, s); const p = sh.pt(0.92, a, 0.012); add(mat.paint, at(box(0.03, 0.028, 0.13), p[0], p[1], p[2]), body); }
      const mp = sh.pt(1.02, sh.aSide(1.02, 0.9, s), 0.085);
      add(mat.paint, at(ellipsoid(0.055, 0.055, 0.09, 8, 5), mp[0], mp[1] + 0.04, mp[2]), body);
      add(mat.paint, bar([mp[0] - s * 0.09, mp[1], mp[2]], [mp[0], mp[1] + 0.02, mp[2]], 0.03, 0.05), trim);
      // wiper
      const w0 = sh.pt(1.02, sh.aArc(1.02, s * 0.08 + 0.02), 0.012), w1 = sh.pt(1.055, sh.aArc(1.055, s * 0.08 + 0.52), 0.012);
      add(mat.matte, bar(w0, w1, 0.014, 0.014), 0x0b0c0d, false);
    }
    { const p = plateQuad(taxi ? 'taxi' : 'car', seed); p.geo.applyMatrix4(M(0, 0.46, sh.raw(0.46, Math.PI / 2)[2] + 0.014)); main.push(p); }
    { const p = plateQuad(taxi ? 'taxi' : 'car', seed); p.geo.applyMatrix4(M(0, 0.66, sh.raw(0.66, -Math.PI / 2)[2] - 0.014, Math.PI)); main.push(p); }
    // wheel arches + wheels
    const wheels = [];
    for (const z of [zA, zRr]) for (const s of [1, -1]) {
      const x = s * sh.sideX(z, s, 0.2, 0.72);
      add(mat.matte, new THREE.RingGeometry(R - 0.03, R + 0.062, 18, 1, -0.2, Math.PI + 0.4).rotateY(s * Math.PI / 2).translate(x + s * 0.004, R + 0.01, z), 0x0b0c0d, false);
      const wp = wheelParts(mat, { R, width: 0.2, rimR: 0.2, seg: 18, rimSeg: 12, hub: 0.05 });
      wheels.push({ parts: wp, pos: V(x + s * (0.014 - 0.1), R, z) });
    }
    if (taxi) {
      const ly = 1.535, lz = -0.36;
      add(mat.plastic, at(box(0.40, 0.02, 0.17), 0, ly + 0.006, lz), 0x1a1c1f);
      add(on ? mat.glow : mat.paint, at(box(0.36, 0.115, 0.13), 0, ly + 0.072, lz), on ? [1.5, 1.1, 0.25] : 0xe9c21c, !on);
      for (const s of [1, -1]) { const g = atlas.quad(taxiLamp, 0.34, 0.105); g.applyMatrix4(M(0, ly + 0.072, lz + s * 0.067, s > 0 ? 0 : Math.PI)); main.push({ mat: on ? atlas.lit(taxiLamp) : atlas.matte(taxiLamp), geo: g }); }
    }
    const hx = 0.62;
    return { main, wheels, lights: { head: [V(hx, 0.76, 2.02), V(-hx, 0.76, 2.02)], tail: [V(hx, 0.91, -2.05), V(-hx, 0.91, -2.05)] }, driver: V(0.37, 0.98, 0.16) };
  }
  const flatten = v => { const out = v.main.slice(); for (const w of v.wheels) for (const p of w.parts) { p.geo.applyMatrix4(M(w.pos.x, w.pos.y, w.pos.z)); out.push(p); } return out; };
  function addCar(batcher, matrix, opts) { const parts = flatten(carParts(opts)); for (const p of parts) batcher.add(p.mat, p.geo, matrix, p.color); return triCount(parts); }
  function makeCar(opts) {
    const v = carParts(opts); const group = new THREE.Group(); group.name = 'car';
    const body = partsToGroup(v.main); body.name = 'body'; group.add(body);
    const ws = v.wheels.map(w => { const g = partsToGroup(w.parts); g.position.copy(w.pos); group.add(g); return g; });
    group.userData = { wheels: ws, wheelRadius: 0.31, lights: v.lights, seat: v.driver };
    return group;
  }

  // ================================================================================================================
  // 小貨車 (little blue pickup)
  // opts: color, cargo 'tarp'|'crates'|'gas'|'empty', lettering '字樣', tarpColor, lightsOn, seed
  // ================================================================================================================
  function truckParts(o = {}) {
    const seed = o.seed ?? 1; const rng = new RNG(seed * 13 + 5); const on = !!o.lightsOn;
    const body = toColor(o.color ?? 0x2a63a8); const dark = new THREE.Color(0x111315), gray = toColor(0x2c2f33);
    const main = []; const add = (m, geo, color, shade = true) => { if (shade) shadeGeo(geo, 0.1, 1.8, 0.58); main.push({ mat: m, geo, color }); return geo; };
    const R = 0.29, zF = 1.2, zRr = -1.18;
    const sh = new Shell([
      { y: 0.36, z0: 0.60, z1: 1.84, w: 0.72 }, { y: 0.46, z0: 0.58, z1: 1.91, w: 0.752 }, { y: 0.62, z0: 0.58, z1: 1.93, w: 0.76 }, { y: 1.08, z0: 0.58, z1: 1.915, w: 0.76 },
      { y: 1.70, z0: 0.58, z1: 1.36, w: 0.70 }, { y: 1.79, z0: 0.60, z1: 1.27, w: 0.655 }, { y: 1.82, z0: 0.68, z1: 1.14, w: 0.55 },
    ], 5.5);
    const yb = 1.08, yr = 1.66;
    const lowY = [0.36, 0.46, 0.62, 1.08];
    add(mat.paint, sh.skin(lowY, 28, { colors: [gray, gray, body, body], capStartColor: dark, capEndColor: dark }));
    add(mat.paint, sh.skin([yr, 1.70, 1.79, 1.82], 28, { colors: [body, body, body, body], capStartColor: dark, capEndColor: body }));
    const gy = [yb, 1.27, 1.46, yr];
    const xw = y => sh.at(y).w - 0.07, aWl = y => sh.aArc(y, xw(y), 1), mir = f => (y => Math.PI - f(y));
    const aA = y => sh.aSide(y, sh.raw(y, aWl(y))[2] - 0.10, 1), aD = y => sh.aSide(y, 0.86, 1);
    const glassC = 0x20303a;
    add(mat.glassTint, sh.patch(gy, aWl, mir(aWl), 8), glassC, false);
    const side = (f0, f1, m, color, K = 3, shade = true) => { add(m, sh.patch(gy, f0, f1, K), color, shade); add(m, sh.patch(gy, mir(f0), mir(f1), K), color, shade); };
    side(aA, aWl, mat.paint, body, 3);
    side(aD, aA, mat.glassTint, glassC, 4, false);
    // cab back wraps from the door glass round the rear: body outside, dark inside, with a small rear window
    const xq = 0.42, aRw = y => sh.aArc(y, xq, -1);
    add(mat.paint, sh.patch(gy, aRw, aD, 6), body); add(mat.paint, sh.patch(gy, mir(aRw), mir(aD), 6), body);
    add(mat.matte, sh.patch(gy, aRw, aD, 6, -0.012, true), 0x1b1d20, false); add(mat.matte, sh.patch(gy, mir(aRw), mir(aD), 6, -0.012, true), 0x1b1d20, false);
    add(mat.glassTint, sh.patch(gy, y => aRw(y), y => -Math.PI - aRw(y), 4), glassC, false);
    // seats + wheel
    for (const s of [1, -1]) {
      add(mat.matte, sweepZ([{ x: s * 0.36, z: 0.86, y: 1.22, w: 0.16, up: 0.24 }, { x: s * 0.36, z: 0.83, y: 1.22, w: 0.2, up: 0.27 }, { x: s * 0.36, z: 0.74, y: 1.22, w: 0.2, up: 0.27 }, { x: s * 0.36, z: 0.71, y: 1.22, w: 0.16, up: 0.24 }], 4, 8), 0x2b2e33, false);
      add(mat.matte, at(ellipsoid(0.09, 0.07, 0.04), s * 0.36, 1.54, 0.78), 0x2b2e33, false);
    }
    add(mat.matte, at(new THREE.TorusGeometry(0.17, 0.016, 5, 12), 0.36, 1.2, 1.42, 0, -0.75), 0x1a1c1f, false);
    add(mat.matte, at(box(1.3, 0.1, 0.28), 0, 1.1, 1.6), 0x1e2023, false);
    // face: lamps, grille, plate
    for (const m of [f => f, mir]) {
      add(on ? mat.glow : mat.paint, sh.patch([0.70, 0.78, 0.86], m(() => 0.80), m(() => 1.17), 3, 0.006), on ? HEAD_ON : LENS, !on);
      add(mat.paint, sh.patch([0.70, 0.78, 0.86], m(() => 0.62), m(() => 0.78), 2, 0.006), AMBER);
      for (const z of [0.86, 1.62]) add(mat.matte, sh.patch([0.50, 0.8, 1.075], m(y => sh.aSide(y, z - 0.007)), m(y => sh.aSide(y, z + 0.007)), 1, 0.003), 0x0b0c0d, false);
    }
    add(mat.matte, sh.patch([0.72, 0.78, 0.84], y => sh.aArc(y, 0.30), y => sh.aArc(y, -0.30), 4, 0.005), 0x0e0f11);
    add(mat.chrome, sh.patch([0.90, 0.935], y => sh.aArc(y, 0.2), y => sh.aArc(y, -0.2), 2, 0.006), 0xd8dde0, false);
    add(mat.matte, sh.patch([0.40, 0.50], y => sh.aArc(y, 0.42), y => sh.aArc(y, -0.42), 4, 0.005), 0x0e0f11);
    { const p = plateQuad('truck', seed); p.geo.applyMatrix4(M(0, 0.56, sh.raw(0.56, Math.PI / 2)[2] + 0.014)); main.push(p); }
    for (const s of [1, -1]) {
      const p = sh.pt(0.98, sh.aSide(0.98, 1.0, s), 0.012); add(mat.matte, at(box(0.03, 0.03, 0.12), p[0], p[1], p[2]), 0x15171a);
      // tall truck mirrors
      const b = sh.pt(1.18, sh.aSide(1.18, 1.52, s), 0.0);
      add(mat.metal, tube([[b[0], 1.12, b[2]], [b[0] + s * 0.16, 1.22, b[2] + 0.05], [b[0] + s * 0.16, 1.48, b[2] + 0.05], [b[0] - s * 0.03, 1.58, b[2] - 0.12]], 0.011, 5, 9), BLACK, false);
      add(mat.plastic, at(box(0.035, 0.21, 0.12), b[0] + s * 0.175, 1.36, b[2] + 0.05, s * 0.3), BLACK);
      add(mat.chrome, at(box(0.004, 0.18, 0.095), b[0] + s * 0.175 - s * 0.006, 1.36, b[2] + 0.03, s * 0.3), 0xcfd6da, false);
      const w0 = sh.pt(1.1, sh.aArc(1.1, s * 0.06 + 0.02), 0.012), w1 = sh.pt(1.13, sh.aArc(1.13, s * 0.06 + 0.46), 0.012);
      add(mat.matte, bar(w0, w1, 0.014, 0.014), 0x0b0c0d, false);
    }
    // chassis
    for (const s of [1, -1]) add(mat.metal, at(box(0.07, 0.12, 2.7), s * 0.33, 0.52, -0.72), 0x1d1f22);
    for (const z of [0.3, -0.5, -1.18, -1.9]) add(mat.metal, at(box(0.7, 0.07, 0.07), 0, 0.5, z), 0x1d1f22);
    add(mat.metal, at(cyl(0.05, 0.05, 1.26, 8).rotateZ(Math.PI / 2), 0, R, zRr), 0x1d1f22, false);
    add(mat.metal, at(ellipsoid(0.13, 0.13, 0.15), 0, R, zRr), 0x1d1f22, false);
    add(mat.metal, at(box(0.28, 0.24, 0.62), 0.56, 0.5, -0.25), 0x24272a);      // fuel tank
    add(mat.plastic, at(box(0.24, 0.2, 0.34), -0.58, 0.52, -0.1), 0x17191b);    // battery box
    for (const s of [1, -1]) add(mat.rubber, at(box(0.24, 0.3, 0.012), s * 0.63, 0.36, -1.53, 0, 0.12), 0x141516);
    // cargo bed
    const fy = 0.74, bz0 = 0.54, bz1 = -2.04, bl = bz0 - bz1, bzc = (bz0 + bz1) / 2, bh = 0.34; const bedC = body.clone().multiplyScalar(0.94);
    add(mat.paint, at(box(1.54, 0.055, bl), 0, fy - 0.028, bzc), bedC);
    for (const s of [1, -1]) {
      add(mat.paint, at(box(0.034, bh, bl - 0.02), s * 0.753, fy + bh / 2, bzc), bedC);
      for (const y of [0.09, 0.24]) add(mat.paint, at(box(0.014, 0.034, bl - 0.12), s * 0.776, fy + y, bzc), bedC);
      for (const z of [bz0 - 0.04, bzc + 0.45, bzc - 0.45, bz1 + 0.04]) add(mat.metal, at(box(0.05, bh + 0.03, 0.05), s * 0.758, fy + bh / 2, z), 0x2a2d30);
      add(mat.paint, at(box(0.03, 0.2, bl - 0.3), s * 0.75, fy - 0.15, bzc), gray);           // side skirt rail
    }
    add(mat.paint, at(box(1.50, bh, 0.034), 0, fy + bh / 2, bz1 + 0.017), bedC);
    for (const y of [0.09, 0.24]) add(mat.paint, at(box(1.38, 0.034, 0.014), 0, fy + y, bz1 - 0.006), bedC);
    add(mat.paint, at(box(1.54, bh + 0.08, 0.034), 0, fy + (bh + 0.08) / 2, bz0 - 0.017), bedC);
    // headboard guard frame (鳥居)
    for (const s of [1, -1]) add(mat.metal, bar([s * 0.70, fy, bz0 - 0.03], [s * 0.70, 1.86, bz0 - 0.03], 0.045, 0.045), 0x2a2d30);
    for (const y of [1.86, 1.5]) add(mat.metal, bar([-0.72, y, bz0 - 0.03], [0.72, y, bz0 - 0.03], 0.045, 0.045), 0x2a2d30);
    // rear: bumper bar, lamps, plate
    add(mat.metal, at(box(1.42, 0.07, 0.05), 0, 0.47, bz1 - 0.03), 0x1d1f22);
    for (const s of [1, -1]) {
      add(mat.plastic, at(box(0.2, 0.1, 0.04), s * 0.58, 0.61, bz1 - 0.01), 0x15171a);
      add(on ? mat.glow : mat.paint, at(box(0.11, 0.075, 0.02), s * 0.615, 0.61, bz1 - 0.032), on ? TAIL_ON : REDLENS, !on);
      add(mat.paint, at(box(0.06, 0.075, 0.02), s * 0.52, 0.61, bz1 - 0.032), AMBER);
    }
    { const p = plateQuad('truck', seed); p.geo.applyMatrix4(M(0, 0.61, bz1 - 0.035, Math.PI)); main.push(p); }
    if (o.lettering) { const r = lettering(o.lettering); for (const s of [1, -1]) { const g = atlas.quad(r, 1.0, 0.25); g.applyMatrix4(M(s * 0.786, fy + 0.165, bzc - 0.05, s * Math.PI / 2)); main.push({ mat: atlas.matte(r), geo: g }); } }
    // cargo
    const cargo = o.cargo ?? 'tarp';
    if (cargo === 'tarp') {
      const tc = toColor(o.tarpColor ?? 0x3f78b8); const rings = []; const zs = [bz0 - 0.08, bz0 - 0.2, bz0 - 0.7, bzc, bzc - 0.6, bz1 + 0.25, bz1 + 0.1];
      zs.forEach((z, i) => {
        const e = i === 0 || i === zs.length - 1 ? 0.8 : 1; const h = (0.42 + rng.range(-0.1, 0.16)) * (i === 0 || i === zs.length - 1 ? 0.55 : 1);
        const r = ring([rng.range(-0.04, 0.04), fy + 0.02, z], [1, 0, 0], [0, 1, 0], 0.70 * e, h, 0.01, 3.2, 14);
        for (const p of r) if (p[1] > fy + 0.08) { p[0] += rng.range(-0.025, 0.025); p[1] += rng.range(-0.03, 0.03); } rings.push(r);
      });
      add(mat.cloth, skin(rings), tc);
      for (const z of [bz0 - 0.5, bzc - 0.2, bz1 + 0.5]) add(mat.matte, tube([[-0.78, fy + 0.2, z], [-0.6, fy + 0.5, z + 0.03], [0, fy + 0.6, z], [0.6, fy + 0.5, z - 0.03], [0.78, fy + 0.2, z]], 0.008, 4, 10), 0xd8d2c0, false);
    } else if (cargo === 'crates') {
      const cc = [0xc23a2e, 0x2f6fb0, 0xe2b72e, 0x3f8f5a, 0xd9792e]; const fruit = [0xd9792e, 0xc2392f, 0xe6c23c, 0x8fb04a];
      for (let ix = 0; ix < 2; ix++) for (let iz = 0; iz < 4; iz++) {
        const x = (ix - 0.5) * 0.68 + rng.range(-0.02, 0.02), z = bz0 - 0.36 - iz * 0.56 + rng.range(-0.03, 0.03); const layers = rng.chance(0.55) ? 2 : 1; const c = rng.pick(cc);
        for (let l = 0; l < layers; l++) {
          const y = fy + l * 0.30; const sq = (yy, ww, dd) => ring([x, yy, z], [1, 0, 0], [0, 0, 1], ww, dd, dd, 8, 8);
          add(mat.plastic, skin([sq(y, 0.29, 0.22), sq(y + 0.29, 0.31, 0.24), sq(y + 0.29, 0.29, 0.22), sq(y + 0.22, 0.28, 0.21)]), l === 0 ? c : rng.pick(cc));
        }
        const ty = fy + layers * 0.30 - 0.07; const fc = rng.pick(fruit);
        for (let k = 0; k < 5; k++) add(mat.matte, at(ellipsoid(0.07, 0.065, 0.07, 6, 4), x + rng.range(-0.18, 0.18), ty + rng.range(0, 0.03), z + rng.range(-0.12, 0.12)), fc, false);
      }
    } else if (cargo === 'gas') {
      for (let ix = 0; ix < 4; ix++) for (let iz = 0; iz < 3; iz++) {
        if (rng.chance(0.12)) continue; const x = (ix - 1.5) * 0.345 + rng.range(-0.01, 0.01), z = bz0 - 0.26 - iz * 0.345 + rng.range(-0.01, 0.01); const gc = rng.chance(0.8) ? 0x9aa0a4 : 0x8a959a;
        const prof = [[0.001, 0], [0.13, 0], [0.152, 0.03], [0.152, 0.46], [0.12, 0.56], [0.05, 0.60], [0.001, 0.60]].map(p => new THREE.Vector2(p[0], p[1]));
        add(mat.metal, at(orient(new THREE.LatheGeometry(prof, 10), true), x, fy, z), gc);
        add(mat.metal, at(cyl(0.1, 0.1, 0.1, 8, 0, true), x, fy + 0.63, z), gc);
        add(mat.metal, at(cyl(0.02, 0.025, 0.07, 6), x, fy + 0.63, z), 0xb08a3a, false);
      }
    }
    const wheels = [];
    for (const [z, x0] of [[zF, null], [zRr, 0.63]]) for (const s of [1, -1]) {
      let x;
      if (x0 === null) { const bx = s * sh.sideX(z, s, 0.36, 0.7); add(mat.matte, new THREE.RingGeometry(R - 0.03, R + 0.06, 16, 1, -0.12, Math.PI + 0.24).rotateY(s * Math.PI / 2).translate(bx + s * 0.004, R + 0.01, z), 0x0b0c0d, false); x = bx + s * (0.014 - 0.085); } else x = s * x0;
      wheels.push({ parts: wheelParts(mat, { R, width: 0.17, rimR: 0.185, seg: 16, rimSeg: 10, hub: 0.05, rimColor: 0xc8ccd0 }), pos: V(x, R, z) });
    }
    return { main, wheels, lights: { head: [V(0.6, 0.78, 1.93), V(-0.6, 0.78, 1.93)], tail: [V(0.6, 0.61, -2.08), V(-0.6, 0.61, -2.08)] }, driver: V(0.36, 1.12, 0.8) };
  }
  function addTruck(batcher, matrix, opts) { const parts = flatten(truckParts(opts)); for (const p of parts) batcher.add(p.mat, p.geo, matrix, p.color); return triCount(parts); }
  function makeTruck(opts) {
    const v = truckParts(opts); const group = new THREE.Group(); group.name = 'truck';
    group.add(partsToGroup(v.main)); const ws = v.wheels.map(w => { const g = partsToGroup(w.parts); g.position.copy(w.pos); group.add(g); return g; });
    group.userData = { wheels: ws, wheelRadius: 0.29, lights: v.lights, seat: v.driver }; return group;
  }

  // ================================================================================================================
  // 淑女車 (step-through bicycle with a front basket)
  // opts: color, basketColor, seed, steer
  // ================================================================================================================
  function bicycleParts(o = {}) {
    const seed = o.seed ?? 1; const rng = new RNG(seed * 5 + 1);
    const col = toColor(o.color ?? 0x7fa7a0), sil = SILVER; const R = 0.33, zf = 0.54, zr = -0.54;
    const main = [], front = []; const add = (list, m, geo, color, shade = true) => { if (shade) shadeGeo(geo, 0.0, 1.05, 0.7); list.push({ mat: m, geo, color }); return geo; };
    const wheel = (list, z) => {
      add(list, mat.rubber, at(new THREE.TorusGeometry(R - 0.018, 0.018, 5, 18).rotateY(Math.PI / 2), 0, R, z), 0x1d1e20, false);
      add(list, mat.metal, at(new THREE.TorusGeometry(R - 0.042, 0.009, 3, 16).rotateY(Math.PI / 2), 0, R, z), sil, false);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + z; add(list, mat.metal, bar([i % 2 ? 0.02 : -0.02, R, z], [0, R + Math.sin(a) * (R - 0.045), z + Math.cos(a) * (R - 0.045)], 0.004, 0.004), sil, false); }
      add(list, mat.metal, at(cyl(0.022, 0.022, 0.09, 6).rotateZ(Math.PI / 2), 0, R, z), sil, false);
    };
    wheel(front, zf); wheel(main, zr);
    const bb = [0, 0.29, -0.08], headLo = [0, 0.72, 0.40], headHi = [0, 0.94, 0.33], seatTop = [0, 0.80, -0.26];
    add(main, mat.paint, tube([headLo, [0, 0.42, 0.22], [0, 0.31, 0.02], bb], 0.02, 6, 8), col);            // swooping down tube
    add(main, mat.paint, tube([[0, 0.82, 0.37], [0, 0.54, 0.2], [0, 0.44, -0.02], [0, 0.46, -0.14]], 0.014, 5, 8), col); // second tube
    add(main, mat.paint, tube([bb, seatTop], 0.019, 6, 1), col);
    add(main, mat.metal, tube([seatTop, [0, 0.90, -0.295]], 0.013, 5, 1), sil);
    for (const s of [1, -1]) {
      add(main, mat.paint, tube([[s * 0.02, 0.72, -0.23], [s * 0.055, R, zr]], 0.009, 4, 1), col);
      add(main, mat.paint, tube([[s * 0.03, 0.29, -0.09], [s * 0.055, R, zr]], 0.011, 4, 1), col);
      add(front, mat.paint, tube([[s * 0.03, 0.70, 0.405], [s * 0.05, 0.50, 0.47], [s * 0.052, R, zf]], 0.011, 4, 5), col);
    }
    add(front, mat.paint, tube([headLo, headHi], 0.022, 6, 1), col);
    add(front, mat.metal, tube([headHi, [0, 1.02, 0.31]], 0.012, 5, 1), sil);
    add(front, mat.metal, tube([[-0.27, 1.0, 0.12], [-0.25, 1.035, 0.24], [-0.1, 1.03, 0.32], [0.1, 1.03, 0.32], [0.25, 1.035, 0.24], [0.27, 1.0, 0.12]], 0.011, 5, 10), sil);
    for (const s of [1, -1]) add(front, mat.rubber, tube([[s * 0.272, 0.996, 0.10], [s * 0.262, 1.02, 0.19]], 0.016, 6, 1), 0x2a2420, false);
    add(front, mat.metal, at(new THREE.SphereGeometry(0.03, 8, 4, 0, TAU, 0, Math.PI / 2), 0.14, 1.04, 0.30), 0xd8dde0, false);   // bell
    // saddle
    add(main, mat.plastic, sweepZ([{ z: -0.14, y: 0.925, w: 0.022, up: 0.018 }, { z: -0.2, y: 0.925, w: 0.05, up: 0.028 }, { z: -0.32, y: 0.93, w: 0.105, up: 0.036 }, { z: -0.40, y: 0.935, w: 0.11, up: 0.034 }, { z: -0.44, y: 0.935, w: 0.06, up: 0.02 }], 2.6, 8), 0x4a3426, false);
    // fenders
    add(front, mat.paint, sweepArc(R, zf, R + 0.022, 0.5, 2.9, 8, 0.03, 0.006, 0.012, 3, 6, 0, 0.3), col);
    add(main, mat.paint, sweepArc(R, zr, R + 0.022, 0.25, 3.0, 9, 0.03, 0.006, 0.012, 3, 6, 0, 0.3), col);
    // chain guard, crank, pedals
    add(main, mat.paint, sweepZ([{ x: -0.055, z: 0.04, y: 0.30, w: 0.008, up: 0.06 }, { x: -0.055, z: -0.06, y: 0.30, w: 0.01, up: 0.1 }, { x: -0.055, z: -0.3, y: 0.32, w: 0.01, up: 0.07 }, { x: -0.055, z: -0.56, y: 0.33, w: 0.008, up: 0.05 }], 3, 6), col);
    add(main, mat.metal, bar([-0.075, 0.29, -0.08], [-0.085, 0.17, -0.02], 0.022, 0.012), sil, false); add(main, mat.metal, bar([0.075, 0.29, -0.08], [0.085, 0.41, -0.14], 0.022, 0.012), sil, false);
    add(main, mat.rubber, at(box(0.09, 0.02, 0.06), -0.135, 0.17, -0.02), 0x1a1b1d, false); add(main, mat.rubber, at(box(0.09, 0.02, 0.06), 0.135, 0.41, -0.14), 0x1a1b1d, false);
    // rear rack + kick stand
    add(main, mat.metal, tube([[-0.06, 0.70, -0.30], [-0.07, 0.70, -0.82], [0.07, 0.70, -0.82], [0.06, 0.70, -0.30]], 0.007, 4, 9), sil);
    for (const s of [1, -1]) add(main, mat.metal, tube([[s * 0.068, 0.70, -0.74], [s * 0.058, R, zr]], 0.006, 4, 1), sil, false);
    add(main, mat.metal, tube([[0.04, 0.27, -0.16], [0.20, -0.012, -0.24]], 0.009, 4, 1), DGRAY, false);
    // front basket
    const bz = 0.66, by = 0.74, w = 0.17, d = 0.125, h = 0.2, t = 0.01; const sq = (y, ww, dd) => ring([0, y, bz], [1, 0, 0], [0, 0, 1], ww, dd, dd, 6, 12);
    add(front, mat.metal, skin([sq(by, w * 0.84, d * 0.84), sq(by + h, w, d), sq(by + h, w - t, d - t), sq(by + 0.012, w * 0.84 - t, d * 0.84 - t)]), toColor(o.basketColor ?? 0x8a8f92));
    for (const s of [1, -1]) add(front, mat.metal, tube([[s * 0.1, by + 0.01, bz - 0.03], [s * 0.052, R + 0.02, zf]], 0.005, 4, 1), sil, false);
    add(front, mat.metal, tube([[0, by + 0.12, bz - d], [0, 0.9, 0.36]], 0.008, 4, 1), sil, false);
    if (o.cargo !== false && rng.chance(0.6)) add(front, mat.plastic, at(ellipsoid(0.11, 0.07, 0.085, 8, 5), 0, by + 0.19, bz), rng.pick([0xe8e0d0, 0xe6a4a8, 0xf0d87a]), false);
    const steer = o.steer || 0; const axis = V(0, 0.94 - 0.72, 0.33 - 0.40).normalize();
    const sm = new THREE.Matrix4().makeTranslation(0, 0.94, 0.33).multiply(new THREE.Matrix4().makeRotationAxis(axis, steer)).multiply(new THREE.Matrix4().makeTranslation(0, -0.94, -0.33));
    for (const p of front) { if (steer) p.geo.applyMatrix4(sm); main.push(p); }
    return main;
  }
  function addBicycle(batcher, matrix, opts) {
    const o = opts && opts.parked ? { steer: 0.5, lean: 0.14, ...opts } : (opts || {}); const parts = bicycleParts(o); const m = withLean(matrix, o);
    for (const p of parts) batcher.add(p.mat, p.geo, m, p.color); return triCount(parts);
  }

  return {
    addScooter, addTruck, addCar, addBicycle, makeScooter, makeCar, makeTruck,
    // raw part lists [{mat, geo, color}] for callers that want to merge things themselves
    parts: { scooter: o => scooterFlat(expand(o)), car: o => flatten(carParts(o)), truck: o => flatten(truckParts(o)), bicycle: bicycleParts },
    count: parts => triCount(parts),
    colors: SCOOTER_COLORS,
  };
}
