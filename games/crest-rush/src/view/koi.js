// 鯉魚旗：最大的黑色真鯉、紅色緋鯉、藍色小鯉，和最上面五色的吹流し。風從嘴巴灌進去，整條在空中游。
// 一個網格畫一整群；身體怎麼擺、鱗片和眼睛都在著色器裡算。嘴巴在原點，身體往 +X 伸，長度 1。
import * as THREE from 'three';
import { mat4 } from './kit.js';
import { patchMaterial } from './env.js';

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 魚身：一圈一圈的布筒，尾巴壓扁再張開 */
function carp(nu, nv) {
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const tail = sm(0.80, 1, u);
    const h = (0.098 + 0.034 * sm(0, 0.22, u)) * (1 - 0.66 * sm(0.34, 0.84, u)) + 0.105 * tail;
    const w = (0.098 + 0.014 * sm(0, 0.2, u)) * (1 - 0.68 * sm(0.34, 0.84, u)) * (1 - 0.94 * tail);
    for (let j = 0; j <= nv; j++) {
      const a = (j / nv) * Math.PI * 2;
      const y = Math.cos(a);
      pos.push(u - 0.085 * tail * (1 - Math.abs(y)), y * h, Math.sin(a) * w);
      uvs.push(u, j / nv, 0);
      if (i < nu && j < nv) { const k = i * (nv + 1) + j; idx.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1); }
    }
  }
  const fin = (pts) => { const b = pos.length / 3; for (const [x, y, z, f] of pts) { pos.push(x, y, z); uvs.push(x, f, 1); } for (let i = 1; i < pts.length - 1; i++) idx.push(b, b + i, b + i + 1); };
  fin([[0.27, 0.115, 0, 0], [0.33, 0.2, 0, 1], [0.44, 0.205, 0, 1], [0.56, 0.085, 0, 0]]); // 背鰭
  for (const s of [-1, 1]) {
    fin([[0.24, -0.06, s * 0.085, 0], [0.33, -0.13, s * 0.17, 1], [0.41, -0.115, s * 0.16, 1], [0.34, -0.06, s * 0.075, 0]]); // 胸鰭
    fin([[0.55, -0.075, s * 0.03, 0], [0.62, -0.145, s * 0.07, 1], [0.67, -0.13, s * 0.06, 1], [0.63, -0.06, s * 0.025, 0]]);
  }
  return [pos, uvs, idx];
}
/** 吹流し：一個圈，下面接十條彩帶 */
function streamer(nu) {
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let k = 0; k < 10; k++) {
    const b = pos.length / 3;
    for (let i = 0; i <= nu; i++) for (const e of [0, 1]) {
      const u = i / nu;
      const a = ((k + (e ? 1 : 0) + (e ? -1 : 1) * 0.10 * sm(0.1, 0.2, u)) / 10) * Math.PI * 2;
      pos.push(u, Math.cos(a) * 0.085, Math.sin(a) * 0.085);
      uvs.push(u, k + 0.5, 2);
      if (i < nu && e) { const q = b + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
  }
  return [pos, uvs, idx];
}

const geo = ([pos, uvs, idx]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aU', new THREE.Float32BufferAttribute(uvs, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

const cloth = () => patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.72, side: THREE.DoubleSide }), {
  key: 'koi',
  vertPars: 'attribute vec3 aU; varying vec3 vU; varying float vSh; uniform float uTime;',
  begin: /* glsl */ `{
    vU = aU; float u = position.x, ph = instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 0.43 + instanceMatrix[3].y * 1.9;
    float gust = 0.75 + 0.25 * sin(uTime * 0.43 + ph * 0.2);
    if (aU.z > 1.5) ph += aU.y * 0.9;
    float w = u * (0.35 + 0.65 * u);
    // 左右擺、上下飄，再加一點被風放掉時的垂
    float sw = sin(u * 5.4 - uTime * 4.6 + ph);
    transformed.z += (sw * 0.085 + sin(u * 10.0 - uTime * 7.1 + ph * 2.0) * 0.018) * w * gust;
    transformed.y += (sin(u * 4.3 - uTime * 3.7 + ph * 1.3) * 0.060 - 0.10 * (1.25 - gust) * u) * w;
    float a = 0.16 * sin(uTime * 0.52 + ph * 0.5) + 0.07 * sin(uTime * 1.3 + ph);
    transformed.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * transformed.xz;
    vSh = cos(u * 5.4 - uTime * 4.6 + ph) * w; // 皺褶的明暗
  }`,
  fragPars: 'varying vec3 vU; varying float vSh;',
  color: /* glsl */ `{
    vec3 tint = diffuseColor.rgb, cream = vec3(0.98, 0.93, 0.80), gold = vec3(0.98, 0.70, 0.22), ink = vec3(0.015, 0.014, 0.025);
    vec3 c = tint;
    float u = vU.x;
    if (vU.z > 1.5) { // 吹流し五色
      float k = mod(floor(vU.y), 5.0);
      c = k < 0.5 ? vec3(0.03, 0.30, 0.62) : k < 1.5 ? vec3(0.80, 0.05, 0.06) : k < 2.5 ? vec3(0.95, 0.62, 0.06) : k < 3.5 ? vec3(0.95) : vec3(0.05, 0.42, 0.20);
      c = mix(gold, c, smoothstep(0.045, 0.05, u));
    } else if (vU.z > 0.5) { // 鰭：一條一條的骨
      float r = abs(fract(vU.x * 42.0 + vU.y * 0.6) - 0.5) * 2.0, f = fwidth(vU.x * 42.0);
      c = mix(mix(tint, cream, 0.42), cream, smoothstep(0.55, 0.85, r) * smoothstep(0.7, 0.25, f) * 0.8);
    } else {
      float a = abs(vU.y * 2.0 - 1.0); a = 1.0 - a; // 0 背脊、1 肚子（a 沿著身體半圈）
      float half_ = 0.40 * (1.0 - 0.6 * smoothstep(0.34, 0.84, u)), y = a * half_; // 大約的公尺（身長 = 1）
      float belly = smoothstep(0.70, 0.76, a);
      // 鱗片：一排一排交錯的半圓
      vec2 q = vec2((u - 0.215) / 0.052, a * 6.0); float row = floor(q.x); vec2 f = vec2(fract(q.x), fract(q.y + 0.5 * mod(row, 2.0)) - 0.5);
      float fq = max(fwidth(q.x), fwidth(q.y)), near = smoothstep(0.75, 0.25, fq);
      float e = length(vec2((f.x - 0.05) * 0.95, f.y * 1.5)); // 圓心在前面，弧朝尾巴
      float rim = smoothstep(0.62, 0.70, e) * (1.0 - smoothstep(0.80, 0.86, e)), sh = smoothstep(0.1, 0.8, f.x);
      float body = smoothstep(0.205, 0.215, u) * (1.0 - smoothstep(0.80, 0.86, u));
      c = mix(tint, mix(tint * (0.72 + 0.45 * sh), mix(tint, cream, 0.78), rim), body * near * (1.0 - belly));
      c = mix(c, mix(tint, cream, 0.14), body * (1.0 - near));
      c = mix(c, mix(cream, gold, 0.25 * smoothstep(0.4, 0.5, abs(fract(q.x) - 0.5)) * near), belly * (1.0 - smoothstep(0.80, 0.9, u)));
      // 尾巴一條一條
      float tl = smoothstep(0.83, 0.87, u), r = abs(fract(vU.y * 14.0) - 0.5) * 2.0;
      c = mix(c, mix(mix(tint, cream, 0.25), cream, smoothstep(0.5, 0.8, r) * smoothstep(0.6, 0.2, fwidth(vU.y * 14.0))), tl);
      // 鰓蓋：兩道彎彎的金邊和白邊；嘴巴一圈白
      float g = u + 0.055 * pow(abs(a - 0.45) * 1.9, 2.0);
      c = mix(c, cream, smoothstep(0.172, 0.176, g) * (1.0 - smoothstep(0.188, 0.192, g)));
      c = mix(c, gold, smoothstep(0.196, 0.199, g) * (1.0 - smoothstep(0.208, 0.211, g)) * (1.0 - belly));
      c = mix(cream, c, smoothstep(0.022, 0.027, u));
      // 大眼睛
      float d = length(vec2(u - 0.098, y - 0.128));
      c = mix(c, gold, 1.0 - smoothstep(0.056, 0.060, d)); c = mix(c, vec3(1.0), 1.0 - smoothstep(0.047, 0.050, d)); c = mix(c, ink, 1.0 - smoothstep(0.027, 0.030, d));
      c = mix(c, vec3(1.0), 1.0 - smoothstep(0.008, 0.011, length(vec2(u - 0.088, y - 0.118))));
    }
    diffuseColor.rgb = c * (1.0 + 0.55 * vSh);
  }`,
  // 布很薄，燈光和月光會透過來
  emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.05 + 0.30 * uNight);',
});

export const KOIC = { ma: '#22242f', hi: '#e0301f', ao: '#1f63d6', mi: '#1fa06a', da: '#f08a1c', mo: '#ef6fa4', mu: '#7a4fd0' };

/** list：[種類（carp｜fuki）, x, y, z, 長度, 朝向（身體往哪飄）, 顏色] */
export function koinobori(list, level) {
  const mat = cloth();
  const out = new THREE.Group();
  for (const [kind, g] of [['carp', carp([13, 18, 24][level], [8, 12, 16][level])], ['fuki', streamer([8, 12, 16][level])]]) {
    // 一區一區分開，看不到的那幾區就不用畫
    const cells = new Map();
    for (const a of list) if (a[0] === kind) { const id = Math.round(a[1] / 130) + ',' + Math.round(a[3] / 130); if (!cells.has(id)) cells.set(id, []); cells.get(id).push(a); }
    const shape = geo(g);
    for (const L of cells.values()) {
    const m = new THREE.InstancedMesh(shape, mat, L.length);
    L.forEach(([, x, y, z, k, yaw, c], i) => {
      m.setMatrixAt(i, mat4(x, y, z, 0, yaw - Math.PI / 2, 0, k)); // +X 轉到 yaw 的方向
      m.setColorAt(i, new THREE.Color(c ?? '#ffffff'));
    });
    m.computeBoundingSphere();
    m.boundingSphere.radius += 4; // 布會飄
    m.castShadow = true;
    out.add(m);
    }
  }
  return out;
}
