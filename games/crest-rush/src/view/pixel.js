// 像素大冒險的佈景：方塊草原（浮在天上的小島、像素雲、小房子）、火山迷宮（會探頭的小火苗）、
// 魔王城堡（城門是一張大臉，大廳盡頭坐著在打電動的大魔王），破關後從城頂飛回草原。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../sim/world.js';
import { LAND_SIZE } from '../sim/land.js';
import { field } from './blockland.js';
import { canvasTexture, mat4 } from './kit.js';
import { U, patchMaterial } from './env.js';
import { model, solidMaterial } from './solid.js';
import { traps } from './traps.js';
import { voxels } from './voxel.js';

const HALF = LAND_SIZE / 2;
const Cc = (h) => new THREE.Color(h);
const pick = (rnd, a) => a[(rnd() * a.length) | 0];
const LEAF = ['#55c04a', '#3fae58', '#86cf48', '#49b87a', '#6cc850'].map(Cc);
const LEAF2 = ['#ff9ab8', '#ffc05a', '#55c04a', '#86cf48', '#3fae58'].map(Cc);
const PETAL = ['#ff7a9a', '#ffd24a', '#ffffff', '#b48cff', '#ff9a5a'].map(Cc);
const GEM = ['#ff6a7a', '#ffae3a', '#ff7ad0', '#b884ff'].map(Cc);
const FLAG = ['#ff6f7f', '#5aa2f0', '#ffb84a', '#8fce5a'].map(Cc);

/** 像素字：小小地寫、沒有灰邊，再放大貼上去 */
export function pixelText(g, text, x, y, h, color, font = 'sans-serif', rows = 22) {
  const c = document.createElement('canvas');
  const q = c.getContext('2d', { willReadFrequently: true });
  const F = `900 ${rows}px ${font}`;
  q.font = F;
  c.width = Math.ceil(q.measureText(text).width) + 4;
  c.height = rows + 6;
  q.font = F;
  q.textBaseline = 'middle';
  q.fillStyle = '#fff';
  q.fillText(text, 2, c.height / 2 + 1);
  const d = q.getImageData(0, 0, c.width, c.height);
  const k = new THREE.Color(color).getHex(THREE.SRGBColorSpace);
  for (let i = 0; i < d.data.length; i += 4) { const on = d.data[i + 3] > 118; d.data[i] = k >> 16; d.data[i + 1] = (k >> 8) & 255; d.data[i + 2] = k & 255; d.data[i + 3] = on ? 255 : 0; }
  q.putImageData(d, 0, 0);
  g.imageSmoothingEnabled = false;
  const w = (h * c.width) / c.height;
  g.drawImage(c, x - w / 2, y - h / 2, w, h);
  return w;
}

export function pixel(d) {
  voxels();
  const { rnd, s, track, L, map, sim, q } = d;
  const F = (d.field = field(sim));
  const B = map.hall;
  const V = map.volcano;
  const wrap = (u) => ((u % 1) + 1) % 1;
  const at = (u, off = 0) => track.at(wrap(u) * L, off, {});
  /** 方塊地形的高度：取腳底下那一格 */
  const gy = (x, z) => F.at(x, z);
  const green = (x, z) => F.kind(x, z) === 0;
  const put = (id, x, z, yaw, k = 1, c = null, o = {}) => s.add(id, x, gy(x, z) - (o.sink ?? 0.02), z, yaw, k, c, o);
  const side = (id, u, dd, sd, k = 1, turn = 0, r = 0, o = {}) => {
    const p = d.side(wrap(u), dd, sd);
    if (r && !d.free(p.x, p.z, r * 0.6, 3.2)) return null;
    put(id, p.x, p.z, p.yaw + turn, k, o.c ?? null, o);
    if (r) d.zones.push([p.x, p.z, r]);
    return p;
  };
  const turn90 = () => (Math.floor(rnd() * 4) * Math.PI) / 2; // 方塊的世界，東西都轉直角

  /* ---------------------------------------------------- 起點的小村子 */
  const ROOFS = ['pxHousea', 'pxHouseb', 'pxHousec'];
  let n = 0;
  for (const [u, sd, dd] of [[0.012, 1, 15], [0.03, -1, 16], [0.049, 1, 17], [0.068, -1, 15], [0.982, -1, 17], [0.966, 1, 17]]) side(ROOFS[n++ % 3], u, dd, sd, 1.05, 0, 7);
  for (let i = 0; i < 9; i++) { const u = -0.022 + i * 0.011; for (const sd of [-1, 1]) side('pxFlag', u, 5.4, sd, 0.95, sd > 0 ? -Math.PI / 2 : Math.PI / 2, 1, { c: FLAG[(i + (sd > 0 ? 2 : 0)) % 4], tiny: 220 }); }
  d.crowd(-0.012, 0.03, 5.6, 2.1, 2);
  d.crowd(0.735, 0.757, 5.6, 2.3, 2);
  for (const [u, sd] of [[0.085, -1], [0.135, -1], [0.183, 1], [0.232, -1], [0.275, 1], [0.79, 1], [0.86, -1], [0.915, 1]]) side('pxSign', u, 4.9, sd, 1.15, 0, 1.2, { tiny: 150 });

  /* ---------------------------------------------------- 草原：樹、草叢、花、石頭 */
  const grassU = () => { const r = rnd() * 0.555; return r < 0.275 ? r : r + 0.445; };
  for (let i = 0; i < 620; i++) {
    const u = grassU();
    const dd = 7 + rnd() ** 1.5 * 46;
    const p = d.side(u, dd, rnd() < 0.5 ? -1 : 1);
    if (!green(p.x, p.z) || !d.free(p.x, p.z, 2.2, 5.5)) continue;
    const k = 0.72 + rnd() * 0.5;
    put(rnd() < 0.62 ? 'pxTree' : 'pxTree2', p.x, p.z, turn90(), k, pick(rnd, u > 0.72 && u < 0.9 ? LEAF2 : LEAF));
    d.zones.push([p.x, p.z, 2.6 * k]);
  }
  for (let i = 0; i < 420; i++) {
    const p = d.side(grassU(), 4.6 + rnd() * 9, rnd() < 0.5 ? -1 : 1);
    if (!green(p.x, p.z) || !d.free(p.x, p.z, 0.5, 4.2)) continue;
    const r = rnd();
    if (r < 0.66) put('pxFlower', p.x, p.z, turn90(), 1 + rnd() * 0.5, pick(rnd, PETAL), { tiny: 70 });
    else if (r < 0.9) put('pxBush', p.x, p.z, turn90(), 0.8 + rnd() * 0.5, pick(rnd, LEAF), { tiny: 170 });
    else put('pxRock', p.x, p.z, turn90(), 0.6 + rnd() * 0.5, null, { tiny: 150 });
  }
  /* ---------------------------------------------------- 天上：浮島、像素雲 */
  for (const [x, y, z, k, c] of [[152, 40, 24, 1.15, '#6fd05a'], [30, 46, 120, 1.5, '#ff9ab8'], [-20, 52, -20, 1.2, '#86cf48'], [-150, 44, 64, 1.35, '#ffc05a'], [250, 50, 60, 1.3, '#49b87a'], [-96, 60, 262, 1.5, '#6fd05a'], [-292, 48, 90, 1.2, '#ff9ab8']]) s.add('pxIsle', x, y, z, turn90(), k, Cc(c), { tiny: 900 });
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.283;
    const r = 90 + rnd() * 470;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (z < -30 && x > -190) continue; // 火山那一邊沒有白雲
    s.add(rnd() < 0.6 ? 'pxCloudA' : 'pxCloudB', x, 64 + rnd() * 46, z, rnd() < 0.5 ? 0 : Math.PI / 2, 0.8 + rnd() * 0.9, null, { tiny: 1100 });
  }

  /* ---------------------------------------------------- 火山迷宮 */
  for (let i = 0; i < 130; i++) {
    const p = d.side(0.29 + rnd() * 0.355, 8 + rnd() * 34, rnd() < 0.5 ? -1 : 1);
    if (Math.hypot(p.x - V.x, p.z - V.z) < V.r + 2 || F.kind(p.x, p.z) !== 1 || !d.free(p.x, p.z, 1.5, 6.5)) continue;
    if (rnd() < 0.5) put('pxSpike', p.x, p.z, turn90(), 0.7 + rnd() * 0.7);
    else put('pxGem', p.x, p.z, turn90(), 0.8 + rnd() * 0.9, pick(rnd, GEM), { tiny: 240 });
    d.zones.push([p.x, p.z, 1.8]);
  }
  // 牆頂的火把，一支一支帶路
  for (let u = 0.292; u < 0.645; u += 0.0089) for (const sd of [-1, 1]) {
    const p = d.side(u, 6, sd);
    if (F.kind(p.x, p.z) !== 3) continue;
    put('pxTorch', p.x, p.z, 0, 1.2, null, { tiny: 200 });
  }
  // 小火苗：一上一下從岩漿裡探頭
  const pop = [];
  for (let i = 0; i < 400 && pop.length < [12, 18, 24][q.level]; i++) {
    const p = d.side(0.29 + rnd() * 0.368, 9.5 + rnd() * 12, rnd() < 0.5 ? -1 : 1);
    if (F.kind(p.x, p.z) !== 2 || Math.hypot(p.x - V.x, p.z - V.z) < V.r || !d.free(p.x, p.z, 2, 8)) continue;
    if (pop.some((a) => Math.hypot(a.x - p.x, a.z - p.z) < 16)) continue;
    pop.push({ x: p.x, z: p.z, yaw: p.yaw, k: 0.9 + rnd() * 0.5, p: rnd() * 6.28 });
  }
  const fire = new THREE.InstancedMesh(model('pxFlame', 1).geo, solidMaterial(), pop.length);
  fire.frustumCulled = false;
  d.extra.push(fire);

  /* ---------------------------------------------------- 城堡外面的塔 */
  for (const [x, z, k] of [[B.x - 30, B.z0 + 14, 1.15], [B.x + 30, B.z0 + 30, 1.0], [B.x - 30, B.z0 + 62, 1.35], [B.x + 30, B.z0 + 78, 1.2], [B.x - 30, B.z1 - 6, 1.0]]) { s.add('pxTower', x, 2, z, 0, k); d.zones.push([x, z, 7]); }

  const blaze = torches(d, F);
  d.tick = (t, cam) => {
    blaze(t, cam);
    pop.forEach((a, i) => {
      const w = Math.sin(t * 1.25 + a.p);
      fire.setMatrixAt(i, mat4(a.x, map.lava - 2.6 + 2.5 * smooth(-0.5, 0.6, w), a.z, 0, a.yaw, 0.08 * Math.sin(t * 2.3 + a.p), a.k));
    });
    fire.instanceMatrix.needsUpdate = true;
    d.king?.(t);
  };
}

/** 晚上路邊的大火把：左右輪流插，一路帶到魔王城。白天整組收起來，不花力氣畫 */
function torches(d, F) {
  const { track, map, land } = d;
  const L = track.length;
  const B = map.hall;
  const o = {};
  const list = [];
  const S = 1.42; // 多大支
  const n = Math.floor((L - 12) / 18);
  for (let i = 0; i < n; i++) {
    const u = (6 + 12 * Math.round(i * 1.5)) / L; // 轉彎的箭頭牌每 12 公尺一塊（rails.js），插在兩塊中間
    const p = d.side(u, 3.15, i % 2 ? 1 : -1);
    const a = track.at(u * L, 0, {});
    if (p.z > B.z0 - 5 && p.z < B.z1 + 5 && Math.abs(p.x - B.x) < 20) continue; // 城堡裡面本來就有燈
    land.road(p.x, p.z, o);
    const y = F.at(p.x, p.z);
    if (o.deck > 0.05 || o.dist - o.w < 2.5 || Math.abs(y - a.y) > 1.8) continue;
    list.push({ x: p.x, y: y - 0.05, z: p.z, yaw: p.yaw, p: i * 2.4 });
    d.lamp(p.x, y + 3.6, p.z, 21, '#dd8740');
  }
  F.fires = list;
  const mat = solidMaterial();
  const set = (id, lod, count) => {
    const m = new THREE.InstancedMesh(model(id, lod).geo, mat, count);
    m.frustumCulled = false;
    d.extra.push(m);
    return m;
  };
  const NEAR = 16;
  const [poles, far, near] = [set('pxBrazier', 1, list.length), set('pxBlaze', 2, list.length), set('pxBlaze', 1, NEAR)];
  const K = 4; // 每一支火把冒幾顆火星
  const ember = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.95, 0.26) }), NEAR * K);
  ember.frustumCulled = false;
  d.extra.push(ember);
  list.forEach((a, i) => poles.setMatrixAt(i, mat4(a.x, a.y, a.z, 0, a.yaw, 0, S)));
  const all = [poles, far, near, ember];
  return (t, cam) => {
    const on = U.uNight.value > 0.1;
    for (const m of all) m.visible = on;
    if (!on) return;
    let [i, j, e] = [0, 0, 0];
    for (const a of list) {
      const dist = Math.hypot(a.x - cam.x, a.z - cam.z);
      const close = dist < 62 && j < NEAR;
      // 火焰慢慢地晃、輕輕伸縮。亮度不變，才不會一閃一閃
      const w = Math.sin(t * 2.6 + a.p);
      const s = 1 + 0.07 * Math.sin(t * 3.7 + a.p * 1.7);
      const M = mat4(a.x, a.y + 2.86 * S, a.z, 0.06 * Math.sin(t * 2.1 + a.p * 2), a.yaw, 0.07 * w, S * (1.04 - 0.3 * (s - 1)), S * s, S * (1.04 - 0.3 * (s - 1)));
      if (!close) { far.setMatrixAt(i++, M); continue; }
      near.setMatrixAt(j++, M);
      for (let k = 0; k < K; k++) {
        const f = (t * 0.42 + k / K + a.p * 0.37) % 1;
        const q = k * 2.4 + a.p;
        ember.setMatrixAt(e++, mat4(a.x + Math.sin(q + f * 2.2) * (0.5 + 0.6 * f), a.y + 6.1 + f * 2.8, a.z + Math.cos(q * 1.3 + f * 2) * (0.5 + 0.6 * f), 0, 0, 0, smooth(0, 0.15, f) * (1 - f)));
      }
    }
    far.count = i;
    near.count = j;
    ember.count = e;
    far.instanceMatrix.needsUpdate = near.instanceMatrix.needsUpdate = ember.instanceMatrix.needsUpdate = true;
  };
}

/** 魔王城：城門、大廳、大魔王 */
export function castle(d) {
  const { map, track, L } = d;
  const B = map.hall;
  const g = new THREE.Group();
  const mat = solidMaterial();
  const add = (id, x, y, z, yaw = 0, k = 1, lod = 0, to = g) => {
    const m = new THREE.Mesh(model(id, lod).geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    m.scale.setScalar(k);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
    return m;
  };
  const hq = d.q.level ? 0 : 1;
  g.position.set(B.x, B.y - 0.06, 0);
  add('pxFront', 0, 0, B.z0 - 3.4, 0, 1, hq); // 城門的臉朝北，迎著開過來的人
  const n = Math.round((B.z1 - B.z0) / 14);
  for (let i = 0; i < n; i++) add('pxHall', 0, 0, B.z0 + 7 + i * 14, 0, 1, hq);
  add('pxBack', 0, 0, B.z1 + 3.4, 0, 1, hq);

  /* 大魔王：坐在出口正上方 */
  const king = new THREE.Group();
  king.position.set(0, 11.4, B.z1 - 7);
  king.rotation.y = Math.PI;
  g.add(king);
  king.scale.setScalar(0.84);
  add('bossShelf', 0, 0, 0, 0, 1, 0, king);
  add('bossSeat', 0, 0, -4.2, 0, 1, 0, king);
  const body = add('bossBody', 0, 0.4, -0.6, 0, 1, 0, king);
  const head = add('bossHead', 0, 7.6, 0.4, 0, 1, 0, king);
  const pad = add('bossPad', 0, 3.4, 5.4, 0, 1, 0, king);
  const feet = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 6.2, 1.2, 5.2); add('bossFoot', 0, -5.2, 0.6, 0, 1, 0, p); king.add(p); return p; });
  // 火球
  const T = traps(d.sim, g, mat, [0, 20, B.z1 - 13.5]);
  g.userData.tick = (t, cam) => T.tick(t, cam);
  const ca = d.sim.castle;
  d.king = (t) => {
    // 吐火：先仰頭吸一口氣，再往前一噴，眼睛看著要丟的地方
    const s = ca.spat;
    const a = s ? d.sim.raceT - s.t0 : 9;
    const up = smooth(0, T.AIM * 0.8, a) * smooth(T.AIM + 0.06, T.AIM * 0.85, a);
    const puff = smooth(T.AIM * 0.9, T.AIM + 0.08, a) * smooth(T.AIM + 0.27, T.AIM + 0.1, a);
    const turn = s ? clamp((s.x - B.x) * 0.03, -0.2, 0.2) * smooth(1.6, 0.9, a) : 0;
    const b = Math.sin(t * 2.1);
    body.scale.set(1 + 0.008 * b, 1 - 0.012 * b, 1);
    head.position.y = 7.6 + 0.16 * Math.sin(t * 2.1 - 0.5) + 0.5 * up;
    head.position.z = 0.4 - 0.5 * up + 1.1 * puff;
    head.scale.setScalar(1 + 0.05 * up);
    head.rotation.set(0.1 + 0.03 * Math.sin(t * 1.3) - 0.34 * up + 0.2 * puff, 0.1 * Math.sin(t * 0.7) * (1 - up) - turn, 0.05 * Math.sin(t * 1.05));
    pad.position.y = 3.4 + 0.12 * Math.sin(t * 7.0) * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.9)));
    pad.rotation.z = 0.09 * Math.sin(t * 2.6);
    feet.forEach((f, i) => { f.rotation.x = -0.24 + 0.22 * Math.sin(t * 2.4 + i * 2.6); });
  };

  // 出口上面的字
  const tex = canvasTexture(1024, 160, () => {});
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(15.4, 2.4), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.7 }), { key: 'banner' }));
  sign.position.set(0, -2.9, 5.9);
  king.add(sign);
  g.userData.draw = (font) => {
    const c = tex.image;
    const q = c.getContext('2d');
    q.fillStyle = '#1f1a38';
    q.fillRect(0, 0, c.width, c.height);
    q.fillStyle = '#ffcb3f';
    for (const y of [0, c.height - 14]) q.fillRect(0, y, c.width, 14);
    for (const x of [0, c.width - 14]) q.fillRect(x, 0, 14, c.height);
    pixelText(q, '恭喜破關！', c.width / 2, c.height / 2, 124, '#ffe27a', font);
    tex.needsUpdate = true;
  };
  g.userData.depth = (cam) => smooth(B.z0 - 6, B.z0 + 14, cam.z) * smooth(B.z1 + 8, B.z1 - 10, cam.z) * (Math.abs(cam.x - B.x) < 19 && cam.y > B.y - 2 && cam.y < B.y + 29 ? 1 : 0);
  // 天色：進了火山慢慢變紅，衝出城堡以後回到藍天
  const o = {};
  g.userData.mood = (cam) => {
    const u = d.land.road(clamp(cam.x, -HALF, HALF), clamp(cam.z, -HALF, HALF), o).s / L;
    return smooth(0.264, 0.303, u) * smooth(0.686, 0.66, u); // 在大廳裡就慢慢換回藍天，門口看出去是晴天
  };
  return g;
}
