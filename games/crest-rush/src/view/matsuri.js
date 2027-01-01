// 花火神社的佈景：穿過大鳥居就是擺滿攤車的參道，盡頭是本殿；掛著鯉魚旗的朱橋、看煙火的高台、
// 一道接一道的千本鳥居、太鼓廣場、風鈴老街、五重塔和竹林。路邊以攤販、燈籠和大樹為主，房子只有老街那一段。
import * as THREE from 'three';
import { LAND_SIZE } from '../sim/land.js';
import { lerp, noise2, smooth } from '../sim/world.js';
import { Signs } from './dress.js';
import { U } from './env.js';
import { Fireworks, PALS } from './fireworks.js';
import { KOIC, koinobori } from './koi.js';
import { mat4 } from './kit.js';
import { Neputa } from './neputa.js';
import { span } from './sewer.js';
import { well, WELL } from './shaft.js';
import { model, solidMaterial } from './solid.js';

const HALF = LAND_SIZE / 2;
const C = (h) => new THREE.Color(h);
const pick = (rnd, a) => a[(rnd() * a.length) | 0];
const WARM = ['#ffb45a', '#ffa04a', '#ffc878'];
const CEDAR = ['#3f7a5a', '#35705a', '#4a8a5e', '#3a6e66'].map(C);
const LEAF = ['#5f9a4a', '#4f8f4c', '#74a84e', '#5a9a62'].map(C);
const PINE = ['#4f8a5a', '#427c56', '#5c9660'].map(C);
const SAKURA = ['#ffe6ee', '#fff2f6', '#ffdce8', '#fff8fa'].map(C);
const BAMBOO = ['#8fc25a', '#7ab554', '#a2cc66'].map(C);
const HYDRA = ['#7f8ff0', '#b08af0', '#6fb4f4', '#f09ac8', '#dfe2ff'].map(C);
const WALL = ['#f6ead2', '#f0dcc0', '#e6ece2', '#f4e0d0'].map(C);
const PAPER = ['#f2482e', '#f0b85a', '#f0d2a0', '#ff8f9a', '#ffb05a'].map(C);
const BELL = ['#9fe0ff', '#ffb0cc', '#c8f0b0', '#ffe08a', '#c9b8ff'].map(C);

/** 攤位：招牌字（在 SHOPS 的第幾格）、車頂的大模型、布棚顏色 */
const STALLS = [
  ['topTai', 0, '#e8502e'], ['topIce', 1, '#3f9fe0'], ['topTako', 2, '#e23a4a'], ['topFish', 3, '#2f8fb8'], ['topApple', 4, '#d8384a'], ['topWata', 5, '#f080b0'], ['topMask', 6, '#f0a030'],
].map(([top, i, c]) => ({ top, i, c: C(c) }));

export function matsuri(d) {
  const { rnd, s, track, L, q, map, sim } = d;
  const signs = (d.signs = new Signs());
  const fans = new Neputa();
  const at = (u, off = 0) => track.at((((u % 1) + 1) % 1) * L, off, {});
  const wrap = (u) => ((u % 1) + 1) % 1;
  const deckAt = (u) => d.land.deck[track.idx(Math.round((wrap(u) * L) / track.step))];
  const put = (id, u, dd, sd, k = 1, turn = 0, r = 0, o = {}) => {
    const p = d.side(wrap(u), dd, sd);
    if (r && !d.free(p.x, p.z, r * 0.62, 3.2)) return null;
    s.add(id, p.x, p.y - (o.sink ?? 0.06), p.z, p.yaw + turn, k, o.c ?? null, o);
    if (r) d.zones.push([p.x, p.z, r]);
    return p;
  };
  const set = (id, x, z, yaw, k = 1, r = 0, o = {}) => {
    s.add(id, x, d.y(x, z) - (o.sink ?? 0.1) + (o.up ?? 0), z, yaw, k, o.c ?? null, o);
    if (r) d.zones.push([x, z, r]);
  };
  const glow = (p, r = 13, up = 2.2, c = pick(rnd, WARM), f = 1.6) => p && d.lamp(p.x + Math.sin(p.yaw) * f, p.y + up, p.z + Math.cos(p.yaw) * f, r, c);
  const inTorii = (u) => u > 0.449 && u < 0.5395;
  const inBamboo = (u) => u > 0.886 && u < 0.9245;
  const old = (u) => u > 0.822 && u < 0.884;
  d.keepOut = [];

  /* ---------------------------------------------------- 先佔位置：井、水道出口、本殿、廣場、塔 */
  {
    const { s1, q1 } = span(sim);
    const W = well(sim);
    d.zones.push([W.x, W.z, WELL.r + 5]);
    for (let a = q1 - 3; a <= s1 + 2; a += 5) { const m = track.at(a, 0, {}); d.zones.push([m.x, m.z, 13]); }
  }
  // 參道的盡頭：大本殿正對著起跑的直線
  const main = { x: 236, z: 196, yaw: -Math.PI / 2, k: 1.75 };
  set('haiden', main.x, main.z, main.yaw, main.k, 26);
  for (const [dx, dz, c, r] of [[-22, 0, '#ffb45a', 34], [-16, 16, '#ff9a4a', 24], [-16, -16, '#ff9a4a', 24]]) d.lamp(main.x + dx, 5, main.z + dz, r, c);
  for (const e of [-1, 1]) {
    set('koma', main.x - 27, main.z + e * 8.5, main.yaw, 1.5, 2.4);
    set('toro', main.x - 31, main.z + e * 12, main.yaw, 1.5, 1.6);
    set('bigLan', main.x - 12.6, main.z + e * 19.5, main.yaw, 1.6, 0, { up: 5.2 });
    for (let i = 0; i < 5; i++) set('sakura', main.x - 8 + i * 7, main.z + e * (26 + (i % 2) * 6), rnd() * 6, 1.7 + rnd() * 0.5, 4, { c: pick(rnd, SAKURA) });
  }
  // 從起點看過去的視線留空，樹不要擋住本殿
  for (let x = 158; x < 214; x += 7) for (const z of [184, 196, 208]) d.zones.push([x, z, 5]);
  // 太鼓廣場：太鼓台在中間，燈籠一圈一圈掛出去；後面是小本殿
  const hall = { x: 57, z: -27, yaw: Math.atan2(-5 - 57, -96 + 27), k: 1.18 };
  set('haiden', hall.x, hall.z, hall.yaw, hall.k, 15);
  const front = (sx, f) => [hall.x + Math.cos(hall.yaw) * sx + Math.sin(hall.yaw) * f, hall.z - Math.sin(hall.yaw) * sx + Math.cos(hall.yaw) * f];
  for (const e of [-1, 1]) {
    { const [x, z] = front(e * 6.4, 15.5); set('koma', x, z, hall.yaw - e * 0.12, 1.25, 1.9); }
    for (let i = 0; i < 3; i++) { const [x, z] = front(e * 7.5, 21 + i * 7); if (d.free(x, z, 0.6, 4)) { set('toro', x, z, hall.yaw, 1.25, 1.2); d.lamp(x, 2.4, z, 11, '#ffb45a'); } }
    { const [x, z] = front(e * 15, 9); if (d.free(x, z, 1.5, 4)) set(e > 0 ? 'ema' : 'temizu', x, z, hall.yaw - e * 0.35, 1.15, 3); }
  }
  for (const [sx, f, r] of [[0, 12, 26], [-9, 20, 18], [9, 20, 18]]) { const [x, z] = front(sx, f); d.lamp(x, 4, z, r, '#ffb050'); }
  const yag = { x: 99, z: -40, k: 1.12 };
  set('yagura', yag.x, yag.z, 0.35, yag.k, 6);
  d.lamp(yag.x, 7, yag.z, 30, '#ff9a4a');
  const R = 17.5;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.2832 + 0.35;
    const [x, z] = [yag.x + Math.cos(a) * R, yag.z + Math.sin(a) * R];
    if (!d.free(x, z, 0.3, 3.4)) continue;
    const g = d.y(x, z);
    s.add('kanto', x, g - 0.1, z, a, 0.62);
    d.zones.push([x, z, 1]);
    const p = (t) => [lerp(yag.x + Math.cos(a) * 3, x, t), g + lerp(8.6, 6.6, t) - 1.5 * (1 - (2 * t - 1) ** 2), lerp(yag.z + Math.sin(a) * 3, z, t)];
    for (let k = 0; k < 10; k++) d.wires.push(...p(k / 10), ...p((k + 1) / 10));
    for (let k = 0; k < 6; k++) { const [lx, ly, lz] = p((k + 0.6) / 6); s.add('chochin', lx, ly - 0.42, lz, a, 0.95, PAPER[(k + i) % 2 ? 0 : 2], { tiny: 210 }); }
  }
  for (const [a, rr, id, k] of [[1.1, 9, 'taiko', 1.3], [4.1, 10, 'mikoshi', 1.25], [2.6, 10, 'taiko', 1.15], [5.4, 10, 'kasa', 1.2], [0.1, 10.5, 'kasa', 1.2]]) {
    const [x, z] = [yag.x + Math.cos(a) * rr, yag.z + Math.sin(a) * rr];
    set(id, x, z, Math.PI / 2 - a, k, 1.8);
  }
  // 廣場上圍著太鼓台的觀眾
  for (let i = 0; i < 34 * (q.crowd / 110); i++) {
    const a = rnd() * 6.2832;
    const rr = 12.2 + rnd() * 3;
    const [x, z] = [yag.x + Math.cos(a) * rr, yag.z + Math.sin(a) * rr];
    if (d.free(x, z, 0.2, 3.6)) d.fans.push([x, d.y(x, z), z, Math.atan2(yag.x - x, yag.z - z) + (rnd() - 0.5) * 0.5, 1 + rnd() * 0.3]);
  }
  // 五重塔
  const pag = { x: -118, z: 48, k: 1.15 };
  set('pagoda', pag.x, pag.z, Math.PI / 4, pag.k, 9);
  d.lamp(pag.x, 7, pag.z, 40, '#ffa050');
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3; set(i % 3 ? 'sakura' : 'toro', pag.x + Math.cos(a) * 13, pag.z + Math.sin(a) * 13, rnd() * 6, 1.2 + rnd() * 0.4, 2, i % 3 ? { c: pick(rnd, SAKURA) } : {}); }
  // 遠遠的山頭上一座天守，高台上看得到
  set('tenshu', -296, -250, 0.9, 1.7, 22);
  d.lamp(-286, 10, -238, 44, '#ffb45a');

  /* ---------------------------------------------------- 千本鳥居：一道接一道，開車鑽過去 */
  const gapT = 4.6;
  for (let a = 0.4525 * L, i = 0; a < 0.5375 * L; a += gapT, i++) {
    const m = track.at(a, 0, {});
    s.add('toriiB', m.x, d.y(m.x, m.z) - 0.1, m.z, m.yaw, 0.94, null, { sy: 0.97 + 0.05 * (i % 2), tiny: 500 });
    for (const e of [-1, 1]) {
      const f = 10.75;
      d.zones.push([m.x - m.tz * e * f, m.z + m.tx * e * f, 1.5]);
      // 外面放石燈籠和一叢一叢的繡球花
      if (i % 2) continue;
      const p = d.side((a + gapT / 2) / L, 4.6, e);
      if (((i >> 1) + (e > 0 ? 1 : 0)) % 2) { s.add('toro', p.x, p.y - 0.1, p.z, p.yaw, 1.05, null, { tiny: 170 }); d.lamp(p.x, p.y + 2, p.z, 12, '#ffb25a'); d.zones.push([p.x, p.z, 0.9]); }
      else for (const h of [-1.6, 0.2, 1.9]) { const b = d.side((a + gapT / 2 + h) / L, 4.5 + rnd() * 1.1, e); s.add('ajisai', b.x, b.y - 0.1, b.z, rnd() * 6, 0.95 + rnd() * 0.4, pick(rnd, HYDRA), { tiny: 110 }); }
    }
  }
  for (const u of [0.0945, 0.4415, 0.5485, 0.8185, 0.887, 0.9065, 0.9245]) { const m = at(u); s.add('toriiB', m.x, d.y(m.x, m.z) - 0.1, m.z, m.yaw, 0.98, null, { tiny: 500 }); for (const e of [-1, 1]) d.zones.push([m.x - m.tz * e * 11.2, m.z + m.tx * e * 11.2, 1.6]); }

  /* ---------------------------------------------------- 攤車：參道、廣場、橋頭，能擺的路邊都擺，中間穿插大扇燈籠 */
  const BIG = 1.4; // 攤車放大，才不會躲在護欄後面
  let n = 0;
  let face = 0;
  const stand = (u, sd) => {
    const p = d.side(wrap(u), 7.1, sd);
    const o = d.land.road(p.x, p.z, d.o);
    if (o.dist < o.w + 6.4 || Math.abs(at(u).k) > 0.024 || !d.free(p.x, p.z, 1.5, 4.2)) return false;
    const S = STALLS[n++ % STALLS.length];
    const f = [Math.sin(p.yaw) * BIG, Math.cos(p.yaw) * BIG];
    s.add('yatai', p.x, p.y - 0.04, p.z, p.yaw, BIG, S.c, { tiny: 330 });
    s.add(S.top, p.x, p.y + 3.05 * BIG, p.z, p.yaw, 1.5, null, { tiny: 330 });
    signs.flat(p.x + f[0] * 1.57, p.y + 2.5 * BIG, p.z + f[1] * 1.57, p.yaw, 3.3 * BIG, 0.56 * BIG, S.i);
    d.zones.push([p.x, p.z, 2.6]);
    glow(p, 13, 2.6, pick(rnd, WARM), 3);
    return true;
  };
  /** 一座扇燈籠：台車推到路邊，扇面正對著開過來的車 */
  const float = (u, sd, k = 1, dd = 6.6) => {
    const p = d.side(wrap(u), dd, sd);
    const o = d.land.road(p.x, p.z, d.o);
    if (o.dist < o.w + dd - 0.8 || !d.free(p.x, p.z, 2.2, 3.6)) return false;
    const yaw = p.yaw + sd * 0.72; // 轉一點，迎面就看得到
    s.add('dais', p.x, p.y - 0.05, p.z, yaw, 0.86 * k, null, { tiny: 330 });
    fans.add(p.x, p.y + 2.25 * k, p.z, yaw, 0.98 * k, face++);
    d.zones.push([p.x, p.z, 2.9]);
    d.lamp(p.x + Math.sin(yaw) * 3, p.y + 3, p.z + Math.cos(yaw) * 3, 16, '#ffae5a');
    return true;
  };
  for (const [u0, u1] of [[-0.0735, 0.0905], [0.0985, 0.1555], [0.5535, 0.6385], [0.4345, 0.4395], [0.7965, 0.8165]])
    for (const sd of [-1, 1])
      for (let a = u0 * L + (sd > 0 ? 0 : 9), k = sd > 0 ? 0 : 3; a < u1 * L; k++) {
        const u = a / L;
        if (Math.abs(u) < 0.004 || deckAt(u) > 0.05) { a += 3; continue; }
        if (k % 7 === 4 && float(u + 3.2 / L, sd)) { a += 8.6; continue; }
        if (k % 7 === 6) { // 空一格插旗子、放紙傘
          const p = put('nobori', u, 4.9, sd, 1.3, 0, 0, { tiny: 200 });
          signs.stick(p.x + Math.cos(p.yaw) * 0.65, p.y + 3.04, p.z - Math.sin(p.yaw) * 0.65, p.yaw, 1.22, 3.65, (k >> 1) % 8);
          put('kasa', u + 1.9 / L, 7.4, sd, 1.3, 0, 1.6, { tiny: 200 });
          a += 4.4;
          continue;
        }
        a += stand(u, sd) ? 6.3 : 3;
      }
  // 攤車後面：大燈籠柱、繪馬架、手水舍
  for (const [u, sd, id, dd, k, r] of [[0.104, -1, 'temizu', 13.5, 1.3, 3.4], [0.118, 1, 'ema', 13.5, 1.3, 3.2], [0.136, -1, 'ema', 13.5, 1.3, 3.2], [0.1455, 1, 'temizu', 14, 1.3, 3.4], [0.9635, -1, 'ema', 14, 1.3, 3.2], [0.985, 1, 'mikoshi', 13.5, 1.6, 3], [0.021, -1, 'mikoshi', 13.5, 1.6, 3]])
    glow(put(id, u, dd, sd, k, 0, r), 14, 2.6, '#ffb860', 3);
  for (const e of [-1, 1]) for (const u of [0.0062, 0.994]) put('kanto', u, 12.2, e, 1.05, Math.PI / 2, 1.4);
  for (let u = -0.07; u < 0.088; u += [36, 27, 23][q.level] / L) for (const e of [-1, 1]) put('kanto', u + (e * 5) / L, 12.6, e, 1.0, Math.PI / 2, 1.2, { tiny: 330 }); // 攤車屋頂後面一整排竿燈
  // 參道上空的燈籠串：紅的白的一顆隔一顆
  const hang = (u, y, k, id = 'chochin', pal = PAPER, gap = 9) => {
    const p = d.string(wrap(u), y, 1.0, id, 0, 1, pick(rnd, WARM), 17);
    const a = at(u);
    for (let i = 0; i < gap; i++) { const [x, yy, z] = p((i + 0.5) / gap); s.add(id, x, yy - (id === 'furin' ? 0.02 : 0.42 * k), z, a.yaw, k, pal[(i + Math.round(u * 400)) % pal.length], { tiny: 200 }); }
  };
  /** 七夕彩球：掛在高高的線上，彩帶垂下來，車子從中間開過去 */
  const STREAM = ['#ff5a78', '#4fb0f0', '#ffc43a', '#7fd060', '#b07af0', '#ff8f3a'].map(C);
  const balls = (u, y, k, list) => {
    const p = d.string(wrap(u), y, 0.7, 'chochin', 0, 1, '#ffb25a', 1);
    const a = at(u);
    list.forEach((q, i) => { const [x, yy, z] = p(q); s.add('fuki7', x, yy, z, a.yaw + i, k, STREAM[(i + Math.round(u * 900) + 60) % 6], { tiny: 330 }); });
  };
  const street = (u0, u1, y, pal2) => {
    let i = 0;
    for (let u = u0; u < u1; u += 8.4 / L, i++) {
      if (Math.abs(u) < 0.0045 || deckAt(u) > 0.05) continue;
      if (i % 2) balls(u, y + 2.3, 0.92, (i >> 1) % 2 ? [0.1, 0.34, 0.66, 0.9] : [0.06, 0.22, 0.78, 0.94]);
      else hang(u, y, 1.25, 'chochin', pal2, 11);
    }
  };
  street(-0.0715, 0.0915, 8.4, [PAPER[0], PAPER[2]]);
  street(0.1, 0.153, 8.2, [PAPER[0], PAPER[1]]);
  street(0.557, 0.638, 8.2, [PAPER[0], PAPER[4]]);
  street(0.935, 0.9655, 8.2, [PAPER[0], PAPER[2]]);

  /* 整條路兩側的燈籠柱：從起點一路帶到終點 */
  for (let a = 4, i = 0; a < L; a += 9.5, i++) {
    const u = a / L;
    if (d.inTube?.(u) || (u > map.bore[0] && u < map.bore[1]) || (u > map.under[0] - 0.001 && u < map.under[1] + 0.008)) continue;
    const c = at(u);
    const up = deckAt(u) > 0.05;
    for (const e of [-1, 1]) {
      if (up && (i + (e > 0 ? 1 : 0)) % 2) continue;
      const m = at(u, e * (c.w + (up ? 2.5 : 2.7)));
      s.add('pole', m.x, up ? m.y - 0.02 : d.y(m.x, m.z) - 0.05, m.z, m.yaw + (e > 0 ? -1 : 1) * Math.PI / 2, 1.12, null, { tiny: 200 });
    }
    if (i % 2) d.lamp(c.x, c.y + 2.6, c.z, 13, '#ffb060');
  }


  /* ---------------------------------------------------- 朱橋和鯉魚旗 */
  const koi = [];
  const wheels = [];
  const [b0, b1] = map.decks[0];
  const mid = at((b0 + b1) / 2);
  const wind = Math.atan2(-mid.tz, mid.tx) + 0.1; // 往橋的右手邊吹：開過去時整排鯉魚從頭頂游過
  const pal = ['ma', 'hi', 'ao', 'da', 'mi', 'mo', 'mu'];
  const mast = (x, z, k, n2) => {
    const y = d.y(x, z) - 0.1;
    s.add('koiPole', x, y, z, 0, k);
    d.zones.push([x, z, 1.1]);
    wheels.push([x, y + 12.55 * k, z, k * 0.95]);
    koi.push(['fuki', x, y + 11.3 * k, z, 3.9 * k, wind]);
    for (let i = 0; i < n2; i++) koi.push(['carp', x, y + (9.7 - i * 1.75) * k, z, (4.9 - i * 0.62) * k, wind, KOIC[pal[i]]]);
  };
  for (const [u, dd, sd, k] of [[0.1562, 7.6, 1, 1.25], [0.157, 8, -1, 1.2], [0.1885, 9.5, 1, 1.15], [0.0935, 9.5, -1, 1.2], [0.0035, 15.5, -1, 1.2], [0.0035, 15.5, 1, 1.2], [0.968, 15.5, 1, 1.15], [0.558, 12, 1, 1.1], [0.5935, 12.5, -1, 1.1], [0.797, 12, 1, 1.1]]) {
    const p = d.side(wrap(u), dd, sd);
    if (d.free(p.x, p.z, 0.8, 5)) mast(p.x, p.z, k, 4);
  }
  // 橋的上空：三條線從這一岸拉到那一岸，掛滿鯉魚
  const [s0, s1] = [b0 * L - 7, b1 * L + 7];
  for (const [o, y0, j] of [[-9.4, 11.2, 0], [0.4, 13.0, 3], [10.2, 10.6, 5]]) {
    const A = track.at(s0, o, {});
    const B = track.at(s1, o, {});
    const p = (t) => [lerp(A.x, B.x, t), y0 - 2.1 * (1 - (2 * t - 1) ** 2), lerp(A.z, B.z, t)];
    for (let i = 0; i < 20; i++) d.wires.push(...p(i / 20), ...p((i + 1) / 20));
    if (j !== 3) for (const P of [A, B]) s.add('koiPole', P.x, d.y(P.x, P.z) - 0.2, P.z, 0, 13.9 / 13);
    const cnt = 11;
    for (let i = 0; i < cnt; i++) { const [x, y, z] = p((i + 0.5) / cnt); koi.push(['carp', x, y - 0.1, z, 3.3 + 0.5 * ((i * 7 + j) % 3), wind + (rnd() - 0.5) * 0.14, KOIC[pal[(i + j) % 7]]]); }
  }
  // 中間那條線掛在兩頭的橫繩上，路中央不插竿子
  for (const e of [s0, s1]) {
    const [A, B] = [track.at(e, -9.4, {}), track.at(e, 10.2, {})];
    const q = (t) => [lerp(A.x, B.x, t), 13.6 - 0.6 * (1 - (2 * t - 1) ** 2), lerp(A.z, B.z, t)];
    for (let i = 0; i < 10; i++) d.wires.push(...q(i / 10), ...q((i + 1) / 10));
  }
  d.lamp(mid.x, 5, mid.z, 30, '#ff9a5a');
  d.extra.push(koinobori(koi, q.level));
  const wheel = new THREE.InstancedMesh(model('yagu', 1).geo, solidMaterial(true), wheels.length);
  wheel.frustumCulled = false;
  wheel.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(wheels.length * 3).fill(1), 3);
  d.extra.push(wheel);

  /* ---------------------------------------------------- 花火高台：木頭舞台一樣的高架，兩側點燈，底下是松林 */
  const [c0, c1] = map.decks[1];
  for (let a = c0 * L + 6, i = 0; a < c1 * L - 4; a += 19, i++) { const c = track.at(a, 0, {}); d.lamp(c.x, c.y + 3, c.z, 17, '#ffb866'); }
  // 高台外面也站著大扇燈籠，從松林裡探出頭來（花火展望台也有）
  const posts = [];
  for (let u = c0 + 0.014; u < c1 - 0.008; u += 0.0155) posts.push(u);
  for (let u = 0.647; u < 0.67; u += 0.0072) posts.push(u);
  for (let i = 0; i < posts.length; i++) {
    const u = posts[i];
    const e = i % 2 ? -1 : 1;
    const c = at(u);
    const m = at(u, e * (c.w + 7.4));
    const g = d.y(m.x, m.z);
    if (d.land.road(m.x, m.z, d.o).dist < d.o.w + 5.5) continue;
    const yaw = m.yaw + Math.PI - e * 0.62;
    fans.add(m.x, c.y + 0.9, m.z, yaw, 1.15, face++);
    fans.stilts(m.x, c.y + 0.9, m.z, yaw, 1.15, g);
    d.zones.push([m.x, m.z, 2.4]);
    d.lamp(m.x, c.y + 3, m.z, 15, '#ffae5a');
  }
  for (let u = c0 + 0.008, i = 0; u < c1 - 0.004; u += 0.0125, i++) {
    const p = d.side(u, 7.5 + rnd() * 2, i % 2 ? 1 : -1);
    if (!d.free(p.x, p.z, 1, 5)) continue;
    s.add('kanto', p.x, p.y - 0.1, p.z, p.head, 1.3 + 0.25 * smooth(0.27, 0.33, u) * smooth(0.43, 0.38, u));
    d.zones.push([p.x, p.z, 1.6]);
    d.lamp(p.x, p.y + 9, p.z, 18, '#ffa850');
  }
  for (let u = 0.262; u < 0.445; u += 21 / L) balls(u, 9.6, 0.9, Math.round(u * 1000) % 2 ? [0.08, 0.3, 0.7, 0.92] : [0.05, 0.2, 0.8, 0.95]);
  for (let u = 0.2665; u < 0.424; u += 21 / L) { const a = at(u); const p = d.string(u, 7.6, 0.9, 'chochin', 0, 1, '#ffb25a', 14); for (let i = 0; i < 8; i++) { const [x, y, z] = p((i + 0.5) / 8); s.add('chochin', x, y - 0.42, z, a.yaw, 1, PAPER[i % 2 ? 1 : 0], { tiny: 200 }); } }

  for (let u = 0.645, i = 0; u < 0.6745; u += 0.0042, i++) (i % 2 ? balls(u, 9.4, 0.9, [0.08, 0.28, 0.72, 0.92]) : hang(u, 7.6, 1.25, 'chochin', [PAPER[0], PAPER[2]], 11));

  /* ---------------------------------------------------- 風鈴老街：只有這一段是房子 */
  const HOME = { macA: [7.4, 7.2], macB: [6.2, 7.4], macC: [8.4, 7.6], ryokan: [10.4, 8.4] };
  for (const sd of [-1, 1])
    for (let a = 0.8215 * L; a < 0.886 * L; ) {
      const id = pick(rnd, ['macA', 'macB', 'macC', 'macB', 'macA', 'ryokan']);
      const [w, dep] = HOME[id];
      const p = d.side((a + w / 2) / L, 5.6 + dep / 2, sd);
      const r = Math.max(w, dep) * 0.5;
      const c = Math.cos(p.yaw);
      const sn = Math.sin(p.yaw);
      const ok = d.free(p.x, p.z, r * 0.72, 4) && [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1]].every(([i, j]) => { const [lx, lz] = [(i * w) / 2, (j * dep) / 2]; const o = d.land.road(p.x + lx * c + lz * sn, p.z - lx * sn + lz * c, d.o); return o.dist - o.w > 4.6; });
      if (!ok) { a += 3; continue; }
      s.add(id, p.x, p.y - 0.12, p.z, p.yaw, 1, pick(rnd, WALL));
      d.zones.push([p.x, p.z, r * 0.96]);
      glow(p, 13, 2.4, pick(rnd, WARM), dep / 2 + 2);
      a += w + 0.5;
    }
  for (let u = 0.8235; u < 0.8845; u += 8.6 / L) hang(u, 6.9, 1.5, 'furin', BELL, 13);
  for (let u = 0.823, i = 0; u < 0.885; u += 7.5 / L, i++) { const p = put(i % 3 ? 'andon' : 'ajisai', u, 4.0, i % 2 ? 1 : -1, i % 3 ? 1.05 : 1.1, 0, 0, i % 3 ? { tiny: 170 } : { c: pick(rnd, HYDRA), tiny: 120 }); if (i % 3 === 1) glow(p, 10, 1.4); }
  for (const [u, sd] of [[0.8225, -1], [0.852, 1], [0.868, -1]]) put('tanaba', u, 4.3, sd, 1.25, 0, 0);

  /* ---------------------------------------------------- 竹林：彎過去才看得到下一個鳥居 */
  for (let i = 0; i < 190 * [0.55, 0.85, 1][q.level]; i++) {
    const p = d.side(lerp(0.885, 0.926, rnd()), 5 + rnd() ** 1.4 * 15, rnd() < 0.5 ? -1 : 1);
    if (!d.free(p.x, p.z, 0.3, 4.4)) continue;
    s.add('takeG', p.x, p.y - 0.1, p.z, rnd() * 6.3, 1.15 + rnd() * 0.5, pick(rnd, BAMBOO));
    d.zones.push([p.x, p.z, 0.9]);
  }
  for (let u = 0.888, i = 0; u < 0.925; u += 9 / L, i++) { const p = put(i % 2 ? 'andon' : 'toro', u, 4.0, i % 2 ? 1 : -1, 1.05, 0, 0, { tiny: 170 }); glow(p, 12, 1.8, '#ffb860', 1); }

  /* ---------------------------------------------------- 其他路段的燈：石燈籠和紙燈交錯 */
  for (let i = 0; i < L / 13; i++) {
    const u = (i + 0.5) / (L / 13);
    if (d.inside(u) || deckAt(u) > 0.05 || inTorii(u) || inBamboo(u) || old(u)) continue;
    const p = d.side(u, 3.9, i % 2 ? 1 : -1);
    if (!d.free(p.x, p.z, 0.3, 3)) continue;
    s.add(i % 4 < 2 ? 'andon' : 'toro', p.x, p.y - 0.06, p.z, p.yaw, i % 4 < 2 ? 1.15 : 1, null, { tiny: 190 });
    if (i % 2) d.lamp(p.x, p.y + 2, p.z, 13, pick(rnd, WARM));
  }

  /* ---------------------------------------------------- 神社的森林：高高的杉木、松樹、闊葉樹 */
  const trunks = [];
  const apart = (x, z, r) => trunks.every(([a, b]) => (a - x) ** 2 + (b - z) ** 2 > r * r);
  const plant = (x, z, big) => {
    const t = noise2(x * 0.025, z * 0.025 + 9) + (rnd() - 0.5) * 0.5;
    const y = d.y(x, z) - 0.25;
    // 靠路邊的多半是櫻花，一段一段開；越往裡面越是深綠的杉木和松樹
    if (rnd() < (big < 1 ? 0.62 : big < 1.2 ? 0.34 : 0.1) + 0.3 * noise2(x * 0.014, z * 0.014 + 40)) s.add('sakura', x, y, z, rnd() * 6.3, (1.45 + rnd() * 0.5) * big, pick(rnd, SAKURA));
    else if (t > 0.12 || (big > 1.2 && t < -0.25)) s.add(rnd() < 0.7 ? 'pine1' : 'pine2', x, y, z, rnd() * 6.3, (1.5 + rnd() * 0.6) * big, pick(rnd, CEDAR), { sy: 1.3 });
    else if (t > -0.25) s.add(rnd() < 0.5 ? 'oak1' : 'oak2', x, y, z, rnd() * 6.3, (1.35 + rnd() * 0.6) * big, pick(rnd, LEAF));
    else s.add('matsu', x, y, z, rnd() * 6.3, (1.3 + rnd() * 0.6) * big, pick(rnd, PINE));
    trunks.push([x, z]);
  };
  const gapW = [12, 7.9, 6.8][q.level];
  for (const [d0, d1, big] of [[9.2, 12.5, 0.95], [15.5, 22, 1.15], [25, 34, 1.3]])
    for (const sd of [-1, 1])
      for (let a = rnd() * gapW; a < L; a += gapW * (0.8 + rnd() * 0.45)) {
        const u = a / L;
        if (d.inside(u)) continue;
        const p = d.side(u, d0 + rnd() * (d1 - d0) + (deckAt(u) > 0.2 ? 3 : 0), sd);
        if (d.free(p.x, p.z, 1.5, 7) && apart(p.x, p.z, gapW * 0.66)) plant(p.x, p.z, big);
      }
  const step = [22, 15.5, 13.5][q.level];
  for (let z = -HALF + 6; z < HALF - 6; z += step)
    for (let x = -HALF + 6; x < HALF - 6; x += step) {
      const [px, pz] = [x + (rnd() - 0.5) * step, z + (rnd() - 0.5) * step];
      const o = d.land.road(px, pz, d.o);
      if ((!o.under && o.dist - o.w < 34) || rnd() > 0.9 || !d.free(px, pz, 2, 20)) continue;
      plant(px, pz, 1.35);
    }
  // 花花草草
  for (let i = 0; i < q.plants * 1.5; i++) {
    const u = rnd();
    if (old(u) || inTorii(u)) continue;
    const p = d.side(u, 4.0 + rnd() ** 1.6 * 19, rnd() < 0.5 ? -1 : 1);
    if (!d.free(p.x, p.z, 0.2, 3.7)) continue;
    const t = rnd();
    const yaw = rnd() * 6.3;
    if (t < 0.34) s.add('ajisai', p.x, p.y - 0.1, p.z, yaw, 0.8 + rnd() * 0.6, pick(rnd, HYDRA), { tiny: 110 });
    else if (t < 0.6) s.add('bush', p.x, p.y - 0.15, p.z, yaw, 0.7 + rnd() * 0.7, pick(rnd, LEAF), { tiny: 140 });
    else if (t < 0.93) s.add('fern', p.x, p.y - 0.05, p.z, yaw, 0.8 + rnd() * 0.8, pick(rnd, LEAF), { tiny: 60 });
    else s.add('rock1', p.x, p.y - 0.25, p.z, yaw, 0.6 + rnd() * 0.7);
  }

  d.crowd(0.9345, 0.9955, 4.25, 2.2, 1);
  const people = (u0, u1, gap, rows = 2) => d.crowd(u0, u1, 3.5, gap, rows, 0, 3.2, 1.7); // 擠在攤車前面，比護欄高
  people(-0.0715, -0.0045, 2.5);
  people(0.0045, 0.09, 2.5);
  people(0.1, 0.1535, 3);
  people(0.5555, 0.637, 2.8);
  people(0.8225, 0.885, 4, 1);
  people(0.935, 0.966, 3.4);

  d.extra.push(signs.build());
  d.extra.push(fans.build());

  /* ---------------------------------------------------- 煙火：放在車子正要開過去的那片天空 */
  const fire = (d.fire = new Fireworks(q.level));
  d.extra.push(fire.group);
  const o = {};
  const M = new THREE.Vector3();
  let next = -1e9;
  let turn = 0;
  let hue = 0;
  const show = [['kiku', 'botan'], ['yanagi'], ['heart', 'senrin'], ['kiku', 'kiku'], ['senrin', 'botan'], ['kamuro'], ['paw', 'botan'], ['yashi', 'kiku'], ['dog', 'kiku'], ['yanagi', 'botan'], ['kiku', 'senrin']];
  d.tick = (t, cam) => {
    for (let i = 0; i < wheels.length; i++) wheel.setMatrixAt(i, mat4(wheels[i][0], wheels[i][1], wheels[i][2], 0, wind, t * (1.1 + 0.15 * (i % 3)) + i, wheels[i][3]));
    wheel.instanceMatrix.needsUpdate = true;
    fire.update(t);
    if (t < next || !(cam.y > -5)) return; // 鏡頭還沒擺好（NaN）的時候也不放
    if (next < t - 30 || next > t + 30) next = t;
    d.land.road(cam.x, cam.z, o);
    const u = o.s / L;
    const high = smooth(c0, c0 + 0.02, u) * smooth(c1 + 0.01, c1 - 0.02, u);
    const night = U.uNight.value;
    const p = track.at((o.s + 62) % L, 0, {});
    const set_ = show[turn++ % show.length];
    const open = (turn & 1 ? 1 : -1) * (0.06 + rnd() * 0.12);
    set_.forEach((kind, i) => {
      const a = p.yaw + (i ? -Math.sign(open) * (0.26 + rnd() * 0.24) : open);
      const far = 190 + rnd() * 70;
      M.set(p.x + Math.sin(a) * far, 0, p.z + Math.cos(a) * far);
      const big = { yanagi: 1.12, kamuro: 1.15, heart: 0.72, paw: 0.74, dog: 0.78, senrin: 1.02, yashi: 1 }[kind] ?? 1;
      const R1 = (78 + rnd() * 24 + high * 12) * big;
      fire.launch(kind, M.x, 84 + rnd() * 24 + high * 12, M.z, R1, PALS[(hue += 3) % PALS.length], Math.atan2(cam.x - M.x, cam.z - M.z), i * (0.5 + rnd() * 0.4));
    });
    next = t + lerp(3.6, lerp(1.75, 1.3, high), night) + rnd() * 0.5;
  };
}
