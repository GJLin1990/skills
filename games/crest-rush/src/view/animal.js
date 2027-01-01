// 小動物：一整塊蒙皮身體、一層層的絨毛、畫上去的表情，耳朵和尾巴用彈簧跟著晃。
// 毛層的做法參考 zokko-cat-3d（MIT）：身體沿法線往外疊很多層，每層只留下毛的斷面。
import * as THREE from 'three';
import bin from '../assets/animals.bin?inline';
import { unpack, geometry } from './models.js';
import { faceTexture, FACE } from './face.js';
import { patchMaterial } from './env.js';
import { clamp, lerp } from '../sim/world.js';

const BONES = ['body', 'head', 'earL', 'earR', 'armL', 'armR', 'tail', 'legL', 'legR', 'trunk'];
let models;
const cache = new Map();

const STRAND = /* glsl */ `
  vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`;

let bodyMat;
let shellMats = {};
let faceMats = [];
const makeHide = () =>
  patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.45 }), {
    key: 'hide',
    fade: true,
    vertPars: 'attribute float fur; varying float vFur; varying vec3 vRest;',
    begin: 'vFur = fur; vRest = position;',
    fragPars: `varying float vFur; varying vec3 vRest;${STRAND}`,
    color: /* glsl */ `
      vec3 hv = hash33(floor(vRest * vec3(130.0, 62.0, 130.0)));
      diffuseColor.rgb *= 1.0 + (hv.x - 0.5) * 0.16 * vFur;`,
    rough: 'roughnessFactor = mix(0.42, 0.95, smoothstep(0.0, 0.2, vFur));',
    emissive: /* glsl */ `
      { // 絨毛邊緣的透光感
        float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += (diffuseColor.rgb * 0.7 + 0.08) * uMid * rim * (0.35 + 0.65 * vFur) + diffuseColor.rgb * uFill * 0.55;
      }`,
  });
export function animalMaterials(env) {
  bodyMat ??= makeHide();
  if (env) {
    bodyMat.envMap = env;
    bodyMat.envMapIntensity = 0.45;
    bodyMat.needsUpdate = true;
    for (const m of [...Object.values(shellMats), ...Object.values(cloth), ...faceMats]) {
      m.envMap = env;
      m.envMapIntensity = 0.45;
      m.needsUpdate = true;
    }
  }
  return bodyMat;
}
function shellMat(layers, len) {
  const k = `${layers}:${len}`;
  return (shellMats[k] ??= Object.assign(
    patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMap: bodyMat.envMap, envMapIntensity: 0.45 }), {
      key: `fur${layers}`,
      fade: true,
      uniforms: { uLen: { value: len } },
      vertPars: `attribute float fur; varying float vH, vFur; varying vec3 vRest; uniform float uLen;`,
      begin: /* glsl */ `
        vH = (float(gl_InstanceID) + 1.0) / ${layers.toFixed(1)};
        vFur = fur; vRest = position;
        // 往下、往後順毛
        vec3 comb = vec3(0.0, -0.75, -0.42);
        comb -= normal * dot(comb, normal);
        transformed += (normal * vH + comb * vH * vH * 0.85) * uLen * fur;`,
      fragPars: `varying float vH, vFur; varying vec3 vRest;${STRAND}`,
      color: /* glsl */ `
        vec3 cell = vRest * 118.0;
        vec3 hv = hash33(floor(cell));
        float tall = 0.4 + 0.6 * hv.z;
        float u = vH / tall;
        float rad = length(fract(cell) - 0.5 - (hv - 0.5) * 0.35);
        if (vFur < 0.06 || u > 1.0 || rad > 0.7 * (1.0 - u * u * 0.72)) discard;
        diffuseColor.rgb *= mix(0.6, 1.16, vH) * (0.93 + 0.14 * hv.x);`,
      emissive: /* glsl */ `
        {
          float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.4);
          totalEmissiveRadiance += (diffuseColor.rgb * 0.6 + 0.05) * uMid * rim * vH * 0.6 + diffuseColor.rgb * uFill * 0.55;
        }`,
    }),
    {},
  ));
}

function assets(id) {
  models ??= unpack(bin);
  if (!cache.has(id)) {
    const near = geometry(models[`${id}.0`]);
    const far = geometry(models[`${id}.1`]);
    const f = models[`${id}.face`];
    const face = geometry(f);
    const head = f.pivots.head;
    face.translate(-head[0], -head[1], -head[2]);
    const [x0, x1, y0, y1] = f.box;
    const E = f.eyes;
    const tex = faceTexture(id, f);
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, envMap: bodyMat.envMap, envMapIntensity: 0.6 }), {
      key: 'face',
      fade: true,
      uniforms: { uEye: { value: new THREE.Vector4((E.x - x0) / (x1 - x0), (E.y - y0) / (y1 - y0), (E.rx * 1.02) / (x1 - x0), (E.ry * 1.02) / (y1 - y0)) } },
      vertPars: 'attribute vec2 auv; varying vec2 vAuv;',
      begin: 'vAuv = auv;',
      fragPars: 'varying vec2 vAuv; uniform vec4 uEye;',
      // 眼珠是濕亮的，其餘是霧面
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * uFill * 0.55;',
      rough: `{ vec2 q = (vec2(abs(vAuv.x - 0.5) + 0.5, vAuv.y) - uEye.xy) / uEye.zw; roughnessFactor = mix(0.08, 0.85, smoothstep(0.9, 1.0, length(q))); }`,
    });
    faceMats.push(mat);
    cache.set(id, { near, far, face, mat, meta: f, shells: {} });
  }
  return cache.get(id);
}

/** 表情切換是平移貼圖，每隻要有自己的 uv */
function faceGeo(a) {
  const g = a.face.clone();
  g.setAttribute('auv', a.face.attributes.uv);
  g.setAttribute('uv', a.face.attributes.uv.clone());
  return g;
}

class Spring {
  constructor(k = 90, c = 9) {
    Object.assign(this, { k, c, x: 0, v: 0 });
  }
  step(to, dt) {
    const n = Math.max(1, Math.ceil(dt / 0.012));
    for (let i = 0; i < n; i++) {
      const h = dt / n;
      this.v += ((to - this.x) * this.k - this.v * this.c) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

export class Animal {
  /** fur：毛的層數（0 = 不畫毛層）；lod：0 近、1 遠 */
  constructor(id, { fur = 0, lod = 0, material } = {}) {
    this.id = id;
    const a = (this.a = assets(id));
    const P = a.meta.pivots;
    this.root = new THREE.Group();
    this.bones = Object.fromEntries(BONES.map((n) => [n, Object.assign(new THREE.Bone(), { name: n })]));
    const B = this.bones;
    B.head.position.set(...P.head);
    for (const s of [1, -1]) {
      const E = s > 0 ? B.earL : B.earR;
      E.position.set(P.ear[0] * s - P.head[0], P.ear[1] - P.head[1], P.ear[2] - P.head[2]);
      const A = s > 0 ? B.armL : B.armR;
      A.position.set(P.arm[0] * s, P.arm[1], P.arm[2]);
      const L = s > 0 ? B.legL : B.legR;
      L.position.set(P.leg[0] * s, P.leg[1], P.leg[2]);
      B.head.add(E);
      B.body.add(A, L);
    }
    B.tail.position.set(...P.tail);
    if (P.trunk) B.trunk.position.set(P.trunk[0] - P.head[0], P.trunk[1] - P.head[1], P.trunk[2] - P.head[2]);
    B.head.add(B.trunk);
    B.body.add(B.head, B.tail);
    for (const b of Object.values(B)) b.rotation.order = 'YXZ';
    this.root.add(B.body);
    this.root.updateMatrixWorld(true);
    this.skel = new THREE.Skeleton(BONES.map((n) => B[n]));
    this.mesh = new THREE.SkinnedMesh(lod ? a.far : a.near, material ?? bodyMat);
    this.mesh.bind(this.skel, new THREE.Matrix4());
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.root.add(this.mesh);
    if (!material) {
      this.faceGeo = faceGeo(a);
      this.face = new THREE.Mesh(this.faceGeo, a.mat);
      this.face.renderOrder = 2;
      B.head.add(this.face);
      if (id === 'cat') B.head.add(whiskers(P.head));
      this.ribbons = dress(id, B, P.head);
    }
    if (fur && a.meta.furLen && !material) {
      const g = (a.shells[fur] ??= (() => {
        const i = new THREE.InstancedBufferGeometry();
        i.setIndex(a.far.index);
        for (const [k, v] of Object.entries(a.far.attributes)) i.setAttribute(k, v);
        i.instanceCount = fur;
        return i;
      })());
      this.fur = new THREE.SkinnedMesh(g, shellMat(fur, a.meta.furLen));
      this.fur.bind(this.skel, new THREE.Matrix4());
      this.fur.frustumCulled = false;
      this.fur.renderOrder = 1;
      this.root.add(this.fur);
    }
    this.ears = [0, 1].map(() => ({ a: new Spring(120, 8), b: new Spring(90, 7) }));
    this.tailS = { a: new Spring(60, 6), b: new Spring(60, 6) };
    this.sq = new Spring(150, 11);
    this.mood = -1;
    this.moodT = 0;
    this.blinkT = 1 + Math.random() * 3;
    this.seed = Math.random() * 100;
    this.look = 0;
    this.lean = 0;
    this.nod = 0;
    this.set(0);
  }

  set(f) {
    if (f === this.mood || !this.faceGeo) return;
    this.mood = f;
    const s = this.a.face.attributes.uv;
    const d = this.faceGeo.attributes.uv;
    const cx = f % 3;
    const cy = 1 - Math.floor(f / 3);
    for (let i = 0; i < s.count; i++) d.setXY(i, (s.getX(i) + cx) / 3, (s.getY(i) + cy) / 2);
    d.needsUpdate = true;
  }

  /** 短暫的表情，例如被撞到 */
  emote(name, sec = 0.8) {
    this.hold = FACE[name];
    this.moodT = sec;
  }

  /**
   * s：steer（右正）、drift、speed（0～1.3）、nitro、air、vy、ay（上下加速度）、stun、finished、idle、stand（0 坐 ～ 1 站）
   */
  animate(s, dt, t) {
    const B = this.bones;
    const k = (r) => 1 - Math.exp(-dt * r);
    const sp = clamp(s.speed, 0, 1.3);
    const T = t + this.seed;
    // 表情
    this.moodT -= dt;
    this.blinkT -= dt;
    if (this.blinkT < -0.13) this.blinkT = 1.6 + Math.random() * 3.4;
    const base = s.finished ? FACE.happy : s.dizzy || s.stun > 0.35 ? FACE.hurt : s.air ? FACE.wow : s.nitro > 0.5 || s.drift ? FACE.focus : this.blinkT < 0 ? FACE.blink : FACE.open;
    this.set(this.moodT > 0 ? this.hold : base);
    // 上下震動 → 整隻壓扁、拉長
    const q = clamp(this.sq.step(clamp(-(s.ay ?? 0) * 0.0065 - (s.air ? -0.05 : 0), -0.16, 0.16), dt), -0.2, 0.2);
    const br = Math.sin(T * 2.4) * 0.008;
    this.root.scale.set(1 - q * 0.5, 1 + q + br, 1 - q * 0.5);
    this.look = lerp(this.look, -s.steer * 0.42 - s.drift * 0.32 + (s.gaze ?? 0), k(8));
    this.lean = lerp(this.lean, (s.steer * 0.16 + s.drift * 0.14) * Math.min(1, sp * 1.5 + 0.15), k(7));
    this.nod = lerp(this.nod, s.nitro > 0.5 ? 0.2 : s.air ? -0.16 : 0.05 * sp, k(8));
    const woozy = (this.woozy = lerp(this.woozy ?? 0, s.dizzy ? 1 : 0, k(5))); // 頭暈：頭慢慢畫圈
    const cheer = (this.cheer = lerp(this.cheer ?? 0, s.finished ? 1 : 0, k(4)));
    const hop = cheer * Math.abs(Math.sin(T * 7.5)) * 0.05;
    B.body.position.set(-this.lean * 0.12, hop, 0);
    B.body.rotation.set(this.nod * 0.5, this.look * 0.12, this.lean * 0.8);
    B.head.rotation.set(-this.nod * 0.2 + Math.sin(T * 2.4 - 0.6) * 0.016 + s.stun * 0.12 * Math.sin(T * 38) - cheer * 0.12 + woozy * 0.13 * Math.cos(T * 5.5), this.look, this.lean * 0.55 + (s.tilt ?? 0) + s.stun * 0.14 * Math.sin(T * 31) + woozy * 0.2 * Math.sin(T * 5.5) + cheer * Math.sin(T * 7.5) * 0.1);
    // 手跟著方向盤轉
    // 往下的那隻手少轉一點，才不會壓進車身
    const turn = (v) => (v > 0 ? v * 0.3 : v) - 0.05;
    const w = s.steer * 0.34;
    for (const [A, m] of [[B.armL, 1], [B.armR, -1]]) {
      A.rotation.set(turn(w * m), 0, 0);
      if (cheer > 0.01) A.rotation.set(lerp(turn(w * m), -0.55 + Math.sin(T * 15 + m) * 0.3, cheer), m * 1.12 * cheer, 0); // 雙手舉到頭的兩側揮
    }
    // 腿：坐著時偶爾晃腳，站著時轉直踩在地上
    const st = s.stand ?? 0;
    const step = cheer * st;
    for (const [L, m] of [[B.legL, 1], [B.legR, -1]]) {
      const kick = (1 - st) * (0.1 * Math.sin(T * 3 + m) + cheer * 0.35 * Math.sin(T * 15 + m * 1.6));
      L.rotation.set(st * 1.5 + kick, m * 0.12 * (1 - st), 0);
      L.scale.y = 1;
    }
    B.body.position.y += st * (this.a.meta.stand - 0.0) + step * Math.abs(Math.sin(T * 7.5)) * 0.08;
    // 站著時手自然垂在身體兩側，歡呼才舉起來
    if (st > 0) for (const [A, m] of [[B.armL, 1], [B.armR, -1]]) {
      const h = st * (1 - cheer);
      A.rotation.x += h * (0.75 + Math.sin(T * 2.4 + m) * 0.04);
      A.rotation.y += h * m * 0.3;
    }
    // 耳朵：迎風往後壓、顛簸時甩動
    const yawRate = s.steer * sp;
    const wind = sp * (this.id === 'elephant' ? 0.75 : 0.2);
    for (const [i, m] of [1, -1].entries()) {
      const E = i ? B.earR : B.earL;
      const ear = this.ears[i];
      const flutter = Math.sin(T * (16 + i * 2.3) + i) * 0.05 * sp;
      const tw = this.blinkT < 0 && i === 0 && sp < 0.2 ? 0.25 : 0; // 停著時偶爾抖一下耳朵
      const a = clamp(ear.a.step(-wind + clamp((s.ay ?? 0) * 0.012, -0.5, 0.5) + flutter - cheer * 0.1 - s.stun * 0.4, dt), -1.1, 0.6);
      const b = clamp(ear.b.step(-yawRate * 0.22 + m * (s.stun * 0.3 + tw), dt), -0.7, 0.7);
      // 大象的耳朵像兩片帆，往後搧；其他動物是前後壓
      if (this.id === 'elephant') E.rotation.set(0, m * (-a * 0.8 + 0.12 + Math.sin(T * 2.2) * 0.12 * (1 - Math.min(1, sp * 2))), b * 0.4);
      else E.rotation.set(a, 0, b);
    }
    if (this.a.meta.pivots.trunk) B.trunk.rotation.set(-0.12 * sp - cheer * 0.35 + Math.sin(T * 2.1) * 0.06 + clamp((s.ay ?? 0) * 0.006, -0.25, 0.25), this.look * 0.35 + Math.sin(T * 1.3) * 0.07, 0);
    for (const r of this.ribbons ?? []) r.update(sp, -yawRate, dt, T);
    // 尾巴
    const wag = this.id === 'shiba' ? Math.sin(T * (s.finished || s.idle ? 13 : 9)) * (s.finished || s.idle ? 0.34 : 0.16) : this.id === 'cat' ? Math.sin(T * 1.9) * 0.3 : Math.sin(T * 5) * 0.07;
    B.tail.rotation.set(clamp(this.tailS.a.step(sp * 0.12 + clamp((s.ay ?? 0) * 0.01, -0.4, 0.4), dt), -0.6, 0.6), clamp(this.tailS.b.step(yawRate * 0.5, dt), -0.8, 0.8) + wag, 0);
  }

  /** 臉的世界座標（拍大頭照用） */
  face3(out) {
    const E = FACE_AT[this.id] ?? [0, 0.72, 0.2];
    const h = this.a.meta.pivots.head;
    return this.bones.head.localToWorld(out.set(E[0] - h[0], E[1] - h[1], E[2] - h[2]));
  }

  dispose() {
    this.root.removeFromParent();
    this.faceGeo?.dispose();
    this.skel.dispose();
    for (const r of this.ribbons ?? []) r.geo.dispose();
  }
}

const FACE_AT = { elephant: [0, 0.7, 0.2] };
let wMat;
function whiskers(head) {
  wMat ??= new THREE.LineBasicMaterial({ color: '#f7f4ee', transparent: true, opacity: 0.85 });
  const p = [];
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      p.push(s * 0.1, 0.61 - i * 0.022 - head[1], 0.31 - head[2]);
      p.push(s * 0.34, 0.65 - i * 0.05 - head[1], 0.25 - head[2]);
    }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return new THREE.LineSegments(g, wMat);
}

/* -------------------------------------------------------------- 小配件 */
const cloth = {};
const clothMat = (color, rough = 0.85, extra) => (cloth[color + rough] ??= patchMaterial(new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide, envMap: bodyMat.envMap, envMapIntensity: 0.6, ...extra }), { key: 'cloth', fade: true }));
const part = (geo, mat, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p);
  m.rotation.set(...r);
  m.scale.set(...s);
  m.castShadow = true;
  return m;
};
const ring = new THREE.TorusGeometry(1, 0.3, 10, 28);
const ball = new THREE.SphereGeometry(1, 18, 12);
/** 飄帶：根部固定，尾端越遠擺動越大 */
class Ribbon {
  constructor(color, w, len, p, r = 0) {
    this.n = 7;
    this.w = w;
    this.len = len;
    this.p = p;
    this.r = r;
    this.geo = new THREE.PlaneGeometry(1, 1, 1, this.n);
    this.mesh = new THREE.Mesh(this.geo, clothMat(color));
    this.mesh.frustumCulled = false;
    this.mesh.position.set(...p);
    this.drop = 1;
  }
  update(sp, yaw, dt, t) {
    this.drop += ((1 - Math.min(1, sp * 1.6)) - this.drop) * (1 - Math.exp(-dt * 5));
    const a = this.geo.attributes.position;
    let x = 0;
    let y = 0;
    let z = 0;
    const h = this.len / this.n;
    for (let i = 0; i <= this.n; i++) {
      const f = i / this.n;
      const wob = Math.sin(t * 11 - f * 5 + this.r * 4) * 0.55 * f * (1 - this.drop) + Math.sin(t * 2 + this.r) * 0.05;
      const w = this.w * (0.7 + 0.5 * f);
      a.setXYZ(i * 2, x - w, y, z);
      a.setXYZ(i * 2 + 1, x + w, y, z);
      const pitch = lerp(0.12, 1.35, this.drop) + wob * 0.6;
      x += (this.r * 0.35 + yaw * 0.25 * f + wob * 0.35) * h;
      y -= Math.sin(pitch) * h;
      z -= Math.cos(pitch) * h;
    }
    a.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}
/** 傳回飄動的布；圍巾繫在脖子，其餘戴在頭上 */
function dress(id, B, head) {
  const rib = [];
  const H = (m) => (m.position.sub(HP), B.head.add(m));
  const HP = new THREE.Vector3(...head);
  const scarf = (color, y, rx, rz, th = 0.2) => {
    B.body.add(part(ring, clothMat(color), [0, y, -0.005], [Math.PI / 2, 0, 0], [rx, rz, th]));
    B.body.add(part(ball, clothMat(color), [0.04, y - 0.01, -rz - 0.03], [0, 0, 0], [0.05, 0.042, 0.04]));
    for (const s of [-1, 1]) {
      const r = new Ribbon(color, 0.034, 0.36, [0.04 + s * 0.02, y - 0.02, -rz - 0.05], s);
      B.body.add(r.mesh);
      rib.push(r);
    }
  };
  if (id === 'shiba') scarf('#2f8f5b', 0.44, 0.2, 0.185, 0.18);
  if (id === 'bear') scarf('#d8383a', 0.46, 0.215, 0.19, 0.2);
  if (id === 'cat') {
    B.body.add(part(ring, clothMat('#e2483f', 0.5), [0, 0.45, 0.01], [Math.PI / 2 + 0.1, 0, 0], [0.165, 0.16, 0.08]));
    B.body.add(part(ball, clothMat('#ffc23a', 0.25, { metalness: 0.6 }), [0, 0.425, 0.2], [0, 0, 0], [0.04, 0.04, 0.04]));
  }
  if (id === 'cavy') {
    // 耳朵邊的小雛菊
    const g = new THREE.Group();
    const w = clothMat('#fffaf0', 0.7);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.add(part(ball, w, [Math.cos(a) * 0.052, Math.sin(a) * 0.052, 0], [0, 0, a], [0.034, 0.02, 0.012]));
    }
    g.add(part(ball, clothMat('#ffc23a', 0.6), [0, 0, 0.012], [0, 0, 0], [0.027, 0.027, 0.018]));
    g.position.set(0.2, 0.885, 0.13);
    g.rotation.set(-0.5, 0.55, 0);
    H(g);
  }
  if (id === 'elephant') {
    // 剛洗完澡，頭上還頂著泡泡
    const g = new THREE.Group();
    const m = clothMat('#ffffff', 0.18);
    for (const [x, y, z, r] of [[0, 0, 0, 0.082], [0.1, -0.02, 0.01, 0.062], [-0.1, -0.022, 0.0, 0.058], [0.045, 0.062, -0.01, 0.052], [-0.05, 0.05, 0.02, 0.046], [0.02, -0.01, 0.085, 0.05], [0.0, 0.1, 0.0, 0.03], [-0.06, -0.02, -0.08, 0.055], [0.07, -0.02, -0.075, 0.05]]) g.add(part(ball, m, [x, y, z], [0, 0, 0], [r, r, r]));
    g.position.set(0, 0.995, 0.03);
    H(g);
  }
  return rib;
}
