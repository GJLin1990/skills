// 真的有高度的路緣石與人行道：沿著每條路兩側鋪出來，遇到路口會斷開
import * as THREE from 'three';
import { roads, roadDist, groundY, buildingAt } from './data.js';
export const KERB = 0.14, WALK = 2.9;
export function onWalk(x, z) { const d = roadDist(x, z, 3); return d > 0.02 && d < WALK && roadDist(x, z, 5) > 0.02; }
export function createKerbs(mat) {
  const CH = 320, chunks = new Map(), at = (x, z) => { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); let c = chunks.get(k); if (!c) chunks.set(k, c = { p: [], n: [], i: [] }); return c; };
  for (const r of roads) {
    if (r.br || r.c < 1 || r.c > 3) continue; const P = []; let L = 0; for (let i = 0; i < r.p.length; i++) { const a = r.p[Math.max(0, i - 1)], b = r.p[i], c = r.p[Math.min(r.p.length - 1, i + 1)]; if (i) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 3)); for (let k = 1; k <= n; k++) P.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); L += l; } else P.push(b); }
    if (L < 7) continue; const N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    for (const s of [-1, 1]) {
      const pt = (i, o) => { const e = s * (r.w / 2 + o), x = P[i][0] + N[i][0] * e, z = P[i][1] + N[i][1] * e; return [x, z, groundY(x, z)]; }; const ok = P.map((_, i) => { const a = pt(i, 0.3), b = pt(i, WALK * 0.75); return roadDist(a[0], a[1], 3) > 0.2 && roadDist(b[0], b[1], 3) > 1.2 && roadDist(a[0], a[1], 4) > 0.1 && !buildingAt(a[0], a[1]); });
      for (let i = 1; i < P.length; i++) {
        if (!ok[i - 1] || !ok[i]) continue; const g = at(P[i][0], P[i][1]), quad = (a, b, c, d, nx, ny, nz) => { const o = g.p.length / 3; for (const q of [a, b, c, d]) { g.p.push(...q); g.n.push(nx, ny, nz); } if (s > 0) g.i.push(o, o + 1, o + 2, o, o + 2, o + 3); else g.i.push(o, o + 2, o + 1, o, o + 3, o + 2); };
        const A = pt(i - 1, 0), B = pt(i, 0), C = pt(i, WALK), D = pt(i - 1, WALK), up = (q, h) => [q[0], q[2] + h, q[1]], nx = -N[i][0] * s, nz = -N[i][1] * s, K = KERB, a1 = pt(i - 1, 0.03), b1 = pt(i, 0.03);
        quad(up(A, -0.05), up(A, K - 0.025), up(B, K - 0.025), up(B, -0.05), nx, 0.05, nz); quad(up(A, K - 0.025), up(a1, K), up(b1, K), up(B, K - 0.025), nx * 0.7, 0.7, nz * 0.7); quad(up(a1, K), up(D, K), up(C, K), up(b1, K), 0, 1, 0); quad(up(D, K), up(D, -0.1), up(C, -0.1), up(C, K), -nx, 0.1, -nz);
        for (const [e, f] of [[i - 1, i - 2], [i, i + 1]]) if (!ok[f]) { const a = pt(e, 0), d = pt(e, WALK); const o = g.p.length / 3; for (const q of [up(a, -0.05), up(a, K), up(d, K), up(d, -0.05)]) { g.p.push(...q); g.n.push(0, 0.6, 0); } g.i.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 2, o + 1, o, o + 3, o + 2); }
      }
    }
  }
  const group = new THREE.Group(); let t = 0; for (const c of chunks.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(c.n, 3)); g.setIndex(c.i); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'kerb'; group.add(m); t += c.i.length / 3; } group.userData.tris = t; return group;
}
