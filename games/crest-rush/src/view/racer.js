// 小動物＋主題賽車。車是烘焙好的雕塑（一台一次繪製），輪子、方向盤、螺旋槳會動。
// 座標：根節點是物理車身中心；陸地上輪底在 y = -DROP，水上再低一點，由泳圈浮著。
import * as THREE from 'three';
import { kartMaterial, model, solidMaterial } from './solid.js';
import { Animal, animalMaterials } from './animal.js';
import { canvasTexture } from './kit.js';
import { U, fadeTwin, patchMaterial } from './env.js';
import { clamp, lerp } from '../sim/world.js';

export const DROP = 0.35;
const SINK = 0.44;
let ghostMat;
const v1 = new THREE.Vector3();
const q0 = new THREE.Quaternion();
const AHEAD = new THREE.Vector3(0, 0, 1);

export function racerMaterials(env) {
  animalMaterials(env);
  if (env)
    for (const mat of [solidMaterial(), solidMaterial(true), kartMaterial()]) {
      mat.envMap = env;
      mat.envMapIntensity = 0.75;
      mat.needsUpdate = true;
    }
  ghostMat ??= new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime },
    vertexShader: 'varying vec3 vN, vV; varying float vY; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vY = w.y; vN = normalize(mat3(modelMatrix)*normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vN, vV; varying float vY; uniform float uTime;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6); float s = 0.7 + 0.3 * sin(vY * 26.0 - uTime * 6.0);
      gl_FragColor = vec4(vec3(0.25, 0.85, 1.0) * (0.10 + f * 0.8) * s, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
}
const ringGeos = {};
/** 泳圈：白格換成主色、黑格換成副色，並拉長成車的形狀 */
function ringGeo(ch, [rx, rz]) {
  return (ringGeos[ch.id] ??= (() => {
    const g = model('ring').geo.clone();
    const p = g.attributes.position;
    const c = g.attributes.color.clone();
    const n = g.attributes.normal;
    const [a, b] = ch.ring.map((h) => new THREE.Color(h));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const r = Math.hypot(x, z);
      const k = c.getX(i) > 0.3 ? a : b;
      const s = 0.75 + 0.25 * clamp(c.getX(i) > 0.3 ? c.getX(i) : 1, 0, 1);
      c.setXYZ(i, k.r * s, k.g * s, k.b * s);
      p.setXYZ(i, (x / r) * (rx + (r - 1)), p.getY(i), (z / r) * (rz + (r - 1)));
      void n;
    }
    g.setAttribute('position', p);
    g.setAttribute('color', c);
    return g;
  })());
}

const flameGeo = (() => {
  const g = new THREE.CylinderGeometry(0.075, 0.012, 1, 12, 8, true);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, -0.5);
  return g;
})();

export class RacerView {
  /** 名牌只在比賽中顯示，標題與選角畫面要乾淨 */
  static tags = false;
  static font = 'sans-serif';

  constructor(ch, { ghost = false, water = true, fur = 0, lod = 1, wheelLod = lod } = {}) {
    this.char = ch;
    this.ghost = ghost;
    this.water = water;
    const { meta, geo } = model(ch.id, lod);
    this.meta = meta;
    const M = ghost ? ghostMat : kartMaterial();
    const mesh = (g, m, parent) => {
      const o = new THREE.Mesh(g, m);
      parent.add(o);
      return o;
    };
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.base = -(water ? SINK : DROP);
    // 輪子貼地，車身（含動物）在彈簧上
    this.body = new THREE.Group();
    this.body.rotation.order = 'YXZ';
    this.root.add(this.body);
    this.hull = mesh(geo, M, this.body);
    const W = meta.wheel;
    const wg = model(`${ch.id}.w`, wheelLod).geo;
    this.wheels = [
      [1, 1],
      [-1, 1],
      [1, 0],
      [-1, 0],
    ].map(([s, f]) => {
      const pivot = new THREE.Group();
      const r = f ? W.r : W.rr;
      pivot.position.set(s * W.x, this.base + r, f ? W.zf : W.zr);
      const m = mesh(wg, M, pivot);
      const k = r / wheelR(ch.id);
      m.scale.set(f ? 1 : 1.12, k, k);
      this.root.add(pivot);
      return { pivot, m, f, r, s, y0: this.base + r };
    });
    this.seat = new THREE.Group();
    this.seat.position.set(...meta.seat);
    this.seat.scale.setScalar(ch.size);
    this.body.add(this.seat);
    this.animal = new Animal(ch.id, { fur, lod, material: ghost ? ghostMat : null });
    this.seat.add(this.animal.root);
    this.wheel = new THREE.Group();
    this.wheel.position.set(meta.seat[0], meta.seat[1] + 0.335 * ch.size, meta.seat[2] + 0.335 * ch.size);
    this.wheel.rotation.x = 0.42;
    this.steerMesh = mesh(model('steer', lod ? 2 : 0).geo, M, this.wheel);
    this.lod = this.lod0 = lod;
    this.body.add(this.wheel);
    if (meta.prop) {
      this.prop = mesh(model('prop').geo, M, this.body);
      this.prop.position.set(...meta.prop);
    }
    if (water) {
      this.ring = mesh(ghost ? model('ring').geo : ringGeo(ch, meta.ring), M, this.body);
      if (ghost) this.ring.scale.set(meta.ring[0], 1, meta.ring[1]);
      this.ring.position.set(0, 0.47, -0.02);
    }
    if (!ghost) this.#flames(mesh);
    if (meta.plate && !ghost) {
      const [x, y, z, w, h] = meta.plate;
      const tex = canvasTexture(256, 82, (g, W, H) => {
        g.fillStyle = '#fffaf0';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#5a2c1c';
        g.font = `900 66px ${RacerView.font}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(ch.plate ?? ch.no, W / 2, H / 2 + 4);
      });
      this.plate = mesh(new THREE.PlaneGeometry(w, h), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), { key: 'plate', fade: true, emissive: 'totalEmissiveRadiance += diffuseColor.rgb * uFill * 0.8;' }), this.body);
      this.plate.position.set(x, y, z);
      this.plate.rotation.y = Math.PI;
    }
    // 第一人稱的眼睛：在小動物腦袋後面一點，看得到方向盤、小手和車頭
    this.flame = 0;
    this.roll = 0;
    this.pitch = 0;
    this.vyp = 0;
    this.sus = { x: 0, v: 0 };
    this.spin = 0;
    this.body.position.y = this.base;
  }

  #flames(mesh) {
    this.flameU = { uP: { value: 0 }, uTime: U.uTime, uCol: { value: new THREE.Color('#2be0ff') } };
    this.flameMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: this.flameU,
      vertexShader: `uniform float uP, uTime; varying float vU; varying vec3 vN, vV;
        void main(){ vU = -position.z; vec3 p = position; float w = 1.0 + 0.9 * vU * (1.0 - vU) * 3.0; p.xy *= w * (0.75 + uP * 0.5);
        p.xy += vU * vU * 0.10 * vec2(sin(uTime * 53.0 + vU * 9.0), cos(uTime * 61.0 + vU * 7.0)); p.z *= (0.5 + uP * 1.7) * (0.9 + 0.1 * sin(uTime * 80.0));
        vec4 q = modelMatrix * vec4(p, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - q.xyz); gl_Position = projectionMatrix * viewMatrix * q; }`,
      fragmentShader: `uniform float uP; uniform vec3 uCol; varying float vU; varying vec3 vN, vV;
        void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.3); float a = f * pow(1.0 - vU, 1.25) * uP;
        vec3 c = mix(uCol * 1.6, vec3(1.0, 0.98, 0.9) * 3.2, pow(1.0 - vU, 3.0)); gl_FragColor = vec4(c * a * 1.7, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    const [x, y, z] = this.meta.exhaust;
    this.flames = [-1, 1].map((s) => {
      const m = mesh(flameGeo, this.flameMat, this.body);
      m.position.set(s * x, y, z);
      m.renderOrder = 7;
      m.visible = false;
      return m;
    });
  }

  addTag(font) {
    const ch = this.char;
    const tex = canvasTexture(256, 72, (g, w, h) => {
      g.fillStyle = 'rgba(255,255,255,.94)';
      g.beginPath();
      g.roundRect(8, 6, w - 16, h - 20, 26);
      g.fill();
      g.fillStyle = ch.color;
      g.beginPath();
      g.arc(38, h / 2 - 4, 15, 0, 7);
      g.fill();
      g.fillStyle = '#2b2320';
      g.font = `900 36px ${font}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(ch.name, w / 2 + 16, h / 2 - 3, w - 90);
    });
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, sizeAttenuation: true }));
    this.tag.scale.set(1.9, 0.53, 1);
    this.tag.position.set(0, 2.0, 0);
    this.tag.renderOrder = 9;
    this.root.add(this.tag);
  }

  /** 對手離遠了就換更簡單的車殼、少畫幾層毛 */
  setLod(l) {
    if (l === this.lod) return;
    this.lod = l;
    const id = this.char.id;
    this.hull.geometry = model(id, l).geo;
    for (const w of this.wheels) w.m.geometry = model(`${id}.w`, l < 2 ? 1 : 2).geo;
    if (this.animal.fur) this.animal.fur.visible = l < 2;
  }

  /** 整台車的濃度（1 完整、0 看不見）與微光。平常用共用的材質，需要的時候才換成自己那一份 */
  setFade(k, lift = 0) {
    const on = k < 0.995 || lift > 0.004;
    if (on !== !!this.soft) {
      this.soft = on;
      this.twins ??= new Map();
      this.fadeU ??= { value: new THREE.Vector2(1, 0) };
      this.root.traverse((o) => {
        if (!o.isMesh) return;
        if (!on) return void (o.userData.solid && (o.material = o.userData.solid));
        const m = (o.userData.solid = o.material);
        if (!m.userData.fade) return;
        if (!this.twins.has(m)) this.twins.set(m, fadeTwin(m, this.fadeU));
        const w = (o.material = this.twins.get(m));
        w.envMap = m.envMap; // 換時段會換環境光
        w.envMapIntensity = m.envMapIntensity;
      });
    }
    if (on) this.fadeU.value.set(k, lift);
  }

  setPose(p, q) {
    this.root.position.copy(p);
    this.root.quaternion.copy(q);
  }

  /** ski 為模擬物件；alpha 為固定步長的插值比例 */
  update(ski, alpha, dt, t) {
    const r = this.root;
    if (ski.gone) return void (r.visible = false);
    r.position.set(lerp(ski.pp.x, ski.p.x, alpha), lerp(ski.pp.y, ski.p.y, alpha), lerp(ski.pp.z, ski.p.z, alpha));
    r.quaternion.copy(ski.pq).slerp(q0.copy(ski.q), alpha);
    // 道具賽：變大、打轉、被飛碟吸在半空搖晃
    const big = ski.big > 0.25 ? 2.05 : 1;
    this.grow = (this.grow ?? 1) + (big - (this.grow ?? 1)) * (1 - Math.exp(-dt * 9));
    const wob = Math.abs(big - this.grow) > 0.02 ? 1 + Math.sin(t * 38) * 0.05 : 1;
    r.scale.setScalar(this.grow * wob);
    r.position.y += -this.base * (this.grow - 1);
    const out = ski.out > 0 ? ski.out / ski.outT : 0;
    // 凍在冰塊裡：前 0.2 秒嚇一跳，接著整台定格，連耳朵和輪子都不動。快裂開的時候跟冰塊一起抖
    const cold = ski.out > 0 && ski.outKind === 'snow';
    if (cold && ski.out < 0.9) r.quaternion.multiply(q0.setFromAxisAngle(AHEAD, Math.sin(t * 55) * 0.02 * (1 - ski.out / 0.9)));
    this.whirl = out && ski.outKind === 'spin' ? Math.PI * 4 * (1 - (1 - out) ** 0.6) : 0;
    this.tumble = out && ski.outKind === 'tumble' ? 1 - (1 - Math.min(1, (1 - out) * 1.35)) ** 1.8 : 0;
    this.sway = out && ski.outKind === 'bubble' ? Math.sin(t * 5) * 0.22 * Math.min(1, out * 4) : 0;
    if (cold && this.flames) for (const f of this.flames) f.visible = false;
    if (!cold || ski.outT - ski.out < 0.2) this.animate(
      { steer: ski.steer, drift: ski.drift, speed: ski.speed, fspeed: ski.fspeed, nitro: ski.nitroOn ? 1 : ski.mini > 0 ? 0.6 : 0, air: ski.airborne, vy: ski.v.y, dizzy: ski.dizzy > 0 || (ski.out > 0 && ski.outKind === 'spin'), stun: Math.max(ski.stun, out ? 1 : 0), finished: ski.finished, squash: ski.squash ?? 0, gaze: this.gaze },
      dt,
      t,
    );
    if (this.tag) {
      const d = this.spot ? 7 : v1.copy(r.position).sub(this.camPos ?? r.position).length();
      this.tag.material.opacity = (RacerView.tags ? 1 : 0) * clamp((d - 9) / 5, 0, 1) * clamp((140 - d) / 30, 0, 1);
      this.tag.visible = this.tag.material.opacity > 0.02;
      if (this.lod0) this.setLod(d > (this.lod > 1 ? 24 : 27) ? 2 : 1);
      const k = clamp(d / 26, 0.62, 2.1);
      this.tag.scale.set(1.7 * k, 0.48 * k, 1);
    }
    // 重置後的無敵時間：整台柔柔地亮著，不要一明一滅
    this.lift = ski.ghost > 0 ? (0.07 + 0.05 * Math.sin(t * 7)) * Math.min(1, ski.ghost * 3) : 0;
    r.visible = true;
  }

  animate(s, dt, t) {
    const k = (r) => 1 - Math.exp(-dt * r);
    const sp = clamp(s.speed / 34, 0, 1.3);
    // 上下加速度 → 懸吊與毛茸茸的晃動
    const ay = dt > 0 ? clamp((s.vy - this.vyp) / Math.max(dt, 1 / 120), -60, 60) : 0;
    this.vyp = s.vy;
    const S = this.sus;
    const n = Math.max(1, Math.ceil(dt / 0.012));
    for (let i = 0; i < n; i++) {
      const h = dt / n;
      S.v += (-S.x * 240 - S.v * 17 - ay * 0.9) * h;
      S.x = clamp(S.x + S.v * h, -0.13, 0.13);
    }
    const w = this.water ? 0.4 : 1;
    const buzz = this.water ? 0 : Math.sin(t * 47) * 0.004 * (0.4 + sp);
    this.roll = lerp(this.roll, (-s.steer * 0.055 * sp - s.drift * 0.05) * w, k(9));
    this.pitch = lerp(this.pitch, (s.nitro > 0.5 ? -0.055 : 0) * w, k(6));
    this.body.position.y = this.base + S.x * w + buzz;
    this.body.rotation.set(this.pitch - S.v * 0.012 * w + (this.sway ?? 0) * 0.6, this.whirl ?? 0, this.roll + (this.sway ?? 0));
    // 摔車：繞著車身中間翻兩圈，再彈一下站好
    const T = this.tumble ?? 0;
    this.body.position.x = T ? Math.sin(T * Math.PI * 4) * 0.62 : 0;
    if (T) {
      this.body.rotation.z += T * Math.PI * 4;
      this.body.position.y += 0.62 * (1 - Math.cos(T * Math.PI * 4)) + 0.25 * Math.sin(Math.min(1, T * 1.02) * Math.PI);
    }
    this.spin += ((s.fspeed ?? s.speed) * dt) % 100;
    for (const q of this.wheels) {
      q.m.rotation.x = this.spin / q.r;
      if (q.f) q.pivot.rotation.y = lerp(q.pivot.rotation.y, -(s.steer * 0.42 - s.drift * 0.3), k(14));
      q.pivot.position.y = q.y0 - (s.air && !this.water ? 0.09 : 0) * (q.pivot.drop = lerp(q.pivot.drop ?? 0, 1, k(10)));
    }
    this.steerMesh.rotation.z = lerp(this.steerMesh.rotation.z, s.steer * 0.62, k(16));
    if (this.prop) this.prop.rotation.z += dt * (5 + sp * 34 + s.nitro * 20);
    this.animal.animate({ steer: s.steer, drift: s.drift, speed: sp, nitro: s.nitro, air: s.air, vy: s.vy, ay, stun: s.stun, finished: s.finished, gaze: s.gaze, idle: s.idle, stand: s.stand, dizzy: s.dizzy }, dt, t);
    if (this.flames) {
      this.flame = lerp(this.flame, s.nitro, k(16));
      const on = this.flame > 0.03;
      this.flameU.uP.value = this.flame;
      this.flameU.uCol.value.set(s.nitro === 0.6 ? '#ffab2e' : '#2be0ff');
      for (const f of this.flames) f.visible = on;
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.animal.dispose();
    this.flameMat?.dispose();
    for (const m of this.twins?.values() ?? []) m.dispose();
    if (this.plate) {
      this.plate.material.map.dispose();
      this.plate.material.dispose();
      this.plate.geometry.dispose();
    }
    for (const p of this.paws ?? []) p.traverse((o) => (o.geometry?.dispose(), o.material?.dispose()));
    if (this.tag) {
      this.tag.material.map.dispose();
      this.tag.material.dispose();
    }
  }
}
const R0 = { shiba: 0.31, sparrow: 0.27, elephant: 0.31, cavy: 0.3, bear: 0.43, cat: 0.29 };
const wheelR = (id) => R0[id];
