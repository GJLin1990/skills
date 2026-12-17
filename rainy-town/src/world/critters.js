// Small residents of 知更街: the robins the street is named after, and the bookstore's dog.
// Static, merged into the batch. Local frame: +Z forward, origin at the feet.
import * as THREE from 'three';
import { M, tint, loft, ringXZ, cylB } from '../lib/geo.js';

const C = (h) => new THREE.Color(h);
// colour every vertex with fn(x, y, z) -> THREE.Color (local space, before placement)
function paintBy(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo; const p = g.attributes.position; const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const c = fn(p.getX(i), p.getY(i), p.getZ(i)); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const ell = (rx, ry, rz, x = 0, y = 0, z = 0, ws = 10, hs = 8) => new THREE.SphereGeometry(1, ws, hs).scale(rx, ry, rz).translate(x, y, z);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createCritters(mat) {
  // A robin: olive-brown back, orange face and breast, pale belly. `s` exaggerates the size a little so it reads at a distance.
  function addRobin(B, matrix, { s = 1.55 } = {}) {
    const brown = C(0x7d6c52), orange = C(0xe9722f), pale = C(0xe9e2d2), dark = C(0x2a241e);
    const m = matrix.clone().multiply(M(0, 0, 0, 0, 0, 0, s));
    const body = paintBy(ell(0.03, 0.03, 0.042, 0, 0.048, 0, 12, 9), (x, y, z) => {
      const c = brown.clone(); c.lerp(pale, sm(0.05, 0.03, y) * 0.9); c.lerp(orange, sm(0.004, 0.02, z) * sm(0.03, 0.05, y + z * 0.5) * 1.0); return c; });
    B.add(mat.matte, body, m);
    const head = paintBy(ell(0.022, 0.021, 0.022, 0, 0.078, 0.026, 10, 8), (x, y, z) => { const c = brown.clone(); c.lerp(orange, sm(0.022, 0.034, z) * sm(0.094, 0.078, y)); return c; });
    B.add(mat.matte, head, m);
    const beak = new THREE.ConeGeometry(0.0045, 0.016, 6).rotateX(Math.PI / 2).translate(0, 0.077, 0.053); B.add(mat.matte, beak, m, dark);
    for (const sx of [-1, 1]) {
      B.add(mat.paint, ell(0.0032, 0.0032, 0.0032, sx * 0.013, 0.083, 0.04, 6, 4), m, 0x0c0a08);
      const wing = paintBy(ell(0.008, 0.02, 0.034, sx * 0.026, 0.05, -0.008, 8, 6), () => brown.clone().multiplyScalar(0.78)); B.add(mat.matte, wing, m);
      B.add(mat.matte, cylB(0.0016, 0.0016, 0.024, 4).translate(sx * 0.009, 0, 0.004), m, dark);
    }
    const tail = new THREE.BoxGeometry(0.018, 0.004, 0.05).rotateX(-0.35).translate(0, 0.056, -0.058); B.add(mat.matte, tail, m, brown.clone().multiplyScalar(0.7));
  }

  // A small tan dog sitting and watching the rain, red collar with a brass tag.
  function addDog(B, matrix, { coat = 0xc98a4b, cream = 0xf1e3c6, collar = 0xc3281c } = {}) {
    const tan = C(coat), cr = C(cream), dark = C(0x1c1612);
    const add = (g, c, material = mat.matte) => B.add(material, g, matrix, c);
    const seg = (pts, sides = 10) => loft(pts.map(p => ringXZ(p[0], p[1], p[2], p[3], p[4] || p[3], sides)), { capStart: true, capEnd: true });
    // torso: haunches low at the back, chest up at the front
    const torso = new THREE.BufferGeometry().copy(seg([[0, 0.05, -0.1, 0.1, 0.12], [0, 0.14, -0.08, 0.125, 0.14], [0, 0.26, -0.01, 0.11, 0.12], [0, 0.37, 0.05, 0.092, 0.095], [0, 0.44, 0.08, 0.07, 0.07]]));
    add(paintBy(torso, (x, y, z) => { const c = tan.clone(); c.lerp(cr, sm(0.02, 0.09, z - (y - 0.3) * 0.25) * sm(0.48, 0.2, y) * 0.95); c.multiplyScalar(0.82 + 0.18 * sm(0.0, 0.4, y)); return c; }));
    for (const sx of [-1, 1]) {
      add(paintBy(ell(0.062, 0.085, 0.1, sx * 0.085, 0.085, -0.07), (x, y, z) => tan.clone().multiplyScalar(0.8 + 0.2 * sm(0, 0.16, y))));     // haunch
      add(paintBy(ell(0.03, 0.022, 0.055, sx * 0.1, 0.022, 0.04), () => cr.clone()));                                                     // hind paw
      add(paintBy(seg([[sx * 0.055, 0.0, 0.135, 0.03, 0.036], [sx * 0.055, 0.04, 0.125, 0.026], [sx * 0.058, 0.2, 0.11, 0.03], [sx * 0.06, 0.34, 0.09, 0.036]], 8), (x, y) => cr.clone().lerp(tan, sm(0.1, 0.3, y))));   // front leg
    }
    // head, muzzle, ears
    add(paintBy(ell(0.082, 0.078, 0.082, 0, 0.535, 0.13, 12, 10), (x, y, z) => { const c = tan.clone(); c.lerp(cr, sm(0.16, 0.2, z) * sm(0.56, 0.5, y) * 0.9 + sm(0.03, 0.075, Math.abs(x)) * sm(0.15, 0.19, z) * sm(0.5, 0.54, y) * 0.0); return c; }));
    add(paintBy(seg([[0, 0, 0, 0.047, 0.04], [0, 0.055, 0, 0.036, 0.032], [0, 0.092, 0, 0.024, 0.022]], 8).rotateX(Math.PI / 2).translate(0, 0.5, 0.185), () => cr.clone()));
    add(ell(0.014, 0.011, 0.011, 0, 0.508, 0.283, 6, 5), dark, mat.paint);
    for (const sx of [-1, 1]) {
      add(ell(0.0085, 0.0095, 0.006, sx * 0.035, 0.555, 0.2, 6, 5), 0x0e0b09, mat.paint);
      add(paintBy(new THREE.ConeGeometry(0.034, 0.075, 4).scale(1, 1, 0.55).rotateZ(-sx * 0.22).translate(sx * 0.052, 0.625, 0.11), (x, y) => tan.clone().multiplyScalar(0.75 + 0.25 * sm(0.66, 0.59, y))));
    }
    // curled tail and collar
    add(paintBy(new THREE.TorusGeometry(0.055, 0.022, 6, 12, 4.4).rotateY(Math.PI / 2).rotateX(0.5).translate(0.01, 0.26, -0.17), (x, y) => tan.clone().lerp(cr, sm(0.24, 0.34, y) * 0.8)));
    add(new THREE.TorusGeometry(0.066, 0.011, 6, 14).rotateX(Math.PI / 2 - 0.5).translate(0, 0.452, 0.085), collar, mat.paint);
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 8).rotateX(Math.PI / 2).translate(0, 0.415, 0.15), 0xd9a63a, mat.paint);
  }
  return { addRobin, addDog };
}
