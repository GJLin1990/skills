// 每張陸地地圖的大場面：森林的千年樹洞與地底洞窟、城市的霓虹隧道、童話的彩虹雲霄飛車。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, mulberry, noise2, smooth } from '../sim/world.js';
import { patchMaterial } from './env.js';
import { canvasTexture } from './kit.js';
import { lightAt } from './ground.js';
import { paint, solidMaterial } from './solid.js';

const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
const TAU = Math.PI * 2;

/** 隧道裡的燈先放好，路面和牆才烤得到光 */
export function tunnelLamps(d) {
  const { map, track: t, L } = d;
  if (!map.tunnel) return;
  const [s0, s1] = map.tunnel.map((u) => u * L);
  const a = {};
  const col = ['#38d8ff', '#b26bff', '#ff5fc0', '#ffb45a'];
  let i = 0;
  for (let s = s0 + 4; s < s1; s += 8) {
    // 樹洞：只有往下掉和往上爬的那兩段點暖色的燈，中間留給水晶和蘑菇發光
    if (map.under && s > s0 + 52 && s < s1 - 66) continue;
    t.at(s, 0, a);
    d.lamp(a.x, a.y + 4.5, a.z, 15, map.under ? '#ffc46a' : col[i++ % col.length]);
  }
}

/** 一圈一圈接起來的管子。ring(i) 回傳一整圈的頂點 {p, c}，in：朝內還是朝外 */
class Skin {
  constructor() {
    this.pos = [];
    this.col = [];
    this.uv = [];
    this.idx = [];
  }

  grid(n, m, at, flip = false, keep = null) {
    const b = this.pos.length / 3;
    for (let i = 0; i <= n; i++)
      for (let k = 0; k <= m; k++) {
        const { p, c, u } = at(i, k);
        this.pos.push(...p);
        this.col.push(...(c ? [c.r, c.g, c.b] : [1, 1, 1]));
        this.uv.push(...(u ?? [0, 0]));
      }
    for (let i = 0; i < n; i++)
      for (let k = 0; k < m; k++) {
        if (keep && !keep(i, k)) continue;
        const q = b + i * (m + 1) + k;
        const v = [q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1];
        this.idx.push(...(flip ? v.reverse() : v));
      }
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(this.pos, 3)).setAttribute('color', f32(this.col, 3)).setAttribute('aU', f32(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

/* ------------------------------------------------------------ 千年樹洞：掉進樹根下面，地底有一條全新的路 */
/** 地底通道的斷面：洞口窄窄的，掉下去之後變成大洞窟，最後一路往上鑽出地面 */
export function burrow(sim) {
  const { track: t, map } = sim;
  const L = t.length;
  const [s0, s1] = map.under.map((u) => u * L);
  const a = {};
  const b = {};
  const lip = t.at(s0, 0, {}).y;
  const roofs = [[0, 6], [10, 5.4], [20, 2.8], [32, -0.8], [46, -3.4], [60, -4.4]]; // 相對於洞口路面
  const at = (s) => {
    const x = s - s0;
    const z = s1 - s;
    t.at(s, 0, a);
    t.at(s, 1, b);
    const cave = smooth(24, 50, x) * smooth(62, 96, z);
    let r = roofs[5][1];
    for (let i = 1; i < 6; i++) if (x < roofs[i][0]) { const [x0, y0] = roofs[i - 1]; r = lerp(y0, roofs[i][1], clamp((x - x0) / (roofs[i][0] - x0), 0, 1)); break; }
    const hall = 12.4 + 1.3 * noise2(s * 0.045, 3);
    const H = lerp(lip + r - a.y, lerp(6.6, hall, cave), smooth(46, 60, x));
    const tube = a.w + 1.9 + 2.4 * smooth(6, 26, x) * smooth(6, 40, z);
    return { x, z, cave, H, w: a.w, y: a.y, px: a.x, pz: a.z, tx: a.tx, tz: a.tz, bank: a.y - b.y, R: lerp(tube, a.w + 8 + 2.6 * noise2(s * 0.03, 9), cave), L: lerp(tube, a.w + 11.6 + 1.6 * noise2(s * 0.035, 17), cave), wet: smooth(50, 68, x) * smooth(92, 112, z) };
  };
  return { at, s0, s1, len: s1 - s0, lip };
}
const STREAM = [6.4, 2.6]; // 溪流中心離路緣多遠、半寬

/** 地面在洞口要挖開的長方形：[x, z, tx, tz, 半長, 半寬] */
export function mouths(sim) {
  if (!sim.map.under) return [];
  const { s0, s1 } = burrow(sim);
  const a = {};
  const box = (s, l, w) => (sim.track.at(s, 0, a), [a.x, a.z, a.tx, a.tz, l / 2, w]);
  return [box(s0 - 3, 10, 6.4), box(s0 + 7, 11, 6.4), box(s0 + 16, 9, 6.6), box(s1 - 5, 10, 7.4), box(s1 + 3.5, 8, 7.4)];
}

export function hollowTree(d) {
  const { sim, q, lamps } = d;
  const { track: t } = sim;
  const group = new THREE.Group();
  const { at, s0, s1, len, lip } = burrow(sim);
  const C = (h) => new THREE.Color(h);
  const bark = C('#8a5a38');
  const bark2 = C('#4b2d1b');
  const moss = C('#7fa845');
  const rnd = mulberry(21);
  const wall = (P, th, k = 1, jx = 0) => {
    const cs = Math.cos(th);
    const sn = Math.max(0, Math.sin(th));
    const o = Math.sign(cs) * Math.abs(cs) ** 0.78 * (cs > 0 ? P.R : P.L) * k;
    const e = clamp(o, -P.w - 3, P.w + 3);
    return [P.px - P.tz * o + P.tx * jx, P.y - P.bank * e * (1 - sn) - 0.5 + (P.H + 0.5) * sn ** 0.86 * k, P.pz + P.tx * o + P.tz * jx];
  };
  // 洞窟的地面：靠牆邊有起伏，左邊挖出一條小溪
  const floor = (P, o) => {
    const e = Math.abs(o) - P.w;
    const side = Math.sign(o);
    const dip = o < 0 ? P.wet * 2.1 * smooth(STREAM[1] + 1.5, STREAM[1] - 0.6, Math.abs(e - STREAM[0])) : 0;
    return P.y - P.bank * side * Math.min(Math.abs(o), P.w + 3) - 0.28 + smooth(3, 7, e) * P.cave * (0.35 + 0.8 * noise2(P.px * 0.13 + o * 0.2, P.pz * 0.13)) - dip;
  };

  /* 內壁：洞口是一圈圈年輪的木頭，深處變成鑲著螢光蟲的岩洞 */
  const n = Math.round(len / 2.2);
  const A = [24, 32, 40][q.level];
  const F = 5;
  const M = A + F * 2;
  const cave = [];
  const inside = new Skin().grid(n, M, (i, k) => {
    const s = s0 + (len * i) / n;
    const P = at(s);
    cave.push(P.cave);
    if (k < F || k > M - F) {
      const side = k < F ? 1 : -1;
      const u = (k < F ? k : M - k) / F;
      const o = side * lerp(P.w + 2.1, (side > 0 ? P.R : P.L) * 1.01, u);
      return { p: [P.px - P.tz * o, floor(P, o), P.pz + P.tx * o], u: [s - s0, k < F ? 0.02 : Math.PI - 0.02] };
    }
    const v = ((k - F) / A) * Math.PI;
    const b = noise2(v * 1.9 + 9, s * 0.11) - 0.5;
    const b2 = noise2(v * 5.5 + 2, s * 0.32) - 0.5;
    return { p: wall(P, v, 1 + Math.sin(v) * (P.cave * (b * 0.14 + b2 * 0.05) + (1 - P.cave) * 0.03 * b2)), u: [s - s0, v] };
  });
  // 三色石英與香菇先放燈，岩壁和路面才吃得到顏色
  const HUE = ['#3fe0ff', '#9a6bff', '#ff6fc8', '#4dffc0'];
  const glow = [];
  const crystal = (s, off, y, k, hue, down = 1) => {
    const P = at(s);
    const x = P.px - P.tz * off;
    const z = P.pz + P.tx * off;
    const m = 4 + ((rnd() * 3) | 0);
    for (let i = 0; i < m; i++) {
      const r = k * (0.2 + rnd() * 0.2) * (i ? 0.75 : 1.15);
      const h = k * (1 + rnd() * 1.5) * (i ? 0.7 : 1.35);
      const lean = i ? 0.25 + rnd() * 0.55 : 0.1;
      const g = i * 2.4 + rnd();
      const M4 = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.cos(g) * lean + (down < 0 ? Math.PI : 0), g, Math.sin(g) * lean)).setPosition(x + Math.cos(g) * r * 1.4, y, z + Math.sin(g) * r * 1.4);
      glow.push(paint(new THREE.CylinderGeometry(r, r * 0.72, h, 6).translate(0, h / 2 - 0.3, 0).applyMatrix4(M4), hue, { rough: 0.12, glow: 0.8 }));
      glow.push(paint(new THREE.ConeGeometry(r, r * 1.5, 6).translate(0, h + r * 0.75 - 0.3, 0).applyMatrix4(M4), hue, { rough: 0.12, glow: 1.7 }));
    }
    d.lamp(x, y + down * 1.4, z, 13 + k * 2, hue);
  };
  const c0 = 46;
  const c1 = len - 74;
  let hue = 0;
  for (let x = c0; x < c1; x += 8.6) {
    const side = hue % 2 ? 1 : -1;
    const P = at(s0 + x);
    const off = side * ((side > 0 ? P.R : P.L) - 1.5 - rnd());
    crystal(s0 + x, off, floor(P, off), 1.5 + rnd() * 1.4, HUE[hue++ % 4]);
    if (hue % 2) {
      const v = 0.7 + rnd() * 1.7;
      const p = wall(P, v, 0.99);
      crystal(s0 + x, (v < Math.PI / 2 ? 1 : -1) * Math.hypot(p[0] - P.px, p[2] - P.pz), p[1], 1 + rnd(), HUE[(hue + 1) % 4], -1);
    }
  }
  // 大小蘑菇沿著路邊長，有的比車子還高
  for (let i = 0; i < [70, 110, 140][q.level]; i++) {
    const x = lerp(c0 - 6, c1 + 14, rnd());
    const P = at(s0 + x);
    const side = i % 2 ? 1 : -1;
    const room = (side > 0 ? P.R : P.L) - P.w;
    if (room < 5) continue;
    const e = 3.5 + rnd() * (room - 4.6);
    if (side < 0 && P.wet > 0.1 && Math.abs(e - STREAM[0]) < STREAM[1] + 0.4) continue;
    const off = side * (P.w + e);
    const big = e > 5.4 && rnd() < 0.3;
    const id = big ? (rnd() < 0.7 ? 'shroomB' : 'shroomR') : ['shroomB', 'shroomS', 'shroomR', 'shroomB'][i % 4];
    const k = big ? 3 + rnd() * 1.6 : id === 'shroomS' ? 1.3 + rnd() * 1.4 : 0.6 + rnd() * 1.1;
    const y = floor(P, off);
    const [X, Z] = [P.px - P.tz * off, P.pz + P.tx * off];
    d.s.add(id, X, y - 0.1, Z, rnd() * 6.3, k);
    if (id === 'shroomB' && (big || rnd() < 0.3)) d.lamp(X, y + 1.2 * k, Z, big ? 15 : 8, '#39c8ea');
  }

  const gi = inside.build();
  const lit = [];
  for (let i = 0; i < inside.pos.length; i += 3) lightAt(lamps, inside.pos[i], inside.pos[i + 1], inside.pos[i + 2], lit);
  gi.setAttribute('aL', f32(lit, 3)).setAttribute('aK', f32(cave, 1));
  const mi = new THREE.Mesh(
    gi,
    patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }), {
      key: 'hollow',
      vertPars: 'attribute vec2 aU; attribute vec3 aL; attribute float aK; varying vec2 vU; varying vec3 vL; varying float vK;',
      vert: 'vU = aU; vL = aL; vK = aK;',
      fragPars: 'varying vec2 vU; varying vec3 vL; varying float vK; vec3 gG; float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
      color: /* glsl */ `{
        float n1 = texture2D(uNoise, vec2(vU.x * 0.012, vU.y * 0.33)).r;
        float n2 = texture2D(uNoise, vec2(vU.x * 0.05, vU.y * 2.1)).b;
        float n3 = texture2D(uNoise, vWPos.xz * 0.09 + vWPos.y * 0.05).b;
        float low = smoothstep(0.42, 0.05, min(vU.y, 3.1416 - vU.y));
        // 木頭
        float ring = 0.5 + 0.5 * sin(vU.y * 46.0 + n1 * 16.0 + vU.x * 0.05);
        vec3 w = mix(vec3(0.20, 0.085, 0.035), vec3(0.56, 0.31, 0.13), ring * 0.65 + n2 * 0.4);
        w = mix(w, mix(vec3(0.10, 0.20, 0.04), vec3(0.28, 0.42, 0.10), n2), low * smoothstep(0.35, 0.6, n1 + low * 0.3));
        float vein = smoothstep(0.055, 0.0, abs(fract(vU.y * 2.4 + (n1 - 0.5) * 0.9) - 0.5));
        float run = pow(0.5 + 0.5 * sin(vU.x * 0.16 - uTime * 2.6 + floor(vU.y * 2.4) * 2.0), 3.0);
        // 岩洞：一層一層的深色岩石，地上鋪著發光的苔
        float lay = 0.5 + 0.5 * sin(vWPos.y * 2.4 + n1 * 9.0);
        vec3 r = mix(vec3(0.050, 0.055, 0.115), vec3(0.165, 0.150, 0.290), lay * 0.5 + n3 * 0.55);
        float mossy = low * smoothstep(0.42, 0.62, n3);
        r = mix(r, vec3(0.03, 0.20, 0.17), mossy * 0.8);
        // 頭頂的螢光蟲，像星空一樣慢慢閃
        vec2 g = vec2(vU.x * 0.95, vU.y * 14.0);
        vec2 id = floor(g); vec2 f = fract(g) - 0.5; float h = h1(id);
        f += vec2(h1(id + 3.1) - 0.5, h1(id + 7.7) - 0.5) * 0.6;
        float px = fwidth(g.x) + fwidth(g.y);
        float star = smoothstep(0.075 + px * 0.8, 0.0, length(f)) * step(h, 0.42) * smoothstep(0.55, 1.1, min(vU.y, 3.1416 - vU.y));
        star *= (0.45 + 0.55 * sin(uTime * (0.8 + h * 3.0) + h * 80.0)) * smoothstep(0.9, 0.2, px);
        gG = mix(vec3(1.0, 0.62, 0.20) * vein * (0.10 + 0.9 * run) * 0.75, vec3(0.45, 1.0, 0.95) * star * 2.4 + vec3(0.02, 0.35, 0.30) * mossy * (0.12 + 0.2 * run), vK);
        diffuseColor.rgb = mix(w * 0.72, r, vK); }`,
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vL * mix(0.62, 1.25, vK) + gG;',
    }),
  );
  mi.castShadow = mi.receiveShadow = true;
  group.add(mi);

  // 發光的小溪
  {
    const S = new Skin();
    const [b0, b1] = [48, len - 92];
    S.grid(Math.round((b1 - b0) / 2.5), 4, (i, k) => {
      const s = s0 + lerp(b0, b1, i / Math.round((b1 - b0) / 2.5));
      const P = at(s);
      const o = -(P.w + STREAM[0] + (k / 2 - 1) * (STREAM[1] + 1.1));
      return { p: [P.px - P.tz * o, P.y + P.bank * (P.w + 3) - 1.05, P.pz + P.tx * o], u: [s - s0, k / 2 - 1] };
    });
    const m = new THREE.Mesh(
      S.build(),
      patchMaterial(new THREE.MeshStandardMaterial({ color: '#06343c', roughness: 0.12, side: THREE.DoubleSide }), {
        key: 'glowstream',
        vertPars: 'attribute vec2 aU; varying vec2 vU;',
        vert: 'vU = aU;',
        fragPars: 'varying vec2 vU;',
        emissive: /* glsl */ `{
          float a = texture2D(uNoise, vec2(vU.x * 0.030 - uTime * 0.10, vU.y * 0.16)).r;
          float b = texture2D(uNoise, vec2(vU.x * 0.075 - uTime * 0.17, vU.y * 0.31 + 0.4)).b;
          float w = smoothstep(0.10, 0.0, abs(a - b));
          totalEmissiveRadiance += mix(vec3(0.02, 0.20, 0.26), vec3(0.20, 0.95, 0.90), w * 0.55) * (0.55 + 0.45 * a); }`,
      }),
    );
    group.add(m);
    for (let x = b0 + 14; x < b1 - 8; x += 13) { const P = at(s0 + x); const o = -(P.w + STREAM[0]); d.lamp(P.px - P.tz * o, P.y - 0.4, P.pz + P.tx * o, 11, '#2fd6d0'); }
  }

  /* 垂下來的樹根，末端掛著小燈泡 */
  const soft = [];
  for (let i = 0; i < [34, 54, 70][q.level]; i++) {
    const x = 34 + rnd() * (len - 110);
    const P = at(s0 + x);
    const v = 0.55 + rnd() * 2.05;
    const p = wall(P, v, 0.99);
    const h = 1.6 + rnd() * 3.6 * (0.4 + 0.6 * Math.abs(Math.cos(v)));
    const r = 0.10 + rnd() * 0.16;
    soft.push(paint(new THREE.ConeGeometry(r, h + 0.6, 5).rotateX(Math.PI).translate(p[0], p[1] - h / 2 + 0.3, p[2]), i % 3 ? '#4a3340' : '#6b4630', { rough: 0.95 }));
    glow.push(paint(new THREE.IcosahedronGeometry(0.15 + rnd() * 0.12, 1).translate(p[0], p[1] - h, p[2]), ['#ffd27a', '#7af0ff', '#c9a0ff'][i % 3], { rough: 0.4, glow: 3.4 }));
  }
  /* 小門窗：地底住著的小動物 */
  const nook = (x, v, r) => {
    const P = at(s0 + x);
    const p = new THREE.Vector3(...wall(P, v, 0.975));
    const look = new THREE.Matrix4().lookAt(new THREE.Vector3(P.px, P.y + 4, P.pz), p, new THREE.Vector3(0, 1, 0)).setPosition(p);
    const add = (g, col, o) => glow.push(paint(g.applyMatrix4(look), col, o));
    add(new THREE.CircleGeometry(r, 18).translate(0, 0, 0.42), '#ffc25a', { rough: 0.5, glow: 3.4 });
    add(new THREE.TorusGeometry(r, r * 0.17, 6, 18).translate(0, 0, 0.45), '#9b6238', { rough: 0.8 });
    add(new THREE.BoxGeometry(r * 0.12, r * 2, 0.1).translate(0, 0, 0.5), '#9b6238', { rough: 0.8 });
    add(new THREE.BoxGeometry(r * 2, r * 0.12, 0.1).translate(0, 0, 0.5), '#9b6238', { rough: 0.8 });
    add(new THREE.BoxGeometry(r * 2.5, 0.22, 0.75).translate(0, -r * 1.1, 0.6), '#c08350', { rough: 0.8 });
    d.lamp(p.x, p.y, p.z, 9, '#ffb95a');
  };
  for (const [x, v, r] of [[44, 0.42, 1], [50, 2.62, 0.9], [57, 0.62, 0.8], [66, 2.4, 1.1], [92, 0.5, 1], [128, 2.55, 0.9], [160, 0.45, 1.05]]) nook(x, v, r);
  // 往下掉和往上爬的地方，一圈一圈的小燈泡，速度感才出得來
  const cols = ['#ffd86a', '#ff9a5a', '#9fe6a0'];
  for (const [x0, x1, st] of [[3, 44, 6.8], [len - 66, len - 3, 7.8]])
    for (let x = x0, k = 0; x <= x1; x += st, k++) {
      const P = at(s0 + x);
      for (let i = 0; i <= 12; i++) glow.push(paint(new THREE.IcosahedronGeometry(0.15, 0).translate(...wall(P, 0.3 + (i / 12) * 2.54, 0.965)), cols[(i + k) % 3], { rough: 0.4, glow: 3.6 }));
    }

  /* 洞口：粗樹根互相纏繞 */
  const twist = (e, phase, r0, spread, col) => {
    const P = at(e ? s1 - 0.1 : s0 + 0.1);
    const pts = [];
    for (let i = 0; i <= 26; i++) {
      const v = (i / 26) * Math.PI;
      pts.push(new THREE.Vector3(...wall(P, v, 1.06 + 0.05 * Math.cos(v * 5 + phase) * spread + 0.03 * noise2(i * 0.7, phase), (e ? 1 : -1) * (0.5 + Math.sin(v * 5 + phase) * spread * 0.55))));
      if (i === 0 || i === 26) pts.at(-1).y -= 1.4;
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, r0, 9);
    const p = g.attributes.position;
    const nn = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const row = (i / 10) | 0;
      const k = (0.55 * (noise2(i % 10, row * 0.35 + phase) - 0.4) + 0.6 * Math.max(0, 1 - Math.min(row, 56 - row) / 9)) * r0;
      p.setXYZ(i, p.getX(i) + nn.getX(i) * k, p.getY(i) + nn.getY(i) * k, p.getZ(i) + nn.getZ(i) * k);
    }
    g.computeVertexNormals();
    return paint(g, col, { rough: 0.95 });
  };
  const parts = [0, 1].flatMap((e) => [twist(e, 0.4, 0.78, 1, '#7d5033'), twist(e, 2.5, 0.6, 1.4, '#93623e'), twist(e, 4.4, 0.5, 1.8, '#69422a')]);

  /* 出口：長滿青苔的樹根隧道，剛好把地面的開口蓋住 */
  const c = new THREE.Color();
  const out = new Skin();
  out.grid(9, A, (i, k) => {
    const s = s1 - 16 + (16 * i) / 9;
    const v = (k / A) * Math.PI;
    const rib = noise2(v * 4.2 + 9, s * 0.2);
    const groove = 0.5 + 0.5 * Math.sin(v * 30 + Math.sin(s * 0.5) * 1.4);
    c.copy(bark2).lerp(bark, groove).lerp(moss, smooth(0.45, 0.9, Math.sin(v)) * smooth(0.25, 0.5, noise2(s * 0.3, v * 3)));
    return { p: wall(at(Math.min(s, s1 - 0.05)), v, 1.13 + 0.04 * groove + rib * 0.05), c };
  }, true);

  /* 樹：底部張開成樹根，正面剛好留一個洞口 */
  const mid = at(s0 + 11);
  const R = 11;
  const H = 30;
  const rows = 22;
  const segs = [44, 60, 76][q.level];
  const T = (i, k) => {
    const y = (i / rows) ** 1.25 * H;
    const g = (k / segs) * TAU;
    const spur = 0.5 + 0.5 * Math.sin(g * 6 + 1.3 * Math.sin(g * 2));
    const r = R * (0.58 + 0.44 * Math.exp(-y / 11) + (0.12 + 0.30 * spur) * Math.exp(-y / 4) + 0.12 * smooth(0.75, 1, y / H)) * (1 + (noise2(Math.cos(g) * 3 + 5, Math.sin(g) * 3 + y * 0.04) - 0.5) * 0.14);
    return [mid.px + Math.cos(g) * r, lip - 1.6 + y, mid.pz + Math.sin(g) * r, g, y];
  };
  const inHole = (x, y, z) => {
    const o = t.nearest(x, z, s0 + 8, 40, {});
    const P = at(Math.max(s0 + 0.1, o.s));
    const W = (o.off > 0 ? P.R : P.L) * 1.1;
    return o.s < s0 + 12 && Math.abs(o.off) < W && y < P.y + P.H * 1.06 * Math.sqrt(Math.max(0, 1 - (Math.abs(o.off) / W) ** 2.4));
  };
  out.grid(rows, segs, (i, k) => {
    const [x, y, z, g, h] = T(i, k % segs);
    const groove = 0.5 + 0.5 * Math.sin(g * 48 + Math.sin(h * 0.25) * 1.5 + noise2(g * 6, h * 0.1) * 5);
    c.copy(bark2).lerp(bark, 0.25 + 0.75 * groove).lerp(moss, 0.75 * smooth(0.5, 0.72, noise2(g * 4 + 3, h * 0.14)) * smooth(18, 3, h));
    return { p: [x, y, z], c };
  }, true, (i, k) => {
    const [x, y, z] = T(i + 0.5, k + 0.5);
    return !inHole(x, y, z);
  });
  parts.push(paint(out.build(), null, { rough: 0.95 }));
  const top = lip - 1.6;
  const limbs = [];
  for (let i = 0; i < 8; i++) {
    const g = (i / 8) * TAU + rnd() * 0.4;
    const r1 = 13 + rnd() * 6;
    const y1 = 32 + rnd() * 6;
    const A0 = new THREE.Vector3(Math.cos(g) * 5, H - 7, Math.sin(g) * 5);
    const A1 = new THREE.Vector3(Math.cos(g) * r1, y1, Math.sin(g) * r1);
    const D = A1.clone().sub(A0);
    const m = new THREE.CylinderGeometry(0.9, 2.7, D.length(), 8, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize()));
    m.translate(mid.px + (A0.x + A1.x) / 2, top + (A0.y + A1.y) / 2, mid.pz + (A0.z + A1.z) / 2);
    parts.push(paint(m, '#6e4529', { rough: 0.95 }));
    limbs.push([A1.x, y1, A1.z, 6.4 + rnd() * 2.4]);
  }
  const crown = [...limbs];
  for (let i = 0; i < 13; i++) {
    const g = i * 2.4;
    const r = 2 + 14 * Math.sqrt((i + 0.5) / 13);
    crown.push([Math.cos(g) * r, 43 - r * 0.42 + rnd() * 3, Math.sin(g) * r, 6.6 + rnd() * 2.8]);
  }
  const greens = ['#5f9e3c', '#74b146', '#4f9147', '#86b84c', '#669f35'];
  crown.forEach(([x, y, z, r], i) => {
    const g = new THREE.IcosahedronGeometry(1, q.level ? 3 : 2);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const [px, py, pz] = [p.getX(k), p.getY(k), p.getZ(k)];
      const b = r * (0.86 + 0.34 * noise2(px * 2.3 + i * 5, pz * 2.3 + py * 2.9));
      p.setXYZ(k, mid.px + x + px * b, top + y + py * b * 0.7, mid.pz + z + pz * b);
    }
    parts.push(paint(smoothNormals(g), greens[i % 5], { rough: 0.9, tint: 1 }));
  });
  const m = new THREE.Mesh(mergeGeometries([...parts, ...soft]), solidMaterial());
  m.castShadow = m.receiveShadow = true;
  group.add(m, new THREE.Mesh(mergeGeometries(glow), solidMaterial(true)));
  return group;
}

/** 三角形各自獨立的球面改成平滑法線 */
function smoothNormals(g) {
  const p = g.attributes.position;
  const key = (i) => `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
  g.computeVertexNormals();
  const n = g.attributes.normal;
  const sum = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    const v = sum.get(k) ?? sum.set(k, new THREE.Vector3()).get(k);
    v.x += n.getX(i);
    v.y += n.getY(i);
    v.z += n.getZ(i);
  }
  for (let i = 0; i < p.count; i++) {
    const v = sum.get(key(i));
    const l = v.length() || 1;
    n.setXYZ(i, v.x / l, v.y / l, v.z / l);
  }
  return g;
}

/* ------------------------------------------------------------ 霓虹隧道 */
const ARCH = 7.4; // 內側高度
const shape = (w) => {
  // 直牆 + 拱頂，左地板 → 右地板
  const W = w + 3.12;
  const P = [[-W, -0.3], [-W, 1.2], [-W, 2.6]];
  for (let i = 1; i < 16; i++) {
    const g = Math.PI * (1 - i / 16);
    P.push([Math.sign(Math.cos(g)) * W * Math.abs(Math.cos(g)) ** 0.72, 2.6 + (ARCH - 2.6) * Math.sin(g) ** 0.8]);
  }
  P.push([W, 2.6], [W, 1.2], [W, -0.3]);
  return P;
};

/** 隧道上方與兩側要補的地面：給 ground.js 用地形的材質鋪 */
export function lids(sim, cell, y0 = (x, z) => sim.waves.baseAt(x, z)) {
  const { track: t, map } = sim;
  if (!map.bore) return [];
  const L = t.length;
  const [b0, b1] = map.bore.map((u) => u * L);
  const [s0, s1] = map.tunnel.map((u) => u * L);
  const out = [];
  const a = {};
  const wide = 6 + cell * 2;
  const n = Math.round((b1 - b0) / 3);
  // 兩側的人行道
  for (const e of [-1, 1]) {
    const S = new Skin();
    S.grid(n, 4, (i, k) => {
      const s = lerp(b0, b1, i / n);
      t.at(s, 0, a);
      t.at(s, e * (a.w + [3.5, 5, 8, wide, wide + 2][k]), a);
      return { p: [a.x, y0(a.x, a.z) + [0.07, 0.07, 0.07, 0.07, -0.7][k], a.z] };
    }, e < 0);
    out.push(S.build());
  }
  // 有頂的那一段：頂蓋順著隧道斜下去，沉到地面就變成平地
  const m = Math.round((s1 - s0) / 2);
  const S = new Skin();
  S.grid(m, 7, (i, k) => {
    const s = lerp(s0, s1, i / m);
    t.at(s, 0, a);
    const top = Math.max(y0(a.x, a.z) + 0.08, a.y + ARCH + 0.7);
    const off = [-1, -1, -0.62, -0.2, 0.2, 0.62, 1, 1][k] * (a.w + 3.9);
    const roof = [0, 0.55, 0.9, 1, 1, 0.9, 0.55, 0][k];
    t.at(s, off, a);
    const g = y0(a.x, a.z) + 0.05;
    return { p: [a.x, k % 7 ? Math.max(g, lerp(top - 2.6, top, roof)) : g - 0.4, a.z] };
  });
  out.push(S.build());
  return out;
}

export function neonTunnel(d) {
  const { sim, lamps } = d;
  const { track: t, map, waves: land } = sim;
  const group = new THREE.Group();
  const L = t.length;
  const [s0, s1] = map.tunnel.map((u) => u * L);
  const [b0, b1] = map.bore.map((u) => u * L);
  const a = {};
  const at = (s, o, y) => {
    t.at(s, 0, a);
    const y1 = a.y;
    t.at(s, o, a);
    return [a.x, lerp(a.y, y1, clamp(y / 3, 0, 1)) + y, a.z];
  };
  // 內壁
  const n = Math.round((s1 - s0) / 2.4);
  const S = new Skin().grid(n, 20, (i, k) => {
    const s = lerp(s0, s1, i / n);
    t.at(s, 0, a);
    const [o, y] = shape(a.w)[k];
    return { p: at(s, o, y), u: [s - s0, y * (k < 10 ? 1 : -1) - (k === 10 ? 0 : 0)] };
  });
  const g = S.build();
  g.setAttribute('aV', f32(S.uv.flatMap((_, i) => (i % 2 ? [] : [(i / 2) % 21])), 1));
  const lit = [];
  for (let i = 0; i < S.pos.length; i += 3) lightAt(lamps, S.pos[i], S.pos[i + 1], S.pos[i + 2], lit);
  g.setAttribute('aL', f32(lit, 3));
  const wall = new THREE.Mesh(
    g,
    patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.4, side: THREE.DoubleSide }), {
      key: 'neon',
      vertPars: 'attribute vec2 aU; attribute float aV; attribute vec3 aL; varying vec3 vU; varying vec3 vL;',
      vert: 'vU = vec3(aU.x, abs(aU.y), aV); vL = aL;',
      fragPars: /* glsl */ `varying vec3 vU; varying vec3 vL; vec3 gG;
        float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        vec3 hue(float h) { h = fract(h); return h < 0.33 ? mix(vec3(0.05, 0.75, 1.0), vec3(0.42, 0.25, 1.0), h * 3.0) : h < 0.66 ? mix(vec3(0.42, 0.25, 1.0), vec3(1.0, 0.16, 0.62), h * 3.0 - 1.0) : mix(vec3(1.0, 0.16, 0.62), vec3(0.05, 0.75, 1.0), h * 3.0 - 2.0); }`,
      color: /* glsl */ `{
        float s = vU.x, y = vU.y, L = ${(s1 - s0).toFixed(1)};
        float n2 = texture2D(uNoise, vec2(s, y) * 0.11).b;
        vec2 tq = fract(vec2(s / 1.2, y / 0.6));
        float seam = step(0.04, min(tq.x, tq.y));
        vec3 c = mix(vec3(0.030, 0.034, 0.075), vec3(0.060, 0.066, 0.125), n2) * (0.6 + 0.4 * seam);
        gG = vec3(0.0);
        // 一圈一圈的燈環，亮點往前跑
        float r = abs(fract(s / 8.0) - 0.5) * 8.0;
        float id = floor(s / 8.0);
        float beat = pow(max(0.0, 1.0 - fract(uTime * 1.55 - id / 5.0) * 1.25), 2.0);
        gG += hue(id / 9.0 + uTime * 0.05) * smoothstep(0.26, 0.10, r) * (0.55 + 2.6 * beat);
        gG += hue(id / 9.0 + uTime * 0.05) * exp(-r * 1.5) * 0.16 * (0.4 + beat);
        // 牆上的音波：跟著節奏高高低低
        float cell = floor(s / 0.8), q = abs(fract(s / 0.8) - 0.5);
        float bar = 1.05 + 2.5 * pow(0.5 + 0.5 * sin(uTime * (3.0 + 3.5 * h1(cell)) + cell * 1.7), 1.6) * (0.55 + 0.45 * sin(cell * 0.21 - uTime * 2.2));
        float on = step(q, 0.30) * step(0.85, y) * step(y, bar) * step(0.22, fract(y / 0.36)) * step(0.75, r);
        gG += hue(0.05 + y * 0.13 + s * 0.004) * on * 0.95;
        // 腳邊兩條流光
        float dash = smoothstep(0.0, 0.04, fract(s / 11.0 - uTime * 2.4)) * smoothstep(0.62, 0.40, fract(s / 11.0 - uTime * 2.4));
        gG += vec3(1.0, 0.62, 0.22) * smoothstep(0.10, 0.04, abs(y - 0.55)) * (0.25 + 1.7 * dash);
        // 頭頂的燈管
        float cv = abs(vU.z - 10.0);
        gG += vec3(1.0, 0.93, 0.80) * smoothstep(0.24, 0.16, abs(cv - 1.9)) * step(0.20, abs(fract(s / 6.0) - 0.5)) * 0.8;
        diffuseColor.rgb = c; }`,
      rough: 'roughnessFactor = 0.32;',
      emissive: 'totalEmissiveRadiance += gG + diffuseColor.rgb * vL * 2.2;',
    }),
  );
  wall.castShadow = true;
  group.add(wall);

  // 引道兩側的擋土牆與洞口
  const out = [];
  const conc = new THREE.Color('#8b919c');
  const dark = new THREE.Color('#5d636f');
  const W = new Skin();
  const G = [];
  for (const [x0, x1] of [[b0, s0 + 0.5], [s1 - 0.5, b1]]) {
    const m = Math.max(4, Math.round((x1 - x0) / 2.4));
    for (const e of [-1, 1]) {
      const y1 = (o) => land.baseAt(a.x, a.z) + o;
      W.grid(m, 4, (i, k) => {
        const s = lerp(x0, x1, i / m);
        t.at(s, 0, a);
        const o = e * (a.w + [3.1, 3.1, 3.1, 3.55, 3.55][k]);
        t.at(s, o, a);
        const y = [a.y - 0.4, y1(0.05), y1(0.95), y1(0.95), y1(-0.2)][k];
        return { p: [a.x, Math.max(y, a.y - 0.4), a.z], c: k < 1 ? dark : conc };
      }, e > 0);
      G.push([x0, x1, e, m]);
    }
  }
  out.push(paint(W.build(), null, { rough: 0.8 }));
  for (const [x0, x1, e, m] of G) {
    // 牆頂一條霓虹
    const N = new Skin().grid(m, 1, (i, k) => {
      t.at(lerp(x0, x1, i / m), 0, a);
      t.at(lerp(x0, x1, i / m), e * (a.w + 3.07), a);
      return { p: [a.x, land.baseAt(a.x, a.z) + (k ? 0.82 : 0.62), a.z] };
    }, e > 0);
    out.push(paint(N.build(), e < 0 ? '#22d8ff' : '#ff4fb4', { rough: 0.3, glow: 5 }));
  }
  // 洞口：拱形外框 + 兩圈霓虹 + 招牌
  const signs = [];
  for (const [s, dir] of [[s0, -1], [s1, 1]]) {
    t.at(s, 0, a);
    const A0 = { ...a };
    const P = shape(a.w);
    const X = a.w + 7.2;
    const Y = ARCH + 3.4;
    const fr = new Skin();
    const outer = P.map(([o, y], k) => (k < 4 ? [-X, y < 0 ? y : (y / 2.6) * Y * 0.55] : k > 16 ? [X, y < 0 ? y : (y / 2.6) * Y * 0.55] : [clamp(o * 1.5, -X, X), Y]));
    const pt = (o, y, z) => [A0.x - A0.tz * o + A0.tx * z, A0.y + y, A0.z + A0.tx * o + A0.tz * z];
    const f0 = dir * 0.9;
    fr.grid(1, 20, (i, k) => ({ p: pt(...(i ? outer[k] : P[k]), f0), c: conc }), dir < 0);
    fr.grid(1, 20, (i, k) => ({ p: pt(...P[k], i ? f0 : -f0 * 1.4), c: dark }), dir > 0);
    fr.grid(1, 20, (i, k) => ({ p: pt(...outer[k], i ? f0 : -f0 * 3), c: conc }), dir < 0);
    out.push(paint(fr.build(), null, { rough: 0.75 }));
    [['#22d8ff', 0.5], ['#ff4fb4', 1.05]].forEach(([col, grow]) => {
      const path = new THREE.CatmullRomCurve3(P.map(([o, y]) => {
        const k = 1 + grow / 8.5;
        return new THREE.Vector3(...pt(o * k, Math.max(y, -0.2) + (y > 2.6 ? grow : 0), f0 + dir * 0.16));
      }));
      out.push(paint(new THREE.TubeGeometry(path, 40, 0.11, 6), col, { rough: 0.3, glow: 5 }));
    });
    if (dir < 0) signs.push([pt(0, ARCH + 1.95, f0 - 0.12), A0.yaw]);
  }
  const m = new THREE.Mesh(mergeGeometries(out), solidMaterial(true));
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  const tex = canvasTexture(1024, 200, () => {});
  for (const [p, yaw] of signs) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.25), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1.1, roughness: 0.5 }), { key: 'banner' }));
    b.position.set(...p);
    b.rotation.y = yaw + Math.PI;
    group.add(b);
  }
  group.userData.draw = (font) => neonSign(tex, '霓虹隧道', font);
  group.userData.draw('sans-serif');
  return group;
}

function neonSign(tex, text, font) {
  const c = tex.image;
  const g = c.getContext('2d');
  const { width: w, height: h } = c;
  g.fillStyle = '#0c0e24';
  g.fillRect(0, 0, w, h);
  g.lineWidth = 8;
  g.strokeStyle = '#22d8ff';
  g.strokeRect(14, 14, w - 28, h - 28);
  g.font = `900 ${h * 0.6}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...text].forEach((k, i) => {
    const x = w / 2 + (i - (text.length - 1) / 2) * h * 0.86;
    g.shadowColor = '#ff4fb4';
    g.shadowBlur = 26;
    g.fillStyle = '#ffd9ef';
    g.fillText(k, x, h * 0.53);
  });
  g.shadowBlur = 0;
  g.fillStyle = '#ffd257';
  for (const e of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const x = w / 2 + e * (w * 0.31 + i * 46);
      g.beginPath();
      for (const [px, py] of [[-13, -34], [13, 0], [-13, 34], [-30, 34], [-4, 0], [-30, -34]]) g.lineTo(x + px, h / 2 + py);
      g.fill();
    }
  tex.needsUpdate = true;
}

/* ------------------------------------------------------------ 彩虹雲霄飛車 */
const BOW = ['#f0445a', '#f57f35', '#f6c945', '#5dbb63', '#3fa6de', '#5a6be0', '#a56ae0'];

export function coaster(d) {
  const { sim, q } = d;
  const { track: t, map, waves: land } = sim;
  const group = new THREE.Group();
  const L = t.length;
  const [s0, s1] = map.decks[0].map((u) => u * L);
  const a = {};
  const out = [];
  const up = new THREE.Vector3(0, 1, 0);
  const V = (o, dy, s) => (t.at(s, 0, a), t.at(s, o, a), new THREE.Vector3(a.x, a.y + dy, a.z));
  const rod = (p, r, r1, r2, col, seg = 7, rough = 0.35) => {
    const D = r.clone().sub(p);
    const g = new THREE.CylinderGeometry(r2, r1, D.length(), seg, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, D.clone().normalize()));
    g.translate((p.x + r.x) / 2, (p.y + r.y) / 2, (p.z + r.z) / 2);
    out.push(paint(g, col, { rough }));
  };
  // 車道底下的主樑與橫木，看起來就是一條雲霄飛車軌道
  const n = Math.round((s1 - s0) / 4);
  for (const [o, dy, r, col] of [[0, -2.7, 0.95, '#c9517e'], [-6.2, -1.75, 0.42, '#f3e6ea'], [6.2, -1.75, 0.42, '#f3e6ea']]) {
    const path = new THREE.CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => V(o, dy, lerp(s0, s1, i / n))));
    out.push(paint(new THREE.TubeGeometry(path, n * 2, r, [6, 8, 9][q.level]), col, { rough: 0.3 }));
  }
  for (let i = 0; i <= n; i++) {
    const s = lerp(s0, s1, i / n);
    const m = V(0, -2.4, s);
    for (const e of [-1, 1]) rod(m, V(e * 6.2, -1.75, s), 0.26, 0.2, '#e58aa8', 5);
  }
  // 高塔：兩腳外張，中間一格一格的斜撐
  const legs = ['#f3e6ea', '#e9c9dd', '#cfd9f0'];
  for (let s = s0 + 16, k = 0; s < s1 - 8; s += 21, k++) {
    const top = [V(-5.4, -2.0, s), V(5.4, -2.0, s)];
    const foot = [-1, 1].map((e) => {
      const p = V(e * 5.4, 0, s);
      const h = p.y - land.terrain(p.x, p.z);
      t.at(s, 0, a);
      const w = 1.2 + h * 0.13;
      p.x += -a.tz * e * w;
      p.z += a.tx * e * w;
      p.y = land.terrain(p.x, p.z) - 0.6;
      return p;
    });
    const o = land.road(foot[0].x, foot[0].z, {});
    const o2 = land.road(foot[1].x, foot[1].z, {});
    if ([o, o2].some((r) => Math.abs(r.s - s) > 40 && r.dist < r.w + 4)) continue;
    const h = top[0].y - foot[0].y;
    if (h < 2.5) continue;
    const col = legs[k % 3];
    for (const e of [0, 1]) {
      rod(foot[e], top[e], 0.62, 0.42, col, 9);
      out.push(paint(new THREE.CylinderGeometry(1.25, 1.5, 1.1, 10).translate(foot[e].x, foot[e].y + 0.75, foot[e].z), '#d9a6b8', { rough: 0.6 }));
    }
    const m = Math.max(1, Math.round(h / 7.5));
    const P = (e, u) => foot[e].clone().lerp(top[e], u);
    for (let i = 0; i < m; i++) {
      rod(P(0, i / m), P(1, (i + 1) / m), 0.2, 0.2, col, 5);
      rod(P(1, i / m), P(0, (i + 1) / m), 0.2, 0.2, col, 5);
      rod(P(0, (i + 1) / m), P(1, (i + 1) / m), 0.24, 0.24, col, 5);
    }
  }
  const m = new THREE.Mesh(mergeGeometries(out), solidMaterial());
  m.castShadow = m.receiveShadow = true;
  group.add(m);

  // 一座座彩虹拱門：七個同心的半圓
  const arcs = BOW.map((c, i) => paint(new THREE.TorusGeometry(1 - i * 0.035, 0.0185, [5, 6, 8][q.level], [22, 30, 40][q.level], Math.PI), c, { rough: 0.35, glow: 0.35 }));
  const bow = mergeGeometries(arcs);
  const at = [0.548, 0.566, 0.584, 0.6, 0.631, 0.658, 0.687, 0.708, 0.727];
  const im = new THREE.InstancedMesh(bow, solidMaterial(), at.length);
  const M = new THREE.Matrix4();
  at.forEach((u, i) => {
    const s = u * L;
    t.at(s, 0, a);
    const R = a.w + 5.4;
    im.setMatrixAt(i, M.compose(new THREE.Vector3(a.x, a.y - 1.2, a.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a.yaw, 0)), new THREE.Vector3(R, R * 1.02, R)));
  });
  im.castShadow = true;
  im.frustumCulled = false;
  group.add(im);

  // 入口招牌
  const tex = canvasTexture(1024, 210, () => {});
  t.at(0.548 * L, 0, a);
  const R = a.w + 5.4;
  const b = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 2.35), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, transparent: true, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.28, roughness: 0.6, side: THREE.DoubleSide }), { key: 'banner' }));
  b.position.set(a.x - a.tx * 0.5, a.y + R - 3.6, a.z - a.tz * 0.5);
  b.rotation.y = a.yaw + Math.PI;
  group.add(b);
  group.userData.draw = (font) => {
    const c = tex.image;
    const g = c.getContext('2d');
    const { width: w, height: h } = c;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#5a3f8a';
    g.beginPath();
    g.roundRect(6, 6, w - 12, h - 12, 90);
    g.fill();
    g.lineWidth = 9;
    g.strokeStyle = '#ffe08a';
    g.beginPath();
    g.roundRect(20, 20, w - 40, h - 40, 76);
    g.stroke();
    g.font = `900 ${h * 0.52}px ${font}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    [...'彩虹雲霄飛車'].forEach((k, i) => {
      g.fillStyle = ['#ff9aa8', '#ffc07a', '#ffe58a', '#a8e6a0', '#9fd6ff', '#d4b4ff'][i];
      g.fillText(k, w / 2 + (i - 2.5) * h * 0.66, h * 0.54);
    });
    tex.needsUpdate = true;
  };
  group.userData.draw('sans-serif');
  return group;
}
