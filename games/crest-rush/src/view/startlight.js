// 起跑燈：從天上垂下來的小熊耳朵三眼燈，真的立在場景裡，吃得到陽光、陰影和光暈。
// 三顆燈是罩著玻璃的肉球，紅燈一顆一顆亮，全綠就被繩子拉走。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, patchMaterial } from './env.js';
import { animalMaterials } from './animal.js';

const W = 3.5;
const GAP = 1.06;
const RED = new THREE.Color('#ff2a14');
const GREEN = new THREE.Color('#1df07a');
const DARK = { red: new THREE.Color('#4a1410'), green: new THREE.Color('#123a22') };
const v = new THREE.Vector3();
const d = new THREE.Vector3();
const SKIN = {
  pixel: ['#ffb84a', '#fff6e0', '#7cd06a'],
  forest: ['#ffb42e', '#fff4d8', '#ff9d92'],
  city: ['#ffb42e', '#fff4d8', '#ff9d92'],
  egypt: ['#ffc23a', '#fff6e0', '#4cc4d0'],
  snow: ['#e0404a', '#ffffff', '#7fd0ff'],
  ruins: ['#ffc23a', '#fff6e0', '#a98bf0'],
  huadong: ['#ff9a3c', '#fff6e0', '#ff9d92'],
  tale: ['#ff86b4', '#fffaf2', '#ff7fae'],
  sea: ['#ffb42e', '#fffaf2', '#ff9d92'],
};

/** 燈片：一格一格的稜鏡紋，中間一個肉球 */
function lensTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 112, 8, 128, 128, 128);
  r.addColorStop(0, '#ffffff');
  r.addColorStop(0.55, '#c9c9c9');
  r.addColorStop(1, '#5c5c5c');
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 19; y++)
    for (let x = 0; x < 19; x++) {
      const px = x * 14 + (y % 2) * 7;
      const py = y * 14;
      const s = g.createRadialGradient(px - 2, py - 2, 0, px, py, 7);
      s.addColorStop(0, 'rgba(255,255,255,.34)');
      s.addColorStop(1, 'rgba(0,0,0,.2)');
      g.fillStyle = s;
      g.beginPath();
      g.arc(px, py, 6.6, 0, 7);
      g.fill();
    }
  g.fillStyle = '#fff';
  g.shadowColor = '#fff';
  g.shadowBlur = 10;
  const pad = (x, y, a, b, t = 0) => {
    g.beginPath();
    g.ellipse(x, y, a, b, t, 0, 7);
    g.fill();
  };
  g.beginPath(); // 大肉球
  g.moveTo(128, 122);
  g.bezierCurveTo(152, 122, 178, 158, 172, 180);
  g.bezierCurveTo(166, 198, 146, 188, 128, 188);
  g.bezierCurveTo(110, 188, 90, 198, 84, 180);
  g.bezierCurveTo(78, 158, 104, 122, 128, 122);
  g.fill();
  pad(76, 122, 14, 20, -0.45);
  pad(108, 90, 15, 22, -0.12);
  pad(148, 90, 15, 22, 0.12);
  pad(180, 122, 14, 20, 0.45);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class StartLight {
  constructor(id) {
    const [body, cream, pink] = SKIN[id] ?? SKIN.city;
    this.group = new THREE.Group();
    this.hang = new THREE.Group(); // 擺動的支點在上方
    this.group.add(this.hang);
    const box = new THREE.Group();
    box.position.y = -6;
    this.hang.add(box);
    const paint = (color, rough = 0.32, extra) => patchMaterial(new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.7, clearcoatRoughness: 0.2, ...extra }), { key: 'startlight' });
    const add = (geo, mat, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      box.add(m);
      return m;
    };
    const at = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => {
      geo.rotateX(rx);
      geo.rotateY(ry);
      geo.rotateZ(rz);
      geo.translate(x, y, z);
      return geo.index ? geo.toNonIndexed() : geo;
    };
    const lampX = [GAP, 0, -GAP]; // 從玩家看過去由左到右
    const ears = [-1, 1].map((s) => at(new THREE.SphereGeometry(0.46, 28, 20).scale(1, 1, 0.5), s * 1.22, 0.76, 0.02));
    this.mats = [paint(body), paint(cream, 0.4), paint(pink, 0.6), paint('#33241c', 0.5), paint('#c9b48e', 0.9, { clearcoat: 0 })];
    // 正面朝 -Z（玩家在後面看）：每顆燈有自己的遮光罩，罩子內側是深色，燈亮起來才有對比
    const Y = 0.12;
    const hood = (x, r) => at(new THREE.CylinderGeometry(r, r * 0.95, 0.4, 40, 1, true, -Math.PI * 0.62, Math.PI * 1.24), x, Y, -0.5, Math.PI / 2, 0, Math.PI);
    add(mergeGeometries([at(new RoundedBoxGeometry(W, 1.5, 0.62, 8, 0.31), 0, 0, 0), ...ears, ...lampX.map((x) => hood(x, 0.5))]), this.mats[0]);
    this.mats[3].side = THREE.BackSide;
    add(mergeGeometries(lampX.map((x) => hood(x, 0.485))), this.mats[3], false);
    add(mergeGeometries(lampX.map((x) => at(new THREE.TorusGeometry(0.46, 0.05, 12, 44), x, Y, -0.33))), this.mats[1]);
    add(mergeGeometries([...[-1, 1].map((s) => at(new THREE.SphereGeometry(0.27, 22, 16).scale(1, 1, 0.34), s * 1.22, 0.78, -0.17)), ...[-1, 1].map((s) => at(new THREE.SphereGeometry(0.1, 16, 12).scale(1.5, 0.85, 0.3), s * 0.42, -0.5, -0.3))]), this.mats[2]);
    // ω 嘴
    const lip = paint('#4a2c20', 0.5);
    this.mats.push(lip);
    add(mergeGeometries([-1, 1].map((s) => at(new THREE.TorusGeometry(0.085, 0.024, 8, 18, Math.PI), s * 0.085, -0.45, -0.31, 0, 0, Math.PI))), lip, false);
    add(mergeGeometries([-1, 1].flatMap((s) => [at(new THREE.CylinderGeometry(0.036, 0.036, 9, 8), s * 0.72, 5.2, 0), at(new THREE.TorusGeometry(0.1, 0.035, 8, 18), s * 0.72, 0.74, 0, 0, Math.PI / 2, 0)])), this.mats[4]);
    this.tex = lensTexture();
    const lens = new THREE.SphereGeometry(0.62, 36, 14, 0, Math.PI * 2, 0, 0.79);
    { // 球面蓋：用平面座標當貼圖座標
      const p = lens.attributes.position;
      const uv = lens.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 0.88, 0.5 + p.getZ(i) / 0.88);
      lens.rotateX(-Math.PI / 2);
      lens.scale(1, 1, 0.75);
      lens.translate(0, 0, 0.33);
    }
    const halo = document.createElement('canvas');
    halo.width = halo.height = 128;
    const h = halo.getContext('2d');
    const r = h.createRadialGradient(64, 64, 6, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,.75)');
    r.addColorStop(0.32, 'rgba(255,255,255,.26)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    h.fillStyle = r;
    h.fillRect(0, 0, 128, 128);
    this.haloTex = new THREE.CanvasTexture(halo);
    this.lamps = lampX.map((x) => {
      const mat = patchMaterial(new THREE.MeshPhysicalMaterial({ color: DARK.red, map: this.tex, emissive: RED, emissiveMap: this.tex, emissiveIntensity: 0, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06 }), { key: 'startlight' });
      const m = add(lens, mat, false);
      m.position.set(x, 0.12, -0.33);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.haloTex, color: RED, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
      s.position.set(x, 0.12, -0.72);
      s.scale.setScalar(1.7);
      box.add(s);
      return { m, mat, s, k: 0, to: 0 };
    });
    this.group.visible = false;
    this.y = 5;
    this.vy = 0;
    this.sw = 0;
    this.vs = 0;
    this.state = 'off';
  }

  /** n 顆紅燈；go＝全綠；n < 0 收掉 */
  set(n, go = false) {
    if (n < 0) {
      this.state = 'off';
      this.group.visible = false;
      return;
    }
    if (this.state === 'off') {
      this.state = 'down';
      this.y = 4.2;
      this.vy = -4;
      this.sw = 0.05;
      this.vs = 0;
      this.fresh = true;
      for (const l of this.lamps) l.k = l.to = 0;
      for (const m of [...this.mats, ...this.lamps.map((l) => l.mat)]) (m.envMap = animalMaterials().envMap), (m.envMapIntensity = 0.9), (m.needsUpdate = true);
      for (const m of this.mats) m.emissive.copy(m.color).multiplyScalar(0.24 * U.uNight.value);
    }
    this.go = go;
    if (go) {
      this.state = 'go';
      this.goT = 0;
    }
    this.lamps.forEach((l, i) => {
      const on = go || i < n;
      if (on && (!l.to || go)) l.k = 1.9; // 剛亮時閃一下
      l.to = on ? 1 : 0;
      l.mat.emissive.copy(go ? GREEN : RED);
      l.mat.color.copy(go ? DARK.green : DARK.red);
      l.s.material.color.copy(go ? GREEN : RED);
    });
    if (n > 0 || go) this.vs += (n % 2 ? 1 : -1) * 0.12;
  }

  /** cam：跟著鏡頭擺在畫面上緣；全綠之後留在原地往上收 */
  update(dt, cam, reduced) {
    if (this.state === 'off') return;
    this.group.visible = true;
    if (this.state === 'down') {
      const D = 5.6;
      const half = D * Math.tan((cam.fov * Math.PI) / 360);
      cam.getWorldDirection(d);
      const s = Math.min((half * 2 * 0.38) / W, (half * 2 * cam.aspect * 0.2) / W);
      v.set(0, 0.95 * half - 1.24 * s, -D).applyQuaternion(cam.quaternion).add(cam.position);
      const k = this.fresh ? 1 : 1 - Math.exp(-dt * 12);
      this.group.position.lerp(v, k);
      this.group.scale.setScalar(this.fresh ? s : this.group.scale.x + (s - this.group.scale.x) * k);
      this.group.rotation.y = Math.atan2(d.x, d.z);
      this.fresh = false;
      // 彈簧掉下來
      const n = Math.max(1, Math.ceil(dt / 0.01));
      for (let i = 0; i < n; i++) {
        this.vy += (-this.y * 130 - this.vy * 13) * (dt / n);
        this.y += this.vy * (dt / n);
      }
    } else {
      this.goT += dt;
      if (this.goT > 0.42) {
        this.vy += dt * 34;
        this.y += this.vy * dt;
      }
    }
    this.vs += (-this.sw * 26 - this.vs * 1.5) * dt;
    this.sw += this.vs * dt;
    this.hang.position.y = this.y + 6;
    this.hang.rotation.z = reduced ? 0 : this.sw;
    for (const l of this.lamps) {
      l.k += (l.to - l.k) * (1 - Math.exp(-dt * 9));
      l.mat.emissiveIntensity = l.k * 2.6;
      l.s.material.opacity = Math.min(0.8, l.k * (0.42 - 0.24 * U.uNight.value));
      l.s.visible = l.k > 0.02;
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (o.isSprite) o.material.dispose();
      else if (o.isMesh) (o.geometry.dispose(), o.material.dispose());
    });
    this.tex.dispose();
    this.haloTex.dispose();
  }
}
