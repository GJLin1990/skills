// 螢火森林的佈置：樹屋村和吊橋、樹根拱門、夜光巨菇、蘑菇屋、鈴蘭燈、小動物，還有樹縫間照下來的光。
import * as THREE from 'three';
import { litMaterial, model, solidMaterial } from './solid.js';
import { U } from './env.js';

const C = (h) => new THREE.Color(h);
const CAPS = [['#b79bff', '#a98cff'], ['#7fe0d0', '#5fd8c8'], ['#ffb48c', '#ffab7a'], ['#ff9fc4', '#ff90b8']].map(([a, b]) => [C(a), b]);

// 巨菇夜裡最頂端亮著一圈柔柔的白光，像頂著一顆月亮
const MOONCAP = `float m = smoothstep(0.62, 0.97, vON.y) * step(2.2, vOP.y), lit = m * m * 9.0; vec3 hue = mix(vec3(1.0), vec3(0.86, 0.95, 0.90) / max(diffuseColor.rgb, vec3(0.25)), 0.8);`;

/** 一整張模型橫跨賽道，左右照寬度縮放；遠近換精細度交給 landview 的 big */
function span(d, id, x, y, z, yaw, sx, tilt = 0, near = 34, mid = 90) {
  const m = new THREE.Mesh(model(id, 1).geo, solidMaterial());
  m.position.set(x, y, z);
  m.rotation.set(0, yaw, tilt, 'YXZ');
  m.scale.x = sx;
  m.castShadow = m.receiveShadow = true;
  (d.big ??= []).push({ m, id, near, mid });
  d.extra.push(m);
  return m;
}

/** 先放：大東西佔好位置，樹才不會長在裡面 */
export function grove(d) {
  const { rnd, s, track, L } = d;
  const a = {};
  const room = (p, r) => d.zones.push([p.x, p.z, r]);

  /* 樹屋：成對的中間有一座吊橋，車子從底下開過去 */
  for (const [u, k, off] of [[0.0172, 1.14, 7.6], [0.1585, 1.1, 7.2], [0.6655, 1.12, 7.4], [0.9335, 1.14, 7.6]]) {
    const pair = [1, -1].map((sd) => {
      const p = d.side(u, off, sd);
      const tint = C(['#6fae45', '#7cb648', '#5f9e3c'][(rnd() * 3) | 0]);
      s.add('treehouse', p.x, p.y - 0.2, p.z, p.yaw + sd * 0.55, k, tint);
      room(p, 5.6);
      room(d.side(u - 9 / L, 6.5, sd), 3.4); // 開過來的時候，前面不要有樹擋著
      d.lamp(p.x, p.y + 6.2 * k, p.z, 21, '#ffbe62');
      return p;
    });
    const [A, B] = pair;
    const [ya, yb] = pair.map((p) => p.y - 0.2 + 6.3 * k);
    const w = Math.hypot(A.x - B.x, A.z - B.z) - 2 * 2.9 * k;
    // 模型的 +x 端接哪一棵樹，就往哪邊斜
    const yaw = Math.atan2(-(A.z - B.z), A.x - B.x);
    span(d, 'ropebridge', (A.x + B.x) / 2, (ya + yb) / 2, (A.z + B.z) / 2, yaw, w / 20, Math.atan2(ya - yb, w), 30, 80);
    d.lamp((A.x + B.x) / 2, (ya + yb) / 2 - 3, (A.z + B.z) / 2, 18, '#ffc46a');
  }
  for (const [u, sd, k, off] of [[0.0585, 1, 1.0, 8], [0.0905, -1, 1.1, 8.4], [0.2475, 1, 1.05, 8.4], [0.6325, -1, 1.05, 9], [0.9085, 1, 1.05, 8.4]]) {
    const p = d.side(u, off, sd);
    if (!d.free(p.x, p.z, 2, 6)) continue;
    s.add('treehouse', p.x, p.y - 0.2, p.z, p.yaw + sd * 0.5, k, C('#74b146'));
    room(p, 5.4);
    room(d.side(u - 9 / L, 6.5, sd), 3);
    d.lamp(p.x, p.y + 6.2 * k, p.z, 20, '#ffbe62');
  }

  /* 樹根拱門 */
  for (const u of [0.1735, 0.2585, 0.8765]) {
    track.at(u * L, 0, a);
    const half = a.w + 4.1;
    span(d, 'rootarch', a.x, a.y - 0.2, a.z, a.yaw, half / 13.5);
    for (const e of [-1, 1]) {
      const [x, z] = [a.x - a.tz * e * half, a.z + a.tx * e * half];
      d.zones.push([x, z, 3]);
      d.lamp(x, a.y + 2, z, 12, '#58e0c8');
    }
    d.lamp(a.x, a.y + 6, a.z, 16, '#ffcf7a');
  }

  /* 蘑菇小徑的小村子 */
  for (const [u, sd, off, c] of [[0.1795, -1, 9, '#e8503a'], [0.1882, 1, 9.5, '#f08a3c'], [0.1985, -1, 9.5, '#c95ab0'], [0.2085, 1, 9, '#e8503a'], [0.2178, -1, 9.5, '#f0b03c']]) {
    const p = d.side(u, off, sd);
    if (!d.free(p.x, p.z, 1, 6)) continue;
    s.add('shroomhouse', p.x, p.y - 0.1, p.z, p.yaw - sd * 0.35, 1.25, C(c));
    d.lamp(p.x + Math.sin(p.yaw) * 3, p.y + 2, p.z + Math.cos(p.yaw) * 3, 15, '#ffc26a');
    room(p, 5);
    room(d.side(u - 6 / L, 6, sd), 2.6);
  }

  /* 夜光巨菇：傘蓋比護欄高很多，從樹和樹之間探出來 */
  for (const [u0, u1, n] of [[0.1765, 0.2235, 7], [0.8335, 0.8935, 10], [0.6985, 0.7135, 3], [0.5905, 0.6005, 2]])
    for (let i = 0; i < n; i++) {
      const sd = i % 2 ? 1 : -1;
      const p = d.side(u0 + ((u1 - u0) * (i + 0.3 + rnd() * 0.4)) / n, 6.4 + rnd() * 3.2, sd);
      if (!d.free(p.x, p.z, 1.6, 5.4)) continue;
      const [c, lit] = CAPS[(i * 3 + (u0 > 0.8 ? 1 : 0)) % 4];
      const k = 0.95 + rnd() * 0.45;
      s.add('glowcap', p.x, p.y - 0.1, p.z, rnd() * 6.3, k, c, { mat: litMaterial('mooncap', MOONCAP) });
      d.lamp(p.x, p.y + 5 * k, p.z, 19, lit);
      room(p, 3.6);
    }

  /* 鈴蘭燈：這幾段路用它當路燈 */
  d.bells = [[0.168, 0.226], [0.829, 0.897], [0.69, 0.7165]];
  for (const [u0, u1] of d.bells)
    for (let at = u0 * L, i = 0; at < u1 * L; at += 15, i++) {
      const sd = i % 2 ? 1 : -1;
      const p = d.side(at / L, 3.9, sd);
      if (d.land.deck[track.idx(Math.round(at / track.step))] > 0.1 || d.inside(at / L)) continue;
      s.add('bellflower', p.x, p.y - 0.05, p.z, p.yaw - Math.PI / 2 + (rnd() - 0.5) * 0.3, 1.18 + rnd() * 0.2, C(['#fff0cf', '#ffd3e6', '#d6ecff'][i % 3]), { tiny: 200 });
      d.lamp(p.x, p.y + 3, p.z, 13, ['#ffe0a0', '#ffb8d8', '#b8dcff'][i % 3]);
    }

  /* 倒木和長青苔的大石頭：小動物喜歡站在上面 */
  const perch = [];
  for (const [u, sd, off, id, k] of [
    [0.0655, -1, 6.2, 'mosslog', 1.05], [0.1005, 1, 6.6, 'boulder', 1.0], [0.1445, -1, 6.4, 'mosslog', 1.1], [0.1665, 1, 7, 'boulder', 1.1], [0.2365, 1, 6.2, 'mosslog', 1.05], [0.2725, -1, 7, 'boulder', 1.15],
    [0.5765, 1, 6.6, 'boulder', 1.05], [0.6185, -1, 6.4, 'mosslog', 1.1], [0.6525, 1, 6.6, 'boulder', 1.1], [0.6815, -1, 6.4, 'mosslog', 1.1], [0.8665, -1, 6.4, 'mosslog', 1.1], [0.8995, 1, 6.8, 'boulder', 1.1], [0.9225, -1, 6.3, 'mosslog', 1.05], [0.9545, 1, 7, 'boulder', 1.05],
  ]) {
    const p = d.side(u, off, sd);
    if (!d.free(p.x, p.z, 1.4, 5)) continue;
    s.add(id, p.x, p.y - 0.12, p.z, p.yaw + (rnd() - 0.5) * 0.5, k, C(['#74b146', '#86b84c', '#5f9e3c'][(rnd() * 3) | 0]));
    room(p, 3);
    perch.push([p, id === 'mosslog' ? 1.13 * k : 1.95 * k]);
  }
  const on = ['squirrel', 'owlF', 'hedgehog', 'squirrel', 'hedgehog', 'squirrel', 'hedgehog'];
  perch.forEach(([p, h], i) => {
    const id = on[i % on.length];
    if (id === 'owlF') return;
    s.add(id, p.x, p.y + h - 0.2, p.z, p.yaw + (rnd() - 0.5) * 0.6, id === 'hedgehog' ? 1.35 : 1.25, null, { tiny: 130 });
  });
  /* 小鹿、狐狸、貓頭鷹：在林子邊看比賽 */
  for (const [u, sd, off, id, k, turn] of [
    [0.0505, -1, 5.6, 'fawn', 1.15, 0.5], [0.0515, -1, 7.4, 'fawn', 0.95, -0.4], [0.0785, 1, 5.2, 'fox', 1.3, 0.2], [0.1068, -1, 5.3, 'owlF', 1.05, 0.2], [0.2305, -1, 5.6, 'fawn', 1.15, -0.5], [0.2665, 1, 5.2, 'fox', 1.3, -0.2],
    [0.1925, -1, 5.2, 'owlF', 1.05, 0], [0.5845, -1, 5.6, 'fawn', 1.15, 0.5], [0.6425, 1, 5.2, 'fox', 1.3, 0.1], [0.6435, 1, 6.9, 'fox', 1.05, -0.5], [0.6935, 1, 5.4, 'owlF', 1.1, 0], [0.8575, 1, 5.3, 'owlF', 1.1, 0.2], [0.8835, -1, 5.6, 'fawn', 1.15, 0.3], [0.8845, -1, 7.5, 'fawn', 0.95, -0.6], [0.9165, 1, 5.2, 'fox', 1.3, 0.2],
  ]) {
    const p = d.side(u, off, sd);
    if (!d.free(p.x, p.z, 0.8, 4.4)) continue;
    s.add(id, p.x, p.y - 0.05, p.z, p.yaw + turn, k);
    room(p, 1.7);
  }
}

/** 樹縫間照下來的光：白天是暖暖的陽光，晚上是很淡的月光。方向跟著太陽走 */
export function shafts(d) {
  const { rnd, track, L, q } = d;
  const [pos, side, k] = [[], [], []];
  const idx = [];
  const a = {};
  const n = [22, 34, 44][q.level];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.2 + rnd() * 0.6) / n;
    if (d.inside(u) || (u > 0.285 && u < 0.56)) continue; // 螺旋坡和地底沒有
    track.at(u * L, 0, a);
    const o = (rnd() - 0.5) * 2 * (a.w + 5);
    for (let b = 0; b < 3; b++) {
      const [ox, oz] = [o + (rnd() - 0.5) * 7, (rnd() - 0.5) * 9];
      const [x, z] = [a.x - a.tz * ox + a.tx * oz, a.z + a.tx * ox + a.tz * oz];
      const w = 0.55 + rnd() * 1.1;
      const at = pos.length / 3;
      const dim = 0.55 + rnd() * 0.45;
      for (const [e, h] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) (pos.push(x, a.y - 0.1, z), side.push(e, h, w), k.push(dim));
      idx.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  const f = (v, c) => new THREE.Float32BufferAttribute(v, c);
  g.setAttribute('position', f(pos, 3)).setAttribute('aS', f(side, 3)).setAttribute('aK', f(k, 1)).setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: U,
    vertexShader: /* glsl */ `
      attribute vec3 aS; attribute float aK; uniform vec3 uSun; uniform float uNight; varying vec2 vQ; varying float vF;
      void main() {
        vec3 D = normalize(vec3(uSun.x, max(uSun.y, 0.62), uSun.z));
        vec3 c = position + D * aS.y * 17.0;
        vec3 e = normalize(cross(D, cameraPosition - c));
        vec3 p = c + e * aS.x * aS.z * mix(1.35, 0.8, aS.y);
        float far = length(position.xz - cameraPosition.xz);
        vQ = vec2(aS.x, aS.y);
        vF = aK * smoothstep(7.0, 20.0, far) * smoothstep(105.0, 55.0, far);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunCol; uniform float uNight; varying vec2 vQ; varying float vF;
      void main() {
        float e = 1.0 - vQ.x * vQ.x;
        vec3 c = mix(uSunCol * 0.040, vec3(0.045, 0.085, 0.120), smoothstep(0.1, 0.9, uNight));
        gl_FragColor = vec4(c * e * e * vF * smoothstep(0.0, 0.16, vQ.y) * smoothstep(1.0, 0.45, vQ.y), 1.0);
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 7;
  return m;
}
