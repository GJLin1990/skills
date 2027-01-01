// 極光雪國的冰：結冰的大湖（連同湖上的冰洞）、雪橇滑道兩側彎彎的冰牆、冰河底下的水晶冰洞。
import * as THREE from 'three';
import { clamp, lerp, noise2, smooth } from '../sim/world.js';
import { U, patchMaterial } from './env.js';
import { ICE_GLSL, SNOW_GLSL, lakeIn, lightAt } from './ground.js';
import { Skin } from './skin.js';

const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
const TAU = Math.PI * 2;

/** 冰面上破開的洞：[x, z, 半徑]，都在湖中間，離路很遠。前兩個是獨角鯨跳出來和鑽回去的地方 */
export const HOLES = [[-195, 6, 4.8], [-245.5, 15, 4.2], [-118, 32, 4.2], [-168, 46, 4.6], [-138, 60, 3.0], [-126, 0, 2.8]];

/** 冰牆、冰洞、冰河共用的質感：藍藍的冰層、裂縫，朝上的地方積雪 */
function wallMaterial() {
  return patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), {
    key: 'icewall',
    uniforms: { uAurora: U.uAurora },
    vertPars: 'attribute vec2 aU; attribute vec3 aL; varying vec2 vU2; varying vec3 vL, vNw;',
    vert: 'vU2 = aU; vL = aL; vNw = normal;',
    fragPars: `varying vec2 vU2; varying vec3 vL, vNw; float gFine = 0.0, gSn = 0.0; ${SNOW_GLSL}`,
    color: /* glsl */ `{
      vec3 nw = normalize(vNw); float up = nw.y;
      float dist = length(vWPos - cameraPosition), near = smoothstep(45.0, 8.0, dist);
      vec2 q = vec2(vU2.x, vU2.y);
      float n1 = texture2D(uNoise, q * vec2(0.018, 0.050)).r, n2 = texture2D(uNoise, q * vec2(0.060, 0.170) + 0.4).b, n3 = texture2D(uNoise, q * 0.55).b;
      float lay = texture2D(uNoise, vec2(q.x * 0.010 + 0.06 * n1, vWPos.y * 0.155 + 0.25 * n1)).b; // 一年一年疊起來的冰層
      vec3 c = mix(vec3(0.045, 0.235, 0.520), vec3(0.330, 0.690, 0.900), clamp(0.10 + 0.62 * n1 + 0.45 * (lay - 0.35) + 0.20 * (n2 - 0.5), 0.0, 1.0));
      c = mix(c, vec3(0.720, 0.900, 0.970), smoothstep(0.60, 0.76, lay) * 0.55);
      float cr = smoothstep(0.016, 0.004, abs(texture2D(uNoise, q * vec2(0.034, 0.055) + 0.04 * (texture2D(uNoise, q * 0.21).rb - 0.5)).r - 0.5));
      c = mix(c, vec3(0.86, 0.96, 1.0), cr * 0.55);
      c *= 0.90 + 0.22 * (n3 - 0.5) * near + 0.05;
      float fs; vec3 sn = SNOW(vWPos.xz, texture2D(uNoise, vWPos.xz * 0.013).r, texture2D(uNoise, vWPos.xz * 0.12).b, fs);
      gSn = smoothstep(0.50, 0.72, up + (n2 - 0.5) * 0.30);
      gFine = mix((n2 * 0.05 + n3 * 0.014 - cr * 0.02) * near, fs, gSn);
      c = mix(c, sn, gSn);
      diffuseColor.rgb = c * vColor.rgb; }`,
    rough: 'roughnessFactor = mix(0.26 + 0.25 * texture2D(uNoise, vU2 * 0.2).b, 0.9, gSn);',
    normal: 'relief(gFine, 1.0)',
    // 冰會透光：自己淡淡地亮著，邊緣更藍
    emissive: /* glsl */ `{ float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
      totalEmissiveRadiance += diffuseColor.rgb * (vL * smoothstep(0.1, 0.9, uNight) + (1.0 - gSn) * (0.13 + 0.30 * uNight) + vL * 0.3 * (1.0 - gSn)) + (1.0 - gSn) * vec3(0.05, 0.20, 0.30) * rim * (0.3 + 0.5 * uNight); }`,
  });
}

/** 滑道冰牆的斷面：[離路緣多遠, 高度]。先平平地接著路面，越往上越直，頂端翻出去，積了雪 */
const CURL = [[0.7, -0.10], [1.15, 0.03], [1.6, 0.28], [1.95, 0.68], [2.2, 1.2], [2.34, 1.75], [2.5, 2.12], [2.85, 2.32], [3.4, 2.22], [4.1, 1.55], [5.0, 0.4], [6.2, -1.6]];

/** 冰洞的斷面：離地多高、往外多寬；s 是賽道距離 */
export function cavern(sim) {
  const { track: t, map } = sim;
  const L = t.length;
  const [s0, s1] = map.tunnel.map((u) => u * L);
  const a = {};
  return {
    s0, s1,
    at(s) {
      t.at(s, 0, a);
      const m = smooth(0, 16, s - s0) * smooth(0, 16, s1 - s);
      return { s, x: a.x, y: a.y, z: a.z, tx: a.tx, tz: a.tz, w: a.w, W: a.w + 2.7 + 2.2 * m + 0.7 * m * (noise2(s * 0.06, 3) - 0.5), H: 7.9 + 2.2 * m + 1.2 * m * (noise2(s * 0.07, 9) - 0.5), m };
    },
  };
}

export function frost(d) {
  const { sim, q, lamps, L } = d;
  const { track: t, map } = sim;
  const group = new THREE.Group();
  const mat = wallMaterial();
  const a = {};
  const add = (S, m = mat) => {
    const g = S.build();
    const p = g.attributes.position;
    const l = [];
    for (let i = 0; i < p.count; i++) lightAt(lamps, p.getX(i), p.getY(i), p.getZ(i), l);
    g.setAttribute('aL', f32(l, 3));
    const o = new THREE.Mesh(g, m);
    o.receiveShadow = o.castShadow = true;
    o.matrixAutoUpdate = false;
    group.add(o);
    return o;
  };
  const W = new THREE.Color(1, 1, 1);
  const shade = (k) => W.clone().multiplyScalar(k);

  /* ------------------------------------------------ 滑道：兩邊彎起來的冰牆，分段才好剔除 */
  {
    const [c0, c1] = [map.chute[0] * L, map.chute[1] * L];
    const P = [0];
    for (let i = 1; i < CURL.length; i++) P.push(P[i - 1] + Math.hypot(CURL[i][0] - CURL[i - 1][0], CURL[i][1] - CURL[i - 1][1]));
    const step = [3, 2.2, 1.7][q.level];
    const len = 76;
    for (let b = c0; b < c1; b += len)
      for (const sd of [-1, 1]) {
        const e = Math.min(c1, b + len);
        const n = Math.max(2, Math.round((e - b) / step));
        const S = new Skin();
        S.grid(n, CURL.length - 1, (i, k) => {
          const s = lerp(b, e, i / n);
          const grow = smooth(0, 13, s - c0) * smooth(0, 13, c1 - s);
          t.at(s, 0, a);
          const wave = 1 + 0.16 * (noise2(s * 0.05, sd * 7) - 0.4) + 0.10 * (noise2(s * 0.19, sd * 3) - 0.5);
          const [o, h] = CURL[k];
          const lip = k > 5 && k < 10 ? 0.16 * (noise2(s * 0.33, k * 1.7 + sd) - 0.5) : 0;
          t.at(s, sd * (a.w + o + lip), a);
          return { p: [a.x, a.y + (h > 0 ? h * grow * wave : h - (1 - grow) * 0.2) + lip * grow, a.z], u: [s, P[k]], c: shade(k < 2 ? 0.92 : 1) };
        }, sd < 0);
        add(S);
      }
  }

  /* ------------------------------------------------ 水晶冰洞：裡面一格一格的波浪冰壁，外面是一整塊冰河 */
  const cv = cavern(sim);
  {
    const { s0, s1 } = cv;
    const n = Math.round((s1 - s0) / [2.4, 1.7, 1.3][q.level]);
    const m = [18, 26, 34][q.level];
    /** 冰壁上被風吹出來的一格一格凹洞 */
    const cup = (s, v) => {
      const [x, y] = [s / 3.1, v * 7.5];
      let b = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const [cx, cy] = [Math.floor(x) + i, Math.floor(y) + j];
        const h = Math.sin(cx * 127.1 + cy * 311.7) * 43758.5453;
        const h2 = Math.sin(cx * 269.5 + cy * 183.3) * 43758.5453;
        b = Math.min(b, Math.hypot(x - cx - 0.5 - 0.62 * (h - Math.floor(h) - 0.5), y - cy - 0.5 - 0.62 * (h2 - Math.floor(h2) - 0.5)));
      }
      return clamp(b, 0, 1);
    };
    const arch = (s, v, out = 0) => {
      const P = cv.at(s);
      const th = lerp(0.03, 0.97, v) * Math.PI;
      const [cs, sn] = [Math.cos(th), Math.sin(th)];
      const o = Math.sign(cs) * Math.abs(cs) ** 0.72 * (P.W + out);
      const y = Math.sign(sn) * Math.abs(sn) ** 0.80 * (P.H + out);
      return [P, o, y, sn];
    };
    const S = new Skin();
    // k = 0 和最後一排是牆腳：從路面旁邊接上去，才不會看到縫
    S.grid(n, m + 4, (i, k) => {
      const s = lerp(s0, s1, i / n);
      const foot = k < 2 ? k : k > m + 2 ? m + 4 - k : -1;
      if (foot >= 0) {
        const P = cv.at(s);
        const o = (k < 2 ? 1 : -1) * lerp(P.w + 2.5, P.W - 0.25, foot * 0.9);
        return { p: [P.x - P.tz * o, P.y + (foot ? 0.34 : -0.08), P.z + P.tx * o], u: [s, k < 2 ? foot - 2 : 26 - foot], c: shade(0.95) };
      }
      const v = (k - 2) / m;
      const [P, o, y, sn] = arch(s, v);
      const c = cup(s, v);
      const g = 1 + (0.085 - 0.15 * c) * P.m * smooth(0.05, 0.4, sn) ;
      const oo = o * g;
      return { p: [P.x - P.tz * oo, P.y + y * g, P.z + P.tx * oo], u: [s, v * 24], c: shade(1.16 - 0.55 * smooth(0.45, 0.05, c) * P.m) };
    });
    add(S);
    // 外面：高高低低的冰河，頂上積雪
    const N = Math.round((s1 - s0) / 3.4);
    const M = 26;
    const outer = (s, v) => {
      const P = cv.at(s);
      const th = v * Math.PI;
      const [cs, sn] = [Math.cos(th), Math.sin(th)];
      const end = smooth(0, 9, s - s0) * smooth(0, 9, s1 - s);
      const blk = Math.max(0, noise2(s * 0.085, v * 6 + 4) + 0.4 * (noise2(s * 0.3, v * 15) - 0.5));
      const o = Math.sign(cs) * Math.abs(cs) ** 0.8 * (P.w + 11 + 7 * end + 5 * (Math.min(1, blk) - 0.5));
      const y = sn ** 0.5 * (12.9 + 5.4 * end * (0.35 + blk) + 1.2 * blk) - (sn < 0.02 ? 1.4 : 0);
      const [x, z] = [P.x - P.tz * o, P.z + P.tx * o];
      return { p: [x, Math.abs(o) > P.w + 4 && y < 2 ? d.land.terrain(x, z) - 0.8 + y : P.y + y, z], u: [s, v * 46] };
    };
    const O = new Skin();
    O.grid(N, M, (i, k) => outer(lerp(s0, s1, i / N), k / M), true);
    for (const e of [0, 1]) {
      const s = e ? s1 : s0;
      O.grid(4, M, (i, k) => {
        const v = k / M;
        const [P, o, y] = arch(s, v);
        const A = [P.x - P.tz * o, P.y + y, P.z + P.tx * o];
        const B = outer(s, v).p;
        const f = i / 4;
        const jut = Math.sin(f * Math.PI) * (0.9 + 1.2 * noise2(k * 0.7, 3 + e * 9)) * (e ? 1 : -1);
        return { p: [lerp(A[0], B[0], f) + P.tx * jut, lerp(A[1], B[1], f), lerp(A[2], B[2], f) + P.tz * jut], u: [v * 40, f * 9] };
      }, !e);
    }
    add(O);
  }

  /* ------------------------------------------------ 結冰的湖 */
  {
    const { lake } = map;
    const A = [72, 110, 150][q.level];
    const R = [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.82, 0.9, 0.96, 1, 1.035];
    const pos = [];
    const E = [];
    const l = [];
    const idx = [];
    for (const r of R) for (let i = 0; i <= A; i++) {
      const th = (i / A) * TAU;
      const far = lake.r + lakeIn(lake, lake.x + Math.cos(th) * lake.r, lake.z + Math.sin(th) * lake.r);
      const x = lake.x + Math.cos(th) * far * r;
      const z = lake.z + Math.sin(th) * far * r;
      pos.push(x, -0.035, z);
      E.push(far * (1 - r));
      lightAt(lamps, x, 0, z, l);
    }
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < A; i++) { const p = j * (A + 1) + i; idx.push(p, p + 1, p + A + 1, p + 1, p + A + 2, p + A + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', f32(pos, 3)).setAttribute('aE', f32(E, 1)).setAttribute('aL', f32(l, 3)).setAttribute('normal', f32(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    const ice = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.2 }), {
      key: 'lake',
      uniforms: { uAurora: U.uAurora, uHole: { value: HOLES.map((h) => new THREE.Vector3(...h)) } },
      vertPars: 'attribute float aE; attribute vec3 aL; varying float vE; varying vec3 vL;',
      vert: 'vE = aE; vL = aL;',
      fragPars: `varying float vE; varying vec3 vL; float gRo, gFine = 0.0; vec3 gGl; uniform vec3 uHole[${HOLES.length}]; ${ICE_GLSL} ${SNOW_GLSL}`,
      color: /* glsl */ `{
        vec3 vw = normalize(vWPos - cameraPosition), gl; float ro, sf;
        float n1 = texture2D(uNoise, vWPos.xz * 0.013).r, n2 = texture2D(uNoise, vWPos.xz * 0.12).b, n3 = texture2D(uNoise, vWPos.xz * 0.62).b;
        vec3 c = ICE(vWPos.xz, vw, 1.0, ro, gl), sn = SNOW(vWPos.xz, n1, n2, sf);
        // 風吹過來的雪：一片一片蓋在冰上，靠岸越來越厚
        float dr = smoothstep(0.50, 0.66, texture2D(uNoise, mat2(0.86, 0.51, -0.51, 0.86) * vWPos.xz * vec2(0.011, 0.030)).r + 0.16 * (n2 - 0.5)) * 0.85;
        dr = max(dr, smoothstep(9.0, 1.0, vE + 5.0 * (n2 - 0.5)));
        float h = 9.0, rim = 0.0;
        for (int i = 0; i < ${HOLES.length}; i++) if (uHole[i].z > 0.0) { float l = length(vWPos.xz - uHole[i].xy) - uHole[i].z * (1.0 + 0.22 * (n2 - 0.5) + 0.05 * (n3 - 0.5)); h = min(h, l); }
        if (h < 2.4) {
          dr = max(dr, smoothstep(2.4, 0.5, h + n3) * 0.9);
          float in1 = smoothstep(0.05, -0.08, h);
          vec2 w = vWPos.xz * 0.16 + uTime * vec2(0.012, 0.009); float rp = texture2D(uNoise, w).b - texture2D(uNoise, w * 1.7 + 0.4 - uTime * 0.01).b;
          vec3 R = normalize(vec3(vw.x + rp * 0.22, max(0.05, -vw.y), vw.z + rp * 0.2));
          vec3 wt = mix(vec3(0.010, 0.085, 0.130), vec3(0.030, 0.230, 0.290), smoothstep(-0.2, -2.6, h));
          c = mix(mix(c, sn, dr), wt, in1); gl = mix(gl * (1.0 - dr), skyBase(R) * (0.10 + 0.55 * pow(1.0 - clamp(-vw.y, 0.0, 1.0), 3.0)) + wt * 0.35, in1); ro = mix(mix(ro, 0.9, dr), 0.08, in1);
          c = mix(c, vec3(0.45, 0.78, 0.88), smoothstep(0.16, 0.0, abs(h + 0.16)) * 0.8);
        } else { c = mix(c, sn, dr); gl *= 1.0 - dr; ro = mix(ro, 0.9, dr); gFine = sf * dr; }
        diffuseColor.rgb = c; gRo = ro; gGl = gl; }`,
      rough: 'roughnessFactor = gRo;',
      normal: 'relief(gFine, 1.0)',
      emissive: 'totalEmissiveRadiance += gGl + diffuseColor.rgb * vL * smoothstep(0.1, 0.9, uNight);',
    });
    const o = new THREE.Mesh(g, ice);
    o.receiveShadow = true;
    o.matrixAutoUpdate = false;
    group.add(o);
  }

  /** 鏡頭在冰洞多裡面 */
  group.userData.depth = (cam) => {
    const o = sim.waves.road(cam.x, cam.z, (group.userData.o ??= {}));
    return o.dist > o.w + 6 || cam.y > o.y + 11 ? 0 : smooth(cv.s0 - 2, cv.s0 + 16, o.s) * smooth(cv.s1 + 2, cv.s1 - 16, o.s);
  };
  return group;
}
