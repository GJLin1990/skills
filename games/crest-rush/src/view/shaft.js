// 花火神社的大井：看煙火的展望台開到盡頭就沒路了，底下是一口直通祕密水道的石頭大井。
// 井壁一圈一圈的燈往下跑，掉下去的時候從身邊刷過，才看得出有多深。
import * as THREE from 'three';
import { lerp, mulberry, noise2 } from '../sim/world.js';
import { patchMaterial, U } from './env.js';
import { canvasTexture } from './kit.js';
import { lightAt } from './ground.js';
import { paint } from './solid.js';
import { Skin } from './skin.js';
import { clear, Sheet } from './wet.js';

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
  rings(W).forEach((y, i) => { for (let k = 0; k < 6; k++) { const [x, z] = on(W, ((k + (i % 2) / 2) / 6) * TAU, WELL.r - 2); d.lamp(x, y, z, 10, new THREE.Color(HOT[i % 5]).multiplyScalar(0.42)); } });
  for (const g of [-2.4, -1.5, 1.5, 2.4]) { const [x, z] = on(W, g, WELL.r - 4); d.lamp(x, W.y1 + 0.5, z, 10, '#1f86a8'); }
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
    fragPars: 'varying vec2 vU; varying vec3 vL; vec3 gG; float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    color: /* glsl */ `{
      float h = vU.x, a = vU.y;
      float px = max(fwidth(h), fwidth(a));
      float n1 = texture2D(uNoise, vec2(a * 0.019, h * 0.05)).r;
      float n2 = texture2D(uNoise, vec2(a * 0.11, h * 0.13)).b;
      float row = floor(h / 0.72);
      vec2 b = vec2(a / 1.7 + 0.5 * mod(row, 2.0), h / 0.72), f = fract(b);
      float id = mix(h1(floor(b)), 0.5, smoothstep(0.3, 0.9, px));
      float seam = mix(smoothstep(0.0, 0.05 + px, min(min(f.x, 1.0 - f.x) * 1.7, min(f.y, 1.0 - f.y) * 0.72)), 0.86, smoothstep(0.12, 0.4, px));
      // 一塊一塊疊起來的石頭：上面暖暖的，越往下越藍
      float old = smoothstep(4.0, ${deep.toFixed(1)}, h);
      vec3 c = mix(mix(vec3(0.235, 0.215, 0.205), vec3(0.430, 0.395, 0.360), id * 0.6 + n1 * 0.4), mix(vec3(0.120, 0.195, 0.240), vec3(0.270, 0.370, 0.420), id * 0.6 + n1 * 0.5), old);
      c *= 0.45 + 0.55 * seam;
      c *= 1.0 - 0.16 * smoothstep(0.50, 0.72, texture2D(uNoise, vec2(a * 0.16, h * 0.012)).r);
      // 井口一圈朱紅的木邊
      float hz = step(h, 1.7);
      c = mix(c, vec3(0.56, 0.085, 0.040) * (0.7 + 0.5 * n2), hz);
      // 往下跑的箭頭，八條
      float col = ${((TAU * R) / 8).toFixed(3)};
      float ax = (fract(a / col) - 0.5) * col;
      float cell = fract((h - uTime * 13.0 + abs(ax) * 0.9) / 4.2);
      float ar = smoothstep(0.0, 0.05, cell) * smoothstep(0.40, 0.34, cell) * smoothstep(1.45, 1.3, abs(ax)) * (1.0 - hz) * step(h, ${(deep - 1.5).toFixed(1)});
      vec3 hue = mix(vec3(1.0, 0.56, 0.10), vec3(0.25, 0.86, 1.0), smoothstep(4.0, 20.0, h));
      gG = hue * ar * (0.32 + 0.3 * n2) + vec3(0.03, 0.14, 0.19) * smoothstep(${(deep - 4).toFixed(1)}, ${deep.toFixed(1)}, h) * 0.5 + c * hz * 0.35;
      diffuseColor.rgb = c; }`,
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (vL * 1.5 + vec3(0.020, 0.027, 0.034)) + gG;',
  }));
  wall.castShadow = true;
  inner.add(wall);

  /* 一圈一圈的水泥環和燈管：亮度一圈接一圈往下傳 */
  const hoops = [];
  const tubes = [];
  const order = [];
  rings(W).forEach((h, i) => {
    hoops.push(paint(new THREE.TorusGeometry(R - 0.1, 0.42, 7, seg).rotateX(Math.PI / 2).translate(W.x, h + 0.6, W.z), '#7c3a24', { rough: 0.8 }));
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
      fragmentShader: 'uniform float uTime; varying vec3 vC; varying float vI; void main() { float k = pow(max(0.0, 1.0 - fract(uTime * 1.1 - vI / 5.0) * 1.5), 2.0); gl_FragColor = vec4(mix(vC, vec3(1.0), 0.35 * k) * (0.75 + 2.6 * k), 1.0); }',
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
    hoops.push(paint(put(new THREE.CylinderGeometry(r, r, 2.6, 20, 1, true).rotateX(Math.PI / 2), -0.9), '#8a5632', { rough: 0.8 }), paint(put(new THREE.TorusGeometry(r, 0.24, 8, 22), -2.2), '#a3a89f', { rough: 0.7 }), paint(put(new THREE.CircleGeometry(r, 20).rotateY(Math.PI), -1.2), '#081210', { rough: 1 }));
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

  /* 井口：一圈石頭矮牆，上面立著朱紅的小柱子和紙燈籠 */
  const N = 60;
  for (let k = 0; k < N; k++) {
    const [x, z] = on(W, ((k + 0.5) / N) * TAU, R + 0.9);
    const yaw = Math.atan2(x - W.x, z - W.z);
    up.push(paint(face(new THREE.BoxGeometry((TAU * (R + 1.8)) / N + 0.02, 1.15, 1.8), x, W.y0 + 0.45, z, yaw), k % 2 ? '#a69c90' : '#938a80', { rough: 0.9 }));
    if (k % 5) continue;
    up.push(paint(face(new THREE.CylinderGeometry(0.13, 0.15, 1.5, 8), x, W.y0 + 1.6, z, 0), '#c8331c', { rough: 0.5 }));
    glow.push(paint(face(new THREE.SphereGeometry(0.42, 12, 9).scale(1, 1.2, 1), x, W.y0 + 2.75, z, 0), '#ffb457', { rough: 0.5, glow: 2.2 }));
  }

  /* ---------------- 展望台的盡頭：木頭斷面和一根一根伸出來的橫樑 */
  const w = t.at(S - 0.5, 0, a).w;
  const slab = new THREE.BoxGeometry(1, 1, 1, 14, 3, 1);
  {
    const p = slab.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [bx, by, bz] = [p.getX(i), p.getY(i), p.getZ(i)];
      const o = bx * 2 * (w + 3.2) * (by < 0 ? lerp(1, 0.74, -by * 2) : 1);
      const v = V(S + (bz > 0 ? 0.35 + 0.12 * noise2(bx * 9, by * 3 + 4) : -0.6), o, -0.72 + by * 1.35);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    slab.computeVertexNormals();
    up.push(paint(slab, '#8a4f2c', { rough: 0.9 }));
  }
  const bar = (A, B, r, col) => {
    const D = B.clone().sub(A);
    const m = A.clone().add(B).multiplyScalar(0.5);
    return paint(new THREE.CylinderGeometry(r, r, D.length(), 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize())).translate(m.x, m.y, m.z), col, { rough: 0.6, metal: 0.4 });
  };
  for (let i = 0; i < 9; i++) {
    const o = ((i + 0.5) / 9 - 0.5) * 2 * (w + 1.6);
    up.push(bar(V(S - 0.4, o, -0.9), V(S + 1.5, o, -0.9), 0.24, '#6b3a20'), bar(V(S + 1.45, o, -0.9), V(S + 1.62, o, -0.9), 0.26, '#e6c07a'));
  }
  // 盡頭兩邊各一支燈籠柱，提醒前面要跳了
  for (const e of [-1, 1]) {
    const v = V(S - 0.8, e * (w + 2.7), 0);
    up.push(bar(v, v.clone().setY(v.y + 4.2), 0.17, '#c8331c'));
    glow.push(paint(new THREE.SphereGeometry(0.62, 14, 10).scale(1, 1.25, 1).translate(v.x, v.y + 4.7, v.z), '#ff6a3a', { rough: 0.5, glow: 2 }));
  }

  /* ---------------- 對岸的木頭大看板：開上坡頂才看得到 */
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
    for (const o of [-9.6, -3.2, 3.2, 9.6]) for (const x of [0, 2.4]) up.push(bar(P(o, W.y0 - 0.4, WELL.x + R + 5 + x), P(o, hi, WELL.x + R + 5 + x), 0.2, '#c8331c'));
    for (let y2 = W.y0 + 2.2, i = 0; y2 < hi; y2 += 3.1, i++) {
      for (const x of [0, 2.4]) up.push(bar(P(-10.2, y2, WELL.x + R + 5 + x), P(10.2, y2, WELL.x + R + 5 + x), 0.13, '#b52a17'));
      for (const o of [-9.6, -3.2, 3.2]) up.push(bar(P(o, y2 - 3.1 + (i ? 0 : 0.9)), P(o + 6.4, y2), 0.08, '#8a4a2a'));
      up.push(paint(face(new THREE.BoxGeometry(20.2, 0.09, 2.2), ...P(0, y2 + 0.1, WELL.x + R + 6.2).toArray(), W.yaw), '#8a6a44', { rough: 0.9 }));
    }
    const m = P(0, W.top + 4.2, WELL.x + R + 4.75);
    up.push(paint(face(new THREE.BoxGeometry(18.6, 5, 0.24), ...P(0, W.top + 4.2, WELL.x + R + 4.95).toArray(), W.yaw), '#5a2c18', { rough: 0.8 }));
    board(tag, 18, 4.5, m.x, m.y, m.z, W.yaw + Math.PI, 0.6);
    for (const o of [-8.8, -3, 3, 8.8]) glow.push(paint(new THREE.SphereGeometry(0.55, 12, 9).scale(1, 1.2, 1).translate(...P(o, hi + 0.5, WELL.x + R + 4.9).toArray()), '#ffb457', { rough: 0.5, glow: 2.2 }));
    d.zones.push([...[m.x, m.z], 12]);
  }
  /* 展望台沿路的小木牌 */
  for (const [back, e] of [[74, 1], [40, -1]]) {
    const v = V(S - back, e * (t.at(S - back, 0, a).w + 2.9), 0);
    const yaw = t.at(S - back, 0, a).yaw + Math.PI;
    board(warn, 2.6, 2.6, v.x, v.y + 3.4, v.z, yaw, 0.6);
    up.push(paint(new THREE.CylinderGeometry(0.08, 0.08, 4, 8).translate(v.x + a.tx * 0.1, v.y + 1.6, v.z + a.tz * 0.1), '#c8331c', { rough: 0.6 }));
    glow.push(paint(new THREE.SphereGeometry(0.34, 12, 9).scale(1, 1.2, 1).translate(v.x, v.y + 5.1, v.z), '#ffb457', { rough: 0.5, glow: 2.2 }));
  }

  return { group, inner, up, glow, hoops, tag, warn, spouts };
}
