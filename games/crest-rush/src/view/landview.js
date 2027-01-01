// 陸地世界的畫面：地面、佈景、護欄、拱門，還有會動的東西（補給、彈跳蘑菇、被撞飛的小物、摩天輪、捷運、熱氣球、螢火蟲）。
// 對外介面跟海上的 Scenery 一樣，Stage 不用分兩套。
import * as THREE from 'three';
import { Rails } from './rails.js';
import { road, terrain, water, waters, carver, ramps, pads, decks } from './ground.js';
import { Dresser, DRESS } from './dress.js';
import { hollowTree, underCity, coaster, tunnelLamps } from './setpiece.js';
import { Batteries } from './battery.js';
import { makeFineTexture } from './textures.js';
import { U, patchMaterial } from './env.js';
import { BlockView } from './blockview.js';
import { Buds } from './buds.js';
import { Geyser } from './geyser.js';
import { pacific } from './coast.js';
import { tomb } from './tomb.js';
import { railway } from './railway.js';
import { Monster } from './monster.js';
import { frost } from './ice.js';
import { canvasTexture, mat4 } from './kit.js';
import { CHEER, STREET, fanMaterial, model, openPack, paint, solidMaterial } from './solid.js';
import { clamp, lerp, mulberry, smooth } from '../sim/world.js';

const THEME = {
  forest: { gate: 'gateForest', banner: [15, 2.1, 7.6, -0.75], ink: '#fff3d0', back: '#6b4226', line: '#ffcf5a', toys: ['shroomS', 'acorn', 'stump'], toyK: [1.5, 0.9, 0.7], street: [0.30, 0.20, 0.10, 0.0], label: '森林' },
  city: { gate: 'gateMatsu', gate2: 'gateMat2', banner: [13.4, 1.55, 7.35, -0.4], banner2: [12, 1.3, 6.75, -0.4], ink: '#fff3d0', back: '#b3261a', line: '#ffc843', toys: ['suika', 'yoyo', 'oke'], toyK: [1.25, 1.2, 1.15], street: [0.34, 0.19, 0.09, 0.10], label: '神社' },
  tale: { gate: 'gateTale', banner: [11.5, 1.9, 8.1, -0.9], ink: '#ffffff', back: '#ff6f9f', line: '#fff1a8', toys: ['gumdrop', 'gift', 'gumdrop'], toyK: [1.35, 1.0, 1.35], street: [0.42, 0.28, 0.42, 0.0], label: '童話' },
  huadong: { gate: 'gateFlower', gate2: 'gateBamboo', banner: [13.4, 1.75, 7.5, -0.75], banner2: [10.5, 1.3, 7.95, -0.5], ink: '#fff3d6', back: '#7a4a28', line: '#ffc24a', toys: ['sugarapple', 'hat', 'sheaf'], toyK: [1.25, 1.1, 1.2], street: [0.34, 0.22, 0.12, 0.0], label: '花東' },
  egypt: { gate: 'gateBazaar', gate2: 'gatePylon', banner: [12.6, 1.75, 7.45, -0.32], banner2: [10.5, 1.3, 8.1, -1.22], ink: '#fff3d6', back: '#1c5aa8', line: '#ffc843', toys: ['jar', 'rug', 'pouf'], toyK: [1.3, 1.15, 1.35], street: [0.34, 0.23, 0.12, 0.0], label: '埃及' },
  snow: { gate: 'gateIce', gate2: 'gateSnow', banner: [13.2, 1.8, 7.35, -0.42], banner2: [12.2, 1.35, 8.05, -0.42], ink: '#ffffff', back: '#b8323c', line: '#ffe6a8', toys: ['snowlet', 'potF', 'ballS'], toyK: [1.25, 1.15, 1.3], street: [0.20, 0.17, 0.13, 0.0], label: '雪國' },
  ruins: { gate: 'gateSign', gate2: 'gateBridge', banner: [12.6, 1.75, 7.35, -0.42], banner2: [10.5, 1.15, 8.1, -1.98], ink: '#d9cfb0', back: '#26383a', line: '#8f6a3a', toys: ['canT', 'carton', 'cone'], toyK: [1.5, 1.1, 1.1], street: [0.34, 0.24, 0.14, 0.0], label: '廢墟' },
};
const surf0 = { h: 0, nx: 0, ny: 1, nz: 0, vy: 0 };
const RISE = { acorn: 0.44, stump: 0, shroomS: 0 };
const TOYC = ['#ff8fb0', '#8fd0ff', '#ffd84a', '#a8ecd0', '#c9b8ff'].map((c) => new THREE.Color(c));
const HAPPI = ['#2f5fc0', '#d8382a', '#1f8f7a', '#f0a030', '#7a4fc0'].map((c) => new THREE.Color(c));
const m4 = new THREE.Matrix4();
const v3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const q4 = new THREE.Quaternion();
const q5 = new THREE.Quaternion();
const eu = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

export class LandView {
  constructor(scene, sim, q) {
    // 近看的細紋：花東用得到才做，其他地圖維持原本的樣子
    U.uDet.value = sim.map.fine ? 1 : 0;
    if (sim.map.fine && U.uFine.value.image.width < 2) U.uFine.value = makeFineTexture(q.level);
    openPack(sim.map.id);
    this.sim = sim;
    this.q = q;
    this.scene = scene;
    this.group = new THREE.Group();
    this.theme = THEME[sim.map.id];
    this.cheer = CHEER;
    this.lamps = [];
    STREET.value.set(...this.theme.street);
    const land = sim.waves;
    const ws = waters(sim);
    land.carve = carver(ws, land, sim.map.id);
    const d = new Dresser(sim, ws, q);
    // 拱門先佔位置，樹和房子才不會長在門柱上
    for (const g of sim.gates) for (const s of [-1, 1]) d.zones.push([g.x - g.tz * s * (g.half + 1.6), g.z + g.tx * s * (g.half + 1.6), 3.2]);
    if (!sim.map.pyramid && !sim.map.lake) tunnelLamps(d); // 金字塔裡點的是火把（tomb.js），冰洞靠水晶（snow.js）
    DRESS[sim.map.id](d);
    this.dress = d;
    this.scatter = d.s;
    const add = (...o) => this.group.add(...o);
    this.piece = { forest: hollowTree, city: underCity, tale: coaster, huadong: pacific, egypt: tomb, ruins: railway, snow: frost }[sim.map.id](d);
    add(road(sim, d.lamps), (this.soil = terrain(sim, ws, d.lamps, [6.8, 5, 4.25][q.level])), water(sim, ws), decks(sim), this.piece, pads(sim));
    this.rampGroup = ramps(sim);
    this.#crowd(d.fans);
    add(this.rampGroup, d.s.build(d.facade), ...d.extra);
    if (d.wires.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(d.wires, 3));
      add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: { tale: '#fff3f8', huadong: '#9a7440', egypt: '#6b4a30', ruins: '#3a3348', snow: '#4a4a6a' }[sim.map.id] ?? '#2b2326' })));
    }
    this.rails = new Rails(this.group, sim, q);
    this.#gates();
    this.cans = new Batteries(this.sim.pickups);
    this.group.add(this.cans.mesh, this.cans.halo);
    this.#toys();
    this.#bounce();
    if (sim.buds) this.buds = new (sim.map.id === 'huadong' ? Geyser : Buds)(this.group, sim);
    this.blocks = new BlockView(this.group, sim, q);
    this.lay = sim.lay;
    if (sim.map.id === 'ruins') this.monster = new Monster(this.group, sim, q);
    this.#moving(d);
    this.#motes();
    this.#blobs();
    scene.add(this.group);
  }

  #gates() {
    this.labels = [];
    this.big = [];
    const T = this.theme;
    for (const g of this.sim.gates) {
      const id = (g.index && T.gate2) || T.gate; // 起終點和中途的拱門可以不一樣
      const m = new THREE.Mesh(model(id, 1).geo, solidMaterial());
      this.big.push({ m, id, near: 34, mid: 90 });
      m.position.set(g.x, g.y - 0.15, g.z);
      m.rotation.y = g.yaw;
      m.scale.x = g.half / 13.5;
      m.castShadow = m.receiveShadow = true;
      const [w, h, y, z] = (g.index && T.banner2) || T.banner;
      const tex = canvasTexture(1024, Math.round((1024 * h) / w), () => {});
      const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35 }), { key: 'banner' }));
      b.position.set(0, y, z);
      b.rotation.y = Math.PI;
      b.scale.x = 13.5 / g.half;
      m.add(b);
      this.group.add(m);
      this.labels.push({ tex, index: g.index });
    }
    this.drawBanners();
  }

  drawBanners(font = 'sans-serif') {
    const T = this.theme;
    const names = [this.sim.map.name, '第一分段', '第二分段'];
    for (const { tex, index } of this.labels) {
      const c = tex.image;
      const g = c.getContext('2d');
      const { width: w, height: h } = c;
      g.fillStyle = T.back;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = T.line;
      g.lineWidth = h * 0.05;
      g.strokeRect(h * 0.09, h * 0.09, w - h * 0.18, h - h * 0.18);
      g.fillStyle = T.ink;
      g.font = `900 ${h * 0.6}px ${font}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const s = names[index];
      const gap = Math.min(h * 0.82, (w * 0.6) / s.length);
      [...s].forEach((k, i) => g.fillText(k, w / 2 + (i - (s.length - 1) / 2) * gap, h * 0.53));
      g.fillStyle = T.line;
      for (const x of [0.1, 0.9]) {
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * 6.2832 - 1.5708;
          const r = h * (i % 2 ? 0.11 : 0.25);
          g.lineTo(w * x + Math.cos(a) * r, h * 0.5 + Math.sin(a) * r);
        }
        g.fill();
      }
      tex.needsUpdate = true;
    }
    this.rampGroup.userData.draw(font);
    this.piece.userData.draw?.(font);
    this.dress.signs?.draw(font);
  }

  /** 觀眾也走 Scatter：遠的用簡化版、畫面外不畫 */
  #crowd(list) {
    const ids = ['fanRabbit', 'fanFrog', 'fanChick', 'fanPig'];
    const mat = fanMaterial();
    const old = this.sim.map.id === 'ruins' ? new THREE.Color('#6d7a6c') : null; // 廢墟裡的是被丟下的舊玩偶，灰灰髒髒的
    list.forEach(([x, y, z, yaw, k], i) => this.scatter.add(ids[i % 4], x, y, z, yaw, k * 1.15, old, { mat, tiny: 230 }));
    // 花東的觀眾頭上都戴著花環
    // 神社的觀眾穿法被、綁頭巾
    if (this.sim.map.id === 'city') list.forEach(([x, y, z, yaw, k], i) => this.scatter.add('happi', x, y, z, yaw, k * 1.15, HAPPI[i % HAPPI.length], { mat: fanMaterial(true), tiny: 120 }));
    if (this.sim.map.id === 'huadong') list.forEach(([x, y, z, yaw, k]) => this.scatter.add('crownF', x, y, z, yaw, k * 1.15, null, { mat, tiny: 90 }));
  }

  /** 障礙和路上的小東西重新排過：只換這兩組模型 */
  relay() {
    if (this.lay === this.sim.lay) return false;
    this.lay = this.sim.lay;
    this.blocks.dispose();
    for (const m of this.toyMesh) (m.removeFromParent(), m.dispose());
    this.#toys();
    this.blocks = new BlockView(this.group, this.sim, this.q);
    return true;
  }

  #toys() {
    const T = this.theme;
    this.toyMesh = T.toys.map((id, k) => {
      const list = this.sim.toys.filter((t) => t.kind === k);
      const m = new THREE.InstancedMesh(model(id, 1).geo, solidMaterial(), Math.max(1, list.length));
      m.count = 0;
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.setColorAt(0, TOYC[0]);
      list.forEach((t) => {
        t.view = { k: T.toyK[k], rise: (RISE[id] ?? 0) * T.toyK[k], M: new THREE.Matrix4(), c: TOYC[t.id % TOYC.length] };
        this.#rest(t);
      });
      m.userData.list = list;
      this.group.add(m);
      return m;
    });
    this.flying = [];
    // 腳邊的影子：沒有影子看起來會像飄在半空的道具
    this.dots ??= this.#dots();
    for (const t of this.sim.toys) {
      this.sim.waves.surface(t.x, t.z, 0, surf0, t.s);
      q4.setFromUnitVectors(UP, v3.set(surf0.nx, surf0.ny, surf0.nz));
      const r = 1.5 * t.view.k;
      t.view.S = new THREE.Matrix4().compose(v3.set(t.x, surf0.h + 0.035, t.z), q4, s3.set(r, 1, r));
    }
  }

  #dots() {
    const m = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
        vertexShader: 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vU; void main() { gl_FragColor = vec4(0.015, 0.015, 0.035, 0.62 * smoothstep(1.0, 0.25, length(vU))); }',
      }),
      64,
    );
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 2;
    this.group.add(m);
    return m;
  }

  #rest(t, grow = 1) {
    const { M, k, rise } = t.view;
    M.compose(v3.set(t.x, t.y + rise, t.z), q4.setFromAxisAngle(UP, t.yaw), s3.setScalar(k * grow + 1e-4));
  }

  /** 路邊小物被撞飛 */
  knock(t, v) {
    if (this.flying.some((f) => f.t === t)) return;
    const s = Math.hypot(v.x, v.z);
    const side = Math.sign(t.off) || 1;
    const a = this.sim.track.at(t.s, 0, {});
    this.flying.push({ t, x: t.x, y: t.y + t.view.rise, z: t.z, vx: v.x * 0.9 - a.tz * side * (2 + s * 0.12), vy: 4 + s * 0.13 + Math.random() * 2, vz: v.z * 0.9 + a.tx * side * (2 + s * 0.12), rx: 0, rz: 0, wx: (Math.random() - 0.5) * 16, wz: (Math.random() - 0.5) * 16, life: 0 });
  }

  #bounce() {
    this.shrooms = this.sim.bounce.map((b) => {
      const m = new THREE.Mesh(model('bouncer').geo, solidMaterial());
      m.position.set(b.x, b.y - 0.12, b.z);
      this.group.add(m);
      return m;
    });
  }

  /** 會動的大東西 */
  #moving(d) {
    const g = this.group;
    if (d.wheel) {
      const w = (this.wheel = new THREE.Group());
      w.position.set(d.wheel.x, d.wheel.y + 21.6, d.wheel.z);
      w.rotation.y = d.wheel.yaw;
      this.spin = new THREE.Mesh(model('wheelring').geo, solidMaterial());
      this.cabins = new THREE.InstancedMesh(model('gondola', 2).geo, solidMaterial(), 16);
      for (let i = 0; i < 16; i++) this.cabins.setColorAt(i, TOYC[i % 5]);
      this.cabins.frustumCulled = false;
      w.add(this.spin, this.cabins);
      g.add(w);
    }
    if (d.train) {
      this.train = Array.from({ length: 4 }, () => {
        const m = new THREE.Mesh(model('mrt', 1).geo, solidMaterial());
        m.rotation.y = Math.PI / 2;
        m.position.set(0, d.train.y, d.train.z);
        g.add(m);
        return m;
      });
    }
    if (d.balloons) {
      this.balloons = d.balloons;
      this.balloonMesh = new THREE.InstancedMesh(model(d.balloonId ?? 'balloon', 1).geo, solidMaterial(), d.balloons.length);
      d.balloons.forEach((b, i) => this.balloonMesh.setColorAt(i, b.c));
      this.balloonMesh.frustumCulled = false;
      g.add(this.balloonMesh);
    }
    if (d.clouds) {
      const puff = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(1, this.q.level ? 3 : 2),
        patchMaterial(new THREE.MeshStandardMaterial({ color: '#f6e4ee', roughness: 1 }), {
          key: 'puff',
          vertPars: 'uniform float uTime;',
          begin: '{ float s = instanceMatrix[3].x; transformed *= 1.0 + 0.10 * sin(position.x * 4.0 + s) * sin(position.y * 5.0 + s) * sin(position.z * 4.5); transformed.y *= 0.72; transformed.y += 0.05 * sin(uTime * 0.6 + s); }',
          emissive: 'totalEmissiveRadiance += vec3(0.30, 0.20, 0.34) * (0.42 + 0.35 * uNight);',
        }),
        d.clouds.length * 3,
      );
      d.clouds.forEach(([x, y, z, r], i) => [[0, 0, 0, 1], [0.95, -0.15, 0.3, 0.68], [-0.9, -0.2, -0.25, 0.74]].forEach(([a, b, c, k], j) => puff.setMatrixAt(i * 3 + j, mat4(x + a * r, y + b * r, z + c * r, 0, 0, 0, r * k))));
      puff.computeBoundingSphere();
      g.add(puff);
    }
  }

  /** 空氣裡的小東西：森林的落葉與螢火蟲；童話白天只有慢慢飄的花瓣，晚上多一點柔柔的小光球（一直亮著，不閃） */
  #motes() {
    const id = this.sim.map.id;
    const n = [140, 320, 620][this.q.level];
    const rnd = mulberry(8);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, rnd), 3));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(Array.from({ length: n }, rnd), 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...U, uCam: (this.moteCam = { value: new THREE.Vector3() }), uPx: (this.motePx = { value: 900 }) },
      vertexShader: /* glsl */ `
        attribute float aS; uniform vec3 uCam; uniform float uTime, uNight, uPx; varying float vS, vG, vA; varying vec3 vC;
        void main() {
          vS = aS;
          vG = step(aS, ${{ forest: 'mix(0.06, 0.86, smoothstep(0.1, 0.9, uNight))', huadong: '0.34 * smoothstep(0.1, 0.9, uNight)', egypt: '0.34 * smoothstep(0.1, 0.9, uNight)', city: '0.16 * smoothstep(0.1, 0.9, uNight)', ruins: '0.42 * smoothstep(0.1, 0.9, uNight)', snow: '-1.0' }[id] ?? '0.20'}); // 1 = 會發光的
          vec3 box = vec3(76.0, 24.0, 76.0);
          vec3 v = mix(vec3(0.9, -1.15, 0.5), vec3(0.25, 0.10, 0.2), vG);
          vec3 p = position * box + v * uTime + vec3(sin(uTime * (0.5 + aS) + aS * 40.0), 0.5 * sin(uTime * (0.7 + aS) + aS * 90.0), cos(uTime * (0.45 + aS) + aS * 60.0)) * 1.3;
          p = mod(p - uCam, box); p = p - vec3(box.x, 0.0, box.z) * 0.5 * vec3(1.0, 0.0, 1.0) + uCam; p.y -= 5.0;
          vec4 q = viewMatrix * vec4(p, 1.0);
          float d = -q.z;
          float far = length(p.xz - uCam.xz);
          vA = smoothstep(37.0, 28.0, far) * ${id === 'forest' ? 'smoothstep(1.5, 4.5, d)' : 'smoothstep(3.0, 9.0, d) * mix(step(0.45, aS), 0.5 * uNight, vG)'};
          ${id === 'forest'
    ? 'vC = mix(mix(vec3(0.90, 0.42, 0.08), vec3(0.62, 0.72, 0.16), fract(aS * 7.0)), vec3(0.80, 1.0, 0.30), vG); vA *= mix(1.0, 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.2 + aS * 2.0) + aS * 70.0), 2.0), vG);'
    : id === 'egypt' ? 'vC = mix(mix(vec3(1.0, 0.72, 0.30), vec3(1.0, 0.90, 0.62), fract(aS * 7.0)), vec3(1.0, 0.74, 0.24), vG); vA *= mix(0.42, 0.9, vG);' // 被風吹起來的金沙
    : id === 'ruins' ? 'vC = mix(mix(vec3(0.86, 0.90, 0.92), vec3(0.98, 0.78, 0.88), fract(aS * 7.0)), mix(vec3(0.55, 1.0, 0.86), vec3(1.0, 0.86, 0.50), step(0.5, fract(aS * 13.0))), vG);' // 蒲公英的棉絮和小小的光點
    : id === 'snow' ? 'vC = mix(vec3(0.94, 0.97, 1.0), vec3(1.15), fract(aS * 7.0));' // 雪花
    : id === 'city' ? 'vC = mix(mix(vec3(1.0, 0.60, 0.74), vec3(1.0, 0.80, 0.88), fract(aS * 7.0)) * mix(vec3(1.0), vec3(1.9, 1.35, 1.25), uNight), mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.86, 0.48), fract(aS * 13.0)), vG); vA *= mix(1.0, 0.7, vG);' // 櫻花瓣，晚上混著一點祭典飄起來的小火光
    : id === 'huadong' ? 'vC = mix(mix(vec3(1.0, 0.50, 0.06), vec3(1.0, 0.82, 0.30), fract(aS * 7.0)), vec3(1.0, 0.86, 0.45), vG);' // 金針花和萬壽菊的花瓣
      : 'vC = mix(mix(vec3(1.0, 0.62, 0.76), vec3(1.0, 0.90, 0.95), fract(aS * 7.0)), mix(vec3(1.0, 0.92, 0.55), vec3(0.70, 0.92, 1.0), fract(aS * 13.0)), vG);'}
          gl_Position = projectionMatrix * q;
          gl_PointSize = uPx * mix(${id === 'egypt' ? '0.055' : id === 'snow' ? '(0.07 + 0.07 * fract(aS * 31.0))' : '0.16'}, ${id === 'forest' ? '0.30' : id === 'egypt' ? '0.15' : '0.26'}, vG) / max(d, 0.5);
        }`,
      fragmentShader: /* glsl */ `
        varying float vS, vG, vA; varying vec3 vC; uniform float uTime, uNight; uniform vec3 uHemi, uSunCol;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0; float a; vec3 c;
          if (vG > 0.5) { float r = length(p); a = ${id === 'forest' ? 'pow(max(1.0 - r, 0.0), 2.2) + smoothstep(0.24, 0.10, r)' : 'pow(max(1.0 - r, 0.0), 1.8)'}; c = vC * ${id === 'forest' ? '1.9' : '1.0'}; }
          ${id === 'snow' ? 'else if (true) { a = smoothstep(1.0, 0.35, length(p)) * 0.95; c = vC * (uHemi * 0.9 + uSunCol * 0.14); }' : ''}
          else { float t = uTime * ${id === 'forest' ? '(1.4 + vS * 2.0)' : '(0.5 + vS * 0.7)'} + vS * 30.0; p = mat2(cos(t), sin(t), -sin(t), cos(t)) * p; p.y /= 0.42 + 0.5 * abs(sin(t * 0.7)); a = smoothstep(1.0, 0.86, length(p * vec2(1.0, 1.25)) + 0.25 * p.x * p.x); c = vC * (uHemi * 0.7 + uSunCol * 0.14); }
          gl_FragColor = vec4(c, min(a, 1.0) * vA);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Points(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 8;
    this.group.add(m);
    this.motes = m;
  }

  /** 車底的柔影：貼著路面，跳起來就變淡變大 */
  #blobs() {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.blob = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        uniforms: { uNight: U.uNight },
        vertexShader: 'varying vec2 vU; varying float vA; void main() { vU = uv * 2.0 - 1.0; vA = instanceColor.r; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vU; varying float vA; uniform float uNight; void main() { vec2 p = abs(vU); float d = length(max(p - vec2(0.42, 0.55), 0.0) / vec2(0.58, 0.45)); float a = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(vec3(0.02, 0.02, 0.05), a * a * vA * mix(0.62, 0.5, uNight)); }',
      }),
      7,
    );
    this.blob.setColorAt(0, TOYC[0]);
    this.blob.frustumCulled = false;
    this.blob.renderOrder = 3;
    this.blob.count = 0;
    this.group.add(this.blob);
    this.surf = { h: 0, nx: 0, ny: 1, nz: 0, vy: 0 };
  }

  shadows(views) {
    const { blob, surf, sim } = this;
    let n = 0;
    for (let i = 0; i < views.length; i++) {
      const v = views[i];
      if (!v?.root.visible) continue;
      const p = v.root.position;
      sim.waves.surface(p.x, p.z, 0, surf, sim.list[i]?.s);
      const up = clamp(p.y - 0.35 - surf.h, 0, 6);
      v3.set(0, 0, 1).applyQuaternion(v.root.quaternion);
      q5.setFromAxisAngle(UP, Math.atan2(v3.x, v3.z));
      q4.setFromUnitVectors(UP, v3.set(surf.nx, surf.ny, surf.nz)).multiply(q5);
      const k = 1 + up * 0.12;
      blob.setMatrixAt(n, m4.compose(v3.set(p.x, surf.h + 0.03, p.z), q4, s3.set(2.35 * k, 1, 3.35 * k)));
      blob.instanceColor.setXYZ(n, 1 / (1 + up * 0.8), 0, 0);
      n++;
    }
    blob.count = n;
    blob.instanceMatrix.needsUpdate = blob.instanceColor.needsUpdate = true;
  }

  update(t, dt, camera) {
    const { sim } = this;
    const cam = camera.position;
    // 鏡頭在地底多深：0 = 地面，1 = 洞窟裡。Stage 用它調暗天光；地面和地底只畫看得到的那一邊
    this.cave = 0;
    if (sim.map.under) {
      const L = sim.track.length;
      const o = sim.waves.road(cam.x, cam.z, (this.camRoad ??= {}));
      const x = o.s - sim.map.under[0] * L;
      const z = sim.map.under[1] * L - o.s;
      const in_ = o.under > 0.5 && o.dist < 26 && cam.y < sim.waves.baseAt(cam.x, cam.z) + 1.5;
      const city = sim.map.id === 'city'; // 城市的洞口和出口都是露天的，進了水管才暗下來
      if (in_ || (x > -8 && x < 12 && o.dist < 9)) this.cave = city ? Math.max(smooth(26, 52, x), 0.72 * smooth(-3, -20, cam.y)) * smooth(34, 66, z) : smooth(-4, 26, x) * smooth(4, 40, z);
      const { inner } = this.piece.userData;
      if (inner) inner.visible = in_ || (x > -130 && z > -60) || this.look;
      const deep = in_ && x > (city ? 62 : 42) && z > 98;
      this.scatter.hide = deep ? 1 : in_ || (x > -70 && z > -10 && o.dist < 30) ? 0 : -1;
      this.soil.visible = !deep;
    }
    if (this.piece.userData.depth) this.cave = this.piece.userData.depth(cam);
    if (sim.map.lake || sim.map.cliff) this.motes.visible = this.cave < 0.3; // 冰洞裡不會下雪，水道裡也不會飄花瓣
    this.scatter.update(camera);
    this.dress.tick?.(t, cam);
    for (const b of this.big) {
      const d = b.m.position.distanceTo(cam);
      b.m.geometry = model(b.id, this.q.level && d < b.near ? 0 : d < b.mid ? 1 : 2).geo;
    }
    this.cans.update(t, dt, cam);
    // 撞飛的小物：拋出去、彈幾下，一陣子後長回原位
    this.flying = this.flying.filter((f) => {
      f.life += dt;
      const T = f.t;
      if (f.life > 7) {
        const g = Math.min(1, (f.life - 7) * 2.5);
        this.#rest(T, g);
        return g < 1;
      }
      f.vy -= 16 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      const h = sim.waves.height(f.x, f.z, 0, T.s) + T.view.rise;
      if (f.y < h) {
        f.y = h;
        f.vy = Math.abs(f.vy) > 1.2 ? -f.vy * 0.45 : 0;
        const fr = Math.exp(-dt * 26);
        f.vx *= lerp(1, fr, 0.5);
        f.vz *= lerp(1, fr, 0.5);
        f.wx *= 0.7;
        f.wz *= 0.7;
      }
      f.rx += f.wx * dt;
      f.rz += f.wz * dt;
      const near = clamp((Math.hypot(f.x - cam.x, f.y - cam.y, f.z - cam.z) - 2.6) / 2, 0, 1); // 飛到鏡頭前就縮掉，不擋視線
      const shrink = near * (f.life > 6.6 ? Math.max(0, 1 - (f.life - 6.6) * 2.5) : 1);
      T.view.M.compose(v3.set(f.x, f.y, f.z), q4.setFromEuler(eu.set(f.rx, T.yaw, f.rz)), s3.setScalar(T.view.k * shrink + 1e-4));
      return true;
    });
    // 怪物踩一步，路邊的小東西一起跳一下
    if (this.quake) (this.hopT = 0), (this.hopA = this.quake), (this.quake = 0);
    const hop = this.hopA ? this.hopA * 0.34 * Math.max(0, Math.sin((this.hopT += dt) * 14)) * Math.exp(-this.hopT * 5) : 0;
    let dot = 0;
    for (const m of this.toyMesh) {
      m.position.y = hop;
      let n = 0;
      for (const q of m.userData.list) {
        if ((q.x - cam.x) ** 2 + (q.z - cam.z) ** 2 > 14000) continue;
        m.setMatrixAt(n, q.view.M);
        m.setColorAt(n++, q.view.c);
        const e = q.view.M.elements;
        if (dot < 64 && Math.abs(e[12] - q.x) + Math.abs(e[14] - q.z) < 0.05) this.dots.setMatrixAt(dot++, q.view.S); // 飛出去的就沒有
      }
      m.count = n;
      m.visible = n > 0;
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    }
    this.dots.count = dot;
    this.dots.instanceMatrix.needsUpdate = true;
    this.shrooms.forEach((m, i) => {
      const a = sim.t - sim.bounce[i].t;
      const w = a >= 0 && a < 1.4 ? Math.exp(-a * 4.2) * Math.cos(a * 17) : 0;
      m.scale.set(1 + w * 0.24, 1 - w * 0.55, 1 + w * 0.24);
    });
    this.buds?.update(t, dt, cam);
    this.blocks.update(t, cam);
    if (this.wheel) {
      const a = t * 0.075;
      this.spin.rotation.z = a;
      for (let i = 0; i < 16; i++) {
        const b = a + (i / 16) * Math.PI * 2;
        this.cabins.setMatrixAt(i, m4.makeTranslation(Math.cos(b) * 19, Math.sin(b) * 19, 0));
      }
      this.cabins.instanceMatrix.needsUpdate = true;
    }
    if (this.train) {
      const span = 1000;
      const p = ((t * 17) % (span * 2)) - span;
      this.train.forEach((m, i) => (m.position.x = clamp(p, -span, span) * 0.55 - i * 16.6 * 1));
    }
    if (this.balloonMesh) {
      this.balloons.forEach((b, i) => this.balloonMesh.setMatrixAt(i, m4.compose((b.tie === undefined ? v3.set(b.x + Math.sin(t * 0.05 + i) * 9, b.y + Math.sin(t * 0.22 + i * 2) * 2.4, b.z + Math.cos(t * 0.04 + i) * 9) : v3.set(b.x + Math.sin(t * 0.5 + i) * 0.25, b.y + Math.sin(t * 0.7 + i * 2) * 0.3, b.z)), q4.setFromEuler(eu.set(Math.sin(t * 0.4 + i) * 0.03, t * 0.06 + i, 0)), s3.setScalar(b.k))));
      this.balloonMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.sky) {
      this.sky.visible = U.uNight.value > 0.5;
      if (this.sky.visible) {
        this.skyList.forEach(([x, y, z, k, ph], i) => this.sky.setMatrixAt(i, m4.compose(v3.set(x + Math.sin(t * 0.1 + ph) * 8, 24 + ((y + t * 0.7) % 120), z + t * 0.4 % 30), q4.identity(), s3.setScalar(k * 1.6))));
        this.sky.instanceMatrix.needsUpdate = true;
      }
    }
    this.piece.userData.tick?.(t, cam, camera);
    this.moteCam?.value.copy(cam);
    this.rails.update(dt);
    this.cheer.value *= Math.exp(-dt * 0.35);
  }

  dispose() {
    this.group.removeFromParent();
    const keep = new Set([solidMaterial(), solidMaterial(true), fanMaterial()]);
    this.group.traverse((o) => {
      if (!o.isMesh && !o.isPoints && !o.isLine) return;
      if (o.isInstancedMesh) o.dispose();
      if (!o.geometry.userData.shared) o.geometry.dispose();
      for (const m of [o.material].flat()) if (!keep.has(m)) (m.map?.dispose(), m.dispose());
    });
  }
}
