// 花火神社的祕密水道：從大井（shaft.js）掉到底之後，沿著石頭水道一路開回地面。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, mulberry, noise2, smooth } from '../sim/world.js';
import { patchMaterial } from './env.js';
import { canvasTexture } from './kit.js';
import { lightAt } from './ground.js';
import { paint, solidMaterial } from './solid.js';
import { Skin } from './skin.js';
import { shaft, shaftLamps, well, WELL } from './shaft.js';
import { beams, clear, pour, Sheet } from './wet.js';

const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
const RIB = 12; // 每幾公尺一道水泥環
const WATER = 0.12; // 水面比路面低多少

/** s0 路斷掉的地方　p1 進水管　q1 出水管　s1 回到地面 */
export function span(sim) {
  const { track: t, map } = sim;
  const [s0, s1] = map.under.map((u) => u * t.length);
  let q1 = s1;
  while (t.at(q1, 0, {}).y > -7.9) q1 -= 1;
  return { s0, s1, p1: s0 + WELL.mouth, q1 };
}

/** 地面要挖開的地方。長方形：[x, z, tx, tz, 半長, 半寬]；半寬 0 的是圓，半長就是半徑 */
export function openings(sim) {
  const { s1, q1 } = span(sim);
  const a = {};
  const box = (from, to, w) => (sim.track.at((from + to) / 2, 0, a), [a.x, a.z, a.tx, a.tz, (to - from) / 2, w ?? a.w + 2.6]);
  const W = well(sim);
  const out = [[W.x, W.z, W.t[0], W.t[1], WELL.r, 0]];
  const n = Math.ceil((s1 - q1) / 10);
  for (let i = 0; i < n; i++) out.push(box(lerp(q1, s1, i / n) - 0.3, lerp(q1, s1, (i + 1) / n) + 0.3, 10.9));
  out.push(box(s1 - 0.2, s1 + 9));
  return out;
}

/** 水管的斷面：剛進去比較窄、比較高，中間變寬，兩邊各有一條水道 */
function section(sim) {
  const { track: t } = sim;
  const S = span(sim);
  const a = {};
  const b = {};
  return {
    ...S,
    at(s) {
      t.at(s, 0, a);
      t.at(s, 1, b);
      const open = smooth(S.p1 + 2, S.p1 + 24, s) * smooth(S.q1 - 4, S.q1 - 26, s);
      const H = lerp(8.2, WELL.high, smooth(S.p1 + 34, S.p1, s)) - 0.9 * smooth(S.q1 - 20, S.q1, s);
      const end = s < (S.p1 + S.q1) / 2 ? WELL.half : a.w + 3.15;
      return { s, px: a.x, y: a.y, pz: a.z, tx: a.tx, tz: a.tz, w: a.w, bank: a.y - b.y, open, H, R: lerp(end, a.w + 6.4, open) };
    },
  };
}
/** 斷面上的點：o 橫向、y 比路面高多少 */
const pt = (P, o, y) => {
  const e = clamp(o, -P.w - 3, P.w + 3);
  return [P.px - P.tz * o, P.y - P.bank * e * clamp(1 - y / 5, 0, 1) + y, P.pz + P.tx * o];
};
/** 牆：v 從 0（右邊牆腳）到 1（左邊牆腳） */
const wall = (P, v, k = 1) => {
  const g = v * Math.PI;
  const c = Math.cos(g);
  const foot = -0.6 * P.open - 0.4;
  return pt(P, Math.sign(c) * Math.abs(c) ** 0.62 * P.R * k, foot + (P.H * k - foot) * Math.sin(g) ** 0.72);
};

export function sewerLamps(d) {
  const S = section(d.sim);
  const put = (P, o, y, r, c) => { const [x, h, z] = pt(P, o, y); d.lamp(x, h, z, r, c); };
  shaftLamps(d);
  let i = 0;
  for (let s = S.p1 + 2; s < S.q1; s += RIB / 2, i++) {
    const P = S.at(s);
    if (i % 2 === 0) put(P, (i % 4 ? 1 : -1) * (P.w + 1.5), 4.4, 10, '#7d5432');
    if (i % 2 && P.open > 0.6) for (const e of [-1, 1]) put(P, e * (P.w + 4), -0.4, 7.5, '#1f86a8'); // 只照亮水邊，牆面留在暗處
  }
}

export function sewer(d) {
  const { sim, q, lamps } = d;
  const { track: t, waves: land } = sim;
  const S = section(sim);
  const { s1, p1, q1 } = S;
  const group = new THREE.Group();
  const inner = new THREE.Group(); // 只有在附近才畫
  group.add(inner);
  const rnd = mulberry(404);
  const C = (h) => new THREE.Color(h);
  const lit = (skin) => {
    const g = skin.build();
    const out = [];
    for (let i = 0; i < skin.pos.length; i += 3) lightAt(lamps, skin.pos[i], skin.pos[i + 1], skin.pos[i + 2], out);
    return g.setAttribute('aL', f32(out, 3));
  };

  /* ---------------- 水管內壁：上了釉的大磚、水泥環、往前跑的噴漆箭頭 */
  const n = Math.round((q1 - p1) / 2);
  const A = [22, 28, 34][q.level];
  const arc = 27;
  const tube = lit(new Skin().grid(n, A, (i, k) => {
    const s = lerp(p1, q1, i / n);
    const v = k / A;
    return { p: wall(S.at(s), v), u: [s - p1, v * arc] };
  }));
  const brick = new THREE.Mesh(
    tube,
    patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide }), {
      key: 'sewer',
      vertPars: 'attribute vec2 aU; attribute vec3 aL; varying vec2 vU; varying vec3 vL;',
      vert: 'vU = aU; vL = aL;',
      fragPars: 'varying vec2 vU; varying vec3 vL; float gRo; vec3 gG; float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
      color: /* glsl */ `{
        float s = vU.x, a = vU.y, foot = min(a, ${arc.toFixed(1)} - a);
        float px = max(fwidth(s), fwidth(a));
        float n1 = texture2D(uNoise, vec2(s * 0.019, a * 0.05)).r;
        float n2 = texture2D(uNoise, vec2(s * 0.11, a * 0.13)).b;
        float row = floor(a / 0.62);
        vec2 b = vec2(s / 1.5 + 0.5 * mod(row, 2.0), a / 0.62), f = fract(b);
        float id = h1(floor(b));
        float seam = smoothstep(0.0, 0.05 + px, min(min(f.x, 1.0 - f.x) * 1.5, min(f.y, 1.0 - f.y) * 0.62));
        seam = mix(seam, 0.86, smoothstep(0.12, 0.4, px));
        id = mix(id, 0.5, smoothstep(0.3, 0.9, px));
        vec3 c = mix(vec3(0.105, 0.150, 0.215), vec3(0.200, 0.262, 0.345), id * 0.6 + n1 * 0.5);
        c = mix(c, vec3(0.42, 0.30, 0.19), step(0.86, id) * 0.6);
        c *= 0.42 + 0.58 * seam;
        c *= 1.0 - 0.14 * smoothstep(0.52, 0.72, texture2D(uNoise, vec2(s * 0.16, a * 0.012)).r);
        // 牆腳貼一圈小磁磚：白的、淺藍的，最上面一條深藍
        float til = smoothstep(2.30 + px, 2.30, foot);
        vec2 tc = vec2(s, foot) / 0.42, tf = fract(tc);
        float tid = mix(h1(floor(tc) + 7.0), 0.5, smoothstep(0.08, 0.35, px));
        float tg = mix(smoothstep(0.0, 0.08 + px * 2.0, min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y))), 0.85, smoothstep(0.08, 0.35, px));
        vec3 tcol = mix(vec3(0.30, 0.52, 0.58), vec3(0.52, 0.66, 0.68), step(0.45, tid) * 0.7 + tid * 0.3);
        tcol = mix(tcol, vec3(0.05, 0.20, 0.40), smoothstep(1.88 - px, 1.88 + px, foot));
        c = mix(c, tcol * (0.7 + 0.3 * tg), til);
        gRo = mix(0.42, 0.22, til);
        // 一道一道朱紅的木拱
        float r = abs(fract(s / ${RIB.toFixed(1)}) - 0.5) * ${RIB.toFixed(1)};
        float rib = smoothstep(${(RIB / 2 - 0.62).toFixed(2)}, ${(RIB / 2 - 0.5).toFixed(2)}, r);
        c = mix(c * (1.0 - 0.35 * smoothstep(${(RIB / 2 - 1.6).toFixed(2)}, ${(RIB / 2 - 0.62).toFixed(2)}, r)), vec3(0.400, 0.075, 0.040) * (0.75 + 0.5 * n2), rib);
        // 噴漆：一格一格往前跑的箭頭，兩邊牆上都有
        float zone = step(0.5, fract(s / 48.0 + step(${(arc / 2).toFixed(1)}, a) * 0.5)) * (1.0 - rib);
        float y = foot - 6.0;
        float x = s - uTime * 9.0;
        float cell = fract((x + abs(y) * 0.9) / 3.0);
        float ar = smoothstep(0.0, 0.05, cell) * smoothstep(0.42, 0.37, cell) * smoothstep(1.25, 1.1, abs(y)) * zone;
        vec3 hue = mod(floor(s / 24.0), 2.0) < 0.5 ? vec3(1.0, 0.72, 0.12) : vec3(0.30, 0.88, 1.0);
        gG = hue * ar * (0.55 + 0.45 * n2) * 0.55 + vec3(0.02, 0.10, 0.14) * smoothstep(2.6, 0.2, foot) * 0.5; // 水底的光淡淡暈到牆腳
        diffuseColor.rgb = c; }`,
      rough: 'roughnessFactor = gRo;',
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (vL + vec3(0.010, 0.017, 0.029)) + gG;',
    }),
  );
  brick.castShadow = true;
  inner.add(brick);

  /* ---------------- 兩邊的水道 */
  const bake = (x, y, z, out) => lightAt(lamps, x, y, z, out);
  const W = new Sheet();
  const F = new Skin();
  const conc = C('#857c70');
  const [w0, w1] = [p1 + 3, q1 - 5];
  const m = Math.round((w1 - w0) / 2.5);
  for (const e of [-1, 1]) {
    W.grid(m, 2, (i, k) => {
      const P = S.at(lerp(w0, w1, i / m));
      const o = e * lerp(P.w + 2.3, P.R + 0.2, k / 2);
      return { p: pt(P, o, WATER * P.open - 0.06), a: [P.s, o, k - 1, 0], t: [P.tx, P.tz] };
    }, bake);
    // 路緣到水面之間的水泥岸，再往下是水道的底
    F.grid(n, 3, (i, k) => {
      const P = S.at(lerp(p1, q1, i / n));
      return { p: pt(P, e * [P.w + 2, P.w + 2.75, P.w + 2.8, P.R + 0.3][k], [-0.05, 0.3 * P.open - 0.05, -0.6 * P.open - 0.1, -0.6 * P.open - 0.1][k]), c: conc };
    });
  }
  inner.add(new THREE.Mesh(W.build(), clear({ lamps: [p1, RIB, 9.3, 6.3] })));
  const spill = pour();
  const pit = shaft(d, spill);
  group.add(pit.group);
  inner.add(pit.inner);

  const out = pit.hoops; // 水管裡的東西
  const { up, glow, tag, warn } = pit; // 地面上看得到的東西
  out.push(paint(F.build(), null, { rough: 0.75 }));
  const place = (g, P, o, y, yaw = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(P.tx, P.tz) + yaw).setPosition(...pt(P, o, y)));

  /* 兩邊牆上的紙燈籠 */
  for (let s = p1 + RIB; s < q1 - 1; s += RIB) {
    const P = S.at(s);
    for (const v of [0.3, 0.7]) {
      const [x, y, z] = wall(P, v, 0.945);
      glow.push(paint(new THREE.SphereGeometry(0.46, 12, 9).scale(1, 1.3, 1).translate(x, y - 0.62, z), '#ffb65e', { rough: 0.5, glow: 2.6 }));
      for (const e of [-1, 1]) out.push(paint(new THREE.CylinderGeometry(0.25, 0.25, 0.14, 12).translate(x, y - 0.62 + e * 0.6, z), '#2a2026', { rough: 0.5 }));
    }
  }
  /* 牆上的木桶水口，水嘩啦啦流下來 */
  const fall = new Sheet();
  const spouts = pit.spouts; // 水沖到底的地方，會一直冒水霧
  let side = 1;
  for (let s = p1 + 30; s < q1 - 30; s += 23) {
    side = -side;
    const P = S.at(s);
    if (P.open < 0.8) continue;
    const y = 3.1;
    // 牆是弧形的：水管口要伸到最上緣那一點的外面，整個圓才看得到
    const foot = -0.6 * P.open - 0.4;
    const o = side * (P.R * Math.sqrt(1 - ((y + 1.5 - foot) / (P.H - foot)) ** (2 / 0.72)) ** 0.62 - 0.35);
    const rot = (g) => place(g.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2), P, o, y);
    out.push(paint(rot(new THREE.TorusGeometry(1.25, 0.26, 8, 22)), '#c8331c', { rough: 0.5 }), paint(rot(new THREE.CylinderGeometry(1.4, 1.4, 2.6, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, -1.3)), '#8a5632', { rough: 0.8 }), paint(rot(new THREE.CircleGeometry(1.25, 22).translate(0, 0, 0.05)), '#0a1318', { rough: 1 }));
    const seed = rnd();
    fall.grid(12, 8, (i, k) => {
      const f = i / 12;
      const z = (k / 8 - 0.5) * lerp(1.9, 2.7, f);
      const Q = S.at(s + z);
      return { p: pt(Q, o - side * (0.1 + 1.5 * Math.sqrt(f)), y - 0.75 - f * 3.0), a: [f, k / 4 - 1, 3, seed] };
    }, bake);
    const [x, h, z] = pt(P, o - side * 1.7, 0);
    spouts.push([x, h, z, 0.7]);
  }
  if (fall.idx.length) inner.add(new THREE.Mesh(fall.build(), spill));

  /* 人孔：街上的光從頭頂照下來 */
  const beam = [];
  for (let s = p1 + 26; s < q1 - 20; s += 35) {
    const P = S.at(s);
    const [x, y, z] = pt(P, 0, P.H - 0.1);
    out.push(paint(new THREE.CylinderGeometry(1.25, 1.25, 2.4, 20, 1, true).translate(x, y + 0.9, z), '#59605c', { rough: 0.9 }), paint(new THREE.TorusGeometry(1.3, 0.2, 6, 22).rotateX(Math.PI / 2).translate(x, y - 0.12, z), '#a3a89f', { rough: 0.7 }));
    glow.push(paint(new THREE.CircleGeometry(1.24, 20).rotateX(Math.PI / 2).translate(x, y + 1.6, z), '#cfe4ff', { rough: 1, glow: 2.6 }));
    for (let i = 0; i < 5; i++) out.push(paint(new THREE.BoxGeometry(0.09, 0.09, 2.5).translate(x - 1 + i * 0.5, y + 1.3, z), '#2b3033', { rough: 0.5 }));
    beam.push([x, y, z, P.y + 0.05, 1.1, 2.6]);
  }
  const sky = beams(beam, '#9ecbff', 0.17);
  if (sky) inner.add(sky);

  /* 漂在水上的水球，和在旁邊繞圈圈的錦鯉 */
  {
    const spots = [];
    const pond = [];
    for (let s = p1 + 26, i = 0; s < q1 - 26; s += 6 + rnd() * 5, i++) {
      const P = S.at(s);
      if (P.open < 0.9) continue;
      const e = i % 2 ? 1 : -1;
      const o = e * lerp(P.w + 4.1, P.R - 2.0, rnd());
      if (i % 3 === 2) spots.push([pt(P, o, WATER + 0.16), rnd() * 6.28, 0.5 + rnd() * 0.2]);
      else pond.push([pt(P, o, WATER + 0.02), rnd() * 6.28, 1.0 + rnd() * 0.5]);
    }
    const M = new THREE.Matrix4();
    const Y = new THREE.Vector3(0, 1, 0);
    const lay = (geo, list, pal, key, vert, lift) => {
      const im = new THREE.InstancedMesh(geo, patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }), { key, vertPars: 'uniform float uTime;', vert, emissive: `totalEmissiveRadiance += diffuseColor.rgb * ${lift};` }), list.length);
      list.forEach(([p, yaw, k], i) => {
        im.setMatrixAt(i, M.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromAxisAngle(Y, yaw), new THREE.Vector3(k, k, k)));
        im.setColorAt(i, C(pal[i % pal.length]));
      });
      im.computeBoundingSphere();
      im.boundingSphere.radius += 4;
      inner.add(im);
    };
    const ball = mergeGeometries([
      paint(new THREE.SphereGeometry(1, 20, 14), '#ffffff', { rough: 0.2 }),
      ...[0.35, -0.1, -0.5].map((h) => paint(new THREE.TorusGeometry(Math.sqrt(1 - h * h), 0.055, 5, 26).rotateX(Math.PI / 2).translate(0, h, 0), '#fff2b0', { rough: 0.3 })),
      paint(new THREE.ConeGeometry(0.14, 0.3, 8).translate(0, 1.05, 0), '#ffffff', { rough: 0.3 }),
    ]);
    lay(ball, spots, ['#ff5a6e', '#3fa8e8', '#ffc23a', '#7ccf5a', '#b06ae0'], 'yoyo', '{ float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z; float r = 0.20 * sin(uTime * 1.7 + ph); transformed.xy = mat2(cos(r), sin(r), -sin(r), cos(r)) * transformed.xy; transformed.y += 0.10 * sin(uTime * 2.2 + ph); }', '0.34');
    // 錦鯉：身體胖胖的，尾巴左右擺，繞著小圈圈游
    const body = new THREE.SphereGeometry(1, 16, 12);
    {
      const q = body.attributes.position;
      const col = [];
      const c = new THREE.Color();
      for (let i = 0; i < q.count; i++) {
        const [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)];
        const taper = lerp(0.24, 1, smooth(-1.05, 0.35, z));
        q.setXYZ(i, x * 0.30 * taper, y * 0.20 * taper, z * 0.86);
        c.set(y > -0.1 && noise2(x * 1.3 + 9, z * 1.9 + 3) > -0.05 ? '#f0481e' : '#fff6ea'); // 白底紅斑
        col.push(c.r, c.g, c.b);
      }
      body.setAttribute('color', f32(col, 3)).computeVertexNormals();
    }
    const fin = (r, from, to, x, z) => paint(new THREE.CircleGeometry(r, 7, from, to).rotateX(-Math.PI / 2).translate(x, 0.02, z), '#ffd9c4', { rough: 0.4 });
    const koi = mergeGeometries([
      paint(body, null, { rough: 0.3 }),
      fin(0.62, Math.PI / 2 - 0.62, 1.24, 0, -0.66), // 尾巴
      ...[-1, 1].map((e) => fin(0.36, e > 0 ? 0.1 : Math.PI - 1.0, 0.9, e * 0.2, 0.28)),
      ...[-1, 1].map((e) => paint(new THREE.SphereGeometry(0.035, 6, 5).translate(e * 0.17, 0.08, 0.66), '#1a1216', { rough: 0.2 })),
    ]);
    lay(koi, pond, ['#ffffff'], 'koi', `{
      float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z, dir = sin(ph * 9.0) > 0.0 ? 1.0 : -1.0;
      transformed.x += 0.16 * sin(uTime * 5.0 + ph - transformed.z * 2.6) * smoothstep(0.7, -1.0, transformed.z); // 擺尾
      float an = (uTime * 0.42 + ph) * dir, r = 1.15;
      transformed.x += r * -dir;
      mat2 m = mat2(cos(an), -sin(an), sin(an), cos(an));
      transformed.xz = m * transformed.xz;
      transformed.y += 0.03 * sin(uTime * 1.3 + ph); }`, '0.3');
  }

  const ground = (x, z) => land.baseAt(x, z);
  /* 水道口：一圈朱紅和米白相間的木框 */
  {
    const K = new Skin();
    K.grid(3, A, (i, k) => ({ p: wall(S.at(p1 + [0, 0, 2, 6][i]), k / A, i ? 1.075 : 1), c: C(i ? '#8c8276' : '#b0a698') }));
    out.push(paint(K.build(), null, { rough: 0.85, glow: 0.05 }));
    const P = S.at(p1 - 0.1);
    const path = [];
    for (let k = 0; k <= 40; k++) path.push(new THREE.Vector3(...wall(P, k / 40, 1.04)));
    const curve = new THREE.CatmullRomCurve3(path);
    for (let k = 0; k < 22; k++) {
      const part = new THREE.CatmullRomCurve3(Array.from({ length: 5 }, (_, j) => curve.getPoint((k + j / 4) / 22)));
      out.push(paint(new THREE.TubeGeometry(part, 5, 0.42, 8), k % 2 ? '#f2dfbd' : '#d8391f', { rough: 0.5, glow: k % 2 ? 0.5 : 0.7 }));
    }
  }
  /* 水道的出口：一整面石牆，中間是拱門，外面一圈木框 */
  const portal = (s, dir, half, crest) => {
    const P = S.at(s);
    const seg = 24;
    const o3 = (p, z) => [p[0] + P.tx * z, p[1], p[2] + P.tz * z];
    const K = new Skin();
    const rim = (v) => {
      const p = wall(P, v);
      const o = -(p[0] - P.px) * P.tz + (p[2] - P.pz) * P.tx;
      return [clamp(o * 1.45, -half, half), v < 0.12 || v > 0.88 ? lerp(P.y - 1.8, crest, Math.min(v, 1 - v) / 0.12) : crest];
    };
    const edge = (v) => { const [o, y] = rim(v); return [P.px - P.tz * o, y, P.pz + P.tx * o]; };
    K.grid(1, seg, (i, k) => ({ p: o3(i ? edge(k / seg) : wall(P, k / seg), dir * 0.5), c: C('#a59c90') }));
    K.grid(1, seg, (i, k) => ({ p: o3(wall(P, k / seg), i ? dir * 0.5 : -dir * 0.4), c: C('#6d645a') }));
    K.grid(1, seg, (i, k) => ({ p: o3(edge(k / seg), i ? dir * 0.5 : -dir * 1.4), c: C('#b0a698') }));
    up.push(paint(K.build(), null, { rough: 0.85 }));
    const path = [];
    for (let k = 0; k <= 40; k++) path.push(new THREE.Vector3(...o3(wall(P, k / 40, 1.045), dir * 0.62)));
    const curve = new THREE.CatmullRomCurve3(path);
    for (let k = 0; k < 20; k++) {
      const part = new THREE.CatmullRomCurve3(Array.from({ length: 5 }, (_, j) => curve.getPoint((k + j / 4) / 20)));
      up.push(paint(new THREE.TubeGeometry(part, 5, 0.24, 7), k % 2 ? '#f2dfbd' : '#d8391f', { rough: 0.5, glow: 0.25 }));
    }
    return P;
  };
  portal(q1, 1, 10.6, 0.96);

  /* 出口的引道：兩邊擋土牆，牆頂一條燈 */
  const m2 = Math.round((s1 - q1) / 2.4);
  const T = new Skin();
  const L2 = [new Skin(), new Skin()];
  for (const e of [-1, 1]) {
    T.grid(m2, 5, (i, k) => {
      const P = S.at(lerp(q1, s1 + 0.5, i / m2));
      const o = e * [P.w + 3.1, P.w + 3.1, P.w + 3.1, P.w + 3.6, P.w + 3.6, 11.8][k];
      const [X, , Z] = pt(P, o, 0);
      const g = ground(X, Z);
      const low = P.y - 0.9;
      return { p: [X, Math.max(low, [low, g - 0.3, g + 0.95, g + 0.95, g + 0.08, g + 0.05][k]), Z], c: C(k < 1 ? '#6a6058' : k < 4 ? '#a89e92' : '#7a7466') };
    });
    L2[e < 0 ? 0 : 1].grid(m2, 1, (i, k) => {
      const P = S.at(lerp(q1, s1 + 0.5, i / m2));
      const [X, , Z] = pt(P, e * (P.w + 3.06), 0);
      return { p: [X, ground(X, Z) + (k ? 0.8 : 0.6), Z] };
    });
  }
  up.push(paint(T.build(), null, { rough: 0.85, metal: 12 / 255 }), paint(L2[0].build(), '#ffb257', { rough: 0.3, glow: 2.4 }), paint(L2[1].build(), '#ffb257', { rough: 0.3, glow: 2.4 }));

  /* 出口前的燈牌 */
  const exit = canvasTexture(512, 160, () => {});
  {
    const P = S.at(q1 - 16);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2), patchMaterial(new THREE.MeshStandardMaterial({ map: exit, emissive: '#ffffff', emissiveMap: exit, emissiveIntensity: 0.8, roughness: 0.6 }), { key: 'banner' }));
    b.position.set(...pt(P, 0, P.H - 1.75));
    b.rotation.y = Math.atan2(P.tx, P.tz) + Math.PI;
    inner.add(b);
  }

  const add = (to, list, mat, shadow) => {
    if (!list.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(list), mat);
    mesh.castShadow = mesh.receiveShadow = shadow;
    to.add(mesh);
  };
  add(inner, out, solidMaterial(true), false);
  add(group, up, solidMaterial(true), true);
  add(group, glow, solidMaterial(true), false);
  group.userData.inner = inner;
  group.userData.spouts = spouts;
  group.userData.draw = (font) => {
    const wood = (g, w, h, b) => {
      g.fillStyle = '#4a2414';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#e8b04a';
      g.fillRect(b, b, w - b * 2, h - b * 2);
      g.fillStyle = '#9c1f14';
      g.fillRect(b * 1.7, b * 1.7, w - b * 3.4, h - b * 3.4);
      g.fillStyle = '#fff0cf';
    };
    draw(tag, font, (g, w, h) => {
      wood(g, w, h, 14);
      g.font = `900 120px ${font}`;
      g.fillText('往下跳囉', w * 0.40, h * 0.53);
      g.fillStyle = '#ffc94a';
      for (const y of [58, 112]) { g.beginPath(); for (const [x, z] of [[760, 0], [816, 44], [872, 0], [872, 34], [816, 78], [760, 34]]) g.lineTo(x, y + z); g.fill(); }
    });
    draw(warn, font, (g, w, h) => {
      wood(g, w, h, 10);
      g.font = `900 72px ${font}`;
      g.fillText('前面', w / 2, h * 0.34);
      g.fillText('沒路', w / 2, h * 0.67);
    });
    draw(exit, font, (g, w, h) => {
      wood(g, w, h, 8);
      g.font = `900 92px ${font}`;
      g.fillText('出口', w * 0.38, h * 0.54);
      g.fillStyle = '#ffc94a';
      g.beginPath();
      for (const [x, y] of [[360, 82], [400, 36], [440, 82], [414, 82], [414, 124], [386, 124], [386, 82]]) g.lineTo(x, y);
      g.fill();
    });
  };
  group.userData.draw('sans-serif');
  return group;
}

function draw(tex, font, fn) {
  const g = tex.image.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fn(g, tex.image.width, tex.image.height);
  tex.needsUpdate = true;
}
