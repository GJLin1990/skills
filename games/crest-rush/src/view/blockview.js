// 障礙的畫面：擋路的大東西、左右橫越的東西（連同地上的路線）、泥巴／水窪／草莓醬。
import * as THREE from 'three';
import { patch } from './ground.js';
import { model, solidMaterial } from './solid.js';
import { SKY_GLSL, U } from './env.js';
import { clamp } from '../sim/world.js';

const LOOK = {
  forest: { solid: ['blkStump', 'blkRock'], cross: 'blkLog', size: 1.36, lift: 1.14, roll: 1.14, path: '#ffe08a', deep: '#4a2a14', shal: '#96673c' },
  city: { solid: ['blkTaiko', 'blkSuika'], cross: 'blkDaruma', size: 1.16, lift: 1.28, roll: 1.1, path: '#ffe6a8', deep: '#6a4629', shal: '#b0824f' },
  tale: { solid: ['blkPudding', 'blkMacaron'], cross: 'blkCandy', size: 1.25, lift: 1.25, roll: 1.25, path: '#ff7fb0', deep: '#d4103f', shal: '#ff4d7c' },
  egypt: { solid: ['blkPot', 'blkPyra'], cross: 'blkYarn', size: 1.3, lift: 1.3, roll: 1.3, path: '#ff6f8e', deep: '#a8702c', shal: '#e0ac5c' },
  snow: { solid: ['blkSnowman', 'blkSled'], cross: 'blkBall', size: 1.1, lift: 1.25, roll: 1.25, path: '#ff9a4a', deep: '#6f88c0', shal: '#dbe8fb' },
  ruins: { solid: ['blkWreck', 'blkSlab'], cross: 'blkTyre', size: 1.3, lift: 1.3, roll: 1.3, path: '#ffd06a', deep: '#241f38', shal: '#5a5478' },
  huadong: { solid: ['blkSugar', 'blkMelon'], cross: 'blkStraw', size: 1.28, lift: 1.18, roll: 1.18, path: '#ffd98a', deep: '#4f3318', shal: '#9a7444' },
};
const BIG = 1.22; // 擋路的東西放大到跟碰撞半徑一樣
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const q1 = new THREE.Quaternion();
const m4 = new THREE.Matrix4();
const VERT = 'varying vec2 vU; varying vec3 vW; void main() { vU = uv * 2.0 - 1.0; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';

export class BlockView {
  constructor(parent, sim, q) {
    const group = (this.group = new THREE.Group());
    parent.add(group);
    this.sim = sim;
    this.q = q;
    const look = (this.look = LOOK[sim.map.id]);
    this.list = sim.solids.map((b) => {
      const id = b.kind === 'cross' ? look.cross : look.solid[b.look];
      const m = new THREE.Mesh(model(id, 1).geo, solidMaterial());
      m.castShadow = m.receiveShadow = true;
      m.position.set(b.x, b.y + (b.kind === 'cross' ? look.lift : -0.04), b.z);
      m.rotation.y = b.yaw + Math.PI; // 臉朝著開過來的車
      group.add(m);
      return { b, m, id, yaw: m.rotation.y };
    });
    this.#ground(group);
    this.#beacons(group);
  }

  #ground(group) {
    const { sim, look } = this;
    const mat = (frag, extra = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...U, ...extra }, vertexShader: VERT, fragmentShader: `varying vec2 vU; varying vec3 vW; uniform sampler2D uNoise; uniform vec3 uHemi;\n${SKY_GLSL}\n${frag}` });
    const add = (g, m, order) => {
      const o = new THREE.Mesh(g, m);
      o.renderOrder = order;
      group.add(o);
    };
    // 腳邊的影子：晚上沒有陽光也看得出東西是貼在地上的
    // 外面再一圈虛線，遠遠就知道這裡有東西
    const foot = mat(
      /* glsl */ `uniform vec3 uA;
      void main() {
        float r = length(vU);
        float an = atan(vU.y, vU.x) / 6.28318 + uTime * 0.02;
        float ring = smoothstep(0.84, 0.86, r) * smoothstep(0.98, 0.96, r) * smoothstep(0.30, 0.27, abs(fract(an * 12.0) - 0.5));
        float d = length(vW - cameraPosition);
        float k = ring * smoothstep(210.0, 120.0, d);
        gl_FragColor = vec4(mix(vec3(0.015, 0.015, 0.04), uA * (0.9 + 0.8 * uNight), k), max(k * 0.95, 0.6 * smoothstep(0.84, 0.45, r)));
      }`,
      { uA: { value: new THREE.Color(look.path) } },
    );
    for (const b of sim.solids) if (b.kind !== 'cross') add(patch(sim, b.s, b.off, b.r * 3.3, b.r * 3.3, { nu: 4, nv: 4, lift: 0.03 }), foot, 2);
    // 橫越的路線：一排會流動的點，兩端有箭頭
    const line = mat(
      /* glsl */ `uniform vec3 uA; uniform float uHalf;
      void main() {
        float x = vU.x * uHalf, y = vU.y * 0.8;
        float dot1 = smoothstep(0.17, 0.12, length(vec2(fract(x / 0.95) - 0.5, y / 0.95)) * 0.95);
        float ed = abs(x) - (uHalf - 1.15);
        float ar = smoothstep(0.05, 0.0, abs(y) - 0.52 * (1.0 - ed / 0.95)) * step(0.0, ed) * step(ed, 0.95);
        float a = max(dot1 * step(ed, -0.1), ar);
        float d = length(vW - cameraPosition);
        gl_FragColor = vec4(uA * (0.85 + 0.7 * uNight), a * 0.85 * smoothstep(170.0, 90.0, d));
      }`,
      { uA: { value: new THREE.Color(look.path) }, uHalf: { value: 1 } },
    );
    for (const b of sim.solids)
      if (b.kind === 'cross') {
        const half = b.amp + b.r + 1.3;
        const m = line.clone();
        m.uniforms = { ...line.uniforms, uHalf: { value: half } };
        add(patch(sim, b.s, 0, half * 2, 1.6, { nu: 10, nv: 2, lift: 0.04 }), m, 3);
      }
    // 泥巴、水窪、草莓醬：邊緣不規則、會反光
    const kind = sim.map.fine ? 'forest' : sim.map.id; // 田水坑和森林的泥巴同一種質感
    const mud = mat(
      /* glsl */ `uniform vec3 uDeep, uShal; uniform vec2 uSize; uniform float uHit;
      void main() {
        vec2 q = vU * uSize;
        float n = texture2D(uNoise, vW.xz * 0.055).r * 0.6 + texture2D(uNoise, vW.xz * 0.17).b * 0.4;
        float r = length(vU * 1.12) + (n - 0.5) * 0.42;
        float a = smoothstep(1.0, 0.94, r);
        if (a < 0.01) discard;
        vec3 toF = vW - cameraPosition; float dist = length(toF); vec3 d = toF / dist;
        float t = uTime * ${kind === 'city' ? '1.0' : '0.18'};
        vec2 w = texture2D(uNoise, vW.xz * ${kind === 'city' ? '0.31' : '0.12'} + t * vec2(0.03, 0.021)).rg + texture2D(uNoise, vW.xz * 0.23 - t * vec2(0.017, 0.029)).rg - 1.0;
        // 邊緣鼓起來一點，像真的有厚度
        float rim = smoothstep(0.78, 0.97, r);
        vec2 dir = normalize(vU + 1e-3);
        float age = uTime - uHit;
        float wave = sin(length(q) * 5.0 - age * 13.0) * exp(-max(age, 0.0) * 2.6) * step(0.0, age);
        vec3 N = normalize(vec3(w.x * ${kind === 'city' ? '0.16' : '0.30'} + dir.x * (rim * 0.45 + wave * 0.12), 1.0, w.y * ${kind === 'city' ? '0.16' : '0.30'} + dir.y * (rim * 0.45 + wave * 0.12)));
        float f = ${kind === 'forest' ? '0.045' : '0.06'} + 0.94 * pow(1.0 - max(dot(N, -d), 0.0), 5.0);
        vec3 lit = uSunCol * 0.17 * max(dot(N, uSun), 0.25) + uHemi * 0.6;
        vec3 col = mix(uShal, uDeep, smoothstep(0.98, 0.55, r + (n - 0.5) * 0.3)) * lit${kind === 'city' ? ' * (1.0 + 0.7 * uNight)' : ''};
        vec3 R = reflect(d, N); R.y = abs(R.y);
        ${kind === 'city'
    ? `// 霓虹倒影：一條一條拉長的光
        // 真的倒影永遠朝著看的人拉長，所以用視線的方位當橫軸
        vec2 vd = normalize(vW.xz - cameraPosition.xz + 1e-3);
        float ax = dot(vW.xz, vec2(-vd.y, vd.x)) * 0.16 + w.x * 0.16;
        float hue = 0.5 + 0.5 * sin(ax * 2.3);
        vec3 neon = mix(vec3(1.0, 0.16, 0.52), vec3(0.08, 0.72, 1.0), hue);
        float streak = pow(0.5 + 0.5 * sin(ax * 9.0 + sin(ax * 3.7) * 2.0), 3.0);
        col += neon * uNight * (0.05 + 0.30 * streak) * (1.0 - rim * 0.6);`
    : ''}
        col = mix(col, skyBase(R), min(f, ${{ forest: '0.07', city: '0.55', tale: '0.14' }[kind]}));
        col += uSunCol * pow(max(dot(R, uSun), 0.0), ${kind === 'forest' ? '140.0' : '260.0'}) * ${kind === 'tale' ? '0.9' : '0.5'};
        col += lit * rim * (1.0 - smoothstep(0.95, 1.0, r)) * ${kind === 'tale' ? 'vec3(0.9, 0.35, 0.45)' : kind === 'forest' ? 'vec3(0.30, 0.20, 0.12)' : 'vec3(0.25)'};
        ${kind === 'city' ? 'col += vec3(0.30, 0.85, 1.0) * uNight * 0.55 * smoothstep(0.86, 0.93, r) * smoothstep(1.0, 0.95, r);' : ''}
        gl_FragColor = vec4(aerial(col, d, dist), a * ${kind === 'city' ? '0.88' : '0.97'});
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
      { uDeep: { value: new THREE.Color(look.deep) }, uShal: { value: new THREE.Color(look.shal) } },
    );
    this.muds = sim.muds.map((b) => {
      const m = mud.clone();
      m.uniforms = { ...mud.uniforms, uSize: { value: new THREE.Vector2(b.w, b.l) }, uHit: { value: -99 } };
      add(patch(sim, b.s, b.off, b.w * 2.3, b.l * 2.3, { nu: 10, nv: 10, lift: 0.045 }), m, 2);
      return { b, m };
    });
  }

  /** 晚上：每個障礙頂上一團會閃的警示光 */
  #beacons(group) {
    const { solids } = this.sim;
    const n = solids.length;
    this.beacon = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...U, uA: { value: new THREE.Color('#ffb03a') } },
        vertexShader: 'varying vec2 vU; varying float vF; uniform float uTime, uNight; void main() { vU = uv * 2.0 - 1.0; vec4 q = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0); float w = 0.5 + 0.5 * sin(uTime * 5.0 + instanceMatrix[3].x); vF = uNight * (0.35 + 0.65 * w * w) * smoothstep(230.0, 120.0, -q.z) * smoothstep(3.0, 12.0, -q.z); q.xy += position.xy * (2.6 + 0.022 * -q.z); gl_Position = projectionMatrix * q; }',
        fragmentShader: 'varying vec2 vU; varying float vF; uniform vec3 uA; void main() { float r = length(vU); float k = pow(max(1.0 - r, 0.0), 2.6) + 0.8 * smoothstep(0.16, 0.05, r); gl_FragColor = vec4(uA * k * vF * 1.3, 1.0); }',
      }),
      n,
    );
    this.beacon.frustumCulled = false;
    this.beacon.renderOrder = 7;
    group.add(this.beacon);
  }

  /** 這一場的障礙換位置了，舊的整組收掉 */
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (!o.isMesh) return;
      if (o.isInstancedMesh) o.dispose();
      if (!o.geometry.userData.shared) o.geometry.dispose();
      if (o.material !== solidMaterial()) o.material.dispose();
    });
  }

  /** 有車壓過水窪：盪出一圈波紋 */
  splash(b) {
    const o = this.muds.find((x) => x.b === b);
    if (o) o.m.uniforms.uHit.value = U.uTime.value;
  }

  update(t, cam) {
    const { sim, look, q } = this;
    this.beacon.visible = U.uNight.value > 0.3;
    if (this.beacon.visible) {
      this.list.forEach(({ b }, i) => this.beacon.setMatrixAt(i, m4.makeTranslation(b.x, b.y + (b.kind === 'cross' ? 2.2 : 1.9), b.z)));
      this.beacon.instanceMatrix.needsUpdate = true;
    }
    for (const o of this.list) {
      const { b, m } = o;
      const d2 = (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2;
      m.visible = d2 < 240 ** 2;
      if (!m.visible) continue;
      m.geometry = model(o.id, q.level && d2 < 26 ** 2 ? 0 : d2 < 70 ** 2 ? 1 : 2).geo;
      // 被撞到：晃兩下
      const a = sim.t - b.t;
      const w = a >= 0 && a < 1.3 ? Math.exp(-a * 4.4) * Math.cos(a * 19) : 0;
      if (b.kind !== 'cross') {
        m.scale.set(BIG * (1 + w * 0.16), BIG * (1 - w * 0.22), BIG * (1 + w * 0.16));
        m.rotation.set(0, o.yaw, w * 0.1);
        continue;
      }
      const v = Math.cos((sim.t / b.T) * Math.PI * 2 + b.ph); // 現在的速度，−1～1
      m.position.set(b.x, b.y + look.lift, b.z);
      m.scale.setScalar(look.size);
      m.quaternion.setFromAxisAngle(Y, o.yaw);
      // 滾過去；機器人則是往前傾
      m.quaternion.multiply(q1.setFromAxisAngle(Z, look.roll ? b.now / look.roll : v * 0.09 + w * 0.12));
      if (!look.roll) m.position.y += Math.abs(Math.sin(t * 9)) * 0.03 * clamp(Math.abs(v) * 2, 0, 1);
    }
  }
}
