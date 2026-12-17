// Street furniture & building attachments for 雨日知更街.
// Every builder: (batcher, matrix, opts). Geometry is authored in local metres and merged through the batcher.
//   ground items  : origin on the ground, "front" faces +Z
//   wall items    : origin at the wall mounting point, +Z points away from the wall
//   rooftop items : origin on the roof surface
// Builders return world-space info ({ attach, lights, ... }) where a caller may need it.
import * as THREE from 'three';
import { M, gradY, box, boxB, quad, cyl, cylB, loft, ringXZ, setQuadUV } from '../lib/geo.js';
import { PAL } from '../materials.js';
import { FONT } from '../atlas.js';
import { RNG, TAU } from '../lib/util.js';
import { roundRect } from '../lib/tex.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const vec = p => (Array.isArray(p) ? V(p[0], p[1], p[2]) : p.clone());
const ID = new THREE.Matrix4();
const C = {
  galv: 0x8d9499, galvDark: 0x6a7277, pole: 0xb2b4ae, black: 0x17191b, white: 0xe6e6e0, ivory: 0xd9d5c6,
  ceramic: 0xd8d2c4, ceramicBrown: 0x7c4a36, trans: 0x8f979b, pvc: 0x9da2a2, orange: 0xe5701c, red: 0xc0281c,
  postGreen: 0x1f7a4d, signalGreen: 0x1d3a2f, yellow: 0xf0bf2a, darkGreen: 0x2f5246,
};

// ---- local geometry helpers ------------------------------------------------------------------------------------
// loft() duplicates the seam column; average those normals so round things shade without a crease.
function seamFix(g, n, m) {
  const N = g.attributes.normal; const cols = n + 1;
  for (let j = 0; j < m; j++) {
    const a = j * cols, b = a + n;
    const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b); const l = Math.hypot(x, y, z) || 1;
    N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}
function skin(rings, opts = {}) { return seamFix(loft(rings, opts), rings[0].length, rings.length); }
// Surface of revolution around Y. profile: [[radius, y], ...] from bottom to top.
function lathe(profile, seg = 12, opts = {}) {
  return skin(profile.map(([r, y]) => ringXZ(0, y, 0, Math.max(r, 1e-4), Math.max(r, 1e-4), seg)), opts);
}
// Rounded-rectangle ring in the XZ plane (same winding as ringXZ).
function rrRing(w, d, r, y, n = 2) {
  r = Math.max(0.0005, Math.min(r, w / 2 - 1e-4, d / 2 - 1e-4)); const pts = [];
  const cs = [[w / 2 - r, d / 2 - r], [-(w / 2 - r), d / 2 - r], [-(w / 2 - r), -(d / 2 - r)], [w / 2 - r, -(d / 2 - r)]];
  cs.forEach(([x, z], q) => { for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; pts.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]); } });
  return pts;
}
// Box with rounded vertical edges and bevelled top/bottom. Origin at the bottom centre.
function rbox(w, h, d, { r = 0.03, bev, n = 2, top = true, bottom = false, taper = 0 } = {}) {
  const b = bev === undefined ? Math.min(r * 0.7, h * 0.3) : bev; const rings = [];
  if (bottom && b > 0) rings.push(rrRing(w - 2 * b, d - 2 * b, r - b, 0, n));
  rings.push(rrRing(w, d, r, bottom ? b : 0, n));
  rings.push(rrRing(w - taper, d - taper, r, h - (top ? b : 0), n));
  if (top && b > 0) rings.push(rrRing(w - taper - 2 * b, d - taper - 2 * b, r - b, h, n));
  return skin(rings, { capStart: bottom, capEnd: top });
}
// Thin straight rod between two points (no caps unless asked).
function rod(a, b, r = 0.01, sides = 4, caps = false) {
  const A = vec(a), B = vec(b); const d = B.clone().sub(A).normalize();
  const u = Math.abs(d.y) > 0.99 ? V(1, 0, 0) : V(0, 1, 0).cross(d).normalize(); const v = u.clone().cross(d).normalize();
  const ring = P => { const out = []; for (let i = 0; i < sides; i++) { const g = i / sides * TAU + Math.PI / sides; const c = Math.cos(g) * r, s = Math.sin(g) * r; out.push([P.x + u.x * c + v.x * s, P.y + u.y * c + v.y * s, P.z + u.z * c + v.z * s]); } return out; };
  return loft([ring(A), ring(B)], { capStart: caps, capEnd: caps });
}
// Tube along a polyline using a transported frame (no twisting).
function pathTube(pts, r, sides = 4, caps = false) {
  const rings = []; let u = null;
  for (let k = 0; k < pts.length; k++) {
    const d = pts[Math.min(k + 1, pts.length - 1)].clone().sub(pts[Math.max(k - 1, 0)]).normalize();
    if (!u) u = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
    u = u.clone().sub(d.clone().multiplyScalar(u.dot(d)));
    if (u.lengthSq() < 1e-8) u = (Math.abs(d.x) < 0.9 ? V(1, 0, 0) : V(0, 0, 1)).sub(d.clone().multiplyScalar(Math.abs(d.x) < 0.9 ? d.x : d.z));
    u.normalize(); const v = u.clone().cross(d).normalize(); const p = pts[k]; const ring = [];
    for (let i = 0; i < sides; i++) { const g = i / sides * TAU; const c = Math.cos(g) * r, s = Math.sin(g) * r; ring.push([p.x + u.x * c + v.x * s, p.y + u.y * c + v.y * s, p.z + u.z * c + v.z * s]); }
    rings.push(ring);
  }
  return skin(rings, { capStart: caps, capEnd: caps });
}
function bezier(a, c, b, n = 6) {
  const A = vec(a), Cc = vec(c), B = vec(b); const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n; out.push(A.clone().multiplyScalar((1 - t) * (1 - t)).add(Cc.clone().multiplyScalar(2 * t * (1 - t))).add(B.clone().multiplyScalar(t * t))); }
  return out;
}
function sagPoints(p0, p1, sag, seg) {
  const out = []; for (let i = 0; i <= seg; i++) { const t = i / seg; const p = p0.clone().lerp(p1, t); p.y -= 4 * sag * t * (1 - t); out.push(p); } return out;
}
const sph = (r, ws = 8, hs = 6) => new THREE.SphereGeometry(r, ws, hs);
// Half pipe arching over +Y with its axis along Z (visor / hood / arched top). Solid end caps when open=false.
const arch = (r, len, seg = 10, open = true) => new THREE.CylinderGeometry(r, r, len, seg, 1, open, Math.PI / 2, Math.PI).rotateX(Math.PI / 2);

const INS_BIG = [[0.024, 0], [0.07, 0.05], [0.032, 0.08], [0.052, 0.125], [0.022, 0.17], [0, 0.185]];
const INS_SMALL = [[0.018, 0], [0.042, 0.03], [0.024, 0.055], [0.04, 0.085], [0.016, 0.115], [0, 0.125]];

// ---- canvas painters ---------------------------------------------------------------------------------------------
function seg7(ctx, x, y, w, h, digit, color) {
  const on = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' }[digit] || '';
  const t = w * 0.2; ctx.fillStyle = color;
  const hbar = yy => { roundRect(ctx, x + t * 0.7, yy, w - t * 1.4, t, t / 2); ctx.fill(); };
  const vbar = (xx, yy) => { roundRect(ctx, xx, yy, t, h / 2 - t * 0.9, t / 2); ctx.fill(); };
  if (on.includes('a')) hbar(y); if (on.includes('g')) hbar(y + h / 2 - t / 2); if (on.includes('d')) hbar(y + h - t);
  if (on.includes('f')) vbar(x, y + t * 0.45); if (on.includes('b')) vbar(x + w - t, y + t * 0.45);
  if (on.includes('e')) vbar(x, y + h / 2 + t * 0.45); if (on.includes('c')) vbar(x + w - t, y + h / 2 + t * 0.45);
}
function digits(ctx, cx, cy, h, value, color) {
  const s = String(value).padStart(2, '0'); const w = h * 0.52, gap = h * 0.16; const tw = s.length * w + (s.length - 1) * gap;
  [...s].forEach((ch, i) => seg7(ctx, cx - tw / 2 + i * (w + gap), cy - h / 2, w, h, Number(ch), color));
}
function pictoMan(ctx, cx, cy, s, color, walking) {
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = s * 0.13;
  ctx.beginPath(); ctx.arc(cx + (walking ? s * 0.06 : 0), cy - s * 0.4, s * 0.1, 0, 7); ctx.fill();
  const L = pts => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(cx + x * s, cy + y * s) : ctx.moveTo(cx + x * s, cy + y * s))); ctx.stroke(); };
  if (walking) {
    L([[0.04, -0.24], [-0.02, 0.06]]); L([[-0.02, 0.06], [0.16, 0.26], [0.2, 0.46]]); L([[-0.02, 0.06], [-0.12, 0.26], [-0.26, 0.42]]);
    L([[0.04, -0.2], [0.2, -0.06], [0.3, -0.1]]); L([[0.03, -0.2], [-0.14, -0.08], [-0.2, 0.06]]);
  } else {
    L([[0, -0.24], [0, 0.08]]); L([[-0.02, 0.08], [-0.07, 0.46]]); L([[0.02, 0.08], [0.07, 0.46]]); L([[-0.02, -0.2], [-0.15, 0.06]]); L([[0.02, -0.2], [0.15, 0.06]]);
  }
  ctx.restore();
}
function grime(ctx, w, h, a = 0.14) {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `rgba(40,48,48,${a})`); g.addColorStop(0.25, 'rgba(40,48,48,0)'); g.addColorStop(0.8, 'rgba(40,48,48,0)'); g.addColorStop(1, `rgba(40,44,40,${a * 1.2})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
const txt = (ctx, s, x, y, px, color, { weight = 900, font = 'sans', align = 'center' } = {}) => { ctx.font = `${weight} ${px}px ${FONT[font]}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color; ctx.fillText(s, x, y); };

function paintRoadSign(ctx, w, h, kind, dir) {
  const cx = w / 2, cy = h / 2; ctx.lineJoin = 'round';
  if (kind === 'speed30') {
    ctx.fillStyle = '#f4f2ea'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#cc2a20'; ctx.lineWidth = w * 0.12; ctx.beginPath(); ctx.arc(cx, cy, w * 0.43, 0, 7); ctx.stroke();
    txt(ctx, '30', cx, cy + h * 0.02, w * 0.44, '#16181a');
  } else if (kind === 'noParking') {
    ctx.fillStyle = '#1d58a6'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#cc2a20'; ctx.lineWidth = w * 0.11; ctx.beginPath(); ctx.arc(cx, cy, w * 0.435, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - w * 0.3, cy - h * 0.3); ctx.lineTo(cx + w * 0.3, cy + h * 0.3); ctx.stroke();
  } else if (kind === 'stop') {
    ctx.fillStyle = '#c8261c'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#f6f2e8'; ctx.lineWidth = w * 0.03; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; ctx.lineTo(cx + Math.cos(a) * w * 0.44, cy + Math.sin(a) * h * 0.44); } ctx.closePath(); ctx.stroke();
    txt(ctx, '停', cx, cy + h * 0.015, w * 0.52, '#f6f2e8');
  } else if (kind === 'slow') {
    const tri = k => { ctx.beginPath(); [[0.5, 0], [0.067, 0.75], [0.933, 0.75]].forEach(([x, y], i) => { const px = (0.5 + (x - 0.5) * k) * w, py = (0.5 + (y - 0.5) * k) * h; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); };
    ctx.fillStyle = '#c8261c'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#f6f2e8'; tri(0.72); ctx.fill();
    txt(ctx, '慢', cx, cy + h * 0.035, w * 0.27, '#16181a');
  } else {  // blue mandatory-direction arrow
    ctx.fillStyle = '#1d58a6'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#f4f2ea'; ctx.lineWidth = w * 0.025; ctx.beginPath(); ctx.arc(cx, cy, w * 0.465, 0, 7); ctx.stroke();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(dir === 'left' ? -Math.PI / 2 : dir === 'right' ? Math.PI / 2 : 0); ctx.fillStyle = '#f4f2ea';
    ctx.beginPath(); ctx.moveTo(0, -h * 0.34); ctx.lineTo(w * 0.24, -h * 0.04); ctx.lineTo(w * 0.085, -h * 0.04); ctx.lineTo(w * 0.085, h * 0.32); ctx.lineTo(-w * 0.085, h * 0.32); ctx.lineTo(-w * 0.085, -h * 0.04); ctx.lineTo(-w * 0.24, -h * 0.04); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  grime(ctx, w, h, 0.1);
}

const DRINKS = ['#e23b2e', '#f2a51d', '#2f9a57', '#2a6fc4', '#8a4fc0', '#d9c27a', '#5b3a26', '#17a3a3', '#ef6f9a', '#a9c832', '#1c2a55', '#e58a2e'];
function paintVendTop(ctx, w, h, v) {
  const hh = h * 0.15; const rng = new RNG(v.seed * 7 + 3);
  const hg = ctx.createLinearGradient(0, 0, 0, hh); hg.addColorStop(0, v.brand); hg.addColorStop(1, v.brand2); ctx.fillStyle = hg; ctx.fillRect(0, 0, w, hh);
  txt(ctx, v.name, w * 0.5, hh * 0.54, hh * 0.6, '#ffffff'); txt(ctx, 'COLD · HOT', w * 0.86, hh * 0.56, hh * 0.2, 'rgba(255,255,255,0.85)', { weight: 500 });
  const g = ctx.createLinearGradient(0, hh, 0, h); g.addColorStop(0, '#fbfdff'); g.addColorStop(1, '#dfe8ec'); ctx.fillStyle = g; ctx.fillRect(0, hh, w, h - hh);
  const rows = 3, cols = 8; const rh = (h - hh) / rows, cw = w / cols;
  for (let r = 0; r < rows; r++) {
    const y0 = hh + r * rh; ctx.fillStyle = '#b9c4ca'; ctx.fillRect(0, y0 + rh * 0.69, w, rh * 0.035); ctx.fillStyle = 'rgba(0,0,0,0.06)'; ctx.fillRect(0, y0, w, rh * 0.06);
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * cw; const col = rng.pick(DRINKS); const bottle = rng.chance(0.45); const bw = cw * (bottle ? 0.6 : 0.66); const top = y0 + rh * (bottle ? 0.1 : 0.24), bot = y0 + rh * 0.69;
      ctx.fillStyle = col;
      if (bottle) { roundRect(ctx, cx - bw * 0.22, top, bw * 0.44, rh * 0.14, 2); ctx.fill(); roundRect(ctx, cx - bw / 2, top + rh * 0.1, bw, bot - top - rh * 0.1, bw * 0.24); ctx.fill(); ctx.fillStyle = '#f3f3ee'; ctx.fillRect(cx - bw * 0.2, top - rh * 0.012, bw * 0.4, rh * 0.03); }
      else { roundRect(ctx, cx - bw / 2, top, bw, bot - top, bw * 0.14); ctx.fill(); ctx.fillStyle = 'rgba(210,214,216,0.95)'; ctx.fillRect(cx - bw * 0.46, top, bw * 0.92, rh * 0.025); }
      ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,255,255,0.88)' : 'rgba(20,24,30,0.7)'; ctx.fillRect(cx - bw / 2, top + (bot - top) * 0.42, bw, (bot - top) * 0.24);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, top + (bot - top) * 0.54, bw * 0.16, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(cx - bw * 0.36, top + rh * 0.03, bw * 0.12, (bot - top) * 0.86);
      ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(cx + bw * 0.3, top + rh * 0.03, bw * 0.14, (bot - top) * 0.9); ctx.fillStyle = 'rgba(30,40,50,0.22)'; ctx.fillRect(cx - bw * 0.5, bot - 1, bw, 3);
      const hot = r === 2 && c > 4;
      ctx.fillStyle = '#ffffff'; roundRect(ctx, cx - cw * 0.36, y0 + rh * 0.755, cw * 0.72, rh * 0.1, 3); ctx.fill();
      txt(ctx, String(rng.pick([20, 25, 25, 30, 35])), cx, y0 + rh * 0.81, rh * 0.08, '#20242a', { weight: 900 });
      ctx.fillStyle = hot ? '#e3452f' : '#2b7fe3'; roundRect(ctx, cx - cw * 0.26, y0 + rh * 0.885, cw * 0.52, rh * 0.075, rh * 0.035); ctx.fill();
      txt(ctx, hot ? '熱' : '冷', cx, y0 + rh * 0.925, rh * 0.058, '#ffffff', { weight: 500 });
    }
  }
  ctx.strokeStyle = 'rgba(40,50,60,0.5)'; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
}
function paintVendLow(ctx, w, h, v) {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, v.body); g.addColorStop(1, v.body2); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#c9ced0'; roundRect(ctx, w * 0.69, h * 0.06, w * 0.27, h * 0.5, 6); ctx.fill();       // coin panel
  ctx.fillStyle = '#16181a'; roundRect(ctx, w * 0.73, h * 0.1, w * 0.19, h * 0.09, 3); ctx.fill(); digits(ctx, w * 0.825, h * 0.145, h * 0.06, 0, '#ff5038');
  ctx.fillStyle = '#2a2e32'; roundRect(ctx, w * 0.8, h * 0.24, w * 0.025, h * 0.1, 2); ctx.fill(); roundRect(ctx, w * 0.73, h * 0.4, w * 0.19, h * 0.03, 2); ctx.fill();
  ctx.strokeStyle = '#8c9296'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(w * 0.76, h * 0.29, h * 0.035, 0, 7); ctx.stroke();
  txt(ctx, '投幣口', w * 0.825, h * 0.5, h * 0.05, '#40464a', { weight: 500 });
  txt(ctx, v.slogan, w * 0.34, h * 0.2, h * 0.115, v.ink); txt(ctx, '清涼解渴 · 溫暖好喝', w * 0.34, h * 0.36, h * 0.055, v.ink, { weight: 500 });
  ctx.fillStyle = '#15171a'; roundRect(ctx, w * 0.06, h * 0.56, w * 0.6, h * 0.3, 8); ctx.fill();                 // delivery bin
  const fg = ctx.createLinearGradient(0, h * 0.58, 0, h * 0.84); fg.addColorStop(0, 'rgba(120,130,140,0.55)'); fg.addColorStop(1, 'rgba(40,46,52,0.5)'); ctx.fillStyle = fg; roundRect(ctx, w * 0.08, h * 0.59, w * 0.56, h * 0.24, 5); ctx.fill();
  txt(ctx, '取出口', w * 0.36, h * 0.71, h * 0.07, 'rgba(240,244,246,0.85)', { weight: 500 });
  ctx.fillStyle = '#b8bec2'; roundRect(ctx, w * 0.74, h * 0.64, w * 0.17, h * 0.13, 5); ctx.fill(); ctx.fillStyle = '#1c1f22'; roundRect(ctx, w * 0.76, h * 0.68, w * 0.13, h * 0.08, 4); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, h * 0.92, w, h * 0.08);
  grime(ctx, w, h, 0.12);
}
const VEND = [
  { name: '雨泉飲料', slogan: '雨泉', brand: '#1f6fc4', brand2: '#184f96', body: '#e9ecea', body2: '#cdd3d2', ink: '#1f5fae', shell: 0xe4e7e4, seed: 1 },
  { name: '暖暖熱飲', slogan: '暖暖', brand: '#d2382a', brand2: '#a3261c', body: '#d33a2c', body2: '#a9281d', ink: '#fff3dc', shell: 0xc4301f, seed: 2 },
  { name: '青霧茶飲', slogan: '青霧', brand: '#2c8a5c', brand2: '#1d6442', body: '#e6ead8', body2: '#cbd2bc', ink: '#236e49', shell: 0x2f8058, seed: 3 },
];
const CLAW = [
  { name: '夾夾樂', a: '#f48fb5', b: '#e2608f', ink: '#fff6d8', shell: 0xea7ba4, trim: 0xfbe3ec, light: [1.0, 0.72, 0.84], seed: 1 },
  { name: '歡樂抓', a: '#63b6ee', b: '#3a86d0', ink: '#fff6d8', shell: 0x4f9fe0, trim: 0xe2f0fb, light: [0.74, 0.88, 1.0], seed: 2 },
  { name: '好運夾', a: '#f6cf52', b: '#eda928', ink: '#7a3410', shell: 0xefbb38, trim: 0xfdf3cf, light: [1.0, 0.9, 0.66], seed: 3 },
];
function star(ctx, x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
const GASHA = [
  { title: '小鳥日和', bg: '#ffd9e2', ink: '#d2476e', balls: ['#ff8fab', '#ffd166', '#8fd3ff', '#c3f0a8'], body: 0xe8e8e2 },
  { title: '貓咪便當', bg: '#d8efff', ink: '#2a6fb4', balls: ['#6fb7ff', '#ffe08a', '#ff9d7a', '#d6c2ff'], body: 0xd23a2c },
  { title: '恐龍公園', bg: '#e1f5d2', ink: '#2f7d47', balls: ['#8bd17c', '#ffcf5c', '#ff8a8a', '#8fd6e8'], body: 0x2f7fd0 },
];

// =====================================================================================================================
export function createFurniture(mat, atlas) {
  const regs = new Map();
  const reg = (key, w, h, draw, text = '') => { let r = regs.get(key); if (!r) { r = atlas.add(w, h, draw, text); regs.set(key, r); } return r; };
  const put = (b, base, material, geo, local, color) => b.add(material, geo, local ? (base ? base.clone().multiply(local) : local) : base, color);
  const wp = (m, x, y, z) => V(x, y, z).applyMatrix4(m || ID);
  const P_ = (b, m) => (material, geo, local, color) => put(b, m, material, geo, local, color);

  const rHazard = () => reg('hazard', 256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f0bf2a'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#191a1c'; const n = 8, sw = w / n;
    for (let i = -3; i < n + 2; i++) { ctx.beginPath(); ctx.moveTo(i * sw, h); ctx.lineTo(i * sw + sw / 2, h); ctx.lineTo(i * sw + sw / 2 + h * 0.7, 0); ctx.lineTo(i * sw + h * 0.7, 0); ctx.fill(); }
    grime(ctx, w, h, 0.22);
  });
  const rPolePlate = code => reg('poleplate:' + code, 96, 144, (ctx, w, h) => {
    ctx.fillStyle = '#eef0ea'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#1f5fae'; ctx.fillRect(0, 0, w, h * 0.3);
    txt(ctx, '知更幹', w / 2, h * 0.16, h * 0.17, '#ffffff'); txt(ctx, String(code), w / 2, h * 0.5, h * 0.26, '#1a1c20');
    txt(ctx, 'G24' + String(code).padStart(2, '0') + ' DE', w / 2, h * 0.8, h * 0.1, '#30343a', { weight: 500 });
    ctx.strokeStyle = '#7a8086'; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, w - 3, h - 3); grime(ctx, w, h, 0.18);
  }, '知更幹');
  const rSign = (kind, dir = 'up') => reg(`sign:${kind}:${dir}`, 256, 256, (ctx, w, h) => paintRoadSign(ctx, w, h, kind, dir), '停慢');
  const rCount = (value, color) => reg(`count:${value}:${color}`, 128, 128, (ctx, w, h) => { ctx.fillStyle = '#08090a'; ctx.fillRect(0, 0, w, h); digits(ctx, w / 2, h / 2, h * 0.6, value, color); });
  const rPed = (state, value) => reg(`ped:${state}:${value}`, 128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#07080a'; ctx.fillRect(0, 0, w, h);
    if (state === 'green') { digits(ctx, w / 2, h * 0.25, h * 0.26, value, '#ffb02a'); pictoMan(ctx, w / 2, h * 0.75, h * 0.42, '#2dff7a', true); }
    else { pictoMan(ctx, w / 2, h * 0.25, h * 0.42, '#ff3b28', false); pictoMan(ctx, w / 2, h * 0.75, h * 0.42, 'rgba(40,70,50,0.6)', true); }
    ctx.strokeStyle = '#2a2d30'; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, w - 3, h / 2 - 3); ctx.strokeRect(1.5, h / 2 + 1.5, w - 3, h / 2 - 3);
  });

  // ---- 1. utility pole ---------------------------------------------------------------------------------------------
  // Local frame: wires run along X, the road is on the +Z side (lamp arm reaches over it).
  // opts: { height=9.5, transformers=1 (0..2), lamp=true, lampOn=true, steps=true, coil=true, lowArm=true, plate='12' }
  // returns { attach:[top×3, telecom×2], top:[3], low:[4], telecom:[2], lights:[...] } (world space)
  function addUtilityPole(b, m = ID, o = {}) {
    const { height: H = 9.5, transformers = 1, lamp = true, lampOn = true, steps = true, coil = true, lowArm = true, plate = '12' } = o;
    const P = P_(b, m); const rAt = y => 0.175 - 0.07 * (y / H);
    P(mat.concrete, gradY(cylB(0.21, 0.24, 0.08, 12, 1), 0.7, 0.95), null, PAL.concreteDark);
    P(mat.concrete, gradY(cylB(0.105, 0.175, H, 12, 1, true), 0.6, 1.0, 0, 3.2), null, C.pole);
    P(mat.concrete, lathe([[0.105, 0], [0.075, 0.035], [0, 0.05]], 12), M(0, H, 0), C.pole);
    const rh = rHazard(); P(atlas.matte(rh), setQuadUV(cyl(rAt(1.5) + 0.004, rAt(0.9) + 0.004, 0.6, 12, 0, true), rh), M(0, 1.2, 0));
    const rp = rPolePlate(plate); P(mat.metal, box(0.16, 0.23, 0.012), M(0, 1.98, rAt(1.98) + 0.004), C.galvDark); P(atlas.matte(rp), atlas.quad(rp, 0.14, 0.21), M(0, 1.98, rAt(1.98) + 0.012));
    if (steps) for (let y = 2.5, i = 0; y < H - 2.0; y += 0.44, i++) { const s = i % 2 ? 1 : -1; const r0 = rAt(y) - 0.02; P(mat.metal, rod([s * r0, y, 0], [s * (r0 + 0.2), y, 0], 0.012, 4, true), null, C.galv); }
    // high-voltage cross-arm with three pin insulators
    const ya = H - 0.42; const top = [[0.13, ya + 0.04, -0.82], [0, H + 0.045, 0], [0.13, ya + 0.04, 0.82]];
    P(mat.metal, gradY(box(0.08, 0.08, 1.9), 0.75, 1), M(0.13, ya, 0), C.galv); P(mat.metal, box(0.05, 0.18, 0.24), M(0.085, ya, 0), C.galvDark);
    for (const s of [-1, 1]) P(mat.metal, rod([0.13, ya - 0.03, s * 0.66], [0.1, ya - 0.66, s * 0.07], 0.014, 4), null, C.galv);
    for (const t of top) P(mat.paint, lathe(INS_BIG, 7), M(t[0], t[1], t[2]), C.ceramic);
    // low-voltage arm with spool insulators
    const yl = H - 1.65; const low = [-0.55, -0.2, 0.2, 0.55].map(z => [-0.12, yl + 0.035, z]);
    if (lowArm) { P(mat.metal, gradY(box(0.07, 0.07, 1.3), 0.75, 1), M(-0.12, yl, 0), C.galv); P(mat.metal, box(0.05, 0.16, 0.22), M(-0.08, yl, 0), C.galvDark); for (const t of low) P(mat.paint, lathe(INS_SMALL, 6), M(t[0], t[1], t[2]), C.ceramicBrown); }
    // pole-mounted transformers
    const yt = H - 3.1; const TR = [[0, 0], [0.2, 0.0], [0.238, 0.04], [0.24, 0.62], [0.255, 0.64], [0.255, 0.69], [0.2, 0.76], [0, 0.79]];
    for (let i = 0; i < transformers; i++) {
      const s = i === 0 ? -1 : 1; const tz = s * 0.46;
      P(mat.paint, gradY(lathe(TR, 12), 0.62, 1.05), M(0, yt, tz), C.trans); P(mat.metal, box(0.08, 0.52, 0.24), M(0, yt + 0.42, s * 0.2), C.galvDark);
      P(mat.paint, quad(0.11, 0.075), M(0, yt + 0.36, tz + s * 0.243, s > 0 ? 0 : Math.PI), 0xd8d8cf);
      for (const bx of [-0.09, 0.09]) { P(mat.paint, lathe(INS_SMALL, 6), M(bx, yt + 0.775, tz), C.ceramic); P(mat.rubber, rod([bx, yt + 0.89, tz], [-0.12, yl - 0.02, s * 0.2 + bx], 0.008, 3), null, C.black); }
    }
    // telecom level: clamp band, spare-cable coils, splice closure
    const telecom = [[0, 5.5, rAt(5.5) + 0.03], [0, 5.1, -(rAt(5.1) + 0.03)]];
    P(mat.metal, cyl(rAt(5.5) + 0.008, rAt(5.5) + 0.008, 0.06, 10, 0, true), M(0, 5.5, 0), C.galvDark); P(mat.metal, cyl(rAt(5.1) + 0.008, rAt(5.1) + 0.008, 0.06, 10, 0, true), M(0, 5.1, 0), C.galvDark);
    if (coil) {
      const tg = () => new THREE.TorusGeometry(0.26, 0.02, 4, 12);
      P(mat.rubber, tg(), M(0.02, 5.2, rAt(5.2) + 0.04, 0, 0.1, 0), C.black); P(mat.rubber, tg(), M(-0.03, 5.17, rAt(5.2) + 0.085, 0.3, -0.12, 0.4, 0.93), C.black);
      P(mat.rubber, cyl(0.062, 0.062, 0.5, 8).rotateZ(Math.PI / 2), M(0.52, 5.44, rAt(5.5) + 0.03), 0x1f2224); P(mat.rubber, rod([0.3, 5.5, rAt(5.5) + 0.03], [0.3, 5.44, rAt(5.5) + 0.03], 0.008, 3), null, C.black);
    }
    P(mat.plastic, pathTube([V(-0.05, 0.05, -(rAt(0) + 0.035)), V(-0.05, 2.6, -(rAt(2.6) + 0.035)), V(-0.05, 4.9, -(rAt(4.9) + 0.035)), V(-0.03, 5.08, -(rAt(5.1) + 0.02))], 0.028, 5), null, C.pvc);
    for (const y of [0.7, 2.3, 3.9]) P(mat.metal, box(0.1, 0.03, 0.02), M(-0.05, y, -(rAt(y) + 0.062)), C.galvDark);
    const lights = [];
    if (lamp) {
      const y0 = H - 3.55; P(mat.metal, pathTube(bezier([0, y0, 0.08], [0, y0 + 0.6, 0.95], [0, y0 + 0.62, 2.02], 6), 0.03, 6), null, C.galv);
      P(mat.metal, box(0.06, 0.34, 0.07), M(0, y0 + 0.06, rAt(y0)), C.galvDark);
      P(mat.paint, gradY(sph(1, 8, 6), 0.75, 1), M(0, y0 + 0.615, 2.26, 0, -0.06, 0, 0.15, 0.07, 0.36), 0x9aa1a5);
      P(lampOn ? mat.glow : mat.plastic, sph(1, 8, 4), M(0, y0 + 0.572, 2.3, 0, 0, 0, 0.105, 0.04, 0.24), lampOn ? [4.4, 3.7, 2.6] : 0xcfd2cc);
      if (lampOn) lights.push({ pos: wp(m, 0, y0 + 0.4, 2.3), color: [1.0, 0.84, 0.62], intensity: 18, distance: 16 });
    }
    const W = a => a.map(t => wp(m, t[0], t[1] + (a === telecom ? 0 : 0.185), t[2]));
    const topW = W(top), lowW = low.map(t => wp(m, t[0], t[1] + 0.125, t[2])), telW = W(telecom);
    return { attach: [...topW, ...telW], top: topW, low: lowW, telecom: telW, lights };
  }

  // ---- 2. wires ---------------------------------------------------------------------------------------------------
  // World-space cable. opts: { sag=0.5, r=0.012, color=black, seg=10, sides=3 }
  function addWire(b, p0, p1, o = {}) {
    const { sag = 0.5, r = 0.012, color = C.black, seg = 10, sides = 3 } = o;
    b.add(mat.rubber, pathTube(sagPoints(vec(p0), vec(p1), sag, seg), r, sides), undefined, color);
  }
  // Messy telecom bundle. opts: { count=5, sag=0.7, spread=0.07, r=0.011, splice=true, loop=true, seed=1 }
  function addWireBundle(b, p0, p1, o = {}) {
    const { count = 5, sag = 0.7, spread = 0.07, r = 0.011, splice = true, loop = true, seed = 1 } = o;
    const rng = new RNG(seed * 97 + 5); const A = vec(p0), B = vec(p1); const dir = B.clone().sub(A).normalize(); const side = V(0, 1, 0).cross(dir).normalize();
    for (let i = 0; i < count; i++) {
      const j = () => V(0, rng.range(-spread, spread), 0).add(side.clone().multiplyScalar(rng.range(-spread, spread) * 0.6));
      addWire(b, A.clone().add(j()), B.clone().add(j()), { sag: sag * (i === 0 ? 0.72 : rng.range(0.9, 1.25)), r: r * (i === 0 ? 0.8 : rng.pick([0.8, 1, 1.2, 1.7])), color: rng.chance(0.8) ? C.black : 0x3a3f44, seg: 10 });
    }
    const at = t => { const p = A.clone().lerp(B, t); p.y -= 4 * sag * t * (1 - t); return p; };
    if (splice) {
      const c = at(0.27); c.y -= 0.11; const h = dir.clone().multiplyScalar(0.26);
      b.add(mat.rubber, rod(c.clone().sub(h), c.clone().add(h), 0.06, 7, true), undefined, 0x1e2123);
      for (const k of [-0.7, 0.7]) { const q = c.clone().add(h.clone().multiplyScalar(k)); b.add(mat.rubber, rod(q, q.clone().add(V(0, 0.14, 0)), 0.006, 3), undefined, C.black); }
    }
    if (loop) {
      const c = at(0.68); const tg = new THREE.TorusGeometry(0.15, 0.014, 4, 10); const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), side);
      b.add(mat.rubber, tg, new THREE.Matrix4().compose(c.clone().add(V(0, -0.19, 0)), q, V(0.8, 1.3, 1)), C.black);
      b.add(mat.rubber, new THREE.TorusGeometry(0.13, 0.012, 4, 10), new THREE.Matrix4().compose(c.clone().add(V(0, -0.16, 0)).add(dir.clone().multiplyScalar(0.05)), q, V(0.85, 1.25, 1)), 0x25282b);
    }
  }

  // ---- 3. lamps, signals, signs ---------------------------------------------------------------------------------------
  // opts: { height=7.5, arm=1.8, lampOn=true, color } → { lights }
  function addStreetLamp(b, m = ID, o = {}) {
    const { height: H = 7.5, arm = 1.8, lampOn = true, color = C.galv } = o; const P = P_(b, m);
    P(mat.metal, gradY(lathe([[0.19, 0], [0.19, 0.025], [0.125, 0.05], [0.115, 0.55], [0.1, 0.58]], 10), 0.6, 1), null, color);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; P(mat.metal, cylB(0.014, 0.014, 0.022, 6), M(Math.cos(a) * 0.16, 0.025, Math.sin(a) * 0.16), C.galvDark); }
    P(mat.metal, quad(0.09, 0.2), M(0, 0.32, 0.121), C.galvDark);
    P(mat.metal, gradY(cylB(0.05, 0.095, H - 0.55, 10, 0, true), 0.72, 1), M(0, 0.55, 0), color);
    P(mat.metal, cyl(0.062, 0.062, 0.07, 10), M(0, H * 0.46, 0), C.galvDark);
    P(mat.metal, pathTube(bezier([0, H - 0.05, 0], [0, H + 0.62, 0.18], [0, H + 0.47, arm], 7), 0.036, 6), null, color);
    P(mat.paint, gradY(rbox(0.26, 0.075, 0.62, { r: 0.05, n: 2, bottom: true }), 0.8, 1), M(0, H + 0.42, arm + 0.26, 0, 0.1), 0x8f969a);
    P(lampOn ? mat.glow : mat.plastic, quad(0.19, 0.46).rotateX(Math.PI / 2), M(0, H + 0.416, arm + 0.27, 0, 0.1), lampOn ? [4.0, 3.9, 3.4] : 0xd0d2cc);
    return { lights: lampOn ? [{ pos: wp(m, 0, H + 0.2, arm + 0.27), color: [0.95, 0.93, 0.85], intensity: 22, distance: 18 }] : [] };
  }

  // Taiwanese horizontal 3-lens signal on a mast arm. Local frame: mast at origin, arm reaches along +X across the road,
  // lenses face +Z (oncoming traffic). opts: { state='red'|'green'|'yellow', arm=5.5, height=6.2, countdown=27, ped=true,
  // pedState (default opposite), pedYaw=π/2 (ped head faces +X), button=true, color } → { lights, head }
  function addTrafficLight(b, m = ID, o = {}) {
    const { state = 'red', arm = 5.5, height: H = 6.2, countdown = 27, ped = true, pedYaw = Math.PI / 2, button = true, color = C.galv } = o;
    const pedState = o.pedState || (state === 'red' ? 'green' : 'red'); const P = P_(b, m);
    P(mat.metal, gradY(lathe([[0.22, 0], [0.22, 0.03], [0.16, 0.055], [0.142, 0.32], [0.128, 0.35]], 10), 0.6, 1), null, color);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; P(mat.metal, cylB(0.016, 0.016, 0.025, 6), M(Math.cos(a) * 0.185, 0.03, Math.sin(a) * 0.185), C.galvDark); }
    P(mat.metal, gradY(cylB(0.085, 0.128, H - 0.35, 10, 0, true), 0.7, 1), M(0, 0.35, 0), color); P(mat.metal, lathe([[0.085, 0], [0.06, 0.03], [0, 0.04]], 10), M(0, H, 0), color);
    const rhz = rHazard(); P(atlas.matte(rhz), setQuadUV(cyl(0.127, 0.131, 0.45, 10, 0, true), rhz), M(0, 0.95, 0));
    const ay0 = H - 0.5, ay1 = H - 0.28; const ay = x => ay0 + (ay1 - ay0) * (x / arm);
    P(mat.metal, rod([0, ay0, 0], [arm, ay1, 0], 0.058, 7, true), null, color); P(mat.metal, cyl(0.1, 0.1, 0.16, 10), M(0, ay0, 0), C.galvDark);
    P(mat.metal, rod([0, H - 0.03, 0], [arm * 0.52, ay(arm * 0.52) + 0.04, 0], 0.013, 4), null, C.galvDark);
    // vehicle head
    const hx = arm - 0.82, hy = ay(hx) - 0.36; const cols = { red: [[4.6, 0.07, 0.04], 0x34100d], yellow: [[4.6, 1.5, 0.05], 0x33250a], green: [[0.05, 3.6, 0.5], 0x0b2a1c] };
    P(mat.paint, gradY(rbox(1.3, 0.46, 0.22, { r: 0.06, n: 2, bottom: true }), 0.8, 1), M(hx, hy - 0.23, 0), C.signalGreen);
    P(mat.matte, box(1.4, 0.56, 0.008), M(hx, hy, -0.112), 0x101213);                          // back-board: dark face, yellow rim, dark rear
    P(mat.matte, box(1.46, 0.62, 0.006), M(hx, hy, -0.118), 0xb8962a); P(mat.matte, box(1.46, 0.62, 0.006), M(hx, hy, -0.124), 0x101213);
    for (const dx of [-0.45, 0.45]) P(mat.metal, rod([hx + dx, hy + 0.2, 0], [hx + dx, ay(hx + dx), 0], 0.018, 4), null, C.galvDark);
    const lights = []; let headPos = null;
    ['red', 'yellow', 'green'].forEach((k, i) => {
      const lx = hx + (i - 1) * 0.41; const active = k === state;
      P(active ? mat.glow : mat.matte, new THREE.CircleGeometry(0.135, 14), M(lx, hy, 0.114), active ? cols[k][0] : cols[k][1]);
      P(mat.skinless, arch(0.158, 0.2, 8), M(lx, hy, 0.21), 0x121415);
      if (active) { headPos = wp(m, lx, hy, 0.25); lights.push({ pos: wp(m, lx, hy, 0.5), color: cols[k][0].map(v => v / Math.max(...cols[k][0])), intensity: 4, distance: 9 }); }
    });
    // countdown box beside the head
    const cx0 = hx - 1.0, cr = rCount(countdown, state === 'green' ? '#35ff7a' : '#ff4630');
    P(mat.paint, gradY(rbox(0.46, 0.46, 0.2, { r: 0.05, n: 2, bottom: true }), 0.8, 1), M(cx0, hy - 0.23, 0), C.signalGreen);
    P(atlas.lit(cr), atlas.quad(cr, 0.36, 0.36), M(cx0, hy, 0.103)); P(mat.skinless, box(0.44, 0.012, 0.16), M(cx0, hy + 0.215, 0.17), 0x121415);
    P(mat.metal, rod([cx0, hy + 0.2, 0], [cx0, ay(cx0), 0], 0.018, 4), null, C.galvDark);
    if (ped) {
      const R = M(0, 0, 0, pedYaw); const Q = (material, geo, local, c) => P(material, geo, R.clone().multiply(local), c); const pr = rPed(pedState, countdown);
      Q(mat.metal, box(0.05, 0.05, 0.2), M(0, 2.72, 0.14), C.galvDark);
      Q(mat.paint, gradY(rbox(0.38, 0.76, 0.18, { r: 0.04, n: 2, bottom: true }), 0.8, 1), M(0, 2.34, 0.31), C.signalGreen);
      Q(atlas.lit(pr), atlas.quad(pr, 0.31, 0.68), M(0, 2.72, 0.403)); Q(mat.skinless, box(0.4, 0.012, 0.14), M(0, 3.105, 0.44), 0x121415); Q(mat.skinless, box(0.36, 0.01, 0.1), M(0, 2.72, 0.44), 0x121415);
      if (button) { Q(mat.paint, rbox(0.13, 0.2, 0.08, { r: 0.02, n: 1, bottom: true }), M(0, 1.15, 0.155), C.yellow); Q(mat.paint, cyl(0.028, 0.028, 0.03, 8).rotateX(Math.PI / 2), M(0, 1.21, 0.2), 0x2a2d30); Q(mat.chrome, cyl(0.014, 0.014, 0.04, 6).rotateX(Math.PI / 2), M(0, 1.21, 0.205), 0xd0d4d6); }
      const pl = V(0, 2.72, 0.7).applyMatrix4(R).applyMatrix4(m); lights.push({ pos: pl, color: pedState === 'green' ? [0.3, 1, 0.5] : [1, 0.25, 0.15], intensity: 1.5, distance: 5 });
    }
    return { lights, head: headPos };
  }

  // opts: { kind:'speed30'|'noParking'|'stop'|'slow'|'arrow', dir:'up'|'left'|'right', height=2.3 (centre), size=0.62, pole=true }
  function addRoadSign(b, m = ID, o = {}) {
    const { kind = 'speed30', dir = 'up', height: H = 2.3, size = 0.62, pole = true } = o; const P = P_(b, m); const r = rSign(kind, dir);
    const R = kind === 'slow' ? size * 0.62 : kind === 'stop' ? size * 0.54 : size / 2;
    const shape = () => (kind === 'slow' ? new THREE.CircleGeometry(R, 3, Math.PI / 2) : kind === 'stop' ? new THREE.CircleGeometry(R, 8, Math.PI / 8) : new THREE.CircleGeometry(R, 20));
    const cy = kind === 'slow' ? H - R * 0.12 : H;
    if (pole) {
      P(mat.metal, gradY(cylB(0.03, 0.03, H + R * 0.9, 8, 0), 0.7, 1), null, C.galv); P(mat.metal, lathe([[0.03, 0], [0.02, 0.02], [0, 0.025]], 8), M(0, H + R * 0.9, 0), C.galv);
      for (const dy of [-0.14, 0.14]) P(mat.metal, box(0.09, 0.035, 0.05), M(0, H + dy, 0.02), C.galvDark);
    }
    P(atlas.matte(r), setQuadUV(shape(), r), M(0, cy, 0.047)); P(mat.metal, shape(), M(0, cy, 0.043, Math.PI), 0x9aa0a4);
    return { face: wp(m, 0, cy, 0.05) };
  }

  // opts: { text='知更街', sub='Zhigeng St.', height=3.0, w=1.05, h=0.3, pole=true }
  function addStreetNameSign(b, m = ID, o = {}) {
    const { text = '知更街', sub = 'Zhigeng St.', height: H = 3.0, w = 1.05, h = 0.3, pole = true } = o; const P = P_(b, m);
    const r = reg(`street:${text}:${sub}`, 512, Math.round(512 * h / w), (ctx, W, Hh) => {
      ctx.fillStyle = '#1b7a4e'; ctx.fillRect(0, 0, W, Hh); ctx.strokeStyle = '#f2f4ee'; ctx.lineWidth = Hh * 0.045; roundRect(ctx, Hh * 0.06, Hh * 0.06, W - Hh * 0.12, Hh - Hh * 0.12, Hh * 0.08); ctx.stroke();
      const n = [...text].length; const fs = Math.min(Hh * 0.5, W * 0.8 / n); ctx.font = `900 ${fs}px ${FONT.sans}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f6f8f2';
      const cell = fs * 1.22; [...text].forEach((ch, i) => ctx.fillText(ch, W / 2 + (i - (n - 1) / 2) * cell, Hh * 0.4));
      txt(ctx, sub, W / 2, Hh * 0.78, Hh * 0.17, '#f6f8f2', { weight: 500 }); grime(ctx, W, Hh, 0.1);
    }, text + sub);
    if (pole) { P(mat.metal, gradY(cylB(0.035, 0.035, H + h * 0.75, 8, 0), 0.7, 1), null, C.galv); P(mat.metal, lathe([[0.035, 0], [0.024, 0.025], [0, 0.03]], 8), M(0, H + h * 0.75, 0), C.galv); }
    const px = 0.06 + w / 2;
    P(mat.metal, box(w + 0.03, h + 0.03, 0.02), M(px, H, 0), C.galvDark);
    for (const dy of [-h * 0.3, h * 0.3]) P(mat.metal, box(0.1, 0.03, 0.05), M(0.03, H + dy, 0), C.galvDark);
    P(atlas.matte(r), atlas.quad(r, w, h), M(px, H, 0.0115)); P(atlas.matte(r), atlas.quad(r, w, h), M(px, H, -0.0115, Math.PI));
    return { center: wp(m, px, H, 0) };
  }

  // Orange road mirror. opts: { height=2.7, r=0.4, tilt=0.16, yaw=0, double=false, color }
  function addConvexMirror(b, m = ID, o = {}) {
    const { height: H = 2.7, r = 0.4, tilt = 0.16, yaw = 0, double = false, color = C.orange } = o; const P = P_(b, m);
    P(mat.paint, gradY(cylB(0.036, 0.036, H + r + 0.1, 8, 0), 0.7, 1), null, color); P(mat.paint, lathe([[0.036, 0], [0.025, 0.025], [0, 0.03]], 8), M(0, H + r + 0.1, 0), color);
    P(mat.concrete, cylB(0.09, 0.11, 0.06, 8, 1), null, PAL.concreteDark);
    const head = (ry, dx) => {
      const base = M(dx, H, 0, ry, tilt); const Q = (material, geo, local, c) => P(material, geo, base.clone().multiply(local), c);
      const Rm = r * 2.3, th = Math.asin(r / Rm);
      Q(mat.chrome, new THREE.SphereGeometry(Rm, 14, 3, 0, TAU, 0, th).rotateX(Math.PI / 2), M(0, 0, 0.16 - Rm * Math.cos(th)), 0xe4eaee);
      Q(mat.paint, gradY(lathe([[r * 0.5, -0.1], [r + 0.03, -0.02], [r + 0.038, 0.015], [r + 0.012, 0.03], [r - 0.004, 0.022]], 16, { capStart: true }).rotateX(Math.PI / 2), 0.75, 1), M(0, 0, 0.14), color);
      Q(mat.skinless, new THREE.CylinderGeometry(r + 0.045, r + 0.045, 0.13, 10, 1, true, Math.PI * 0.7, Math.PI * 0.6).rotateX(Math.PI / 2), M(0, 0, 0.2), color);
      Q(mat.metal, box(0.05, 0.12, 0.1), M(0, 0, 0.045), C.galvDark);
    };
    if (double) { P(mat.paint, rod([-(r + 0.06), H, 0], [r + 0.06, H, 0], 0.03, 6, true), M(0, 0, 0, yaw), color); head(yaw + 0.45, -(r + 0.06) * Math.cos(yaw)); head(yaw - 0.45, (r + 0.06) * Math.cos(yaw)); } else head(yaw, 0);
  }

  // Rural bus stop flag. opts: { name='知更街口', routes=['12','雨5','山線'], height=2.55 }
  function addBusStop(b, m = ID, o = {}) {
    const { name = '知更街口', routes = ['12', '雨5', '山線'], height: H = 2.55 } = o; const P = P_(b, m);
    const rd = reg('bus:disc:' + name, 256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#f4f3ec'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#1f5fae'; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.47, 0, 7); ctx.fill(); ctx.fillStyle = '#f4f3ec'; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.4, 0, 7); ctx.fill();
      ctx.fillStyle = '#1f5fae'; roundRect(ctx, w * 0.3, h * 0.2, w * 0.4, h * 0.27, w * 0.05); ctx.fill(); ctx.fillStyle = '#cfe6f6'; roundRect(ctx, w * 0.33, h * 0.24, w * 0.34, h * 0.1, 4); ctx.fill();
      ctx.fillStyle = '#f2c230'; ctx.fillRect(w * 0.33, h * 0.39, w * 0.06, h * 0.035); ctx.fillRect(w * 0.61, h * 0.39, w * 0.06, h * 0.035); ctx.fillStyle = '#15171a'; ctx.beginPath(); ctx.arc(w * 0.38, h * 0.48, w * 0.035, 0, 7); ctx.arc(w * 0.62, h * 0.48, w * 0.035, 0, 7); ctx.fill();
      txt(ctx, '公車站', w / 2, h * 0.62, h * 0.12, '#1f5fae'); txt(ctx, name, w / 2, h * 0.76, h * 0.085, '#20242a'); grime(ctx, w, h, 0.1);
    }, '公車站' + name);
    const rb = reg('bus:board:' + name + routes.join(), 256, 384, (ctx, w, h) => {
      ctx.fillStyle = '#f1f1ea'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#1f5fae'; ctx.fillRect(0, 0, w, h * 0.17); txt(ctx, name, w / 2, h * 0.09, h * 0.085, '#ffffff');
      routes.forEach((rt, i) => { const y = h * (0.26 + i * 0.2); ctx.fillStyle = ['#d2382a', '#2c8a5c', '#e08a1e'][i % 3]; roundRect(ctx, w * 0.07, y - h * 0.055, w * 0.3, h * 0.11, 8); ctx.fill(); txt(ctx, rt, w * 0.22, y + 1, h * 0.062, '#ffffff'); ctx.fillStyle = '#5a6066'; for (let k = 0; k < 3; k++) ctx.fillRect(w * 0.43, y - h * 0.04 + k * h * 0.035, w * (0.48 - k * 0.07), h * 0.012); });
      txt(ctx, '雨天路滑 小心上下車', w / 2, h * 0.92, h * 0.05, '#40464c', { weight: 500 }); ctx.strokeStyle = '#8a9096'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4); grime(ctx, w, h, 0.12);
    }, name + routes.join('') + '雨天路滑小心上下車');
    P(mat.concrete, gradY(lathe([[0.3, 0], [0.3, 0.1], [0.24, 0.15], [0.06, 0.17]], 12), 0.7, 1), null, PAL.concrete);
    P(mat.paint, gradY(cylB(0.028, 0.028, H, 8, 0), 0.7, 1), null, 0x2a66ad);
    P(mat.paint, cyl(0.3, 0.3, 0.03, 20).rotateX(Math.PI / 2), M(0, H + 0.24, 0), 0x2a66ad);
    for (const s of [1, -1]) P(atlas.matte(rd), setQuadUV(new THREE.CircleGeometry(0.285, 20), rd), M(0, H + 0.24, s * 0.0165, s > 0 ? 0 : Math.PI));
    P(mat.paint, rbox(0.46, 0.66, 0.035, { r: 0.012, n: 1, bottom: true }), M(0, 1.2, 0.045), 0x2a66ad);
    P(atlas.matte(rb), atlas.quad(rb, 0.42, 0.62), M(0, 1.53, 0.064)); P(mat.skinless, box(0.5, 0.012, 0.12), M(0, 1.875, 0.06, 0, 0.25), 0x2a66ad);
  }

  // ---- 4. kerbside --------------------------------------------------------------------------------------------------
  function addHydrant(b, m = ID, o = {}) {
    const { color = C.red } = o; const P = P_(b, m);
    P(mat.paint, gradY(lathe([[0.15, 0], [0.15, 0.03], [0.095, 0.05], [0.088, 0.4], [0.108, 0.42], [0.108, 0.5], [0.088, 0.52], [0.082, 0.62], [0.05, 0.7], [0.034, 0.72], [0.034, 0.765], [0, 0.775]], 9), 0.62, 1.05), null, color);
    const out = (ry, r, len) => { P(mat.paint, cyl(r, r, len, 7).rotateX(Math.PI / 2), M(0, 0.46, 0, ry).multiply(M(0, 0, 0.088 + len / 2)), color); P(mat.paint, cyl(r * 0.62, r * 0.62, 0.03, 5, 0, true).rotateX(Math.PI / 2), M(0, 0.46, 0, ry).multiply(M(0, 0, 0.088 + len + 0.012)), 0x8f1d15); P(mat.paint, new THREE.CircleGeometry(r * 0.62, 5), M(0, 0.46, 0, ry).multiply(M(0, 0, 0.088 + len + 0.027)), 0x8f1d15); };
    out(0, 0.062, 0.075); out(Math.PI / 2, 0.047, 0.07); out(-Math.PI / 2, 0.047, 0.07);
  }

  // Green (ordinary) + red (prompt / air) post boxes. opts: { gap=0.06 }
  function addMailboxes(b, m = ID, o = {}) {
    const { gap = 0.06 } = o; const P = P_(b, m);
    const art = (key, bg, a, bname) => reg('mail:' + key, 256, 352, (ctx, w, h) => {
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      txt(ctx, a.title, w / 2, h * 0.09, h * 0.085, '#f6f3e6');
      a.slots.forEach((s, i) => { const x = w * (0.08 + i * 0.44); ctx.fillStyle = '#f6f3e6'; roundRect(ctx, x, h * 0.17, w * 0.4, h * 0.1, 5); ctx.fill(); txt(ctx, s, x + w * 0.2, h * 0.223, h * 0.07, bname); ctx.fillStyle = '#0d0e10'; roundRect(ctx, x, h * 0.355, w * 0.4, h * 0.05, 6); ctx.fill(); });
      ctx.fillStyle = '#f2efe2'; roundRect(ctx, w * 0.2, h * 0.47, w * 0.6, h * 0.2, 6); ctx.fill(); txt(ctx, '收信時間', w / 2, h * 0.52, h * 0.052, '#30343a', { weight: 500 }); ctx.fillStyle = '#6a7076'; for (let k = 0; k < 3; k++) ctx.fillRect(w * 0.27, h * (0.565 + k * 0.03), w * 0.46, h * 0.01);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; roundRect(ctx, w * 0.07, h * 0.42, w * 0.86, h * 0.53, 8); ctx.stroke();
      ctx.fillStyle = '#c9ccc8'; ctx.beginPath(); ctx.arc(w * 0.84, h * 0.8, w * 0.035, 0, 7); ctx.fill(); ctx.fillStyle = '#17191b'; ctx.fillRect(w * 0.835, h * 0.785, w * 0.01, h * 0.03);
      grime(ctx, w, h, 0.16);
    }, a.title + a.slots.join('') + '收信時間');
    const emblem = (key, bg) => reg('mail:emblem:' + key, 96, 96, (ctx, w, h) => { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#f6f3e6'; ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.42, 0, 7); ctx.fill(); txt(ctx, '郵', w / 2, h * 0.53, h * 0.56, bg); }, '郵');
    const one = (x, color, css, key, a) => {
      const Q = (material, geo, local, c) => P(material, geo, M(x, 0, 0).multiply(local || ID), c);
      Q(mat.paint, gradY(rbox(0.34, 0.4, 0.3, { r: 0.03, n: 2 }), 0.55, 0.9), null, color);
      Q(mat.paint, gradY(rbox(0.48, 0.62, 0.42, { r: 0.045, n: 2, bottom: true, top: false }), 0.8, 1), M(0, 0.4, 0), color);
      Q(mat.paint, arch(0.24, 0.42, 12, false), M(0, 1.02, 0), color);
      const r = art(key, css, a, css); Q(atlas.matte(r), atlas.quad(r, 0.42, 0.578), M(0, 0.4 + 0.31, 0.2115));
      const e = emblem(key, css); Q(atlas.matte(e), setQuadUV(new THREE.CircleGeometry(0.1, 14), e), M(0, 1.115, 0.2115));
      Q(mat.paint, box(0.44, 0.02, 0.09), M(0, 0.822, 0.245, 0, 0.35), color);     // rain hood over the slots
    };
    one(-(0.24 + gap / 2), C.postGreen, '#1f7a4d', 'green', { title: '普通郵件', slots: ['本埠', '外埠'] });
    one(0.24 + gap / 2, C.red, '#c0281c', 'red', { title: '限時郵件', slots: ['限時', '航空'] });
  }

  // opts: { kind:'steel'|'flex'|'stone', h }
  function addBollard(b, m = ID, o = {}) {
    const { kind = 'steel' } = o; const P = P_(b, m);
    if (kind === 'flex') {
      const h = o.h || 0.78; P(mat.rubber, gradY(lathe([[0.11, 0], [0.11, 0.035], [0.06, 0.07]], 8), 0.7, 1), null, 0x1c1d1f);
      P(mat.plastic, gradY(cylB(0.04, 0.042, h - 0.07, 8, 0, true), 0.75, 1), M(0, 0.07, 0), C.orange); P(mat.plastic, lathe([[0.04, 0], [0.03, 0.02], [0, 0.028]], 8), M(0, h, 0), C.orange);
      for (const y of [h - 0.16, h - 0.34]) P(mat.paint, cyl(0.0425, 0.0432, 0.09, 8, 0, true), M(0, y, 0), 0xf2f2ec);
    } else if (kind === 'stone') {
      const h = o.h || 0.55; P(mat.concrete, gradY(lathe([[0.17, 0], [0.16, 0.06], [0.13, h * 0.55], [0.15, h * 0.72], [0.14, h * 0.9], [0.07, h], [0, h + 0.005]], 10), 0.62, 1.05), null, PAL.concreteWarm);
    } else {
      const h = o.h || 0.9; P(mat.metal, gradY(lathe([[0.085, 0], [0.085, 0.02], [0.057, 0.035], [0.057, h - 0.03], [0.04, h], [0, h + 0.012]], 10), 0.65, 1), null, C.galv);
      P(mat.paint, lathe([[0.0585, h - 0.26], [0.0585, h - 0.14]], 10), null, C.yellow);
    }
  }

  // opts: { h=0.7, color=orange }
  function addTrafficCone(b, m = ID, o = {}) {
    const { h = 0.7, color = 0xe8551e } = o; const P = P_(b, m); const r = y => 0.135 - 0.105 * (y / h);
    P(mat.rubber, gradY(rbox(0.36, 0.035, 0.36, { r: 0.04, n: 1 }), 0.7, 1), null, 0xcf4a18);
    P(mat.plastic, gradY(lathe([[0.15, 0.03], [r(0.05), 0.05], [r(h), h], [0, h + 0.004]], 10), 0.72, 1.05), null, color);
    for (const [y0, y1] of [[h * 0.36, h * 0.52], [h * 0.64, h * 0.75]]) P(mat.paint, lathe([[r(y0) + 0.002, y0], [r(y1) + 0.002, y1]], 10), null, 0xf2f2ec);
  }

  // Pedestrian railing along local X, centred. opts: { length=2, h=1.0, color, bars=false }
  function addGuardRail(b, m = ID, o = {}) {
    const { length: L = 2, h = 1.0, color = 0x3f7d68, bars = false } = o; const P = P_(b, m);
    const n = Math.max(1, Math.round(L / 2)); const step = L / n;
    for (let i = 0; i <= n; i++) { const x = -L / 2 + i * step; P(mat.metal, gradY(cylB(0.032, 0.032, h + 0.02, 8, 0, true), 0.65, 1), M(x, 0, 0), color); P(mat.metal, lathe([[0.032, 0], [0.036, 0.012], [0.022, 0.035], [0, 0.04]], 8), M(x, h + 0.02, 0), color); P(mat.metal, cylB(0.06, 0.065, 0.02, 8), M(x, 0, 0), C.galvDark); }
    P(mat.metal, rod([-L / 2, h - 0.05, 0], [L / 2, h - 0.05, 0], 0.028, 6), null, color);
    P(mat.metal, rod([-L / 2, 0.2, 0], [L / 2, 0.2, 0], 0.02, 5), null, color);
    if (bars) { const k = Math.round(L / 0.14); for (let i = 1; i < k; i++) { const x = -L / 2 + i * L / k; if (Math.abs(((x + L / 2) / step) % 1) < 0.04) continue; P(mat.metal, rod([x, 0.2, 0], [x, h - 0.05, 0], 0.009, 3), null, color); } }
    else P(mat.metal, rod([-L / 2, 0.58, 0], [L / 2, 0.58, 0], 0.02, 5), null, color);
  }

  // ---- 5. machines --------------------------------------------------------------------------------------------------
  // opts: { variant=0..2, w=1.0, h=1.85, d=0.74 } → { lights }
  function addVendingMachine(b, m = ID, o = {}) {
    const { variant = 0, w = 1.0, h = 1.85, d = 0.74 } = o; const v = VEND[variant % VEND.length]; const P = P_(b, m); const f = d / 2;
    const rt = reg('vend:top:' + variant, 512, 512, (ctx, W, H) => paintVendTop(ctx, W, H, v), v.name + '冷熱');
    const rl = reg('vend:low:' + variant, 512, 360, (ctx, W, H) => paintVendLow(ctx, W, H, v), v.slogan + '投幣口取出清涼解渴溫暖好喝');
    P(mat.rubber, rbox(w - 0.06, 0.07, d - 0.06, { r: 0.02, n: 1 }), null, 0x202326);
    P(mat.paint, gradY(rbox(w, h - 0.06, d, { r: 0.035, n: 2 }), 0.72, 1), M(0, 0.06, 0), v.shell);
    const fw = w - 0.1; P(mat.paint, box(fw + 0.05, h - 0.2, 0.02), M(0, 0.06 + (h - 0.06) / 2 + 0.01, f + 0.006), 0x2a2e32);               // door frame
    P(atlas.lit(rt), atlas.quad(rt, fw, fw), M(0, h - 0.1 - fw / 2, f + 0.018));
    const lh = h - 0.2 - fw - 0.06; P(atlas.matte(rl), atlas.quad(rl, fw, lh), M(0, 0.14 + lh / 2, f + 0.018));
    P(mat.glass, quad(fw - 0.02, fw * 0.83), M(0, h - 0.1 - fw * 0.575, f + 0.024), 0xdfeef2);
    P(mat.paint, gradY(rbox(w + 0.02, 0.05, 0.12, { r: 0.015, n: 1, bottom: true }), 0.8, 1), M(0, h - 0.05, f + 0.02), v.shell);            // top hood
    P(mat.chrome, box(0.1, 0.03, 0.04), M(w * 0.33, 0.14 + lh * 0.3, f + 0.03), 0xc8ccd0);                                               // coin return cup
    for (const s of [-1, 1]) P(mat.paint, quad(d * 0.7, 0.16), M(s * (w / 2 + 0.002), h * 0.72, 0, s * Math.PI / 2), variant === 0 ? 0x1f6fc4 : 0xf2efe2);
    return { lights: [{ pos: wp(m, 0, h * 0.68, f + 0.45), color: [0.9, 0.96, 1.0], intensity: 3.2, distance: 5.5 }] };
  }

  // 夾娃娃機. opts: { variant=0..2, w=0.78, h=1.9, d=0.8, seed } → { lights }
  function addClawMachine(b, m = ID, o = {}) {
    const { variant = 0, w = 0.78, h = 1.9, d = 0.8, seed = 1 } = o; const v = CLAW[variant % CLAW.length]; const P = P_(b, m); const f = d / 2; const rng = new RNG(seed * 13 + variant);
    const rArt = reg('claw:art:' + variant, 384, 320, (ctx, W, H) => {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, v.a); g.addColorStop(1, v.b); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); const r = new RNG(variant + 5);
      for (let i = 0; i < 16; i++) star(ctx, r.range(0, W), r.range(0, H), r.range(6, 20), 'rgba(255,255,255,0.5)');
      ctx.lineWidth = H * 0.05; ctx.strokeStyle = 'rgba(60,20,40,0.55)'; ctx.font = `900 ${H * 0.3}px ${FONT.sans}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.strokeText(v.name, W / 2, H * 0.27); ctx.fillStyle = v.ink; ctx.fillText(v.name, W / 2, H * 0.27);
      ctx.fillStyle = '#14161a'; roundRect(ctx, W * 0.08, H * 0.56, W * 0.42, H * 0.36, 10); ctx.fill(); ctx.fillStyle = 'rgba(160,170,180,0.4)'; roundRect(ctx, W * 0.1, H * 0.59, W * 0.38, H * 0.3, 7); ctx.fill(); txt(ctx, '取物口', W * 0.29, H * 0.74, H * 0.075, 'rgba(255,255,255,0.85)', { weight: 500 });
      ctx.fillStyle = '#d0d4d6'; roundRect(ctx, W * 0.62, H * 0.56, W * 0.28, H * 0.3, 8); ctx.fill(); ctx.fillStyle = '#22262a'; roundRect(ctx, W * 0.74, H * 0.62, W * 0.035, H * 0.12, 3); ctx.fill(); txt(ctx, '10元', W * 0.76, H * 0.8, H * 0.06, '#30343a'); grime(ctx, W, H, 0.12);
    }, v.name + '取物口元');
    const rMq = reg('claw:mq:' + variant, 384, 96, (ctx, W, H) => { const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, v.b); g.addColorStop(0.5, v.a); g.addColorStop(1, v.b); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) star(ctx, (i + 0.5) * W / 9, i % 2 ? H * 0.22 : H * 0.8, H * 0.1, 'rgba(255,255,255,0.75)'); txt(ctx, v.name, W / 2, H * 0.52, H * 0.62, '#ffffff'); }, v.name);
    const rBg = reg('claw:bg:' + variant, 128, 128, (ctx, W, H) => { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffffff'); g.addColorStop(1, v.a); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); const r = new RNG(variant + 9); for (let i = 0; i < 14; i++) star(ctx, r.range(0, W), r.range(0, H), r.range(4, 10), 'rgba(255,255,255,0.8)'); });
    const yb = 0.8, yg = 1.66;                                                // top of base, top of glass box
    P(mat.rubber, rbox(w - 0.05, 0.06, d - 0.05, { r: 0.02, n: 1 }), null, 0x202326);
    P(mat.paint, gradY(rbox(w, yb - 0.05, d, { r: 0.035, n: 2 }), 0.7, 1), M(0, 0.05, 0), v.shell);
    P(atlas.matte(rArt), atlas.quad(rArt, w - 0.1, 0.58), M(0, 0.4, f + 0.004));
    P(mat.paint, gradY(box(w, 0.07, 0.2), 0.8, 1), M(0, yb - 0.005, f + 0.06, 0, 0.3), v.trim);                                // sloped control deck
    P(mat.metal, rod([-0.14, yb + 0.01, f + 0.07], [-0.15, yb + 0.12, f + 0.09], 0.009, 5), null, 0x2a2d30); P(mat.paint, sph(0.028, 6, 5), M(-0.15, yb + 0.13, f + 0.092), 0xd2382a);
    P(mat.glow, cyl(0.03, 0.03, 0.02, 8).rotateX(0.3), M(0.1, yb + 0.035, f + 0.08), [2.2, 0.5, 0.25]); P(mat.chrome, box(0.07, 0.008, 0.05), M(0.26, yb + 0.03, f + 0.075, 0, 0.3), 0xc8ccd0);
    P(mat.plastic, box(w - 0.06, 0.02, d - 0.06), M(0, yb + 0.01, 0), v.trim);                                              // prize floor
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P(mat.paint, box(0.045, yg - yb, 0.045), M(sx * (w / 2 - 0.0225), (yg + yb) / 2, sz * (f - 0.0225)), v.trim);
    P(atlas.lit(rBg), atlas.quad(rBg, w - 0.09, yg - yb), M(0, (yg + yb) / 2, -f + 0.05));
    P(mat.glass, quad(w - 0.09, yg - yb), M(0, (yg + yb) / 2, f - 0.02), 0xe6f2f4);
    for (const s of [-1, 1]) P(mat.glass, quad(d - 0.09, yg - yb), M(s * (w / 2 - 0.02), (yg + yb) / 2, 0, s * Math.PI / 2), 0xe6f2f4);
    for (const s of [-1, 1]) P(mat.glow, box(0.012, yg - yb - 0.06, 0.012), M(s * (w / 2 - 0.055), (yg + yb) / 2, f - 0.055), [2.4, 2.3, 2.2]);
    const plush = [0xf7b6c8, 0xf9d976, 0x9fd6f2, 0xb8e6a4, 0xd9c2f0, 0xf4a27c, 0xf2f0e6, 0x8ec9c0];
    for (let i = 0; i < 7; i++) {
      const px = rng.range(-w / 2 + 0.14, w / 2 - 0.14), pz = rng.range(-f + 0.16, f - 0.14), pr = rng.range(0.075, 0.105), py = yb + 0.02 + pr * 0.85 + (i > 4 ? 0.12 : 0), col = plush[i % plush.length], ry = rng.range(0, 6.3);
      P(mat.matte, gradY(sph(pr, 7, 5), 0.75, 1.05), M(px, py, pz, ry, 0, 0, 1, 0.9, 1), col);
      for (const s of [-1, 1]) P(mat.matte, sph(pr * 0.34, 5, 3), M(px, py, pz, ry).multiply(M(s * pr * 0.6, pr * 0.72, 0)), col);
    }
    P(mat.paint, gradY(rbox(w, h - yg, d, { r: 0.035, n: 2 }), 0.85, 1), M(0, yg, 0), v.shell);
    P(atlas.lit(rMq), atlas.quad(rMq, w - 0.08, h - yg - 0.06), M(0, (h + yg) / 2, f + 0.004));
    const cxp = rng.range(-0.12, 0.12), czp = rng.range(-0.1, 0.1), cy = yg - 0.3;
    P(mat.chrome, rod([cxp, yg, czp], [cxp, cy, czp], 0.006, 4), null, 0xc8ccd0); P(mat.chrome, cyl(0.03, 0.022, 0.05, 6), M(cxp, cy, czp), 0xc8ccd0);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3; P(mat.chrome, rod([cxp + Math.cos(a) * 0.02, cy - 0.02, czp + Math.sin(a) * 0.02], [cxp + Math.cos(a) * 0.075, cy - 0.11, czp + Math.sin(a) * 0.075], 0.006, 3), null, 0xc8ccd0); P(mat.chrome, rod([cxp + Math.cos(a) * 0.075, cy - 0.11, czp + Math.sin(a) * 0.075], [cxp + Math.cos(a) * 0.04, cy - 0.17, czp + Math.sin(a) * 0.04], 0.006, 3), null, 0xc8ccd0); }
    return { lights: [{ pos: wp(m, 0, 1.3, f + 0.4), color: v.light, intensity: 2.6, distance: 4.5 }] };
  }

  // 扭蛋機 rack. opts: { cols=3, rows=2, seed=1 }
  function addGashaponRack(b, m = ID, o = {}) {
    const { cols = 3, rows = 2, seed = 1 } = o; const P = P_(b, m); const uw = 0.31, uh = 0.54, ud = 0.3; const W = cols * uw + 0.04;
    P(mat.metal, gradY(rbox(W, 0.1, ud + 0.06, { r: 0.02, n: 1 }), 0.6, 1), M(0, 0.03, 0), 0x3a3f44);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P(mat.rubber, cyl(0.03, 0.03, 0.03, 8).rotateZ(Math.PI / 2), M(sx * (W / 2 - 0.06), 0.03, sz * 0.12), 0x17191b);
    const card = k => reg('gasha:' + k, 160, 150, (ctx, w, h) => {
      const g = GASHA[k]; ctx.fillStyle = g.bg; ctx.fillRect(0, 0, w, h); const r = new RNG(k * 9 + 2);
      for (let i = 0; i < 9; i++) { const x = r.range(w * 0.1, w * 0.9), y = r.range(h * 0.42, h * 0.92), rr = w * 0.1; ctx.fillStyle = r.pick(g.balls); ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(x, y, rr, Math.PI, 0); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.moveTo(x - rr, y); ctx.lineTo(x + rr, y); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; roundRect(ctx, w * 0.06, h * 0.05, w * 0.88, h * 0.3, 8); ctx.fill(); txt(ctx, g.title, w / 2, h * 0.21, h * 0.2, g.ink);
      ctx.fillStyle = '#e23b2e'; ctx.beginPath(); ctx.arc(w * 0.84, h * 0.84, w * 0.13, 0, 7); ctx.fill(); txt(ctx, '50', w * 0.84, h * 0.845, h * 0.13, '#ffffff');
    }, GASHA[k].title);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const k = (r * cols + c + seed) % GASHA.length; const g = GASHA[k]; const x = (c - (cols - 1) / 2) * uw, y = 0.13 + r * uh; const Q = (material, geo, local, col) => P(material, geo, M(x, y, 0).multiply(local || ID), col);
      Q(mat.plastic, gradY(rbox(uw - 0.012, uh * 0.46, ud, { r: 0.02, n: 1, top: false }), 0.75, 1), null, g.body);
      Q(mat.plastic, gradY(rbox(uw - 0.012, uh * 0.54 - 0.008, ud, { r: 0.02, n: 1 }), 0.9, 1), M(0, uh * 0.46, 0), 0xf0f0ea);
      const cr = card(k); Q(atlas.matte(cr), atlas.quad(cr, uw - 0.05, uh * 0.46), M(0, uh * 0.73, ud / 2 + 0.003)); Q(mat.glass, quad(uw - 0.05, uh * 0.46), M(0, uh * 0.73, ud / 2 + 0.007), 0xe6f2f4);
      Q(mat.plastic, gradY(cyl(0.05, 0.055, 0.035, 10).rotateX(Math.PI / 2), 0.8, 1), M(-0.04, uh * 0.27, ud / 2 + 0.017), 0xdadcd6); Q(mat.plastic, box(0.085, 0.022, 0.03), M(-0.04, uh * 0.27, ud / 2 + 0.045, 0, 0, 0.5), 0x8a9096);
      Q(mat.matte, quad(0.09, 0.085), M(0.085, uh * 0.14, ud / 2 + 0.003), 0x15171a); Q(mat.chrome, box(0.035, 0.05, 0.008), M(0.085, uh * 0.34, ud / 2 + 0.004), 0xc8ccd0);
    }
    const top = 0.13 + rows * uh; const rs = reg('gasha:sign', 384, 80, (ctx, w, h) => { ctx.fillStyle = '#ffd23a'; ctx.fillRect(0, 0, w, h); for (let i = 0; i < 7; i++) star(ctx, (i + 0.5) * w / 7, i % 2 ? h * 0.25 : h * 0.78, h * 0.1, '#ff7a9c'); txt(ctx, '扭蛋樂園', w / 2, h * 0.52, h * 0.6, '#c8281e'); }, '扭蛋樂園');
    P(mat.paint, rbox(W, 0.16, 0.05, { r: 0.015, n: 1 }), M(0, top, ud / 2 - 0.04), 0xd9a520); P(atlas.matte(rs), atlas.quad(rs, W - 0.04, 0.13), M(0, top + 0.08, ud / 2 - 0.012));
  }

  // ---- 6. building attachments ---------------------------------------------------------------------------------------------
  // Split-type outdoor unit. Origin: on the wall at the centre-bottom of the unit; body sits 0.1 m off the wall.
  // opts: { w=0.8, h=0.55, d=0.3, bracket=true, pipe:'down'|'up'|'left'|'right'|null, pipeLen=1.2, color, old=false }
  function addACUnit(b, m = ID, o = {}) {
    const { w = 0.8, h = 0.55, d = 0.3, bracket = true, pipe = 'down', pipeLen = 1.2, color = C.ivory, old = false } = o; const P = P_(b, m); const gap = 0.1, zc = gap + d / 2, zf = gap + d;
    const rf = reg('ac:front:' + (old ? 1 : 0), 256, 176, (ctx, W, H) => {
      ctx.fillStyle = old ? '#cfc9b4' : '#e4e1d4'; ctx.fillRect(0, 0, W, H); const cx = W * 0.36, cy = H * 0.5, R = H * 0.42;
      ctx.fillStyle = '#23272a'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(150,158,160,0.5)'; ctx.lineWidth = 5; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(cx, cy, R * 0.75, R * 0.26, i * Math.PI / 3, 0, 7); ctx.stroke(); }   // fan blades
      ctx.strokeStyle = old ? '#b9b39c' : '#d6d3c4'; ctx.lineWidth = 2; for (let k = 1; k <= 6; k++) { ctx.beginPath(); ctx.arc(cx, cy, R * k / 6.3, 0, 7); ctx.stroke(); }
      ctx.lineWidth = 3; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4; ctx.beginPath(); ctx.moveTo(cx - Math.cos(a) * R, cy - Math.sin(a) * R); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke(); }
      ctx.fillStyle = old ? '#b9b39c' : '#d6d3c4'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.16, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(60,64,60,0.45)'; ctx.lineWidth = 2; for (let k = 0; k < 9; k++) { const y = H * (0.14 + k * 0.085); ctx.beginPath(); ctx.moveTo(W * 0.72, y); ctx.lineTo(W * 0.95, y); ctx.stroke(); }
      txt(ctx, '涼風', W * 0.835, H * 0.9, H * 0.075, '#5a6268', { weight: 500 });
      if (old) { ctx.fillStyle = 'rgba(140,84,44,0.32)'; for (let k = 0; k < 7; k++) ctx.fillRect(W * (0.05 + k * 0.14), H * 0.72, W * 0.02, H * 0.28); }
      grime(ctx, W, H, old ? 0.3 : 0.16);
    }, '涼風');
    P(mat.paint, gradY(rbox(w, h, d, { r: 0.025, n: 2, bottom: true }), 0.78, 1), M(0, 0, zc), color);
    P(atlas.matte(rf), atlas.quad(rf, w - 0.05, h - 0.05), M(0, h / 2, zf + 0.002));
    P(mat.paint, lathe([[h * 0.39, 0], [h * 0.41, 0.012], [h * 0.37, 0.016]], 12).rotateX(Math.PI / 2), M(-(w - 0.05) * 0.14, h / 2, zf), color);
    P(mat.plastic, rbox(0.07, h * 0.5, d * 0.55, { r: 0.012, n: 1, bottom: true }), M(w / 2 + 0.03, h * 0.08, zc), 0xc9c5b6);                // valve cover
    for (const sx of [-1, 1]) P(mat.rubber, box(0.06, 0.03, d * 0.9), M(sx * w * 0.32, -0.015, zc), 0x26292c);                               // feet
    if (bracket) for (const sx of [-1, 1]) { const x = sx * w * 0.32; P(mat.metal, rod([x, -0.04, 0], [x, -0.04, zf + 0.02], 0.014, 4, true), null, C.galv); P(mat.metal, rod([x, -0.34, 0.006], [x, -0.05, zf - 0.04], 0.012, 4), null, C.galv); P(mat.metal, rod([x, -0.36, 0.006], [x, 0.02, 0.006], 0.012, 4), null, C.galv); }
    if (pipe) {
      const sx = w / 2 + 0.06, sy = h * 0.2; const dirs = { down: [0, -1], up: [0, 1], left: [-1, 0], right: [1, 0] }[pipe] || [0, -1];
      const pts = [V(sx, sy, zc), V(sx + 0.05, sy, zc * 0.5), V(sx + 0.07, sy, 0.035), V(sx + 0.07 + dirs[0] * 0.12, sy + dirs[1] * 0.12, 0.03), V(sx + 0.07 + dirs[0] * pipeLen, sy + dirs[1] * pipeLen, 0.03)];
      P(mat.plastic, pathTube(pts, 0.026, 5), null, 0xd8d5c8);
      P(mat.plastic, pathTube([V(sx - 0.02, sy - 0.02, zc), V(sx + 0.0, -0.1, zc - 0.03), V(sx + 0.02, -0.42, zc - 0.07), V(sx + 0.01, -0.62, zc - 0.06)], 0.008, 3), null, 0x9aa0a0);      // drain hose
    }
    return { top: wp(m, 0, h, zc) };
  }

  // Classic rooftop stainless water tower. Origin: roof surface. opts: { r=0.6, tankH=1.45, legH=1.1, ladder=true, pump=true }
  function addWaterTower(b, m = ID, o = {}) {
    const { r = 0.6, tankH = 1.45, legH = 1.1, ladder = true, pump = true } = o; const P = P_(b, m); const s = r * 0.76; const th = tankH;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { P(mat.metal, gradY(boxB(0.05, legH, 0.05), 0.6, 1), M(sx * s, 0, sz * s), C.galv); P(mat.metal, boxB(0.12, 0.012, 0.12), M(sx * s, 0, sz * s), C.galvDark); }
    for (const y of [legH - 0.025, legH * 0.38]) { for (const sz of [-1, 1]) P(mat.metal, box(2 * s + 0.05, 0.05, 0.035), M(0, y, sz * s), C.galv); for (const sx of [-1, 1]) P(mat.metal, box(0.035, 0.05, 2 * s + 0.05), M(sx * s, y, 0), C.galv); }
    for (const sz of [-1, 1]) P(mat.metal, rod([-s, legH * 0.4, sz * s], [s, legH - 0.04, sz * s], 0.011, 4), null, C.galvDark);
    for (const sx of [-1, 1]) P(mat.metal, rod([sx * s, legH * 0.4, s], [sx * s, legH - 0.04, -s], 0.011, 4), null, C.galvDark);
    const rib = 0.02; const prof = [[0, 0.02], [r * 0.55, 0.0], [r - 0.03, 0.05], [r, 0.11]];
    for (const k of [0.27, 0.5, 0.73]) { const y = th * k; prof.push([r, y - 0.035], [r + rib, y], [r, y + 0.035]); }
    prof.push([r, th - 0.09], [r - 0.02, th - 0.04], [r * 0.78, th + 0.08], [r * 0.42, th + 0.16], [0.21, th + 0.185], [0.21, th + 0.215], [0, th + 0.22]);
    P(mat.steel, gradY(lathe(prof, 12), 0.72, 1.05), M(0, legH, 0), 0xcfd6da);
    P(mat.steel, rod([-0.08, legH + th + 0.215, 0], [0.08, legH + th + 0.215, 0], 0.01, 4).translate(0, 0.035, 0), null, 0xb8c0c4);
    if (ladder) { const lx = r + 0.07; for (const dz of [-0.15, 0.15]) P(mat.steel, pathTube([V(lx + 0.12, 0, dz), V(lx, legH, dz), V(lx, legH + th - 0.05, dz), V(lx - 0.2, legH + th + 0.07, dz)], 0.013, 4), null, 0xb8c0c4); for (let y = 0.3; y < legH + th - 0.05; y += 0.3) { const x = y < legH ? lx + 0.12 * (1 - y / legH) : lx; P(mat.steel, rod([x, y, -0.15], [x, y, 0.15], 0.009, 3), null, 0xb8c0c4); } }
    // plumbing: outlet drops from the tank and runs off across the roof, inlet climbs a leg
    P(mat.plastic, pathTube([V(0, legH + 0.02, 0), V(0, 0.22, 0), V(0, 0.1, -0.12), V(0, 0.08, -(r + 0.9))], 0.026, 6), null, C.pvc);
    P(mat.plastic, pathTube([V(-(r + 0.9), 0.08, s + 0.1), V(-s - 0.07, 0.08, s + 0.1), V(-s - 0.07, 0.2, s + 0.08), V(-s - 0.07, legH + th - 0.12, s + 0.08), V(-s * 0.55, legH + th - 0.08, s * 0.55)], 0.02, 5), null, C.pvc);
    if (pump) { P(mat.paint, gradY(rbox(0.2, 0.18, 0.26, { r: 0.03, n: 1 }), 0.7, 1), M(-s - 0.07, 0.03, -0.2), 0x2f6fb0); P(mat.paint, cyl(0.075, 0.075, 0.2, 8).rotateX(Math.PI / 2), M(-s - 0.07, 0.14, 0.02), 0x2f6fb0); P(mat.concrete, boxB(0.3, 0.03, 0.5, 1), M(-s - 0.07, 0, -0.1), PAL.concreteDark); }
    return { top: wp(m, 0, legH + th + 0.22, 0) };
  }

  // Electricity meters on a backboard. Origin: wall, bottom-centre of the board. opts: { count=3, breaker=true }
  function addMeterBox(b, m = ID, o = {}) {
    const { count = 3, breaker = true } = o; const P = P_(b, m); const pitch = 0.2; const W = count * pitch + 0.06 + (breaker ? 0.28 : 0); const x0 = -W / 2 + 0.03 + pitch / 2;
    const rd = reg('meter:dial', 64, 64, (ctx, w, h) => { ctx.fillStyle = '#f0eee4'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#17191b'; ctx.fillRect(w * 0.18, h * 0.26, w * 0.64, h * 0.2); ctx.fillStyle = '#f0eee4'; for (let i = 0; i < 5; i++) ctx.fillRect(w * (0.21 + i * 0.123), h * 0.29, w * 0.09, h * 0.14); ctx.fillStyle = '#c8281e'; ctx.fillRect(w * 0.2, h * 0.62, w * 0.6, h * 0.05); ctx.fillStyle = '#8a8f92'; ctx.fillRect(w * 0.3, h * 0.76, w * 0.4, h * 0.04); });
    P(mat.wood, gradY(box(W, 0.4, 0.025, 1), 0.8, 1), M(0, 0.2, 0.0125), 0x8a7860);
    for (let i = 0; i < count; i++) {
      const x = x0 + i * pitch;
      P(mat.plastic, gradY(rbox(0.155, 0.2, 0.085, { r: 0.022, n: 1, bev: 0 }), 0.8, 1), M(x, 0.15, 0.025 + 0.0425), 0x3a3f44);
      P(atlas.matte(rd), setQuadUV(new THREE.CircleGeometry(0.058, 8), rd), M(x, 0.25, 0.113));
      P(mat.glass, new THREE.SphereGeometry(0.066, 7, 2, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2), M(x, 0.25, 0.108), 0xe8f2f4);
      P(mat.plastic, box(0.13, 0.07, 0.05), M(x, 0.08, 0.05), 0x1f2224);
      P(mat.plastic, rod([x, 0.05, 0.04], [x, -0.32, 0.04], 0.014, 4), null, C.pvc);
    }
    if (breaker) { const x = W / 2 - 0.15; P(mat.metal, gradY(rbox(0.22, 0.3, 0.09, { r: 0.014, n: 1, bev: 0 }), 0.8, 1), M(x, 0.05, 0.07), 0xa9aeac); P(mat.metal, box(0.19, 0.27, 0.006), M(x, 0.2, 0.117), 0x9aa09e); P(mat.chrome, box(0.014, 0.05, 0.012), M(x + 0.07, 0.2, 0.124), 0xd0d4d6); P(mat.plastic, rod([x, 0.35, 0.05], [x, 1.25, 0.05], 0.02, 5), null, C.pvc); }
    return { width: W };
  }

  // Grey PVC rain / waste pipe through world-space points. opts: { r=0.05, color, clamps=true, wallDir=Vector3(0,0,-1), hopper=false, shoe=true }
  function addDownpipe(b, points, o = {}) {
    const { r = 0.05, color = C.pvc, clamps = true, hopper = false, shoe = true } = o; const wallDir = vec(o.wallDir || [0, 0, -1]).normalize(); const pts = points.map(vec);
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i], B = pts[i + 1]; const len = A.distanceTo(B); const d = B.clone().sub(A).normalize();
      b.add(mat.plastic, rod(A, B, r, 6), undefined, color);
      if (i > 0) b.add(mat.plastic, sph(r * 1.22, 6, 4), M(A.x, A.y, A.z), color);                                                   // elbow
      const n = Math.floor(len / 1.7);
      for (let k = 1; k <= n; k++) {
        const c = A.clone().add(d.clone().multiplyScalar(len * k / (n + 1))); const hlen = d.clone().multiplyScalar(0.035);
        b.add(mat.plastic, rod(c.clone().sub(hlen), c.clone().add(hlen), r * 1.16, 7), undefined, color);                           // socket joint
        if (clamps) { const c2 = c.clone().add(d.clone().multiplyScalar(0.12)); const h2 = d.clone().multiplyScalar(0.014); b.add(mat.metal, rod(c2.clone().sub(h2), c2.clone().add(h2), r * 1.2, 7), undefined, C.galvDark); b.add(mat.metal, rod(c2, c2.clone().add(wallDir.clone().multiplyScalar(r + 0.05)), 0.012, 4), undefined, C.galvDark); }
      }
    }
    const first = pts[0], last = pts[pts.length - 1];
    if (hopper) b.add(mat.plastic, lathe([[r * 1.05, -0.16], [r * 1.1, -0.06], [r * 2.2, 0.06], [r * 2.3, 0.1]], 8), M(first.x, first.y, first.z), color);
    if (shoe) { const out = wallDir.clone().multiplyScalar(-1); const e = last.clone().add(out.multiplyScalar(0.12)).add(V(0, -0.07, 0)); b.add(mat.plastic, rod(last, e, r, 6, true), undefined, color); b.add(mat.plastic, sph(r * 1.22, 6, 4), M(last.x, last.y, last.z), color); }
  }

  // 鐵窗: protruding iron cage. Origin: wall, bottom-centre of the cage; spans x∈[-w/2,w/2], y∈[0,h], z∈[0,d].
  // opts: { w=1.6, h=1.3, d=0.45, pattern:'diamond'|'circle'|'cross'|'bars', color, roof=true, roofColor, floor=true, spacing=0.115 }
  function addWindowGrille(b, m = ID, o = {}) {
    const { w = 1.6, h = 1.3, d = 0.45, pattern = 'diamond', color = 0x9fb1b0, roof = true, roofColor = 0x5f9aa0, floor = true, spacing = 0.115 } = o; const P = P_(b, m); const t = 0.028;
    const B = (a, c, th = t) => { const A = V(...a), Cc = V(...c); const dx = Math.abs(A.x - Cc.x), dy = Math.abs(A.y - Cc.y), dz = Math.abs(A.z - Cc.z); P(mat.metal, box(Math.max(dx, th), Math.max(dy, th), Math.max(dz, th)), M((A.x + Cc.x) / 2, (A.y + Cc.y) / 2, (A.z + Cc.z) / 2), color); };
    const x0 = -w / 2, x1 = w / 2;
    for (const x of [x0, x1]) { B([x, 0, d], [x, h, d]); B([x, 0, 0.01], [x, h, 0.01]); B([x, 0, 0], [x, 0, d]); B([x, h, 0], [x, h, d]); }
    B([x0, 0, d], [x1, 0, d]); B([x0, h, d], [x1, h, d]);
    const ya = h * 0.2, yb = h * 0.44; const R = (a, c, r = 0.009, sides = 3) => P(mat.metal, rod(a, c, r, sides), null, color);
    for (const y of [ya, yb]) { R([x0, y, d], [x1, y, d], 0.011, 4); for (const x of [x0, x1]) R([x, y, 0], [x, y, d], 0.011, 4); }
    const n = Math.max(2, Math.round(w / spacing)); const sx = w / n;
    for (let i = 1; i < n; i++) { const x = x0 + i * sx; if (pattern === 'bars') R([x, 0, d], [x, h, d]); else { R([x, 0, d], [x, ya, d]); R([x, yb, d], [x, h, d]); } }
    const ns = Math.max(1, Math.round(d / spacing) - 1); for (const x of [x0, x1]) for (let i = 1; i <= ns; i++) R([x, 0, d * i / (ns + 1)], [x, h, d * i / (ns + 1)]);
    if (pattern !== 'bars') {
      const bh = yb - ya, cy = (ya + yb) / 2; const k = Math.max(2, Math.round(w / (bh * 1.05))); const cw = w / k;
      for (let i = 0; i < k; i++) {
        const cx = x0 + (i + 0.5) * cw;
        if (pattern === 'circle') P(mat.skinless, new THREE.RingGeometry(bh * 0.36, bh * 0.44, 10), M(cx, cy, d), color);
        else if (pattern === 'cross') { R([cx - cw / 2, ya, d], [cx + cw / 2, yb, d], 0.008, 3); R([cx - cw / 2, yb, d], [cx + cw / 2, ya, d], 0.008, 3); }
        else { P(mat.skinless, new THREE.RingGeometry(bh * 0.4, bh * 0.5, 4), M(cx, cy, d, 0, 0, 0, Math.min(1, cw / bh) * 0.98, 1, 1), color); P(mat.skinless, new THREE.CircleGeometry(bh * 0.1, 4), M(cx, cy, d), color); }
        if (i > 0) R([x0 + i * cw, ya, d], [x0 + i * cw, yb, d]);
      }
    }
    if (floor) { const nf = Math.max(2, Math.round(d / 0.1)); for (let i = 1; i < nf; i++) R([x0, 0.005, d * i / nf], [x1, 0.005, d * i / nf], 0.008, 3); }
    if (roof) P(mat.corrugated || mat.metal, box(w + 0.14, 0.012, d + 0.16, 1), M(0, h + 0.09, d / 2 + 0.03, 0, 0.2), roofColor);
    return { floor: wp(m, 0, 0.02, d / 2), center: wp(m, 0, h / 2, d / 2) };
  }

  // Bracket for a projecting (vertical) shop sign. Origin: wall, at the vertical centre of the sign.
  // opts: { length=1.1 (projection), height=2.4 (sign height), tube=0.04, stay=true, color } → { signCenter, signW, signH } (sign plane = local YZ)
  function addRollingSignArm(b, m = ID, o = {}) {
    const { length: L = 1.1, height: H = 2.4, tube = 0.04, stay = true, color = C.galvDark } = o; const P = P_(b, m);
    for (const s of [-1, 1]) {
      const y = s * (H / 2 + tube / 2);
      P(mat.metal, gradY(box(tube, tube, L), 0.85, 1), M(0, y, L / 2), color); P(mat.metal, box(0.14, 0.14, 0.012), M(0, y, 0.006), color);
      for (const [bx, by] of [[-0.05, -0.05], [0.05, 0.05]]) P(mat.metal, box(0.018, 0.018, 0.012), M(bx, y + by, 0.016), C.galv);
      P(mat.metal, box(tube * 1.15, tube * 1.15, 0.012), M(0, y, L + 0.004), color);
    }
    P(mat.metal, box(tube * 0.7, H, tube * 0.7), M(0, 0, 0.05), color);
    if (stay) { P(mat.metal, rod([0, H / 2 + 0.6, 0.01], [0, H / 2 + tube, L * 0.88], 0.008, 4), null, C.galv); P(mat.metal, box(0.07, 0.07, 0.01), M(0, H / 2 + 0.6, 0.005), color); }
    return { signCenter: wp(m, 0, 0, 0.1 + (L - 0.1) / 2), signW: L - 0.12, signH: H };
  }

  // Origin: roof surface (or wall bracket foot). opts: { r=0.38, yaw=0, elev=0.55, mast=0.7 }
  function addSatelliteDish(b, m = ID, o = {}) {
    const { r = 0.38, yaw = 0, elev = 0.55, mast = 0.7 } = o; const P = P_(b, m);
    P(mat.metal, boxB(0.18, 0.012, 0.18), null, C.galvDark); P(mat.metal, gradY(cylB(0.02, 0.02, mast, 6, 0), 0.7, 1), null, C.galv);
    for (const a of [0.6, 2.7, 4.8]) P(mat.metal, rod([Math.cos(a) * 0.3, 0.01, Math.sin(a) * 0.3], [0, mast * 0.6, 0], 0.008, 3), null, C.galv);
    const base = M(0, mast, 0, yaw, -elev); const Q = (material, geo, local, c) => P(material, geo, local ? base.clone().multiply(local) : base, c); const Rm = r * 2.0, th = Math.asin(r / Rm);
    Q(mat.skinless, gradY(new THREE.SphereGeometry(Rm, 12, 3, 0, TAU, 0, th).rotateX(-Math.PI / 2), 0.85, 1), M(0, 0, 0.06 + Rm * Math.cos(th) + 0.02), 0xd9dbd6);
    Q(mat.metal, box(0.07, 0.1, 0.08), M(0, 0, 0.04), C.galvDark);
    Q(mat.metal, rod([0, -r * 0.95, 0.12], [0, -r * 0.25, r * 1.25], 0.01, 4), null, C.galv); Q(mat.plastic, cyl(0.03, 0.022, 0.1, 6).rotateX(Math.PI / 2), M(0, -r * 0.2, r * 1.25), 0x50565a);
  }

  // Old fish-bone TV antenna. Origin: roof surface. opts: { h=2.6, yaw=0, guy=true }
  function addRoofAntenna(b, m = ID, o = {}) {
    const { h = 2.6, yaw = 0, guy = true } = o; const P = P_(b, m);
    P(mat.metal, gradY(cylB(0.016, 0.02, h, 6, 0), 0.65, 1), null, C.galv); P(mat.metal, boxB(0.14, 0.01, 0.14), null, C.galvDark);
    const R = M(0, 0, 0, yaw); const Q = (geo, c = 0xb9c0c4) => P(mat.metal, geo, R, c);
    Q(rod([-0.75, h - 0.12, 0], [0.75, h - 0.12, 0], 0.01, 4, true));
    for (let i = 0; i < 9; i++) { const x = -0.7 + i * 0.17; const len = 0.5 - i * 0.03; Q(rod([x, h - 0.105, -len / 2], [x, h - 0.105, len / 2], 0.005, 3)); }
    for (const s of [-1, 1]) Q(rod([-0.75, h - 0.12, 0], [-0.98, h - 0.12 + s * 0.26, 0], 0.005, 3));
    Q(rod([-0.5, h - 0.55, 0], [0.5, h - 0.55, 0], 0.008, 4)); for (let i = 0; i < 5; i++) { const x = -0.44 + i * 0.22; Q(rod([x, h - 0.54, -0.2], [x, h - 0.54, 0.2], 0.005, 3)); }
    if (guy) for (const a of [0.4, 2.5, 4.6]) P(mat.metal, rod([0, h * 0.6, 0], [Math.cos(a) * 1.1, 0.02, Math.sin(a) * 1.1], 0.004, 3), null, 0x7a8086);
  }

  // 太陽能熱水器. Origin: roof surface; panel slopes down toward +Z. opts: { w=2.0, len=1.35, tilt=0.5 }
  function addSolarHeater(b, m = ID, o = {}) {
    const { w = 2.0, len = 1.35, tilt = 0.5 } = o; const P = P_(b, m); const hy = Math.sin(tilt) * len, hz = Math.cos(tilt) * len; const y0 = 0.25, yTop = y0 + hy;
    const base = M(0, y0 + hy / 2, 0, 0, tilt);
    P(mat.metal, box(w, 0.07, len), base, 0xaab0b4); P(mat.paint, box(w - 0.08, 0.012, len - 0.08), base.clone().multiply(M(0, 0.036, 0)), 0x16233c);
    for (let i = 1; i < 4; i++) P(mat.metal, box(0.02, 0.016, len - 0.08), base.clone().multiply(M(-w / 2 + i * w / 4, 0.038, 0)), 0xaab0b4);
    for (const sx of [-1, 1]) { const x = sx * (w / 2 - 0.1); P(mat.metal, boxB(0.04, yTop + 0.05, 0.04), M(x, 0, -hz / 2), C.galv); P(mat.metal, boxB(0.04, y0, 0.04), M(x, 0, hz / 2), C.galv); P(mat.metal, rod([x, 0.05, hz / 2], [x, yTop * 0.8, -hz / 2], 0.01, 4), null, C.galv); }
    const L = w + 0.12, tr = 0.22;
    P(mat.steel, gradY(lathe([[0, 0], [tr * 0.7, 0.025], [tr, 0.1], [tr, L - 0.1], [tr * 0.7, L - 0.025], [0, L]], 12).rotateZ(Math.PI / 2).translate(L / 2, 0, 0), 0.75, 1.05), M(0, yTop + tr + 0.08, -hz / 2 - 0.02), 0xcfd6da);
    for (const sx of [-1, 1]) P(mat.metal, box(0.05, 0.12, tr * 1.6), M(sx * (w / 2 - 0.1), yTop + 0.06, -hz / 2 - 0.02), C.galv);
    P(mat.plastic, pathTube([V(w / 2 + 0.02, yTop + 0.1, -hz / 2), V(w / 2 + 0.1, yTop * 0.6, -hz / 2 + 0.1), V(w / 2 + 0.1, 0.06, -hz / 2 + 0.2), V(w / 2 + 0.1, 0.06, hz / 2 + 0.6)], 0.018, 5), null, C.pvc);
  }

  return {
    addUtilityPole, addWire, addWireBundle, addStreetLamp, addTrafficLight, addRoadSign, addStreetNameSign, addConvexMirror, addBusStop,
    addHydrant, addMailboxes, addBollard, addTrafficCone, addGuardRail, addVendingMachine, addClawMachine, addGashaponRack,
    addACUnit, addWaterTower, addMeterBox, addDownpipe, addWindowGrille, addRollingSignArm, addSatelliteDish, addRoofAntenna, addSolarHeater,
  };
}
