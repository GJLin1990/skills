// 道具賽的畫面：道具箱、香蕉皮、泡泡（飛彈、護盾、包住人的大泡泡）、瞌睡雲與雨、磁鐵、方向相反、
// 前搖時腳下的鎖定圈、生效時的衝擊環。全部用實例化，每一種只多一次繪製。
import * as THREE from 'three';
import { U } from './env.js';
import { model, solidMaterial } from './solid.js';
import { starGeo } from './badge.js';
import { clamp, lerp } from '../sim/world.js';
import { PEEL_R } from '../sim/items.js';

const CANDY = ['#ff7f9f', '#ffc23d', '#58c9f0', '#7edb7a', '#b79bff'].map((c) => new THREE.Color(c));
const SOAP = { shot: new THREE.Color('#6fd4ff'), trap: new THREE.Color('#9fe4ff'), shield: new THREE.Color('#5ff0d0') };
const m4 = new THREE.Matrix4();
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const q4 = new THREE.Quaternion();
const eu = new THREE.Euler();
const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const RAIN = 30;
const TINT = Object.fromEntries(Object.entries({ aim: '#ff2f3f', gold: '#ffd23a', teal: '#35e6c4', peel: '#ffd400', red: '#ff4438', blue: '#3f9bff', violet: '#9a63ff', orange: '#ffb41f', rain: '#7fb8ff', soap: '#7fdcff', white: '#ffffff' }).map(([k, c]) => [k, new THREE.Color(c)]));
/** 生效、命中時衝擊環的顏色 */
const OF = { banana: 'gold', bubble: 'soap', giant: 'orange', onigiri: 'gold', cloud: 'rain', flip: 'violet', magnet: 'red', shield: 'teal' };
export const BADGE_LAYER = 5;

const inst = (geo, mat, n, order = 0) => {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.frustumCulled = false;
  m.renderOrder = order;
  m.count = 0;
  return m;
};

/** 平放在地上的圈：aim 是四段弧加四支往內指的箭頭，ring 是一整圈。instanceColor 之外多一個透明度 */
function flat(kind) {
  const pos = [];
  const tri = (...p) => {
    for (const [r, t] of p) pos.push(Math.sin(t) * r, 0, Math.cos(t) * r);
  };
  const band = (a, b, r0, r1, n) => {
    for (let i = 0; i < n; i++) {
      const [u, v] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
      tri([r0, u], [r1, u], [r1, v]);
      tri([r0, u], [r1, v], [r0, v]);
    }
  };
  if (kind === 'ring') band(0, Math.PI * 2, 0.8, 1, 40);
  else
    for (let k = 0; k < 4; k++) {
      const c = (k * Math.PI) / 2;
      band(c + 0.26, c + Math.PI / 2 - 0.26, 0.84, 1, 9);
      tri([1.1, c - 0.2], [1.1, c + 0.2], [0.68, c]);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
const flatMat = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    vertexShader: 'attribute float aK; varying vec3 vC; varying float vK; void main(){ vC = instanceColor; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vC; varying float vK; void main(){ gl_FragColor = vec4(vC * 1.25, vK);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  });
const flats = (kind, n) => {
  const m = inst(flat(kind), flatMat(), n, 5);
  m.geometry.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
  m.setColorAt(0, TINT.white);
  return m;
};
/** 閃電 */
const boltGeo = () => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([[0.1, 1], [-0.34, 0.1], [-0.06, 0.1], [-0.24, -1], [0.36, 0.26], [0.06, 0.26], [0.4, 1]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.08, bevelEnabled: false });
  return g.translate(0, 0, -0.04);
};

export class ItemView {
  constructor(sim, q, badges) {
    this.sim = sim;
    const it = (this.it = sim.items);
    this.group = new THREE.Group();
    const M = solidMaterial();
    const fine = q.level > 1 ? 0 : 1;
    this.box = inst(model('itembox', fine).geo, M, it.boxes.length);
    it.boxes.forEach((_, i) => this.box.setColorAt(i, CANDY[0]));
    this.peel = inst(model('banana', fine).geo, M, 40);
    this.cloud = inst(model('raincloud', fine).geo, M, 6);
    this.mag = inst(model('magnet', fine).geo, M, 12);
    this.flip = inst(model('flip', fine).geo, M, 12);
    this.bolt = inst(boltGeo(), new THREE.MeshBasicMaterial({ color: '#ffe23a', toneMapped: false }), 6, 7);
    this.aim = flats('aim', 12);
    this.ring = flats('ring', 72);
    this.waves = []; // 往外擴的衝擊環
    // 肥皂泡：邊緣亮、中間透明，表面有流動的虹彩
    this.soap = inst(
      new THREE.IcosahedronGeometry(1, q.level ? 5 : 3),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uTime: U.uTime, uNight: U.uNight },
        vertexShader: /* glsl */ `
          varying vec3 vN, vV, vP, vC; uniform float uTime;
          void main() {
            vec3 p = position; float s = instanceMatrix[3].x + instanceMatrix[3].z;
            p *= 1.0 + 0.035 * sin(p.y * 4.0 + uTime * 6.0 + s * 0.2) + 0.025 * sin(p.x * 5.0 - uTime * 7.3);
            vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
            vN = normalize(mat3(instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vP = position; vC = instanceColor;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vN, vV, vP, vC; uniform float uTime, uNight;
          void main() {
            vec3 n = normalize(vN); float d = clamp(dot(n, normalize(vV)), 0.0, 1.0);
            float rim = pow(1.0 - d, 2.4);
            float f = vP.y * 3.0 + sin(vP.x * 3.0 + uTime * 0.9) + sin(vP.z * 2.6 - uTime * 0.7);
            vec3 iri = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + f * 1.7 + d * 5.0);
            vec3 c = mix(vC, iri, 0.35);
            // 左上角的高光與右下角的反光
            vec3 r = reflect(-normalize(vV), n);
            float hi = smoothstep(0.955, 0.985, dot(r, normalize(vec3(-0.5, 0.78, 0.35)))) * 0.55 + 0.3 * smoothstep(0.96, 0.985, dot(r, normalize(vec3(0.6, 0.35, -0.5))));
            float a = 0.1 + 0.85 * rim;
            gl_FragColor = vec4(c * (a * 1.2) + hi * 0.9, clamp(a * 0.62 + hi * 0.4, 0.0, 1.0));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
      32,
      7,
    );
    this.soap.setColorAt(0, SOAP.shot);
    // 雨絲
    const g = new THREE.BoxGeometry(0.045, 0.42, 0.045);
    this.rain = inst(g, new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.9, depthWrite: false }), 6 * RAIN, 6);
    // 磁力波：一圈一圈往回收
    this.wave = inst(new THREE.TorusGeometry(0.5, 0.075, 6, 26), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }), 60, 6);
    this.wave.setColorAt(0, TINT.red);
    // 破掉的水珠
    this.drop = inst(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#c9f2ff', transparent: true, opacity: 0.9, depthWrite: false }), 90, 7);
    this.bits = [];
    // 頭上轉圈圈的星星
    this.star = inst(starGeo(), new THREE.MeshBasicMaterial({ color: '#ffd23a' }), 42, 3);
    // 車頂的小圖牌：用了什麼、中了什麼
    this.badges = badges;
    this.tags = sim.list.map(() => {
      const o = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
      o.renderOrder = 10;
      o.visible = false;
      o.layers.set(BADGE_LAYER); // 小視窗裡不畫
      this.group.add(o);
      return { o, t: 9, T: 1, hit: false };
    });
    this.all = [this.box, this.peel, this.cloud, this.mag, this.flip, this.bolt, this.aim, this.ring, this.soap, this.rain, this.wave, this.drop, this.star];
    this.group.add(...this.all);
    this.ease = new Map();
  }

  /** 生效、命中：腳下炸開兩圈，遠遠就看得到 */
  shock(x, y, z, kind, r = 5) {
    const c = TINT[OF[kind]] ?? TINT.white;
    this.waves.push({ x, y, z, r, c, t: 0, T: 0.55 }, { x, y, z, r: r * 0.66, c: TINT.white, t: -0.1, T: 0.45, k: 0.55 });
    while (this.waves.length > 20) this.waves.shift();
  }

  /** 泡泡破掉：一圈水珠往外彈 */
  pop(x, y, z, r = 1.1, n = 26) {
    for (let i = 0; i < n && this.bits.length < 90; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * 6.283;
      const c = Math.sqrt(1 - u * u);
      const s = 3 + Math.random() * 3.5;
      this.bits.push({ x: x + c * Math.cos(a) * r, y: y + u * r, z: z + c * Math.sin(a) * r, vx: c * Math.cos(a) * s, vy: u * s + 2, vz: c * Math.sin(a) * s, t: 0, k: 0.5 + Math.random() });
    }
  }

  /** 車頂跳出小圖牌 */
  badge(i, id, hit, T = hit ? 2 : 1.6) {
    const b = this.tags[i];
    const tex = this.badges?.[hit ? 'hit' : 'use'][id];
    if (!b || !tex || (!hit && b.hit && b.t < b.T)) return;
    const m = b.o.material;
    if (!m.map !== !tex) m.needsUpdate = true;
    m.map = tex;
    Object.assign(b, { t: 0, T, hit });
  }

  update(t, dt, camera, views) {
    const { it, sim } = this;
    const cam = camera.position;
    let n = 0;
    for (const b of it.boxes) {
      b.show = lerp(b.show ?? 1, b.taken > 0 ? 0 : 1, Math.min(1, dt * (b.taken > 0 ? 16 : 6)));
      if (b.show < 0.01 || (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2 > 26000) continue;
      const k = b.taken > 0 ? b.show * (1.9 - b.show * 0.9) : b.show;
      m4.compose(v3.set(b.x, b.y + 0.1 + Math.sin(t * 2.4 + b.id * 1.7) * 0.12, b.z), q4.setFromEuler(eu.set(Math.sin(t * 1.1 + b.id) * 0.12, t * 1.1 + b.id, Math.cos(t * 1.3 + b.id) * 0.1)), s3.setScalar(k * 1.5));
      this.box.setMatrixAt(n, m4);
      this.box.setColorAt(n++, CANDY[b.id % CANDY.length]);
    }
    this.#set(this.box, n, true);

    // 平放的圈：a 透明度；q 是貼著路面的角度
    let rg = 0;
    let am = 0;
    const lay = (m, i, x, y, z, r, c, a, q) => {
      m.setMatrixAt(i, m4.compose(v3.set(x, y, z), q, s3.set(r, 1, r)));
      m.setColorAt(i, c);
      m.geometry.attributes.aK.array[i] = a;
    };
    const ring = (...a) => rg < 72 && lay(this.ring, rg++, ...a);

    n = 0;
    for (const d of it.drops) {
      // 剛丟出去的時候從車上飛過去，邊飛邊轉
      const u = Math.min(1, d.t / 0.32);
      v3.set(lerp(d.from.x, d.x, u), d.y + Math.sin(u * Math.PI) * 0.9, lerp(d.from.z, d.z, u));
      this.peel.setMatrixAt(n++, m4.compose(v3, q4.setFromEuler(eu.set((1 - u) * 9, d.yaw + (1 - u) * 6, 0)), s3.set(2.4, 1.9, 2.4).multiplyScalar(Math.min(1, d.t * 6 + 0.3))));
      // 踩得到的範圍就是地上那一圈
      if (u === 1 && (d.x - cam.x) ** 2 + (d.z - cam.z) ** 2 < 14000) ring(d.x, d.y + 0.06, d.z, PEEL_R * (0.94 + 0.06 * Math.sin(t * 5 + d.id)), TINT.peel, 0.75, q4.identity());
      if (n >= 40) break;
    }
    this.#set(this.peel, n);

    // 泡泡：飛行中的、包住人的、護盾
    n = 0;
    const soap = (x, y, z, r, c) => {
      if (n >= 32) return;
      this.soap.setMatrixAt(n, m4.compose(v3.set(x, y, z), q4.identity(), s3.setScalar(r)));
      this.soap.setColorAt(n++, c);
    };
    for (const b of it.shots) {
      const [tx, tz] = [b.at?.tx ?? 0, b.at?.tz ?? 0];
      soap(b.x, b.y + 0.7 + Math.sin(b.t * 9) * 0.14, b.z, 1.9 * Math.min(1, b.t * 5 + 0.75), SOAP.shot);
      for (let j = 0; j < 4; j++) soap(b.x - tx * (2.3 + j * 1.15), b.y + 0.7 + Math.sin(b.t * 8 + j * 1.7) * 0.4, b.z - tz * (2.3 + j * 1.15), 0.62 - j * 0.12, SOAP.trap);
      ring(b.x, b.y - 0.9, b.z, 2.2, TINT.soap, 0.7, q4.identity());
    }
    let c = 0;
    let r = 0;
    let g = 0;
    let w = 0;
    let st = 0;
    let fl = 0;
    let bo = 0;
    const at = (o) => views[sim.list.indexOf(o)]?.root;
    const face = (p) => Math.atan2(cam.x - p.x, cam.z - p.z);
    const cloud = (p, k, i) => {
      if (c >= 6) return 0;
      const top = p.y + 3.5 + Math.sin(t * 1.8 + i) * 0.1;
      this.cloud.setMatrixAt(c++, m4.compose(v3.set(p.x, top, p.z), q4.setFromEuler(eu.set(0, face(p), Math.sin(t * 1.3) * 0.05)), s3.setScalar(2.3 * k)));
      return top;
    };
    /** 頭上轉的兩支箭頭 */
    const arrows = (p, k, sp, y = 2.9) => fl < 12 && this.flip.setMatrixAt(fl++, m4.compose(v3.set(p.x, p.y + y, p.z), q4.setFromEuler(eu.set(0, face(p), t * sp, 'YXZ')), s3.setScalar(k)));
    const magnet = (p, f, k) => g < 12 && this.mag.setMatrixAt(g++, m4.compose(v3.set(p.x + f.x * 0.5, p.y + 2.35 + Math.sin(t * 9) * 0.06, p.z + f.z * 0.5), q4.setFromEuler(eu.set(0.5, Math.atan2(f.x, f.z), 0, 'YXZ')), s3.setScalar(2.1 * k)));
    /** 磁力波：從對方往自己收；推開時反過來。紅藍相間 */
    const beam = (p, o, k, out) => {
      const [dx, dy, dz] = [o.x - p.x, o.y - p.y, o.z - p.z];
      const l = Math.hypot(dx, dz) || 1;
      const reach = Math.min(1, 34 / l);
      q4.setFromEuler(eu.set(0, Math.atan2(dx, dz), 0));
      for (let j = 0; j < 10 && w < 60; j++) {
        const f = (t * 1.5 + j / 10) % 1;
        const u = out ? f : 1 - f;
        const near = clamp((Math.hypot(p.x + dx * u * reach - cam.x, p.z + dz * u * reach - cam.z) - 4) / 5, 0, 1); // 鏡頭旁邊的先縮掉，不擋視線
        if (near < 0.05) continue;
        this.wave.setMatrixAt(w, m4.compose(v3.set(p.x + dx * u * reach, p.y + 0.7 + dy * u * reach + Math.sin(u * 3.14) * 0.7, p.z + dz * u * reach), q4, s3.setScalar(near * k * (1.2 + u * 2.4) * Math.sin(Math.min(1, u * 5) * 1.57))));
        this.wave.setColorAt(w++, j % 2 ? TINT.blue : TINT.red);
      }
    };

    // 前搖：放招的人頭上集氣，被鎖定的人腳下有紅圈往內縮
    for (const k of it.casts) {
      const A = at(k.by);
      if (!A) continue;
      const p = A.position;
      const u = clamp(k.t / k.T, 0, 1);
      const grow = Math.min(1, u * 2.2) * (1 + 0.08 * Math.sin(t * 30) * u);
      if (k.kind === 'bubble') soap(p.x, p.y + 2.5, p.z, 0.4 + 1.5 * grow, SOAP.shot);
      else if (k.kind === 'cloud') cloud(p, 0.55 * grow, 0);
      else if (k.kind === 'flip') arrows(p, 1.5 * grow, 5 + 9 * u);
      else if (k.kind === 'magnet') magnet(p, k.by.fwd, grow);
      const c0 = TINT[OF[k.kind]];
      ring(p.x, p.y + 0.12, p.z, 3.6 * (1 - ((t * 1.6) % 1)) + 0.6, c0, 0.9 * ((t * 1.6) % 1), A.quaternion);
      for (const o of k.to) {
        const B = at(o);
        if (!B || am >= 12) continue;
        const q = B.position;
        lay(this.aim, am++, q.x, q.y + 0.14, q.z, lerp(5.6, 2.5, u * (2 - u)), TINT.aim, u > 0.65 && Math.sin(t * 40) < 0 ? 0.45 : 1, qa.copy(B.quaternion).multiply(qb.setFromAxisAngle(UP, t * 2.6)));
        if (k.kind === 'cloud') cloud(q, 0.35 + 0.5 * u, 1);
        else if (k.kind === 'flip') arrows(q, 0.9 * grow, 4);
        else if (k.kind === 'magnet') beam(p, q, 0.45 * u, false);
      }
    }
    // 泡泡彈飛在路上時，被追的那台腳下的圈還在
    for (const b of it.shots) {
      const B = b.target && b.near > 0 && at(b.target);
      if (B && am < 12) lay(this.aim, am++, B.position.x, B.position.y + 0.14, B.position.z, 2.5 + 0.25 * Math.sin(t * 18), TINT.aim, 1, qa.copy(B.quaternion).multiply(qb.setFromAxisAngle(UP, t * 5)));
    }

    sim.list.forEach((s, i) => {
      const root = views[i]?.root;
      if (s.gone) this.tags[i].o.visible = false;
      if (!root || s.gone) return;
      const p = root.position;
      const E = this.ease.get(s) ?? this.ease.set(s, { b: 0, r: 0, s: 0 }).get(s);
      const k = (v) => 1 - Math.exp(-dt * v);
      const d = p.distanceTo(cam);
      const own = d < 9 ? 0.66 : 1; // 自己頭上的東西小一點，才看得到前面的路
      const clear = clamp((d - 3) / 2.5, 0, 1); // 貼在鏡頭前的先收起來，不要擋住視線
      E.b = lerp(E.b, s.out > 0 && s.outKind === 'bubble' ? 1 : 0, s.out > 0 ? k(14) : 1);
      E.s = lerp(E.s, s.shield > 0 ? 1 : 0, s.shield > 0 ? k(10) : 1);
      E.r = lerp(E.r, s.rain > 0 ? 1 : 0, k(5));
      if (E.b > 0.02) soap(p.x, p.y + 0.5, p.z, 2.3 * E.b, SOAP.trap);
      else if (E.s > 0.02) {
        const blink = s.shield < 1.8 ? 0.92 + 0.08 * Math.sin(t * 22) : 1;
        soap(p.x, p.y + 0.4, p.z, 2.2 * E.s * blink, SOAP.shield);
        ring(p.x, p.y + 0.1, p.z, 2.45 * E.s, TINT.teal, 0.85, root.quaternion);
      }
      if (s.big > 0) {
        const f = (t * 1.3) % 1;
        ring(p.x, p.y + 0.12, p.z, 2.6 + f * 2.4, TINT.gold, 0.95 * (1 - f), root.quaternion);
        ring(p.x, p.y + 0.1, p.z, 2.7, TINT.orange, 0.8, root.quaternion);
      }
      if (E.r > 0.02) {
        const top = cloud(p, E.r, i);
        for (let j = 0; top && j < RAIN; j++) {
          const f = (t * 1.9 + j * 0.618) % 1;
          const a = j * 2.4;
          const q = 1.7 * Math.sqrt((j + 0.5) / RAIN);
          this.rain.setMatrixAt(r++, m4.compose(v3.set(p.x + Math.cos(a) * q * 1.2, top - 0.4 - f * 3.1, p.z + Math.sin(a) * q * 0.9), q4.identity(), s3.set(E.r, E.r, E.r)));
        }
        ring(p.x, p.y + 0.08, p.z, 1.5 + ((t * 1.7 + i) % 1) * 1.4, TINT.rain, 0.8 * (1 - ((t * 1.7 + i) % 1)) * E.r, root.quaternion);
        // 每隔一下打一道閃電
        const z = (t + i * 0.37) % 1.5;
        if (top && z < 0.16 && bo < 6) this.bolt.setMatrixAt(bo++, m4.compose(v3.set(p.x + Math.sin(t * 3) * 0.5, p.y + 2.1, p.z), q4.setFromEuler(eu.set(0, face(p), 0)), s3.set(1, 1.15, 1).multiplyScalar(E.r)));
      }
      if (s.dizzy > 0) {
        arrows(p, 1.35 * own * Math.min(1, s.dizzy * 3) * clear, -4.5);
        ring(p.x, p.y + 0.1, p.z, 2.3 + 0.2 * Math.sin(t * 7), TINT.violet, 0.8, root.quaternion);
      }
      // 轉暈了：星星繞著頭轉。站穩之後輪胎還在滑，留兩顆
      const spun = s.out > 0 && s.outKind === 'spin';
      if (spun || (s.slick > 0 && s.out <= 0)) {
        const N = spun ? 6 : 3;
        for (let j = 0; j < N && st < 42; j++) {
          const a = t * 5.5 + (j / N) * 6.283;
          const k2 = (spun ? Math.min(1, (s.outT - s.out) * 6) * 2.4 : Math.min(1, s.slick * 3) * 1.6) * clear;
          this.star.setMatrixAt(st++, m4.compose(v3.set(p.x + Math.cos(a) * 1.15, p.y + 1.85 + Math.sin(a * 2) * 0.1, p.z + Math.sin(a) * 1.15), q4.setFromEuler(eu.set(0, -a + t * 3, 0)), s3.setScalar(k2)));
        }
      }
      const B = this.tags[i];
      B.t += dt;
      const live = B.t < B.T;
      B.o.visible = live;
      if (live) {
        const u = B.t;
        const pop = Math.min(1, u * 9) * (1 + 0.35 * Math.max(0, 1 - Math.abs(u - 0.14) * 9));
        const z = (B.hit ? 2.7 : 1.7) * clamp(d / 15, 0.8, 2.6) * pop * Math.min(1, (B.T - u) * 7) * clear;
        B.o.scale.set(z || 0.001, z || 0.001, 1);
        B.o.position.set(p.x, p.y + 2.1 + z * 0.55, p.z);
        B.o.material.rotation = B.hit ? Math.sin(u * 26) * 0.18 * Math.max(0, 1 - u * 1.6) : 0;
      }
      if (s.magnet > 0) magnet(p, s.fwd, own * Math.min(1, s.magnet * 3));
      if (s.magnet > 0 && s.pull) {
        const o = at(s.pull)?.position;
        if (o) {
          beam(p, o, 1, s.push);
          ring(o.x, o.y + 0.1, o.z, 2.4 + 0.25 * Math.sin(t * 14), TINT.red, 0.85, at(s.pull).quaternion);
        }
      }
    });
    this.waves = this.waves.filter((e) => {
      e.t += dt;
      if (e.t > e.T) return false;
      if (e.t > 0) ring(e.x, e.y, e.z, 0.8 + (e.r - 0.8) * (1 - (1 - e.t / e.T) ** 2.4), e.c, (e.k ?? 1) * (1 - (e.t / e.T) ** 2), q4.identity());
      return true;
    });
    this.#set(this.flip, fl);
    this.#set(this.bolt, bo);
    this.#set(this.aim, am, true);
    this.#set(this.ring, rg, true);
    this.aim.geometry.attributes.aK.needsUpdate = this.ring.geometry.attributes.aK.needsUpdate = true;
    this.#set(this.soap, n, true);
    this.#set(this.cloud, c);
    this.#set(this.rain, r);
    this.#set(this.mag, g);
    this.#set(this.wave, w, true);
    this.#set(this.star, st);

    n = 0;
    this.bits = this.bits.filter((b) => {
      b.t += dt;
      b.vy -= 13 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.t > 0.7) return false;
      this.drop.setMatrixAt(n++, m4.compose(v3.set(b.x, b.y, b.z), q4.identity(), s3.setScalar(b.k * (1 - b.t / 0.7))));
      return true;
    });
    this.#set(this.drop, n);
  }

  #set(m, n, col) {
    m.count = n;
    m.visible = n > 0;
    m.instanceMatrix.needsUpdate = true;
    if (col && m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    for (const b of this.tags) b.o.material.dispose();
    for (const m of this.all) {
      m.dispose();
      if (m.material !== solidMaterial()) m.material.dispose();
      if (!m.geometry.userData.shared) m.geometry.dispose();
    }
  }
}
