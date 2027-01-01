// 追人的大怪物：毛茸茸的一大顆，跑在賽道左邊的空地上。平常遠遠跟在後面，到了幾段路就追上來：
// 先是影子從背後蓋過車子，再從旁邊衝出來，轉過頭瞪著你、伸長爪子抓，最後自己絆倒。
// 只是畫面和聲音，不會碰到任何人，也不影響速度：每個人看到的怪物追的都是自己。
// 每踩一步地板就震一下：鏡頭輕輕頓一下、車上的小動物彈一下、路邊的小東西跟著跳。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../sim/world.js';
import { U } from './env.js';
import { model, solidMaterial } from './solid.js';

const K = 2.9; // 模型 3.7 公尺高，放大成一棟三層樓
const SIDE = 8.2; // 離路緣多遠
const BEHIND = -30;
const STALK = 0.36; // 一段路的前面這麼多是影子，之後才現身
/** 衝上來的幾段路：[開始, 結束] */
export const CHASE = [[0.006, 0.078], [0.279, 0.352], [0.527, 0.6], [0.643, 0.716], [0.86, 0.924]];
const ALLEY = [0.738, 0.858]; // 巷子太窄，怪物擠不進去

const v = new THREE.Vector3();
const bell = (x) => Math.max(0, Math.sin(Math.PI * clamp(x, 0, 1)));

export class Monster {
  constructor(parent, sim, q) {
    Object.assign(this, { sim, L: sim.track.length, o: {} });
    const g = (this.group = new THREE.Group());
    const lv = q.level > 1 ? 0 : 1;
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
    parent.add(g, this.shade, (this.cast = this.#cast()));
    this.reset();
  }

  reset() {
    this.rel = BEHIND;
    this.ph = 0;
    this.fell = -1; // 絆倒多久了，-1 = 沒有
    this.turn = 0;
    this.zone = -1;
    this.fresh = true;
    this.dread = 0; // 有多可怕：心跳、畫面邊緣變暗都看它
    this.over = 0; // 影子蓋過來多少
    this.beatT = 0;
  }

  /** who：正在看的那台車。回傳這一幀踩了幾步、多大力（0～1）；事件放在 this.cue */
  update(t, dt, who, cam) {
    this.cue = null;
    this.beat = false;
    let hit = 0;
    if (!who) return (this.group.visible = this.shade.visible = this.cast.visible = false), (this.dread = 0);
    const { L, sim } = this;
    const s = ((who.s % L) + L) % L;
    const u = s / L;
    if (this.fresh || Math.abs(((s - (this.seen ?? s) + L * 1.5) % L) - L / 2) > 40) Object.assign(this, { rel: BEHIND, fell: -1, zone: -1, fresh: false }); // 剛開始或車子被送回去
    this.seen = s;
    const sp = Math.max(0, who.speed ?? 0);
    const run = smooth(2, 12, sp);
    const z = CHASE.findIndex(([a, b]) => u > a && u < b);
    const k = z >= 0 ? (u - CHASE[z][0]) / (CHASE[z][1] - CHASE[z][0]) : 0;
    const out = z >= 0 && k > STALK;
    if (out && !this.out && this.fell < 0) this.cue = 'roar'; // 現身
    this.out = out;
    if (z !== this.zone) {
      if (z < 0 && this.zone >= 0 && this.fell < 0) this.#trip(s);
      this.zone = z;
    }
    if (k > 0.86 && this.fell < 0) this.#trip(s);
    // 影子和心跳
    const fear = this.fell >= 0 || z < 0 ? 0 : out ? 1 : 0.35 + 0.65 * smooth(0, STALK, k);
    this.dread += (fear * run - this.dread) * (1 - Math.exp(-dt * (fear ? 2.2 : 1.1)));
    const over = this.fell < 0 && z >= 0 && k < STALK + 0.1 ? smooth(0.02, STALK, k) : 0;
    this.over += (over - this.over) * (1 - Math.exp(-dt * (over ? 6 : 3)));
    this.#shadow(t, s, cam);
    if ((this.beatT -= dt) < 0 && this.dread > 0.2) {
      this.beat = true;
      this.beatT = lerp(1.0, 0.56, this.dread);
    }
    let at;
    if (this.fell >= 0) {
      this.fell += dt;
      at = this.tripS + 5.5 * (1 - Math.exp(-this.fell * 3.2)) * clamp(sp / 20, 0.3, 1);
      const gone = ((s - at + L * 1.5) % L) - L / 2;
      this.rel = -gone;
      if (this.fell > 2.2 && gone > 46) Object.assign(this, { fell: -1, rel: BEHIND });
    } else {
      const want = out ? 15 + 2.5 * Math.sin(t * 1.3) : z >= 0 ? -15 : BEHIND;
      this.rel += (want - this.rel) * (1 - Math.exp(-dt * (out ? 2.6 : 1.2)));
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
    const near = clamp(1 - (Math.min(d, z >= 0 ? 24 + Math.abs(this.rel) : d) - 12) / 62, 0, 1);
    if (step) hit = 0.1 + 0.9 * near ** 1.5;

    const { group: g, top, hips, legs, arms, eyes } = this;
    g.position.set(a.x, gy - 0.15, a.z);
    g.rotation.set(0, a.yaw, 0);
    // 轉過來看車子：上半身轉，腳繼續跑
    const face = Math.atan2(cam.x - a.x, cam.z - a.z) - a.yaw;
    const look = this.rel > -8 && this.fell < 0 ? clamp(Math.atan2(Math.sin(face), Math.cos(face)) + 0.22, -2.75, 2.75) : 0; // 斜斜地轉過來，兩顆眼睛都對著你
    this.turn += (look - this.turn) * (1 - Math.exp(-dt * 5));
    const back = smooth(1.2, 2.1, Math.abs(this.turn)); // 已經整個轉過來面對後面了
    const idle = 1 - run;
    const beat = t * 2.1;
    let pitch = 0.3 * run * (1 - 0.8 * back); // 駝著背往前撲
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
    g.rotation.y = a.yaw + 0.25 * this.turn; // 整隻也斜一點
    top.rotation.set((this.fell < 0 ? 0.24 : 0) * back, 0.75 * this.turn, 0, 'YXZ'); // 低下頭來盯著你
    const sq = 1 - 0.09 * (1 - air) * run - 0.02 * Math.sin(beat) * idle; // 落地壓扁一點
    top.scale.set(1 + (1 - sq) * 0.6, sq, 1 + (1 - sq) * 0.6);
    legs.forEach((m, i) => m.rotation.set((i ? -1 : 1) * Math.cos(w) * 0.95 * run + kick * (0.5 + 0.5 * Math.sin(t * 17 + i * 3.1)) + (this.fell > 1.5 ? -1.3 * smooth(1.5, 2, this.fell) : 0), 0, 0));
    // 手：外面那隻跟著跑步擺，靠路的那隻高高舉起來，往車子這邊一抓一抓
    const grab = (t * 0.85) % 1;
    const swipe = grab < 0.45 ? smooth(0, 0.45, grab) : 1 - smooth(0.45, 0.62, grab); // 慢慢舉起來，很快地抓下去
    const mad = this.fell < 0 && this.rel > -6 ? run : 0;
    this.mad = (this.mad ?? 0) + (mad - (this.mad ?? 0)) * (1 - Math.exp(-dt * 4));
    arms.forEach((m, i) => {
      const e = i ? -1 : 1;
      const r = this.mad * (i ? 1 - 0.35 * back : back); // 轉過來之後兩隻手都舉起來，靠路的那隻舉得更高
      const free = -0.35 - 0.9 * Math.sin(w + (i ? 0 : Math.PI)) * run;
      const spread = 0.5 + 0.25 * idle + 0.12 * Math.sin(beat + i);
      m.rotation.set(lerp(free, -1.15 - 1.35 * swipe, r) + kick * -1.2, 0, e * lerp(spread, 0.95 + 0.75 * swipe, r) * wave + e * kick * 1.1);
    });
    const b = (t * 0.27) % 1;
    const lid = this.fell > 0.2 && this.fell < 1.9 ? 0.12 : b < 0.02 && !mad ? Math.abs(b / 0.01 - 1) : 1;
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

  /** 從背後蓋過來的影子：一條貼著路面的長布，上面畫著角、身體和舉起來的爪子 */
  #cast() {
    const n = (this.rows = 32);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aR', new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage)); // 左右、前後（公尺）、看不看得見
    g.setIndex(Array.from({ length: n }, (_, i) => [0, 2, 1, 1, 2, 3].map((q) => q + i * 2)).flat());
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, uniforms: { uA: { value: 0 }, uT: { value: 0 } },
        vertexShader: 'attribute vec3 aR; varying vec3 vR; void main() { vR = aR; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec3 vR; uniform float uA, uT;
          float cap(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return length(q - d * h) - mix(r0, r1, h); }
          void main() {
            float f = vR.y + 34.0 * (1.0 - uA); // 從車尾後面往前爬
            vec2 p = vec2(vR.x, 26.0 * (1.0 - 8.0 / max(f + 14.0, 4.0))); // 鏡頭壓得很低：越前面拉得越長，看起來才像一個站著的影子
            vec2 m = vec2(abs(p.x), p.y);
            float sd = sign(p.x), sway = sin(uT * 2.3 + sd * 1.2);
            float d = (length((p - vec2(0.0, 4.0)) / vec2(3.7, 10.6)) - 1.0) * 3.7;
            d = min(d, cap(m, vec2(1.9, 13.0), vec2(2.9, 18.6 - 1.6 * step(0.0, p.x)), 0.75, 0.05));
            vec2 h = vec2(5.5 + 0.4 * sway, 15.6 + 0.5 * sway);
            d = min(d, cap(m, vec2(2.8, 8.6), h, 0.85, 0.8));
            for (float i = -1.5; i < 2.0; i += 1.0) d = min(d, cap(m, h, h + vec2(i * 1.0, 3.6 - abs(i) * 0.7), 0.36, 0.03));
            float soft = 0.14;
            gl_FragColor = vec4(0.020, 0.012, 0.045, smoothstep(soft, -soft, d) * 0.78 * vR.z * smoothstep(0.0, 0.25, uA));
          }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 3;
    m.visible = false;
    return m;
  }

  #shadow(t, s, cam) {
    const { cast: m, rows: n, sim, L, o } = this;
    m.visible = this.over > 0.03;
    if (!m.visible) return;
    m.material.uniforms.uA.value = this.over;
    m.material.uniforms.uT.value = t;
    const [P, R] = [m.geometry.attributes.position, m.geometry.attributes.aR];
    const torn = sim.map.torn ?? [];
    for (let i = 0; i <= n; i++) {
      const f = -12 + (i / n) * 60;
      const at = (((s + f) % L) + L) % L;
      const a = sim.track.at(at, 0, o);
      const w = a.w + 0.6;
      const see = torn.some(([p, q]) => at > p * L - 1.5 && at < q * L + 1.5) ? 0 : smooth(0, 3, i) * smooth(n, n - 6, i);
      for (const e of [0, 1]) {
        const x = (e * 2 - 1) * w;
        sim.track.at(at, x, a);
        P.setXYZ(i * 2 + e, a.x, a.y + 0.05, a.z);
        R.setXYZ(i * 2 + e, x, f, see);
      }
    }
    P.needsUpdate = R.needsUpdate = true;
    void cam;
  }

  #trip(s) {
    this.fell = 0;
    this.thump = false;
    this.tripS = s + this.rel;
  }
}

/** 又大又低的月亮：上面的坑剛好像一張空洞的臉，一直看著你。顏色跟著時段走（紅月亮那一版是紅的） */
export function moon(dir, r = 84) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2 * r, 3.2 * r),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, uniforms: { uNight: U.uNight, uNoise: U.uNoise, uGlow: U.uGlow },
      vertexShader: 'varying vec2 vU; void main() { vU = (uv * 2.0 - 1.0) * 1.6; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }',
      fragmentShader: /* glsl */ `
        varying vec2 vU; uniform float uNight; uniform vec3 uGlow; uniform sampler2D uNoise;
        float pit(vec2 c, vec2 r, float e) { return smoothstep(1.0 + e, 1.0 - e, length((vU - c) / r)); }
        void main() {
          float d = length(vU), body = smoothstep(1.0, 0.985, d);
          float n = texture2D(uNoise, vU * 0.16 + 0.3).r, n2 = texture2D(uNoise, vU * 0.55 + 0.1).b;
          vec3 c = mix(uGlow, vec3(1.0, 0.99, 0.94), 0.35) * (0.62 + 0.62 * n) * (1.0 - 0.28 * d * d);
          float e = 0.20 + 0.25 * (n2 - 0.5);
          float f = pit(vec2(-0.34, 0.18), vec2(0.23, 0.27), e) + pit(vec2(0.36, 0.14), vec2(0.20, 0.24), e) + 0.8 * pit(vec2(0.03, -0.14), vec2(0.07, 0.10), e);
          vec2 q = vU - vec2(0.0, -0.42 - 0.10 * vU.x + 0.16 * vU.x * vU.x); // 歪歪的嘴
          f += smoothstep(0.50, 0.42, abs(q.x)) * smoothstep(0.085, 0.035, abs(q.y)) * (0.45 + 0.55 * step(0.34, abs(fract(q.x * 5.5) - 0.5) + 0.16));
          f += 0.35 * (pit(vec2(-0.62, 0.58), vec2(0.13), e) + pit(vec2(0.66, -0.46), vec2(0.15), e) + pit(vec2(-0.66, -0.40), vec2(0.10), e) + pit(vec2(0.16, 0.74), vec2(0.11), e));
          c *= 1.0 - 0.66 * min(f, 1.0);
          float halo = pow(max(0.0, 1.0 - (d - 0.96) / 0.62), 2.2) * (1.0 - body) * 0.34;
          gl_FragColor = vec4(mix(uGlow, c, body), max(body * (0.70 + 0.30 * uNight), halo));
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
