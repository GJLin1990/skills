// 大金字塔：外面是一層一層的石階，南面開著大門；裡面一條往上爬的畫廊，接著是藍色星空天花板的寶藏廳，
// 從北面半空中的洞口出來，走過石台，再順著長長的石坡滑進沙丘。旁邊還有幾座小一點的金字塔，和尼羅河上的石拱橋。
import * as THREE from 'three';
import { lerp, mulberry, smooth } from '../sim/world.js';
import { SKY_GLSL, U, patchMaterial } from './env.js';
import { mummies } from './mummy.js';
import { lightAt } from './ground.js';
import { canvasTexture } from './kit.js';

const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
const DOOR = { w: 10.9, h: 12.6, out: 15.2, top: 16.2 }; // 大門的半寬、高，門框的半寬、高
/** 寶藏廳：一間長方形的大房間，路從南牆進、北牆出 */
export const HALL = { x0: -183, x1: -121, z0: -127, z1: -62, h: 18.5 };
const MAT = { brick: 0, smooth: 1, wall: 2, sky: 3, floor: 4, gold: 5, frieze: 6, step: 7 };

/** 收四邊形：每一面自己的貼圖座標（公尺）和材質編號，法線用平面的，稜角才俐落 */
class Stone {
  constructor() {
    this.pos = [];
    this.uv = [];
    this.m = [];
    this.c = [];
  }

  /** a→b 是底邊、d→c 是頂邊（逆時針朝外）；u、v 是貼圖座標 */
  quad(a, b, c, d, mat, { u0 = 0, u1 = null, v0 = 0, v1 = null, c0 = 1, c1 = c0 } = {}) {
    u1 ??= u0 + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    v1 ??= v0 + Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const P = [[a, u0, v0, c0], [b, u1, v0, c0], [c, u1, v1, c1], [a, u0, v0, c0], [c, u1, v1, c1], [d, u0, v1, c1]];
    for (const [p, u, v, k] of P) this.pos.push(...p), this.uv.push(u, v), this.m.push(mat), this.c.push(k);
    return this;
  }

  /** 長方體：中心底部 (x, y, z)，朝向 yaw；只做看得到的五面 */
  box(x, y, z, w, h, d, yaw, mat, o = {}) {
    const [cs, sn] = [Math.cos(yaw), Math.sin(yaw)];
    const p = (i, j, k) => [x + cs * i * (w / 2) + sn * k * (d / 2), y + j * h, z - sn * i * (w / 2) + cs * k * (d / 2)];
    const sides = [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]];
    sides.forEach(([a, b, c, e], i) => this.quad(p(a, 0, b), p(c, 0, e), p(c, 1, e), p(a, 1, b), mat, { u0: i * 7.3, v0: o.v ?? 0, c0: o.c0 ?? 0.8, c1: o.c1 ?? 1 }));
    return this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), o.top ?? mat);
  }

  build(lamps) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(this.pos, 3)).setAttribute('aU', f32(this.uv, 2)).setAttribute('aM', f32(this.m, 1)).setAttribute('aC', f32(this.c, 1));
    const lit = [];
    for (let i = 0; i < this.pos.length; i += 3) lightAt(lamps, this.pos[i], this.pos[i + 1], this.pos[i + 2], lit);
    g.setAttribute('aL', f32(lit, 3));
    g.computeVertexNormals();
    return g;
  }
}

/* ------------------------------------------------------------ 牆上的畫：六隻小動物開車出遊，全部自己畫的 */
function mural(g, W, H) {
  g.fillStyle = '#f0d9a6';
  g.fillRect(0, 0, W, H);
  const rnd = mulberry(5);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '120,80,30' : '255,245,215'},${0.05 + rnd() * 0.08})`; g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 12, 1 + rnd() * 4); }
  const E = (x, y, a, b, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
  const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); };
  const INK = '#4a2c1c';
  const S = H / 300;
  /** 側面看的小車，頭朝右 */
  const kart = (x, body, trim) => {
    const y = H * 0.74;
    poly(body, [x - 92 * S, y - 4 * S], [x - 84 * S, y - 46 * S], [x + 30 * S, y - 46 * S], [x + 74 * S, y - 30 * S], [x + 98 * S, y - 4 * S]);
    g.fillStyle = trim;
    g.fillRect(x - 88 * S, y - 22 * S, 178 * S, 8 * S);
    for (const k of [-54, 58]) { E(x + k * S, y, 29 * S, 29 * S, INK); E(x + k * S, y, 15 * S, 15 * S, trim); E(x + k * S, y, 6 * S, 6 * S, INK); }
  };
  /** 側臉的小動物：圓圓的頭、大大的正面眼睛，是古埃及壁畫的畫法 */
  const who = (x, c, c2, extra) => {
    const y = H * 0.42;
    E(x - 6 * S, y + 44 * S, 36 * S, 30 * S, c);
    extra(x, y, 'back');
    E(x, y, 47 * S, 43 * S, c);
    E(x + 30 * S, y + 13 * S, 25 * S, 18 * S, c2);
    extra(x, y, 'front');
    E(x + 13 * S, y - 7 * S, 15 * S, 9.5 * S, '#fffaf0');
    E(x + 15 * S, y - 7 * S, 7.5 * S, 8.5 * S, INK);
    g.strokeStyle = INK;
    g.lineWidth = 4.5 * S;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x - 20 * S, y + 2 * S);
    g.quadraticCurveTo(x - 2 * S, y - 20 * S, x + 30 * S, y - 10 * S);
    g.moveTo(x - 2 * S, y - 7 * S);
    g.lineTo(x - 26 * S, y - 1 * S);
    g.stroke();
  };
  const ear = (c, x, y, a, b, r) => E(x, y, a * S, b * S, c, r);
  const cast = [
    () => (who(150 * S * 2, '#e39a4a', '#fff1da', (x, y, k) => { if (k === 'back') { poly('#c97a30', [x - 34 * S, y - 26 * S], [x - 24 * S, y - 78 * S], [x + 2 * S, y - 38 * S]); } else { poly('#e39a4a', [x - 12 * S, y - 34 * S], [x + 8 * S, y - 80 * S], [x + 26 * S, y - 30 * S]); E(x + 52 * S, y + 6 * S, 8 * S, 6 * S, INK); } }), ['#c8362c', '#ffd24a']),
    () => (who(300 * S * 2, '#8a5a3c', '#f6e6cf', (x, y, k) => { if (k === 'front') poly('#f2b233', [x + 46 * S, y + 2 * S], [x + 74 * S, y + 12 * S], [x + 46 * S, y + 22 * S]); else poly('#6b4028', [x - 40 * S, y + 30 * S], [x - 88 * S, y + 44 * S], [x - 42 * S, y + 58 * S]); }), ['#2f86b8', '#ffe2a0']),
    () => (who(450 * S * 2, '#c9874a', '#fff3df', (x, y, k) => { if (k === 'back') ear('#a8683a', x - 22 * S, y - 36 * S, 17, 15, 0.3); else { ear('#a8683a', x + 6 * S, y - 40 * S, 15, 13, 0); E(x + 54 * S, y + 8 * S, 6 * S, 5 * S, '#d8736a'); } }), ['#4f9a5a', '#ffe2a0']),
    () => (who(600 * S * 2, '#8fa9bd', '#a9c0d0', (x, y, k) => { if (k === 'front') { ear('#7792a8', x - 32 * S, y + 2 * S, 27, 36, 0.1); g.strokeStyle = '#8fa9bd'; g.lineWidth = 19 * S; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 42 * S, y + 16 * S); g.quadraticCurveTo(x + 78 * S, y + 30 * S, x + 76 * S, y - 12 * S); g.stroke(); } }), ['#7a5fc0', '#ffd24a']),
    () => (who(750 * S * 2, '#3b3640', '#d9b98a', (x, y, k) => { if (k === 'back') ear('#2c2830', x - 28 * S, y - 34 * S, 16, 16, 0); else { ear('#3b3640', x + 4 * S, y - 42 * S, 15, 15, 0); E(x + 52 * S, y + 7 * S, 7 * S, 6 * S, INK); } }), ['#e0803e', '#fff1c8']),
    () => (who(900 * S * 2, '#f2efe9', '#ffffff', (x, y, k) => { if (k === 'back') poly('#d9d2c6', [x - 36 * S, y - 22 * S], [x - 36 * S, y - 76 * S], [x - 2 * S, y - 40 * S]); else { poly('#f2efe9', [x - 10 * S, y - 36 * S], [x + 10 * S, y - 82 * S], [x + 30 * S, y - 28 * S]); E(x + 52 * S, y + 7 * S, 6 * S, 5 * S, '#e58a8a'); } }), ['#e66a92', '#fff1c8']),
  ];
  const at = (i) => (150 + i * 150) * S * 2;
  // 人物之間：漢堡、電池、星星、椰子樹
  const deco = [
    (x, y) => { E(x, y - 14 * S, 34 * S, 22 * S, '#e2923c'); g.fillStyle = '#5f9a4a'; g.fillRect(x - 36 * S, y - 8 * S, 72 * S, 8 * S); g.fillStyle = '#7a3a22'; g.fillRect(x - 34 * S, y, 68 * S, 11 * S); E(x, y + 15 * S, 34 * S, 10 * S, '#e2923c'); for (const k of [-16, 0, 15]) E(x + k * S, y - 24 * S, 3.5 * S, 2.4 * S, '#fff1d0'); },
    (x, y) => { g.fillStyle = '#2b6fd0'; g.fillRect(x - 19 * S, y - 30 * S, 38 * S, 60 * S); g.fillRect(x - 8 * S, y - 39 * S, 16 * S, 10 * S); poly('#ffe36a', [x + 6 * S, y - 22 * S], [x - 13 * S, y + 4 * S], [x - 1 * S, y + 4 * S], [x - 6 * S, y + 24 * S], [x + 13 * S, y - 5 * S], [x + 1 * S, y - 5 * S]); },
    (x, y) => { const p = []; for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2; const r = (i % 2 ? 15 : 36) * S; p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } poly('#f2b21e', ...p); },
    (x, y) => { g.strokeStyle = '#9a6a3c'; g.lineWidth = 9 * S; g.beginPath(); g.moveTo(x, y + 88 * S); g.quadraticCurveTo(x + 8 * S, y + 30 * S, x, y - 14 * S); g.stroke(); for (const a of [-2.7, -2.1, -1.5, -0.9, -0.3]) { g.save(); g.translate(x, y - 14 * S); g.rotate(a); E(28 * S, 0, 31 * S, 8 * S, '#4f9a4a'); g.restore(); } },
  ];
  cast.forEach((f, i) => {
    const [body, trim] = f();
    kart(at(i) - 4 * S, body, trim);
    deco[i % 4](at(i) + 150 * S, H * 0.44);
  });
  // 上下的花邊
  for (const [y, h] of [[0, 20 * S], [H - 26 * S, 26 * S]]) {
    g.fillStyle = '#1f56b0';
    g.fillRect(0, y, W, h);
    for (let x = 0; x < W; x += 52 * S) { g.fillStyle = '#f5c141'; g.fillRect(x, y, 15 * S, h); g.fillStyle = '#c8482e'; g.fillRect(x + 26 * S, y, 13 * S, h); }
  }
  poly('#c48a4c', [0, H * 0.845], [W, H * 0.845], [W, H * 0.86], [0, H * 0.86]);
}

/** 石頭、牆面、星空天花板、金飾共用的材質 */
function stoneMaterial() {
  const tex = canvasTexture(2048, 320, mural);
  tex.wrapS = THREE.RepeatWrapping;
  return patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), {
    key: 'tomb',
    vertPars: 'attribute vec2 aU; attribute float aM, aC; attribute vec3 aL; varying vec2 vU; varying vec3 vL; flat varying float vM; varying float vC;',
    vert: 'vU = aU; vL = aL; vM = aM; vC = aC;',
    fragPars: /* glsl */ `varying vec2 vU; varying vec3 vL; flat varying float vM; varying float vC; uniform sampler2D uMural; float gRo, gFine = 0.0, gMe = 0.0; vec3 gGl = vec3(0.0);
      float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
      // 一塊一塊的石磚：回傳（縫、這塊的亂數）
      vec2 brick(vec2 p, float hh, float ww) {
        float r = floor(p.y / hh), w = ww * mix(0.72, 1.35, h1(r * 1.31 + 7.0)), x = p.x / w + h1(r * 2.17) * 9.0, i = floor(x);
        vec2 f = vec2(fract(x) * w, fract(p.y / hh) * hh);
        float d = min(min(f.x, w - f.x), min(f.y, hh - f.y));
        float px = max(fwidth(p.x), fwidth(p.y));
        return vec2(mix(smoothstep(0.012, 0.075 + px, d), 0.86, smoothstep(0.10, 0.45, px)), h1(i + r * 57.0));
      }`,
    color: /* glsl */ `{
      float dist = length(vWPos - cameraPosition), near = smoothstep(60.0, 9.0, dist);
      float k1 = texture2D(uFine, vU * 0.21).g, k2 = texture2D(uFine, vU * 0.045 + 0.3).g;
      float n1 = texture2D(uNoise, vU * 0.021).r, n2 = texture2D(uNoise, vU * 0.13 + 0.2).b;
      float grit = mix(1.0, 0.52 + 0.98 * k1, 0.35 + 0.65 * near) * (0.74 + 0.52 * k2);
      vec3 c; gRo = 0.92;
      if (vM < 0.5) { // 粗石磚
        vec2 b = brick(vU, 1.02, 1.9);
        c = mix(vec3(0.560, 0.405, 0.235), vec3(0.800, 0.625, 0.400), b.y * 0.55 + n1 * 0.45) * grit * (0.42 + 0.58 * b.x);
        gFine = (k1 * 0.03 + b.x * 0.05) * near;
      } else if (vM < 1.5) { // 頂端殘留的光滑外殼
        vec2 b = brick(vU, 1.5, 3.2);
        c = mix(vec3(0.800, 0.690, 0.520), vec3(0.930, 0.850, 0.700), b.y * 0.5 + n1 * 0.5) * (0.80 + 0.34 * k2) * (0.72 + 0.28 * b.x);
        gRo = 0.6;
      } else if (vM < 2.5) { // 室內的牆：磨平的大石塊
        vec2 b = brick(vU, 1.45, 2.9);
        c = mix(vec3(0.560, 0.400, 0.245), vec3(0.720, 0.545, 0.350), b.y * 0.5 + n1 * 0.5) * mix(1.0, grit, 0.75) * (0.55 + 0.45 * b.x);
        gFine = (k1 * 0.014 + b.x * 0.03) * near;
      } else if (vM < 3.5) { // 深藍色的天花板，一排一排黃色的五角星
        c = mix(vec3(0.018, 0.055, 0.205), vec3(0.035, 0.100, 0.330), n1 * 0.6 + n2 * 0.4) * (0.75 + 0.5 * k2);
        vec2 g = vU / 1.9; g.x += 0.5 * mod(floor(g.y), 2.0);
        vec2 p = fract(g) - 0.5; float a = atan(p.x, p.y) + 0.35 * (h1(floor(g.x) + floor(g.y) * 31.0) - 0.5), r = length(p);
        float w = max(fwidth(g.x), fwidth(g.y)), b = mod(a + 0.6283, 1.2566) - 0.6283;
        vec2 k = r * vec2(cos(b), abs(sin(b))), t = vec2(0.30, 0.0), m = 0.088 * vec2(0.809, 0.588), e = m - t; // 折成半個星角，量到斜邊的距離
        float d = max(((k.y - t.y) * -e.x + (k.x - t.x) * e.y) / length(e), k.x - 0.30);
        float st = smoothstep(w + 0.01, -w - 0.01, d) * smoothstep(0.6, 0.25, w);
        c = mix(c, vec3(0.98, 0.70, 0.16), st);
        gGl = vec3(0.95, 0.62, 0.16) * st * 0.34 + vec3(0.010, 0.030, 0.100) * 0.5;
      } else if (vM < 4.5) { // 室內的地
        vec2 b = brick(vU, 2.2, 2.6);
        c = mix(vec3(0.225, 0.160, 0.125), vec3(0.340, 0.250, 0.190), b.y * 0.6 + n1 * 0.4) * grit * (0.5 + 0.5 * b.x);
        gRo = 0.5; gFine = b.x * 0.02 * near;
      } else if (vM < 5.5) { // 金
        c = mix(vec3(0.80, 0.46, 0.06), vec3(1.0, 0.74, 0.22), n1 * 0.5 + n2 * 0.5) * (0.85 + 0.25 * k2);
        gRo = 0.3; gMe = 0.35; gGl = c * 0.20;
      } else if (vM < 6.5) { // 壁畫
        c = texture2D(uMural, vec2(vU.x / 14.4, vU.y)).rgb; c *= c; c *= (0.72 + 0.5 * k2) * (0.86 + 0.24 * k1);
        gRo = 0.85; gGl = c * 0.05;
      } else { // 門框與橋：切得整整齊齊的大石塊
        vec2 b = brick(vU, 1.3, 2.4);
        c = mix(vec3(0.650, 0.490, 0.300), vec3(0.840, 0.680, 0.460), b.y * 0.5 + n1 * 0.5) * mix(1.0, grit, 0.8) * (0.55 + 0.45 * b.x);
        gFine = (k1 * 0.018 + b.x * 0.04) * near;
      }
      diffuseColor.rgb = c * vC; }`,
    rough: 'roughnessFactor = gRo;',
    metal: 'metalnessFactor = gMe;',
    normal: 'relief(gFine, 1.0)',
    emissive: 'totalEmissiveRadiance += gGl + diffuseColor.rgb * vL * 1.15;',
    uniforms: { uMural: { value: tex } },
  });
}

/** 金字塔外觀：cut(side, y) 回傳那一面那一層要挖掉的範圍 [a, b] */
function pyramid(S, { x, z, r, h, y }, { dh = 2, seg = 6.5, cap = 0.86, cut = null, seed = 1, gold = true } = {}) {
  const rnd = mulberry(seed);
  const n = Math.round(h / dh);
  const inset = (k) => r * (1 - (k * dh) / h);
  const F = [[1, 0, 0, 1], [0, -1, 1, 0], [-1, 0, 0, -1], [0, 1, -1, 0]]; // 每一面：沿邊方向 (ax, az)、朝外方向 (ox, oz)
  const top = Math.round(n * cap);
  F.forEach(([ax, az, ox, oz], side) => {
    const P = (a, d, yy) => [x + ax * a + ox * d, yy, z + az * a + oz * d];
    for (let k = -1; k < top; k++) {
      const [d0, d1] = [inset(k), inset(k + 1)];
      const y0 = y + k * dh;
      const hole = cut?.(side, y0 + dh / 2);
      const m = Math.max(1, Math.round((2 * d0) / seg));
      let last = null;
      for (let i = 0; i < m; i++) {
        let a0 = -d0 + (2 * d0 * i) / m;
        let a1 = -d0 + (2 * d0 * (i + 1)) / m;
        const j = i === 0 || i === m - 1 ? 0 : (rnd() - 0.5) * 0.62; // 每一段進退一點點，邊緣才不會像尺畫的
        const t = i === 0 || i === m - 1 ? 0 : (rnd() - 0.6) * 0.34;
        if (hole) { if (a0 >= hole[0] && a1 <= hole[1]) { last = null; continue; } if (a0 < hole[0] && a1 > hole[0]) a1 = hole[0]; if (a0 < hole[1] && a1 > hole[1]) a0 = hole[1]; }
        const o = { u0: a0 + side * 31, v0: k * 1.02 * 2, v1: (k + 1) * 1.02 * 2, c0: 0.58, c1: 1 };
        S.quad(P(a0, d0 + j, y0), P(a1, d0 + j, y0), P(a1, d0 + j, y0 + dh + t), P(a0, d0 + j, y0 + dh + t), MAT.brick, o);
        S.quad(P(a0, d0 + j, y0 + dh + t), P(a1, d0 + j, y0 + dh + t), P(a1, d1 - 0.9, y0 + dh + t), P(a0, d1 - 0.9, y0 + dh + t), MAT.brick, { u0: a0 + side * 31, v0: k * 2.04 + 50, c0: 1.06, c1: 0.72 });
        if (last !== null && Math.abs(last[0] - j) > 0.02) S.quad(P(a0, d0 + last[0], y0), P(a0, d0 + j, y0), P(a0, d0 + j, y0 + dh + t), P(a0, d0 + last[0], y0 + dh + t), MAT.brick, { c0: 0.55, c1: 0.85 });
        last = [j];
      }
    }
    // 頂端：光滑的外殼還在，下緣參差不齊
    const yT = y + n * dh * 0.965;
    const dT = r * 0.035;
    const m = 9;
    const d1 = inset(top) + 0.5;
    for (let i = 0; i < m; i++) {
      const drop = i === 0 || i === m - 1 ? 1.5 : rnd() * 7;
      const f = (v, a) => { const d = lerp(d1, dT, v); return P(a * d, d, lerp(y + top * dh, yT, v)); };
      const v0 = -drop / (yT - y - top * dh);
      const [a0, a1] = [-1 + (2 * i) / m, -1 + (2 * (i + 1)) / m];
      S.quad(f(v0, a0), f(v0, a1), f(1, a1), f(1, a0), MAT.smooth, { u0: a0 * d1, v0: v0 * 12, v1: 12 });
    }
    const p = [0, 0, 0];
    p[0] = x; p[1] = y + h + 0.6; p[2] = z;
    const g = dT + 0.35;
    S.quad(P(-g, g, yT - 0.2), P(g, g, yT - 0.2), p, p, gold ? MAT.gold : MAT.smooth, { u1: 3, v1: 3 });
  });
}

export function tomb(d) {
  const { track: t, L, lamps, land, map } = d;
  const Y = map.pyramid;
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const a = {};
  const mat = stoneMaterial();
  const [s0, s1] = map.tunnel.map((u) => u * L);
  const find = (from, z) => { let s = from; while (t.at(s, 0, a).z > z) s += 0.1; return s; };
  const sA = find(s0 - 4, HALL.z1); // 畫廊的盡頭＝寶藏廳的南牆
  const sB = find(sA + 20, HALL.z0);
  const y0 = 8.9;
  const roof = { y: t.at(sB, 0, {}).y + HALL.h };
  const out = { x: t.at(s1, 0, {}).x, y: t.at(s1, 0, {}).y };
  const In = new Stone();
  const Ex = new Stone();

  /* ------------------------------------------------ 畫廊：牆往上一階一階收窄（疊澀） */
  const sec = [[0, -0.35], [0, 0.9], [0, 1.15], [0, 3.55], [0, 4.5], [0.55, 4.5], [0.55, 5.8], [1.15, 5.8], [1.15, 7.1], [1.8, 7.1], [1.8, 8.4], [2.5, 8.4], [2.5, 9.7], [3.3, 9.7], [3.3, 11.1], [4.2, 11.1], [4.2, 12.3]];
  const kind = [MAT.floor, MAT.gold, MAT.frieze, MAT.wall, MAT.gold, MAT.wall, MAT.wall, MAT.wall, MAT.wall, MAT.wall, MAT.wall, MAT.wall, MAT.wall, MAT.wall, MAT.wall, MAT.wall];
  const tube = (e0, e1) => {
    const n = Math.max(2, Math.round((e1 - e0) / 2.3));
    for (let i = 0; i < n; i++) {
      const s = [e0 + ((e1 - e0) * i) / n, e0 + ((e1 - e0) * (i + 1)) / n];
      for (const sd of [-1, 1]) {
        const at = (k, [o, yy]) => { t.at(s[k], 0, a); const w = sd * (DOOR.w - o); return [a.x - a.tz * w, a.y + yy, a.z + a.tx * w]; };
        for (let k = 0; k < sec.length - 1; k++) {
          const [p, q] = [sec[k], sec[k + 1]];
          const flat = p[1] === q[1];
          const fr = kind[k] === MAT.frieze;
          const A = at(0, p); const B = at(1, p); const C = at(1, q); const D = at(0, q);
          const o = { u0: (s[0] - s0) * (fr ? sd : 1), u1: (s[1] - s0) * (fr ? sd : 1), v0: fr ? 0 : p[1] + (flat ? p[0] : 0), v1: fr ? 1 : q[1] + (flat ? q[0] : 0), c0: flat ? 0.5 : 0.82, c1: flat ? 0.5 : 1 };
          if (sd < 0) In.quad(A, B, C, D, kind[k], o);
          else In.quad(B, A, D, C, kind[k], { ...o, u0: o.u1, u1: o.u0 });
        }
        // 天花板、地板邊
        const top = sec.at(-1);
        In.quad(at(0, top), at(1, top), at(1, [DOOR.w, top[1]]), at(0, [DOOR.w, top[1]]), MAT.sky, { u0: s[0], u1: s[1], v0: sd * 6.7, v1: 0 });
        In.quad(at(0, [-0.1, -0.06]), at(1, [-0.1, -0.06]), at(1, [3.6, -0.06]), at(0, [3.6, -0.06]), MAT.floor, { u0: s[0], u1: s[1] });
      }
    }
  };

  /* ------------------------------------------------ 寶藏廳 */
  const R = HALL;
  const floorY = (x, z) => {
    const o = land.road(x, z, d.o);
    const e = Math.abs(o.off) - o.w;
    const lvl = lerp(26.4, 29.9, smooth(R.z1 + 1, R.z1 - 17, z));
    return e < 3 ? o.y - 0.5 : lerp(o.y - 0.12, lvl, smooth(3, 8, e));
  };
  d.hallY = floorY;
  const hall = () => {
    const [nx, nz] = [26, 28];
    const gx = (i) => lerp(R.x0, R.x1, i / nx);
    const gz = (j) => lerp(R.z1, R.z0, j / nz);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const P = (k, l) => [gx(i + k), floorY(gx(i + k), gz(j + l)), gz(j + l)];
        In.quad(P(0, 0), P(1, 0), P(1, 1), P(0, 1), MAT.floor, { u0: gx(i), u1: gx(i + 1), v0: -gz(j), v1: -gz(j + 1) });
      }
    const top = roof.y;
    // 天花板：一格一格，光才照得出深淺
    for (let j = 0; j < 14; j++)
      for (let i = 0; i < 13; i++) {
        const P = (k, l) => [lerp(R.x0, R.x1, (i + k) / 13), top, lerp(R.z1, R.z0, (j + l) / 14)];
        In.quad(P(0, 1), P(1, 1), P(1, 0), P(0, 0), MAT.sky, { u0: P(0, 0)[0], u1: P(1, 0)[0], v0: P(0, 1)[2], v1: P(0, 0)[2] });
      }
    // 四面牆：從下到上是深色牆腳、金線、兩層壁畫、藍底星星的牆頂
    const bands = [[-5, 1.0, MAT.floor], [1.0, 1.35, MAT.gold], [1.35, 4.7, MAT.frieze], [4.7, 5.05, MAT.gold], [5.05, 8.2, MAT.wall], [8.2, 11.4, MAT.frieze], [11.4, 11.8, MAT.gold], [11.8, 15.2, MAT.wall], [15.2, 15.6, MAT.gold], [15.6, R.h + 0.6, MAT.sky]];
    const base = 29.7;
    const face = (A, B, hole) => {
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const n = Math.round(len / 3.1);
      for (let i = 0; i < n; i++) {
        let [u0, u1] = [(len * i) / n, (len * (i + 1)) / n];
        const at = (u, yy) => [lerp(A[0], B[0], u / len), yy, lerp(A[1], B[1], u / len)];
        for (const [b0, b1, m] of bands) {
          let [lo, hi] = [base + b0, Math.min(base + b1, top)];
          let [q0, q1] = [u0, u1];
          if (hole && lo < hole[2]) {
            if (q0 >= hole[0] && q1 <= hole[1]) { if (hi <= hole[2]) continue; lo = hole[2]; }
            else if (hi > hole[2] + 0.01 && q1 > hole[0] && q0 < hole[1]) { /* 門頂那一帶留給門框蓋住 */ }
            else { if (q0 < hole[0] && q1 > hole[0]) q1 = hole[0]; if (q0 < hole[1] && q1 > hole[1]) q0 = hole[1]; }
          }
          const fr = m === MAT.frieze;
          In.quad(at(q0, lo), at(q1, lo), at(q1, hi), at(q0, hi), m, { u0: q0, u1: q1, v0: fr ? (lo - base - b0) / (b1 - b0) : lo, v1: fr ? 1 : hi, c0: m === MAT.floor ? 0.7 : 0.95 });
        }
      }
    };
    const dS = t.at(sA, 0, {});
    const dN = t.at(sB, 0, {});
    const w = DOOR.w - 0.3;
    face([R.x0, R.z1], [R.x1, R.z1], [dS.x - w - R.x0, dS.x + w - R.x0, dS.y + 12]);
    face([R.x1, R.z1], [R.x1, R.z0]);
    face([R.x1, R.z0], [R.x0, R.z0], [R.x1 - dN.x - w, R.x1 - dN.x + w, dN.y + 12]);
    face([R.x0, R.z0], [R.x0, R.z1]);
    return [dS, dN];
  };

  /* ------------------------------------------------ 門框：厚厚的石框，邊上鑲金線 */
  const frame = (S, p, yaw, dep, outW, topH, mt) => {
    const [cs, sn] = [Math.cos(yaw), Math.sin(yaw)];
    const at = (i, k) => [p.x + cs * i + sn * k, p.z - sn * i + cs * k];
    const wall = (outW - DOOR.w + 0.5);
    for (const sd of [-1, 1]) {
      const [x, z] = at(sd * (outW - wall / 2), 0);
      S.box(x, p.y - 4, z, wall, topH + 4, dep, yaw, mt);
      for (const e of [-1, 1]) {
        const [gx, gz] = at(sd * (DOOR.w - 0.1), (e * dep) / 2);
        S.box(gx, p.y - 0.3, gz, 0.7, DOOR.h + 0.1, 0.5, yaw, MAT.gold);
      }
    }
    const [x, z] = at(0, 0);
    S.box(x, p.y + 11.9, z, outW * 2, topH - 11.9, dep, yaw, mt);
    const low = (i, k) => { const [X, Z] = at(i, k); return [X, p.y + 11.9, Z]; };
    S.quad(low(-outW, -dep / 2), low(outW, -dep / 2), low(outW, dep / 2), low(-outW, dep / 2), mt, { c0: 0.55 });
    for (const e of [-1, 1]) { const [X, Z] = at(0, (e * dep) / 2); S.box(X, p.y + 11.75, Z, DOOR.w * 2 + 0.6, 0.6, 0.5, yaw, MAT.gold); }
  };

  tube(s0 - 2, sA + 0.6);
  const [dS, dN] = hall();
  tube(sB - 0.6, s1 + 2);
  frame(In, { ...dS, z: R.z1 }, 0, 1.6, DOOR.w + 2.4, 13.6, MAT.step);
  frame(In, { ...dN, z: R.z0 }, 0, 1.6, DOOR.w + 2.4, 13.6, MAT.step);

  /* ------------------------------------------------ 外觀 */
  const big = { ...Y, y: y0 };
  pyramid(Ex, big, {
    seed: 3,
    cut: (side, yy) => {
      if (side === 0 && yy < y0 + 14.5) return [-12.9, 12.9];
      if (side === 2 && yy > out.y - 2.6 && yy < out.y + 14.5) return [-(out.x - Y.x) - 12.9, -(out.x - Y.x) + 12.9];
      return null;
    },
  });
  // 南大門與北邊的洞口
  const S0 = t.at(s0, 0, {});
  const S1 = t.at(s1, 0, {});
  frame(Ex, { x: Y.x, y: S0.y, z: -6.2 }, 0, 17, DOOR.out, DOOR.top, MAT.step);
  frame(Ex, { x: S1.x, y: S1.y, z: S1.z + 8.4 }, 0, 20, DOOR.out, DOOR.top, MAT.step);
  // 大門上緣的飾帶：藍、金兩道
  for (const [zz, yy] of [[2.55, S0.y], [S1.z - 1.85, S1.y]]) {
    const x = zz > 0 ? Y.x : S1.x;
    Ex.box(x, yy + 13.1, zz, DOOR.out * 2 + 0.5, 0.42, 0.5, 0, MAT.gold);
    Ex.box(x, yy + 13.52, zz, DOOR.out * 2 + 0.3, 1.7, 0.36, 0, MAT.sky);
    Ex.box(x, yy + 15.2, zz, DOOR.out * 2 + 0.5, 0.42, 0.5, 0, MAT.gold);
    Ex.box(x, yy + DOOR.top, zz < 0 ? zz + 1 : zz - 1, DOOR.out * 2 + 1.6, 0.9, 3.2, 0, MAT.step);
  }

  /* ------------------------------------------------ 出口的石台和長石坡：兩側一路砌到地面 */
  {
    const e0 = s1 - 1;
    const e1 = map.decks[0][1] * L + 4;
    const n = Math.round((e1 - e0) / 2.6);
    const p = {};
    for (let i = 0; i < n; i++) {
      const ss = [e0 + ((e1 - e0) * i) / n, e0 + ((e1 - e0) * (i + 1)) / n];
      for (const sd of [-1, 1]) {
        const at = (k, o, dy) => { t.at(ss[k], 0, a); t.at(ss[k], sd * (a.w + o), p); return [p.x, p.y + dy, p.z]; };
        const low = (k) => { t.at(ss[k], 0, a); const top = a.y + 0.8; const g = Math.min(land.baseAt(a.x, a.z), 12.5) - 2.5; t.at(ss[k], sd * (a.w + 3.9 + Math.max(0, top - g) * 0.13), p); return [p.x, g, p.z]; };
        const ring = [[3.05, -0.08], [3.05, 0.8], [3.9, 0.8]];
        const o = { u0: ss[0], u1: ss[1] };
        const q = (A, B, C, D, m, oo) => (sd > 0 ? Ex.quad(B, A, D, C, m, { ...oo, u0: oo.u1, u1: oo.u0 }) : Ex.quad(A, B, C, D, m, oo));
        q(at(0, ...ring[0]), at(1, ...ring[0]), at(1, ...ring[1]), at(0, ...ring[1]), MAT.step, { ...o, c0: 0.7 });
        q(at(0, ...ring[1]), at(1, ...ring[1]), at(1, ...ring[2]), at(0, ...ring[2]), MAT.step, o);
        // 外側的牆面拆成幾層，遠近的紋路才均勻
        const [A, B, C, D] = [low(0), low(1), at(1, 3.9, 0.8), at(0, 3.9, 0.8)];
        if (C[1] - B[1] > 0.4) q(A, B, C, D, MAT.brick, { ...o, v0: A[1], v1: D[1], c0: 0.6, c1: 1 });
      }
    }
  }

  /* ------------------------------------------------ 小金字塔 */
  for (const [x, z, r, h, seed] of [[-40, 62, 47, 54, 5], [-292, -18, 30, 33, 7], [-252, -86, 21, 23, 8], [-286, -128, 24, 26, 9]]) {
    let g = 99;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) g = Math.min(g, d.land.terrain(x + i * r, z + j * r));
    pyramid(Ex, { x, z, r, h, y: g }, { dh: r > 40 ? 2 : 1.7, seg: 9, seed, cap: r > 40 ? 0.72 : 0.9, gold: r < 40 });
  }

  /* ------------------------------------------------ 神殿柱頂的石樑：順著柱列一根接一根 */
  for (const row of d.beams)
    for (let i = 1; i < row.length; i++) {
      const [A, B] = [row[i - 1], row[i]];
      if (!A || !B) continue;
      const len = Math.hypot(B[0] - A[0], B[2] - A[2]);
      if (len > 16) continue;
      const yaw = Math.atan2(B[0] - A[0], B[2] - A[2]);
      const [x, z, y] = [(A[0] + B[0]) / 2, (A[2] + B[2]) / 2, Math.min(A[1], B[1])];
      Ex.box(x, y, z, A[3], A[4] + Math.abs(A[1] - B[1]), len + 0.9, yaw, MAT.smooth, { c0: 1.1, c1: 1.3 });
      Ex.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [x + Math.cos(yaw) * p * A[3] / 2 + Math.sin(yaw) * q * len / 2, y, z - Math.sin(yaw) * p * A[3] / 2 + Math.cos(yaw) * q * len / 2]), MAT.smooth, { c0: 0.62 });
    }

  /* ------------------------------------------------ 尼羅河石橋：一個一個圓拱 */
  {
    const [u0, u1] = map.decks[2];
    const [e0, e1] = [u0 * L - 1, u1 * L + 1];
    const span = 13.4;
    const n = Math.round((e1 - e0) / 0.84);
    const wy = map.nile.y;
    const p = {};
    const low = (s) => { const x = ((s - e0) % span) / span; const top = t.at(s, 0, a).y; return x < 0.1 || x > 0.9 ? wy - 5 : lerp(wy - 0.6, top - 1.75, Math.sqrt(Math.max(0, 1 - ((x - 0.5) / 0.4) ** 2))); };
    for (let i = 0; i < n; i++) {
      const ss = [e0 + ((e1 - e0) * i) / n, e0 + ((e1 - e0) * (i + 1)) / n];
      const pt = (k, o, yy) => { t.at(ss[k], 0, a); t.at(ss[k], o * (a.w + 3.42), p); return [p.x, yy ?? p.y - 0.5, p.z]; };
      const [l0, l1] = [low(ss[0] + 0.01), low(ss[1] - 0.01)];
      for (const sd of [-1, 1]) {
        const [A, B, C, D] = [pt(0, sd, l0), pt(1, sd, l1), pt(1, sd), pt(0, sd)];
        sd > 0 ? Ex.quad(B, A, D, C, MAT.step, { u0: ss[1], u1: ss[0], v0: l1, v1: D[1] }) : Ex.quad(A, B, C, D, MAT.step, { u0: ss[0], u1: ss[1], v0: l0, v1: D[1] });
      }
      Ex.quad(pt(0, -1, l0), pt(1, -1, l1), pt(1, 1, l1), pt(0, 1, l0), MAT.step, { c0: 0.55 });
      if (i % 16 === 0) for (const sd of [-1, 1]) { const q = pt(0, sd * 1.01, wy); Ex.box(q[0], wy - 5, q[2], 2.2, 7.4, 2.6, a.yaw, MAT.step); }
    }
  }

  for (const [S, g] of [[In, inner], [Ex, group]]) {
    const m = new THREE.Mesh(S.build(lamps), mat);
    m.receiveShadow = true;
    m.castShadow = true;
    m.matrixAutoUpdate = false;
    g.add(m);
  }

  const [devils, beam] = [whirls(land), ray(-133.5, 29.6, -86, roof.y)];
  const wrapped = mummies(d.mummies ?? [], d.q.level);
  group.add(devils, wrapped);
  inner.add(beam);
  const spin = devils.userData.tick;
  group.userData.tick = (t, cam, camera) => (spin(t), wrapped.userData.tick(t, cam, camera));

  /* 鏡頭在金字塔裡面多深：Stage 用它把天光收起來 */
  const road = {};
  group.userData.inner = inner;
  group.userData.depth = (cam) => {
    const o = land.road(cam.x, cam.z, road);
    const near = (cam.x - Y.x) ** 2 + (cam.z - Y.z) ** 2;
    const face = Y.r * (1 - (cam.y - y0) / Y.h);
    inner.visible = near < 190 ** 2;
    const in_ = Math.abs(cam.x - Y.x) < face && Math.abs(cam.z - Y.z) < face && o.dist < 45 && o.s > s0 - 20 && o.s < s1 + 20;
    return in_ ? smooth(-1, 20, o.s - s0) * smooth(-1, 15, s1 - o.s) : 0;
  };
  return group;
}
/* ------------------------------------------------------------ 遠方沙丘上慢慢走的小旋風：兩層捲起來的薄紗，只在路外面 */
const VEIL = (frag, color) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U },
  vertexShader: /* glsl */ `varying vec2 vQ; varying vec3 vW, vN; uniform float uTime;
    void main() {
      vQ = uv; vec3 p = position;
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x; // 越高越會搖
        p.xz += uv.y * uv.y * vec2(sin(uTime * 0.9 + uv.y * 3.0 + ph), cos(uTime * 0.7 + uv.y * 2.4 + ph)) * 2.2;
        vec4 w = instanceMatrix * vec4(p, 1.0); vN = mat3(instanceMatrix) * normal;
      #else
        vec4 w = vec4(p, 1.0); vN = normal;
      #endif
      vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `varying vec2 vQ; varying vec3 vW, vN; uniform sampler2D uNoise; uniform vec3 uHemi;
    ${SKY_GLSL}
    void main() {
      vec3 toF = vW - cameraPosition; float dist = length(toF); vec3 d = toF / max(dist, 0.001);
      float rim = abs(dot(normalize(vN + vec3(1e-4)), d)); float a; vec3 col = ${color};
      ${frag}
      if (a < 0.004) discard;
      gl_FragColor = vec4(aerial(col, d, dist), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
function whirls(land) {
  const tube = (k) => new THREE.LatheGeometry(Array.from({ length: 15 }, (_, i) => new THREE.Vector2(k * (0.7 + 4.2 * (i / 14) ** 1.7 + 1.5 * Math.exp(-i * 0.9)), i * 1.55)), 20);
  const mat = VEIL(/* glsl */ `
      float n = texture2D(uNoise, vec2(vQ.x * 1.0 + uTime * 0.30 + vQ.y * 1.1, vQ.y * 1.5 - uTime * 0.14)).b * 0.6 + texture2D(uNoise, vec2(vQ.x * 2.0 + uTime * 0.55 + vQ.y * 2.0, vQ.y * 0.9 - uTime * 0.1)).r * 0.5;
      a = smoothstep(0.44, 0.64, n) * smoothstep(1.0, 0.35, vQ.y) * smoothstep(0.0, 0.05, vQ.y) * smoothstep(0.02, 0.5, rim) * 0.80 * smoothstep(8.0, 26.0, dist);
      col *= 0.66 + 0.5 * n;`, 'vec3(0.74, 0.50, 0.25) * (uSunCol * 0.17 + uHemi * 0.55)');
  const at = [[-104, -246, 0.9], [72, -218, 0.7], [170, -272, 1.1], [-200, -300, 1], [-62, -334, 1.2], [44, -312, 0.8]];
  const o = {};
  const g = new THREE.Group();
  const meshes = [1, 0.62].map((k) => new THREE.InstancedMesh(tube(k), mat, at.length));
  const M = new THREE.Matrix4();
  for (const m of meshes) { m.frustumCulled = false; m.renderOrder = 4; g.add(m); }
  g.userData.tick = (t) => {
    at.forEach(([x0, z0, k], i) => {
      // 繞著自己的小圈圈慢慢逛，離路太近就縮回去
      const b = t * (0.05 + i * 0.006) + i * 2;
      const [x, z] = [x0 + Math.cos(b) * 9, z0 + Math.sin(b * 1.3) * 9];
      const e = land.road(x, z, o).dist - o.w;
      const s = k * (0.9 + 0.1 * Math.sin(t * 0.6 + i)) * smooth(9, 18, e);
      M.makeRotationY(t * (1.2 + i * 0.1)).scale({ x: s, y: s, z: s }).setPosition(x, land.terrain(x, z) - 0.4, z);
      for (const m of meshes) m.setMatrixAt(i, M);
    });
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
  };
  g.userData.tick(0);
  return g;
}

/** 從天花板斜斜照下來的一道柔光 */
function ray(x, y, z, top) {
  const g = new THREE.CylinderGeometry(1.5, 4.6, top - y, 22, 1, true);
  g.translate(x, (top + y) / 2, z);
  const m = new THREE.Mesh(g, VEIL('a = smoothstep(0.0, 0.5, vQ.y) * smoothstep(0.05, 0.9, rim) * (0.13 + 0.05 * texture2D(uNoise, vec2(vQ.x * 2.0, vQ.y * 0.3 - uTime * 0.015)).b);', 'vec3(1.0, 0.86, 0.56) * 1.15'));
  m.renderOrder = 4;
  m.matrixAutoUpdate = false;
  return m;
}

/** 火把、寶藏廳的燈：要比路面和牆先放好，才烤得到光 */
export function tombLamps(d) {
  const { map, track: t, L, s } = d;
  const a = {};
  const [s0, s1] = map.tunnel.map((u) => u * L);
  let i = 0;
  for (let e = s0 + 5; e < s1 - 3; e += 7.6, i++) {
    t.at(e, 0, a);
    if (a.z < HALL.z1 + 1 && a.z > HALL.z0 - 1) continue;
    const sd = i % 2 ? 1 : -1;
    const w = sd * (DOOR.w - 0.75);
    const [x, z] = [a.x - a.tz * w, a.z + a.tx * w];
    s.add('torch', x, a.y + 2.7, z, Math.atan2(sd * a.tz, -sd * a.tx), 1.15);
    d.lamp(x - (x - a.x) * 0.22, a.y + 4.6, z - (z - a.z) * 0.22, 17, '#ffbb74');
  }
}
