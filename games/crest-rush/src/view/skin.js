import * as THREE from 'three';

const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);

/** 一圈一圈接起來的管子。ring(i) 回傳一整圈的頂點 {p, c}，in：朝內還是朝外 */
export class Skin {
  constructor() {
    this.pos = [];
    this.col = [];
    this.uv = [];
    this.idx = [];
  }

  grid(n, m, at, flip = false, keep = null) {
    const b = this.pos.length / 3;
    for (let i = 0; i <= n; i++)
      for (let k = 0; k <= m; k++) {
        const { p, c, u } = at(i, k);
        this.pos.push(...p);
        this.col.push(...(c ? [c.r, c.g, c.b] : [1, 1, 1]));
        this.uv.push(...(u ?? [0, 0]));
      }
    for (let i = 0; i < n; i++)
      for (let k = 0; k < m; k++) {
        if (keep && !keep(i, k)) continue;
        const q = b + i * (m + 1) + k;
        const v = [q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1];
        this.idx.push(...(flip ? v.reverse() : v));
      }
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(this.pos, 3)).setAttribute('color', f32(this.col, 3)).setAttribute('aU', f32(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}
