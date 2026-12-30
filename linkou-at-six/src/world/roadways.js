// 高架：國道、機場捷運的橋面、護欄和橋墩，照真實路線蓋
import * as THREE from 'three';
import { roads, groundY, inside } from './data.js';
import { OUTER } from '../outlet/plan.js';
import { Geo, buildGeo, boxTo } from './city.js';

export function createDecks(mat) {
  const chunks = new Map(), at = (x, z) => { const k = Math.floor(x / 400) + ',' + Math.floor(z / 400); let c = chunks.get(k); if (!c) chunks.set(k, c = new Geo()); return c; };
  const CON = [0.47, 0.46, 0.44], ASP = [0.075, 0.077, 0.082], RAIL = [0.36, 0.36, 0.37]; const decks = [];
  for (const r of roads) {
    if (!r.br || r.p.some(p => inside(OUTER, p[0], p[1]))) continue; const rail = r.c === 6, hw = r.w / 2, th = rail ? 1.9 : 1.5, wh = rail ? 1.15 : 0.95; const prof = [[-hw - 0.35, wh], [-hw, wh], [-hw, 0], [hw, 0], [hw, wh], [hw + 0.35, wh], [hw + 0.35, -0.5], [hw * 0.5, -th], [-hw * 0.5, -th], [-hw - 0.35, -0.5]]; const col = [CON, CON, rail ? RAIL : ASP, CON, CON, CON, CON, CON, CON, CON];
    const P = r.p.map((p, i) => { const a = r.p[Math.max(0, i - 1)], b = r.p[Math.min(r.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: p[0], z: p[1], y: r.y[i], nx: -(b[1] - a[1]) / l, nz: (b[0] - a[0]) / l }; }); decks.push({ r, P });
    let acc = 0;
    for (let i = 1; i < P.length; i++) {
      const A = P[i - 1], B = P[i], g = at(A.x, A.z); for (let k = 0; k < prof.length; k++) { const p = prof[k], q = prof[(k + 1) % prof.length]; const o = g.v; const v = (E, s) => [E.x + E.nx * s[0], E.y + s[1], E.z + E.nz * s[0]]; const a = v(A, p), b = v(A, q), c = v(B, q), d = v(B, p); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; let nx = wy * uz - wz * uy, ny = wz * ux - wx * uz, nz = wx * uy - wy * ux; const l = Math.hypot(nx, ny, nz) || 1; nx /= -l; ny /= -l; nz /= -l; if (k === 2 && ny < 0) { nx *= -1; ny *= -1; nz *= -1; } g.p.push(...a, ...b, ...c, ...d); for (let m = 0; m < 4; m++) { g.n.push(nx, ny, nz); g.c.push(...col[k]); } g.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
      const L = Math.hypot(B.x - A.x, B.z - A.z); acc += L; if (acc > 30) { acc = 0; const gy = groundY(B.x, B.z), h = B.y - th - gy; if (h > 3.5) { const an = Math.atan2(B.z - A.z, B.x - A.x); boxTo(g, B.x, gy - 1, B.z, 1.9, h + 0.2, Math.min(3.2, hw), an, CON); boxTo(g, B.x, B.y - th - 1.5, B.z, 2.2, 1.55, hw * 1.55, an, CON); } }
      if (rail) for (const s of [-hw * 0.5, hw * 0.5]) for (const t of [-0.72, 0.72]) { const a = [A.x + A.nx * (s + t), A.z + A.nz * (s + t)], b = [B.x + B.nx * (s + t), B.z + B.nz * (s + t)]; const o = g.v, w = 0.05; g.p.push(a[0] - A.nx * w, A.y + 0.17, a[1] - A.nz * w, a[0] + A.nx * w, A.y + 0.17, a[1] + A.nz * w, b[0] + B.nx * w, B.y + 0.17, b[1] + B.nz * w, b[0] - B.nx * w, B.y + 0.17, b[1] - B.nz * w); for (let m = 0; m < 4; m++) { g.n.push(0, 1, 0); g.c.push(0.75, 0.7, 0.66); } g.i.push(o, o + 2, o + 1, o, o + 3, o + 2); }
    }
  }
  const group = new THREE.Group(); for (const g of chunks.values()) { const m = new THREE.Mesh(buildGeo(g), mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }
  return { group, decks };
}
