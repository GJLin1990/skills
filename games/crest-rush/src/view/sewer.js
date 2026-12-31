// 城市的地下水道：從大豎井（shaft.js）掉到底之後，沿著大排水管一路開回街上。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, mulberry, noise2, smooth } from '../sim/world.js';
import { patchMaterial } from './env.js';
import { canvasTexture } from './kit.js';
import { lightAt } from './ground.js';
import { paint, solidMaterial } from './solid.js';
import { Skin } from './skin.js';
import { shaft, shaftLamps, well, WELL } from './shaft.js';
import { CAUSTIC, clear, pour, Sheet } from './wet.js';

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
    if (i % 2 === 0) put(P, (i % 4 ? 1 : -1) * (P.w + 1.5), 4.4, 11, '#c98a52');
    if (i % 2 && P.open > 0.6) for (const e of [-1, 1]) put(P, e * (P.w + 4), 0.2, 13, '#2fb4ee');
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
      fragPars: 'varying vec2 vU; varying vec3 vL; float gRo; vec3 gG; float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }' + CAUSTIC,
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
        // 水泥環
        float r = abs(fract(s / ${RIB.toFixed(1)}) - 0.5) * ${RIB.toFixed(1)};
        float rib = smoothstep(${(RIB / 2 - 0.62).toFixed(2)}, ${(RIB / 2 - 0.5).toFixed(2)}, r);
        c = mix(c * (1.0 - 0.35 * smoothstep(${(RIB / 2 - 1.6).toFixed(2)}, ${(RIB / 2 - 0.62).toFixed(2)}, r)), vec3(0.34, 0.35, 0.34) * (0.75 + 0.4 * n2), rib);
        // 噴漆：一格一格往前跑的箭頭，兩邊牆上都有
        float zone = step(0.5, fract(s / 48.0 + step(${(arc / 2).toFixed(1)}, a) * 0.5)) * (1.0 - rib);
        float y = foot - 6.0;
        float x = s - uTime * 9.0;
        float cell = fract((x + abs(y) * 0.9) / 3.0);
        float ar = smoothstep(0.0, 0.05, cell) * smoothstep(0.42, 0.37, cell) * smoothstep(1.25, 1.1, abs(y)) * zone;
        vec3 hue = mod(floor(s / 24.0), 2.0) < 0.5 ? vec3(1.0, 0.72, 0.12) : vec3(0.30, 0.88, 1.0);
        gG = hue * ar * (0.55 + 0.45 * n2) * 0.75 + vec3(0.03, 0.14, 0.19) * smoothstep(3.0, 0.4, foot) * 0.6;
        if (foot < 7.5) gG += vec3(0.20, 0.60, 0.72) * caustic(vec2(s * 0.62, foot * 0.9), uTime) * smoothstep(7.5, 0.6, foot) * (1.0 - 0.6 * rib) * 0.42; // 水光映在牆上
        diffuseColor.rgb = c; }`,
      rough: 'roughnessFactor = gRo;',
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (vL * 1.2 + vec3(0.022, 0.034, 0.055)) + gG;',
    }),
  );
  brick.castShadow = true;
  inner.add(brick);

  /* ---------------- 兩邊的水道 */
  const bake = (x, y, z, out) => lightAt(lamps, x, y, z, out);
  const W = new Sheet();
  const F = new Skin();
  const conc = C('#7c827e');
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

  /* 燈籠一樣的防爆燈，掛在水泥環上 */
  for (let s = p1 + RIB; s < q1 - 1; s += RIB) {
    const P = S.at(s);
    for (const v of [0.3, 0.7]) {
      const [x, y, z] = wall(P, v, 0.955);
      glow.push(paint(new THREE.SphereGeometry(0.27, 10, 8).scale(1, 1.25, 1).translate(x, y - 0.35, z), '#ffc06a', { rough: 0.4, glow: 5 }));
      out.push(paint(new THREE.CylinderGeometry(0.34, 0.22, 0.24, 10).translate(x, y + 0.02, z), '#3a4144', { rough: 0.5, metal: 0.5 }));
      for (const g of [0, 1, 2]) out.push(paint(new THREE.TorusGeometry(0.36, 0.028, 4, 14).rotateY((g / 3) * Math.PI).translate(x, y - 0.35, z), '#2c3235', { rough: 0.5, metal: 0.5 }));
    }
  }
  /* 天花板上的管線 */
  for (const [v, r, col] of [[0.415, 0.34, '#d7a02e'], [0.385, 0.2, '#b8503a'], [0.6, 0.26, '#4f93a0']]) {
    const pts = [];
    for (let s = p1 + 0.5; s <= q1; s += 4) pts.push(new THREE.Vector3(...wall(S.at(s), v, 0.94)));
    out.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, r, [5, 7, 8][q.level]), col, { rough: 0.45, metal: 0.25 }));
    for (let i = 1; i < pts.length - 1; i += 2) {
      const D = pts[i + 1].clone().sub(pts[i]).normalize();
      out.push(paint(new THREE.CylinderGeometry(r * 1.45, r * 1.45, 0.3, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D)).translate(pts[i].x, pts[i].y, pts[i].z), '#59625f', { rough: 0.5, metal: 0.4 }));
    }
  }
  /* 牆上的大水管，水嘩啦啦流下來 */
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
    out.push(paint(rot(new THREE.TorusGeometry(1.25, 0.26, 8, 22)), '#8d938c', { rough: 0.8 }), paint(rot(new THREE.CylinderGeometry(1.4, 1.4, 2.6, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, -1.3)), '#767d7b', { rough: 0.7 }), paint(rot(new THREE.CircleGeometry(1.25, 22).translate(0, 0, 0.05)), '#0a1318', { rough: 1 }));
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
  const beam = { pos: [], nor: [], uv: [], idx: [] };
  for (let s = p1 + 26; s < q1 - 20; s += 35) {
    const P = S.at(s);
    const [x, y, z] = pt(P, 0, P.H - 0.1);
    out.push(paint(new THREE.CylinderGeometry(1.25, 1.25, 2.4, 20, 1, true).translate(x, y + 0.9, z), '#59605c', { rough: 0.9 }), paint(new THREE.TorusGeometry(1.3, 0.2, 6, 22).rotateX(Math.PI / 2).translate(x, y - 0.12, z), '#a3a89f', { rough: 0.7 }));
    glow.push(paint(new THREE.CircleGeometry(1.24, 20).rotateX(Math.PI / 2).translate(x, y + 1.6, z), '#cfe4ff', { rough: 1, glow: 2.6 }));
    for (let i = 0; i < 5; i++) out.push(paint(new THREE.BoxGeometry(0.09, 0.09, 2.5).translate(x - 1 + i * 0.5, y + 1.3, z), '#2b3033', { rough: 0.5 }));
    const at = beam.pos.length / 3;
    for (let i = 0; i <= 20; i++) {
      const g = (i / 20) * Math.PI * 2;
      const [cx, cz] = [Math.cos(g), Math.sin(g)];
      beam.pos.push(x + cx * 1.1, y, z + cz * 1.1, x + cx * 2.6, P.y + 0.05, z + cz * 2.6);
      beam.nor.push(cx, 0, cz, cx, 0, cz);
      beam.uv.push(0, 1);
      if (i < 20) beam.idx.push(at + i * 2, at + i * 2 + 1, at + i * 2 + 2, at + i * 2 + 1, at + i * 2 + 3, at + i * 2 + 2);
    }
  }
  if (beam.idx.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(beam.pos, 3)).setAttribute('normal', f32(beam.nor, 3)).setAttribute('aD', f32(beam.uv, 1));
    g.setIndex(beam.idx);
    const b = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float aD; varying float vD; varying vec3 vN, vW; void main() { vD = aD; vN = normal; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      // 邊緣柔和，靠近鏡頭就淡掉，開進去不會一片白
      fragmentShader: `varying float vD; varying vec3 vN, vW; void main() { vec3 v = vW - cameraPosition; float d = length(v.xz); float e = abs(dot(normalize(vN.xz), v.xz / max(d, 0.01)));
        gl_FragColor = vec4(vec3(0.62, 0.80, 1.0) * 0.17 * e * e * pow(1.0 - vD, 1.4) * smoothstep(5.0, 16.0, d) * smoothstep(120.0, 60.0, d), 1.0); }`,
    }));
    b.renderOrder = 7;
    inner.add(b);
  }

  /* 漂在水上的小鴨鴨 */
  {
    const g = mergeGeometries([
      paint(new THREE.SphereGeometry(0.62, 14, 10).scale(1, 0.72, 1.28).translate(0, 0.28, 0), '#ffcf2e', { rough: 0.35 }),
      paint(new THREE.ConeGeometry(0.34, 0.7, 10).rotateX(-1.0).translate(0, 0.62, -0.78), '#ffcf2e', { rough: 0.35 }),
      paint(new THREE.SphereGeometry(0.44, 14, 10).translate(0, 1.0, 0.5), '#ffd640', { rough: 0.35 }),
      paint(new THREE.SphereGeometry(0.2, 10, 8).scale(1.15, 0.42, 1.3).translate(0, 0.93, 0.98), '#ff7a1e', { rough: 0.35 }),
      ...[-1, 1].map((e) => paint(new THREE.SphereGeometry(0.075, 8, 6).translate(e * 0.2, 1.12, 0.85), '#15100c', { rough: 0.2 })),
      ...[-1, 1].map((e) => paint(new THREE.SphereGeometry(0.34, 10, 8).scale(0.32, 0.62, 1.1).translate(e * 0.6, 0.38, -0.1), '#f5b91c', { rough: 0.4 })),
    ]);
    const spots = [];
    for (let s = p1 + 26, i = 0; s < q1 - 26; s += 6 + rnd() * 5, i++) {
      const P = S.at(s);
      if (P.open < 0.9) continue;
      const e = i % 2 ? 1 : -1;
      spots.push([pt(P, e * lerp(P.w + 3.9, P.R - 1.7, rnd()), WATER - 0.14), Math.atan2(P.tx, P.tz) + (rnd() - 0.5) * 2.4, 1.25 + rnd() * 1.0]);
    }
    const duck = new THREE.InstancedMesh(
      g,
      patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }), {
        key: 'duck',
        vertPars: 'uniform float uTime;',
        vert: `{ float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z; float r = 0.16 * sin(uTime * 2.1 + ph); transformed.xy = mat2(cos(r), sin(r), -sin(r), cos(r)) * transformed.xy; transformed.y += 0.09 * sin(uTime * 2.7 + ph); }`,
        emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(0.34, 0.33, 0.26);',
      }),
      spots.length,
    );
    const M = new THREE.Matrix4();
    spots.forEach(([p, yaw, k], i) => duck.setMatrixAt(i, M.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(k, k, k))));
    duck.computeBoundingSphere();
    inner.add(duck);
  }

  const ground = (x, z) => land.baseAt(x, z);
  /* 水管從井壁伸出來的那一截，管口一圈黃黑警示色 */
  {
    const K = new Skin();
    K.grid(3, A, (i, k) => ({ p: wall(S.at(p1 + [0, 0, 2, 6][i]), k / A, i ? 1.075 : 1), c: C(i ? '#7f8782' : '#9ba19a') }));
    out.push(paint(K.build(), null, { rough: 0.85, glow: 0.05 }));
    const P = S.at(p1 - 0.1);
    const path = [];
    for (let k = 0; k <= 40; k++) path.push(new THREE.Vector3(...wall(P, k / 40, 1.04)));
    const curve = new THREE.CatmullRomCurve3(path);
    for (let k = 0; k < 22; k++) {
      const part = new THREE.CatmullRomCurve3(Array.from({ length: 5 }, (_, j) => curve.getPoint((k + j / 4) / 22)));
      out.push(paint(new THREE.TubeGeometry(part, 5, 0.42, 8), k % 2 ? '#1d1f22' : '#ffc21f', { rough: 0.45, glow: k % 2 ? 0 : 1.1 }));
    }
  }
  /* 水管的出口：一整面水泥牆，中間是拱門，外面一圈警示色 */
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
    K.grid(1, seg, (i, k) => ({ p: o3(i ? edge(k / seg) : wall(P, k / seg), dir * 0.5), c: C('#8f958f') }));
    K.grid(1, seg, (i, k) => ({ p: o3(wall(P, k / seg), i ? dir * 0.5 : -dir * 0.4), c: C('#5b615d') }));
    K.grid(1, seg, (i, k) => ({ p: o3(edge(k / seg), i ? dir * 0.5 : -dir * 1.4), c: C('#9ba19a') }));
    up.push(paint(K.build(), null, { rough: 0.85 }));
    const path = [];
    for (let k = 0; k <= 40; k++) path.push(new THREE.Vector3(...o3(wall(P, k / 40, 1.045), dir * 0.62)));
    const curve = new THREE.CatmullRomCurve3(path);
    for (let k = 0; k < 20; k++) {
      const part = new THREE.CatmullRomCurve3(Array.from({ length: 5 }, (_, j) => curve.getPoint((k + j / 4) / 20)));
      up.push(paint(new THREE.TubeGeometry(part, 5, 0.24, 7), k % 2 ? '#1d1f22' : '#ffc21f', { rough: 0.45, glow: k % 2 ? 0 : 0.9 }));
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
      return { p: [X, Math.max(low, [low, g - 0.3, g + 0.95, g + 0.95, g + 0.08, g + 0.05][k]), Z], c: C(k < 1 ? '#565d59' : k < 4 ? '#949a93' : '#5a5e66') };
    });
    L2[e < 0 ? 0 : 1].grid(m2, 1, (i, k) => {
      const P = S.at(lerp(q1, s1 + 0.5, i / m2));
      const [X, , Z] = pt(P, e * (P.w + 3.06), 0);
      return { p: [X, ground(X, Z) + (k ? 0.8 : 0.6), Z] };
    });
  }
  up.push(paint(T.build(), null, { rough: 0.85 }), paint(L2[0].build(), '#5dff9a', { rough: 0.3, glow: 4 }), paint(L2[1].build(), '#ffc64a', { rough: 0.3, glow: 4 }));

  /* 出口前的燈牌 */
  const exit = canvasTexture(512, 160, () => {});
  {
    const P = S.at(q1 - 16);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2), patchMaterial(new THREE.MeshStandardMaterial({ map: exit, emissive: '#ffffff', emissiveMap: exit, emissiveIntensity: 1.5, roughness: 0.5 }), { key: 'banner' }));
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
    draw(tag, font, (g, w, h) => {
      g.fillStyle = '#10241f';
      g.fillRect(0, 0, w, h);
      for (let i = -1; i < 22; i++) {
        g.fillStyle = i % 2 ? '#1d1f22' : '#ffc21f';
        for (const y of [0, h - 30]) { g.beginPath(); g.moveTo(i * 52, y); g.lineTo(i * 52 + 52, y); g.lineTo(i * 52 + 26, y + 30); g.lineTo(i * 52 - 26, y + 30); g.fill(); }
      }
      g.fillStyle = '#fff4d2';
      g.font = `900 112px ${font}`;
      g.fillText('前面沒路了', w * 0.40, h * 0.52);
      g.fillStyle = '#ffc21f';
      for (const y of [58, 104]) { g.beginPath(); for (const [x, z] of [[800, 0], [856, 44], [912, 0], [912, 34], [856, 78], [800, 34]]) g.lineTo(x, y + z); g.fill(); }
    });
    draw(warn, font, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#ffc21f';
      g.fillRect(0, 0, w, h);
      g.lineWidth = 12;
      g.strokeStyle = '#1d1f22';
      g.strokeRect(14, 14, w - 28, h - 28);
      g.fillStyle = '#1d1f22';
      g.font = `900 74px ${font}`;
      g.fillText('道路', w / 2, h * 0.33);
      g.fillText('中斷', w / 2, h * 0.68);
    });
    draw(exit, font, (g, w, h) => {
      g.fillStyle = '#04140d';
      g.fillRect(0, 0, w, h);
      g.lineWidth = 7;
      g.strokeStyle = '#5dff9a';
      g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = '#c9ffde';
      g.font = `900 92px ${font}`;
      g.fillText('出口', w * 0.38, h * 0.54);
      g.fillStyle = '#5dff9a';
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
