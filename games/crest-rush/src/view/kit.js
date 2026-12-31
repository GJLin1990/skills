// 幾何小工具：頂點上色、合併、放樣。整個遊戲的模型都是這裡長出來的，沒有外部模型檔。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const V = new THREE.Vector3();
const S = new THREE.Vector3();
const C = new THREE.Color();

export function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));
}

/** 收集零件 → 合併成一個帶頂點色的幾何（glow：夜間自發光強度） */
export class Builder {
  constructor() {
    this.parts = [];
  }

  add(geo, m, color, glow = 0, flat = false) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (flat) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    if (m) g.applyMatrix4(m);
    const n = g.attributes.position.count;
    if (!g.attributes.color || color !== undefined) {
      C.set(color ?? '#ffffff');
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.set([C.r, C.g, C.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1));
    this.parts.push(g);
    return this;
  }

  box(w, h, d, m, color, glow) {
    return this.add(new THREE.BoxGeometry(w, h, d), m, color, glow);
  }

  cyl(r0, r1, h, seg, m, color, glow, flat = false) {
    return this.add(new THREE.CylinderGeometry(r1, r0, h, seg, 1), m, color, glow, flat);
  }

  ball(r, m, color, glow, w = 14, h = 10) {
    return this.add(new THREE.SphereGeometry(r, w, h), m, color, glow);
  }

  /** 兩點間的圓柱 */
  rod(a, b, r, color, seg = 6, glow = 0, r2 = r) {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const d = B.clone().sub(A);
    const len = d.length();
    const m = new THREE.Matrix4().compose(
      A.add(B).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
      new THREE.Vector3(1, 1, 1),
    );
    return this.cyl(r, r2, len, seg, m, color, glow);
  }

  build() {
    const g = mergeGeometries(this.parts, false);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    return g;
  }
}

/** 放樣：sections = [[ [x,y,z,colorIndex], ... ], ...]；同一欄重複點＝硬邊 */
export function loft(sections, palette, capStart = true, capEnd = true) {
  const rows = sections.length;
  const cols = sections[0].length;
  const pos = [];
  const col = [];
  const idx = [];
  const cc = palette.map((p) => new THREE.Color(p));
  for (const s of sections)
    for (const [x, y, z, c] of s) {
      pos.push(x, y, z);
      col.push(cc[c].r, cc[c].g, cc[c].b);
    }
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const same = (i, j) => A.fromArray(pos, i * 3).distanceToSquared(B.fromArray(pos, j * 3)) < 1e-8;
  for (let r = 0; r < rows - 1; r++)
    for (let k = 0; k < cols - 1; k++) {
      const a = r * cols + k;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      if (same(a, b) && same(c, d)) continue;
      idx.push(a, b, c, b, d, c);
    }
  const cap = (r, rev) => {
    const base = pos.length / 3;
    let mx = 0;
    let my = 0;
    let mz = 0;
    for (let k = 0; k < cols; k++) {
      const [x, y, z, c] = sections[r][k];
      pos.push(x, y, z);
      col.push(cc[c].r, cc[c].g, cc[c].b);
      mx += x / cols;
      my += y / cols;
      mz += z / cols;
    }
    pos.push(mx, my, mz);
    const c0 = cc[sections[r][0][3]];
    col.push(c0.r, c0.g, c0.b);
    for (let k = 0; k < cols; k++) {
      const n = base + ((k + 1) % cols);
      rev ? idx.push(n, base + k, base + cols) : idx.push(base + k, n, base + cols);
    }
  };
  if (capStart) cap(0, true);
  if (capEnd) cap(rows - 1, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 讓一個單位高圓柱（中心在原點）伸到兩點之間 */
const UP = new THREE.Vector3(0, 1, 0);
const D = new THREE.Vector3();
export function stretch(mesh, a, b) {
  D.subVectors(b, a);
  const l = D.length();
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, D.multiplyScalar(1 / l));
  mesh.scale.set(1, l, 1);
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export { M };
