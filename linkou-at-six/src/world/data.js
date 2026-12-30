// 解開 assets/world.json：真實林口的地形、道路、建築、公園（單位：公尺；x 向東、z 向南；原點在圖書館附近）
import raw from '../../assets/world.json';

const bytes = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
class Rd {
  constructor(s) { this.b = bytes(s); this.p = 0; }
  u() { let v = 0, m = 1, c; do { c = this.b[this.p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; }
  i() { const v = this.u(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  line(q = 5) { const n = this.u(), o = []; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += this.i(); z += this.i(); o.push([x / q, z / q]); } return o; }
}
function grid(g) {
  const D = new Int16Array(bytes(g.d).buffer), h = new Float32Array(g.nx * g.nz);
  for (let j = 0; j < g.nz; j++) { let a = j ? h[(j - 1) * g.nx] * g.q : 0; for (let i = 0; i < g.nx; i++) { a += D[j * g.nx + i]; h[j * g.nx + i] = a / g.q; } }
  return { x: g.x, z: g.z, nx: g.nx, nz: g.nz, step: g.step, h };
}
// 和地面網格同一種三角形切法，角色、樹、路燈才會剛好踩在地上
export function sample(g, x, z) {
  const u = Math.min(Math.max((x - g.x) / g.step, 0), g.nx - 1.001), v = Math.min(Math.max((z - g.z) / g.step, 0), g.nz - 1.001);
  const i = Math.floor(u), j = Math.floor(v), f = u - i, k = v - j, o = j * g.nx + i;
  const a = g.h[o], b = g.h[o + 1], c = g.h[o + g.nx], d = g.h[o + g.nx + 1];
  return f + k < 1 ? a + (b - a) * f + (c - a) * k : d + (c - d) * (1 - f) + (b - d) * (1 - k);
}
export const RECT = { x0: raw.rect[0], z0: raw.rect[1], x1: raw.rect[2], z1: raw.rect[3] };
export const HM = grid(raw.hm), FAR = grid(raw.far);
// outlet 這一塊是整平過的基地：把地形順順地接到同一個高度
import { OUTER, BOX, HALL2, Y0 as OY } from '../outlet/plan.js';
{ const inP = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }, ds = (p, x, z) => { let d = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[j], b = p[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return d; }; const H = HM, S = H.step;
  for (let j = 0; j < H.nz; j++) for (let i = 0; i < H.nx; i++) { const x = H.x + i * S, z = H.z + j * S; if (x < -1120 || x > -620 || z < 20 || z > 520) continue; let d = 1e9; for (const p of [OUTER, BOX, HALL2]) d = Math.min(d, inP(p, x, z) ? 0 : ds(p, x, z)); const w = Math.max(0, Math.min(1, 1 - (d - 30) / 45)), k = w * w * (3 - 2 * w); H.h[j * H.nx + i] += (OY - 0.04 - H.h[j * H.nx + i]) * k; } }
export const groundY = (x, z) => sample(HM, x, z);
export const LM = raw.lm, NAMES = raw.names, CREDIT = raw.credit;
export const K = { LOW: 0, TOWER: 1, SCHOOL: 2, FACTORY: 3, SHOP: 4, HOSPITAL: 5, TEMPLE: 6, ROOF: 7, OFFICE: 8, LIBRARY: 10, OUTLET: 11 };
export const A = { PARK: 1, WOOD: 2, PITCH: 3, TRACK: 4, SCHOOL: 5, PLAZA: 6, DIRT: 7, INDUSTRY: 8, HOMES: 9, WATER: 10 };

const bbox = (p) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
export const area = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };
export const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

export const buildings = (() => { const r = new Rd(raw.b), n = r.u(), o = []; for (let i = 0; i < n; i++) { const k = r.u(), h = r.u() / 10, f = r.u(), p = r.line(); const bb = bbox(p); o.push({ id: i, k, h, f, p, bb, cx: (bb[0] + bb[2]) / 2, cz: (bb[1] + bb[3]) / 2, a: Math.abs(area(p)) }); } return o; })();
export const roads = (() => { const r = new Rd(raw.r), n = r.u(), o = []; for (let i = 0; i < n; i++) { const c = r.u(), w = r.u() / 10, br = r.u(), one = r.u(), nm = r.u(), p = r.line(); const y = br ? p.map(() => r.u() / 10) : null; o.push({ c, w, br, one, name: nm ? raw.names[nm - 1] : '', p, y }); } return o; })();
export const areas = (() => { const r = new Rd(raw.a), n = r.u(), o = []; for (let i = 0; i < n; i++) { const k = r.u(), p = r.line(2); o.push({ k, p, bb: bbox(p) }); } return o; })();
export const treePts = new Rd(raw.trees).line(2), signals = new Rd(raw.signals).line(2), busStops = new Rd(raw.bus).line(2);

// ---- 空間索引：腳下是什麼、會不會撞牆 ----
const CELL = 24, key = (i, j) => i * 4096 + j, cell = (v) => Math.floor(v / CELL) + 1000;
class Hash { constructor() { this.m = new Map(); } add(bb, v) { for (let i = cell(bb[0]); i <= cell(bb[2]); i++) for (let j = cell(bb[1]); j <= cell(bb[3]); j++) { const k = key(i, j); let l = this.m.get(k); if (!l) this.m.set(k, l = []); l.push(v); } } at(x, z) { return this.m.get(key(cell(x), cell(z))) || []; } }
const BH = new Hash(), RH = new Hash(), AH = new Hash();
for (const b of buildings) { if (b.k === K.OUTLET && b.cx > -1040 && b.cx < -690 && b.cz > 120 && b.cz < 350) b.skip = b.old = true; b.y0 = groundY(b.cx, b.cz); b.top = b.y0 + b.h; BH.add([b.bb[0] - 2, b.bb[1] - 2, b.bb[2] + 2, b.bb[3] + 2], b); }
for (const r of roads) for (let i = 1; i < r.p.length; i++) { const a = r.p[i - 1], b = r.p[i], m = r.w / 2 + 6; RH.add([Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m], { r, a, b, i }); }
for (const a of areas) AH.add(a.bb, a);
export const buildingsNear = (x, z) => BH.at(x, z);
export const buildingAt = (x, z) => { for (const b of BH.at(x, z)) if (x >= b.bb[0] && x <= b.bb[2] && z >= b.bb[1] && z <= b.bb[3] && inside(b.p, x, z)) return b; return null; };
export const areaAt = (x, z, kinds) => { for (const a of AH.at(x, z)) if ((!kinds || kinds.includes(a.k)) && inside(a.p, x, z)) return a; return null; };
export function segDist(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
// 離最近路面邊緣多遠（負值＝在路上）
export function roadDist(x, z, maxClass = 3, bridges = false) { let d = 99; for (const s of RH.at(x, z)) if (s.r.c <= maxClass && (bridges || !s.r.br)) d = Math.min(d, segDist(x, z, s.a, s.b) - s.r.w / 2); return d; }
export function roadName(x, z) { let d = 14, n = ''; for (const s of RH.at(x, z)) if (s.r.name && !s.r.br && s.r.c < 4) { const e = segDist(x, z, s.a, s.b) - s.r.w / 2; if (e < d) { d = e; n = s.r.name; } } return n; }
export const deckSegs = (x, z) => RH.at(x, z).filter(s => s.r.br);
