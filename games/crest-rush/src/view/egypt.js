// 流金埃及的佈景：彩虹市集、棕櫚綠洲、貓咪獅身像大道、金字塔裡的寶藏、沙丘、白沙漠、尼羅河、紙莎草神殿。
// 石像、柱子、壁畫都是自己設計的小動物主題，沒有使用真實的神像、銘文或宗教圖案。
import * as THREE from 'three';
import { clamp, lerp, noise2, smooth } from '../sim/world.js';
import { LAND_SIZE } from '../sim/land.js';
import { shore } from './ground.js';
import { HALL, tombLamps } from './tomb.js';

const HALF = LAND_SIZE / 2;
const C = (h) => new THREE.Color(h);
const pick = (rnd, a) => a[(rnd() * a.length) | 0];
const WALLS = ['#5cb2e6', '#f59a45', '#ffd25a', '#f38ba8', '#7ccfb0', '#fbf1dd', '#ea7350', '#a58be0'].map(C);
const PALM = ['#ffffff', '#eef6d8', '#e0f0c4', '#f6f2d0'].map(C);
const GLASS = ['#ff7a5a', '#ffc43c', '#3cc8c2', '#8f9af2', '#ff9ac0'].map(C);
const AIR = ['#ff6a4a', '#ffc23d', '#31b6c9', '#8f6be0', '#ff8fb0', '#4fb86a'].map(C);

export function egypt(d) {
  const { rnd, s, track, L, q, map } = d;
  const at = (u, off = 0) => track.at((((u % 1) + 1) % 1) * L, off, {});
  const Y = map.pyramid;
  const solid = [[Y.x, Y.z, Y.r], [-40, 62, 47], [-292, -18, 30], [-252, -86, 21], [-286, -128, 24]];
  // 金字塔是方的，用最大邊距來擋
  const free = d.free.bind(d);
  d.free = (x, z, r = 0, road = 6) => free(x, z, r, road) && solid.every(([a, b, c]) => Math.max(Math.abs(x - a), Math.abs(z - b)) > c + r + 1);
  /** 擺一件東西並佔住位置 */
  const put = (id, u, dd, sd, k = 1, turn = 0, r = 0, o = {}) => {
    const p = d.side(((u % 1) + 1) % 1, dd, sd);
    if (r && !d.free(p.x, p.z, r * 0.6, 3.4)) return null;
    s.add(id, p.x, p.y - 0.1 + (o.up ?? 0), p.z, p.yaw + turn, k, o.c ?? null, o);
    if (r) d.zones.push([p.x, p.z, r]);
    return p;
  };
  const warm = (p, r = 14, up = 2.4, c = '#ffbf6a', f = 2.5) => p && d.lamp(p.x + Math.sin(p.yaw) * f, p.y + up, p.z + Math.cos(p.yaw) * f, r, c);
  tombLamps(d);

  /* ---------------------------------------------------- 彩虹市集：彩色的圓頂小屋、攤位、鴿子塔（起點與終點） */
  const homes = ['nubA', 'nubB', 'nubC'];
  let n = 0;
  const home = (u, dd, sd, k, turn = 0) => {
    const id = homes[(n * 2 + (sd > 0 ? 1 : 0)) % 3];
    return put(id, u, dd, sd, k, turn, 5.6 * k, { c: WALLS[(n++ * 3) % WALLS.length] });
  };
  for (const sd of [-1, 1]) {
    for (let u = sd > 0 ? 0.9475 : 0.9505; u < 1.064; u += (13 + rnd() * 3) / L) {
      if (Math.abs(u - 1) < 0.0032) continue;
      warm(home(u, 12.4 + rnd() * 2.2, sd, 1 + rnd() * 0.14, (rnd() - 0.5) * 0.2), 16, 3, '#ffc27a', 4.5);
    }
    // 後面一排一排，越遠越疏
    for (const row of [27, 41, 57, 75]) for (let u = 0.945 + rnd() * 0.005; u < 1.066; u += (15 + row * 0.16 + rnd() * 6) / L) if (rnd() < 0.86) home(u, row + rnd() * 5, sd, 1 + rnd() * 0.25, (rnd() - 0.5) * 0.5);
  }
  for (const [u, dd, sd, k] of [[0.0085, 20, 1, 1.35], [0.0285, 21, -1, 1.5], [0.9805, 22, 1, 1.45], [0.9665, 21, -1, 1.3], [0.049, 22, 1, 1.4], [0.0595, 11, -1, 1.15], [0.1085, 20, -1, 1.3]]) put('pigeon', u, dd, sd, k, 0, 3.4 * k);
  const shops = ['spice', 'lampshop', 'rugshop'];
  [[0.0052, 1], [0.0088, -1], [0.0135, 1], [0.0172, -1], [0.0225, 1], [0.0265, -1], [0.0318, 1], [0.0365, -1], [0.0415, 1], [0.0465, -1], [0.9948, -1], [0.9905, 1], [0.9862, -1], [0.9815, 1], [0.9762, -1], [0.9712, 1], [0.9662, -1], [0.9612, 1], [0.9562, -1]].forEach(([u, sd], i) => warm(put(shops[i % 3], u, 5.9, sd, 1.15, (rnd() - 0.5) * 0.16, 2.5), 10, 2, ['#ffcf8a', '#ffb070', '#ffcf8a'][i % 3], 1.4));
  // 橫過頭頂的玻璃燈
  for (let u = 0.9545; u < 1.056; u += 19 / L) {
    if (Math.abs(u - 1) < 0.004) continue;
    const v = ((u % 1) + 1) % 1;
    const a = at(v);
    const w = a.w + 4;
    const p = (t) => { const o = (t - 0.5) * 2 * w; return [a.x - a.tz * o, a.y + 8.1 - 1.15 * (1 - (2 * t - 1) ** 2), a.z + a.tx * o]; };
    for (let i = 0; i < 16; i++) d.wires.push(...p(i / 16), ...p((i + 1) / 16));
    for (let i = 0; i < 11; i++) { const [x, y, z] = p((i + 0.5) / 11); s.add('glass', x, y - 0.5, z, a.yaw, 1.5, GLASS[(i * 2 + n) % 5], { tiny: 190 }); }
    d.lamp(a.x, a.y + 3.4, a.z, 17, '#ffcb86');
  }
  // 罐子、坐墊、正在休息的駱駝
  for (let i = 0; i < 70; i++) { const u = 0.9505 + rnd() * 0.113; if (Math.abs(u - 1) > 0.003) put(pick(rnd, ['jar', 'jar', 'pouf', 'rug']), u, 4.3 + rnd() * 3.4, rnd() < 0.5 ? -1 : 1, 1 + rnd() * 0.5, rnd() * 6.3, 0.55, { tiny: 90 }); }
  for (const [u, dd, sd, id, turn] of [[0.0112, 9.2, 1, 'camelsit', 0.5], [0.0347, 9, -1, 'camelsit', -0.5], [0.0362, 11.4, -1, 'camelsit', 0.3], [0.9788, 9.4, 1, 'camelsit', -0.4], [0.0615, 8.5, 1, 'camel', 1.2], [0.0628, 9.2, 1, 'camel', 1.1], [0.9462, 9, 1, 'camel', -1.1], [0.1745, 7.2, -1, 'camelsit', 0.5], [0.1765, 8, -1, 'camelsit', -0.2], [0.1785, 7.4, -1, 'camelsit', 0.3]]) put(id, u, dd, sd, 1.2, turn, 1.9);

  /* ---------------------------------------------------- 路燈：鎮上、綠洲、神殿外 */
  for (let i = 0; i < L / 32; i++) {
    const u = (i + 0.35) / (L / 32);
    if (d.land.deck[track.idx(Math.round((u * L) / track.step))] > 0.05 || d.inside(u) || (u > 0.188 && u < 0.262) || (u > 0.808 && u < 0.908)) continue;
    const sd = i % 2 ? 1 : -1;
    const p = d.side(u, 3.8, sd);
    s.add('lampE', p.x, p.y - 0.12, p.z, p.yaw - Math.PI / 2, 1.2);
    d.lamp(p.x + Math.sin(p.yaw), p.y + 2.8, p.z + Math.cos(p.yaw), 19, '#ffc074');
  }
  for (const u of [0.771, 0.785, 0.799, 0.927, 0.9345, 0.942]) for (const sd of [-1, 1]) { const p = at(u, sd * (at(u).w + 3.18)); s.add('brazier', p.x, p.y + 0.55, p.z, 0, 0.72); d.lamp(p.x, p.y + 2.6, p.z, 15, '#ffb35c'); }

  /* ---------------------------------------------------- 棕櫚綠洲 */
  const palms = (x, z, k = 1, road = 4.4) => {
    if (!d.free(x, z, 0.5, road)) return false;
    s.add(rnd() < 0.6 ? 'datepalm' : 'datepalm2', x, d.y(x, z) - 0.25, z, rnd() * 6.3, k * (0.95 + rnd() * 0.35), pick(rnd, PALM));
    d.zones.push([x, z, 1.5]);
    return true;
  };
  const [px, pz, pr] = map.nile.pond;
  for (let i = 0; i < 46; i++) { const a = i * 2.4; const r = pr + 4 + 21 * Math.sqrt(rnd()); palms(px + Math.cos(a) * r, pz + Math.sin(a) * r * 0.95); }
  for (const [u0, u1, sd, gap] of [[0.078, 0.172, -1, 13], [0.078, 0.172, 1, 14], [0.0655, 0.078, 1, 11], [0.9085, 0.9215, 1, 11], [0.9085, 0.9215, -1, 11], [0.7405, 0.7535, 1, 9], [0.7405, 0.7535, -1, 9], [0.8035, 0.8125, 1, 9], [0.8035, 0.8125, -1, 9]])
    for (let u = u0; u < u1; u += (gap * (0.75 + rnd() * 0.5)) / L) { const p = d.side(u, 4.9 + rnd() * 4, sd); palms(p.x, p.z, 1.05); }
  const reeds = (x, z, k) => s.add('papyrus', x, d.y(x, z) - 0.15, z, rnd() * 6.3, k, pick(rnd, PALM), { tiny: 150 });
  for (let i = 0; i < 64; i++) { const a = rnd() * 6.283; const r = pr + 0.4 + rnd() * 2.6; const [x, z] = [px + Math.cos(a) * r, pz + Math.sin(a) * r]; if (d.land.road(x, z, d.o).dist - d.o.w > 4) reeds(x, z, 0.85 + rnd() * 0.7); }
  const wy = d.ws[1].y;
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.283; const r = (pr - 3) * Math.sqrt(rnd()); s.add('lotus', px + Math.cos(a) * r, wy + 0.03, pz + Math.sin(a) * r, rnd() * 6.3, 0.9 + rnd() * 0.8, null, { tiny: 150 }); }
  for (let i = 0; i < 9; i++) { const a = 3.6 + i * 0.21; const r = pr - 1.5 - rnd() * 3; s.add('flamingo', px + Math.cos(a) * r, wy - 0.3, pz + Math.sin(a) * r, rnd() * 6.3, 1.25 + rnd() * 0.25, null, { tiny: 210 }); }
  s.add('croc', px + 6, wy - 0.02, pz + 5, 2.2, 1.5);
  s.add('croc', px - 8, wy - 0.02, pz - 2, 0.6, 1.25);

  /* ---------------------------------------------------- 貓咪獅身像大道：一路排到金字塔門口 */
  for (const sd of [-1, 1])
    for (let u = 0.2215; u < 0.2505; u += 11.2 / L) { const p = put('sphinx', u, 5.3, sd, 1.06, 0, 2.6); if (p) warm(p, 11, 1.6, '#ffb866', 3.4); }
  for (const sd of [-1, 1]) {
    put('obelisk', 0.2538, 7.6, sd, 1.15, 0, 2.6);
    const p = d.side(0.2575, 12.6, sd);
    s.add('catking', p.x, p.y - 0.2, p.z + 3.5, 0, 1.38);
    d.zones.push([p.x, p.z + 3.5, 5]);
    for (const k of [-4.6, 4.6]) { s.add('brazier', p.x + k, p.y - 0.1, p.z + 8.2, 0, 1.35); d.lamp(p.x + k, p.y + 4, p.z + 8.2, 17, '#ffad55'); }
  }
  // 大木乃伊：大道旁邊、寶藏廳裡、從沙丘裡冒出來的那隻最大
  const men = (d.mummies = []);
  for (const [x, z, yaw, k, o] of [[-121, 34, -0.75, 3.7, {}], [-174.5, -106, 0.62, 2.7, { y: 29.6, far: 120 }], [7, -195, -2.5, 5.6, { sink: 1.25 }]]) {
    const y = o.y ?? d.y(x, z);
    men.push({ x, y: y - (o.sink ?? 0.06) * k, z, yaw, k, ...(o.far && { far: o.far }) });
    d.zones.push([x, z, 1.25 * k]);
    d.lamp(x + Math.sin(yaw) * 2.1 * k, y + 2.2 * k, z + Math.cos(yaw) * 2.1 * k, 9 + 5.5 * k, '#ffc98a');
  }
  // 趴在起點旁邊沙地上的大貓獅身像
  {
    const [x, z] = [-62, 132];
    s.add('sphinxG', x, d.y(x, z) - 1.2, z, 0.12, 6.4);
    d.zones.push([x, z, 24]);
    for (const k of [-8, 8]) d.lamp(x + k, d.y(x, z) + 5, z + 26, 34, '#ffb765');
  }

  /* ---------------------------------------------------- 寶藏廳：彩色柱子、金山、寶箱、金色的大貓 */
  {
    const spots = [];
    const clear = (x, z, e) => d.land.road(x, z, d.o).dist - d.o.w > e && x > HALL.x0 + 2.5 && x < HALL.x1 - 2.5 && z > HALL.z0 + 2.5 && z < HALL.z1 - 2.5;
    for (let x = HALL.x0 + 5.5; x < HALL.x1; x += 10.2)
      for (let z = HALL.z0 + 7; z < HALL.z1; z += 10.2) if (clear(x, z, 5.4)) { s.add('colTomb', x, 29.55, z, 0, 2.05, null, { tiny: 130 }); spots.push([x, z]); }
    const cat = [[-133.5, -86, -0.75, 1.5], [-176.5, -116, 2.3, 0]];
    s.add('catking', cat[0][0], 29.5, cat[0][1], cat[0][2], 1.4, C('#ffc233'), { tiny: 130 });
    spots.push([cat[0][0], cat[0][1], 5]);
    for (const [x, z, r = 2.6] of spots) d.zones.push([x, z, r]);
    for (let i = 0; i < 260; i++) {
      const [x, z] = [lerp(HALL.x0 + 3, HALL.x1 - 3, rnd()), lerp(HALL.z0 + 3, HALL.z1 - 3, rnd())];
      const big = i < 130;
      const r = big ? 2.9 : 1.3;
      if (!clear(x, z, big ? 4.4 : 3.6) || !d.zones.every(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 > (c + r) ** 2)) continue;
      s.add(big ? 'treasure' : i % 2 ? 'chest' : 'jar', x, 29.75, z, rnd() * 6.3, big ? 1.15 + rnd() * 0.5 : i % 2 ? 1.15 : 1.9, null, { tiny: 130 });
      d.zones.push([x, z, r]);
      if (big) d.lamp(x, 32.6, z, 15, '#ffc468');
    }
    for (const u of [0.2885, 0.294, 0.3, 0.3055, 0.311, 0.3165]) for (const sd of [-1, 1]) { const p = at(u, sd * (at(u).w + 3.7)); s.add('brazier', p.x, p.y - 0.35, p.z, 0, 1.15, null, { tiny: 130 }); d.lamp(p.x, p.y + 3.6, p.z, 21, '#ffbc78'); }
    for (const [x, z] of [[-172, -95], [-152, -70], [-131, -104], [-152, -92], [-131, -75], [-172, -74], [-172, -117], [-148, -120]]) d.lamp(x, 41, z, 30, '#ffd09a');
  }
  // 出口石台上的火盆
  for (const u of [0.331, 0.3365, 0.342, 0.3475]) for (const sd of [-1, 1]) { const p = at(u, sd * (at(u).w + 3.48)); s.add('brazier', p.x, p.y + 0.72, p.z, 0, 0.95); d.lamp(p.x, p.y + 3, p.z, 17, '#ffad55'); }

  /* ---------------------------------------------------- 沙丘：駱駝商隊走在遠遠的稜線上，天上是熱氣球 */
  for (const [x0, z0, dx, dz] of [[-96, -226, 6.4, -2.2], [6, -296, 6.2, 2.4], [-214, -262, 2.2, 6.6]])
    for (let i = 0; i < 6; i++) {
      const [x, z] = [x0 + dx * i + (rnd() - 0.5), z0 + dz * i + (rnd() - 0.5)];
      if (d.free(x, z, 1.5, 5)) s.add('camel', x, d.y(x, z) - 0.12, z, Math.atan2(dx, dz), 1.25);
    }
  const air = [];
  for (const [x, z, y, k] of [[-20, 268, 46, 2], [-118, 262, 60, 2.3], [70, 148, 52, 2], [-196, 52, 64, 2.2], [150, 262, 58, 2.1], [-60, -180, 62, 2.2], [40, -310, 54, 2.1], [172, -190, 56, 2.2], [20, 20, 70, 2.3], [232, 120, 60, 2.2], [-236, -226, 58, 2.2], [306, -40, 50, 2]]) air.push({ x, y, z, k, c: AIR[air.length % AIR.length] });
  d.balloons = air;
  d.balloonId = 'balloonE';

  /* ---------------------------------------------------- 白沙漠：被風沙磨成香菇和小雞的白堊石 */
  const chalk = (u, dd, sd, id, k) => put(id, u, dd, sd, k, rnd() * 6.3, 2.6 * k);
  for (const [u, dd, sd, id, k] of [[0.5855, 7, 1, 'chalkA', 1.1], [0.594, 7.5, -1, 'chalkB', 1.15], [0.6025, 8.5, 1, 'chalkC', 1.3], [0.6115, 8, -1, 'chalkA', 1.25], [0.6205, 6.8, 1, 'chalkB', 1.2], [0.6305, 7.4, -1, 'chalkC', 1.25], [0.6425, 8, 1, 'chalkA', 1.15], [0.6535, 7.4, -1, 'chalkB', 1.25], [0.6635, 8, 1, 'chalkC', 1.2], [0.6735, 7.4, -1, 'chalkA', 1.3], [0.6845, 8, 1, 'chalkB', 1.2], [0.6945, 7.4, -1, 'chalkC', 1.35], [0.7055, 7.4, 1, 'chalkA', 1.1], [0.7165, 7.6, -1, 'chalkB', 1.2], [0.7275, 7.6, 1, 'chalkA', 1.2]]) chalk(u, dd, sd, id, k);
  for (let i = 0; i < 230; i++) {
    const a = rnd() * 6.283;
    const r = Math.sqrt(rnd());
    const [x, z] = [66 + Math.cos(a) * r * 100, -88 + Math.sin(a) * r * 138];
    const k = 0.5 + rnd() ** 2 * 1.35;
    if (!d.free(x, z, 2.4 * k, 6)) continue;
    const t = rnd();
    s.add(t < 0.3 ? 'chalkA' : t < 0.55 ? 'chalkB' : t < 0.68 ? 'chalkC' : 'chalkD', x, d.y(x, z) - 0.15, z, rnd() * 6.3, k);
    d.zones.push([x, z, 3 * k]);
  }

  /* ---------------------------------------------------- 尼羅河：三角帆船、岸邊的椰棗樹和紙莎草 */
  const [nile] = d.ws;
  const bank = (z) => { const P = nile.path; let i = 1; while (i < P.length - 1 && P[i][1] < z) i++; const f = clamp((z - P[i - 1][1]) / (P[i][1] - P[i - 1][1]), 0, 1); return [lerp(P[i - 1][0], P[i][0], f), lerp(P[i - 1][2], P[i][2], f)]; };
  for (let z = -330; z < 332; z += 6.5)
    for (const sd of [-1, 1]) {
      const [cx, w] = bank(z);
      const x = cx + sd * (w + 1.5 + rnd() * 2.6);
      const o = d.land.road(x, z, d.o);
      if (o.dist - o.w < 5) continue;
      if (rnd() < 0.8) reeds(x, z + rnd() * 3, 1 + rnd() * 0.8);
      if (rnd() < 0.62) palms(cx + sd * (w + 6 + rnd() * 14), z + rnd() * 5, 1.05, 6);
    }
  // 船避開兩座橋
  for (const [z, off, k, yaw] of [[-214, -6, 1.5, 0.25], [-132, 8, 1.35, 2.9], [-64, -8, 1.6, 0.1], [-18, 9, 1.4, 3.2], [66, -7, 1.55, 0.2], [92, 9, 1.35, 3.0], [138, -5, 1.6, 0.15], [170, 9, 1.3, 2.95], [262, -6, 1.5, 0.2]]) { const [cx] = bank(z); s.add('felucca', cx + off, nile.y + 0.1, z, yaw, k); }
  for (const [z, off, k] of [[52, 12, 1.4], [116, -13, 1.2], [-40, 14, 1.3]]) { const [cx] = bank(z); s.add('croc', cx + off, nile.y, z, rnd() * 6, k); }
  for (let z = -120; z < 300; z += 8) for (const sd of [-1, 1]) { const [cx, w] = bank(z); if (rnd() < 0.5 && d.land.road(cx, z, d.o).dist > 14) s.add('lotus', cx + sd * (w - 3.5 - rnd() * 3), nile.y + 0.03, z, rnd() * 6.3, 1 + rnd(), null, { tiny: 140 }); }
  // 木棧橋兩側繫著彩色小船，像浮在一排船上
  for (const u of [0.7745, 0.779, 0.7835, 0.788]) for (const sd of [-1, 1]) { const p = at(u, sd * (at(u).w + 4.6)); s.add('skiff', p.x, nile.y + 0.12, p.z, 0.05, 1.25, WALLS[((u * 1e4) | 0) % 7]); }

  /* ---------------------------------------------------- 紙莎草神殿：中間兩排開花的大柱子，外面一排一排的花苞柱 */
  d.beams = []; // 柱頂的石樑由 tomb.js 一起砌
  for (const sd of [-1, 1]) {
    const beams = [];
    const rows = [[], []];
    for (let u = 0.8235; u < 0.902; u += 11 / L) {
      const p = put('colBig', u, 5.1, sd, 1, 0, 2.3);
      if (!p) { beams.push(null); continue; }
      beams.push([p.x, p.y + 15.3, p.z, 2.5, 1.7]);
      for (const [k, dd] of [[1, 12.4], [2, 18.6]]) { const o = put('colBud', u + (k % 2 ? 2.5 / L : 0), dd, sd, 1, 0, 1.8); rows[k - 1].push(o ? [o.x, o.y + 11.5, o.z, 1.9, 1.3] : null); }
      const w = d.side(u + 5.5 / L, 3.7, sd);
      s.add('brazier', w.x, w.y - 0.1, w.z, 0, 0.85);
      d.lamp(w.x, w.y + 2.4, w.z, 16, '#ffb05a');
    }
    d.beams.push(beams, ...rows);
    put('catking', 0.9055, 10, sd, 1.1, 0, 4);
    put('obelisk', 0.8125, 9, sd, 1.05, 0, 2.4);
  }
  for (let u = 0.826; u < 0.9; u += 11 / L) put('sphinx', u, 27, 1, 1.25, 0, 3);

  /* ---------------------------------------------------- 其他：散落的石頭、遠方的椰棗樹、草叢 */
  const step = [15, 12, 10][q.level];
  for (let z = -HALF + 6; z < HALF - 6; z += step)
    for (let x = -HALF + 6; x < HALF - 6; x += step) {
      const [qx, qz] = [x + (rnd() - 0.5) * step, z + (rnd() - 0.5) * step];
      const w = shore(d.ws, qx, qz);
      const near = smooth(30, 12, w);
      if (near > 0.1 && rnd() < near * 0.5) { palms(qx, qz, 1, 7); continue; }
      if (rnd() < 0.035 + 0.05 * smooth(-0.1, 0.5, noise2(qx * 0.02, qz * 0.02))) { const k = 0.5 + rnd() * 1.3; if (d.free(qx, qz, 1.4 * k, 6)) s.add(rnd() < 0.5 ? 'sandA' : 'sandB', qx, d.y(qx, qz) - 0.35, qz, rnd() * 6.3, k, null); }
    }
  for (let i = 0; i < q.plants; i++) {
    const p = d.side(rnd(), 4.2 + rnd() ** 1.7 * 16, rnd() < 0.5 ? -1 : 1);
    if (shore(d.ws, p.x, p.z) > 22 || !d.free(p.x, p.z, 0, 3.8)) continue;
    s.add(rnd() < 0.5 ? 'fern' : 'flower', p.x, p.y - 0.05, p.z, rnd() * 6.3, 0.9 + rnd() * 0.9, rnd() < 0.5 ? C('#8fc05a') : C('#ffe08a'), { tiny: 55 });
  }

  /* ---------------------------------------------------- 加油團 */
  d.crowd(0.9535, 0.9972, 8.6, 1.9, 1);
  d.crowd(0.0035, 0.0545, 8.6, 1.9, 1);
  d.crowd(0.9945, 0.9972, 5.2, 1.5, 2);
  d.crowd(0.0028, 0.0046, 5.2, 1.5, 2);
  d.crowd(0.2045, 0.2185, 5.2, 1.6, 2, 1);
  d.crowd(0.553, 0.57, 5.2, 1.6, 2, 1);
  d.crowd(0.7405, 0.7515, 5.2, 1.6, 1);
}
