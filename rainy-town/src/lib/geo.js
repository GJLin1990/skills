// Geometry helpers. Everything static is funnelled through Batcher so the whole town is a few dozen draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _c = new THREE.Color();

// Matrix from position / yaw-pitch-roll / scale.
export function M(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

export function toColor(c) {
  if (c && c.isColor) return c;
  if (Array.isArray(c)) return new THREE.Color(c[0], c[1], c[2]);
  return new THREE.Color(c);
}

// Fill the vertex colour attribute (linear). Colours may exceed 1 for the HDR `glow` material.
export function tint(geo, color, mul = 1) {
  const c = toColor(color); const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r * mul; a[i * 3 + 1] = c.g * mul; a[i * 3 + 2] = c.b * mul; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

// Vertical colour gradient (baked ambient shading). Multiplies an existing colour attribute if present.
export function gradY(geo, kBottom = 0.7, kTop = 1, y0, y1) {
  const pos = geo.attributes.position; const n = pos.count;
  if (!geo.attributes.color) tint(geo, 0xffffff);
  if (y0 === undefined) { geo.computeBoundingBox(); y0 = geo.boundingBox.min.y; y1 = geo.boundingBox.max.y; }
  const col = geo.attributes.color.array;
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, (pos.getY(i) - y0) / Math.max(1e-5, y1 - y0)));
    const k = kBottom + (kTop - kBottom) * t;
    col[i * 3] *= k; col[i * 3 + 1] *= k; col[i * 3 + 2] *= k;
  }
  return geo;
}

// Box with UVs in metres (so tiling textures keep a constant world scale). Centred on the origin.
export function box(w, h, d, uvs = 1, uoff = 0, voff = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const f = Math.floor(i / 4);
    const su = f < 2 ? d : w, sv = (f === 2 || f === 3) ? d : h;
    uv.setXY(i, uv.getX(i) * su * uvs + uoff, uv.getY(i) * sv * uvs + voff);
  }
  return g;
}
// Same, with the origin at the bottom centre.
export function boxB(w, h, d, uvs = 1, uoff = 0, voff = 0) { return box(w, h, d, uvs, uoff, voff).translate(0, h / 2, 0); }

// Vertical quad in the XY plane facing +Z, UVs in metres unless uvs === 0 (then 0..1).
export function quad(w, h, uvs = 0) {
  const g = new THREE.PlaneGeometry(w, h);
  if (uvs) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * uvs, uv.getY(i) * h * uvs); }
  return g;
}
// Horizontal quad facing +Y (w along X, d along Z).
export function floorQuad(w, d, uvs = 1, uoff = 0, voff = 0) {
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * uvs + uoff, uv.getY(i) * d * uvs + voff);
  return g;
}
// Map a quad's UVs into an atlas rectangle {u0,v0,u1,v1}.
export function setQuadUV(g, r) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, r.u0 + (r.u1 - r.u0) * uv.getX(i), r.v0 + (r.v1 - r.v0) * uv.getY(i));
  return g;
}

export function cyl(rTop, rBot, h, seg = 12, uvs = 0, open = false) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open);
  if (uvs) { const uv = g.attributes.uv; const circ = Math.PI * (rTop + rBot); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ * uvs, uv.getY(i) * h * uvs); }
  return g;
}
export function cylB(rTop, rBot, h, seg = 12, uvs = 0, open = false) { return cyl(rTop, rBot, h, seg, uvs, open).translate(0, h / 2, 0); }

// Tube through points (array of Vector3 or [x,y,z]).
export function tube(points, radius = 0.02, seg = 6, tubular) {
  const pts = points.map(p => Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2]) : p);
  const curve = pts.length === 2 ? new THREE.LineCurve3(pts[0], pts[1]) : new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  return new THREE.TubeGeometry(curve, tubular || Math.max(1, (pts.length - 1) * 4), radius, seg, false);
}
// Straight bar between two points with a rectangular section.
export function bar(a, b, w = 0.04, d = w, uvs = 1) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b); const len = A.distanceTo(B);
  const g = box(w, len, d, uvs);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  g.applyQuaternion(q); const mid = A.add(B).multiplyScalar(0.5); g.translate(mid.x, mid.y, mid.z);
  return g;
}

// Skin a surface over a list of rings. ring = array of [x,y,z]; all rings share the same point count.
// closed: rings are loops. capStart/capEnd: fan-cap the ends. UVs: u around (0..1), v along (0..1).
export function loft(rings, { closed = true, capStart = false, capEnd = false } = {}) {
  const n = rings[0].length, m = rings.length; const cols = closed ? n + 1 : n;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < cols; i++) {
    const p = rings[j][i % n]; pos.push(p[0], p[1], p[2]); uv.push(i / (cols - 1), j / (m - 1));
  }
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1; idx.push(a, c, b, b, c, d);
  }
  const cap = (j, flip) => {
    const r = rings[j]; const cx = r.reduce((s, p) => s + p[0], 0) / n, cy = r.reduce((s, p) => s + p[1], 0) / n, cz = r.reduce((s, p) => s + p[2], 0) / n;
    const base = pos.length / 3; pos.push(cx, cy, cz); uv.push(0.5, j / (m - 1));
    for (let i = 0; i < n; i++) { pos.push(r[i][0], r[i][1], r[i][2]); uv.push(i / n, j / (m - 1)); }
    for (let i = 0; i < n; i++) { const a = base + 1 + i, b = base + 1 + (i + 1) % n; if (flip) idx.push(base, b, a); else idx.push(base, a, b); }
  };
  if (capStart) cap(0, false);
  if (capEnd) cap(m - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// Elliptical ring helper for loft(): centre (cx,cy,cz), radii rx (X) / rz (Z), in the horizontal plane.
export function ringXZ(cx, cy, cz, rx, rz, n = 12, squareness = 0) {
  const r = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2; let c = Math.cos(a), s = Math.sin(a);
    if (squareness > 0) { const e = 1 - squareness * 0.75; c = Math.sign(c) * Math.pow(Math.abs(c), e); s = Math.sign(s) * Math.pow(Math.abs(s), e); }
    r.push([cx + c * rx, cy, cz + s * rz]);
  }
  return r;
}

// Normalise a geometry for batching: non-indexed with position/normal/uv/color only.
export function prep(geo, color) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (color !== undefined && color !== null) {
    if (g.attributes.color) { const c = toColor(color); const a = g.attributes.color.array; for (let i = 0; i < n; i++) { a[i * 3] *= c.r; a[i * 3 + 1] *= c.g; a[i * 3 + 2] *= c.b; } }
    else tint(g, color);
  } else if (!g.attributes.color) tint(g, 0xffffff);
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  g.morphAttributes = {};
  return g;
}

// Collects geometry per material (and per spatial chunk along Z, so far-away town blocks can be culled).
export class Batcher {
  constructor({ chunk = 24 } = {}) { this.chunk = chunk; this.buckets = new Map(); this.tris = 0; }
  // geo: BufferGeometry in local space; matrix: optional Matrix4 placing it in the world; color: optional tint.
  add(material, geo, matrix, color) {
    if (!material) throw new Error('Batcher.add: missing material');
    const g = prep(geo, color);
    if (matrix) g.applyMatrix4(matrix);
    g.computeBoundingBox();
    const cz = (g.boundingBox.min.z + g.boundingBox.max.z) / 2;
    const ck = this.chunk > 0 ? Math.floor(cz / this.chunk) : 0;
    let m = this.buckets.get(material); if (!m) { m = new Map(); this.buckets.set(material, m); }
    let list = m.get(ck); if (!list) { list = []; m.set(ck, list); }
    list.push(g); this.tris += g.attributes.position.count / 3;
    return g;
  }
  build(parent) {
    const meshes = [];
    for (const [material, chunks] of this.buckets) for (const [, list] of chunks) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!merged) { console.warn('batch merge failed', material.name); continue; }
      merged.computeBoundingSphere(); merged.computeBoundingBox();
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = !material.userData.noCast; mesh.receiveShadow = !material.userData.noReceive;
      if (material.userData.renderOrder !== undefined) mesh.renderOrder = material.userData.renderOrder;
      if (material.userData.depthMat) mesh.customDepthMaterial = material.userData.depthMat;
      mesh.matrixAutoUpdate = false; mesh.name = 'batch:' + (material.name || '?');
      parent.add(mesh); meshes.push(mesh);
      for (const g of list) if (g !== merged) g.dispose();
    }
    this.buckets.clear();
    return meshes;
  }
}

// A light-weight "part list" used by movable props (vehicles etc.): [{mat, geo}] -> Group with one mesh per material.
export function partsToGroup(parts) {
  const by = new Map();
  for (const p of parts) { const g = prep(p.geo, p.color); if (p.matrix) g.applyMatrix4(p.matrix); if (!by.has(p.mat)) by.set(p.mat, []); by.get(p.mat).push(g); }
  const group = new THREE.Group();
  for (const [mat, list] of by) {
    const mesh = new THREE.Mesh(list.length === 1 ? list[0] : mergeGeometries(list, false), mat);
    mesh.castShadow = !mat.userData.noCast; mesh.receiveShadow = !mat.userData.noReceive; group.add(mesh);
  }
  return group;
}
