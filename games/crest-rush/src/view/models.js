// 讀取 tools/sculpt/bake.mjs 烘焙好的網格（全部打包在單一檔案裡，不用另外下載）
import * as THREE from 'three';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';

const TYPES = { Int16Array, Int8Array, Uint8Array, Uint16Array, Uint32Array };
const lin = new Float32Array(256).map((_, i) => new THREE.Color().setRGB(i / 255, 0, 0, THREE.SRGBColorSpace).r);

/** 還原差分＋位元平面（tools/sculpt/bake.mjs 的 squeeze） */
function restore(u, at, n, Type, st) {
  const a = new Type(n);
  const B = Type.BYTES_PER_ELEMENT;
  const m = n / st;
  for (let i = 0; i < n; i++) {
    const p = at + (i % st) * m + ((i / st) | 0);
    let z = u[p];
    for (let b = 1; b < B; b++) z |= u[p + b * n] << (8 * b);
    a[i] = (i < st ? 0 : a[i - st]) + ((z >>> 1) ^ -(z & 1));
  }
  return a;
}

/** src：包在程式裡的 data URI，或下載好的內容 */
export function unpack(src) {
  let z = src;
  if (typeof src === 'string') {
    const s = atob(src.slice(src.indexOf(',') + 1));
    z = new Uint8Array(s.length);
    for (let i = 0; i < z.length; i++) z[i] = s.charCodeAt(i);
  }
  const u = gunzipSync(z);
  const len = new DataView(u.buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + len)));
  const base = 4 + len;
  const out = {};
  for (const h of head) {
    const b = {};
    for (const [k, [off, n, type, st]] of Object.entries(h.b)) b[k] = restore(u, base + off, n, TYPES[type], st);
    out[h.name] = { ...h, b };
  }
  return out;
}

/** 還原成 BufferGeometry。凹處的暗度直接乘進頂點色，偏暖才不會髒 */
export function geometry(m) {
  const g = new THREE.BufferGeometry();
  const { b } = m;
  const n = b.pos.length / 3;
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(b.pos, (v) => (v / 16000) * (m.size ?? 1)), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(b.nor, (v) => v / 127), 3));
  if (b.col) {
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const ao = b.col[i * 4 + 3] / 255;
      for (let k = 0; k < 3; k++) c[i * 3 + k] = lin[b.col[i * 4 + k]] * (ao + (1 - ao) * [0.42, 0.33, 0.36][k]);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  if (b.uv) g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(b.uv, (v) => v / 65535), 2));
  if (b.fur) g.setAttribute('fur', new THREE.BufferAttribute(b.fur, 1, true));
  if (b.surf) g.setAttribute('surf', new THREE.BufferAttribute(b.surf, 4, true)); // 粗糙、金屬、發光/8
  if (b.bi) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(b.bi, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(b.bw, 4, true));
  }
  g.setIndex(new THREE.BufferAttribute(b.idx, 1));
  return g;
}
