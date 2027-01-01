// 太平洋這一側：海、八拱橋、沿海小火車、竹筏和飛魚。
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, mulberry, noise2, smooth } from '../sim/world.js';
import { SKY_GLSL, U } from './env.js';
import { model, paint, solidMaterial } from './solid.js';
import { gorge } from './gorge.js';
import { range } from './range.js';

const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const eu = new THREE.Euler();
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
/** 海面的起伏：畫面和浮在上面的東西用同一條算式 */
export const swell = (x, z, t) => 0.24 * Math.sin(x * 0.085 + z * 0.03 - t * 0.9) + 0.15 * Math.sin(z * 0.12 - x * 0.05 + t * 1.25);

/* ------------------------------------------------------------ 海 */
export function ocean(sim) {
  const { waves: land } = sim;
  // 靠岸的格子細、越外面越粗，一張就鋪到天邊
  const axis = (a, b, step, far) => {
    const out = [];
    for (let v = a; v <= b; v += step) out.push(v);
    for (let v = b, k = step; v < far; k *= 1.5) out.push((v += k));
    return out;
  };
  const X = axis(118, 338, 5.5, 2200);
  const half = axis(0, 336, 6, 2200);
  const Z = [...half.slice(1).reverse().map((v) => -v), ...half];
  const pos = [];
  const dep = [];
  const idx = [];
  const W = X.length;
  Z.forEach((z, j) =>
    X.forEach((x, i) => {
      pos.push(x, 0, z);
      const inside = Math.abs(z) < 338 && x < 338;
      dep.push(inside ? -land.terrain(x, z) : 12);
      if (i < W - 1 && j < Z.length - 1) { const q = j * W + i; idx.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); }
    }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', f32(pos, 3)).setAttribute('aD', f32(dep, 1));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U },
    vertexShader: /* glsl */ `attribute float aD; varying float vD; varying vec3 vW; uniform float uTime;
      void main() { vD = aD; vW = position; vW.y += 0.24 * sin(vW.x * 0.085 + vW.z * 0.03 - uTime * 0.9) + 0.15 * sin(vW.z * 0.12 - vW.x * 0.05 + uTime * 1.25);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying float vD; varying vec3 vW; uniform sampler2D uNoise; uniform vec3 uHemi;
      ${SKY_GLSL}
      void main() {
        vec3 toF = vW - cameraPosition; float dist = length(toF); vec3 d = toF / dist;
        vec2 q = vW.xz;
        vec2 a0 = texture2D(uNoise, q * 0.0105 + uTime * vec2(-0.0042, 0.0016)).rg;
        vec2 a1 = texture2D(uNoise, q * 0.033 + uTime * vec2(-0.011, 0.006)).rg;
        vec2 a2 = texture2D(uNoise, q * 0.098 - uTime * vec2(0.013, 0.021)).rg;
        float calm = smoothstep(420.0, 60.0, dist); // 遠處的浪太細，攤平才不會閃
        vec2 n = (a0 - 0.5) * 0.30 + (a1 - 0.5) * 0.22 * (0.35 + 0.65 * calm) + (a2 - 0.5) * 0.16 * calm;
        vec3 N = normalize(vec3(n.x, 1.0, n.y));
        float dep = vD + vW.y;
        // 沙灘 → 土耳其藍 → 寶藍 → 太平洋的深藍
        vec3 c0 = vec3(0.50, 0.90, 0.80), c1 = vec3(0.055, 0.60, 0.66), c2 = vec3(0.020, 0.245, 0.52), c3 = vec3(0.012, 0.105, 0.30);
        vec3 body = mix(c0, c1, smoothstep(0.1, 2.0, dep));
        body = mix(body, c2, smoothstep(2.2, 7.5, dep + (a0.x - 0.5) * 3.0));
        body = mix(body, c3, smoothstep(8.0, 12.0, dep) * smoothstep(60.0, 320.0, vW.x - 190.0));
        vec3 lit = uSunCol * 0.20 + uHemi * 0.52;
        float crest = smoothstep(0.52, 0.72, a1.x * 0.55 + a0.x * 0.45);
        vec3 col = body * lit * (0.86 + 0.34 * crest);
        float f = 0.02 + 0.80 * pow(1.0 - max(dot(N, -d), 0.0), 5.0);
        vec3 r = reflect(d, N); r.y = abs(r.y) + 0.02;
        col = mix(col, skyBase(normalize(r)), f);
        // 太陽（月亮）灑在海上的碎光：鋪成寬寬一條，不用一點一點閃的
        col += uSunCol * 0.34 * pow(max(dot(normalize(r), uSun), 0.0), 90.0);
        // 浪花：一道一道往岸上推，還有外海零星的白浪
        float ed = dep * 0.9 + (a1.y - 0.5) * 1.5;
        float wv = fract(ed * 0.55 + uTime * 0.16);
        float line = smoothstep(0.0, 0.10, wv) * smoothstep(0.46, 0.14, wv) * smoothstep(2.6, 0.7, ed);
        float lace = smoothstep(0.30, 0.62, a2.x * 0.5 + a1.x * 0.5);
        float foam = max(smoothstep(0.62, 0.12, ed), line * 0.85) * (0.55 + 0.45 * lace);
        foam = max(foam, smoothstep(0.70, 0.78, a1.x * 0.62 + a2.y * 0.38) * calm * 0.42 * smoothstep(3.0, 7.0, dep));
        col = mix(col, lit * vec3(1.06, 1.08, 1.08), clamp(foam, 0.0, 1.0) * 0.92);
        gl_FragColor = vec4(aerial(col, d, dist), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.name = 'ocean';
  return m;
}

/* ------------------------------------------------------------ 八拱橋：一拱一拱像浪一樣 */
function bridge(sim) {
  const { map, track: t } = sim;
  const L = t.length;
  const [u0, u1] = [0.797, 0.859];
  const N = 8;
  const out = [];
  const a = {};
  const WALL = '#f2e7d3';
  for (let i = 0; i < N; i++) {
    const s0 = (u0 + ((u1 - u0) * i) / N) * L;
    const s1 = (u0 + ((u1 - u0) * (i + 1)) / N) * L;
    const n = 14;
    // 兩側的拱牆與拱底
    const pos = [];
    const idx = [];
    for (let k = 0; k <= n; k++) {
      const f = k / n;
      t.at(lerp(s0, s1, f), 0, a);
      const [w, y, x, z, tx, tz] = [a.w + 2.9, a.y, a.x, a.z, a.tx, a.tz];
      const e = Math.abs(f - 0.5) * 2; // 0 拱頂、1 橋墩
      const arch = e > 0.9 ? -9 : lerp(-1.2, y - 2.0, Math.sqrt(Math.max(0, 1 - (e / 0.9) ** 2)));
      for (const [o, yy] of [[-w, y - 0.5], [-w, arch], [-w + 0.9, arch], [w - 0.9, arch], [w, arch], [w, y - 0.5]]) pos.push(x - tz * o, yy, z + tx * o);
      if (k < n) for (let q = 0; q < 5; q++) { const b = k * 6 + q; idx.push(b, b + 1, b + 6, b + 1, b + 7, b + 6); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(pos, 3));
    g.setIndex(idx);
    const g2 = g.toNonIndexed();
    g2.computeVertexNormals();
    out.push(paint(g2, WALL, { rough: 0.8 }));
    // 橋墩尖尖的分水石
    for (const s of i ? [s0] : [s0, (u1 * L)]) {
      t.at(s, 0, a);
      for (const sd of [-1, 1]) out.push(paint(new THREE.CylinderGeometry(1.15, 1.5, 9.5, 10).translate(a.x - a.tz * sd * (a.w + 2.9), -1.2, a.z + a.tx * sd * (a.w + 2.9)), '#dccbb0', { rough: 0.85 }));
    }
  }
  // 欄杆：矮柱加一條跟著橋面起伏的扶手
  for (const sd of [-1, 1]) {
    const pts = [];
    const s0 = (u0 - 0.001) * L;
    const s1 = (u1 + 0.001) * L;
    const n = 120;
    for (let i = 0; i <= n; i++) {
      const s = lerp(s0, s1, i / n);
      t.at(s, 0, a);
      const o = sd * (a.w + 3.2);
      pts.push(new THREE.Vector3(a.x - a.tz * o, a.y + 1.42, a.z + a.tx * o));
      if (i % 3 === 0) out.push(paint(new THREE.BoxGeometry(0.3, 0.95, 0.3).rotateY(a.yaw).translate(pts.at(-1).x, a.y + 0.98, pts.at(-1).z), '#fff8ea', { rough: 0.7 }));
    }
    out.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.17, 6), '#e2703a', { rough: 0.5, glow: 0.25 }));
  }
  void map;
  const m = new THREE.Mesh(mergeGeometries(out), solidMaterial(true));
  m.castShadow = m.receiveShadow = true;
  m.name = 'arches';
  return m;
}

/* ------------------------------------------------------------ 海岸小火車 */
export const RAILWAY = { u0: 0.7485, u1: 0.7895, side: 1, d: 13.5 };
/** 鐵軌的中線：跟著公路走，兩頭各進一座山洞 */
export function railway(sim) {
  const { track: t } = sim;
  const L = t.length;
  const a = {};
  const pts = [];
  const { u0, u1, side, d } = RAILWAY;
  for (let i = 0; i <= 14; i++) {
    t.at(lerp(u0, u1, i / 14) * L, 0, a);
    const o = side * (a.w + d);
    pts.push(new THREE.Vector3(a.x - a.tz * o, a.y, a.z + a.tx * o));
  }
  // 抹平：火車不走急彎，也不爬坡
  for (let r = 0; r < 6; r++) for (let i = 1; i < pts.length - 1; i++) pts[i].lerp(v3.copy(pts[i - 1]).add(pts[i + 1]).multiplyScalar(0.5), 0.5);
  const y = pts.reduce((m, p) => m + p.y, 0) / pts.length;
  for (const p of pts) p.y = Math.max(y * 0.4 + p.y * 0.6, 6.4) + 0.35;
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}
function rails(sim, line) {
  const out = [];
  const len = line.getLength();
  const n = Math.round(len / 3);
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const strip = (w, y0, y1, col, opt) => {
    const pos = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
      line.getPointAt(i / n, p);
      line.getTangentAt(i / n, t);
      const l = Math.hypot(t.x, t.z);
      for (const [o, y] of [[w[0] - y1[1], y0], [w[0], y1[0]], [w[1], y1[0]], [w[1] + y1[1], y0]]) pos.push(p.x - (t.z / l) * o, p.y + y, p.z + (t.x / l) * o);
      if (i < n) for (let k = 0; k < 3; k++) { const q = i * 4 + k; idx.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(pos, 3));
    g.setIndex(idx);
    const g2 = g.toNonIndexed();
    g2.computeVertexNormals();
    out.push(paint(g2, col, opt));
  };
  strip([-1.9, 1.9], -3, [-0.1, 2.4], '#a39886', { rough: 1 }); // 碎石路基
  for (const e of [-1, 1]) strip([e * 0.72 - 0.06, e * 0.72 + 0.06], -0.1, [0.16, 0], '#8d949c', { rough: 0.35, metal: 0.5 });
  for (let i = 0; i < len / 1.1; i++) {
    line.getPointAt((i * 1.1) / len, p);
    line.getTangentAt((i * 1.1) / len, t);
    out.push(paint(new THREE.BoxGeometry(2.4, 0.16, 0.3).rotateY(Math.atan2(t.x, t.z)).translate(p.x, p.y - 0.02, p.z), '#6e5138', { rough: 0.9 }));
  }
  // 山洞：石拱門後面一座長滿草的小山，車廂整節開進去才藏起來
  const green = new THREE.Color();
  for (const [f, e] of [[0, -1], [1, 1]]) {
    line.getPointAt(f, p);
    line.getTangentAt(f, t);
    const yaw = Math.atan2(t.x, t.z) + (e < 0 ? 0 : Math.PI);
    const ico = new THREE.IcosahedronGeometry(1, 9);
    ico.deleteAttribute('uv');
    ico.deleteAttribute('normal');
    const g = mergeVertices(ico, 1e-4);
    const P = g.attributes.position;
    const col = [];
    for (let i = 0; i < P.count; i++) {
      v3.fromBufferAttribute(P, i);
      const k = 1 + 0.16 * noise2(v3.x * 1.7 + f * 9, v3.z * 1.7 + v3.y) + 0.06 * noise2(v3.x * 5, v3.y * 5 + v3.z * 3);
      // 前面切平，貼著石拱門
      const z = Math.max(-1, Math.min(0.72, v3.z * k));
      P.setXYZ(i, v3.x * k * 10.5, v3.y * k * 10.2, (z - 0.72) * 12.5 - 0.9);
      green.set(v3.y > 0.35 ? '#6fa044' : '#7d8a52').offsetHSL(0, 0, 0.05 * noise2(v3.x * 6, v3.z * 6));
      col.push(green.r, green.g, green.b);
    }
    g.setAttribute('color', f32(col, 3));
    g.computeVertexNormals();
    g.applyMatrix4(m4.compose(v3.set(p.x, p.y - 0.8, p.z), q4.setFromEuler(eu.set(0, yaw, 0)), s3.setScalar(1)));
    out.push(paint(g, null, { rough: 0.95, tint: 1 })); // 跟樹一樣的葉子紋路
  }
  const m = new THREE.Mesh(mergeGeometries(out), solidMaterial());
  m.castShadow = m.receiveShadow = true;
  m.name = 'railway';
  return m;
}

const CARS = 4;
const GAP = 12.9;
/** 這張地圖的大場面，LandView 每幀呼叫 userData.tick */
export function pacific(d) {
  const { sim, q } = d;
  const group = new THREE.Group();
  const line = (d.railLine = d.railLine ?? railway(sim));
  const len = line.getLength();
  const taroko = gorge(d);
  group.add(bridge(sim), rails(sim, line), taroko, range());
  for (const [f, e] of [[0, 1], [1, -1]]) {
    const m = new THREE.Mesh(model('portal', 0).geo, solidMaterial());
    line.getPointAt(f, m.position);
    line.getTangentAt(f, v3);
    m.rotation.y = Math.atan2(v3.x * e, v3.z * e);
    m.position.y -= 0.5;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  const train = Array.from({ length: CARS }, (_, i) => {
    const m = new THREE.Mesh(model(i === 0 || i === CARS - 1 ? 'railhead' : 'railcar', 0).geo, solidMaterial());
    m.castShadow = false;
    group.add(m);
    return m;
  });
  // 竹筏
  const rnd = mulberry(5);
  const rafts = [[246, 30, 0.6], [330, 70, -0.8], [214, 108, 1.4], [236, 152, 2.2], [196, 82, -2.2], [212, 250, 1.0], [300, 236, -1.3], [206, -60, 0.3], [240, -130, 2.6]].map(([x, z, yaw]) => ({ x, z, yaw, p: rnd() * 6 }));
  const raft = new THREE.InstancedMesh(model('raft', 1).geo, solidMaterial(), rafts.length);
  raft.frustumCulled = false;
  raft.castShadow = false;
  // 飛魚：一群一群從橋邊的海面躍起
  const L = sim.track.length;
  const nf = [10, 18, 26][q.level];
  const a = {};
  const fish = Array.from({ length: nf }, (_, i) => {
    const u = i < nf * 0.72 ? 0.801 + rnd() * 0.055 : 0.886 + rnd() * 0.05;
    const sd = i % 2 ? 1 : -1;
    sim.track.at(u * L, sd * (15 + rnd() * 13), a);
    return { x: a.x, z: a.z, yaw: a.yaw + (rnd() - 0.5) * 0.9 + (rnd() < 0.3 ? Math.PI : 0), p: rnd() * 9, T: 1.7 + rnd() * 0.7, h: 2.2 + rnd() * 2.4, len: 13 + rnd() * 9, k: 0.9 + rnd() * 0.5 };
  });
  const school = new THREE.InstancedMesh(model('flyfish', 0).geo, solidMaterial(), nf);
  school.frustumCulled = false;
  // 落水的水花：一圈往外散的白泡
  const splash = new THREE.InstancedMesh(new THREE.RingGeometry(0.35, 1, 18).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uHemi: U.uHemi },
    vertexShader: 'varying float vA; varying vec2 vP; void main() { vA = instanceColor.r; vP = position.xz; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vA; varying vec2 vP; uniform vec3 uHemi; void main() { float r = length(vP); gl_FragColor = vec4(vec3(0.75) + uHemi * 0.3, vA * smoothstep(0.35, 0.7, r) * smoothstep(1.0, 0.8, r)); }',
  }), nf);
  splash.setColorAt(0, new THREE.Color(0, 0, 0));
  splash.frustumCulled = false;
  splash.renderOrder = 3;
  // 海豚：三五隻一起，跟著海岸公路往南游
  const pod = [5, 7, 9][q.level];
  const pods = Array.from({ length: pod }, (_, i) => ({ lag: (i % 4) * 5.5 + rnd() * 2 + (i > 4 ? 46 : 0), side: 21 + (i % 3) * 5 + rnd() * 3, p: i * 0.37, k: 0.95 + rnd() * 0.35 }));
  const dolphin = new THREE.InstancedMesh(model('dolphin', 0).geo, solidMaterial(), pod);
  dolphin.frustumCulled = false;
  dolphin.castShadow = false;
  group.add(raft, school, splash, dolphin);
  const period = len + CARS * GAP + 110; // 開過去之後隔幾秒才有下一班
  const c0 = new THREE.Vector3();
  const c1 = new THREE.Vector3();
  const on = new THREE.Vector3();
  group.userData.tick = (t, cam) => {
    taroko.userData.tick(t, cam);
    const head = (t * 15 + 60) % period;
    train.forEach((m, i) => {
      const s = head - i * GAP;
      m.visible = s > -8 && s < len + 8;
      if (!m.visible) return;
      const at = (x, o) => {
        // 出了端點就沿著切線直直開進山洞
        line.getPointAt(clamp(x / len, 0, 1), o);
        if (x < 0 || x > len) o.addScaledVector(line.getTangentAt(x < 0 ? 0 : 1, on), x < 0 ? x : x - len);
        return o;
      };
      at(s + 4.2, c0);
      at(s - 4.2, c1);
      m.position.copy(c0).add(c1).multiplyScalar(0.5);
      m.position.y += 0.14 + 0.02 * Math.sin(t * 9 + i);
      m.rotation.y = Math.atan2(c0.x - c1.x, c0.z - c1.z) + (i === CARS - 1 ? Math.PI : 0);
    });
    rafts.forEach((r, i) => {
      const y = swell(r.x, r.z, t);
      raft.setMatrixAt(i, m4.compose(v3.set(r.x + Math.sin(t * 0.07 + r.p) * 2, y - 0.06, r.z + Math.cos(t * 0.06 + r.p) * 2), q4.setFromEuler(eu.set(0.05 * Math.sin(t * 0.9 + r.p), r.yaw + 0.12 * Math.sin(t * 0.1 + r.p), 0.06 * Math.sin(t * 1.1 + r.p))), s3.setScalar(1.15)));
    });
    raft.instanceMatrix.needsUpdate = true;
    dolphin.visible = cam.x > 40 && cam.z < 90 && cam.z > -260;
    if (dolphin.visible) {
      pods.forEach((f, i) => {
        // 每 2.6 秒躍出水面一次
        const s = (t * 9 - f.lag + 4000) % 210;
        const z = -168 + s;
        const x = 168 + sim.map.coast.bend * (Math.sin(z * 0.021) + 0.5 * Math.sin(z * 0.053 + 1)) + f.side + 4 * smooth(-60, 20, z);
        const k = ((t + f.p) / 2.6) % 1;
        const up = k < 0.5 ? Math.sin(k * 2 * Math.PI) : -0.55 * Math.sin((k - 0.5) * 2 * Math.PI);
        const edge = smooth(0, 18, s) * smooth(210, 192, s);
        dolphin.setMatrixAt(i, m4.compose(v3.set(x, -1.5 + up * 3.6 * edge - 2 * (1 - edge), z), q4.setFromEuler(eu.set(-Math.cos(k * 2 * Math.PI) * 0.85, 0, 0)), s3.setScalar(f.k * 1.15)));
      });
      dolphin.instanceMatrix.needsUpdate = true;
    }
    const close = (cam.x - 260) ** 2 + (cam.z - 110) ** 2 < 62000;
    school.visible = splash.visible = close;
    if (!close) return;
    fish.forEach((f, i) => {
      const rest = f.T + 2.4 + (i % 4) * 0.5;
      const k = ((t + f.p) % rest) / f.T;
      const up = k < 1;
      const e = Math.min(k, 1);
      const [dx, dz] = [Math.sin(f.yaw), Math.cos(f.yaw)];
      const x = f.x + dx * f.len * (e - 0.5);
      const z = f.z + dz * f.len * (e - 0.5);
      school.setMatrixAt(i, m4.compose(v3.set(x, up ? f.h * 4 * e * (1 - e) - 0.3 : -5, z), q4.setFromEuler(eu.set(-(1 - 2 * e) * 0.75, f.yaw, 0.16 * Math.sin(t * 11 + i), 'YXZ')), s3.setScalar(f.k)));
      const late = (k - 1) * f.T;
      const end = late > 0 && late < 1;
      splash.setMatrixAt(i, m4.compose(v3.set(x, 0.12 + swell(x, z, t), z), q4.identity(), s3.setScalar(end ? 0.5 + late * 1.9 : 0.001)));
      splash.instanceColor.setX(i, end ? 1 - late : 0);
    });
    school.instanceMatrix.needsUpdate = splash.instanceMatrix.needsUpdate = splash.instanceColor.needsUpdate = true;
  };
  group.userData.tick(0, new THREE.Vector3(260, 0, 110));
  void smooth;
  return group;
}
