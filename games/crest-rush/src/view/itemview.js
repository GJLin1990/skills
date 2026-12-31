// 道具賽的畫面：道具箱、香蕉皮、泡泡（飛彈、護盾、包住人的大泡泡）、瞌睡雲與雨、磁鐵、破掉的小水珠。
import * as THREE from 'three';
import { U } from './env.js';
import { model, solidMaterial } from './solid.js';
import { starGeo } from './badge.js';
import { clamp, lerp } from '../sim/world.js';

const CANDY = ['#ff7f9f', '#ffc23d', '#58c9f0', '#7edb7a', '#b79bff'].map((c) => new THREE.Color(c));
const SOAP = { shot: new THREE.Color('#6fd4ff'), trap: new THREE.Color('#9fe4ff'), shield: new THREE.Color('#5ff0d0') };
const m4 = new THREE.Matrix4();
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const q4 = new THREE.Quaternion();
const eu = new THREE.Euler();
const RAIN = 26;
export const BADGE_LAYER = 5;

const inst = (geo, mat, n, order = 0) => {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.frustumCulled = false;
  m.renderOrder = order;
  m.count = 0;
  return m;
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
    this.peel = inst(model('banana', fine).geo, M, 30);
    this.cloud = inst(model('raincloud', fine).geo, M, 6);
    this.mag = inst(model('magnet', fine).geo, M, 6);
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
            float a = 0.05 + 0.75 * rim;
            gl_FragColor = vec4(c * (a * 1.2) + hi * 0.9, clamp(a * 0.5 + hi * 0.4, 0.0, 1.0));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
      20,
      7,
    );
    this.soap.setColorAt(0, SOAP.shot);
    // 雨絲
    const g = new THREE.BoxGeometry(0.022, 0.3, 0.022);
    this.rain = inst(g, new THREE.MeshBasicMaterial({ color: '#a9dcff', transparent: true, opacity: 0.75, depthWrite: false }), 6 * RAIN, 6);
    // 磁力波：一圈一圈往回收
    this.wave = inst(new THREE.TorusGeometry(0.5, 0.045, 6, 28), new THREE.MeshBasicMaterial({ color: '#ff9ad0', transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }), 24, 6);
    // 破掉的水珠
    this.drop = inst(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#c9f2ff', transparent: true, opacity: 0.9, depthWrite: false }), 90, 7);
    this.bits = [];
    // 頭上轉圈圈的星星
    this.star = inst(starGeo(), new THREE.MeshBasicMaterial({ color: '#ffd23a' }), 36, 3);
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
    this.group.add(this.box, this.peel, this.cloud, this.mag, this.soap, this.rain, this.wave, this.drop, this.star);
    this.ease = new Map();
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
  badge(i, id, hit, T = hit ? 1.5 : 1.1) {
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
      m4.compose(v3.set(b.x, b.y + 0.1 + Math.sin(t * 2.4 + b.id * 1.7) * 0.12, b.z), q4.setFromEuler(eu.set(Math.sin(t * 1.1 + b.id) * 0.12, t * 1.1 + b.id, Math.cos(t * 1.3 + b.id) * 0.1)), s3.setScalar(k * 1.12));
      this.box.setMatrixAt(n, m4);
      this.box.setColorAt(n++, CANDY[b.id % CANDY.length]);
    }
    this.#set(this.box, n, true);

    n = 0;
    for (const d of it.drops) {
      // 剛丟出去的時候從車上飛過去，邊飛邊轉
      const u = Math.min(1, d.t / 0.32);
      v3.set(lerp(d.from.x, d.x, u), d.y + Math.sin(u * Math.PI) * 0.9, lerp(d.from.z, d.z, u));
      this.peel.setMatrixAt(n++, m4.compose(v3, q4.setFromEuler(eu.set((1 - u) * 9, d.yaw + (1 - u) * 6, 0)), s3.setScalar(1.35 * Math.min(1, d.t * 6 + 0.3))));
      if (n >= 30) break;
    }
    this.#set(this.peel, n);

    // 泡泡：飛行中的、包住人的、護盾
    n = 0;
    const soap = (x, y, z, r, c) => {
      if (n >= 20) return;
      this.soap.setMatrixAt(n, m4.compose(v3.set(x, y, z), q4.identity(), s3.setScalar(r)));
      this.soap.setColorAt(n++, c);
    };
    for (const b of it.shots) {
      soap(b.x, b.y + 0.25 + Math.sin(b.t * 9) * 0.12, b.z, 1.2 * Math.min(1, b.t * 5 + 0.2), SOAP.shot);
      soap(b.x - (b.at?.tx ?? 0) * 1.5, b.y + 0.55 + Math.sin(b.t * 7 + 1) * 0.2, b.z - (b.at?.tz ?? 0) * 1.5, 0.32, SOAP.trap);
      soap(b.x - (b.at?.tx ?? 0) * 2.3, b.y + 0.2 + Math.cos(b.t * 8) * 0.2, b.z - (b.at?.tz ?? 0) * 2.3, 0.2, SOAP.trap);
    }
    let c = 0;
    let r = 0;
    let g = 0;
    let w = 0;
    let st = 0;
    sim.list.forEach((s, i) => {
      const p = views[i]?.root.position;
      if (!p) return;
      const E = this.ease.get(s) ?? this.ease.set(s, { b: 0, r: 0, s: 0 }).get(s);
      const k = (v) => 1 - Math.exp(-dt * v);
      E.b = lerp(E.b, s.out > 0 && s.outKind === 'bubble' ? 1 : 0, s.out > 0 ? k(14) : 1);
      E.s = lerp(E.s, s.shield > 0 ? 1 : 0, s.shield > 0 ? k(10) : 1);
      E.r = lerp(E.r, s.rain > 0 ? 1 : 0, k(5));
      if (E.b > 0.02) soap(p.x, p.y + 0.45, p.z, 2.0 * E.b, SOAP.trap);
      else if (E.s > 0.02) {
        const blink = s.shield < 1.8 ? 0.92 + 0.08 * Math.sin(t * 22) : 1;
        soap(p.x, p.y + 0.35, p.z, 1.95 * E.s * blink, SOAP.shield);
      }
      if (E.r > 0.02) {
        const top = p.y + 3.0 + Math.sin(t * 1.8 + i) * 0.1;
        const yaw = Math.atan2(cam.x - p.x, cam.z - p.z);
        this.cloud.setMatrixAt(c++, m4.compose(v3.set(p.x, top, p.z), q4.setFromEuler(eu.set(0, yaw, Math.sin(t * 1.3) * 0.05)), s3.setScalar(1.75 * E.r)));
        for (let j = 0; j < RAIN; j++) {
          const f = (t * 1.9 + j * 0.618) % 1;
          const a = j * 2.4;
          const q = 1.4 * Math.sqrt((j + 0.5) / RAIN);
          this.rain.setMatrixAt(r++, m4.compose(v3.set(p.x + Math.cos(a) * q * 1.2, top - 0.35 - f * 2.7, p.z + Math.sin(a) * q * 0.9), q4.identity(), s3.set(E.r, E.r, E.r)));
        }
      }
      // 轉暈了、被磁鐵吸住：星星繞著頭轉
      if (s.out > 0 && s.outKind === 'spin')
        for (let j = 0; j < 5 && st < 36; j++) {
          const a = t * 5.5 + (j / 5) * 6.283;
          const k2 = Math.min(1, (s.outT - s.out) * 6, s.out * 5);
          this.star.setMatrixAt(st++, m4.compose(v3.set(p.x + Math.cos(a) * 1.05, p.y + 1.75 + Math.sin(a * 2) * 0.1, p.z + Math.sin(a) * 1.05), q4.setFromEuler(eu.set(0, -a + t * 3, 0)), s3.setScalar(1.9 * k2)));
        }
      const B = this.tags[i];
      B.t += dt;
      const live = B.t < B.T;
      B.o.visible = live;
      if (live) {
        const d = p.distanceTo(cam);
        const u = B.t;
        const pop = Math.min(1, u * 9) * (1 + 0.35 * Math.max(0, 1 - Math.abs(u - 0.14) * 9));
        const z = (B.hit ? 2.1 : 1.25) * clamp(d / 15, 0.8, 2.6) * pop * Math.min(1, (B.T - u) * 7);
        B.o.scale.set(z, z, 1);
        B.o.position.set(p.x, p.y + 2.1 + z * 0.55, p.z);
        B.o.material.rotation = B.hit ? Math.sin(u * 26) * 0.18 * Math.max(0, 1 - u * 1.6) : 0;
      }
      if (s.magnet > 0) {
        const f = s.fwd;
        this.mag.setMatrixAt(g++, m4.compose(v3.set(p.x + f.x * 0.5, p.y + 1.95 + Math.sin(t * 9) * 0.05, p.z + f.z * 0.5), q4.setFromEuler(eu.set(1.35, Math.atan2(f.x, f.z), 0, 'YXZ')), s3.setScalar(1.35 * Math.min(1, s.magnet * 3))));
      }
      if (s.magnet > 0 && s.pull) {
        const o = s.pull.p;
        const dx = o.x - p.x;
        const dy = o.y - p.y;
        const dz = o.z - p.z;
        const l = Math.hypot(dx, dz) || 1;
        q4.setFromEuler(eu.set(0, Math.atan2(dx, dz), 0));
        for (let j = 0; j < 6 && w < 24; j++) {
          const u = 1 - ((t * 1.7 + j / 6) % 1);
          const reach = Math.min(1, 26 / l);
          this.wave.setMatrixAt(w++, m4.compose(v3.set(p.x + dx * u * reach, p.y + 0.6 + dy * u * reach + Math.sin(u * 3.14) * 0.6, p.z + dz * u * reach), q4, s3.setScalar((0.8 + u * 1.7) * Math.sin(Math.min(1, u * 5) * 1.57))));
        }
      }
    });
    this.#set(this.soap, n, true);
    this.#set(this.cloud, c);
    this.#set(this.rain, r);
    this.#set(this.mag, g);
    this.#set(this.wave, w);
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
    for (const m of [this.box, this.peel, this.cloud, this.mag, this.soap, this.rain, this.wave, this.drop, this.star]) {
      m.dispose();
      if (m.material !== solidMaterial()) m.material.dispose();
      if (!m.geometry.userData.shared) m.geometry.dispose();
    }
  }
}
