// 追人的大怪物：毛茸茸的一大顆，跑在賽道左邊的空地上。平常遠遠跟在後面，到了幾段路會衝上來跟車子並排，
// 轉過頭來揮手，然後自己絆倒。只是畫面和聲音，不會碰到任何人，也不影響速度：每個人看到的怪物追的都是自己。
// 每踩一步地板就震一下：鏡頭輕輕頓一下、車上的小動物彈一下、路邊的小東西跟著跳。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../sim/world.js';
import { U } from './env.js';
import { model, solidMaterial } from './solid.js';

const K = 2.9; // 模型 3.7 公尺高，放大成一棟三層樓
const SIDE = 9.4; // 離路緣多遠
const BEHIND = -30;
/** 衝上來的幾段路：[開始, 結束] */
export const CHASE = [[0.012, 0.074], [0.303, 0.352], [0.543, 0.597], [0.652, 0.712], [0.864, 0.917]];
const ALLEY = [0.738, 0.858]; // 巷子太窄，怪物擠不進去

const v = new THREE.Vector3();
const bell = (x) => Math.max(0, Math.sin(Math.PI * clamp(x, 0, 1)));

export class Monster {
  constructor(parent, sim, q) {
    Object.assign(this, { sim, L: sim.track.length, o: {} });
    const g = (this.group = new THREE.Group());
    const lv = q.level ? 0 : 1;
    const mk = (id, to, x, y, z) => {
      const m = new THREE.Mesh(model(id, lv).geo, solidMaterial());
      m.position.set(x, y, z);
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
      to.add(m);
      return m;
    };
    this.hips = new THREE.Group();
    this.top = new THREE.Group(); // 身體、臉、手：會轉過來看人，腳繼續往前跑
    g.add(this.hips);
    this.hips.add(this.top);
    this.body = mk('monBody', this.top, 0, 0, 0);
    this.eyes = mk('monEyes', this.top, 0, 2.36, 0);
    this.arms = [1, -1].map((e) => mk('monArm', this.top, e * 1.36, 2.12, 0.08));
    this.legs = [1, -1].map((e) => mk('monLeg', this.hips, e * 0.62, 0.9, 0.06));
    g.scale.setScalar(K);
    // 腳下的影子
    this.shade = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uA: { value: 1 } },
        vertexShader: 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vU; uniform float uA; void main() { gl_FragColor = vec4(0.03, 0.02, 0.07, uA * 0.55 * smoothstep(1.0, 0.2, length(vU))); }',
      }),
    );
    this.shade.renderOrder = 2;
    parent.add(g, this.shade);
    this.reset();
  }

  reset() {
    this.rel = BEHIND;
    this.ph = 0;
    this.fell = -1; // 絆倒多久了，-1 = 沒有
    this.turn = 0;
    this.zone = -1;
    this.fresh = true;
  }

  /** who：正在看的那台車。回傳這一幀踩了幾步、多大力（0～1）；事件放在 this.cue */
  update(t, dt, who, cam) {
    this.cue = null;
    let hit = 0;
    if (!who) return (this.group.visible = this.shade.visible = false), 0;
    const { L, sim } = this;
    const s = ((who.s % L) + L) % L;
    const u = s / L;
    if (this.fresh || Math.abs(((s - (this.seen ?? s) + L * 1.5) % L) - L / 2) > 40) Object.assign(this, { rel: BEHIND, fell: -1, zone: -1, fresh: false }); // 剛開始或車子被送回去
    this.seen = s;
    const sp = Math.max(0, who.speed ?? 0);
    const run = smooth(2, 12, sp);
    const z = CHASE.findIndex(([a, b]) => u > a && u < b);
    if (z !== this.zone) {
      if (z >= 0 && this.fell < 0) this.cue = 'roar';
      if (z < 0 && this.zone >= 0 && this.fell < 0) this.#trip(s);
      this.zone = z;
    }
    if (z >= 0 && this.fell < 0) {
      const [a, b] = CHASE[z];
      if (u > lerp(a, b, 0.84)) this.#trip(s);
    }
    let at;
    if (this.fell >= 0) {
      this.fell += dt;
      at = this.tripS + 5.5 * (1 - Math.exp(-this.fell * 3.2)) * clamp(sp / 20, 0.3, 1);
      const gone = ((s - at + L * 1.5) % L) - L / 2;
      this.rel = -gone;
      if (this.fell > 2.2 && gone > 46) Object.assign(this, { fell: -1, rel: BEHIND });
    } else {
      const want = z >= 0 ? 17 + 3 * Math.sin(t * 1.1) : BEHIND;
      this.rel += (want - this.rel) * (1 - Math.exp(-dt * (z >= 0 ? 1.9 : 1.2)));
      at = s + this.rel;
    }
    // 站在哪裡：貼著左邊的地面
    const a = sim.track.at(((at % L) + L) % L, 0, {});
    const off = -(a.w + SIDE);
    sim.track.at(((at % L) + L) % L, off, a);
    const gy = sim.waves.terrain(a.x, a.z);
    // 步伐：快的時候一秒三步
    const rate = this.fell >= 0 ? 0 : run * clamp(sp / 15, 1.5, 2.9) + (1 - run) * 0;
    const was = Math.floor(this.ph);
    this.ph += rate * dt;
    const step = Math.floor(this.ph) !== was;
    const w = this.ph * Math.PI;
    const air = Math.abs(Math.sin(w)) * run;
    const d = v.set(a.x, gy + 5, a.z).distanceTo(cam);
    const near = clamp(1 - (d - 12) / 62, 0, 1);
    if (step) hit = 0.1 + 0.9 * near ** 1.5;

    const { group: g, top, hips, legs, arms, eyes } = this;
    g.position.set(a.x, gy - 0.15, a.z);
    g.rotation.set(0, a.yaw, 0);
    // 轉過來看車子：上半身轉，腳繼續跑
    const face = Math.atan2(cam.x - a.x, cam.z - a.z) - a.yaw;
    const look = this.rel > -8 && this.fell < 0 ? clamp(Math.atan2(Math.sin(face), Math.cos(face)), -2.3, 2.3) * 0.86 : 0;
    this.turn += (look - this.turn) * (1 - Math.exp(-dt * 5));
    const idle = 1 - run;
    const beat = t * 2.1;
    let pitch = 0.1 * run;
    let roll = 0.13 * Math.sin(w) * run + 0.04 * Math.sin(beat) * idle;
    let lift = air * 0.42;
    let wave = 1;
    let kick = 0;
    if (this.fell >= 0) {
      const f = this.fell;
      const down = smooth(0, 0.28, f) * (1 - smooth(1.25, 1.9, f));
      pitch = 1.42 * down - 0.1 * smooth(1.25, 1.9, f);
      roll = 0.12 * Math.sin(f * 9) * smooth(1.6, 2, f) * Math.exp(-(f - 1.6));
      lift = 0.5 * bell(f / 0.3) - 0.32 * smooth(1.25, 1.9, f); // 坐在地上揉頭
      kick = down;
      wave = 1 - down * 0.6;
      if (!this.thump && f > 0.27) (this.thump = true), (hit = 0.25 + 0.75 * near), (this.cue = 'fall');
    }
    hips.position.y = lift;
    hips.rotation.set(pitch, 0, roll);
    top.rotation.y = this.turn;
    const sq = 1 - 0.09 * (1 - air) * run - 0.02 * Math.sin(beat) * idle; // 落地壓扁一點
    top.scale.set(1 + (1 - sq) * 0.6, sq, 1 + (1 - sq) * 0.6);
    legs.forEach((m, i) => m.rotation.set((i ? -1 : 1) * Math.cos(w) * 0.95 * run + kick * (0.5 + 0.5 * Math.sin(t * 17 + i * 3.1)) + (this.fell > 1.5 ? -1.3 * smooth(1.5, 2, this.fell) : 0), 0, 0));
    // 手：舉高高亂揮「別跑～」
    arms.forEach((m, i) => {
      const e = i ? -1 : 1;
      const up = wave * (run * 0.9 + 0.25);
      m.rotation.set(-0.35 * up, 0, e * (0.35 + 2.05 * up + 0.34 * Math.sin(w * 1.0 + i * 1.7) * run + 0.1 * Math.sin(beat + i)));
    });
    const b = (t * 0.27) % 1;
    const lid = this.fell > 0.2 && this.fell < 1.9 ? 0.12 : b < 0.035 ? Math.abs(b / 0.0175 - 1) : 1;
    eyes.scale.set(1, 0.1 + 0.9 * lid, 1);
    const hide = u > ALLEY[0] && u < ALLEY[1] && this.fell < 0;
    g.visible = this.shade.visible = !hide && d < 260;
    this.shade.position.set(a.x, gy + 0.06, a.z);
    this.shade.scale.setScalar(K * (3.6 - 0.9 * air));
    this.shade.material.uniforms.uA.value = 1 - 0.3 * air;
    this.at = a;
    this.ground = gy;
    this.near = near;
    if (hide) hit *= 0.35;
    return hit;
  }

  #trip(s) {
    this.fell = 0;
    this.thump = false;
    this.tripS = s + this.rel;
  }
}

/** 圓圓的大月亮：淡淡的坑洞剛好像一張睡著的臉。永遠在同一個方向，不會越開越近 */
export function moon(dir, r = 62) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6 * r, 2.6 * r),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, uniforms: { uNight: U.uNight, uNoise: U.uNoise },
      vertexShader: 'varying vec2 vU; void main() { vU = (uv * 2.0 - 1.0) * 1.3; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }',
      fragmentShader: /* glsl */ `
        varying vec2 vU; uniform float uNight; uniform sampler2D uNoise;
        float pit(vec2 c, float r) { return smoothstep(r, r * 0.72, length(vU - c)); }
        float arc(vec2 c, float r, float w) { vec2 q = vU - c; return smoothstep(0.034, 0.018, abs(length(q) - r)) * step(q.y, -r * 0.25) * step(abs(q.x), w); }
        void main() {
          float d = length(vU), body = smoothstep(1.0, 0.985, d);
          float n = texture2D(uNoise, vU * 0.16 + 0.3).r;
          vec3 c = mix(vec3(1.0, 0.90, 0.66), vec3(1.0, 0.97, 0.86), 0.5 + 0.5 * vU.y) * (0.90 + 0.18 * n);
          float p = pit(vec2(-0.56, 0.44), 0.17) + pit(vec2(0.48, 0.60), 0.11) + pit(vec2(0.62, -0.42), 0.15) + pit(vec2(-0.30, -0.66), 0.10) + pit(vec2(0.05, 0.74), 0.07);
          c *= 1.0 - 0.17 * min(p, 1.0);
          float f = arc(vec2(-0.30, 0.16), 0.15, 0.13) + arc(vec2(0.30, 0.16), 0.15, 0.13) + arc(vec2(0.0, -0.06), 0.10, 0.09);
          c = mix(c, vec3(0.50, 0.32, 0.30), min(f, 1.0) * 0.9);
          c = mix(c, vec3(1.0, 0.70, 0.62), (pit(vec2(-0.50, 0.0), 0.13) + pit(vec2(0.50, 0.0), 0.13)) * 0.6);
          float halo = smoothstep(1.3, 0.96, d) * (1.0 - body) * 0.30;
          gl_FragColor = vec4(mix(vec3(1.0, 0.88, 0.70), c * 0.80, body), max(body * (0.72 + 0.28 * uNight), halo));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 6;
  const at = dir.clone().multiplyScalar(620);
  m.userData.tick = (cam) => (m.position.copy(cam).add(at), m.lookAt(cam));
  return m;
}
