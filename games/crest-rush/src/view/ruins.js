// 廢墟怪獸街的佈景：霧裡歪掉的公寓、枯樹和烏鴉、窗戶裡貼著的人影、沒有人卻自己在盪的鞦韆、從地裡伸出來的手。
// 路邊的大喪屍平常不動，車子靠近才撲過來；更遠的地方還站著一排，只看得到眼睛。
// 賽道左邊留一條空地給怪物跑（monster.js），所以左邊的房子都離得比較遠。
import * as THREE from 'three';
import { lerp, noise2, smooth } from '../sim/world.js';
import { LAND_SIZE } from '../sim/land.js';
import { canvasTexture } from './kit.js';
import { patchMaterial } from './env.js';
import { hands } from './mummy.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { model, solidMaterial } from './solid.js';

const HALF = LAND_SIZE / 2;
const C = (h) => new THREE.Color(h);
const pick = (rnd, a) => a[(rnd() * a.length) | 0];
const WALL = ['#8c8a94', '#8f7f78', '#7c8a84', '#968c78', '#7d8490', '#867680', '#8e8f88'].map(C);
const LEAFY = ['#ffffff', '#d8d6b8', '#b8bca0', '#e0d2a8'].map(C);
const PETAL = ['#b59ab8', '#d6d2c6', '#8f86b4'].map(C);
const SHIRT = ['#8a4a42', '#4d6a78', '#857446', '#5b6e4c', '#74526f', '#555a80'].map(C);
const TREES = ['#4b5a40', '#5d6044', '#3f5346', '#66603f'].map(C);
const BARK = ['#ffffff', '#d8ccd0', '#b8b4c4'].map(C);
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
      base = mix(base, vec3(0.110, 0.150, 0.090), moss * 0.72);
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
        vec2 wp = vec2((f.x - 0.5) * W / n, f.y * 3.2 - 1.62);
        float who = (1.0 - far) * on * step(r, 0.985) * max(step(length(wp - vec2(0.12, 0.28)), 0.27), step(abs(wp.x - 0.12), 0.38) * step(wp.y, 0.02)); // 站在窗邊的人影
        on *= 1.0 - who;
        diffuseColor.rgb = mix(base, mix(vec3(0.030, 0.030, 0.055), vec3(0.86, 0.80, 0.42), on), win);
        gLit = win * on;
      } else diffuseColor.rgb = mix(base, vec3(0.13, 0.15, 0.10), 0.55);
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
  const glow = (p, r = 14, up = 2.4, c = '#c8dc9a', f = 2.5) => p && d.lamp(p.x + Math.sin(p.yaw) * f, p.y + up, p.z + Math.cos(p.yaw) * f, r, c);
  const alley = (u) => u > 0.752 && u < 0.852;
  const rail = (u) => u > 0.207 && u < 0.36;
  const open = (u) => !alley(u) && !(u > 0.228 && u < 0.344); // 左邊要留給怪物跑的路

  /* ---------------------------------------------------- 地標先佔位置 */
  // 歪歪大樓：站在髮夾彎裡面，斜斜地探到路上面來
  {
    const p = d.side(0.4075, 25, -1);
    s.add('ruLean', p.x, p.y - 0.6, p.z, p.yaw - Math.PI / 2, 1, WALL[4]);
    d.zones.push([p.x, p.z, 13]);
    for (const k of [-9, 9]) d.lamp(p.x + p.tx * k + Math.sin(p.yaw) * 9, p.y + 5, p.z + p.tz * k + Math.cos(p.yaw) * 9, 26, '#8fb0a0');
  }
  // 打瞌睡的鐘樓
  {
    const p = d.side(0.8775, 15, 1);
    s.add('ruClock', p.x, p.y - 0.3, p.z, p.yaw + 0.1, 1.18, null, { rz: 0.07 });
    d.zones.push([p.x, p.z, 8]);
    glow(p, 26, 12, '#d6e6a0', 9);
  }
  // 壓扁的房子，像疊起來的鬆餅
  for (const [u, dd, sd, k, turn] of [[0.0885, 16, 1, 1.05, 0.3], [0.1455, 22, -1, 1.15, 0.9], [0.4745, 15, 1, 1, 0.2], [0.5905, 15, 1, 1.05, -0.4], [0.6945, 15.5, 1, 1, 0.6], [0.9335, 15, 1, 1.1, 0.2]]) put('ruFlat', u, dd, sd, k, turn, 8 * k, { c: pick(rnd, WALL) });
  // 斷掉的鐵軌下面：垮下來的樓板
  for (const [u, dd, sd, k] of [[0.3085, 5.5, 1, 0.62], [0.3098, 6, -1, 0.5], [0.3565, 7.5, 1, 0.62]]) { const p = d.side(u, dd, sd); s.add('ruFlat', p.x, p.y - 0.4, p.z, rnd() * 6, k); d.zones.push([p.x, p.z, 5]); }
  { const p = at(0.3095); s.add('ruFlat', p.x, d.y(p.x, p.z) - 2.3, p.z, 0.4, 0.8); }

  // 公車、電話亭
  for (const [u, dd, sd, turn, k] of [[0.0325, 6.6, 1, 1.35, 1.12], [0.1215, 7, 1, 1.8, 1.1], [0.4985, 7, 1, 1.25, 1.1], [0.7265, 7, 1, 1.75, 1.1], [0.9665, 7, 1, 1.4, 1.1]]) { const p = put('busRu', u, dd, sd, k, turn, 5); glow(p, 12, 2, '#e0dca0', 3); }
  for (const [u, sd] of [[0.0215, 1], [0.0995, 1], [0.392, 1], [0.642, 1], [0.7935, -1], [0.984, 1]]) put('phone', u, 4.9, sd, 1.15, 0, 1.4);

  /* ---------------------------------------------------- 大喪屍：垂著頭站著，車子一靠近就撲過來 */
  const men = (d.zombies = []);
  const zom = (u, dd, sd, k, o = {}) => {
    const p = d.side(wrap(u), dd, sd);
    const y = o.y ?? d.y(p.x, p.z);
    men.push({ x: p.x, y: y - 0.05 * k, z: p.z, yaw: p.yaw + (o.turn ?? 0), k, c: SHIRT[men.length % 6], tilt: (men.length % 2 ? -1 : 1) * (0.22 + 0.2 * rnd()), far: o.far ?? 260, wake: o.wake ?? 50 + 22 * rnd(), reach: o.reach ?? 1 });
    if (o.y === undefined) d.zones.push([p.x, p.z, 1.15 * k + 0.4]);
    if (!o.dim) d.lamp(p.x + Math.sin(p.yaw) * 2 * k, y + 2.4 * k, p.z + Math.cos(p.yaw) * 2 * k, 7 + 3.4 * k, '#b4d08c');
    return p;
  };
  for (const [u, dd, sd, k] of [
    // 左邊的站在怪物跑的那條路外面
    [0.0285, 7.6, 1, 2.3], [0.0455, 8.2, 1, 2.8], [0.0485, 7.2, 1, 1.9], [0.0745, 7.6, 1, 2.2], [0.1175, 16.2, -1, 3.0], [0.1335, 8.8, 1, 3.2], [0.1565, 16.2, -1, 2.7], [0.1745, 7.4, 1, 2.3], [0.1935, 16.2, -1, 2.9],
    [0.366, 8.6, 1, 2.9], [0.3695, 7.2, 1, 2.0], [0.4315, 7.6, 1, 2.4], [0.4395, 16.2, -1, 2.8], [0.4595, 8.6, 1, 2.9], [0.4785, 16.2, -1, 2.7], [0.5045, 16.2, -1, 3.1], [0.5225, 8.2, 1, 2.5], [0.5665, 8.2, 1, 2.8], [0.5705, 7.2, 1, 2.0],
    [0.6195, 16.2, -1, 3.0], [0.7225, 7.6, 1, 2.5], [0.7585, 5.6, -1, 1.7], [0.776, 6.2, 1, 2.0], [0.7985, 5.8, -1, 1.8], [0.8215, 6.4, -1, 2.0], [0.8395, 5.8, 1, 1.8], [0.8975, 8.2, 1, 2.7], [0.9515, 8.8, 1, 3.1], [0.9545, 7.2, 1, 2.1], [0.9885, 7.6, 1, 2.3],
  ]) zom(u, dd, sd, k);
  // 月台上兩個在等不會來的電車
  { const y = at(0.262).y + 0.42; zom(0.2605, 5.2, -1, 0.86, { y, far: 170, reach: 0.3 }); zom(0.2638, 5.4, -1, 0.72, { y, far: 170, reach: 0.3 }); }

  /* ---------------------------------------------------- 沒有人的公園：鞦韆自己在盪、轉盤自己在轉，地裡都是手 */
  const arms = [];
  const arm = (u, dd, sd, k) => {
    const p = d.side(wrap(u), dd, sd);
    if (!d.free(p.x, p.z, 0.9 * k, 3.5)) return;
    const y = d.y(p.x, p.z);
    s.add('burst', p.x, y - 0.03, p.z, rnd() * 6.3, k * 0.95);
    arms.push({ x: p.x, y, z: p.z, k });
    d.zones.push([p.x, p.z, 1.0 * k]);
  };
  const play = new THREE.Group();
  const moving = [];
  {
    const mk = (id, x, y, z, yaw, k) => {
      const m = new THREE.Mesh(model(id, q.level ? 0 : 1).geo, solidMaterial());
      m.position.set(x, y, z);
      m.rotation.set(0, yaw, 0, 'YXZ');
      m.scale.setScalar(k);
      m.castShadow = m.receiveShadow = true;
      play.add(m);
      return m;
    };
    for (const [u, dd, sd, turn, bear] of [[0.6545, 8.5, 1, 0.5, 1], [0.6605, 9, 1, 0.1, 0], [0.682, 8.5, 1, -0.4, 0]]) {
      const p = d.side(u, dd, sd);
      const k = 1.5;
      const y = d.y(p.x, p.z);
      const yaw = p.yaw + turn;
      s.add('swing', p.x, y - 0.1, p.z, yaw, k);
      d.zones.push([p.x, p.z, 4]);
      for (const e of [-1, 1]) {
        const seat = mk('swingSeat', p.x + Math.cos(yaw) * e * 1.05 * k, y - 0.1 + 3.42 * k, p.z - Math.sin(yaw) * e * 1.05 * k, yaw, k);
        if (bear && e > 0) { const t = new THREE.Mesh(model('teddy', 1).geo, solidMaterial()); t.position.set(0, -2.56, -0.02); t.scale.setScalar(0.5); seat.add(t); }
        moving.push((t) => (seat.rotation.x = 0.46 * Math.sin(t * 1.55 + e * 0.7 + p.x)));
      }
      d.lamp(p.x + Math.sin(yaw) * 3, y + 3.4, p.z + Math.cos(yaw) * 3, 15, '#b4d08c');
    }
    for (const [u, dd, sd] of [[0.6715, 9.5, 1], [0.6955, 17, -1]]) {
      const p = d.side(u, dd, sd);
      const m = mk('spinner', p.x, d.y(p.x, p.z) - 0.05, p.z, 0, 1.35);
      d.zones.push([p.x, p.z, 3.4]);
      moving.push((t) => (m.rotation.y = t * 0.9));
      d.lamp(p.x, d.y(p.x, p.z) + 3, p.z, 13, '#b4d08c');
    }
    for (let i = 0; i < 26; i++) arm(lerp(0.636, 0.706, rnd()), 4.6 + rnd() ** 1.4 * 15, rnd() < 0.62 ? 1 : -1, 0.95 + rnd() * 0.75);
    for (let i = 0; i < 30; i++) { const u = rnd(); if (!rail(u)) arm(u, 4.3 + rnd() * 2.6, rnd() < 0.5 ? -1 : 1, 0.85 + rnd() * 0.5); }
    // 一圈喪屍圍著轉盤站著
    for (let i = 0; i < 5; i++) {
      const p = d.side(0.6715, 9.5, 1);
      const a = p.yaw + 1.3 + (i / 4) * 3.7;
      const [x, z] = [p.x + Math.sin(a) * 5.4, p.z + Math.cos(a) * 5.4];
      men.push({ x, y: d.y(x, z) - 0.05, z, yaw: a + Math.PI, k: 1.7 + 0.3 * rnd(), c: SHIRT[i], tilt: (i % 2 ? -1 : 1) * 0.35, far: 240, wake: 46, reach: 0.5 });
      d.zones.push([x, z, 2]);
    }
  }
  const grab = hands(arms, q.level);
  play.add(grab);
  d.extra.push(play);
  const far = play.children.filter((o) => o !== grab);
  d.tick = (t, cam) => { grab.userData.tick(t, cam); for (const f of moving) f(t); if (cam) for (const o of far) o.visible = o.position.distanceToSquared(cam) < 150 * 150; }; // 遠的字牌、鞦韆看不清楚，不用畫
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
    if (i % 3) d.lamp(p.x + Math.sin(p.yaw) * 2, p.y + 3.6, p.z + Math.cos(p.yaw) * 2, 18, '#c2dc98');
    if (i % 4 === 1) s.add('crow', p.x + Math.sin(p.yaw) * 1.1, p.y + (id === 'lampRu' ? 6.1 : 3.5), p.z + Math.cos(p.yaw) * 1.1, p.yaw + (rnd() - 0.5) * 1.6, 1.25, null, { tiny: 140 });
  }
  for (const u of [0.0055, 0.0795, 0.1605, 0.379, 0.487, 0.6075, 0.745, 0.8585, 0.925]) put('sigRu', u, 3.9, rnd() < 0.5 ? -1 : 1, 1.15, rnd() - 0.5, 0.8);
  // 橫過頭頂的電線，掛著舊燈泡
  for (const u of [0.0265, 0.0665, 0.117, 0.18, 0.402, 0.449, 0.512, 0.559, 0.604, 0.706, 0.7665, 0.7835, 0.8, 0.8175, 0.8345, 0.8495, 0.895, 0.943, 0.975]) {
    const a = at(u);
    const w = a.w + 4;
    const p = (t) => { const o = (t - 0.5) * 2 * w; return [a.x - a.tz * o, a.y + 7.9 + 0.7 * (t - 0.5) - 1.3 * (1 - (2 * t - 1) ** 2), a.z + a.tx * o]; };
    for (let i = 0; i < 16; i++) d.wires.push(...p(i / 16), ...p((i + 1) / 16));
    const row = u > 0.5 ? rnd() * 0.3 : 0.15 + rnd() * 0.4;
    for (let i = 0; i < 2 + rnd() * 4; i++) { const [x, y, z] = p(row + i * (0.055 + 0.04 * rnd())); s.add('crow', x, y - 0.02, z, a.yaw + Math.PI + (rnd() - 0.5) * 0.8, 1.35, null, { tiny: 150 }); }
    if (rnd() < 0.4) { for (const t of [0.24, 0.5, 0.76]) { const [x, y, z] = p(t); s.add('bulb', x, y - 0.3, z, a.yaw, 1.5, null, { tiny: 170 }); } d.lamp(a.x, a.y + 3.4, a.z, 15, '#ff6a4a'); }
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
    if (n++ % 3 === 0) d.lamp(p.x + Math.sin(p.yaw) * 6.5, p.y + 2.6, p.z + Math.cos(p.yaw) * 6.5, 13, '#c8cc8a');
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
  const tree = (x, z, k, road = 5, yaw = 0) => {
    if (!d.free(x, z, 1.3, road)) return false;
    if (rnd() < 0.86) s.add(rnd() < 0.5 ? 'deadA' : 'deadB', x, d.y(x, z) - 0.25, z, yaw + (rnd() - 0.5) * 0.9, k * 0.82, pick(rnd, BARK), { rz: (rnd() - 0.5) * 0.2 });
    else s.add(pick(rnd, ['oak1', 'oak2', 'oak3']), x, d.y(x, z) - 0.25, z, rnd() * 6.3, k * 0.9, pick(rnd, TREES));
    d.zones.push([x, z, 1.6]);
    return true;
  };
  for (let i = 0; i < 190; i++) { const sd = rnd() < 0.5 ? -1 : 1; const u = rnd(); const p = d.side(u, (sd < 0 && open(u) ? 14 : 5.6) + rnd() ** 1.5 * 24, sd); tree(p.x, p.z, 1.5 + rnd() * 1.1, sd < 0 && open(u) ? 13 : 5, p.yaw); }
  for (let i = 0; i < 150; i++) {
    const sd = rnd() < 0.6 ? 1 : -1;
    const u = rnd();
    const dd = (sd < 0 && !alley(u) ? 14.5 : 4.6) + rnd() * 9;
    const k = 0.75 + rnd() * 0.9;
    put(pick(rnd, ['rubA', 'rubB', 'rubA', 'tyres', 'slabUp']), u, dd, sd, k, rnd() * 6.3, 2 * k, { c: pick(rnd, WALL) });
  }
  // 霧裡面站著的：離路遠一點，不會動，只看得到輪廓和眼睛
  for (let i = 0; i < 120; i++) {
    const u = rnd();
    const sd = rnd() < 0.5 ? -1 : 1;
    const p = d.side(u, (sd < 0 && !alley(u) ? 15 : 12) + rnd() ** 1.2 * 34, sd);
    const k = 1.5 + rnd() * 1.2;
    if (!d.free(p.x, p.z, k, 10)) continue;
    s.add('zomStand', p.x, p.y - 0.1, p.z, p.yaw + (rnd() - 0.5) * 0.7, k, pick(rnd, SHIRT), { tiny: 210, rz: (rnd() - 0.5) * 0.14 });
    d.zones.push([p.x, p.z, k]);
  }
  // 一般路邊：高草、野花、蕨、會發光的小蘑菇
  for (let i = 0; i < q.plants * 2.6; i++) {
    const p = d.side(rnd(), 3.9 + rnd() ** 1.7 * 15, rnd() < 0.5 ? -1 : 1);
    if (!d.free(p.x, p.z, 0, 3.7)) continue;
    const k = rnd();
    if (k < 0.62) s.add('reed', p.x, p.y - 0.05, p.z, rnd() * 6.3, 0.7 + rnd() * 0.7, pick(rnd, LEAFY), { tiny: 70 });
    else if (k < 0.71) s.add('wild', p.x, p.y - 0.05, p.z, rnd() * 6.3, 0.85 + rnd() * 0.5, pick(rnd, PETAL), { tiny: 75 });
    else if (k < 0.9) s.add('bush', p.x, p.y - 0.15, p.z, rnd() * 6.3, 0.6 + rnd() * 0.7, pick(rnd, TREES), { tiny: 130 });
    else { s.add('glowcap', p.x, p.y - 0.05, p.z, rnd() * 6.3, 0.9 + rnd() * 1.1, null, { tiny: 130 }); if (rnd() < 0.4) d.lamp(p.x, p.y + 1, p.z, 8, '#4fe0c4'); }
  }

  /* ---------------------------------------------------- 加油團：躲在右邊的人行道上 */
  d.crowd(0.9805, 0.9972, 5.1, 1.7, 1, 1);
  d.crowd(0.0035, 0.0115, 5.1, 1.7, 2, 1);

  /* ---------------------------------------------------- 寫在路上和牆板上的字 */
  const had = d.extra.length;
  d.signs = words(d, at);
  far.push(...d.extra.slice(had));
}

const ROAD = [[0.0165, '快跑'], [0.1275, '別回頭'], [0.3835, '快跑'], [0.5335, '牠來了'], [0.6475, '別停'], [0.8655, '牠來了']];
const BOARD = [[0.0375, 1, '不要停車'], [0.0925, 1, '快回家'], [0.1645, 1, '牠聞得到你'], [0.3775, 1, '牠肚子餓了'], [0.4925, 1, '別看窗戶'], [0.5495, 1, '牠在後面'], [0.6385, 1, '鞦韆有人'], [0.7285, 1, '噓'], [0.8125, 1, '不要出聲'], [0.9265, 1, '只剩你了']];
/** 手寫的字：油漆往下滴 */
function words(d, at) {
  const list = [];
  const paint = (g, w, h, str, font, size, color, seed) => {
    g.font = `900 ${size}px ${font}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    const gap = Math.min(size * 1.02, (w * 0.86) / str.length);
    [...str].forEach((c, i) => {
      g.save();
      g.translate(w / 2 + (i - (str.length - 1) / 2) * gap, h * 0.46 + Math.sin(i * 2.3 + seed) * size * 0.06);
      g.rotate(Math.sin(i * 3.1 + seed) * 0.09);
      g.fillText(c, 0, 0);
      for (let k = 0; k < 3; k++) { // 滴下來的漆
        const x = Math.sin(k * 2.7 + i + seed) * size * 0.34;
        const l = size * (0.34 + 0.3 * Math.abs(Math.sin(k * 5.1 + i * 2 + seed)));
        g.beginPath();
        g.roundRect(x - size * 0.022, size * 0.2, size * 0.044, l, size * 0.022);
        g.fill();
      }
      g.restore();
    });
  };
  ROAD.forEach(([u, str], i) => {
    const p = at(u);
    const q = at(u + 4 / d.L);
    const tex = canvasTexture(512, 512, () => {});
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 11).rotateX(-Math.PI / 2), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    m.position.set(p.x, p.y + 0.035, p.z);
    m.rotation.set(-Math.atan2(q.y - p.y, 4), p.yaw + Math.PI, 0, 'YXZ');
    m.rotation.x *= -1;
    m.renderOrder = 1;
    m.receiveShadow = true;
    d.extra.push(m);
    list.push([tex, (g, w, h, f) => {
      g.clearRect(0, 0, w, h);
      paint(g, w, h, str, f, str.length > 2 ? 168 : 230, '#c8b9a4', i);
      g.globalCompositeOperation = 'destination-out'; // 被輪胎磨掉的地方
      for (let k = 0; k < 420; k++) { const r = 2 + 9 * Math.abs(Math.sin(k * 1.37)) ** 4; g.globalAlpha = 0.5; g.beginPath(); g.arc((Math.sin(k * 12.9) * 0.5 + 0.5) * w, (Math.sin(k * 78.2) * 0.5 + 0.5) * h, r, 0, 6.3); g.fill(); }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }]);
  });
  const post = new THREE.BoxGeometry(0.16, 3.2, 0.16);
  BOARD.forEach(([u, sd, str], i) => {
    const p = d.side(u, 4.7, sd);
    const w = 1.1 + str.length * 0.62;
    const tex = canvasTexture(512, Math.round((512 * 1.5) / w), () => {});
    const wood = patchMaterial(new THREE.MeshStandardMaterial({ color: '#4a3b38', roughness: 0.95 }));
    const g = new THREE.Group();
    const tilt = Math.sin(i * 2.7) * 0.14;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.5), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.16 })));
    face.position.set(0, 2.35, 0.175);
    face.rotation.z = tilt;
    const back = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(w, 1.5, 0.1).rotateZ(tilt).translate(0, 2.35, 0.12), post.clone().translate(0, 1.5, 0)]), wood); // 板子和柱子一起畫
    g.add(face, back);
    g.position.set(p.x, p.y - 0.1, p.z);
    g.rotation.y = p.yaw + sd * 0.85; // 斜斜地朝著開過來的車
    for (const m of g.children) m.castShadow = m.receiveShadow = true;
    d.extra.push(g);
    d.zones.push([p.x, p.z, 1.6]);
    list.push([tex, (c, W, H, f) => {
      c.fillStyle = '#6b5a50';
      c.fillRect(0, 0, W, H);
      for (let k = 0; k < 5; k++) { c.fillStyle = k % 2 ? 'rgba(30,18,20,.28)' : 'rgba(150,130,110,.16)'; c.fillRect(0, (k * H) / 5, W, H / 5 - 3); }
      paint(c, W, H, str, f, Math.min(H * 0.62, (W * 0.84) / str.length), '#e6d9c0', i);
    }]);
  });
  return { draw(font) { for (const [tex, f] of list) { const c = tex.image; f(c.getContext('2d'), c.width, c.height, font); tex.needsUpdate = true; } } };
}
