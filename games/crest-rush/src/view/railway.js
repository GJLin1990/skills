// 廢墟城市的高架鐵軌：鏽掉的鋼梁、橋墩、兩側的枯草、斷掉的地方、月台，還有從斷口栽下去的電車。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry } from '../sim/world.js';
import { moon } from './monster.js';
import { mummies } from './mummy.js';
import { paint, solidMaterial } from './solid.js';

/** 斷開的位置（公尺）：路面、鋼梁、護欄在這裡都不連 */
export const breaks = (L) => [0.3, 0.346].map((u) => u * L);

export function railway(d) {
  const { track: t, L, map, s, land } = d;
  const group = new THREE.Group();
  const rnd = mulberry(19);
  const a = {};
  const p0 = {};
  const p1 = {};
  const at = (m, off = 0) => t.at(m, off, {});
  const slope = (m) => (t.at(m + 1.5, 0, p1).y - t.at(m - 1.5, 0, p0).y) / 3;
  const [b1, b2] = breaks(L);
  const parts = [];
  const spans = [[0.2135 * L, b1 + 0.15], [b1 + 6.3, 0.3095 * L - 0.25], [0.3095 * L + 0.25, b2 + 0.15], [b2 + 6.3, 0.3535 * L]];
  const C = (h) => new THREE.Color(h);
  const [con, steel, rust, dark] = ['#8d8a88', '#465f60', '#6d4534', '#26242f'].map(C);
  for (const [s0, s1] of spans) {
    const n = Math.max(2, Math.round((s1 - s0) / 3));
    const pos = [];
    const col = [];
    const idx = [];
    // 斷面：女兒牆 → 鋼梁 → 底面 → 鋼梁 → 女兒牆
    const sec = (w) => {
      const h = [[3.0, -0.05, con], [3.0, 0.42, con], [3.42, 0.42, con], [3.42, -0.18, con], [3.42, -0.18, steel], [3.42, -2.35, rust], [2.9, -2.35, rust], [2.9, -1.1, dark]];
      return [...h.map(([o, y, c]) => [-w - o, y, c]), ...h.toReversed().map(([o, y, c]) => [w + o, y, c])];
    };
    let K = 0;
    for (let i = 0; i <= n; i++) {
      const m = s0 + ((s1 - s0) * i) / n;
      t.at(m, 0, a);
      const S = sec(a.w);
      K = S.length;
      for (const [o, y, c] of S) {
        t.at(m, o, a);
        pos.push(a.x, a.y + y, a.z);
        col.push(c.r, c.g, c.b);
      }
      if (i < n) for (let k = 0; k < K - 1; k++) { const q = i * K + k; idx.push(q, q + K, q + 1, q + 1, q + K, q + K + 1); }
    }
    // 兩頭封起來，看得到樓板的厚度
    for (const [i, f] of [[0, 1], [n, -1]]) for (let k = 0; k < K / 2 - 1; k++) { const [q, r] = [i * K + k, i * K + K - 1 - k]; idx.push(...(f > 0 ? [q, q + 1, r, q + 1, r - 1, r] : [q, r, q + 1, q + 1, r, r - 1])); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    const g2 = g.toNonIndexed();
    g2.computeVertexNormals();
    parts.push(paint(g2, null, { rough: 0.8 }));
  }
  const frame = new THREE.Mesh(mergeGeometries(parts), solidMaterial(true));
  frame.castShadow = frame.receiveShadow = true;
  group.add(frame);

  // 鋼梁的加勁板、垂下來的藤、兩側的枯草和幾朵小花
  const holes = [[b1 - 1, b1 + 7.5], [b2 - 1, b2 + 7.5]];
  const gap = (m) => holes.some(([x, y]) => m > x && m < y);
  for (let m = 0.215 * L; m < 0.3525 * L; m += 3) {
    if (gap(m)) continue;
    const pitch = Math.atan(slope(m));
    for (const e of [-1, 1]) {
      const p = at(m, e * (at(m).w + 3.42));
      const high = p.y - land.terrain(p.x, p.z);
      if (high < 1.2) continue;
      s.add('vRib', p.x, p.y, p.z, p.yaw + (e > 0 ? Math.PI : 0), 1, null, { rx: e > 0 ? pitch : -pitch, tiny: 120 });
      if (rnd() < 0.34) s.add(high > 7 && rnd() < 0.5 ? 'vIvy2' : 'vIvy', p.x, p.y, p.z, p.yaw + (e > 0 ? Math.PI : 0), 0.8 + rnd() * 0.45, null, { tiny: 210, sy: Math.min(1, high / 7) });
    }
  }
  const PETAL = ['#b59ab8', '#d6d2c6', '#8f86b4'].map(C);
  const dens = [2.6, 1.7, 1.25][d.q.level];
  for (let m = 0.213 * L; m < 0.3545 * L; m += dens * (0.6 + rnd() * 0.8)) {
    if (gap(m)) continue;
    for (const e of [-1, 1]) {
      const p = at(m, e * (at(m).w + 2.35 + rnd() * 0.45));
      const k = rnd();
      if (k < 0.3) s.add('wild', p.x, p.y - 0.06, p.z, rnd() * 6.3, 0.72 + rnd() * 0.5, PETAL[((m / 9 + rnd() * 2) | 0) % 3], { tiny: 95 });
      else s.add('reed', p.x, p.y - 0.06, p.z, rnd() * 6.3, 0.55 + rnd() * 0.35, null, { tiny: 85 });
    }
  }
  // 橋墩：斷掉的兩處沒有，倒在旁邊
  for (let m = 0.2215 * L; m < 0.35 * L; m += 21) {
    if ((m > b1 - 3 && m < 0.3125 * L) || m > b2 - 3) continue;
    const p = at(m);
    const y = land.terrain(p.x, p.z) - 0.4;
    const h = p.y - 2.3 - y;
    if (h > 1.6) s.add('vPier', p.x, y, p.z, p.yaw, 1, null, { sy: h / 12.45 });
  }
  for (const b of [b1, b2])
    for (const [m, turn, sl] of [[b - 0.1, 0, slope(b - 2.5)], [b + 6.4, Math.PI, -slope(b + 9)]]) {
      const p = at(m);
      s.add('vTear', p.x, p.y - 0.3, p.z, p.yaw + turn, 1, null, { rx: -Math.atan(sl) + 0.06 });
    }

  // 栽下去的電車：尾巴還掛在橋上，車頭插在草地裡
  {
    const p = at(b1 + 6, at(b1).w + 8.2);
    const y = land.terrain(p.x, p.z);
    s.add('tram', p.x, y + 4.2, p.z, p.yaw - 0.12, 1.06, null, { rx: 0.74, rz: 0.1 });
    d.lamp(p.x + p.tx * 7, y + 2, p.z + p.tz * 7, 15, '#ff8a5a');
  }

  // 月台
  const st = at(0.262 * L, -(at(0.262 * L).w + 5.75));
  s.add('station', st.x, st.y, st.z, st.yaw, 1);
  for (const k of [-6, 0, 6]) d.lamp(st.x + st.tx * k, st.y + 3.4, st.z + st.tz * k, 15, '#b4d08c');

  const men = mummies(d.zombies ?? [], d.q.level, 'zombie');
  const lune = moon(new THREE.Vector3(...map.moon).normalize());
  group.add(men, lune);
  group.userData.men = men;
  group.userData.tick = (tt, cam, camera) => (men.userData.tick(tt, cam, camera), lune.userData.tick(cam));
  return group;
}
