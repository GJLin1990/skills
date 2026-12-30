// 實拍材質（Poly Haven，CC0）：顏色＋凹凸＋粗糙度，疊成一疊給所有表面共用
import * as THREE from 'three';
import { G } from '../fx/env.js';
export const LAYERS = ['asphalt', 'paving', 'grass', 'forest', 'concrete', 'metal', 'bark', 'wood', 'plaster'];
export const TX = '\n' + LAYERS.map((n, i) => `#define TX_${n.toUpperCase()} ${i}.0`).join('\n') + /* glsl */`
  uniform mediump sampler2DArray uTxC, uTxN;
  vec3 txc(float l, vec2 p){ return texture(uTxC, vec3(p, l)).rgb; }
  vec3 txn(float l, vec2 p){ vec3 t = texture(uTxN, vec3(p, l)).rgb; return vec3(t.xy * 2.0 - 1.0, t.z); }`;
export async function loadPbr(size, base = 'tx/') {
  const n = LAYERS.length, C = new Uint8Array(size * size * 4 * n), N = new Uint8Array(size * size * 4 * n); C.fill(140); N.fill(128);
  const one = async (url, out, i) => { const img = new Image(); img.src = url; await img.decode(); const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, size, size); out.set(x.getImageData(0, 0, size, size).data, i * size * size * 4); };
  const r = await Promise.allSettled(LAYERS.flatMap((k, i) => [one(`${base}${k}_c.jpg`, C, i), one(`${base}${k}_n.jpg`, N, i)])); const bad = r.filter(e => e.status === 'rejected').length; if (bad) console.warn('材質少了', bad);
  const mk = (d, srgb) => { const t = new THREE.DataArrayTexture(d, size, size, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  G.uTxC = { value: mk(C, true) }; G.uTxN = { value: mk(N, false) };
}
