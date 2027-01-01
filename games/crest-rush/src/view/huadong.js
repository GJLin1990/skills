// 曙光花東的佈景：花環部落、稻浪、紅藜田、綠色隧道、金針花山、熱氣球高台、海岸鐵道、海上溫泉。
import * as THREE from 'three';
import { along, arc } from '../sim/bloom.js';
import { lerp, noise2, smooth } from '../sim/world.js';
import { LAND_SIZE } from '../sim/land.js';
import { cropAt, fields, lilyAt, plants } from './fields.js';
import { railway } from './coast.js';
import { CAVE, Gorge } from './gorge.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, solidMaterial } from './solid.js';

const HALF = LAND_SIZE / 2;
const C = (h) => new THREE.Color(h);
const pick = (rnd, a) => a[(rnd() * a.length) | 0];
const GREENS = ['#6aa843', '#7fb84a', '#5a9a4c', '#93c052', '#70a83c'].map(C);
const DEEP = ['#4d9148', '#5f9f42', '#478a50'].map(C);
const AIR = ['#ff7a3c', '#ffc23d', '#3fb6c9', '#e8456a', '#7fc45a', '#8f7be0'].map(C);

export function huadong(d) {
  const { rnd, s, track, L, q, map } = d;
  const at = (u, off = 0) => track.at((((u % 1) + 1) % 1) * L, off, {});
  // 海水淹得到的地方不擺陸地上的東西
  const free = d.free.bind(d);
  const gg = {};
  d.free = (x, z, r = 0, road = 6) => {
    if (d.land.terrain(x, z) <= 1.5 || !free(x, z, r, road)) return false;
    d.land.gorgeAt(d.land.road(x, z, d.o), x, z, gg);
    return !(gg.k > 0.03 && d.o.dist - d.o.w < gg.e0 + 4.5 + r); // 峽谷裡面和牆邊不種東西
  };
  /** 擺一件東西並佔住位置 */
  const put = (id, u, dd, sd, k = 1, turn = 0, r = 0, o = {}) => {
    const p = d.side(((u % 1) + 1) % 1, dd, sd);
    if (r && !d.free(p.x, p.z, r * 0.6, 3.9)) return null;
    s.add(id, p.x, p.y - 0.08 + (o.up ?? 0), p.z, p.yaw + turn, k, null, o);
    if (r) d.zones.push([p.x, p.z, r]);
    return p;
  };
  const warm = (p, r = 14, up = 2, c = '#ffbf6a') => p && d.lamp(p.x + Math.sin(p.yaw) * 2.5, p.y + up, p.z + Math.cos(p.yaw) * 2.5, r, c);

  // 鐵路、火車山洞、溫泉飛行路線底下先留空
  const line = (d.railLine = railway(d.sim));
  for (let i = 0; i <= 16; i++) { const p = line.getPointAt(i / 16); d.zones.push([p.x, p.z, 4.2]); }
  for (const [f, e] of [[0, -1], [1, 1]]) { const p = line.getPointAt(f); const t = line.getTangentAt(f); d.zones.push([p.x + t.x * e * 7, p.z + t.z * e * 7, 12]); }
  for (const f of [0.15, 0.4, 0.65, 0.9]) {
    const { buds: B } = d.sim;
    const p = along(arc(track, B, B.list[1].x, B.list[1].y, B.list[1].z, 0), f);
    d.zones.push([p.x, p.z, 7]);
  }

  /* ---------------------------------------------------- 花環部落（起點與終點） */
  for (const [u, dd, sd, k, turn] of [
    [0.0095, 12.5, 1, 1.05, 0.12], [0.0082, 12.5, -1, 1, -0.1], [0.0235, 13, 1, 0.95, -0.15], [0.0225, 14, -1, 1.08, 0.2], [0.0375, 13.5, -1, 1, 0.1],
    [0.9885, 13, 1, 1.02, 0.1], [0.9875, 12.5, -1, 1.05, -0.12], [0.9725, 13.5, -1, 1, 0.16], [0.9575, 13.5, 1, 0.98, -0.1], [0.1565, 15, 1, 0.95, 0.2], [0.216, 15, -1, 1, 0],
  ]) warm(put('hut', u, dd, sd, k, turn, 6.4 * k), 17, 2.2);
  for (const [u, dd, sd] of [[0.0165, 10.5, 1], [0.0305, 11, -1], [0.9805, 10.5, 1], [0.1655, 12, 1]]) warm(put('granary', u, dd, sd, 1.1, 0.25, 3.4), 9, 1.5);
  for (const [u, dd, sd] of [[0.0018, 12, -1], [0.9955, 13, 1], [0.2275, 12, 1], [0.1, 11, 1]]) put('tower', u, dd, sd, 1.05, 0, 3.6);
  for (const [u, dd, sd, id, k, turn] of [
    [0.0052, 6.2, 1, 'wreaths', 1.05, 0], [0.9938, 6.2, -1, 'wreaths', 1.05, 0], [0.0185, 6.4, -1, 'wreaths', 1, 0.1], [0.9788, 6.4, -1, 'wreaths', 1, 0],
    [0.0128, 7.2, 1, 'rack', 1.1, 0.1], [0.0268, 7.2, 1, 'rack', 1.1, -0.1], [0.9835, 7.2, 1, 'rack', 1.1, 0], [0.9655, 7, -1, 'rack', 1.1, 0], [0.1525, 7.5, -1, 'rack', 1.1, 0], [0.2105, 7.5, 1, 'rack', 1.1, 0.1],
    [0.0415, 7.4, 1, 'fruitstand', 1.15, 0], [0.9525, 7.2, -1, 'fruitstand', 1.15, 0], [0.2325, 7.4, -1, 'fruitstand', 1.15, 0], [0.7695, 7, -1, 'fruitstand', 1.15, 0],
    [0.0335, 7.2, 1, 'foodstand', 1.15, 0], [0.9608, 7.2, 1, 'foodstand', 1.15, 0], [0.2375, 7.4, -1, 'foodstand', 1.15, 0], [0.7735, 7, -1, 'foodstand', 1.15, 0], [0.6235, 8, -1, 'foodstand', 1.15, 0], [0.6285, 8, -1, 'fruitstand', 1.15, 0],
  ]) warm(put(id, u, dd, sd, k, turn, 2.7), 10, 2, '#ffcf8a');
  // 花籃沿著村子的路排過去
  for (let u = 0.9505; u < 1.046; u += 6.5 / L) for (const sd of [-1, 1]) if (Math.abs(u - 1) > 0.0025) put('basketf', u + rnd() * 0.0006, 4.3, sd, 1.15, rnd() * 6, 0, { tiny: 120 });
  // 橫過頭頂的花串
  for (let u = 0.9535; u < 1.044; u += 21 / L) if (Math.abs(u - 1) > 0.004) d.string(((u % 1) + 1) % 1, 7.6, 1.0, 'posy', 13, 1.25, '#ffcf8a', 15);

  /* ---------------------------------------------------- 竹燈：村子、田邊、高台、海邊 */
  for (let i = 0; i < L / 34; i++) {
    const u = (i + 0.4) / (L / 34);
    if (d.land.deck[track.idx(Math.round((u * L) / track.step))] > 0.05 || (u > 0.65 && u < 0.672)) continue;
    const sd = i % 2 ? 1 : -1;
    const inG = u > 0.66 && u < 0.742;
    const p = d.side(u, inG ? 2.75 : 3.95, inG ? 1 : sd);
    if (inG) p.y = at(u).y - 0.25;
    s.add('blamp', p.x, p.y - 0.1, p.z, p.yaw - Math.PI / 2, 1.15);
    d.lamp(p.x + Math.sin(p.yaw), p.y + 2.7, p.z + Math.cos(p.yaw), 18, '#ffbe70');
  }
  for (const u of [0.803, 0.819, 0.834, 0.85]) { const a = at(u); d.lamp(a.x, a.y + 4, a.z, 20, '#ffcf9a'); }

  /* ---------------------------------------------------- 田 */
  d.extra.push(fields(d));
  plants(d);
  // 田埂上的稻草捲
  for (const [u, sd] of [[0.0605, 1], [0.0725, -1], [0.0885, 1], [0.1105, 1], [0.1275, -1], [0.1755, 1], [0.1905, -1]]) put('blkStraw', u, 6.6, sd, 1.15, Math.PI / 2 + 0.3, 1.9, { up: 1.05 });

  /* ---------------------------------------------------- 綠色隧道：兩排大樹在頭頂手牽手 */
  const tun = (u) => u > 0.2585 && u < 0.3175;
  for (const sd of [-1, 1])
    for (let u = 0.2590; u < 0.3175; u += 10.5 / L) {
      const p = d.side(u + rnd() * 0.0008, 6.4 + rnd() * 1.2, sd);
      if (!d.free(p.x, p.z, 0.6, 4.6)) continue;
      s.add(rnd() < 0.5 ? 'oak1' : 'oak2', p.x, p.y - 0.3, p.z, rnd() * 6.3, 2.75 + rnd() * 0.5, pick(rnd, GREENS), { sy: 1.05 });
      d.zones.push([p.x, p.z, 2]);
    }

  /* ---------------------------------------------------- 茶園：高台上一排一排圓圓的茶樹 */
  for (let j = 0; j < 30; j++)
    for (let i = 0; i < 46; i++) {
      const [u, v] = [(i - 23) * 4.7, (j - 15) * 2.5];
      const x = -60 + 0.985 * u - 0.17 * v;
      const z = -270 + 0.17 * u + 0.985 * v + 5 * Math.sin(u * 0.03);
      const o = d.land.road(x, z, d.o);
      const e = o.dist - o.w;
      const lvl = d.land.terrain(x, z);
      if (e < 6.5 || e > 46 || lvl < 34.5 || lvl > 42 || lilyAt(x, z) > 0.25 || !d.free(x, z, 1.4, 5)) continue;
      s.add('tea', x, lvl - 0.12, z, -0.17 - 0.15 * Math.cos(u * 0.03), 1, null, {});
    }
  // 繫在地上的熱氣球，還有飄在天上的
  const air = [];
  for (const [u, dd, sd, k] of [[0.6005, 15, 1, 1.5], [0.6105, 17, -1, 1.7], [0.6215, 16, 1, 1.55], [0.632, 17, -1, 1.6], [0.6425, 15, 1, 1.45], [0.5905, 17, -1, 1.5]]) {
    const p = d.side(u, dd, sd);
    air.push({ x: p.x, z: p.z, y: p.y + 1.2 + rnd() * 2.5, k, tie: p.y, c: AIR[air.length % AIR.length] });
    for (let i = 0; i < 4; i++) { const [cx, cz] = [Math.cos(i * 1.571 + 0.6), Math.sin(i * 1.571 + 0.6)]; const y = air.at(-1).y; d.wires.push(p.x + cx * 0.9 * k, y + 0.9 * k, p.z + cz * 0.9 * k, p.x + cx * 5.5, d.y(p.x + cx * 5.5, p.z + cz * 5.5), p.z + cz * 5.5); } // 拉住熱氣球的繩子
    d.zones.push([p.x, p.z, 4]);
  }
  for (const [x, z, y, k] of [[-30, -190, 62, 2], [60, -150, 46, 1.8], [120, -250, 58, 2.1], [230, -60, 40, 1.9], [262, 30, 52, 2.2], [80, 40, 44, 1.9], [-40, 60, 58, 2], [-150, 120, 46, 1.8], [-90, -60, 66, 2.1], [200, 300, 48, 2], [20, 300, 52, 1.9], [340, 190, 60, 2.2]]) air.push({ x, z, y, k, c: AIR[air.length % AIR.length] });
  d.balloons = air;
  d.balloonId = 'hotair';

  /* ---------------------------------------------------- 太魯閣：石壁上的涼亭、吊橋上的觀眾、溪石、獼猴 */
  const G = new Gorge(d);
  d.span = G.bridge();
  for (let i = 0; i < 13; i++) {
    const p = d.span.at(0.14 + (i / 12) * 0.72);
    d.fans.push([p.x, p.y + 0.06, p.z, d.span.yaw + Math.PI / 2 + (rnd() - 0.5) * 0.5, 0.95 + rnd() * 0.25]);
  }
  {
    // 涼亭坐在瀑布的源頭上
    const u = 0.6925;
    const c = at(u);
    const w = G.wall(u * L, -1, 1, {});
    const p = G.wall(u * L, -1, (c.y + 9.9 - w.lo) / (w.hi - w.lo), {});
    s.add('pavilion', p.x, c.y + 10.1, p.z, Math.atan2(c.x - p.x, c.z - p.z), 1.15);
    d.lamp(lerp(p.x, c.x, 0.15), c.y + 11.5, lerp(p.z, c.z, 0.15), 16, '#ffc98a');
  }
  const st = G.stream();
  for (let i = 1; i < st.length - 2; i++)
    for (let k = 0; k < 2; k++) {
      const [x0, z0, w0, y0] = st[i];
      const [x1, z1, , y1] = st[i + 1];
      if (y0 < 0.4) continue;
      const f = rnd();
      const e = (rnd() - 0.5) * 1.5 * w0;
      const l = Math.hypot(x1 - x0, z1 - z0) || 1;
      const big = rnd() < 0.25 ? 1.5 : 0.75;
      s.add('boulder', lerp(x0, x1, f) - ((z1 - z0) / l) * e, lerp(y0, y1, f) - 0.35 * big, lerp(z0, z1, f) + ((x1 - x0) / l) * e, rnd() * 6.3, big * (0.7 + rnd() * 0.6), null, { tiny: 210 });
    }
  // 護欄外的石頭，獼猴一家坐在上面看比賽
  for (const [u, sd, n] of [[0.6755, -1, 3], [0.6895, 1, 2], [0.7125, -1, 3], [0.7235, 1, 2], [0.7355, 1, 1]])
    for (let i = 0; i < n; i++) {
      const v = u + (i * 1.9) / L;
      const p = d.side(v, 2.62, sd);
      const y = at(v).y - 0.45;
      const k = [0.6, 0.44, 0.52][i];
      s.add('boulder', p.x, y, p.z, rnd() * 6.3, k, null, { tiny: 210 });
      s.add('monkey', p.x, y + 1.02 * k, p.z, p.yaw + (rnd() - 0.5) * 0.6, [0.95, 0.62, 0.85][i], null, { tiny: 170 });
    }
  for (let u = CAVE.from; u <= CAVE.to; u += 0.004) { const c = at(u); d.lamp(c.x, c.y + 5, c.z, 15, '#ffc284'); }

  /* ---------------------------------------------------- 高台牧場的乳牛、田裡的白鷺鷥 */
  for (const [u, dd, sd, n] of [[0.588, 13, 1, 3], [0.604, 24, -1, 4], [0.616, 22, 1, 3], [0.637, 21, 1, 4], [0.2465, 15, 1, 3], [0.755, 24, 1, 2]])
    for (let i = 0; i < n; i++) put('cow', u + (rnd() - 0.5) * 0.006, dd + rnd() * 9, sd, 0.95 + rnd() * 0.25, rnd() * 6.3, 1.7);
  // 水牛趴在護欄外面的田邊睡午覺，頭朝著路
  for (const [u, dd, sd, k] of [[0.066, 5.6, -1, 1.55], [0.0915, 5.6, 1, 1.6], [0.0935, 7.6, 1, 1.15], [0.124, 5.6, -1, 1.6], [0.2105, 5.6, -1, 1.6], [0.2125, 7.4, -1, 1.2]])
    put('blkBuffalo', u, dd, sd, k, sd * 0.65 + (rnd() - 0.5) * 0.4, 2.2, { up: 0.42 });
  for (let i = 0; i < 46; i++) {
    const p = d.side(lerp(0.05, 0.245, rnd()), 6.5 + rnd() * 20, rnd() < 0.5 ? -1 : 1);
    if (cropAt(p.x, p.z) && d.free(p.x, p.z, 0.3, 5)) s.add('egret', p.x, p.y + 0.15, p.z, rnd() * 6.3, 1.05 + rnd() * 0.3, null, { tiny: 130 });
  }

  /* ---------------------------------------------------- 海邊：椰子樹、消波塊、燈塔、礁島 */
  for (const [u0, u1, sd, gap] of [[0.729, 0.792, -1, 15], [0.865, 0.9035, 1, 15], [0.866, 0.9035, -1, 16], [0.942, 0.953, 1, 12], [0.9425, 0.9505, -1, 12]])
    for (let u = u0; u < u1; u += (gap * (0.75 + rnd() * 0.5)) / L) {
      const p = d.side(u, 5 + rnd() * 3.5, sd);
      if (!d.free(p.x, p.z, 0.4, 4.2)) continue;
      s.add('palm', p.x, p.y - 0.2, p.z, rnd() * 6.3, 1.05 + rnd() * 0.35);
      d.zones.push([p.x, p.z, 1.4]);
    }
  // 消波塊排在水線上
  for (let z = -96; z < 190; z += 2.7) {
    let x = 140;
    while (x < 210 && d.land.terrain(x, z) > 0.7) x += 0.8;
    if (x > 206) continue;
    const o = d.land.road(x, z, d.o);
    if (o.dist - o.w < 7) continue;
    for (let k = 0; k < (rnd() < 0.6 ? 2 : 1); k++) s.add('tetrapod', x + k * 2.6 + rnd(), 0.15 - k * 0.5, z + rnd() * 1.4, rnd() * 6.3, 1.05 + rnd() * 0.3, null, { rx: (rnd() - 0.5) * 0.7, rz: (rnd() - 0.5) * 0.7 });
  }
  const [[ix, iz]] = map.coast.isle;
  let top = null; // 離路夠遠、又在島上最高的地方
  for (let i = 0; i < 90; i++) {
    const [x, z] = [ix + Math.cos(i * 2.4) * i * 0.4, iz + Math.sin(i * 2.4) * i * 0.4];
    const o = d.land.road(x, z, d.o);
    if (o.dist - o.w > 9 && d.land.terrain(x, z) > 3 && (!top || d.land.terrain(x, z) > d.land.terrain(...top) + 0.3)) top = [x, z];
  }
  if (top) {
    s.add('lighthouse', top[0], d.y(...top) - 0.3, top[1], -1.2, 1.25);
    d.zones.push([...top, 5]);
    d.lamp(top[0], d.y(...top) + 4, top[1], 30, '#fff0c0');
  }
  // 礁岩
  for (let i = 0; i < 80; i++) {
    const an = rnd() * 6.283;
    const r = 30 + rnd() * 26;
    const [x, z] = [ix + Math.cos(an) * r, iz + Math.sin(an) * r];
    const y = d.land.terrain(x, z);
    const o = d.land.road(x, z, d.o);
    if (y > 2.4 || y < -3 || o.dist - o.w < 7) continue;
    s.add(rnd() < 0.5 ? 'rock1' : 'rock2', x, y - 0.5, z, rnd() * 6.3, 1 + rnd() * 1.9);
  }

  /* ---------------------------------------------------- 樹、竹林、山 */
  for (const [u, dd, sd] of [[0.046, 15, 1], [0.1355, 12, -1], [0.2015, 15, -1], [0.243, 13, 1], [0.947, 13, 1], [0.948, 12, -1], [0.9665, 14, 1], [0.0455, 13, -1], [0.1465, 13, 1], [0.589, 12, 1]])
    for (let i = 0; i < 4; i++) put('grove', u + (rnd() - 0.5) * 0.008, dd + rnd() * 8, sd, 1.05 + rnd() * 0.3, rnd() * 6, 2.2);
  // 釋迦園：海岸和部落之間，一行一行的矮果樹
  for (let j = 0; j < 30; j++)
    for (let i = 0; i < 12; i++) {
      const [u, v] = [i * 6.6, j * 7.2];
      const x = 64 + 0.99 * u - 0.12 * v;
      const z = -34 + 0.12 * u + 0.99 * v;
      const o = d.land.road(x, z, d.o);
      if (o.dist - o.w < 8 || d.land.terrain(x, z) < 3.4 || d.land.terrain(x, z) > 16 || rnd() < 0.05 || cropAt(x - 4, z) || !d.free(x, z, 1.8, 6)) continue;
      s.add('annonat', x, d.y(x, z) - 0.15, z, rnd() * 6.3, 1.0 + rnd() * 0.3, pick(rnd, GREENS));
      d.zones.push([x, z, 2]);
    }
  const step = [17, 13.5, 11.5][q.level];
  for (let z = -HALF + 6; z < HALF - 6; z += step)
    for (let x = -HALF + 6; x < HALF - 6; x += step) {
      const px = x + (rnd() - 0.5) * step;
      const pz = z + (rnd() - 0.5) * step;
      const o = d.land.road(px, pz, d.o);
      const e = o.dist - o.w;
      const u = o.s / L;
      const y = d.land.terrain(px, pz);
      // 平地的田要留白，樹長在山坡和村子外圍；花山上只零星幾棵
      const hill = smooth(9, 24, y);
      let want = 0.28 + 0.62 * hill + 0.5 * smooth(70, 150, e);
      if (lilyAt(px, pz) > 0.2) want = 0.05;
      if (d.plots.some((P) => { const [cx, cz] = P.world(P.w / 2, P.d / 2); return Math.abs(cx - px) < 15 && Math.abs(cz - pz) < 15; })) want = 0.02;
      if (y > 33 && e < 60) want = 0.06;
      if (y < 4.2) want *= 0.25;
      if (rnd() > want * (0.55 + 0.6 * smooth(-0.5, 0.5, noise2(px * 0.02, pz * 0.02 + 8)))) continue;
      if (!d.free(px, pz, 1.4, tun(u) ? 12 : 9)) continue;
      const t = rnd();
      s.add(t < 0.4 ? 'oak1' : t < 0.75 ? 'oak2' : 'oak3', px, y - 0.25, pz, rnd() * 6.3, 1.35 + rnd() * 0.9 + hill * 0.5, pick(rnd, hill > 0.5 ? DEEP : GREENS));
    }
  // 髮夾彎外側的大樹，遠遠就看得到彎在哪裡
  for (const [x, z] of [[-236, -66], [-238, -100], [-82, -82], [-80, -116], [-236, -132], [-238, -166], [-82, -148], [-80, -182]]) if (d.free(x, z, 1, 8)) { s.add('oak2', x, d.y(x, z) - 0.3, z, rnd() * 6, 2.3, pick(rnd, GREENS)); d.zones.push([x, z, 3]); }
  // 路邊小東西
  for (let i = 0; i < q.plants * 1.5; i++) {
    const p = d.side(rnd(), 4 + rnd() ** 1.7 * 18, rnd() < 0.5 ? -1 : 1);
    if (!d.free(p.x, p.z, 0, 3.8) || lilyAt(p.x, p.z) > 0.3 || d.land.terrain(p.x, p.z) < 2.2) continue;
    const t = rnd();
    const yaw = rnd() * 6.3;
    if (t < 0.16) s.add('bush', p.x, p.y - 0.15, p.z, yaw, 0.7 + rnd() * 0.7, pick(rnd, GREENS), { tiny: 130 });
    else if (t < 0.4) s.add('fern', p.x, p.y - 0.05, p.z, yaw, 0.8 + rnd() * 0.8, pick(rnd, GREENS), { tiny: 55 });
    else if (t < 0.93) s.add('flower', p.x, p.y - 0.03, p.z, yaw, 0.9 + rnd() * 1.1, C(pick(rnd, ['#ffffff', '#ffb52e', '#ff7a3c', '#ffd24a', '#e8456a'])), { tiny: 50 });
    else s.add('rock1', p.x, p.y - 0.25, p.z, yaw, 0.4 + rnd() * 0.6);
  }

  /* ---------------------------------------------------- 來接大家回家的人 */
  const wood = [];
  /** 兩階的木看台：攤子和屋子中間有空位才搭，一座看台站同一族的人 */
  const stands = (u0, u1, sides = [-1, 1]) => {
    for (const sd of sides) {
      let run = [];
      const close = () => {
        if (run.length >= 3) {
          const t = [0, 2, 1, 3, 4][tribe++ % 5];
          run.forEach((p, i) => {
            for (let r = 0; r < 2; r++) {
              const w = (r ? 1.16 : 1.16);
              const box = new THREE.BoxGeometry(w, 0.09, 1.62).translate(r * 1.18, 0.52 + r * 0.5, 0);
              const leg = new THREE.BoxGeometry(0.1, 0.5 + r * 0.5, 1.62).translate(r * 1.18 - w / 2 + 0.08, (0.48 + r * 0.5) / 2, 0);
              for (const [b, c] of [[box, i % 2 ? '#b98a54' : '#a87a48'], [leg, '#8a5c34']]) wood.push(paint(b.rotateY(p.yaw + Math.PI / 2).translate(p.x, p.y - 0.06, p.z), c, { rough: 0.85, metal: 6 / 255 }));
              if (rnd() < [0.7, 0.85, 0.95][q.level]) {
                const [bx, bz] = [-Math.sin(p.yaw) * r * 1.18, -Math.cos(p.yaw) * r * 1.18];
                const j = (rnd() - 0.5) * 0.35;
                d.fans.push([p.x + bx + p.tx * j, p.y + 0.5 + r * 0.5, p.z + bz + p.tz * j, p.yaw + (rnd() - 0.5) * 0.6, 0.98 + rnd() * 0.26, t]);
              }
            }
          });
        }
        run = [];
      };
      for (let s0 = u0 * L; s0 < u1 * L; s0 += 1.62) {
        const p = d.side(s0 / L, 5.1, sd);
        const o = d.land.road(p.x, p.z, d.o);
        const ok = o.dist - o.w > 4.4 && d.zones.every(([a, b, r]) => Math.hypot(a - p.x, b - p.z) > r + 0.5) && d.land.terrain(p.x, p.z) > 1.6;
        if (ok) run.push(p);
        if (!ok || run.length === 9) close();
        if (run.length === 0 && ok) s0 += 2.2; // 兩座看台之間留一點空隙
      }
      close();
    }
  };
  let tribe = 0;
  stands(0.9565, 0.9975);
  stands(0.0035, 0.036);
  stands(0.6, 0.6225);
  stands(0.762, 0.782, [-1]);
  stands(0.212, 0.2275, [-1]);
  if (wood.length) {
    const m = new THREE.Mesh(mergeGeometries(wood), solidMaterial());
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.name = 'stands';
    d.extra.push(m);
  }
}
