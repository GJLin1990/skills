// Trees and plants: bark goes to the static batch, foliage is one wind-animated mesh of painted leaf cards
// whose normals point away from each clump's centre (soft, brush-painted shading instead of flat cards).
import * as THREE from 'three';
import { RNG, TAU, lerp, fbm, smoothstep } from '../lib/util.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeCanvas } from '../lib/tex.js';
import { loft, ringXZ, tint, gradY, cylB, toColor } from '../lib/geo.js';

function paintLeafAtlas() {
  const C = 256, cols = 4, rows = 2; const c = makeCanvas(C * cols, C * rows); const ctx = c.getContext('2d');
  const leaf = (x, y, len, wid, ang, fill, vein) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, 0, len, 0); g.addColorStop(0, fill[0]); g.addColorStop(1, fill[1]); ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.45, -wid, len, 0); ctx.quadraticCurveTo(len * 0.45, wid, 0, 0); ctx.fill();
    if (vein) { ctx.strokeStyle = vein; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(len * 0.05, 0); ctx.lineTo(len * 0.9, 0); ctx.stroke(); }
    ctx.restore();
  };
  const greens = [['#356a40', '#7fb066'], ['#427c48', '#9cc878'], ['#2f5e3c', '#69a25e'], ['#4c8646', '#b4d680'], ['#3b7244', '#8cbe6e'], ['#5a8f4a', '#c6dc8a']];
  const cell = (ci, ri, fn) => { ctx.save(); ctx.beginPath(); ctx.rect(ci * C, ri * C, C, C); ctx.clip(); ctx.translate(ci * C + C / 2, ri * C + C / 2); fn(new RNG(ci * 7 + ri * 31 + 3)); ctx.restore(); };
  for (let i = 0; i < 4; i++) cell(i, 0, rng => {   // broadleaf clusters
    const n = 44 + i * 4; for (let k = 0; k < n; k++) { const a = rng.range(0, TAU), r = rng.range(0, C * 0.3); const len = rng.range(C * 0.17, C * 0.29) * (i === 3 ? 0.8 : 1);
      leaf(Math.cos(a) * r, Math.sin(a) * r, len, len * rng.range(0.24, 0.36), a + rng.range(-0.7, 0.7), rng.pick(greens), 'rgba(190,220,150,0.5)'); }
  });
  cell(0, 1, rng => {   // bougainvillea: magenta bracts over a few leaves
    for (let k = 0; k < 9; k++) { const a = rng.range(0, TAU), r = rng.range(0, C * 0.3); leaf(Math.cos(a) * r, Math.sin(a) * r, C * 0.2, C * 0.06, a, rng.pick(greens), null); }
    for (let k = 0; k < 30; k++) { const a = rng.range(0, TAU), r = rng.range(0, C * 0.33); const len = rng.range(C * 0.09, C * 0.15);
      leaf(Math.cos(a) * r, Math.sin(a) * r, len, len * 0.42, rng.range(0, TAU), rng.pick([['#c2185b', '#f06292'], ['#ad1457', '#ec407a'], ['#d81b60', '#f8a5c2'], ['#b0125a', '#e85a9a']]), 'rgba(255,220,235,0.6)'); }
  });
  cell(1, 1, rng => {   // yellow blossoms
    for (let k = 0; k < 16; k++) { const a = rng.range(0, TAU), r = rng.range(0, C * 0.3); leaf(Math.cos(a) * r, Math.sin(a) * r, C * 0.2, C * 0.07, a, rng.pick(greens), 'rgba(190,220,150,0.5)'); }
    for (let k = 0; k < 11; k++) { const a = rng.range(0, TAU), r = rng.range(C * 0.05, C * 0.32), x = Math.cos(a) * r, y = Math.sin(a) * r; for (let p = 0; p < 6; p++) leaf(x, y, C * 0.075, C * 0.03, p / 6 * TAU, ['#f9a825', '#ffe082'], null); ctx.fillStyle = '#e65100'; ctx.beginPath(); ctx.arc(x, y, C * 0.014, 0, 7); ctx.fill(); }
  });
  cell(2, 1, rng => {   // long blades: fern / dracaena
    for (let k = 0; k < 22; k++) { const a = -Math.PI / 2 + rng.range(-1.35, 1.35); leaf(rng.range(-8, 8), C * 0.42, rng.range(C * 0.5, C * 0.86), C * rng.range(0.025, 0.045), a, rng.pick(greens), 'rgba(200,230,160,0.45)'); }
  });
  cell(3, 1, rng => {   // big round leaves (taro / monstera-like)
    for (let k = 0; k < 9; k++) { const a = rng.range(0, TAU), r = rng.range(0, C * 0.22); const len = rng.range(C * 0.26, C * 0.36); leaf(Math.cos(a) * r, Math.sin(a) * r, len, len * 0.5, a + rng.range(-0.5, 0.5), rng.pick(greens), 'rgba(200,230,160,0.6)'); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// card art: 0-3 broadleaf, 4 bougainvillea, 5 yellow, 6 blades, 7 round
const CELL = { leaf: [0, 1, 2, 3], bougainvillea: [4, 4, 4, 0], yellow: [5, 5, 1], fern: [6], round: [7, 7, 2] };

export function createFlora(mat, { chunk = 24 } = {}) {
  const map = paintLeafAtlas();
  const windU = { uWindTime: { value: 0 }, uWindDir: { value: new THREE.Vector2(-0.85, 0.5) }, uWindAmp: { value: 1 } };
  const inject = (shader) => {
    Object.assign(shader.uniforms, windU);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aSway; uniform float uWindTime; uniform vec2 uWindDir; uniform float uWindAmp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float ph = aSway.y; float gust = sin(uWindTime * 0.7 + position.x * 0.11 + position.z * 0.09) * 0.5 + 0.5;
          float s1 = sin(uWindTime * 1.6 + ph), s2 = sin(uWindTime * 3.3 + ph * 1.7);
          vec3 off = vec3(uWindDir.x, 0.0, uWindDir.y) * (s1 * 0.5 + s2 * 0.22 + gust * 0.9) * aSway.x * 0.20 * uWindAmp;
          off.y += s2 * aSway.z * 0.045 * uWindAmp;
          off.xz += vec2(sin(uWindTime * 5.3 + ph * 3.1), cos(uWindTime * 4.7 + ph * 2.3)) * aSway.z * 0.035 * uWindAmp;
          transformed += off; }`);
  };
  const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.5, metalness: 0 });
  material.name = 'foliage';
  material.onBeforeCompile = (shader) => { inject(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - 1\.0/g, '1.0')); };
  const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42 }); depthMaterial.onBeforeCompile = inject;

  // chunky, rounded canopy lumps (the hand-made toy-diorama look): shaded by vertex colour, swaying as whole lumps
  const blobMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }); blobMaterial.name = 'foliageBlob';
  blobMaterial.onBeforeCompile = (shader) => { inject(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.03;'); };
  const blobDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); blobDepth.onBeforeCompile = inject;
  const icoBase = (d) => mergeVertices(new THREE.IcosahedronGeometry(1, d).deleteAttribute('normal').deleteAttribute('uv'));
  const BLOB_HI = icoBase(2), BLOB_LO = icoBase(1);
  const blobChunks = new Map();
  const blobBucket = (z) => { const k = Math.floor(z / chunk); if (!blobChunks.has(k)) blobChunks.set(k, { pos: [], nor: [], col: [], sway: [], idx: [] }); return blobChunks.get(k); };
  const _bv = new THREE.Vector3(), _bn = new THREE.Vector3();
  // one lump. light: how much the top catches the sky; tone: base colour
  function blob(x, y, z, r, { tone = 0x5f9a4c, rng, sway = 0.4, squash = 0.86, light = 1, rough = 0.22, top = 0xb9da7a } = {}) {
    const bk = blobBucket(z); const base = bk.pos.length / 3; const seed = rng.int(1, 9999); const ph = rng.range(0, 40);
    const BLOB_BASE = r > 0.75 ? BLOB_HI : BLOB_LO; const pos = BLOB_BASE.attributes.position; const g = new THREE.BufferGeometry(); const arr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { _bv.fromBufferAttribute(pos, i).normalize(); const n = fbm(_bv.x * 1.9 + seed * 0.013, _bv.y * 1.9 + _bv.z * 1.4, 3, seed); const d = r * (1 - rough + rough * 2 * n); arr[i * 3] = _bv.x * d; arr[i * 3 + 1] = _bv.y * d * squash; arr[i * 3 + 2] = _bv.z * d; }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); g.setIndex(BLOB_BASE.index); g.computeVertexNormals();
    const nor = g.attributes.normal; const c0 = toColor(tone), cTop = toColor(top), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      _bv.fromBufferAttribute(g.attributes.position, i); _bn.fromBufferAttribute(nor, i);
      const dir = _bv.clone().normalize(); _bn.lerp(dir, BLOB_BASE === BLOB_HI ? 0.45 : 0.7).normalize();
      const up = smoothstep(-0.75, 0.9, dir.y); const k = lerp(0.3, 1.15, up) * (0.92 + 0.16 * fbm(dir.x * 4 + seed, dir.z * 4 + dir.y * 3, 2, seed + 3));
      c.copy(c0).multiplyScalar(k).lerp(cTop, Math.max(0, up - 0.62) * 0.9 * light);
      bk.pos.push(x + _bv.x, y + _bv.y, z + _bv.z); bk.nor.push(_bn.x, _bn.y, _bn.z); bk.col.push(c.r, c.g, c.b); bk.sway.push(sway, ph, 0.15);
    }
    for (let i = 0; i < BLOB_BASE.index.count; i++) bk.idx.push(base + BLOB_BASE.index.getX(i));
    g.dispose();
  }
  // a cauliflower canopy mass: one big lump with smaller lumps bulging out of its upper half
  function blobCluster(x, y, z, r, { tone, rng, sway = 0.45, flowers = 0, flowerTone = 0xc8283c, top = 0x9cc86a } = {}) {
    // a heap of separate rounded leaf masses, each lit from above and dark underneath, stacked like clouds
    const n = 6 + Math.floor(r * 2.2); const base = toColor(tone);
    blob(x, y - r * 0.1, z, r * 0.62, { tone: base.clone().multiplyScalar(0.8), rng, sway, top, light: 0.4 });
    for (let i = 0; i < n; i++) { const a = rng.range(0, TAU), el = rng.range(-0.35, 1.2), d = r * rng.range(0.45, 0.72); const rr = r * rng.range(0.36, 0.52);
      blob(x + Math.cos(a) * Math.cos(el) * d, y + Math.sin(el) * d * 0.8, z + Math.sin(a) * Math.cos(el) * d, rr, { tone: base.clone().offsetHSL(rng.range(-0.015, 0.015), rng.range(-0.04, 0.04), rng.range(-0.04, 0.03)), rng, sway, top, rough: 0.16 }); }
    for (let i = 0; i < flowers; i++) { const a = rng.range(0, TAU), el = rng.range(0.0, 1.2), d = r * rng.range(0.78, 0.98);
      blob(x + Math.cos(a) * Math.cos(el) * d, y + Math.sin(el) * d * 0.82, z + Math.sin(a) * Math.cos(el) * d, r * rng.range(0.2, 0.3), { tone: toColor(flowerTone).clone().offsetHSL(rng.range(-0.02, 0.02), 0, rng.range(-0.04, 0.05)), rng, sway, top: 0xff7a8a, rough: 0.3, light: 0.8 }); }
  }
  const chunks = new Map();
  const bucket = (z) => { const k = Math.floor(z / chunk); if (!chunks.has(k)) chunks.set(k, { pos: [], nor: [], uv: [], col: [], sway: [] }); return chunks.get(k); };
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

  // One leaf card. centre: card position; from: the clump centre (drives the soft normal); size in metres.
  function card(cx, cy, cz, fx, fy, fz, size, cellIdx, color, sway, flutter, rng, upBias = 0.35) {
    const bk = bucket(cz); const u0 = (cellIdx % 4) / 4, v0 = 1 - (Math.floor(cellIdx / 4) + 1) / 2; const du = 0.25, dv = 0.5;
    _n.set(cx - fx, cy - fy + upBias * size, cz - fz); if (_n.lengthSq() < 1e-6) _n.set(0, 1, 0); _n.normalize();
    _e.set(rng.range(-1.1, 1.1), rng.range(0, TAU), rng.range(0, TAU)); _q.setFromEuler(_e);
    const h = size / 2; const corners = [[-h, -h], [h, -h], [h, h], [-h, -h], [h, h], [-h, h]]; const uvs = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
    const ph = rng.range(0, 40);
    for (let i = 0; i < 6; i++) {
      _a.set(corners[i][0], corners[i][1], 0).applyQuaternion(_q);
      bk.pos.push(cx + _a.x, cy + _a.y, cz + _a.z); bk.nor.push(_n.x, _n.y, _n.z); bk.uv.push(u0 + uvs[i][0] * du, v0 + uvs[i][1] * dv);
      bk.col.push(color.r, color.g, color.b); bk.sway.push(sway, ph, flutter);
    }
  }
  // A rounded clump of cards. kind picks the art; tone is the base tint.
  function clump(x, y, z, r, { n = 30, kind = 'leaf', tone = 0x9fbf8a, size = 0.7, sway = 0.6, flutter = 1, rng, squash = 0.8, shadeMin = 0.5 } = {}) {
    const base = toColor(tone); const cells = CELL[kind] || CELL.leaf; const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), el = Math.acos(rng.range(-0.75, 1)), rr = r * Math.pow(rng.next(), 0.42);
      const dx = Math.sin(el) * Math.cos(a) * rr, dy = Math.cos(el) * rr * squash, dz = Math.sin(el) * Math.sin(a) * rr;
      const k = lerp(shadeMin, 1.18, Math.min(1, Math.max(0, (dy / (r * squash) + 1) / 2))) * lerp(0.72, 1, rr / r) * rng.range(0.88, 1.1);
      col.copy(base).multiplyScalar(k); if (rng.chance(0.14)) col.offsetHSL(rng.range(-0.02, 0.04), 0, 0.03);
      card(x + dx, y + dy, z + dz, x, y - r * 0.2, z, size * rng.range(0.75, 1.2), rng.pick(cells), col, sway * (0.6 + 0.4 * rr / r), flutter, rng);
    }
  }
  // Tapered limb through points [{p:[x,y,z], r}].
  function limb(B, pts, sides = 8, color = 0xffffff) {
    const rings = pts.map((q, i) => ringXZ(q.p[0], q.p[1], q.p[2], q.r, q.r, sides));
    // tilt rings to follow the path
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[Math.max(0, i - 1)].p, p1 = pts[Math.min(pts.length - 1, i + 1)].p;
      _a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize(); _q.setFromUnitVectors(_b.set(0, 1, 0), _a);
      const c = pts[i].p; rings[i] = rings[i].map(v => { _n.set(v[0] - c[0], 0, v[2] - c[2]).applyQuaternion(_q); return [c[0] + _n.x, c[1] + _n.y, c[2] + _n.z]; });
    }
    const g = loft(rings, { closed: true, capEnd: true });
    const uv = g.attributes.uv; let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].p[0] - pts[i - 1].p[0], pts[i].p[1] - pts[i - 1].p[1], pts[i].p[2] - pts[i - 1].p[2]);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(pts[0].r * 7)), uv.getY(i) * len * 0.8);
    tint(g, color); B.add(mat.bark, g);
  }

  // Broadleaf street tree (camphor / autumn maple feel).
  function addTree(B, x, z, { h = 7, spread = 3.2, seed = 1, tone = 0x3d7a3c, trunk = 0.17, lean = 0.2, dense = 1, blossom = 0 } = {}) {
    const rng = new RNG(seed); const th = h * rng.range(0.4, 0.48); const lx = rng.range(-lean, lean), lz = rng.range(-lean, lean);
    const top = [x + lx, th, z + lz];
    limb(B, [{ p: [x, -0.05, z], r: trunk * 1.5 }, { p: [x + lx * 0.2, 0.35, z + lz * 0.2], r: trunk * 1.08 }, { p: [x + lx * 0.6, th * 0.6, z + lz * 0.6], r: trunk * 0.92 }, { p: top, r: trunk * 0.8 }], 9, 0xd8d2c8);
    const nb = rng.int(4, 6); const tips = [];
    for (let i = 0; i < nb; i++) {
      const a = i / nb * TAU + rng.range(-0.4, 0.4), out = spread * rng.range(0.55, 0.95), up = (h - th) * rng.range(0.35, 0.8);
      const mid = [top[0] + Math.cos(a) * out * 0.5, th + up * 0.62, top[2] + Math.sin(a) * out * 0.5], tip = [top[0] + Math.cos(a) * out, th + up, top[2] + Math.sin(a) * out];
      limb(B, [{ p: top, r: trunk * 0.55 }, { p: mid, r: trunk * 0.36 }, { p: tip, r: trunk * 0.16 }], 6, 0xd8d2c8); tips.push(tip, mid);
    }
    tips.push([top[0], h * 0.92, top[2]]);
    const baseCol = toColor(tone); const flowers = blossom ? 4 : 0;
    tips.forEach((t, i) => { const c = baseCol.clone().offsetHSL(rng.range(-0.015, 0.02), rng.range(-0.04, 0.04), rng.range(-0.03, 0.03)); const r = spread * rng.range(0.3, 0.4) * (i === tips.length - 1 ? 1.15 : 1); const sw = 0.4 + (t[1] - th) / (h - th) * 0.4;
      blobCluster(t[0], t[1] + 0.25, t[2], r, { tone: c, rng, sway: sw, flowers, flowerTone: blossom });
      clump(t[0], t[1] + 0.25, t[2], r * 1.12, { n: Math.round(7 * dense), tone: c.clone().multiplyScalar(1.05), size: 0.7, sway: sw + 0.15, rng, shadeMin: 0.55 }); });
    return { top };
  }
  // The old banyan of the temple square: several fused trunks, a wide canopy and hanging aerial roots.
  function addBanyan(B, x, z, { h = 11, spread = 7.5, seed = 5, tone = 0x447a3e } = {}) {
    const rng = new RNG(seed); const th = 3.4; const tips = [];
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4, o = 0.42; limb(B, [{ p: [x + Math.cos(a) * o * 1.9, -0.05, z + Math.sin(a) * o * 1.9], r: 0.5 }, { p: [x + Math.cos(a) * o, 1.1, z + Math.sin(a) * o], r: 0.36 }, { p: [x + Math.cos(a) * o * 0.5, th, z + Math.sin(a) * o * 0.5], r: 0.3 }], 9, 0xd2ccc2); }
    const nb = 8;
    for (let i = 0; i < nb; i++) {
      const a = i / nb * TAU + rng.range(-0.3, 0.3), out = spread * rng.range(0.6, 1.0), up = (h - th) * rng.range(0.25, 0.7);
      const p1 = [x + Math.cos(a) * out * 0.35, th + up * 0.55, z + Math.sin(a) * out * 0.35], p2 = [x + Math.cos(a) * out * 0.7, th + up * 0.9, z + Math.sin(a) * out * 0.7], p3 = [x + Math.cos(a) * out, th + up, z + Math.sin(a) * out];
      limb(B, [{ p: [x, th - 0.4, z], r: 0.26 }, { p: p1, r: 0.2 }, { p: p2, r: 0.13 }, { p: p3, r: 0.06 }], 7, 0xd2ccc2); tips.push(p2, p3);
      if (i % 2 === 0) for (let s = 0; s < 3; s++) { const t = rng.range(0.35, 0.8), rx = lerp(p1[0], p3[0], t), ry = lerp(p1[1], p3[1], t), rz = lerp(p1[2], p3[2], t); const g = cylB(0.012, 0.018, rng.range(1.2, 2.6), 4); g.rotateX(Math.PI); g.translate(rx + rng.range(-0.2, 0.2), ry, rz + rng.range(-0.2, 0.2)); tint(g, 0x9a8a78); B.add(mat.bark, g); }
    }
    tips.push([x, h * 0.9, z], [x + 1.5, h * 0.85, z - 1], [x - 1.4, h * 0.86, z + 1.2]);
    const baseCol = toColor(tone);
    for (const t of tips) { const c = baseCol.clone().offsetHSL(rng.range(-0.015, 0.02), 0, rng.range(-0.03, 0.03)); const r = spread * rng.range(0.24, 0.32); const sw = 0.35 + (t[1] - th) / (h - th) * 0.35;
      blobCluster(t[0], t[1] + 0.4, t[2], r, { tone: c, rng, sway: sw }); clump(t[0], t[1] + 0.4, t[2], r * 1.1, { n: 8, tone: c, size: 0.9, sway: sw + 0.1, rng, shadeMin: 0.5 }); }
  }
  // Potted plant. kind: 'leaf' | 'bougainvillea' | 'yellow' | 'fern' | 'round' | 'tree'
  function addPot(B, x, y, z, { kind = 'leaf', s = 1, pot = 0xa0553a, seed = 1, tone } = {}) {
    const rng = new RNG(seed * 13 + 7); const pr = 0.17 * s, ph = 0.3 * s;
    const g = loft([ringXZ(x, y, z, pr * 0.72, pr * 0.72, 10), ringXZ(x, y + ph * 0.9, z, pr, pr, 10), ringXZ(x, y + ph, z, pr * 1.08, pr * 1.08, 10), ringXZ(x, y + ph, z, pr * 0.9, pr * 0.9, 10), ringXZ(x, y + ph * 0.86, z, pr * 0.86, pr * 0.86, 10)], { capEnd: true });
    tint(g, pot); gradY(g, 0.7, 1.05); B.add(mat.plastic, g);
    const top = y + ph;
    if (kind === 'tree') { limb(B, [{ p: [x, top - 0.05, z], r: 0.035 * s }, { p: [x + 0.04, top + 0.5 * s, z], r: 0.025 * s }, { p: [x, top + 0.9 * s, z + 0.03], r: 0.015 * s }], 5, 0xcfc8ba); clump(x, top + 1.05 * s, z, 0.4 * s, { n: 16, tone: tone || 0x9cc084, size: 0.42 * s, sway: 0.5, rng }); }
    else if (kind === 'fern') clump(x, top + 0.22 * s, z, 0.16 * s, { n: 9, kind: 'fern', tone: tone || 0xa5c88a, size: 0.85 * s, sway: 0.35, rng, squash: 0.5, shadeMin: 0.7 });
    else if (kind === 'round') clump(x, top + 0.32 * s, z, 0.3 * s, { n: 11, kind: 'round', tone: tone || 0x9ec486, size: 0.6 * s, sway: 0.35, rng, shadeMin: 0.6 });
    else { clump(x, top + 0.3 * s, z, 0.33 * s, { n: 14, kind, tone: tone || (kind === 'leaf' ? 0x9cc084 : 0xffffff), size: 0.44 * s, sway: 0.3, rng, shadeMin: 0.62 }); }
  }
  // A drift of foliage along a line (bougainvillea spilling over a wall, a hedge, weeds along a kerb).
  function addDrift(p0, p1, { r = 0.5, kind = 'bougainvillea', n = 6, tone = 0xffffff, size = 0.5, seed = 3, sway = 0.4, per = 14 } = {}) {
    const rng = new RNG(seed);
    for (let i = 0; i < n; i++) { const t = (i + rng.range(0.1, 0.9)) / n; clump(lerp(p0[0], p1[0], t) + rng.range(-r, r) * 0.4, lerp(p0[1], p1[1], t) + rng.range(-r, r) * 0.5, lerp(p0[2], p1[2], t) + rng.range(-r, r) * 0.4, r * rng.range(0.7, 1.2), { n: per, kind, tone, size, sway, rng, shadeMin: 0.6 }); }
  }
  function build(parent) {
    const meshes = [];
    for (const [, c] of chunks) {
      if (!c.pos.length) continue; const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(c.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(c.col, 3)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(c.sway, 3)); g.computeBoundingSphere(); g.boundingSphere.radius += 1;
      const m = new THREE.Mesh(g, material); m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = depthMaterial; m.name = 'foliage'; parent.add(m); meshes.push(m);
    }
    for (const [, c] of blobChunks) {
      if (!c.pos.length) continue; const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(c.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c.col, 3)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(c.sway, 3)); g.setIndex(c.idx);
      g.computeBoundingSphere(); g.boundingSphere.radius += 1;
      const m = new THREE.Mesh(g, blobMaterial); m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = blobDepth; m.name = 'foliageBlob'; parent.add(m); meshes.push(m);
    }
    blobChunks.clear(); chunks.clear(); return meshes;
  }
  return { material, addTree, addBanyan, addPot, addDrift, clump, blob, blobCluster, limb, build, update(t) { windU.uWindTime.value = t; }, wind: windU };
}
