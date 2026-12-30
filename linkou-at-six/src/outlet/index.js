// 把烘好的 outlet 載進場景，並把它原本的簡單方塊拿掉
import * as THREE from 'three';
import meta from '../../assets/outlet.json';
import { M } from './mesh.js';
import { Y0 } from './plan.js';
import { outletMaterial, glassMaterial, waterMaterial } from './material.js';
import { PLANT, BASE, plantMaterial } from './plants.js';
import { SETS } from './props.js';
import { outletSheet, createFronts } from './fronts.js';
import { mulberry32 } from '../lib/util.js';
export async function createOutlet(scene, U, Q) {
  const g = new THREE.Group(); g.name = 'outlet'; scene.add(g); const { nv, ni } = meta;
  const res = await fetch('outlet.bin'); if (!res.ok) throw new Error('outlet.bin ' + res.status); let buf = await res.arrayBuffer(); const h = new Uint8Array(buf, 0, 2); if (h[0] === 0x1f && h[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  let o = 0; const take = (C, n) => { const a = new C(buf, o, n); o += a.byteLength; return a; }; const geo = new THREE.BufferGeometry(), at = (n, a, s, z) => geo.setAttribute(n, new THREE.BufferAttribute(a, s, z)); at('position', take(Float32Array, nv * 3), 3); at('uv', take(Float32Array, nv * 2), 2); geo.setIndex(new THREE.BufferAttribute(take(Uint32Array, ni), 1)); at('normal', take(Int8Array, nv * 4), 4, true); { const c = take(Uint8Array, nv * 4), f = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) f[i * 3 + k] = (c[i * 4 + k] / 255) ** 2; at('color', f, 3); } at('aB', take(Uint8Array, nv * 4), 4, true); at('aL', take(Uint8Array, nv * 4), 4, true); { const m = take(Uint8Array, nv * 4), f = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { f[i * 2] = m[i * 4]; f[i * 2 + 1] = m[i * 4 + 1] / 64; } at('aM', f, 2); } geo.computeBoundingSphere();
  const mat = outletMaterial('b', U), shell = new THREE.Mesh(geo, mat); shell.castShadow = shell.receiveShadow = true; shell.name = 'shell'; mat.shadowSide = THREE.DoubleSide; g.add(shell);
  const simple = (d) => { const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); e.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3)); e.setIndex(d.i); e.computeBoundingSphere(); return e; }; const glass = new THREE.Mesh(simple(meta.G), glassMaterial()); glass.renderOrder = 3; glass.userData.noFar = true; const water = new THREE.Mesh(simple(meta.W), waterMaterial()); water.renderOrder = 2; water.userData.noFar = true; g.add(glass, water);
  const sheet = outletSheet(), fronts = createFronts(meta.fronts, meta.signs, meta.probes, sheet.tex); g.add(fronts);
  // 植物與家具
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), r = mulberry32(77), pm = plantMaterial(), ia = (n, f) => new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => f(i >> 2)[i & 3]), 4); const P = meta.plants.map((p, i) => ({ ...p, pr: meta.probes.plants[i] }));
  for (const p of P.filter(p => p.k === 'pot')) { p.k = 'shrub'; p.h = 0.9; }
  for (const k in PLANT) PLANT[k].forEach((mk, vi) => { const l = P.filter(p => p.k === k).filter((_, i) => i % PLANT[k].length === vi); if (!l.length) return; const e = mk(), n = l.length; const rnd = l.map(() => r()); e.setAttribute('aI', ia(n, i => [rnd[i], l[i].h / BASE[k], k === 'fan' ? 1 : 0, l[i].red ? 1 : 0])); e.setAttribute('aB', ia(n, i => l[i].pr.slice(0, 4))); e.setAttribute('aL', ia(n, i => l[i].pr.slice(4))); const im = new THREE.InstancedMesh(e, pm, n); l.forEach((p, i) => { const s = p.h / BASE[k]; M4.compose(v.set(p.x, Y0 + p.y, p.z), q.setFromAxisAngle(Y, rnd[i] * 6.28 + i), sc.set(k === 'fan' ? 1 : s, s, k === 'fan' ? 1 : s)); im.setMatrixAt(i, M4); }); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; if (k !== 'fan') im.userData.noFar = true; g.add(im); });
  const sm = outletMaterial('s', U); sm.side = THREE.FrontSide; for (const k in SETS) { const l = meta.sets.map((s, i) => ({ ...s, pr: meta.probes.sets[i] })).filter(s => s.k === k); if (!l.length) continue; const e = SETS[k]().geometry(), n = l.length; e.setAttribute('aB', ia(n, i => l[i].pr.slice(0, 4))); e.setAttribute('aL', ia(n, i => l[i].pr.slice(4))); const im = new THREE.InstancedMesh(e, sm, n); l.forEach((s, i) => { M4.compose(v.set(s.x, Y0 + s.y, s.z), q.setFromAxisAngle(Y, -(s.a || 0)), sc.set(1, 1, 1)); im.setMatrixAt(i, M4); }); im.computeBoundingSphere(); im.castShadow = im.receiveShadow = true; im.userData.noFar = true; g.add(im); }
  return { group: g, meta, sheet, shell };
}
