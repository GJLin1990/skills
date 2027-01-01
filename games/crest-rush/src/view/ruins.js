// 廢墟怪獸街的佈景：歪掉的公寓、爬滿藤蔓的天橋、長滿野花的鐵軌、靠在彎道上的大樓、打瞌睡的鐘樓，還有路邊的大喪屍。
// 賽道左邊留一條空地給怪物跑（monster.js），所以左邊的房子都離得比較遠。
import * as THREE from 'three';
import { lerp, noise2, smooth } from '../sim/world.js';
import { LAND_SIZE } from '../sim/land.js';
import { patchMaterial } from './env.js';

const HALF = LAND_SIZE / 2;
const C = (h) => new THREE.Color(h);
const pick = (rnd, a) => a[(rnd() * a.length) | 0];
const WALL = ['#c9c2d6', '#d8b8a8', '#a9c4bb', '#dccba6', '#b0b9cf', '#c8a9b4', '#cfd0c8'].map(C);
const LEAFY = ['#ffffff', '#dff0c0', '#cfe6c8', '#f0ecb8'].map(C);
const PETAL = ['#ff9cc4', '#ffffff', '#b9a2ff', '#ffd45e', '#ff8f7a', '#8fd0ff'].map(C);
const SHIRT = ['#ff8f6b', '#6fc2d8', '#ffd05e', '#a8d67a', '#e69ad0', '#8fa2f0'].map(C);
const TREES = ['#6f9e4c', '#88ab4e', '#5b8f58', '#a0b35a'].map(C);
const BOX = { ruA: [8.3, 15.6, 8.9], ruB: [7.1, 12.4, 8.9], ruC: [9.9, 18.8, 9.4], ruD: [9.3, 9.6, 7.9], ruTall: [11, 37, 11] };

/** 遠處的廢棄大樓：樓頂缺一塊，窗戶大多黑黑的，有幾面牆不見了，偶爾一盞一直亮著的暖燈 */
function ruinFacades() {
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: 'facadeR',
    vertPars: 'attribute vec3 aP, aD; varying vec3 vP; flat varying vec3 vNl, vD; flat varying float vSeed;',
    vert: 'vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vP = aP * sc; vD = aD * sc; vNl = normal; vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071);',
    fragPars: 'varying vec3 vP; flat varying vec3 vNl, vD; flat varying float vSeed; float gLit; float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    color: /* glsl */ `{
      gLit = 0.0;
      vec2 q = vec2(abs(vNl.x) > 0.5 ? vP.z : vP.x, vP.y);
      float stain = texture2D(uNoise, vec2(q.x * 0.11 + vSeed, q.y * 0.012)).b, big = texture2D(uNoise, q * 0.021 + vSeed * 3.0).r;
      vec3 base = diffuseColor.rgb * (0.50 + 0.34 * stain + 0.34 * big);
      float moss = smoothstep(0.50, 0.74, big * 0.72 + 0.42 * smoothstep(9.0, 0.0, vP.y) + 0.18 * smoothstep(vD.y - 5.0, vD.y, vP.y));
      base = mix(base, vec3(0.17, 0.27, 0.085), moss * 0.72);
      if (abs(vNl.y) < 0.5) {
        float W = abs(vNl.x) > 0.5 ? vD.z : vD.x, n = max(2.0, floor(W / 2.6 + 0.5));
        vec2 g = vec2((q.x / W + 0.5) * n, vP.y / 3.2), f = fract(g), id = floor(g) + floor(vSeed * 57.0) + floor(vNl.x * 3.0 + vNl.z + 0.5);
        float r = hash2(id);
        float hole = step(r, 0.13), win = step(0.16, f.x) * step(f.x, 0.84) * step(0.28, f.y) * step(f.y, 0.80);
        win = max(win, hole * step(0.08, f.y)) * step(floor(g.y) * 3.2 + 3.2, vD.y - 0.2);
        float on = step(0.955, r);
        vec2 pw = fwidth(g); float far = smoothstep(0.30, 0.95, max(pw.x, pw.y));
        win = mix(win, 0.42, far); on = mix(on, 0.05, far);
        base *= 0.86 + 0.14 * step(0.06, f.y);
        diffuseColor.rgb = mix(base, mix(vec3(0.045, 0.045, 0.085), vec3(1.0, 0.74, 0.38), on), win);
        gLit = win * on;
      } else diffuseColor.rgb = mix(base, vec3(0.20, 0.31, 0.10), 0.55);
    }`,
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * gLit * (0.15 + 0.5 * uNight);',
  });
  const cache = {};
  return {
    mat,
    geo([w, h, d]) {
      return (cache[[w, h, d]] ??= (() => {
        // 三塊高低不同的箱子拼成缺角的樓頂
        const pos = [], nor = [], ap = [], ad = [];
        for (const [x, z, bw, bd, k] of [[-0.17, 0, 0.66, 1, 1], [0.33, 0.2, 0.34, 0.6, 0.84], [0.33, -0.3, 0.34, 0.4, 0.68]]) {
          const g = new THREE.BoxGeometry(w * bw, h * k, d * bd).translate(w * x, (h * k) / 2, d * z).toNonIndexed();
          const p = g.attributes.position.array;
          pos.push(...p);
          nor.push(...g.attributes.normal.array);
          ap.push(...p);
          for (let i = 0; i < p.length; i += 3) ad.push(w, h * k, d);
        }
        const g = new THREE.BufferGeometry();
        for (const [k, v] of [['position', pos], ['normal', nor], ['aP', ap], ['aD', ad]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
        return g;
      })());
    },
  };
}

export function ruins(d) {
  const { rnd, s, track, L, q } = d;
  d.facade = ruinFacades();
  const at = (u, off = 0) => track.at((((u % 1) + 1) % 1) * L, off, {});
  const wrap = (u) => ((u % 1) + 1) % 1;
  /** 擺一件東西並佔住位置 */
  const put = (id, u, dd, sd, k = 1, turn = 0, r = 0, o = {}) => {
    const p = d.side(wrap(u), dd, sd);
    if (r && !d.free(p.x, p.z, r * 0.62, 3.2)) return null;
    s.add(id, p.x, p.y - 0.12 + (o.up ?? 0), p.z, p.yaw + turn, k, o.c ?? null, o);
    if (r) d.zones.push([p.x, p.z, r]);
    return p;
  };
  const glow = (p, r = 14, up = 2.4, c = '#ffc27a', f = 2.5) => p && d.lamp(p.x + Math.sin(p.yaw) * f, p.y + up, p.z + Math.cos(p.yaw) * f, r, c);
  const alley = (u) => u > 0.752 && u < 0.852;
  const rail = (u) => u > 0.207 && u < 0.36;

  /* ---------------------------------------------------- 地標先佔位置 */
  // 歪歪大樓：站在髮夾彎裡面，斜斜地探到路上面來
  {
    const p = d.side(0.4075, 25, -1);
    s.add('ruLean', p.x, p.y - 0.6, p.z, p.yaw - Math.PI / 2, 1, WALL[4]);
    d.zones.push([p.x, p.z, 13]);
    for (const k of [-9, 9]) d.lamp(p.x + p.tx * k + Math.sin(p.yaw) * 9, p.y + 5, p.z + p.tz * k + Math.cos(p.yaw) * 9, 26, '#9fb4ff');
  }
  // 打瞌睡的鐘樓
  {
    const p = d.side(0.8775, 15, 1);
    s.add('ruClock', p.x, p.y - 0.3, p.z, p.yaw + 0.1, 1.18, null, { rz: 0.07 });
    d.zones.push([p.x, p.z, 8]);
    glow(p, 26, 12, '#ffd9a0', 9);
    glow(p, 20, 4, '#ffc27a', 7);
  }
  // 壓扁的房子，像疊起來的鬆餅
  for (const [u, dd, sd, k, turn] of [[0.0885, 16, 1, 1.05, 0.3], [0.1455, 22, -1, 1.15, 0.9], [0.4745, 15, 1, 1, 0.2], [0.5905, 15, 1, 1.05, -0.4], [0.6945, 15.5, 1, 1, 0.6], [0.9335, 15, 1, 1.1, 0.2]]) put('ruFlat', u, dd, sd, k, turn, 8 * k, { c: pick(rnd, WALL) });
  // 斷掉的鐵軌下面：垮下來的樓板
  for (const [u, dd, sd, k] of [[0.3085, 5.5, 1, 0.62], [0.3098, 6, -1, 0.5], [0.3565, 7.5, 1, 0.62]]) { const p = d.side(u, dd, sd); s.add('ruFlat', p.x, p.y - 0.4, p.z, rnd() * 6, k); d.zones.push([p.x, p.z, 5]); }
  { const p = at(0.3095); s.add('ruFlat', p.x, d.y(p.x, p.z) - 2.3, p.z, 0.4, 0.8); }

  // 公車、電話亭
  for (const [u, dd, sd, turn, k] of [[0.0325, 6.6, 1, 1.35, 1.12], [0.1215, 7, 1, 1.8, 1.1], [0.4985, 7, 1, 1.25, 1.1], [0.7265, 7, 1, 1.75, 1.1], [0.9665, 7, 1, 1.4, 1.1]]) { const p = put('busRu', u, dd, sd, k, turn, 5); glow(p, 12, 2, '#ffe0a0', 3); }
  for (const [u, sd] of [[0.0215, 1], [0.0995, 1], [0.392, 1], [0.642, 1], [0.7935, -1], [0.984, 1]]) put('phone', u, 4.9, sd, 1.15, 0, 1.4);

  /* ---------------------------------------------------- 大喪屍：歪著頭傻笑，車子靠近就舉手打招呼 */
  const men = (d.zombies = []);
  const zom = (u, dd, sd, k, o = {}) => {
    const p = d.side(u, dd, sd);
    const y = o.y ?? d.y(p.x, p.z);
    men.push({ x: p.x, y: y - 0.05 * k, z: p.z, yaw: p.yaw + (o.turn ?? 0.35 * sd), k, c: SHIRT[men.length % 6], tilt: (men.length % 2 ? -1 : 1) * (0.2 + 0.16 * rnd()), far: o.far ?? 300, hop: o.hop });
    if (o.y === undefined) d.zones.push([p.x, p.z, 1.15 * k + 0.4]);
    d.lamp(p.x + Math.sin(p.yaw) * 2 * k, y + 2.4 * k, p.z + Math.cos(p.yaw) * 2 * k, 8 + 4.5 * k, '#ffd3a0');
    return p;
  };
  zom(0.0135, 7.4, 1, 2.3);
  zom(0.0455, 8, 1, 2.7);
  zom(0.0745, 7.6, 1, 2.2);
  zom(0.1335, 8.6, 1, 3.1);
  zom(0.1745, 7.4, 1, 2.3);
  zom(0.366, 8.4, 1, 2.9);
  zom(0.4315, 7.6, 1, 2.4);
  zom(0.4595, 8.6, 1, 2.8);
  zom(0.5225, 8.2, 1, 2.5);
  zom(0.5665, 8, 1, 2.7);
  zom(0.776, 6.2, 1, 1.9);
  zom(0.8215, 6.4, -1, 1.9);
  zom(0.8975, 8, 1, 2.6);
  zom(0.9515, 8.6, 1, 2.9);
  zom(0.9885, 7.4, 1, 2.3);
  // 月台上兩個在等不會來的電車
  { const y = at(0.262).y + 0.42; zom(0.2605, 5.2, -1, 0.86, { y, far: 170 }); zom(0.2638, 5.4, -1, 0.72, { y, far: 170 }); }
  // 野花廣場：三個手拉手跳舞
  {
    const p = d.side(0.6655, 17, 1);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283 + 0.4;
      const [x, z] = [p.x + Math.cos(a) * 3.9, p.z + Math.sin(a) * 3.9];
      men.push({ x, y: d.y(x, z) - 0.05, z, yaw: p.yaw + (rnd() - 0.5) * 0.7, k: 1.9, c: SHIRT[(i * 2 + 1) % 6], tilt: (i - 1) * 0.3, far: 260, hop: true });
      d.lamp(x, p.y + 4, z, 15, '#ffd3a0');
    }
    d.zones.push([p.x, p.z, 8]);
  }
  // 抱不動的大玩具熊
  for (const [u, dd, sd, k, turn] of [[0.0605, 6, 1, 1.5, 0.3], [0.1875, 6.2, 1, 1.8, -0.2], [0.4165, 6, 1, 1.5, 0.3], [0.6525, 6.4, 1, 1.7, 0.3], [0.7875, 5, 1, 1.3, 0.3], [0.9095, 6, 1, 1.6, -0.3]]) put('teddy', u, dd, sd, k, turn, 1.5 * k);

  /* ---------------------------------------------------- 路燈：歪的、彎腰的，還亮著 */
  for (let i = 0; i < L / 30; i++) {
    const u = (i + 0.35) / (L / 30);
    if (d.land.deck[track.idx(Math.round((u * L) / track.step))] > 0.05 || rail(u)) continue;
    const sd = i % 2 ? 1 : -1;
    const p = d.side(u, 3.3, sd);
    if (!d.zones.every(([a, b, c]) => (a - p.x) ** 2 + (b - p.z) ** 2 > (c + 0.4) ** 2)) continue;
    const id = i % 5 === 3 ? 'lampRu2' : 'lampRu';
    s.add(id, p.x, p.y - 0.12, p.z, p.yaw - Math.PI / 2 + (rnd() - 0.5) * 0.3, 1.05, null, { rz: (rnd() - 0.5) * 0.22, rx: (rnd() - 0.5) * 0.12 });
    d.zones.push([p.x, p.z, 0.5]);
    d.lamp(p.x + Math.sin(p.yaw) * 2, p.y + 3.6, p.z + Math.cos(p.yaw) * 2, 20, i % 5 === 3 ? '#ffb870' : '#ffcf8c');
  }
  for (const u of [0.0055, 0.0795, 0.1605, 0.379, 0.487, 0.6075, 0.745, 0.8585, 0.925]) put('sigRu', u, 3.9, rnd() < 0.5 ? -1 : 1, 1.15, rnd() - 0.5, 0.8);
  // 橫過頭頂的電線，掛著舊燈泡
  for (const u of [0.0265, 0.0665, 0.117, 0.18, 0.402, 0.449, 0.512, 0.559, 0.604, 0.706, 0.7665, 0.7835, 0.8, 0.8175, 0.8345, 0.8495, 0.895, 0.943, 0.975]) {
    const a = at(u);
    const w = a.w + 4;
    const p = (t) => { const o = (t - 0.5) * 2 * w; return [a.x - a.tz * o, a.y + 7.9 + 0.7 * (t - 0.5) - 1.3 * (1 - (2 * t - 1) ** 2), a.z + a.tx * o]; };
    for (let i = 0; i < 16; i++) d.wires.push(...p(i / 16), ...p((i + 1) / 16));
    for (let i = 0; i < 9; i++) { const [x, y, z] = p((i + 0.5) / 9); s.add('bulb', x, y - 0.3, z, a.yaw, 1.2, null, { tiny: 170 }); }
    d.lamp(a.x, a.y + 3.4, a.z, 16, '#ffcd86');
  }

  /* ---------------------------------------------------- 街屋：右邊貼著路，左邊退一點讓怪物跑 */
  const homes = ['ruA', 'ruB', 'ruC', 'ruD'];
  let n = 0;
  const home = (u, dd, sd, lean = 0.05) => {
    const id = homes[(n * 7 + (sd > 0 ? 1 : 2)) % 4];
    const p = d.side(wrap(u), dd, sd);
    const r = id === 'ruC' ? 5.9 : 5.2;
    if (!d.free(p.x, p.z, r, sd > 0 || alley(u) ? 4.6 : 10.5)) return false;
    const k = 0.98 + rnd() * 0.16;
    s.add(id, p.x, p.y - 0.35, p.z, p.yaw + (rnd() - 0.5) * 0.14, k, pick(rnd, WALL), { box: BOX[id], rx: (rnd() - 0.5) * lean * 2, rz: (rnd() - 0.5) * lean * 2 });
    d.zones.push([p.x, p.z, r]);
    if (n++ % 3 === 0) d.lamp(p.x + Math.sin(p.yaw) * 6.5, p.y + 2.6, p.z + Math.cos(p.yaw) * 6.5, 14, '#ffbf78');
    return true;
  };
  for (const sd of [1, -1])
    for (let m = 6; m < L - 4; m += 3.2) {
      const u = m / L;
      if (rail(u) || (u > 0.634 && u < 0.702)) continue;
      const near = alley(u) ? 10 : sd > 0 ? 11.8 : 19;
      if (home(u, near + rnd() * 1.2, sd, alley(u) ? 0.03 : 0.055)) m += 7.5;
    }

  /* ---------------------------------------------------- 後面一整片城市，越遠越高 */
  const step = [34, 29, 26][q.level];
  for (let z = -HALF + 12; z < HALF - 10; z += step)
    for (let x = -HALF + 12; x < HALF - 10; x += step) {
      const [px, pz] = [x + (rnd() - 0.5) * step * 0.5, z + (rnd() - 0.5) * step * 0.5];
      const o = d.land.road(px, pz, d.o);
      const e = o.dist - o.w;
      const yaw = Math.round(rnd() * 4) * (Math.PI / 2) + 0.35 * noise2(px * 0.01, pz * 0.01);
      const tall = e > 52 && rnd() < smooth(50, 110, e) * 0.62;
      const id = tall ? 'ruTall' : pick(rnd, homes);
      const r = tall ? 7.6 : 6;
      if (e < 24 || rnd() > 0.8 || !d.free(px, pz, r, 20)) continue;
      const k = tall ? 0.85 + rnd() * 0.75 : 1 + rnd() * 0.35;
      s.add(id, px, d.y(px, pz) - 0.6, pz, yaw, k, pick(rnd, WALL), { box: BOX[id], rx: (rnd() - 0.5) * 0.16, rz: (rnd() - 0.5) * 0.16 });
      d.zones.push([px, pz, r * k]);
    }

  /* ---------------------------------------------------- 樹從柏油裡長出來、灌木、瓦礫 */
  const tree = (x, z, k, road = 5) => {
    if (!d.free(x, z, 1.3, road)) return false;
    s.add(pick(rnd, ['oak1', 'oak2', 'oak3']), x, d.y(x, z) - 0.25, z, rnd() * 6.3, k, pick(rnd, TREES));
    d.zones.push([x, z, 1.6]);
    return true;
  };
  for (let i = 0; i < 190; i++) { const sd = rnd() < 0.5 ? -1 : 1; const u = rnd(); const p = d.side(u, (sd < 0 && !alley(u) && !rail(u) ? 14 : 5.6) + rnd() ** 1.5 * 24, sd); tree(p.x, p.z, 1.5 + rnd() * 1.1, sd < 0 && !alley(u) && !rail(u) ? 13 : 5); }
  for (let i = 0; i < 150; i++) {
    const sd = rnd() < 0.6 ? 1 : -1;
    const u = rnd();
    const dd = (sd < 0 && !alley(u) ? 14.5 : 4.6) + rnd() * 9;
    const k = 0.75 + rnd() * 0.9;
    put(pick(rnd, ['rubA', 'rubB', 'rubA', 'tyres', 'slabUp']), u, dd, sd, k, rnd() * 6.3, 2 * k, { c: pick(rnd, WALL) });
  }
  // 野花廣場：整片花海
  for (let i = 0; i < q.plants * 0.9; i++) {
    const u = lerp(0.632, 0.705, rnd());
    const sd = rnd() < 0.5 ? -1 : 1;
    const p = d.side(u, 3.9 + rnd() ** 1.3 * 24, sd);
    if (!d.free(p.x, p.z, 0, 3.6)) continue;
    s.add('wild', p.x, p.y - 0.05, p.z, rnd() * 6.3, 0.95 + rnd() * 0.75, PETAL[((noise2(p.x * 0.05, p.z * 0.05) * 9 + rnd() * 1.6) | 0) % 6] ?? PETAL[0], { tiny: 110 });
  }
  // 一般路邊：高草、野花、蕨、會發光的小蘑菇
  for (let i = 0; i < q.plants * 2.6; i++) {
    const p = d.side(rnd(), 3.9 + rnd() ** 1.7 * 15, rnd() < 0.5 ? -1 : 1);
    if (!d.free(p.x, p.z, 0, 3.7)) continue;
    const k = rnd();
    if (k < 0.42) s.add('reed', p.x, p.y - 0.05, p.z, rnd() * 6.3, 0.7 + rnd() * 0.7, pick(rnd, LEAFY), { tiny: 70 });
    else if (k < 0.7) s.add('wild', p.x, p.y - 0.05, p.z, rnd() * 6.3, 0.85 + rnd() * 0.5, pick(rnd, PETAL), { tiny: 75 });
    else if (k < 0.9) s.add('bush', p.x, p.y - 0.15, p.z, rnd() * 6.3, 0.6 + rnd() * 0.7, pick(rnd, TREES), { tiny: 130 });
    else { s.add('glowcap', p.x, p.y - 0.05, p.z, rnd() * 6.3, 0.9 + rnd() * 1.1, null, { tiny: 130 }); if (rnd() < 0.4) d.lamp(p.x, p.y + 1, p.z, 8, '#4fe0c4'); }
  }

  /* ---------------------------------------------------- 加油團：躲在右邊的人行道上 */
  d.crowd(0.9805, 0.9972, 5.1, 1.7, 1, 1);
  d.crowd(0.0035, 0.0115, 5.1, 1.7, 2, 1);
  d.crowd(0.6365, 0.6475, 5.2, 1.6, 2, 1);
}
