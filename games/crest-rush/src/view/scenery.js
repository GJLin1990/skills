// 場景：澎湖。玄武岩柱、跨海大橋、漁翁島燈塔、雙心石滬、中屯風車、漁村、小管船
import * as THREE from 'three';
import { Rails } from './rails.js';
import { RAIL } from '../sim/ski.js';
import { BRIDGE, QUAY, WHALE, HALF, FIELD_N, WORLD_SIZE, mulberry, noise2, lerp, smooth } from '../sim/world.js';
import { patchMaterial, U } from './env.js';
import { Life } from './life.js';
import { MIRROR_LAYER } from './mirror.js';
import { Builder, mat4, canvasTexture } from './kit.js';

const CREAM = '#f1ead9';
const ORANGE = '#f0431d';
const YELLOW = '#ffb81f';
const INK = '#1b1f24';
const TEAL = '#0b8f9c';
const RIGHT = (a) => [-a.tz, a.tx];

const glowPart = {
  vertPars: 'attribute float glow; varying float vGlow;',
  vert: 'vGlow = glow;',
  fragPars: 'varying float vGlow;',
  emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * mix(0.12, 2.6, smoothstep(0.15, 1.0, uNight));',
  key: 'glow',
};

export class Scenery {
  constructor(scene, sim, q) {
    this.sim = sim;
    this.scene = scene;
    this.q = q;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.props = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), glowPart);
    this.lamps = [];
    this.#terrain();
    this.#columns();
    const b = new Builder();
    this.#bridge(b);
    this.#lighthouse(b);
    this.#weir(b);
    this.#village(b);
    this.#quay(b);
    this.#horizon(b);
    this.#turbinePoles(b);
    const stat = new THREE.Mesh(b.build(), this.props);
    stat.matrixAutoUpdate = false;
    this.group.add(stat);
    this.#rotors();
    this.#gates();
    this.#ramps();
    this.#whirls();
    this.#buoys();
    this.rails = new Rails(this.group, this.sim, q);
    this.#boats();
    this.#pickups();
    this.#plants();
    this.#crowd();
    this.#beam();
    this.life = new Life(this);
    // 哪些東西要出現在水面倒影裡：不透明、夠大的都算
    this.group.traverse((o) => {
      if (o.isMesh && !o.material.transparent && !o.userData.noMirror) o.layers.enable(MIRROR_LAYER);
    });
  }

  h(x, z) {
    return this.sim.sea.heightAt(x, z);
  }

  /* ------------------------------------------------ 地形（只畫露出水面的格子） */
  #terrain() {
    const { sea } = this.sim;
    const n = FIELD_N;
    const st = this.q.terrainStep;
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
      key: 'terrain',
      color: /* glsl */ `
        {
          vec3 wn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
          float up = abs(wn.y);
          float n1 = texture2D(uNoise, vWPos.xz * 0.013).r;
          float n2 = texture2D(uNoise, vWPos.xz * 0.11).b;
          float hh = vWPos.y + (n1 - 0.5) * 1.6;
          vec3 sand = mix(vec3(0.86, 0.74, 0.52), vec3(0.95, 0.88, 0.70), n2);
          sand *= mix(0.52, 1.0, smoothstep(0.05, 0.75, vWPos.y)); // 濕沙
          vec3 g1 = mix(vec3(0.30, 0.36, 0.10), vec3(0.50, 0.47, 0.17), n1 * 1.3);
          vec3 grass = mix(g1, vec3(0.20, 0.29, 0.08), smoothstep(0.35, 0.75, n2) * 0.7);
          float fl = smoothstep(0.70, 0.80, texture2D(uNoise, vWPos.xz * 0.31).b) * smoothstep(0.45, 0.62, n1);
          grass = mix(grass, mix(vec3(0.86, 0.22, 0.05), vec3(0.95, 0.60, 0.08), n2), fl * 0.75); // 天人菊
          vec3 rock = mix(vec3(0.10, 0.095, 0.09), vec3(0.24, 0.20, 0.16), n2);
          vec3 c = mix(sand, grass, smoothstep(1.0, 1.9, hh));
          c = mix(rock, c, smoothstep(0.55, 0.78, up));
          diffuseColor.rgb = c;
        }`,
    });
    // 有岩柱的地方把地形壓到柱頂以下，免得斜面從柱縫穿出來
    const vh = Float32Array.from(sea.height);
    for (const [x, z, , , top] of this.sim.columns) {
      const ci = Math.round((x + HALF) / sea.cell);
      const cj = Math.round((z + HALF) / sea.cell);
      for (let j = cj - 1; j <= cj + 1; j++)
        for (let i = ci - 1; i <= ci + 1; i++) {
          if (i < 0 || j < 0 || i >= n || j >= n) continue;
          vh[j * n + i] = Math.min(vh[j * n + i], top - 0.9);
        }
    }
    const blocks = 8;
    const per = Math.ceil((n - 1) / blocks / st) * st;
    for (let bj = 0; bj < blocks; bj++)
      for (let bi = 0; bi < blocks; bi++) {
        const pos = [];
        const nor = [];
        const idx = [];
        const map = new Map();
        const vert = (i, j) => {
          i = Math.min(i, n - 1);
          j = Math.min(j, n - 1);
          const id = j * n + i;
          let v = map.get(id);
          if (v === undefined) {
            v = pos.length / 3;
            map.set(id, v);
            pos.push(-HALF + i * sea.cell, vh[id], -HALF + j * sea.cell);
            const H = (a, b) => sea.height[Math.max(0, Math.min(n - 1, b)) * n + Math.max(0, Math.min(n - 1, a))];
            const nx = H(i - 1, j) - H(i + 1, j);
            const nz = H(i, j - 1) - H(i, j + 1);
            const l = Math.hypot(nx, 2 * sea.cell, nz);
            nor.push(nx / l, (2 * sea.cell) / l, nz / l);
          }
          return v;
        };
        for (let j = bj * per; j < Math.min(n - 1, (bj + 1) * per); j += st)
          for (let i = bi * per; i < Math.min(n - 1, (bi + 1) * per); i += st) {
            const hs = [
              [i, j],
              [i + st, j],
              [i, j + st],
              [i + st, j + st],
            ].map(([a, b]) => vh[Math.min(b, n - 1) * n + Math.min(a, n - 1)]);
            if (Math.max(...hs) < -1.1) continue;
            const a = vert(i, j);
            const b = vert(i + st, j);
            const c = vert(i, j + st);
            const d = vert(i + st, j + st);
            idx.push(a, c, b, b, c, d);
          }
        if (!idx.length) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setIndex(idx);
        const m = new THREE.Mesh(g, mat);
        m.matrixAutoUpdate = false;
        this.group.add(m);
      }
  }

  /* ------------------------------------------------ 柱狀玄武岩 */
  #columns() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1).translate(0, 0.5, 0).toNonIndexed();
    geo.computeVertexNormals();
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.86 }), {
      key: 'basalt',
      vertPars: 'varying float vTopF; flat varying float vRnd; varying float vFace; attribute float rnd;',
      vert: 'vTopF = step(0.5, normal.y) - step(0.5, -normal.y); vRnd = rnd; vFace = uv.x * 6.0;',
      fragPars: 'varying float vTopF; flat varying float vRnd; varying float vFace;',
      color: /* glsl */ `
        {
          float n1 = texture2D(uNoise, vec2(vWPos.x + vWPos.z, vWPos.y * 0.35) * 0.05).r;
          float n2 = texture2D(uNoise, vec2(vWPos.x * 0.7 - vWPos.z * 0.7, vWPos.y) * 0.17).b;
          vec3 c = mix(vec3(0.17, 0.155, 0.145), vec3(0.42, 0.345, 0.265), n1 * 0.8 + vRnd * 0.28);
          c *= 0.78 + n2 * 0.55;
          // 每個面再分成兩根細柱：明暗不同、中間有深溝
          float side = 1.0 - smoothstep(0.4, 0.9, abs(vTopF));
          float hf = vFace * 2.0; float id = floor(hf); float q = fract(hf);
          float r1 = fract(sin(id * 12.99 + vRnd * 78.2) * 43758.5);
          float gr = smoothstep(0.0, 0.16, q) * smoothstep(1.0, 0.84, q);
          float dc = length(vWPos - cameraPosition);
          c *= mix(1.0, (0.78 + 0.44 * r1) * mix(0.36, 1.0, gr), side * (1.0 - smoothstep(90.0, 260.0, dc) * 0.6));
          // 柱身的水平節理
          float y = vWPos.y * 0.62 + (r1 + vRnd) * 7.0;
          float seam = smoothstep(0.03, 0.0, abs(fract(y + n2 * 0.1) - 0.5));
          c *= 1.0 - seam * 0.42 * side;
          // 鐵鏽色風化、頂端草皮、潮間帶藻痕
          c = mix(c, vec3(0.42, 0.24, 0.12), smoothstep(0.60, 0.82, n1) * 0.45);
          vec3 turf = mix(vec3(0.27, 0.33, 0.10), vec3(0.50, 0.45, 0.17), n2);
          c = mix(c, turf, smoothstep(0.5, 1.0, vTopF) * step(4.0, vWPos.y) * 0.92);
          float wet = smoothstep(1.5 + n2, 0.2, vWPos.y);
          c = mix(c, vec3(0.045, 0.055, 0.045), wet * 0.8);
          diffuseColor.rgb = c;
        }`,
      rough: 'roughnessFactor = mix(roughnessFactor, 0.32, smoothstep(1.3, 0.2, vWPos.y));',
    });
    const make = (this.columnsOf = (list, yaw) => {
      const g = geo.clone();
      g.setAttribute('rnd', new THREE.InstancedBufferAttribute(Float32Array.from(list, (c) => c[5]), 1));
      const im = new THREE.InstancedMesh(g, mat, list.length);
      list.forEach(([x, z, r, bot, top], i) => im.setMatrixAt(i, mat4(x, bot, z, 0, yaw ?? list[i][6], 0, r * 1.02, top - bot, r * 1.02)));
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      this.group.add(im);
    });
    // 依區塊分組，讓視錐剔除有效
    const cells = new Map();
    for (const c of this.sim.columns) {
      const k = `${Math.floor(c[0] / 70)},${Math.floor(c[1] / 70)}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(c);
    }
    for (const l of cells.values()) make(l, 0);
    make(this.sim.arch, WHALE.yaw);
  }

  /* ------------------------------------------------ 跨海大橋 */
  #bridge(b) {
    const { x0, z0, x1, z1, deck } = BRIDGE;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    const at = (d, side = 0, y = deck) => [x0 + Math.sin(yaw) * d + Math.cos(yaw) * side, y, z0 + Math.cos(yaw) * d - Math.sin(yaw) * side];
    const mid = at(len / 2);
    b.box(8.4, 1.1, len + 24, mat4(mid[0], deck, mid[2], 0, yaw), '#d9d3c4');
    b.box(9, 0.35, len + 24, mat4(mid[0], deck + 0.62, mid[2], 0, yaw), '#8d8f8e');
    for (const s of [-4.3, 4.3]) {
      const p = at(len / 2, s, deck + 1.35);
      b.box(0.16, 0.16, len + 24, mat4(p[0], p[1], p[2], 0, yaw), CREAM);
      const q = at(len / 2, s, deck + 0.95);
      b.box(0.12, 0.12, len + 24, mat4(q[0], q[1], q[2], 0, yaw), CREAM);
    }
    for (const [x, z] of this.sim.piers) {
      b.cyl(1.9, 1.55, 18, 10, mat4(x, 5, z), '#c9c2b2');
      b.box(9, 1.3, 2.6, mat4(x, deck - 1.1, z, 0, yaw), '#cfc8b8');
      b.cyl(3, 3, 1.2, 12, mat4(x, 0.6, z), '#7c7a72');
    }
    // 主跨：雙拱，跨過航道
    const tr = this.sim.track;
    const nb = tr.nearest(-112, -258, -1, 0, {});
    const c = tr.at(nb.s);
    const dMid = (c.x - x0) * Math.sin(yaw) + (c.z - z0) * Math.cos(yaw);
    const half = 34;
    for (const s of [-4.6, 4.6]) {
      let prev = null;
      for (let i = 0; i <= 18; i++) {
        const u = i / 18;
        const d = dMid - half + u * half * 2;
        const y = deck + 0.6 + 14 * 4 * u * (1 - u);
        const p = at(d, s, y);
        if (prev) b.rod(prev, p, 0.55, ORANGE, 8);
        if (i > 0 && i < 18 && i % 2 === 0) b.rod(p, at(d, s, deck + 0.6), 0.1, CREAM, 4);
        prev = p;
      }
    }
    for (const u of [0.3, 0.5, 0.7]) {
      const d = dMid - half + u * half * 2;
      const y = deck + 0.6 + 14 * 4 * u * (1 - u);
      b.rod(at(d, -4.6, y), at(d, 4.6, y), 0.3, ORANGE, 6);
    }
    for (let d = 8; d < len; d += 21)
      for (const s of [-4.3, 4.3]) {
        const p = at(d, s, deck + 1);
        b.rod(p, [p[0], p[1] + 4.6, p[2]], 0.08, '#6d7377', 5);
        const q = at(d, s * 0.78, deck + 5.7);
        b.ball(0.3, mat4(q[0], q[1], q[2], 0, 0, 0, 1, 0.6, 1), '#ffe2a4', 2.2, 8, 6);
      }
  }

  /* ------------------------------------------------ 漁翁島燈塔 */
  #lighthouse(b) {
    let best = null;
    for (let x = 160; x < 226; x += 3)
      for (let z = 262; z < 326; z += 3) {
        const h = this.h(x, z);
        if (h < 8) continue;
        const s = this.sim.sea.shoreAt(x, z);
        const score = -Math.abs(s + 13) - Math.hypot(x - 192, z - 276) * 0.15;
        if (!best || score > best[0]) best = [score, x, z, h];
      }
    const [, x, z, h] = best ?? [0, 196, 290, 10];
    this.light = new THREE.Vector3(x, h + 21.4, z);
    const y = h - 0.6;
    b.cyl(5.6, 5.4, 1.5, 24, mat4(x, y + 0.7, z), '#d8d2c2');
    b.cyl(3.1, 2.2, 17, 24, mat4(x, y + 9.4, z), '#fbf8ef');
    b.cyl(2.35, 2.95, 0.8, 24, mat4(x, y + 18.2, z), '#fbf8ef');
    b.cyl(3.1, 3.1, 0.25, 24, mat4(x, y + 18.7, z), INK);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.rod([x + Math.cos(a) * 2.95, y + 18.8, z + Math.sin(a) * 2.95], [x + Math.cos(a) * 2.95, y + 19.9, z + Math.sin(a) * 2.95], 0.05, INK, 4);
    }
    b.add(new THREE.TorusGeometry(2.95, 0.07, 5, 24), mat4(x, y + 19.9, z, Math.PI / 2), INK);
    b.cyl(1.55, 1.55, 2.5, 12, mat4(x, y + 20.2, z), '#ffe9b0', 3);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.rod([x + Math.cos(a) * 1.6, y + 19, z + Math.sin(a) * 1.6], [x + Math.cos(a) * 1.6, y + 21.5, z + Math.sin(a) * 1.6], 0.09, INK, 4);
    }
    b.add(new THREE.SphereGeometry(1.9, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat4(x, y + 21.4, z), INK);
    b.ball(0.32, mat4(x, y + 23.5, z), INK, 0, 8, 6);
    // 旁邊的石造宿舍
    for (const [dx, dz, w, d] of [[-9.5, 5, 7, 4.4], [6.5, 9, 5.2, 4]]) this.#house(b, x + dx, this.h(x + dx, z + dz), z + dz, w, d, 2.6, 0.4, '#f4efe2', '#8a8c88');
  }

  #house(b, x, y, z, w, d, h, yaw, wall, roof, lit = 0) {
    if (y < 1) return;
    b.box(w, h + 2, d, mat4(x, y + h / 2 - 1, z, 0, yaw), wall);
    // 山牆屋頂
    const s = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.35, 0), new THREE.Vector2(d / 2 + 0.35, 0), new THREE.Vector2(0, d * 0.32)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: w + 0.5, bevelEnabled: false }).translate(0, 0, -(w + 0.5) / 2);
    b.add(g, mat4(x, y + h, z, 0, yaw + Math.PI / 2), roof);
    // 門窗（朝海的一面）
    const c = Math.cos(yaw);
    const n = Math.sin(yaw);
    const put = (u, v, ww, hh, col, gl) => {
      for (const f of [-1, 1]) {
        const lx = u;
        const lz = (d / 2 + 0.04) * f;
        b.box(ww, hh, 0.08, mat4(x + lx * c + lz * n, y + v, z - lx * n + lz * c, 0, yaw), col, gl);
      }
    };
    put(-w * 0.28, 1.45, w * 0.18, 0.9, '#ffd98a', lit);
    put(w * 0.28, 1.45, w * 0.18, 0.9, '#ffd98a', lit);
    put(0, 1.0, 0.95, 1.9, '#5b4636', 0);
  }

  /* ------------------------------------------------ 雙心石滬 */
  #weir(b) {
    const rnd = mulberry(8);
    const cols = ['#3a3631', '#4b443c', '#2c2a28', '#5a5247', '#6b6152'];
    const rock = new THREE.DodecahedronGeometry(1, 0);
    for (const path of this.sim.weir) {
      for (let i = 0; i < path.length - 1; i++) {
        const [ax, az] = path[i];
        const [bx, bz] = path[i + 1];
        const l = Math.hypot(bx - ax, bz - az);
        const yaw = Math.atan2(bx - ax, bz - az);
        b.box(1.7, 3.1, l + 0.4, mat4((ax + bx) / 2, -0.95, (az + bz) / 2, 0, yaw), '#4a443c');
        const k = Math.max(1, Math.round(l / 0.95));
        for (let j = 0; j < k; j++)
          for (const side of [-0.52, 0, 0.52]) {
            const u = (j + rnd()) / k;
            const s = 0.42 + rnd() * 0.24;
            b.add(
              rock,
              mat4(ax + (bx - ax) * u + Math.cos(yaw) * side, 0.52 + rnd() * 0.18 - Math.abs(side) * 0.3, az + (bz - az) * u - Math.sin(yaw) * side, rnd() * 3, rnd() * 3, 0, s, s * 0.7, s),
              cols[(rnd() * cols.length) | 0],
              0,
              true,
            );
          }
      }
    }
  }

  /* ------------------------------------------------ 漁村 */
  #village(b) {
    const rnd = mulberry(31);
    const placed = [];
    const walls = ['#e9e1cf', '#d9cdb4', '#f3ecdd', '#cfc6b3', '#bcd3cf', '#efd9b5'];
    const roofs = ['#c65a34', '#b14a2c', '#d8764a', '#54707a', '#7a6a5a'];
    let tries = 0;
    while (placed.length < 74 && tries++ < 5000) {
      const x = -300 + rnd() * 500;
      const z = 300 + rnd() * 90;
      const y = this.h(x, z);
      if (y < 1.6 || this.sim.sea.shoreAt(x, z) > -6) continue;
      if (x > QUAY.x0 - 6 && x < QUAY.x1 + 6 && z < QUAY.z1 + 6) continue;
      if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 11)) continue;
      placed.push([x, z]);
      const two = rnd() < 0.35;
      this.#house(b, x, y, z, 6 + rnd() * 5, 4.6 + rnd() * 2, two ? 5.4 : 3, (rnd() - 0.5) * 0.7, walls[(rnd() * walls.length) | 0], roofs[(rnd() * roofs.length) | 0], rnd() < 0.7 ? 1.6 : 0);
    }
    // 媽祖廟：紅牆、翹脊
    const tx = -44;
    const tz = 318;
    const ty = Math.max(1.8, this.h(tx, tz));
    b.box(19, 1.2, 12, mat4(tx, ty, tz), '#d6cdb9');
    b.box(15, 4.6, 8, mat4(tx, ty + 2.8, tz), '#b8372a');
    for (let i = -3; i <= 3; i++) b.cyl(0.32, 0.3, 4.4, 8, mat4(tx + i * 2.4, ty + 2.6, tz - 5), '#cf4a30');
    for (const [w, d, y, h] of [[18.5, 12, 5.0, 2.2], [11, 8, 7.7, 1.9]]) {
      const s = new THREE.Shape();
      s.moveTo(-d / 2, 0);
      s.quadraticCurveTo(-d / 4, h * 0.25, 0, h);
      s.quadraticCurveTo(d / 4, h * 0.25, d / 2, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -w / 2);
      b.add(g, mat4(tx, ty + y, tz, 0, Math.PI / 2), '#d9782f', 0, true);
      for (const e of [-1, 1]) {
        b.rod([tx + (e * w) / 2 - e * 2.6, ty + y + h, tz], [tx + (e * w) / 2 + e * 1.2, ty + y + h + 1.3, tz], 0.24, '#2f7d6d', 6, 0, 0.08);
      }
      b.box(w - 4, 0.45, 0.5, mat4(tx, ty + y + h, tz), '#2f7d6d');
    }
    for (const i of [-1, 1]) b.ball(0.62, mat4(tx + i * 3.6, ty + 3.9, tz - 5.6, 0, 0, 0, 1, 1.15, 1), '#ff5a3a', 2, 12, 8);
    this.temple = [tx, ty, tz];
  }

  /* ------------------------------------------------ 碼頭、看臺、旗串 */
  #quay(b) {
    const { x0, x1, z0, z1, top } = QUAY;
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    b.box(w, 6, z1 - z0, mat4(cx, top - 3, (z0 + z1) / 2), '#b9b3a5');
    b.box(w + 0.4, 0.35, 1.0, mat4(cx, top + 0.1, z0 + 0.45), '#e2dccb');
    for (let x = x0 + 4; x < x1; x += 9) {
      b.add(new THREE.TorusGeometry(0.55, 0.24, 6, 12), mat4(x, 0.4, z0 - 0.2), '#23262a');
      b.cyl(0.24, 0.3, 0.7, 8, mat4(x + 4.5, top + 0.5, z0 + 0.6), YELLOW);
    }
    // 三層看臺
    for (let i = 0; i < 3; i++) b.box(92, 0.75, 2.1, mat4(-42, top + 0.38 + i * 0.75, z0 + 6.5 + i * 2.1), ['#efe7d5', '#e3dac6', '#d6ccb6'][i]);
    // 帳篷
    const tents = [[-118, ORANGE], [-108, CREAM], [30, TEAL], [41, YELLOW], [52, ORANGE]];
    for (const [x, c] of tents) {
      b.cyl(3.4, 0.1, 1.9, 4, mat4(x, top + 3.6, z0 + 8, 0, Math.PI / 4), c, 0.25, true);
      for (const [dx, dz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) b.rod([x + dx, top, z0 + 8 + dz], [x + dx, top + 2.8, z0 + 8 + dz], 0.07, '#eeeeee', 4);
      b.box(3.6, 0.9, 0.9, mat4(x, top + 0.5, z0 + 6.6), '#c9a77a');
    }
    // 旗桿與三角旗串
    const cols = [ORANGE, YELLOW, CREAM, TEAL];
    const flag = new THREE.BufferGeometry();
    flag.setAttribute('position', new THREE.Float32BufferAttribute([-0.34, 0, 0, 0.34, 0, 0, 0, -0.8, 0.12, 0.34, 0, 0, -0.34, 0, 0, 0, -0.8, 0.12], 3));
    flag.computeVertexNormals();
    let k = 0;
    for (let x = x0 + 6; x < x1 - 14; x += 15) {
      const a = [x, top + 6.6, z0 + 2.2];
      const c = [x + 15, top + 6.6, z0 + 2.2];
      b.rod([x, top, z0 + 2.2], [x, top + 7, z0 + 2.2], 0.09, '#f3efe4', 5);
      b.ball(0.2, mat4(x, top + 7, z0 + 2.2), YELLOW, 1.4, 8, 6);
      for (let i = 0; i < 13; i++) {
        const u = (i + 0.5) / 13;
        const y = lerp(a[1], c[1], u) - 1.5 * 4 * u * (1 - u);
        b.add(flag, mat4(lerp(a[0], c[0], u), y, a[2], 0, 0, 0), cols[k++ % 4], 0.3);
      }
    }
    // 燈塔造型的防波堤頭燈
    for (const [x, c] of [[x0 - 1, '#d8392b'], [x1 + 1, '#1f8f5a']]) {
      b.cyl(1.3, 0.9, 5, 14, mat4(x, top + 2.4, z0 + 3), c);
      b.cyl(0.6, 0.6, 0.9, 10, mat4(x, top + 5.4, z0 + 3), '#fff2c4', 2.5);
      b.cyl(1.0, 0.1, 0.7, 12, mat4(x, top + 6.1, z0 + 3), CREAM);
    }
  }

  /* ------------------------------------------------ 遠景方山島 */
  #horizon(b) {
    const rnd = mulberry(12);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + rnd() * 0.4;
      const r = 860 + rnd() * 620;
      const w = 90 + rnd() * 190;
      const h = 16 + rnd() * 30;
      const g = new THREE.CylinderGeometry(w * 0.9, w, h, 16, 2);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k);
        const z = p.getZ(k);
        const f = 1 + noise2(x * 0.01 + i, z * 0.01) * 0.34;
        p.setXYZ(k, x * f, p.getY(k) + (p.getY(k) > 0 ? noise2(x * 0.02, z * 0.02 + i) * 3 : 0), z * f * 0.6);
      }
      b.add(g, mat4(Math.sin(a) * r, h / 2 - 3, Math.cos(a) * r, 0, rnd() * 3), '#6c6f52', 0, true);
    }
  }

  /* ------------------------------------------------ 中屯風車 */
  #turbinePoles(b) {
    this.turbines = [];
    const spots = [[-70, -30], [-38, 14], [4, 44], [48, 18], [70, -44], [18, -62]];
    for (const [x, z] of spots) {
      const y = this.h(x, z);
      if (y < 2) continue;
      const H = 40;
      b.cyl(1.35, 0.8, H, 14, mat4(x, y + H / 2 - 1, z), '#f7f6f1');
      b.cyl(2.6, 2.6, 1.2, 16, mat4(x, y + 0.2, z), '#cfcabd');
      const yaw = 0.75;
      b.box(2.3, 2.2, 5.6, mat4(x, y + H, z, 0, yaw), '#f1efe8');
      b.box(2.36, 0.5, 5.7, mat4(x, y + H - 0.4, z, 0, yaw), ORANGE);
      this.turbines.push({ x: x + Math.sin(yaw) * 3.4, y: y + H, z: z + Math.cos(yaw) * 3.4, yaw, ph: x });
    }
  }

  #rotors() {
    const b = new Builder();
    b.add(new THREE.SphereGeometry(1.1, 12, 8), mat4(0, 0, 0, 0, 0, 0, 1, 1, 1.4), '#f1efe8');
    const s = new THREE.Shape();
    s.moveTo(-0.45, 0.6);
    s.lineTo(0.55, 0.6);
    s.quadraticCurveTo(1.15, 3.4, 0.62, 8);
    s.lineTo(0.12, 19);
    s.lineTo(-0.1, 19);
    s.lineTo(-0.45, 6);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false, curveSegments: 4 });
    for (let i = 0; i < 3; i++) b.add(g, new THREE.Matrix4().makeRotationZ((i / 3) * Math.PI * 2).multiply(mat4(0, 0, 0, 0, 0.22)), '#fbfaf5', 0, true);
    this.rotor = new THREE.InstancedMesh(b.build(), this.props, this.turbines.length);
    this.rotor.frustumCulled = false;
    this.group.add(this.rotor);
  }

  /* ------------------------------------------------ 賽道龍門架：桁架結構 + LED 看板 */
  #gates() {
    this.gateLabels = [];
    for (const g of this.sim.gates) {
      const b = new Builder();
      const H = g.index ? 8.2 : 10.2;
      const S = 0.62; // 桁架半寬
      const steel = '#262e35';
      const lamp = g.index ? '#29d9ff' : '#ff4a22';
      // a→b 的四柱桁架，ex/ey 為截面兩軸
      const truss = (a, c, ex, ey, n) => {
        const at = (u, i, j) => [0, 1, 2].map((k) => lerp(a[k], c[k], u) + ex[k] * i * S + ey[k] * j * S);
        for (const i of [-1, 1]) for (const j of [-1, 1]) b.rod(at(0, i, j), at(1, i, j), 0.115, steel, 6);
        for (let k = 0; k < n; k++) {
          const [u, v] = [k / n, (k + 1) / n];
          const f = k % 2 ? 1 : -1;
          for (const j of [-1, 1]) b.rod(at(u, -f, j), at(v, f, j), 0.055, '#59656e', 4);
          for (const i of [-1, 1]) b.rod(at(u, i, -f), at(v, i, f), 0.055, '#59656e', 4);
        }
      };
      for (const s of [-1, 1]) {
        truss([s * g.half, 0.4, 0], [s * g.half, H, 0], [1, 0, 0], [0, 0, 1], 6);
        // 浮筒底座與防撞護墊
        b.cyl(1.9, 1.75, 1.2, 8, mat4(s * g.half, 0.15, 0, 0, Math.PI / 8), '#11161a', 0, true);
        for (let k = 0; k < 4; k++) b.box(1.5, 0.5, 1.5, mat4(s * g.half, 1.0 + k * 0.5, 0), k % 2 ? '#f4f6f7' : lamp, 0.15);
        b.box(0.1, H - 3.6, 0.16, mat4(s * (g.half - S - 0.14), H / 2 + 1.3, -S), lamp, 1.7);
        // 塔頂探照燈
        b.box(1.1, 0.5, 0.5, mat4(s * g.half, H + S + 0.5, -0.2, 0.35), steel);
        for (const x of [-0.27, 0.27]) b.add(new THREE.CircleGeometry(0.19, 12), mat4(s * g.half + x, H + S + 0.46, -0.47, 0.35, Math.PI), '#fff4d8', 2.2);
      }
      truss([-g.half, H, 0], [g.half, H, 0], [0, 1, 0], [0, 0, 1], Math.round(g.half * 1.1));
      if (!g.index) {
        // 起跑燈組
        for (let k = -2; k <= 2; k++) {
          b.box(0.8, 1.0, 0.4, mat4(k * 1.0, H + S + 0.75, -0.35), '#0c1013');
          b.add(new THREE.CircleGeometry(0.29, 16), mat4(k * 1.0, H + S + 0.8, -0.56, 0, Math.PI), '#21e06f', 1.6);
        }
      }
      const mesh = new THREE.Mesh(b.build(), this.props);
      mesh.position.set(g.x, 0, g.z);
      mesh.rotation.y = g.yaw;
      this.group.add(mesh);
      // 橫幅
      const tex = canvasTexture(1024, 160, () => {});
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(g.half * 1.34, g.half * 0.21),
        patchMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.55 }), { key: 'banner' }),
      );
      // 車手從 -Z 往 +Z 騎，看到的是背面，所以轉 180°
      banner.position.set(0, H - 0.1, -S - 0.16);
      banner.rotation.y = Math.PI;
      mesh.add(banner);
      this.gateLabels.push({ tex, index: g.index });
    }
    this.drawBanners();
  }

  /** 字型載入後再畫一次 */
  drawBanners(font = 'sans-serif') {
    const names = ['ZOOM', '第一分段', '第二分段'];
    for (const { tex, index } of this.gateLabels) {
      const c = tex.image;
      const g = c.getContext('2d');
      const { width: w, height: h } = c;
      g.fillStyle = '#07090c';
      g.fillRect(0, 0, w, h);
      const col = index ? '#29d9ff' : '#ff4a22';
      // 兩側方格旗、中間斜切字
      for (let k = 0; k < 13; k++)
        for (let i = 0; i < 4; i++) {
          if ((k + i) % 2) continue;
          g.fillStyle = k < 9 ? '#fff' : col;
          g.fillRect(k * 14, i * (h / 4), 14, h / 4);
          g.fillRect(w - 14 - k * 14, i * (h / 4), 14, h / 4);
        }
      g.save();
      g.transform(1, 0, -0.2, 1, h * 0.1, 0);
      g.fillStyle = '#fff';
      g.font = `900 ${h * 0.74}px ${font}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(names[index], w / 2, h * 0.53);
      g.restore();
      g.fillStyle = col;
      g.fillRect(200, h - 10, w - 400, 10);
      tex.needsUpdate = true;
    }
  }

  /* ------------------------------------------------ 跳台 */
  #ramps() {
    for (const r of this.sim.ramps) {
      const b = new Builder();
      const n = 8;
      const y = (u) => lerp(-0.9, r.h, u);
      for (let i = 0; i < n; i++) {
        const u0 = i / n;
        const u1 = (i + 1) / n;
        const z0 = lerp(-r.l / 2, r.l / 2, u0);
        const z1 = lerp(-r.l / 2, r.l / 2, u1);
        const pitch = -Math.atan2(y(u1) - y(u0), z1 - z0);
        const L = Math.hypot(z1 - z0, y(u1) - y(u0));
        b.box(r.w, 0.16, L, mat4(0, (y(u0) + y(u1)) / 2 - 0.07, (z0 + z1) / 2, pitch), i % 2 ? '#f4f6f7' : '#1b2228', 0.35);
      }
      // 上坡箭頭
      for (const u of [0.42, 0.66, 0.88]) {
        const z = lerp(-r.l / 2, r.l / 2, u);
        const pitch = -Math.atan2(r.h + 0.9, r.l);
        for (const s of [-1, 1]) b.box(2.1, 0.05, 0.42, new THREE.Matrix4().multiplyMatrices(mat4(0, y(u) + 0.05, z, pitch), mat4(s * 0.72, 0, -0.3, 0, s * 0.62)), ORANGE, 1.4);
      }
      const side = new THREE.Shape([new THREE.Vector2(-r.l / 2, -2), new THREE.Vector2(r.l / 2, -2), new THREE.Vector2(r.l / 2, r.h), new THREE.Vector2(-r.l / 2, -0.9)]);
      const g = new THREE.ExtrudeGeometry(side, { depth: r.w - 0.05, bevelEnabled: false }).translate(0, 0, -(r.w - 0.05) / 2);
      b.add(g, mat4(0, -0.12, 0, 0, -Math.PI / 2), '#23394a');
      for (const s of [-1, 1]) b.rod([s * (r.w / 2), -0.8, -r.l / 2], [s * (r.w / 2), r.h + 0.05, r.l / 2], 0.24, ORANGE, 8, 0.6);
      const m = new THREE.Mesh(b.build(), this.props);
      m.position.set(r.x, 0, r.z);
      m.rotation.y = r.yaw;
      this.group.add(m);
    }
  }

  /* ------------------------------------------------ 漩渦：跟著轉的漂流物，和前面的警告牌 */
  #whirls() {
    const ring = new Builder();
    for (let i = 0; i < 8; i++) ring.add(new THREE.TorusGeometry(0.62, 0.21, 8, 6, Math.PI / 4).rotateZ((i * Math.PI) / 4), mat4(0, 0, 0, Math.PI / 2), i % 2 ? '#ffffff' : '#ff5a36', 0.1);
    const barrel = new Builder();
    barrel.add(new THREE.LatheGeometry([[0.02, -0.62], [0.34, -0.62], [0.46, -0.2], [0.46, 0.2], [0.34, 0.62], [0.02, 0.62]].map(([x, y]) => new THREE.Vector2(x, y)), 14), mat4(0, 0, 0, 0, 0, Math.PI / 2), '#a8703c');
    for (const x of [-0.34, 0.34]) barrel.add(new THREE.TorusGeometry(0.43, 0.045, 5, 16), mat4(x, 0, 0, 0, Math.PI / 2), '#3c4650');
    const ball = new Builder();
    ['#ff5a7a', '#ffffff', '#ffd23f', '#ffffff', '#3aa7e8', '#ffffff'].forEach((c, i) => ball.add(new THREE.SphereGeometry(0.5, 5, 10, (i * Math.PI) / 3, Math.PI / 3), null, c, 0.1));
    const { whirls } = this.sim;
    this.drift = [ring, barrel, ball].map((b) => {
      const m = new THREE.InstancedMesh(b.build(), this.props, whirls.length);
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    });
    // 牌子：黃色三角板上畫一個漩渦
    const { track } = this.sim;
    for (const w of whirls) {
      const s = w.s - 34;
      const side = Math.sign(w.off) || 1;
      const a = track.at(s, 0, {});
      const o = side * (a.w + RAIL.at + 1.7);
      const b = new Builder();
      const tri = (k) => new THREE.Shape([0, 1, 2].map((i) => new THREE.Vector2(Math.sin((i * Math.PI * 2) / 3) * k, Math.cos((i * Math.PI * 2) / 3) * k)));
      const plate = (k, d, z, c, g) => b.add(new THREE.ExtrudeGeometry(tri(k), { depth: d, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.05, bevelSegments: 2 }), mat4(0, 3.1, z), c, g);
      plate(1.62, 0.1, -0.05, '#14181c', 0);
      plate(1.34, 0.1, 0.05, '#ffc21a', 0.5);
      const pts = [];
      for (let i = 0; i <= 44; i++) { const f = i / 44; const an = f * Math.PI * 4.4 * -w.e; pts.push(new THREE.Vector3(Math.cos(an) * (0.06 + 0.66 * f), 2.98 + Math.sin(an) * (0.06 + 0.66 * f), 0.24)); }
      b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.085, 5), null, '#14181c');
      b.rod([0, -0.6, -0.02], [0, 2.4, -0.02], 0.11, '#e9e4d6', 8);
      b.add(new THREE.TorusGeometry(0.72, 0.3, 8, 18), mat4(0, 0.05, 0, Math.PI / 2), '#ff7a2f', 0.2);
      const m = new THREE.Mesh(b.build(), this.props);
      m.position.set(a.x - a.tz * o, 0, a.z + a.tx * o);
      m.rotation.y = a.yaw + Math.PI + side * 0.22; // 正面朝著開過來的人
      m.userData.sign = true;
      this.group.add(m);
      (this.signs ??= []).push(m);
    }
  }

  #swirl(t, cam) {
    const { whirls, waves } = this.sim;
    whirls.forEach((w, i) => {
      const near = (w.x - cam.x) ** 2 + (w.z - cam.z) ** 2 < 190 ** 2;
      this.drift.forEach((m, k) => {
        if (!near) return void m.setMatrixAt(i, DRIFT.makeScale(0, 0, 0));
        // 繞著轉，慢慢被吸進去又漂出來
        const r = w.r * (0.62 + 0.14 * Math.sin(t * 0.5 + k * 2.1 + i));
        const a = w.e * t * 1.6 + (k * Math.PI * 2) / 3 + i;
        const x = w.x + Math.sin(a) * r;
        const z = w.z + Math.cos(a) * r;
        if ((x - cam.x) ** 2 + (z - cam.z) ** 2 < 14) return void m.setMatrixAt(i, DRIFT.makeScale(0, 0, 0)); // 不要擋到鏡頭
        const y = waves.height(x, z, this.sim.t);
        // 躺在斜斜的水面上：往中間傾
        const tilt = 0.45;
        m.setMatrixAt(i, DRIFT.copy(mat4(x, y + 0.12, z, tilt * -Math.cos(a), 0, tilt * Math.sin(a))).multiply(mat4(0, 0, 0, 0, a * 1.3 + k, 0)));
      });
    });
    for (const m of this.drift) m.instanceMatrix.needsUpdate = true;
    for (const m of this.signs) if ((m.position.x - cam.x) ** 2 + (m.position.z - cam.z) ** 2 < 40000) m.position.y = waves.height(m.position.x, m.position.z, this.sim.t);
  }

  /* ------------------------------------------------ 浮標 */
  #buoys() {
    const mk = (main) => {
      const b = new Builder();
      const prof = [[0.02, -0.78], [0.55, -0.72], [0.92, -0.35], [0.98, 0], [0.9, 0.36], [0.62, 0.72], [0.34, 1.1], [0.2, 1.42], [0.02, 1.5]].map(([x, y]) => new THREE.Vector2(x, y));
      const g = new THREE.LatheGeometry(prof, 18);
      const n = g.attributes.position.count;
      const col = new Float32Array(n * 3);
      const c1 = new THREE.Color(main);
      const c2 = new THREE.Color(CREAM);
      for (let i = 0; i < n; i++) {
        const y = g.attributes.position.getY(i);
        const c = y > 0.3 && y < 0.8 ? c2 : c1;
        col.set([c.r, c.g, c.b], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      b.add(g, null, undefined, 0.25);
      b.add(new THREE.TorusGeometry(0.98, 0.1, 6, 18), mat4(0, 0.02, 0, Math.PI / 2), INK);
      b.ball(0.17, mat4(0, 1.58, 0), '#fff0b8', 3, 8, 6);
      return b.build();
    };
    this.buoyMesh = [-1, 1].map((side) => {
      const list = this.sim.buoys.filter((b) => b.side === side);
      const m = new THREE.InstancedMesh(mk(side < 0 ? YELLOW : ORANGE), this.props, list.length);
      m.frustumCulled = false;
      m.userData.list = list;
      this.group.add(m);
      return m;
    });
  }

  /* ------------------------------------------------ 小管船 */
  #boats() {
    const make = (hull, band) => {
      const b = new Builder();
      const sec = [];
      const N = 12;
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const z = lerp(-5.8, 6.4, u);
        const w = 1.95 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (u - 0.35) / 0.66), 2.4)), 0.7);
        const sheer = 1.35 + Math.pow(Math.max(0, u - 0.3), 2) * 2.6 + (u < 0.1 ? 0.2 : 0);
        sec.push([w, sheer, z]);
      }
      const pos = [];
      const quad = (a, c, d, e, color) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...c, ...d, ...c, ...e, ...d], 3));
        g.computeVertexNormals();
        b.add(g, null, color);
      };
      for (let i = 0; i < N; i++) {
        const [w0, s0, z0] = sec[i];
        const [w1, s1, z1] = sec[i + 1];
        for (const m of [1, -1]) {
          const P = (w, y, z) => [w * m, y, z];
          const f = (a, c, d, e, col) => (m > 0 ? quad(a, d, c, e, col) : quad(a, c, d, e, col));
          f(P(w0 * 0.62, -0.6, z0), P(w1 * 0.62, -0.6, z1), P(w0 * 0.94, 0.55, z0), P(w1 * 0.94, 0.55, z1), band);
          f(P(w0 * 0.94, 0.55, z0), P(w1 * 0.94, 0.55, z1), P(w0, s0, z0), P(w1, s1, z1), hull);
          f(P(w0, s0, z0), P(w1, s1, z1), P(w0 * 0.9, s0 + 0.02, z0), P(w1 * 0.9, s1 + 0.02, z1), CREAM);
          f(P(w0 * 0.9, s0 - 0.4, z0), P(w1 * 0.9, s1 - 0.4, z1), P(0, s0 - 0.36, z0), P(0, s1 - 0.36, z1), '#a9b7b2');
        }
      }
      b.box(3.6, 2.2, 0.15, mat4(0, 0.35, -5.75), hull);
      void pos;
      // 駕駛艙
      b.box(2.4, 2.2, 3, mat4(0, 2.0, -2.4), '#f6f3ea');
      b.box(2.8, 0.18, 3.6, mat4(0, 3.18, -2.4), hull);
      b.box(2.44, 0.75, 3.04, mat4(0, 2.42, -2.4), '#2f4a58', 0.35);
      b.rod([0, 3.1, -3.2], [0, 5.4, -3.2], 0.07, '#dddddd', 5);
      // 集魚燈：兩排大燈泡
      for (const s of [-1, 1]) {
        b.rod([s * 1.5, 3.7, -4.6], [s * 1.35, 4.0, 4.0], 0.055, '#e6e2d6', 5);
        b.rod([s * 1.5, 1.2, -4.6], [s * 1.5, 3.7, -4.6], 0.06, '#e6e2d6', 5);
        b.rod([s * 1.35, 1.6, 4.0], [s * 1.35, 4.0, 4.0], 0.06, '#e6e2d6', 5);
        for (let i = 0; i < 8; i++) {
          const u = (i + 0.5) / 8;
          b.ball(0.24, mat4(s * lerp(1.5, 1.35, u), lerp(3.7, 4, u) - 0.34, lerp(-4.6, 4, u), 0, 0, 0, 1, 1.35, 1), '#fff4cf', 4, 8, 6);
        }
      }
      for (const z of [-3.5, 0, 2.6]) for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.34, 0.13, 6, 10), mat4(s * 1.98, 0.8, z, 0, Math.PI / 2), INK);
      return b.build();
    };
    const styles = [make('#1f6fa8', '#c9402c'), make('#e9e4d6', '#1a7f86'), make('#d8472d', '#24506b')];
    this.boatMesh = this.sim.boats.map((bt, i) => {
      const m = new THREE.Mesh(styles[i % 3], this.props);
      this.group.add(m);
      return m;
    });
    this.lamps = this.sim.boats.map((bt) => new THREE.Vector4(bt.x, 3.6, bt.z, 1));
  }

  /* ------------------------------------------------ 玻璃浮球（氮氣） */
  #pickups() {
    const n = this.sim.pickups.length;
    const g = new THREE.IcosahedronGeometry(0.6, this.q.level > 0 ? 3 : 2);
    this.pickMat = new THREE.ShaderMaterial({
      uniforms: { ...U },
      transparent: true,
      vertexShader: /* glsl */ `
        varying vec3 vN, vV, vP; varying float vS;
        void main() {
          vec4 w = instanceMatrix * vec4(position, 1.0);
          vS = length(instanceMatrix[0].xyz);
          vP = position;
          vN = normalize(mat3(instanceMatrix) * normal);
          vV = cameraPosition - w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN, vV, vP; varying float vS;
        uniform vec3 uSun, uSunCol; uniform float uTime, uNight;
        void main() {
          vec3 N = normalize(vN), V = normalize(vV);
          float f = pow(1.0 - max(dot(N, V), 0.0), 2.4);
          vec3 p = normalize(vP);
          // 漁網：斜格繩
          float a = atan(p.z, p.x) * 1.9099, b = asin(clamp(p.y, -1.0, 1.0)) * 1.9099;
          float net = max(smoothstep(0.075, 0.03, abs(fract(a + b) - 0.5)), smoothstep(0.075, 0.03, abs(fract(a - b) - 0.5)));
          float sp = pow(max(dot(N, normalize(uSun + V)), 0.0), 80.0);
          vec3 glass = mix(vec3(0.02, 0.55, 0.46), vec3(0.62, 1.0, 0.86), f);
          float core = pow(max(dot(N, V), 0.0), 5.0) * (0.75 + 0.25 * sin(uTime * 4.0));
          vec3 c = glass * 0.62 + vec3(0.10, 0.85, 0.62) * core + uSunCol * sp * 0.7 + vec3(0.25, 0.9, 0.7) * f * 0.55;
          c = mix(c, vec3(0.62, 0.47, 0.28), net * 0.85);
          gl_FragColor = vec4(c, max(0.62 + f * 0.4, net));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.pickMesh = new THREE.InstancedMesh(g, this.pickMat, n);
    this.pickMesh.frustumCulled = false;
    this.pickMesh.renderOrder = 6;
    this.group.add(this.pickMesh);
  }

  /* ------------------------------------------------ 岸邊植被 */
  #plants() {
    const rnd = mulberry(44);
    const b = new Builder();
    const blade = (a, h, c) => {
      const g = new THREE.BufferGeometry();
      const x = Math.cos(a);
      const z = Math.sin(a);
      g.setAttribute('position', new THREE.Float32BufferAttribute([-z * 0.09, 0, x * 0.09, z * 0.09, 0, -x * 0.09, x * 0.34, h, z * 0.34], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      b.add(g, null, c);
    };
    for (let i = 0; i < 9; i++) blade((i / 9) * 6.283, 0.55 + (i % 3) * 0.16, i % 2 ? '#5c6a24' : '#75803a');
    for (const [x, z, h, c] of [[0.1, 0.05, 0.72, '#e8502a'], [-0.24, 0.16, 0.6, '#f2a326'], [0.18, -0.26, 0.66, '#e8502a']]) {
      b.cyl(0.02, 0.13, 0.07, 7, mat4(x, h, z), c);
      b.ball(0.055, mat4(x, h + 0.04, z), '#7a2415', 0, 6, 4);
    }
    const geo = b.build();
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), glowPart);
    const list = [];
    const nb = {};
    const want = this.q.plants;
    for (let t = 0; t < want * 14 && list.length < want; t++) {
      const s = rnd() * this.sim.track.length;
      const a = this.sim.track.at(s, 0, nb);
      const off = (a.w + 7 + rnd() * 34) * (rnd() < 0.5 ? -1 : 1);
      const [rx, rz] = RIGHT(a);
      const x = a.x + rx * off;
      const z = a.z + rz * off;
      const y = this.h(x, z);
      if (y < 1.3 || y > 9) continue;
      if (x > QUAY.x0 && x < QUAY.x1 && z > QUAY.z0 - 2 && z < QUAY.z1 + 2) continue;
      list.push(mat4(x, y - 0.08, z, 0, rnd() * 6, 0, 0.9 + rnd() * 1.1));
    }
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((x, i) => m.setMatrixAt(i, x));
    m.count = list.length;
    m.computeBoundingSphere();
    m.userData.noMirror = true;
    this.group.add(m);
  }

  /* ------------------------------------------------ 觀眾 */
  #crowd() {
    const rnd = mulberry(3);
    const b = new Builder();
    b.add(new THREE.CapsuleGeometry(0.27, 0.5, 3, 8), mat4(0, 0.62, 0), '#ffffff');
    b.ball(0.235, mat4(0, 1.28, 0), '#e2b48e', 0, 9, 7);
    b.add(new THREE.SphereGeometry(0.25, 9, 5, 0, 6.3, 0, 1.5), mat4(0, 1.32, 0.02), '#2a2320');
    for (const s of [-1, 1]) b.rod([s * 0.25, 0.85, 0], [s * 0.42, 1.42, -0.06], 0.065, '#e2b48e', 5);
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), {
      ...glowPart,
      key: 'crowd',
      vert: `vGlow = 0.0; { float ph = instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 1.3; transformed.y += abs(sin(uTimeV * (5.0 + fract(ph) * 2.0) + ph)) * 0.24 * (1.0 + uCheer); }`,
      vertPars: 'attribute float glow; varying float vGlow; uniform float uTimeV; uniform float uCheer;',
      uniforms: { uTimeV: U.uTime, uCheer: (this.cheer = { value: 0 }) },
    });
    const n = this.q.crowd;
    const m = new THREE.InstancedMesh(b.build(), mat, n);
    const cols = [ORANGE, YELLOW, TEAL, CREAM, '#3a6ea5', '#d9467c', '#5b8f3a', '#f3f0e6'].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      const row = (rnd() * 4) | 0;
      const x = row === 3 ? QUAY.x0 + 6 + rnd() * (QUAY.x1 - QUAY.x0 - 12) : -87 + rnd() * 90;
      const y = row === 3 ? QUAY.top : QUAY.top + 0.75 * (row + 1);
      const z = row === 3 ? QUAY.z0 + 1.6 + rnd() * 1.8 : QUAY.z0 + 6.5 + row * 2.1;
      m.setMatrixAt(i, mat4(x, y, z, 0, Math.PI + (rnd() - 0.5) * 0.8, 0, 0.92 + rnd() * 0.22));
      m.setColorAt(i, cols[(rnd() * cols.length) | 0]);
    }
    m.computeBoundingSphere();
    m.userData.noMirror = true;
    this.group.add(m);
  }

  /* ------------------------------------------------ 燈塔光束 */
  #beam() {
    const g = new THREE.CylinderGeometry(9, 0.7, 170, 20, 1, true).translate(0, 85, 0).rotateX(Math.PI / 2);
    this.beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uNight: U.uNight },
      vertexShader: 'varying float vZ; varying vec3 vN, vV; void main(){ vZ = position.z / 170.0; vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying float vZ; varying vec3 vN, vV; uniform float uNight;
        void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); float a = e * pow(1.0 - vZ, 1.6) * smoothstep(0.1, 1.0, uNight) * 0.5; gl_FragColor = vec4(vec3(1.0, 0.92, 0.7) * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.beam = new THREE.Group();
    this.beam.position.copy(this.light);
    const m1 = new THREE.Mesh(g, this.beamMat);
    const m2 = new THREE.Mesh(g, this.beamMat);
    m2.rotation.y = Math.PI;
    this.beam.add(m1, m2);
    m1.renderOrder = m2.renderOrder = 8;
    this.group.add(this.beam);
  }

  update(t, dt, cam, spray) {
    const { sim } = this;
    this.life.update(t, dt, cam, spray);
    // 風車
    this.turbines.forEach((w, i) => {
      m4.compose(v3.set(w.x, w.y, w.z), q4.setFromEuler(eu.set(0, w.yaw, t * 0.9 + w.ph, 'YXZ')), one);
      this.rotor.setMatrixAt(i, m4);
    });
    this.rotor.instanceMatrix.needsUpdate = true;
    for (const m of this.buoyMesh) {
      m.userData.list.forEach((b, i) => {
        const far = (b.p.x - cam.x) ** 2 + (b.p.z - cam.z) ** 2 > 260 * 260;
        m4.compose(v3.copy(b.p), q4.copy(b.q), far ? zero : one);
        m.setMatrixAt(i, m4);
      });
      m.instanceMatrix.needsUpdate = true;
    }
    sim.boats.forEach((b, i) => {
      this.boatMesh[i].position.set(b.x, b.y, b.z);
      if (b.quat) this.boatMesh[i].quaternion.copy(b.quat);
    });
    let k = 0;
    for (const p of sim.pickups) {
      const vis = p.taken > 0 ? 0 : 1;
      p.show = (p.show ?? 1) + (vis - (p.show ?? 1)) * Math.min(1, dt * 7);
      const s = p.show * (1 + Math.sin(t * 3 + p.id) * 0.05) + 1e-4;
      m4.compose(v3.set(p.x, p.y + Math.sin(t * 2 + p.id) * 0.12, p.z), q4.setFromEuler(eu.set(0.3, t * 1.1 + p.id, 0)), sc.setScalar(s));
      this.pickMesh.setMatrixAt(k++, m4);
    }
    this.pickMesh.instanceMatrix.needsUpdate = true;
    this.#swirl(t, cam);
    this.rails.update(dt);
    this.beam.rotation.y = t * 0.55;
    this.beam.visible = U.uNight.value > 0.12;
    this.cheer.value *= Math.exp(-dt * 0.35);
  }
}
void WORLD_SIZE;
void smooth;
const m4 = new THREE.Matrix4();
const DRIFT = new THREE.Matrix4();
const v3 = new THREE.Vector3();
const q4 = new THREE.Quaternion();
const eu = new THREE.Euler();
const sc = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
const zero = new THREE.Vector3(1e-4, 1e-4, 1e-4);
