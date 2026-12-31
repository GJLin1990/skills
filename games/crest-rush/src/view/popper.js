// 冠軍的拉炮：車子兩邊各一支，砰一聲噴出彩紙和捲捲的彩帶，再慢慢飄下來。
// 彩紙飛到哪裡是用公式直接算的（一開始衝得快、被空氣擋下來、最後打著轉飄落），一次畫完，手機也不吃力。
import * as THREE from 'three';
import { mulberry } from '../sim/world.js';

const COLORS = ['#ff5a6e', '#ffc83d', '#3fc1ff', '#62dd86', '#ff8fd0', '#fff6e2', '#9b8cff', '#ff9440'];
const LIFE = 6.5;
/** 兩支拉炮的位置（以車子為準，x 是鏡頭看過去的左右）和什麼時候拉 */
const SHOTS = [{ x: -2.7, t: 0.16 }, { x: 2.7, t: 0.34 }];

const PATH = /* glsl */ `
  uniform float uT; uniform vec3 uGo;
  // 空氣阻力 k、落下速度 f：t 秒後離出發點多遠
  vec3 fly(vec3 v, float k, float f, float t) { float e = (1.0 - exp(-k * t)) / k; return v * e - vec3(0.0, f, 0.0) * (t - e) + uGo * max(0.0, t - e) * 0.55; }`;

export class Popper {
  constructor(count) {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.group.frustumCulled = false;
    this.u = { uT: { value: -1 }, uGo: { value: new THREE.Vector3() } };
    this.#paper(count);
    this.#ribbon(Math.round(count / 26));
    this.#tubes();
  }

  /** 從砲口往上、往中間噴的速度 */
  #aim(rnd, shot, fast) {
    const a = rnd() * 6.283;
    const r = Math.sqrt(rnd()) * 0.42;
    const s = fast * (0.45 + 0.75 * rnd());
    return [(-Math.sign(shot.x) * 0.26 + Math.cos(a) * r) * s, (0.92 + 0.16 * rnd()) * s, Math.sin(a) * r * s];
  }

  #paper(n) {
    const rnd = mulberry(77);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const [v, o, s, c] = [[], [], [], []];
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const shot = SHOTS[i % 2];
      v.push(...this.#aim(rnd, shot, 16), shot.t + rnd() * 0.07);
      o.push(shot.x, rnd() * 6.283, rnd() * 6.283, 5 + rnd() * 8);
      const dot = rnd() < 0.28;
      const w = 0.085 + rnd() * 0.05;
      s.push(w, dot ? w : w * (1.3 + rnd() * 0.7), dot ? 1 : 0);
      col.set(COLORS[Math.floor(rnd() * COLORS.length)]);
      c.push(col.r, col.g, col.b);
    }
    const I = (a, k) => new THREE.InstancedBufferAttribute(new Float32Array(a), k);
    g.setAttribute('aV', I(v, 4)).setAttribute('aO', I(o, 4)).setAttribute('aS', I(s, 3)).setAttribute('aC', I(c, 3));
    g.instanceCount = n;
    this.#mesh(g, /* glsl */ `
      attribute vec4 aV, aO; attribute vec3 aS, aC; varying vec3 vC, vN; varying vec3 vQ;
      ${PATH}
      void main() {
        float t = uT - aV.w; float on = step(0.0, t) * smoothstep(${LIFE.toFixed(1)}, ${(LIFE - 0.8).toFixed(1)}, t); t = max(t, 0.0);
        float slow = smoothstep(0.2, 1.2, t);
        vec3 p = vec3(aO.x, 0.75, 0.0) + fly(aV.xyz, 2.5, 1.25 + 0.55 * sin(aO.y * 5.0), t);
        p += vec3(sin(t * 2.3 + aO.y), 0.0, cos(t * 1.9 + aO.z)) * 0.30 * slow; // 左右搖著飄
        // 繞著自己的軸翻
        vec3 ax = normalize(vec3(cos(aO.y), 0.35, sin(aO.y))); float a = aO.z + t * aO.w; float ca = cos(a), sa = sin(a);
        #define TURN(q) ((q) * ca + cross(ax, q) * sa + ax * dot(ax, q) * (1.0 - ca))
        vec3 q = vec3(position.xy * aS.xy * on, 0.0);
        vN = TURN(vec3(0.0, 0.0, 1.0)); vC = aC; vQ = vec3(position.xy, aS.z);
        gl_Position = projectionMatrix * viewMatrix * vec4((modelMatrix * vec4(p + TURN(q), 1.0)).xyz, 1.0);
      }`, 'if (vQ.z > 0.5 && dot(vQ.xy, vQ.xy) > 0.25) discard;');
  }

  /** 彩帶：同一條路徑，尾巴慢一點點走，中間捲成彈簧狀 */
  #ribbon(n) {
    const rnd = mulberry(78);
    const [pos, v, o, c, idx] = [[], [], [], [], []];
    const col = new THREE.Color();
    const SEG = 44;
    for (let i = 0; i < n; i++) {
      const shot = SHOTS[i % 2];
      const go = [...this.#aim(rnd, shot, 17), shot.t + rnd() * 0.05];
      const off = [shot.x, rnd() * 6.283, 0.16 + rnd() * 0.12];
      col.set(COLORS[(i * 3) % COLORS.length]);
      for (let k = 0; k <= SEG; k++)
        for (const e of [-1, 1]) {
          pos.push(k / SEG, e, 0);
          v.push(...go);
          o.push(...off);
          c.push(col.r, col.g, col.b);
          if (k < SEG && e < 0) { const b = pos.length / 3 - 1; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
        }
    }
    const g = new THREE.BufferGeometry();
    const A = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', A(pos, 3)).setAttribute('aV', A(v, 4)).setAttribute('aO', A(o, 3)).setAttribute('aC', A(c, 3)).setIndex(idx);
    this.#mesh(g, /* glsl */ `
      attribute vec4 aV; attribute vec3 aO, aC; varying vec3 vC, vN; varying vec3 vQ;
      ${PATH}
      vec3 at(float l, float t) { return fly(aV.xyz, 2.2, 1.05, max(0.0, t - l * 0.30)); }
      void main() {
        float t = uT - aV.w; float on = step(0.0, t) * smoothstep(${LIFE.toFixed(1)}, ${(LIFE - 0.8).toFixed(1)}, t); t = max(t, 0.0);
        float l = position.x;
        vec3 p = at(l, t); vec3 d = normalize(at(l - 0.05, t) - at(l + 0.05, t) + vec3(0.0, 1e-3, 0.0));
        float hang = smoothstep(0.5, 1.8, t);
        p.y -= l * 1.3 * hang; d = normalize(mix(d, vec3(0.0, 1.0, 0.0), hang)); // 飄下來的時候尾巴垂著
        vec3 s = normalize(cross(d, vec3(0.3, 0.1, 0.95))), b = cross(d, s);
        float a = l * 26.0 + aO.y + t * 2.6; float r = aO.z * smoothstep(0.02, 0.5, t) * (0.5 + 0.5 * l);
        vec3 n = s * cos(a) + b * sin(a);
        p += n * r + vec3(sin(t * 1.7 + aO.y - l * 2.0), 0.0, cos(t * 1.4 + aO.y - l * 2.0)) * 0.28 * hang;
        p += (d * 0.8 + (b * cos(a) - s * sin(a)) * 0.35) * position.y * 0.042 * on;
        vN = n; vC = aC; vQ = vec3(0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4((modelMatrix * vec4(p + vec3(aO.x, 0.75, 0.0), 1.0)).xyz, 1.0);
      }`, '');
  }

  #mesh(g, vertexShader, cut) {
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: this.u,
      vertexShader,
      fragmentShader: /* glsl */ `varying vec3 vC, vN; varying vec3 vQ;
        void main() { ${cut}
          float k = abs(dot(normalize(vN), normalize(vec3(0.35, 0.85, 0.4))));
          gl_FragColor = vec4(vC * (0.52 + 0.62 * k) + pow(k, 14.0) * 0.45, 1.0); // 翻到對著光的那一下會閃
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    m.frustumCulled = false;
    this.group.add(m);
  }

  /** 拉炮本體：斜紋的紙筒，砲口一圈金邊 */
  #tubes() {
    const cone = new THREE.CylinderGeometry(0.30, 0.055, 0.95, 28, 1, true);
    const rim = new THREE.TorusGeometry(0.30, 0.032, 10, 36).rotateX(Math.PI / 2).translate(0, 0.475, 0);
    const skin = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: this.u,
      vertexShader: 'varying vec2 vU; varying vec3 vN; void main() { vU = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vU; varying vec3 vN;
        void main() {
          float s = fract(vU.x * 5.0 + vU.y * 1.4); float w = fwidth(s) + 0.01;
          vec3 c = mix(vec3(0.93, 0.16, 0.24), vec3(1.0, 0.95, 0.86), smoothstep(0.5 - w, 0.5 + w, s) * smoothstep(1.0, 1.0 - w * 2.0, s));
          float k = 0.55 + 0.45 * dot(normalize(gl_FrontFacing ? vN : -vN), normalize(vec3(0.35, 0.85, 0.4)));
          gl_FragColor = vec4(gl_FrontFacing ? c * k : vec3(0.30, 0.18, 0.12) * k, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const gold = new THREE.MeshBasicMaterial({ color: '#ffc94a' });
    this.tubes = SHOTS.map(({ x, t }) => {
      const o = new THREE.Group();
      o.add(new THREE.Mesh(cone, skin), new THREE.Mesh(rim, gold));
      o.userData = { x, t };
      this.group.add(o);
      return o;
    });
  }

  /** yaw：鏡頭從哪個方向看車子。v：車速，彩紙會往後飄 */
  fire(yaw, v) {
    this.group.rotation.y = yaw;
    this.t = 0;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    this.u.uGo.value.set(-(v.x * c - v.z * s), 0, -(v.x * s + v.z * c)).clampLength(0, 3.2);
    this.group.visible = true;
  }

  stop() {
    this.group.visible = false;
  }

  update(dt, at) {
    if (!this.group.visible) return;
    this.t += dt;
    this.u.uT.value = this.t;
    this.group.position.copy(at);
    for (const o of this.tubes) {
      // 彈出來、砰的時候往後縮一下、再收掉
      const { x, t } = o.userData;
      const a = this.t - t;
      const pop = Math.min(1, this.t / 0.14);
      const gone = Math.min(1, Math.max(0, (a - 0.95) / 0.22));
      const kick = a > 0 ? Math.exp(-a * 9) : 0;
      const k = pop * (2 - pop) * (1 - gone * gone);
      o.visible = k > 0.01;
      o.rotation.z = Math.sign(x) * 0.28;
      o.position.set(x + Math.sign(x) * 0.09 * kick, 0.32 - 0.34 * kick, 0);
      o.scale.set(k * (1 + 0.28 * kick), k * (1 - 0.24 * kick), k * (1 + 0.28 * kick));
    }
    if (this.t > LIFE + 0.6) this.stop();
  }
}
