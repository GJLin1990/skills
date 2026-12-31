// 城市的大豎井：還沒蓋好的高架開到一半就沒了，底下是一口直通地下水道的大井。
// 井壁一圈一圈的燈往下跑，掉下去的時候從身邊刷過，才看得出有多深。
import * as THREE from 'three';
import { lerp, mulberry, noise2 } from '../sim/world.js';
import { patchMaterial, U } from './env.js';
import { canvasTexture } from './kit.js';
import { lightAt } from './ground.js';
import { paint } from './solid.js';
import { Skin } from './skin.js';
import { CAUSTIC, clear, Sheet } from './wet.js';

const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
const TAU = Math.PI * 2;
const RING = 5.4; // 每幾公尺一圈燈
const HOT = ['#ffb347', '#ff8f3a', '#9ff0ff', '#4fd6f5', '#3aa8ff'];
/** 井口中心離斷崖多遠、半徑、水管口離斷崖多遠 */
export const WELL = { x: 15.5, r: 17, mouth: 29, half: 9.7, high: 9.5 };

/** 井的位置：c 中心、t 前進方向、n 往右、y0 街道、y1 井底 */
export function well(sim) {
  const { track, waves } = sim;
  const a = track.at(track.cliff + WELL.x, 0, {});
  return { x: a.x, z: a.z, t: [a.tx, a.tz], n: [-a.tz, a.tx], yaw: a.yaw, y0: waves.baseAt(a.x, a.z), y1: sim.plunge.y, top: track.at(track.cliff - 1, 0, {}).y };
}
/** 井裡的點：g = 0 是正前方（水管口），往右為正 */
const on = (W, g, r) => [W.x + (W.t[0] * Math.cos(g) + W.n[0] * Math.sin(g)) * r, W.z + (W.t[1] * Math.cos(g) + W.n[1] * Math.sin(g)) * r];
const rings = (W) => { const l = []; for (let y = W.y0 - 2.4; y > W.y1 + WELL.high + 0.6; y -= RING) l.push(y); return l; };

export function shaftLamps(d) {
  const W = well(d.sim);
  rings(W).forEach((y, i) => { for (let k = 0; k < 6; k++) { const [x, z] = on(W, ((k + (i % 2) / 2) / 6) * TAU, WELL.r - 2); d.lamp(x, y, z, 13, HOT[i % 5]); } });
  for (const g of [-2.4, -1.5, 1.5, 2.4]) { const [x, z] = on(W, g, WELL.r - 4); d.lamp(x, W.y1 + 3, z, 15, '#39c4ee'); }
  for (let k = 0; k < 6; k++) { const [x, z] = on(W, (k / 6) * TAU, WELL.r + 2); d.lamp(x, W.y0 + 2, z, 12, '#ffab4a'); }
}

/** spill：沖下來的水（跟 sewer.js 共用同一個材質） */
export function shaft(d, spill) {
  const { sim, q, lamps } = d;
  const { track: t } = sim;
  const W = well(sim);
  const group = new THREE.Group(); // 街上看得到的
  const inner = new THREE.Group(); // 井裡
  const rnd = mulberry(77);
  const S = t.cliff;
  const R = WELL.r;
  const deep = W.y0 - W.y1;
  const C = (h) => new THREE.Color(h);
  const up = [];
  const glow = [];
  const a = {};
  const V = (s, o, y) => (t.at(Math.min(s, S - 0.02), 0, a), new THREE.Vector3(a.x - a.tz * o + a.tx * Math.max(0, s - S), a.y + y, a.z + a.tx * o + a.tz * Math.max(0, s - S)));
  const face = (geo, x, y, z, yaw) => geo.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z));

  /* ---------------- 井壁 */
  const seg = [64, 88, 112][q.level];
  const rows = Math.round(deep / 1.1);
  const skin = new Skin();
  const y = (i) => lerp(W.y0 + 0.1, W.y1 - 0.8, i / rows);
  const g = (k) => ((k / seg) * 2 - 1) * Math.PI;
  const mouth = (o, h) => (o / WELL.half) ** 3.2 + (Math.max(0, h) / WELL.high) ** 2.8; // 水管口的形狀（跟 sewer.js 的斷面一樣），小於 1 是洞
  skin.grid(rows, seg, (i, k) => {
    const [x, z] = on(W, g(k), R);
    return { p: [x, y(i), z], u: [W.y0 - y(i), g(k) * R] };
  }, true, (i, k) => Math.cos(g(k + 0.5)) < 0 || mouth(Math.abs(Math.sin(g(k + 0.5))) * R, y(i + 0.5) - W.y1) > 0.9);
  const wallGeo = skin.build();
  const lit = [];
  for (let i = 0; i < skin.pos.length; i += 3) lightAt(lamps, skin.pos[i], skin.pos[i + 1], skin.pos[i + 2], lit);
  wallGeo.setAttribute('aL', f32(lit, 3));
  const wall = new THREE.Mesh(wallGeo, patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), {
    key: 'shaft',
    vertPars: 'attribute vec2 aU; attribute vec3 aL; varying vec2 vU; varying vec3 vL;',
    vert: 'vU = aU; vL = aL;',
    fragPars: 'varying vec2 vU; varying vec3 vL; vec3 gG; float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }' + CAUSTIC,
    color: /* glsl */ `{
      float h = vU.x, a = vU.y;
      float px = max(fwidth(h), fwidth(a));
      float n1 = texture2D(uNoise, vec2(a * 0.019, h * 0.05)).r;
      float n2 = texture2D(uNoise, vec2(a * 0.11, h * 0.13)).b;
      float row = floor(h / 0.72);
      vec2 b = vec2(a / 1.7 + 0.5 * mod(row, 2.0), h / 0.72), f = fract(b);
      float id = mix(h1(floor(b)), 0.5, smoothstep(0.3, 0.9, px));
      float seam = mix(smoothstep(0.0, 0.05 + px, min(min(f.x, 1.0 - f.x) * 1.7, min(f.y, 1.0 - f.y) * 0.72)), 0.86, smoothstep(0.12, 0.4, px));
      // 上面是新灌的水泥，越往下越藍
      float old = smoothstep(4.0, ${deep.toFixed(1)}, h);
      vec3 c = mix(mix(vec3(0.30, 0.30, 0.31), vec3(0.44, 0.43, 0.42), id * 0.5 + n1 * 0.5), mix(vec3(0.120, 0.195, 0.240), vec3(0.270, 0.370, 0.420), id * 0.6 + n1 * 0.5), old);
      c *= 0.45 + 0.55 * seam;
      c *= 1.0 - 0.16 * smoothstep(0.50, 0.72, texture2D(uNoise, vec2(a * 0.16, h * 0.012)).r);
      // 井口一圈黃黑警示色
      float hz = step(h, 1.7);
      c = mix(c, mix(vec3(0.02), vec3(0.95, 0.60, 0.04), step(0.5, fract((a + h) / 2.2))), hz);
      // 往下跑的箭頭，八條
      float col = ${((TAU * R) / 8).toFixed(3)};
      float ax = (fract(a / col) - 0.5) * col;
      float cell = fract((h - uTime * 13.0 + abs(ax) * 0.9) / 4.2);
      float ar = smoothstep(0.0, 0.05, cell) * smoothstep(0.40, 0.34, cell) * smoothstep(1.45, 1.3, abs(ax)) * (1.0 - hz) * step(h, ${(deep - 1.5).toFixed(1)});
      vec3 hue = mix(vec3(1.0, 0.56, 0.10), vec3(0.25, 0.86, 1.0), smoothstep(4.0, 20.0, h));
      gG = hue * ar * (0.45 + 0.4 * n2) + vec3(0.03, 0.14, 0.19) * smoothstep(${(deep - 4).toFixed(1)}, ${deep.toFixed(1)}, h) * 0.7 + c * hz * 0.35;
      if (h > ${(deep - 8).toFixed(1)}) gG += vec3(0.20, 0.60, 0.72) * caustic(vec2(a * 0.7, h), uTime) * smoothstep(${(deep - 8).toFixed(1)}, ${(deep - 0.5).toFixed(1)}, h) * 0.22;
      diffuseColor.rgb = c; }`,
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (vL * 1.7 + vec3(0.05, 0.06, 0.065)) + gG;',
  }));
  wall.castShadow = true;
  inner.add(wall);

  /* 一圈一圈的水泥環和燈管：亮度一圈接一圈往下傳 */
  const hoops = [];
  const tubes = [];
  const order = [];
  rings(W).forEach((h, i) => {
    hoops.push(paint(new THREE.TorusGeometry(R - 0.1, 0.42, 7, seg).rotateX(Math.PI / 2).translate(W.x, h + 0.6, W.z), '#8b908c', { rough: 0.8 }));
    const c = C(HOT[i % 5]);
    const tube = new THREE.TorusGeometry(R - 0.42, 0.15, 6, seg).rotateX(Math.PI / 2).translate(W.x, h, W.z).toNonIndexed();
    tube.deleteAttribute('uv');
    const n = tube.attributes.position.count;
    tube.setAttribute('color', f32(Array.from({ length: n * 3 }, (_, k) => [c.r, c.g, c.b][k % 3]), 3));
    tubes.push(tube);
    order.push(...Array(n).fill(i));
  });
  {
    const pos = [];
    const col = [];
    for (const x of tubes) (pos.push(...x.attributes.position.array), col.push(...x.attributes.color.array));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', f32(pos, 3)).setAttribute('color', f32(col, 3)).setAttribute('aI', f32(order, 1));
    inner.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime },
      vertexShader: 'attribute vec3 color; attribute float aI; varying vec3 vC; varying float vI; void main() { vC = color; vI = aI; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uTime; varying vec3 vC; varying float vI; void main() { float k = pow(max(0.0, 1.0 - fract(uTime * 1.1 - vI / 5.0) * 1.5), 2.0); gl_FragColor = vec4(mix(vC, vec3(1.0), 0.35 * k) * (1.5 + 4.0 * k), 1.0); }',
    })));
  }

  /* 井底的水池，和從牆上水管沖下來的水 */
  const low = Math.min(...[0, 8, 16, 24, 32].map((s) => t.at(S + 0.1 + s, 0, a).y)) - 0.34; // 路面一路微微往下，水面要一直比路低
  const bake = (x, h, z, out) => lightAt(lamps, x, h, z, out);
  const FALLS = [[-1.05, 17, 1.5], [1.2, 20.5, 1.25], [2.25, 13.5, 1.7], [-2.3, 22, 1.2]];
  const foot = (g0) => on(W, g0, R - 4.6);
  const pool = new Sheet().grid(8, 56, (i, k) => {
    const r = (R + 0.1) * (0.02 + 0.98 * (i / 8));
    const [x, z] = on(W, (k / 56) * TAU, r);
    return { p: [x, low, z], a: [x * W.t[0] + z * W.t[1], x * W.n[0] + z * W.n[1], i / 8, 0], t: W.t };
  }, bake);
  const water = clear({ pool: { x: W.x, z: W.z, r: R, rings: rings(W).map((h, i) => [h - low, C(HOT[i % 5])]), falls: FALLS.map(([g0]) => foot(g0)) } });
  const fall = new Sheet();
  const spouts = [];
  for (const [g0, h, r] of FALLS) {
    const top = W.y1 + h;
    const put = (geo, out, y2 = 0) => { const [x, z] = on(W, g0, R + out); return face(geo, x, top + y2, z, Math.atan2(W.t[0] * Math.cos(g0) + W.n[0] * Math.sin(g0), W.t[1] * Math.cos(g0) + W.n[1] * Math.sin(g0))); };
    hoops.push(paint(put(new THREE.CylinderGeometry(r, r, 2.6, 20, 1, true).rotateX(Math.PI / 2), -0.9), '#6f7a76', { rough: 0.6, metal: 0.3 }), paint(put(new THREE.TorusGeometry(r, 0.24, 8, 22), -2.2), '#a3a89f', { rough: 0.7 }), paint(put(new THREE.CircleGeometry(r, 20).rotateY(Math.PI), -1.2), '#081210', { rough: 1 }));
    const e = [Math.cos(g0) * W.n[0] - Math.sin(g0) * W.t[0], Math.cos(g0) * W.n[1] - Math.sin(g0) * W.t[1]];
    // 前後兩片，中間看得到厚度
    for (const back of [0, 0.5])
      fall.grid(20, 12, (i, k) => {
        const f = i / 20;
        const q = k / 6 - 1;
        const wide = q * r * (0.80 + 0.45 * f) * (1 - back * 0.25);
        const [x, z] = on(W, g0, R - 2.2 - 2.4 * Math.sqrt(f) + back * (0.5 + f) + 0.35 * r * q * q);
        return { p: [x + e[0] * wide, lerp(top - r * (0.5 - 0.35 * q * q), low, f), z + e[1] * wide], a: [f, q, h, g0 + back] };
      }, bake);
    const [x, z] = foot(g0);
    spouts.push([x, low + 0.1, z, 1.5]);
  }
  inner.add(new THREE.Mesh(pool.build(), water), new THREE.Mesh(fall.build(), spill));

  /* 井口：一圈水泥圍欄加警示燈 */
  const N = 60;
  for (let k = 0; k < N; k++) {
    const [x, z] = on(W, ((k + 0.5) / N) * TAU, R + 0.9);
    const yaw = Math.atan2(x - W.x, z - W.z);
    up.push(paint(face(new THREE.BoxGeometry((TAU * (R + 1.8)) / N + 0.02, 1.15, 1.8), x, W.y0 + 0.45, z, yaw), k % 2 ? '#26282c' : '#ffc21f', { rough: 0.6, glow: k % 2 ? 0 : 0.25 }));
    if (k % 5) continue;
    up.push(paint(face(new THREE.CylinderGeometry(0.07, 0.07, 1, 6), x, W.y0 + 1.5, z, 0), '#4a5157', { rough: 0.5, metal: 0.4 }));
    glow.push(paint(face(new THREE.SphereGeometry(0.26, 10, 8), x, W.y0 + 2.1, z, 0), '#ff9a2a', { rough: 0.3, glow: 5 }));
  }

  /* ---------------- 斷掉的高架：斷面、鋼筋、垂下來的板子和電線 */
  const w = t.at(S - 0.5, 0, a).w;
  const slab = new THREE.BoxGeometry(1, 1, 1, 14, 3, 1);
  {
    const p = slab.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [bx, by, bz] = [p.getX(i), p.getY(i), p.getZ(i)];
      const o = bx * 2 * (w + 3.2) * (by < 0 ? lerp(1, 0.74, -by * 2) : 1);
      const v = V(S + (bz > 0 ? 0.25 + 1.5 * noise2(bx * 9, by * 3 + 4) : -0.6), o, -0.72 + by * 1.35);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    slab.computeVertexNormals();
    up.push(paint(slab, '#a29a8b', { rough: 0.95 }));
  }
  const bar = (A, B, r, col) => {
    const D = B.clone().sub(A);
    const m = A.clone().add(B).multiplyScalar(0.5);
    return paint(new THREE.CylinderGeometry(r, r, D.length(), 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize())).translate(m.x, m.y, m.z), col, { rough: 0.6, metal: 0.4 });
  };
  for (let i = 0; i < 26; i++) {
    const o = ((i + 0.5) / 26 - 0.5) * 2 * (w + 2.4) + (rnd() - 0.5) * 0.3;
    const h = -0.35 - (i % 2) * 0.7;
    const l = 0.9 + rnd() * 1.6;
    const mid = V(S + 0.6 + l * 0.6, o, h - 0.1);
    up.push(bar(V(S + 0.2, o, h), mid, 0.055, '#8a4a2c'), bar(mid, V(S + 0.7 + l, o + (rnd() - 0.5) * 0.7, h - 0.35 - rnd() * 1.1), 0.055, '#8a4a2c'));
  }
  for (const [o, l, k] of [[-5.4, 3.4, 1.5], [1.6, 4.6, 1.9], [5.8, 2.6, 1.2]]) {
    up.push(bar(V(S + 0.6, o - 0.4, -1), V(S + 1.0, o - 0.3, -l), 0.045, '#8a4a2c'), bar(V(S + 0.6, o + 0.5, -1), V(S + 1.0, o + 0.4, -l), 0.045, '#8a4a2c'));
    const v = V(S + 1.0, o, -l - k * 0.4);
    up.push(paint(face(new THREE.BoxGeometry(k * 1.5, k, 0.5).rotateZ((rnd() - 0.5) * 0.7), v.x, v.y, v.z, W.yaw), '#8f887b', { rough: 0.95 }));
  }
  // 橋頭的路障被撞開了，倒在兩旁
  for (const e of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const v = V(S - 2.2 - i * 3.4, e * (w + 1.0), 0);
      for (let j = 0; j < 5; j++) up.push(paint(face(new THREE.BoxGeometry(0.5, 0.5, 0.18).translate((j - 2) * 0.5, 0.95, 0), v.x, v.y, v.z, W.yaw + Math.PI / 2 + e * (0.2 + i * 0.12)), j % 2 ? '#f7f3ea' : '#ff6a1f', { rough: 0.5, glow: 0.25 }));
      up.push(paint(face(new THREE.BoxGeometry(2.3, 0.12, 0.5).translate(0, 0.06, 0), v.x, v.y, v.z, W.yaw + Math.PI / 2 + e * (0.2 + i * 0.12)), '#4a5157', { rough: 0.5 }), paint(face(new THREE.BoxGeometry(0.12, 1, 0.12).translate(0, 0.5, 0), v.x, v.y, v.z, W.yaw), '#4a5157', { rough: 0.5 }));
      glow.push(paint(new THREE.SphereGeometry(0.17, 8, 6).translate(v.x, v.y + 1.36, v.z), '#ff9a2a', { rough: 0.3, glow: 5 }));
    }

  /* ---------------- 對岸的鷹架看板：開上坡頂才看得到 */
  const tag = canvasTexture(1024, 256, () => {});
  const warn = canvasTexture(256, 256, () => {});
  const board = (tex, bw, bh, x, y2, z, yaw, k) => {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: k, roughness: 0.6 }), { key: 'banner' }));
    b.position.set(x, y2, z);
    b.rotation.y = yaw;
    group.add(b);
  };
  {
    const P = (o, y2, x = WELL.x + R + 5) => new THREE.Vector3(W.x + W.t[0] * (x - WELL.x) + W.n[0] * o, y2, W.z + W.t[1] * (x - WELL.x) + W.n[1] * o);
    const hi = W.top + 7.4;
    for (const o of [-9.6, -3.2, 3.2, 9.6]) for (const x of [0, 2.4]) up.push(bar(P(o, W.y0 - 0.4, WELL.x + R + 5 + x), P(o, hi, WELL.x + R + 5 + x), 0.13, '#c9862c'));
    for (let y2 = W.y0 + 2.2, i = 0; y2 < hi; y2 += 3.1, i++) {
      for (const x of [0, 2.4]) up.push(bar(P(-10.2, y2, WELL.x + R + 5 + x), P(10.2, y2, WELL.x + R + 5 + x), 0.09, '#d79a3a'));
      for (const o of [-9.6, -3.2, 3.2]) up.push(bar(P(o, y2 - 3.1 + (i ? 0 : 0.9)), P(o + 6.4, y2), 0.06, '#b9762a'));
      up.push(paint(face(new THREE.BoxGeometry(20.2, 0.09, 2.2), ...P(0, y2 + 0.1, WELL.x + R + 6.2).toArray(), W.yaw), '#8a6a44', { rough: 0.9 }));
    }
    const m = P(0, W.top + 4.2, WELL.x + R + 4.75);
    up.push(paint(face(new THREE.BoxGeometry(18.6, 5, 0.24), ...P(0, W.top + 4.2, WELL.x + R + 4.95).toArray(), W.yaw), '#1d1f22', { rough: 0.7 }));
    board(tag, 18, 4.5, m.x, m.y, m.z, W.yaw + Math.PI, 0.95);
    for (const o of [-8.8, -3, 3, 8.8]) glow.push(paint(new THREE.SphereGeometry(0.32, 10, 8).translate(...P(o, hi + 0.2, WELL.x + R + 4.9).toArray()), '#ff9a2a', { rough: 0.3, glow: 5 }));
    d.zones.push([...[m.x, m.z], 12]);
  }
  /* 高架沿路的告示牌 */
  for (const [back, e] of [[74, 1], [40, -1]]) {
    const v = V(S - back, e * (t.at(S - back, 0, a).w + 2.9), 0);
    const yaw = t.at(S - back, 0, a).yaw + Math.PI;
    board(warn, 2.6, 2.6, v.x, v.y + 3.4, v.z, yaw, 0.6);
    up.push(paint(new THREE.CylinderGeometry(0.08, 0.08, 4, 8).translate(v.x + a.tx * 0.1, v.y + 1.6, v.z + a.tz * 0.1), '#70777d', { rough: 0.4, metal: 0.6 }));
    glow.push(paint(new THREE.SphereGeometry(0.2, 10, 8).translate(v.x, v.y + 4.95, v.z), '#ff9a2a', { rough: 0.3, glow: 5 }));
  }

  /* 塔式起重機：遠遠就看得出這裡在施工 */
  {
    const [x, z] = on(W, 1.9, R + 11);
    const mast = 34;
    const yel = '#f0a52a';
    d.zones.push([x, z, 4]);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) up.push(paint(new THREE.BoxGeometry(0.22, mast, 0.22).translate(x + i * 0.9, W.y0 + mast / 2, z + j * 0.9), yel, { rough: 0.5 }));
    for (let h = 0; h < mast - 2; h += 2) for (const [i, j] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) up.push(bar(new THREE.Vector3(x + (i || -1) * 0.9, W.y0 + h, z + (j || -1) * 0.9), new THREE.Vector3(x + (i || 1) * 0.9, W.y0 + h + 2, z + (j || 1) * 0.9), 0.06, yel));
    const dir = [W.x - x, W.z - z];
    const l = Math.hypot(...dir);
    const at = (s, y2) => new THREE.Vector3(x + (dir[0] / l) * s, W.y0 + mast + y2, z + (dir[1] / l) * s);
    for (const [o, y2] of [[0, 1.5], [0, 0]]) up.push(bar(at(-11 + o, y2), at(33, y2 ? 0.5 : 0), 0.14, yel));
    for (let s = -11; s < 32; s += 2.2) up.push(bar(at(s, 0), at(s + 1.1, 1.4), 0.06, yel), bar(at(s + 1.1, 1.4), at(s + 2.2, 0), 0.06, yel));
    up.push(paint(face(new THREE.BoxGeometry(2.4, 2.4, 3.4), ...at(-10, -0.6).toArray(), Math.atan2(...dir)), '#7d8288', { rough: 0.9 }), paint(face(new THREE.BoxGeometry(1.8, 2, 1.8), x, W.y0 + mast - 0.6, z, 0), '#e8e4da', { rough: 0.5 }), bar(at(0, 0), at(0, 5), 0.16, yel), bar(at(0, 5), at(24, 0.7), 0.05, '#3a3f45'), bar(at(0, 5), at(-10, 0.7), 0.05, '#3a3f45'));
    const h = at(l + 6, 0);
    up.push(bar(h, h.clone().setY(W.top + 15), 0.04, '#3a3f45'), paint(new THREE.BoxGeometry(5.2, 0.5, 0.6).rotateY(0.5).translate(h.x, W.top + 14.6, h.z), '#a8452e', { rough: 0.6 }));
    glow.push(paint(new THREE.SphereGeometry(0.3, 8, 6).translate(...at(33, 0.8).toArray()), '#ff4a3a', { rough: 0.3, glow: 6 }), paint(new THREE.SphereGeometry(0.3, 8, 6).translate(...at(0, 5.3).toArray()), '#ff4a3a', { rough: 0.3, glow: 6 }));
  }

  return { group, inner, up, glow, hoops, tag, warn, spouts };
}
