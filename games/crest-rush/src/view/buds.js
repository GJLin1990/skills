// 花苞彈簧：三朵大花苞把路蓋滿。車子靠近時花瓣打開，壓上去整朵花被彈簧頂起來。
// 落點有一圈花瓣；自己飛在空中時，地上的光圈會告訴你照現在這樣會落在哪裡。
import * as THREE from 'three';
import { clamp, lerp, mulberry, smooth } from '../sim/world.js';
import { landing, PETAL } from '../sim/bloom.js';
import { U } from './env.js';
import { paint, solidMaterial } from './solid.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HUES = [['#ff4f9c', '#ff9cc9'], ['#ff9a1f', '#ffd257'], ['#7d5cf5', '#b9a4ff']] // 外層、內層;
const RING = [[8, 1.0, 0], [6, 0.74, 0.4]]; // 兩層花瓣：[幾片, 大小, 轉多少]
const LEAF = 7;
const SEPAL = 5;
const m4 = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const v0 = new THREE.Vector3();
const s0 = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);

/** 一片花瓣：從花心往 +z 長，中間凹、尖端翹 */
function petal() {
  const [n, m] = [10, 6];
  const pos = [];
  const col = [];
  const surf = [];
  const idx = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const w = 0.92 * Math.sin(Math.PI * (0.13 + 0.80 * f ** 0.86)) ** 0.8;
    for (let k = 0; k <= m; k++) {
      const e = (k / m) * 2 - 1;
      pos.push(e * w * 0.74, 0.34 * e * e * w + 0.26 * f * f + 0.05, 0.28 + f * 1.86 - 0.12 * e * e * f);
      // 顏色由每個實例決定，這裡只放深淺：基部亮、尖端濃，中間一條脈
      const c = lerp(1.18, 0.82, f) * (1 - 0.10 * Math.exp(-((e * 5) ** 2)));
      col.push(c, c, c);
      surf.push(0.55, 0, 0.12 * (1 - f), 0.5);
      if (i < n && k < m) { const q = i * (m + 1) + k; idx.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', f32(pos, 3)).setAttribute('color', f32(col, 3)).setAttribute('surf', f32(surf, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 一片葉子：從葉柄往 +z 長 1 公尺。中間一條主脈凹下去、兩邊一條一條側脈，邊緣有鋸齒，先拱起來、葉尖再垂下去 */
function leaf() {
  const [n, m] = [44, 18];
  const pos = [];
  const col = [];
  const surf = [];
  const idx = [];
  const c0 = new THREE.Color('#1f7a35');
  const c1 = new THREE.Color('#5fbf4a');
  const c2 = new THREE.Color('#c9ec8a');
  const c = new THREE.Color();
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const blade = clamp((f - 0.1) / 0.9, 0, 1); // 前面一小段是葉柄
    let w = 0.30 * Math.sin(Math.PI * blade ** 0.72) ** 0.85 * (1 - 0.25 * blade) + 0.018 * (1 - blade);
    w *= 1 + 0.10 * ((blade * 9) % 1) * Math.sin(Math.PI * blade); // 鋸齒邊
    const arch = 0.30 * Math.sin(Math.PI * Math.min(1, f * 0.92)) - 0.10 * f ** 3;
    for (let k = 0; k <= m; k++) {
      const e = (k / m) * 2 - 1;
      const x = Math.abs(e);
      const rib = ((blade * 8 - x * 1.9) % 1 + 1) % 1; // 側脈斜斜往葉尖長
      const vein = Math.exp(-(((rib - 0.5) * 7) ** 2)) * clamp(1.15 - x, 0, 1) * clamp(x * 6, 0, 1);
      const main = Math.exp(-((x * 11) ** 2));
      pos.push(e * w, arch + w * (0.55 * x ** 1.3 - 0.16 * x ** 4) - 0.012 * vein + 0.014 * Math.sin(blade * 21 + e * 2) * x, f - 0.05 * x * x * w);
      c.copy(c0).lerp(c1, clamp(0.25 + 0.55 * x + 0.35 * blade - 0.5 * Math.exp(-(((rib - 0.95) * 5) ** 2)), 0, 1)).lerp(c2, Math.max(main * 0.95, vein * 0.62));
      if (blade <= 0) c.set('#7fbf57');
      col.push(c.r, c.g, c.b);
      surf.push(0.5, 0, 0.03, 0.5);
      if (i < n && k < m) { const q = i * (m + 1) + k; idx.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', f32(pos, 3)).setAttribute('color', f32(col, 3)).setAttribute('surf', f32(surf, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 彈簧：高度 1、轉三圈。使用時會往上拉長好幾倍，所以管子先壓扁，拉長後才是圓的 */
function coil() {
  const [n, m] = [84, 7];
  const pos = [];
  const idx = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2 * 3;
    for (let k = 0; k <= m; k++) {
      const c = (k / m) * Math.PI * 2;
      const o = 0.76 + 0.14 * Math.cos(c);
      pos.push(Math.cos(a) * o, i / n + 0.045 * Math.sin(c), Math.sin(a) * o);
      if (i < n && k < m) { const q = i * (m + 1) + k; idx.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', f32(pos, 3)).setAttribute('uv', f32(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 落點的圖案：八片花瓣，中間一圈一圈的靶心 */
const PETALS = `
      float r = length(vP), a = atan(vP.y, vP.x) + uTime * 0.22;
      float k = 8.0, q = abs(sin(a * k * 0.5));
      float edge = ${PETAL.toFixed(1)} + 2.5 * pow(q, 0.75);
      float px = fwidth(r) * 1.4;
      float body = smoothstep(edge + px, edge - px, r);
      float inner = smoothstep(${PETAL.toFixed(1)} + px, ${PETAL.toFixed(1)} - px, r);
      float line = smoothstep(edge - 0.34 - px, edge - 0.34 + px, r) * body;
      float vein = smoothstep(0.96, 1.0, q) * (1.0 - inner) * body;
      float beat = 0.5 + 0.5 * sin(uTime * 4.2 - r * 1.8);
      vec3 pink = mod(floor((a + 3.14159) / 6.28318 * k), 2.0) < 0.5 ? vec3(0.95, 0.10, 0.36) : vec3(1.0, 0.24, 0.50);
      vec3 col = mix(pink, vec3(1.0, 0.90, 0.55), max(line, vein * 0.5));
      col = mix(col, mix(vec3(1.0, 0.52, 0.03), vec3(1.0, 0.82, 0.22), smoothstep(0.42, 0.5, fract(r / 0.88))), inner);
      gl_FragColor = vec4(col * (0.85 + 0.3 * beat), body * 0.9);`;

/** 飛出去之後會落在哪裡：路面上固定的花圈，加上只有自己看得到的落點光圈（花苞和溫泉共用） */
export class Landing {
  constructor(group, sim, art) {
    this.sim = sim;
    const { s1 } = sim.buds;
    /* 落點的花圈：畫在路面上，隨地形起伏 */
    const a = sim.track.at(s1, 0, {});
    this.goal = { x: a.x, y: a.y, z: a.z, yaw: a.yaw };
    const disc = (r, order, frag, uniforms) => {
      const g = new THREE.PlaneGeometry(r * 2, r * 2, 12, 12).rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uTime: U.uTime, ...uniforms },
        vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vP; uniform float uTime; ${Object.entries(uniforms).map(([k, u]) => `uniform ${u.value.isColor ? 'vec3' : 'float'} ${k};`).join(' ')} void main() { ${frag} \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }`,
      }));
      m.renderOrder = order;
      group.add(m);
      return m;
    };
    const drape = (m, x, z, s) => {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, sim.waves.height(x + p.getX(i), z + p.getZ(i), 0, s) - m.position.y + 0.05);
      p.needsUpdate = true;
    };
    const target = disc(6.4, 2, art, {});
    target.position.set(a.x, a.y, a.z);
    drape(target, a.x, a.z, s1);
    // 自己會落在哪裡：綠色＝在路上，紅色＝會摔車
    this.uTint = { value: new THREE.Color() };
    this.uShow = { value: 0 };
    this.aim = disc(2.6, 3, `
      float r = length(vP);
      float k = fract(uTime * 1.6);
      float ring = smoothstep(0.32, 0.10, abs(r - 1.55)) + 0.7 * smoothstep(0.26, 0.05, abs(r - mix(2.5, 1.55, k))) * k;
      float cross_ = smoothstep(0.12, 0.05, min(abs(vP.x), abs(vP.y))) * smoothstep(0.9, 0.7, r);
      gl_FragColor = vec4(uTint * 1.9, clamp(ring + cross_ + 0.22 * smoothstep(1.55, 1.3, r), 0.0, 1.0) * uShow);`, { uTint: this.uTint, uShow: this.uShow });
    this.aim.visible = false;
    this.drape = drape;
    this.tip = {};
  }

  update(dt) {
    const { sim } = this;
    const { track, buds } = sim;
    /* 落點光圈，只給自己看 */
    const h = sim.player?.hop;
    const want = h && h.t > 0.18 ? 1 : 0;
    this.uShow.value = clamp(this.uShow.value + (want ? dt * 6 : -dt * 5), 0, 1);
    this.aim.visible = this.uShow.value > 0.01;
    if (h) {
      const off = landing(h);
      const p = track.at(buds.s1, off, this.tip);
      this.aim.position.set(p.x, p.y, p.z);
      this.drape(this.aim, p.x, p.z, buds.s1);
      const over = Math.abs(off) - p.w;
      this.uTint.value.set(over > 0.1 ? '#ff3b30' : Math.abs(off) < PETAL ? '#7dffb0' : '#fff27a');
    }
  }
}

export class Buds {
  constructor(group, sim) {
    this.sim = sim;
    const { list } = sim.buds;
    this.list = list.map((b) => ({ b, open: 0, up: 0, hue: HUES[b.id % HUES.length] }));
    const mat = solidMaterial(true);
    const total = list.length * RING.reduce((a, r) => a + r[0], 0);
    this.petals = new THREE.InstancedMesh(petal(), mat, total);
    this.petals.castShadow = true;
    this.petals.frustumCulled = false;
    let n = 0;
    for (const { hue } of this.list) RING.forEach(([c], j) => { for (let i = 0; i < c; i++) this.petals.setColorAt(n++, new THREE.Color(hue[j ? 1 : 0])); });
    // 花心：有彈性的黃色墊子，中間一圈靶心，看得出要壓哪裡
    const dot = [];
    const rnd = mulberry(9);
    for (let i = 0; i < 26; i++) { const a = i * 2.4; const r = 0.22 + 0.62 * Math.sqrt(i / 26); dot.push(paint(new THREE.SphereGeometry(0.075 + 0.03 * rnd(), 6, 5).translate(Math.cos(a) * r, 0.36 - r * r * 0.16, Math.sin(a) * r), '#ff9a2e', { rough: 0.6 })); }
    const heart = mergeGeometries([paint(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.36, 1), '#ffd84a', { rough: 0.5, glow: 0.2 }), paint(new THREE.TorusGeometry(0.98, 0.1, 6, 24).rotateX(Math.PI / 2).translate(0, 0.04, 0), '#fff6d0', { rough: 0.5 }), ...dot]);
    this.hearts = new THREE.InstancedMesh(heart, mat, list.length);
    this.springs = new THREE.InstancedMesh(paint(coil(), '#6fd06a', { rough: 0.35, glow: 0.12 }), mat, list.length);
    this.hearts.frustumCulled = this.springs.frustumCulled = false;
    this.springs.castShadow = true;
    // 底下的葉子：大小、角度、翹起來的程度都不一樣。最後五片是包著花苞的花萼，跟著花一起動
    this.leaves = new THREE.InstancedMesh(leaf(), mat, list.length * (LEAF + SEPAL));
    this.leaves.frustumCulled = false;
    this.leaves.castShadow = this.leaves.receiveShadow = true;
    const tint = new THREE.Color();
    list.forEach((b, i) => {
      for (let e = 0; e < LEAF + SEPAL; e++) {
        const id = i * (LEAF + SEPAL) + e;
        this.leaves.setColorAt(id, tint.setHSL(0.27 + 0.05 * rnd(), 0.25, 0.80 + 0.16 * rnd()));
        if (e >= LEAF) continue;
        const big = e % 2 ? 0.72 + 0.2 * rnd() : 1.05 + 0.25 * rnd();
        q0.setFromAxisAngle(Y, ((e + 0.35 * rnd()) / LEAF) * Math.PI * 2 + i * 0.7).multiply(q1.setFromAxisAngle(X, e % 2 ? -0.05 : 0.03));
        const o = v0.set(0, 0, 0.55).applyQuaternion(q0); // 葉柄從花的底下伸出來
        m4.compose(o.set(b.x + o.x, b.y + 0.04 + (e % 2) * 0.03, b.z + o.z), q0, s0.set(big * 2.5, big * 0.62, big * 1.9));
        this.leaves.setMatrixAt(id, m4);
      }
    });
    group.add(this.petals, this.hearts, this.springs, this.leaves);

    this.land = new Landing(group, sim, PETALS);
    this.update(0, 0, new THREE.Vector3(1e5, 0, 0));
  }

  update(t, dt, cam) {
    const { sim } = this;
    const { x, z } = this.list[1].b;
    if ((x - cam.x) ** 2 + (z - cam.z) ** 2 < 32000 || !dt) this.#flowers(t, dt);
    this.land.update(dt);
  }

  #flowers(t, dt) {
    const { sim } = this;
    let n = 0;
    this.list.forEach((F, i) => {
      const { b } = F;
      // 有車靠近就開花
      let near = 1e9;
      for (const c of sim.cars) if (!c.gone) near = Math.min(near, (c.p.x - b.x) ** 2 + (c.p.z - b.z) ** 2);
      const a = sim.t - b.t;
      const open = near < 27 * 27 || (a >= 0 && a < 1.4) ? 1 : 0;
      F.open += (open - F.open) * (1 - Math.exp(-dt * (open ? 6.5 : 2.2)));
      // 彈起來：先猛地頂高，再晃幾下縮回去
      const kick = a >= 0 && a < 2.4 ? smooth(0, 0.09, a) * Math.exp(-Math.max(0, a - 0.12) * 2.3) * (0.62 + 0.38 * Math.cos(Math.max(0, a - 0.12) * 15)) : 0;
      const up = 0.1 + 3.4 * kick + (1 - F.open) * 0.12;
      const breathe = 1 + 0.03 * Math.sin(t * 2.4 + i * 2);
      const cy = b.y + up;
      m4.compose(v0.set(b.x, b.y - 0.05, b.z), q0.identity(), s0.set(1, up + 0.12, 1));
      this.springs.setMatrixAt(i, m4);
      const sq = 1 + 0.35 * kick;
      m4.compose(v0.set(b.x, cy, b.z), q0.identity(), s0.set(0.92 * sq * lerp(0.62, 1, F.open), breathe / sq, 0.92 * sq * lerp(0.62, 1, F.open)));
      this.hearts.setMatrixAt(i, m4);
      // 花萼：花苞收著時往上包住底部，開了就往下翻
      const cup = lerp(1.38, -0.5, F.open) - 0.6 * kick;
      for (let e = 0; e < SEPAL; e++) {
        const turnY = ((e + 0.5) / SEPAL) * Math.PI * 2 + i;
        const rad = lerp(0.80, 0.55, F.open);
        q0.setFromAxisAngle(Y, turnY).multiply(q1.setFromAxisAngle(X, -cup));
        m4.compose(v0.set(b.x + Math.sin(turnY) * rad, cy - lerp(0.22, 0.05, F.open), b.z + Math.cos(turnY) * rad), q0, s0.set(1.7, lerp(0.35, 0.7, F.open), lerp(1.0, 1.15, F.open)));
        this.leaves.setMatrixAt(i * (LEAF + SEPAL) + LEAF + e, m4);
      }
      RING.forEach(([c, k, turn], j) => {
        // 收著的時候往上包成花苞，開了就攤平；被彈起來時往下甩
        const shut = j ? 1.7 : 1.62;
        const flat = (j ? 0.42 : 0.10) - 0.75 * kick;
        const tilt = lerp(shut, flat, F.open) + 0.035 * Math.sin(t * 2.1 + i + j);
        for (let e = 0; e < c; e++) {
          q0.setFromAxisAngle(Y, (e / c) * Math.PI * 2 + turn + i * 0.5).multiply(q1.setFromAxisAngle(X, -tilt));
          // 收著的時候花瓣從外圈往上長，合成一顆胖胖的花苞
          const turnY = (e / c) * Math.PI * 2 + turn + i * 0.5;
          const rad = (1 - F.open) * (j ? 0.4 : 0.86);
          const fat = lerp(1.2, 1.02, F.open) * breathe;
          m4.compose(v0.set(b.x + Math.sin(turnY) * rad, cy + 0.02 + j * 0.05 - (1 - F.open) * 0.3, b.z + Math.cos(turnY) * rad), q0, s0.set(k * fat, k * lerp(2.1, 1, F.open), k * lerp(0.9, 1.02, F.open) * breathe));
          this.petals.setMatrixAt(n++, m4);
        }
      });
    });
    this.petals.instanceMatrix.needsUpdate = this.hearts.instanceMatrix.needsUpdate = this.springs.instanceMatrix.needsUpdate = this.leaves.instanceMatrix.needsUpdate = true;
  }
}
