// 極光雪國的佈景：起點的小木屋村、一路往上的纜車、山頂的極光玻璃屋、滑道上的冰拱門、湖上的海豹和冰屋、
// 水晶冰洞、坐著大雪怪的山谷、被雪包成一團一團的森林。
import * as THREE from 'three';
import { lerp, noise2, smooth } from '../sim/world.js';
import { LAND_SIZE } from '../sim/land.js';
import { lakeIn } from './ground.js';
import { HOLES, cavern } from './ice.js';
import { model, solidMaterial } from './solid.js';
import { narwhal, yeti } from './yeti.js';

const HALF = LAND_SIZE / 2;
const C = (h) => new THREE.Color(h);
const pick = (rnd, a) => a[(rnd() * a.length) | 0];
const WALL = ['#c4463a', '#dd9a3c', '#c4463a', '#4f8f72', '#b65a72', '#e6dccb', '#c86a3a', '#7a68a8'].map(C);
const FIRS = ['#4f8f80', '#437d74', '#5a9a84', '#3f7280', '#56908f'].map(C);
const BULB = ['#ffb84a', '#ff6a5a', '#ffe08a', '#7fe0a8', '#ff9fc8'].map(C);
const GEM = ['#a98cff', '#6fe0ff', '#ff9fe0', '#7fffd8', '#c8a8ff'].map(C);
const SKIN = ['#ffffff', '#e3e6f2', '#c3c9dc', '#ffffff'].map(C);
const GOND = ['#ff8a5a', '#ffd05a', '#ff8fb0', '#8fdca8', '#b79bff'].map(C);
const RUG = ['#ff8a5a', '#ffd05a', '#7fd0a0', '#ff8fb0'].map(C);
const SIZE = { cabA: 5.6, cabB: 5.2, cabL: 7.6, cabS: 3.3 };

export function snow(d) {
  const { rnd, s, track, L, q, map, sim } = d;
  const { lake } = map;
  const at = (u, off = 0) => track.at((((u % 1) + 1) % 1) * L, off, {});
  const wrap = (u) => ((u % 1) + 1) % 1;
  /** 站的高度：湖面上就是冰面 */
  const gy = (x, z) => (lakeIn(lake, x, z) > 3 ? -0.02 : d.y(x, z));
  const put = (id, u, dd, sd, k = 1, turn = 0, r = 0, o = {}) => {
    const p = d.side(wrap(u), dd, sd);
    if (r && !d.free(p.x, p.z, r * 0.62, 3.2)) return null;
    p.y = gy(p.x, p.z);
    s.add(id, p.x, p.y - (o.sink ?? 0.06), p.z, p.yaw + turn, k, o.c ?? null, o);
    if (r) d.zones.push([p.x, p.z, r]);
    return p;
  };
  const glow = (p, r = 14, up = 2.2, c = '#ffb866', f = 2.5) => p && d.lamp(p.x + Math.sin(p.yaw) * f, p.y + up, p.z + Math.cos(p.yaw) * f, r, c);
  const inLake = (u) => u > lake.u[0] - 0.004 && u < lake.u[1] + 0.006;
  const inChute = (u) => u > map.chute[0] - 0.006 && u < 0.535;
  const inCave = (u) => u > map.tunnel[0] - 0.006 && u < map.tunnel[1] + 0.006;
  d.keepOut = [0.5325];

  /* ---------------------------------------------------- 雪怪：正對著冰洞的出口，一開出來就看到他在揮手 */
  const big = { x: 127, z: 101, yaw: -2.18, k: 3.7 };
  big.y = d.y(big.x, big.z) - 0.5;
  d.zones.push([big.x, big.z, 14]);
  const him = yeti(big, q.level);
  d.extra.push(him);
  /** 以他為中心：左右、往前幾公尺 */
  const by = (sx, f) => [big.x + Math.cos(big.yaw) * sx + Math.sin(big.yaw) * f, big.z - Math.sin(big.yaw) * sx + Math.cos(big.yaw) * f];
  for (const [sx, f, c] of [[-9, 13, '#ffb27a'], [12, 12, '#a8b4ff'], [0, 17, '#ffd0a0'], [-15, 2, '#a8b4ff']]) { const [x, z] = by(sx, f); d.lamp(x, big.y + 7, z, 26, c); }
  // 他腳邊的朋友：雪人、小熊、營火、一車禮物
  for (const [sx, f, id, k, turn] of [[-10, 15, 'blkSnowman', 0.95, 0.15], [10.5, 14, 'blkSnowman', 0.75, -0.2], [-14.5, 11, 'fire', 1.3, 0], [14, 9, 'sledG', 1.1, 0.6], [1, 17, 'polar', 0.85, 0]]) {
    const [x, z] = by(sx, f);
    s.add(id, x, d.y(x, z) - 0.06, z, big.yaw + turn, k);
    d.zones.push([x, z, 2]);
  }
  // 從路上看過去的視線留空，樹不要擋住他的臉
  for (let u = 0.74; u < 0.795; u += 0.004) { const p = at(u); for (const f of [0.2, 0.32, 0.44, 0.56, 0.68, 0.8]) d.zones.push([lerp(big.x, p.x, f), lerp(big.z, p.z, f), 2.6]); }

  /* ---------------------------------------------------- 纜車：從村子一路拉到山頂 */
  const A = [159, 152];
  const B = [168, -188];
  const N = 6;
  const posts = [];
  for (let i = 0; i < N; i++) {
    // 塔要離路遠一點，會前後挪一下
    for (const dt of [0, 0.02, -0.02, 0.045, -0.045, 0.07, -0.07]) {
      const t = lerp(0.03, 0.97, i / (N - 1)) + (i && i < N - 1 ? dt : 0);
      const [x, z] = [lerp(A[0], B[0], t), lerp(A[1], B[1], t)];
      const o = d.land.road(x, z, d.o);
      if (o.dist < o.w + 7 && dt !== -0.07) continue;
      posts.push({ x, y: d.y(x, z) - 0.3, z });
      break;
    }
  }
  const yaw = Math.atan2(B[0] - A[0], B[1] - A[1]);
  const [nx, nz] = [Math.cos(yaw), -Math.sin(yaw)];
  const H = 12.6 * 1;
  for (const p of posts) {
    s.add('pylon', p.x, p.y, p.z, yaw, 1.22);
    d.zones.push([p.x, p.z, 2.4]);
  }
  /** 鋼索：f = 0~1 是第幾段，sd 哪一邊 */
  const cable = (f, sd) => {
    const i = Math.min(N - 2, Math.floor(f * (N - 1)));
    const t = f * (N - 1) - i;
    const [p, r] = [posts[i], posts[i + 1]];
    return [lerp(p.x, r.x, t) + nx * 3.17 * sd, lerp(p.y, r.y, t) + H - 3.4 * 4 * t * (1 - t) * 0.5, lerp(p.z, r.z, t) + nz * 3.17 * sd];
  };
  for (const sd of [-1, 1]) for (let i = 0; i < (N - 1) * 10; i++) d.wires.push(...cable(i / ((N - 1) * 10), sd), ...cable((i + 1) / ((N - 1) * 10), sd));
  const cars = new THREE.InstancedMesh(model('gondola', 1).geo, solidMaterial(), [10, 14, 18][q.level]);
  cars.frustumCulled = false;
  cars.castShadow = true;
  for (let i = 0; i < cars.count; i++) cars.setColorAt(i, GOND[i % GOND.length]);
  d.extra.push(cars);
  const M = new THREE.Matrix4();
  const E = new THREE.Euler();
  const lift = (t) => {
    for (let i = 0; i < cars.count; i++) {
      const f = (t * 0.006 + i / cars.count) % 1;
      const up = f < 0.5;
      const [x, y, z] = cable(up ? f * 2 : 2 - f * 2, up ? 1 : -1);
      cars.setMatrixAt(i, M.makeRotationFromEuler(E.set(0.03 * Math.sin(t * 1.1 + i), yaw + (up ? 0 : Math.PI), 0.05 * Math.sin(t * 0.8 + i * 2))).setPosition(x, y, z));
    }
    cars.instanceMatrix.needsUpdate = true;
  };
  // 上下纜車的兩個小站
  for (const [p, turn] of [[posts[0], yaw + Math.PI], [posts[N - 1], yaw]]) {
    const [x, z] = [p.x + Math.sin(turn) * 9.5, p.z + Math.cos(turn) * 9.5];
    const o = d.land.road(x, z, d.o);
    if (o.dist < o.w + 9) continue;
    s.add('cabL', x, d.y(x, z) - 0.4, z, turn + Math.PI, 1, WALL[0]);
    d.zones.push([x, z, 8]);
    d.lamp(x, d.y(x, z) + 3, z, 20, '#ffb866');
  }

  /* ---------------------------------------------------- 獨角鯨與湖 */
  const whale = narwhal(HOLES[0], HOLES[1], q.level);
  d.extra.push(whale);
  for (const [x, z, r] of HOLES) d.zones.push([x, z, r + 1.2]);
  const onIce = (id, x, z, yw, k, r, o = {}) => {
    if (!d.free(x, z, r * 0.7, 3.4)) return;
    s.add(id, x, gy(x, z) - 0.03, z, yw, k, o.c ?? null, o);
    d.zones.push([x, z, r]);
  };
  // 每個洞旁邊都有小海豹，臉朝賽道
  for (const [i, [hx, hz, hr]] of HOLES.entries()) {
    const n = i < 2 ? 2 : 4;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 6.283 + i + rnd();
      const [x, z] = [hx + Math.cos(a) * (hr + 2.9), hz + Math.sin(a) * (hr + 2.9)];
      const o = d.land.road(x, z, d.o);
      const p = track.at(o.s, 0, {});
      onIce('seal', x, z, Math.atan2(p.x - x, p.z - z) + (rnd() - 0.5), 1.15 + rnd() * 0.5, 1.5, { c: pick(rnd, SKIN), tiny: 190 });
    }
  }
  for (const [u, dd, sd, k] of [[0.553, 4.6, 1, 1.3], [0.5665, 5, 1, 1.5], [0.577, 4.6, -1, 1.25], [0.5905, 5.2, 1, 1.2], [0.607, 4.8, -1, 1.4], [0.6185, 5, 1, 1.35], [0.6315, 4.6, 1, 1.2], [0.6475, 4.8, -1, 1.45], [0.6605, 5, 1, 1.3]]) put('seal', u, dd, sd, k, (rnd() - 0.5) * 0.9, 1.5, { c: pick(rnd, SKIN), tiny: 200 });
  // 北極熊一家
  for (const [u, dd, sd, k] of [[0.5745, 8.5, 1, 1.5], [0.5765, 7.2, 1, 0.8], [0.6435, 8.5, 1, 1.55], [0.6455, 7.4, 1, 0.75], [0.642, 7.2, 1, 0.7]]) put('polar', u, dd, sd, k, (rnd() - 0.5) * 0.5, 1.6 * k);
  // 冰上釣魚的小屋：一個洞、一張椅子、一盞燈籠
  for (const [x, z, yw] of [[-150, 18, 2.2], [-172, 62, -2.6], [-104, 50, 2.6], [-150, -26, 1.0], [-186, 26, -1.5]]) {
    if (!d.free(x, z, 2.4, 8)) continue;
    const c = pick(rnd, WALL);
    s.add('cabS', x, -0.32, z, yw, 0.86, c);
    d.zones.push([x, z, 3.2]);
    const [fx, fz] = [x + Math.sin(yw) * 4.4, z + Math.cos(yw) * 4.4];
    s.add('iceLan', fx + 1.3, -0.03, fz, 0, 1.3, null, { tiny: 200 });
    s.add('benchS', fx - 1.2, -0.03, fz, yw + Math.PI, 1, null, { tiny: 200 });
    d.lamp(fx, 1.6, fz, 15, '#ffb25a');
  }
  // 湖岸的雪屋和堆起來的冰塊
  for (const [u, dd, k] of [[0.5625, 24, 1.1], [0.5955, 23, 1.25], [0.6045, 26, 1.0], [0.6275, 24, 1.2], [0.657, 19, 1.15], [0.6685, 17, 1.0]]) {
    const p = put('igloo', u, dd, -1, k, 0, 4 * k, { sink: 0.1 });
    glow(p, 15, 1.2, '#ffae58', 4.2);
    if (p) put('sledG', u + 0.0045, dd - 3.5, -1, 0.85, 0.6, 2);
  }
  for (let i = 0; i < 70; i++) {
    const a = rnd() * 6.283;
    const r = lake.r + (rnd() - 0.35) * 12;
    const [x, z] = [lake.x + Math.cos(a) * r, lake.z + Math.sin(a) * r];
    if (d.free(x, z, 1.4, 4.2)) onIce('iceBlk', x, z, rnd() * 6.3, 0.7 + rnd() * 1.3, 1.6);
  }

  /* ---------------------------------------------------- 起點：小木屋村 */
  const home = (id, u, dd, sd, turn = 0, k = 1) => {
    const p = d.side(wrap(u), dd, sd);
    const r = SIZE[id] * k;
    if (!d.free(p.x, p.z, r * 0.9, 4)) return null;
    s.add(id, p.x, p.y - 0.25, p.z, p.yaw + turn, k, WALL[(homes++ * 3 + (sd > 0 ? 1 : 0)) % WALL.length]);
    d.zones.push([p.x, p.z, r]);
    glow(p, 17, 2, '#ffb25a', id === 'cabL' ? 6 : 5.4);
    return p;
  };
  let homes = 0;
  for (const sd of [1, -1])
    for (let m = -0.066 * L; m < 0.083 * L; m += 13.4 + rnd() * 2.4) {
      const u = m / L;
      const id = pick(rnd, ['cabA', 'cabB', 'cabA', 'cabL', 'cabS', 'cabB']);
      home(id, u, id === 'cabL' ? 11.5 : 10.6 + rnd() * 1.6, sd, id === 'cabL' ? Math.PI / 2 : (rnd() - 0.5) * 0.3);
      if (rnd() < 0.75) home(pick(rnd, ['cabA', 'cabB', 'cabL']), u + 0.0026, 27 + rnd() * 5, sd, (rnd() - 0.5) * 0.8);
    }
  for (const [u, dd, sd, t] of [[0.1215, 13, 1, 0], [0.1485, 13, 1, 0.2], [0.187, 14, 1, 0], [0.2485, 14, 1, 0], [0.276, 13, -1, 0], [0.329, 14, 1, 0], [0.341, 13, 1, 0.1], [0.784, 14, -1, 0], [0.812, 13, -1, 0], [0.846, 14, 1, 0], [0.872, 14, -1, 0], [0.908, 13, 1, 0]]) home(pick(rnd, ['cabA', 'cabS', 'cabB']), u, dd, sd, t);
  // 屋子前面的生活小東西
  for (let i = 0; i < 34; i++) put(pick(rnd, ['skis', 'logs', 'benchS', 'snowlet', 'blkSnowman', 'sledG', 'skis', 'signS']), -0.06 + 0.145 * rnd(), 4.3 + rnd() * 2, i % 2 ? 1 : -1, 1, (rnd() - 0.5) * 0.6, 1.5, { c: pick(rnd, RUG) });
  for (const [u, dd, sd] of [[0.0135, 6.2, 1], [0.0585, 6.4, -1], [0.3155, 7, -1], [0.806, 7, 1], [0.9285, 6.5, -1]]) glow(put('fire', u, dd, sd, 1.25, 0, 2), 19, 1.2, '#ff8f45', 0);
  // 馴鹿拉著禮物雪橇
  for (const [u, dd, sd] of [[0.0265, 5.4, -1], [0.9535, 5.4, 1], [0.1785, 6, -1]]) {
    const p = d.side(wrap(u), dd, sd);
    const h = p.head;
    for (const [id, f, k] of [['sledG', 0, 1.1], ['deer', 4.1, 1], ['deer', 6.8, 1]]) { const [x, z] = [p.x + Math.sin(h) * f, p.z + Math.cos(h) * f]; s.add(id, x, d.y(x, z) - 0.05, z, h, k); d.zones.push([x, z, 1.6]); }
  }
  // 橫過頭頂的一串彩色燈泡（不會閃）
  const lights = (u, y0 = 8.2, n = 15) => {
    const a = at(u);
    const w = a.w + 4.4;
    const p = (t) => { const o = (t - 0.5) * 2 * w; return [a.x - a.tz * o, a.y + y0 - 1.5 * (1 - (2 * t - 1) ** 2), a.z + a.tx * o]; };
    for (let i = 0; i < 16; i++) d.wires.push(...p(i / 16), ...p((i + 1) / 16));
    for (let i = 0; i < n; i++) { const [x, y, z] = p((i + 0.5) / n); s.add('bulbS', x, y - 0.16, z, 0, 1.25, BULB[i % BULB.length], { tiny: 190 }); }
    for (const e of [0, 1]) { const [x, , z] = p(e); s.add('poleR', x, d.y(x, z) - 0.1, z, 0, y0 / 2.45); }
    d.lamp(a.x, a.y + 3.5, a.z, 17, '#ffc07a');
  };
  for (const u of [0.0115, 0.0245, 0.0375, 0.0625, 0.0755, 0.9435, 0.9575, 0.9745, 0.9875, 0.1385, 0.1995, 0.3105, 0.3385, 0.7925, 0.8265]) lights(u);

  /* ---------------------------------------------------- 山頂：看極光的玻璃屋 */
  for (const [u, dd, sd, k] of [[0.2955, 10, 1, 1.15], [0.3035, 11, -1, 1.25], [0.3115, 10.5, 1, 1.1], [0.3205, 11, -1, 1.3], [0.3275, 10, -1, 1.0], [0.3345, 11, -1, 1.2], [0.3445, 11, -1, 1.05]]) { const p = put('dome', u, dd, sd, k, 0, 4.3 * k, { sink: 0.15 }); glow(p, 18, 2, '#ffc88a', 4.8); }
  for (const [u, sd] of [[0.2995, 1], [0.3165, -1], [0.3255, 1], [0.3415, 1]]) put('benchS', u, 4.8, sd, 1.15, Math.PI, 1.6);

  /* ---------------------------------------------------- 滑道：冰拱門、紅雪竿、冰燈籠 */
  for (const u of [0.3625, 0.3905, 0.4245, 0.4585, 0.4915]) { const a = at(u); s.add('iceArch', a.x, a.y - 0.4, a.z, a.yaw, 1); d.lamp(a.x, a.y + 4, a.z, 20, '#7fc8ff'); }
  for (let m = map.chute[0] * L; m < 0.531 * L; m += 11) for (const sd of [-1, 1]) {
    if (Math.round(m / 11) % 2) put('poleR', m / L, 5.4, sd, 1.15, 0, 0.3, { tiny: 260 });
    else { const p = put('iceLan', m / L, 5.3, sd, 1.5, 0, 0.5, { tiny: 200 }); if (p) d.lamp(p.x, p.y + 1, p.z, 11, '#ffb060'); }
  }
  for (let m = lake.u[0] * L + 26; m < lake.u[1] * L; m += 17) for (const sd of [-1, 1]) { const p = put('iceLan', m / L, 3.2, sd, 1.5, 0, 0.5, { tiny: 220 }); if (p) d.lamp(p.x, p.y + 1, p.z, 12, '#ffb060'); }

  /* ---------------------------------------------------- 冰洞裡面：一叢一叢的水晶、倒掛的冰柱 */
  const cv = cavern(sim);
  for (let m = cv.s0 + 5, i = 0; m < cv.s1 - 4; m += 4.6, i++) {
    const P = cv.at(m);
    const sd = i % 2 ? 1 : -1;
    const o = sd * (P.W - 0.85);
    const [x, z] = [P.x - P.tz * o, P.z + P.tx * o];
    const c = GEM[(i * 2) % GEM.length];
    s.add(i % 3 ? 'crysA' : 'crysB', x, P.y + 0.1, z, Math.atan2(sd * P.tz, -sd * P.tx), 0.8 + rnd() * 0.6, c);
    if (i % 3 !== 1) d.lamp(x + P.tz * sd * 2.4, P.y + 2.2, z - P.tx * sd * 2.4, 14, c);
    // 牆上、天花板上也長
    if (i % 3 === 1) { const h = 4.2 + rnd() * 1.5; const w2 = (P.W - 0.55) * Math.sqrt(1 - (h / (P.H + 1)) ** 2); s.add('crysB', P.x + P.tz * sd * w2, P.y + h, P.z - P.tx * sd * w2, Math.atan2(-sd * P.tz, sd * P.tx), 0.9 + rnd() * 0.5, GEM[(i + 1) % GEM.length], { rz: 0, rx: 1.35 }); }
    for (let j = 0; j < 2; j++) { const w3 = (rnd() - 0.5) * P.W * 1.1; s.add('icicle', P.x - P.tz * w3, P.y + P.H * Math.sqrt(Math.max(0.1, 1 - (w3 / P.W) ** 2)) + 0.25, P.z + P.tx * w3, rnd() * 6.3, 0.7 + rnd() * 0.65, null, { tiny: 150 }); }
  }
  // 洞口兩邊
  for (const u of [map.tunnel[0] - 0.0025, map.tunnel[1] + 0.0025]) for (const sd of [-1, 1]) { const p = put('crysA', u, 4.6, sd, 1.5, 0, 1.2, { c: GEM[sd > 0 ? 0 : 1] }); if (p) d.lamp(p.x, p.y + 2, p.z, 15, sd > 0 ? '#a98cff' : '#6fe0ff'); }

  /* ---------------------------------------------------- 路燈、路標 */
  for (let i = 0; i < L / 25; i++) {
    const u = (i + 0.4) / (L / 25);
    if (inLake(u) || inChute(u) || inCave(u)) continue;
    const sd = i % 2 ? 1 : -1;
    const p = d.side(u, 3.5, sd);
    if (!d.free(p.x, p.z, 0.3, 3)) continue;
    s.add('lampS', p.x, p.y - 0.06, p.z, p.yaw - Math.PI / 2, 1.1);
    d.lamp(p.x + Math.sin(p.yaw) * 0.8, p.y + 3.2, p.z + Math.cos(p.yaw) * 0.8, 17, '#ffb866');
    d.zones.push([p.x, p.z, 0.8]);
  }
  for (const [u, sd] of [[0.0905, 1], [0.1535, -1], [0.2105, 1], [0.2915, -1], [0.3485, 1], [0.6885, 1], [0.7565, -1], [0.8625, 1]]) put('signS', u, 4.2, sd, 1.3, 0.2, 0.9);

  /* ---------------------------------------------------- 住在這裡的動物 */
  for (const [u, dd, sd, k, t] of [[0.1085, 8, 1, 1.1, 0.5], [0.1105, 10, 1, 0.95, -0.4], [0.1625, 8, -1, 1.1, 0.3], [0.2255, 8.5, 1, 1.15, 0.2], [0.2275, 10, 1, 0.8, 0.9], [0.2605, 8, 1, 1.05, -0.3], [0.7745, 8, -1, 1.1, 0.4], [0.8355, 8, 1, 1.05, 0.2], [0.8815, 6.5, 1, 1.1, 0.5], [0.8835, 8, 1, 0.85, -0.5], [0.9015, 6.4, -1, 1.15, 0.3], [0.9195, 7, 1, 1, 0]]) put('deer', u, dd, sd, k, t, 1.6);
  for (const [u, dd, sd] of [[0.0925, 4.6, -1], [0.1275, 4.8, 1], [0.1715, 4.6, 1], [0.2175, 4.6, -1], [0.2535, 4.8, -1], [0.2885, 4.6, 1], [0.7695, 4.8, 1], [0.8195, 4.6, -1], [0.8415, 4.8, 1], [0.8755, 4.5, -1], [0.8935, 4.6, 1], [0.9115, 4.8, -1]]) put('foxA', u, dd, sd, 1.15, (rnd() - 0.5) * 0.7, 1);
  for (const [u, sd] of [[0.1045, -1], [0.1435, 1], [0.1925, -1], [0.2365, 1], [0.2695, -1], [0.3075, 1], [0.7785, 1], [0.8075, 1], [0.8525, -1], [0.8715, 1], [0.8875, -1], [0.9055, 1], [0.9215, -1]]) put('owl', u, 4.1, sd, 1.15, (rnd() - 0.5) * 0.5, 0.7);

  /* ---------------------------------------------------- 樹：森林那一段又密又近，全是被雪包住的；其他地方是針葉樹 */
  const wood = (u) => smooth(0.858, 0.872, u) * smooth(0.938, 0.926, u);
  const tree = (x, z, k, road, tyk) => {
    if (!d.free(x, z, 1.1, road) || lakeIn(lake, x, z) > -3) return false;
    const y = d.y(x, z) - 0.2;
    if (rnd() < tyk) s.add(pick(rnd, ['tykA', 'tykB', 'tykC', 'tykA']), x, y, z, rnd() * 6.3, k * 1.18);
    else s.add(pick(rnd, ['firL', 'firM', 'firM', 'firS']), x, y, z, rnd() * 6.3, k, pick(rnd, FIRS));
    d.zones.push([x, z, 1.5 * k]);
    return true;
  };
  const dense = [0.72, 1, 1.15][q.level];
  for (let i = 0; i < 260 * dense; i++) { const u = lerp(0.859, 0.939, rnd()); const p = d.side(u, 4.4 + rnd() ** 1.4 * 24, rnd() < 0.5 ? -1 : 1); tree(p.x, p.z, 0.9 + rnd() * 0.7, 4, 0.72); }
  for (let i = 0; i < 300 * dense; i++) { const u = rnd(); if (inLake(u) || inCave(u) || wood(u) > 0.5) continue; const p = d.side(u, (inChute(u) ? 7.5 : 5.2) + rnd() ** 1.5 * 24, rnd() < 0.5 ? -1 : 1); tree(p.x, p.z, 0.95 + rnd() * 0.75, inChute(u) ? 7 : 4.8, 0.22); }
  const step = [17, 13.5, 11.6][q.level];
  for (let z = -HALF + 8; z < HALF - 8; z += step)
    for (let x = -HALF + 8; x < HALF - 8; x += step) {
      const [px, pz] = [x + (rnd() - 0.5) * step, z + (rnd() - 0.5) * step];
      if (rnd() > 0.2 + 0.95 * smooth(0.42, 0.66, noise2(px * 0.014, pz * 0.014 + 7))) continue;
      tree(px, pz, 1.1 + rnd() * 0.9, 16, 0.3);
    }

  /* ---------------------------------------------------- 矮矮的：灌木、蓋著雪的石頭 */
  for (let i = 0; i < 120; i++) { const u = rnd(); if (inLake(u) || inCave(u)) continue; const k = 0.7 + rnd(); put(u > 0.75 && u < 0.86 && rnd() < 0.5 ? 'iceBlk' : 'rockS', u, (inChute(u) ? 7.5 : 4.8) + rnd() * 14, rnd() < 0.5 ? -1 : 1, k, rnd() * 6.3, 1.6 * k); }
  for (let i = 0; i < q.plants * 0.8; i++) {
    const u = rnd();
    if (inLake(u) || inCave(u)) continue;
    const p = d.side(u, (inChute(u) ? 6.4 : 4) + rnd() ** 1.7 * 16, rnd() < 0.5 ? -1 : 1);
    if (d.free(p.x, p.z, 0.4, 3.9)) s.add('bushS', p.x, p.y - 0.08, p.z, rnd() * 6.3, 0.8 + rnd() * 0.8, null, { tiny: 110 });
  }

  /* ---------------------------------------------------- 觀眾 */
  d.crowd(0.968, 0.997, 4.9, 1.7, 2);
  d.crowd(0.003, 0.045, 4.9, 1.7, 2);
  d.crowd(0.308, 0.334, 5, 1.8, 1);
  d.crowd(0.5125, 0.5295, 5.4, 1.6, 1);
  d.crowd(0.79, 0.806, 5, 1.6, 1);

  const own = d.tick;
  d.tick = (t, cam) => {
    own?.(t, cam);
    him.userData.tick(t, cam);
    whale.userData.tick(t);
    lift(t);
  };
}
