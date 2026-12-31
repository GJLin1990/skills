// 森林的超級大下坡：坡頂一座原木牌樓，兩側一路掛著彩旗往下，每一階的邊緣插著火把。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchMaterial } from './env.js';
import { canvasTexture } from './kit.js';
import { paint, solidMaterial } from './solid.js';

const FLAGS = ['#ff5a4a', '#ffc83a', '#5fc46a', '#4aa8f0', '#ff8ec0', '#fff3d6'];

/** 燈要先放好，路面和樹才烤得到光 */
export function slopeLamps(d) {
  for (const u of d.map.drops.slice(0, 3)) {
    const p = d.track.at(u * d.L - 2, 0, {});
    for (const e of [-1, 1]) d.lamp(p.x - p.tz * e * 8, p.y + 3, p.z + p.tx * e * 8, 20, '#ff9a3c');
  }
}

export function megaSlope(d) {
  const { track: t, L, map } = d;
  const group = new THREE.Group();
  const [a0, a1] = map.slope.map((u) => u * L);
  const wood = [];
  const glow = [];
  const flags = { pos: [], nor: [], col: [], ph: [] };
  const p = {};
  const V = (s, o, y) => (t.at(s, 0, p), t.at(s, o, p), new THREE.Vector3(p.x, p.y + y, p.z));
  const rod = (a, b, r0, r1, col, seg = 7) => {
    const D = b.clone().sub(a);
    const m = a.clone().add(b).multiplyScalar(0.5);
    wood.push(paint(new THREE.CylinderGeometry(r1, r0, D.length(), seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize())).translate(m.x, m.y, m.z), col, { rough: 0.9 }));
  };
  const c = new THREE.Color();
  // 彩旗：一根一根的木樁，中間拉繩子掛三角旗
  const gap = 9;
  for (const e of [-1, 1]) {
    let last = null;
    let k = e > 0 ? 0 : 3;
    for (let s = a0 - 30; s <= a1 + 6; s += gap) {
      const w = t.at(s, 0, p).w + 2.9;
      const foot = V(s, e * w, -0.6);
      const top = V(s, e * w, 3.1);
      rod(foot, top, 0.12, 0.09, '#8a5a38');
      wood.push(paint(new THREE.SphereGeometry(0.17, 8, 6).translate(top.x, top.y + 0.1, top.z), '#ffc83a', { rough: 0.5 }));
      if (last) {
        const n = 7;
        const at = (f) => last.clone().lerp(top, f).setY(last.y + (top.y - last.y) * f - 0.55 * Math.sin(f * Math.PI));
        for (let i = 0; i < n; i++) {
          const [A, B] = [at(i / n), at((i + 0.82) / n)];
          const tip = A.clone().add(B).multiplyScalar(0.5);
          tip.y -= 0.85;
          const nx = B.z - A.z;
          const nz = A.x - B.x;
          const l = Math.hypot(nx, nz) || 1;
          c.set(FLAGS[k++ % 6]);
          for (const [q, h] of [[A, 0], [B, 0], [tip, 1]]) {
            flags.pos.push(q.x, q.y, q.z);
            flags.nor.push(nx / l, 0, nz / l);
            flags.col.push(c.r, c.g, c.b);
            flags.ph.push(h);
          }
        }
      }
      last = top;
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, n] of [['pos', 3], ['nor', 3], ['col', 3], ['ph', 1]]) g.setAttribute({ pos: 'position', nor: 'normal', col: 'color', ph: 'aH' }[k], new THREE.Float32BufferAttribute(flags[k], n));
  const cloth = new THREE.Mesh(g, patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), {
    key: 'flags',
    vertPars: 'attribute float aH; uniform float uTime;',
    vert: '{ float w = sin(uTime * 5.0 + position.x * 0.7 + position.z * 0.9) * 0.22 + 0.12; transformed += normal * w * aH; transformed.y += abs(w) * 0.25 * aH; }',
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.10 + 0.25 * uNight);',
  }));
  cloth.castShadow = true;
  group.add(cloth);

  // 每一階邊緣的火把
  for (const u of map.drops.slice(0, 3))
    for (const e of [-1, 1]) {
      const s = u * L - 2;
      const w = t.at(s, 0, p).w + 3.3;
      rod(V(s, e * w, -0.6), V(s, e * w, 4.1), 0.2, 0.26, '#6d4429', 8);
      const q = V(s, e * w, 4.1);
      wood.push(paint(new THREE.CylinderGeometry(0.46, 0.26, 0.55, 9).translate(q.x, q.y + 0.2, q.z), '#4b3020', { rough: 0.9 }));
      glow.push(paint(new THREE.ConeGeometry(0.4, 1.3, 8).translate(q.x, q.y + 1.0, q.z), '#ff8a2a', { rough: 0.5, glow: 4 }), paint(new THREE.ConeGeometry(0.22, 0.8, 8).translate(q.x, q.y + 0.85, q.z), '#ffe07a', { rough: 0.5, glow: 6 }));
    }

  // 坡頂的牌樓：兩根大原木、一根橫木，掛著招牌
  const s = a0 - 15;
  const { w, yaw } = { ...t.at(s, 0, p) };
  const X = w + 3.4;
  const H = 8.6;
  for (const e of [-1, 1]) {
    rod(V(s, e * X, -1), V(s, e * (X - 0.35), H + 1), 0.72, 0.52, '#7d5033', 10);
    rod(V(s - 1.8, e * (X + 0.9), -1), V(s, e * (X - 0.2), 5.4), 0.34, 0.28, '#8f6240', 8);
    for (const y of [1.3, H - 0.9]) {
      const q = V(s, e * (X - 0.1), y);
      wood.push(paint(new THREE.CylinderGeometry(0.78, 0.78, 0.5, 10).translate(q.x, q.y, q.z), '#e8c37a', { rough: 0.9 }));
    }
  }
  rod(V(s, -X - 1.1, H), V(s, X + 1.1, H), 0.5, 0.5, '#8a5a38', 10);
  rod(V(s, -X - 0.4, H - 3.1), V(s, X + 0.4, H - 3.1), 0.3, 0.3, '#93623e', 9);
  for (let i = 0; i < 9; i++) {
    const q = V(s, (i - 4) * (X / 4.6), H + 0.45);
    wood.push(paint(new THREE.IcosahedronGeometry(0.72 + (i % 3) * 0.16, 1).scale(1, 0.6, 0.8).translate(q.x, q.y, q.z), ['#e08a2e', '#d9622a', '#e8b03a'][i % 3], { rough: 0.95 }));
  }
  const tex = canvasTexture(1024, 224, () => {});
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 2.5), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.4, roughness: 0.7 }), { key: 'banner' }));
  const q = V(s - 0.62, 0, H - 1.55);
  sign.position.copy(q);
  sign.rotation.y = yaw + Math.PI;
  const back = V(s - 0.2, 0, H - 1.55);
  wood.push(paint(new THREE.BoxGeometry(11.9, 2.9, 0.5).rotateY(yaw).translate(back.x, back.y, back.z), '#5b3a22', { rough: 0.9 }));
  group.add(sign);

  const m = new THREE.Mesh(mergeGeometries(wood), solidMaterial());
  m.castShadow = m.receiveShadow = true;
  group.add(m, new THREE.Mesh(mergeGeometries(glow), solidMaterial()));
  group.userData.draw = (font) => {
    const x = tex.image.getContext('2d');
    const { width: W, height: h } = tex.image;
    x.fillStyle = '#7a4a26';
    x.fillRect(0, 0, W, h);
    x.strokeStyle = '#ffd98a';
    x.lineWidth = 9;
    x.strokeRect(16, 16, W - 32, h - 32);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#fff2cf';
    x.font = `900 122px ${font}`;
    x.fillText('超級大下坡', W / 2, h * 0.53);
    x.fillStyle = '#ffb52e';
    for (const cx of [104, W - 104]) for (const y of [52, 98]) { x.beginPath(); for (const [dx, dy] of [[-40, 0], [0, 38], [40, 0], [40, 32], [0, 70], [-40, 32]]) x.lineTo(cx + dx, y + dy); x.fill(); }
    tex.needsUpdate = true;
  };
  group.userData.draw('sans-serif');
  return group;
}
