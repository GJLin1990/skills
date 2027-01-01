// 森林的巨木螺旋坡：山頂一座原木牌樓，路繞著一棵巨木一圈一圈往下轉，外側掛著彩旗，樹幹上長滿發光的大菇。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry, noise2, smooth } from '../sim/world.js';
import { patchMaterial } from './env.js';
import { canvasTexture } from './kit.js';
import { Skin } from './skin.js';
import { paint, solidMaterial } from './solid.js';

const TAU = Math.PI * 2;
const FLAGS = ['#ff5a4a', '#ffc83a', '#5fc46a', '#4aa8f0', '#ff8ec0', '#fff3d6'];
const UP = new THREE.Vector3(0, 1, 0);
/** 牌樓立在賽道的哪裡：再往前路就離開山頂了 */
export const GATE = (d) => (d.map.helix.from - 0.0165) * d.L;

/** 沿著螺旋每隔 gap 公尺：路面位置、朝外的方向 */
const steps = (d, gap, fn) => {
  const { helix: H } = d.map;
  const n = Math.round(((H.to - H.from) * d.L) / gap);
  for (let i = 0; i <= n; i++) {
    const s = H.from * d.L + i * gap;
    const p = d.track.at(s, 0, {});
    const a = Math.atan2(p.x - H.x, p.z - H.z);
    fn(p, [Math.sin(a), Math.cos(a)], i, s);
  }
};

/** 燈要先放好，路面和樹才烤得到光 */
export function helixLamps(d) {
  const { helix: H } = d.map;
  steps(d, 19.6, (p, [x, z], i) => d.lamp(p.x + x * 6.5, p.y + 3.4, p.z + z * 6.5, 17, i % 2 ? '#ffb04a' : '#ffcf7a'));
  steps(d, 39.2, (p, [x, z]) => d.lamp(H.x + x * 13, p.y + 4.6, H.z + z * 13, 15, '#46d8c8'));
  for (const s of [GATE(d), d.map.drops[0] * d.L - 2]) {
    const p = d.track.at(s, 0, {});
    for (const e of [-1, 1]) d.lamp(p.x - p.tz * e * 8, p.y + 3, p.z + p.tx * e * 8, 20, '#ff9a3c');
  }
}

export function spiralTree(d) {
  const { track: t, map, q } = d;
  const { helix: H } = map;
  const group = new THREE.Group();
  const rnd = mulberry(31);
  const wood = [];
  const glow = [];
  const leaves = [];
  const p = {};
  const V = (s, o, y) => (t.at(s, o, p), new THREE.Vector3(p.x, p.y + y, p.z));
  const rod = (a, b, r0, r1, col, seg = 7) => {
    const D = b.clone().sub(a);
    const m = a.clone().add(b).multiplyScalar(0.5);
    wood.push(paint(new THREE.CylinderGeometry(r1, r0, D.length(), seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, D.normalize())).translate(m.x, m.y, m.z), col, { rough: 0.9 }));
  };
  const c = new THREE.Color();

  /* 巨木：底下張開成板根，一路往上到樹冠 */
  const foot = d.y(H.x, H.z) - 1.5;
  const top = H.y0 + 19;
  const tall = top - foot;
  const [bark, bark2, moss] = ['#6e4329', '#3a2216', '#5c7a3c'].map((h) => new THREE.Color(h));
  const rows = 40;
  const segs = [48, 72, 96][q.level];
  const radius = (g, y) => {
    const spur = 0.5 + 0.5 * Math.sin(g * 7 + 1.3 * Math.sin(g * 2));
    return (9.4 + (0.6 + 3.2 * spur) * Math.exp(-y / 6) + 2.4 * smooth(0.86, 1, y / tall)) * (1 + (noise2(Math.cos(g) * 3 + 5, Math.sin(g) * 3 + y * 0.035) - 0.5) * 0.12);
  };
  const skin = new Skin();
  skin.grid(rows, segs, (i, k) => {
    const g = ((k % segs) / segs) * TAU;
    const y = (i / rows) * tall;
    const groove = 0.5 + 0.5 * Math.sin(g * 44 + Math.sin(y * 0.22) * 1.6 + noise2(g * 6, y * 0.08) * 5);
    const r = radius(g, y) + groove * 0.28;
    c.copy(bark2).lerp(bark, 0.2 + 0.8 * groove).lerp(moss, 0.28 * smooth(0.52, 0.74, noise2(g * 4 + 3, y * 0.1)));
    return { p: [H.x + Math.cos(g) * r, foot + y, H.z + Math.sin(g) * r], c };
  }, true);
  wood.push(paint(skin.build(), null, { rough: 0.95 }));

  /* 樹冠：蓋在最上面那一圈的上方，開進去之前就看得到它 */
  const crown = [];
  for (let i = 0; i < 9; i++) {
    const g = (i / 9) * TAU + rnd() * 0.3;
    const r1 = 21 + rnd() * 7;
    const y1 = top + 3 + rnd() * 6;
    const A = new THREE.Vector3(H.x + Math.cos(g) * 7, top - 7, H.z + Math.sin(g) * 7);
    const B = new THREE.Vector3(H.x + Math.cos(g) * r1, y1, H.z + Math.sin(g) * r1);
    rod(A, B, 2.6, 1, '#6e4529', 8);
    crown.push([B.x, y1 + 2.5, B.z, 8.4 + rnd() * 2.6]);
  }
  for (let i = 0; i < 15; i++) {
    const g = i * 2.4;
    const r = 3 + 22 * Math.sqrt((i + 0.5) / 15);
    crown.push([H.x + Math.cos(g) * r, top + 17 - r * 0.36 + rnd() * 4, H.z + Math.sin(g) * r, 8.6 + rnd() * 3.6]);
  }
  crown.forEach(([x, y, z, r], i) => {
    const g = new THREE.IcosahedronGeometry(1, q.level ? 4 : 2);
    const a = g.attributes.position;
    for (let k = 0; k < a.count; k++) {
      const [px, py, pz] = [a.getX(k), a.getY(k), a.getZ(k)];
      const b = r * (0.84 + 0.38 * noise2(px * 2.3 + i * 5, pz * 2.3 + py * 2.9));
      a.setXYZ(k, x + px * b, y + py * b * 0.72, z + pz * b);
    }
    // 各自獨立的三角形改成平滑法線
    const n = g.attributes.normal;
    const v = new THREE.Vector3();
    for (let k = 0; k < a.count; k++) (v.set(a.getX(k) - x, (a.getY(k) - y) * 1.5, a.getZ(k) - z).normalize(), n.setXYZ(k, v.x, v.y, v.z));
    leaves.push(paint(g, ['#5f9e3c', '#74b146', '#4f9147', '#86b84c', '#669f35'][i % 5], { rough: 0.9, tint: 1 }));
  });

  /* 撐著路面的樹枝：從樹幹伸出來托住每一段 */
  steps(d, 13.1, (P, [x, z], i) => {
    const y = P.y - 1.9 + P.k * 0;
    const at = (r, dy) => new THREE.Vector3(H.x + x * r, y + dy, H.z + z * r);
    const y0 = y - foot;
    if (y0 < 1.5) return;
    const lift = (r) => (r - H.r) * 0.24; // 路面往內傾，托架跟著斜
    rod(at(8.5, lift(8.5) - 0.1), at(33.4, lift(33.4) - 0.1), 0.62, 0.42, '#7d5033', 8);
    if (y0 > 7) rod(at(8.6, -7.2), at(25.5, lift(25.5) - 0.5), 0.95, 0.5, '#8a5a38', 8);
    // 最外側掛一盞燈籠
    if (i % 2) return;
    const b = at(33.2, lift(33.2) - 1.5);
    glow.push(paint(new THREE.SphereGeometry(0.42, 10, 8).scale(1, 1.2, 1).translate(b.x, b.y, b.z), '#ffc25a', { rough: 0.5, glow: 5 }));
  });

  /* 樹幹上的層架大菇：傘蓋朝外，傘下會發光 */
  const shroom = (g, y, r, col) => {
    const R0 = radius(g, y - foot) - 0.35;
    const [x, z] = [Math.cos(g), Math.sin(g)];
    const M = new THREE.Matrix4().makeRotationY(Math.atan2(x, z)).setPosition(H.x + x * R0, y, H.z + z * R0);
    const cap = new THREE.SphereGeometry(r, 18, 8, 0, TAU, 0, Math.PI / 2).scale(1, 0.46, 1);
    wood.push(paint(cap.applyMatrix4(M), col, { rough: 0.55 }));
    glow.push(paint(new THREE.ConeGeometry(r * 0.94, r * 0.34, 18, 1, true).rotateX(Math.PI).translate(0, -r * 0.16, 0).applyMatrix4(M), '#54f0dc', { rough: 0.5, glow: 2.6 }));
    for (let k = 0; k < 5; k++) {
      const [a, b] = [rnd() * Math.PI, 0.35 + rnd() * 0.5];
      glow.push(paint(new THREE.SphereGeometry(r * (0.07 + rnd() * 0.05), 7, 5).translate(Math.cos(a) * r * b, r * 0.45 * Math.sqrt(1 - b * b), Math.sin(a) * r * b).applyMatrix4(M), '#fff4d8', { rough: 0.5, glow: 0.8 }));
    }
  };
  const caps = ['#e8553c', '#f0a03a', '#d9437a', '#8a6af0', '#f06a4a'];
  steps(d, 9.8, (P, [x, z], i) => {
    const g = Math.atan2(z, x) + 0.12;
    if (i % 4 === 3) return;
    shroom(g, P.y + 2.6 + (i % 3) * 1.15, 1.5 + ((i * 7) % 5) * 0.32, caps[(i * 3) % 5]);
    if (i % 2) shroom(g + 0.16, P.y + 1.3 + (i % 4) * 0.5, 0.9, caps[(i * 3 + 2) % 5]);
  });

  /* 樹幹上的小門窗，裡面有光 */
  steps(d, 39.2, (P, [x, z], i) => {
    const g = Math.atan2(z, x) - 0.2;
    const [cx, cz] = [Math.cos(g), Math.sin(g)];
    const y = P.y + 4.4;
    const R0 = radius(g, y - foot) + 0.2;
    const M = new THREE.Matrix4().makeRotationY(Math.atan2(cx, cz)).setPosition(H.x + cx * R0, y, H.z + cz * R0);
    const r = 1 + (i % 2) * 0.35;
    glow.push(paint(new THREE.CircleGeometry(r, 18).applyMatrix4(M), '#ffc25a', { rough: 0.5, glow: 3.6 }));
    for (const g2 of [new THREE.TorusGeometry(r, 0.18, 6, 18), new THREE.BoxGeometry(0.12, r * 2, 0.12), new THREE.BoxGeometry(r * 2, 0.12, 0.12), new THREE.BoxGeometry(r * 2.5, 0.24, 0.8).translate(0, -r * 1.12, 0.2)]) wood.push(paint(g2.applyMatrix4(M), '#c08350', { rough: 0.8 }));
  });

  /* 彩旗：進來的路兩側都有，螺旋上只掛外側，內側留給樹幹 */
  const flags = { pos: [], nor: [], col: [], ph: [] };
  const gap = 8.2;
  const from = GATE(d) - 18;
  const until = map.drops[0] * d.L - 4;
  for (const e of [-1, 1]) {
    let last = null;
    let k = e > 0 ? 0 : 3;
    for (let s = from; s <= (e > 0 ? until : H.from * d.L - 4); s += gap) {
      const w = t.at(s, 0, p).w + 2.9;
      const [base, tip0] = [V(s, e * w, -0.6), V(s, e * w, 2.7)];
      rod(base, tip0, 0.12, 0.09, '#8a5a38');
      wood.push(paint(new THREE.SphereGeometry(0.17, 8, 6).translate(tip0.x, tip0.y + 0.1, tip0.z), '#ffc83a', { rough: 0.5 }));
      if (last) {
        const n = 6;
        const at = (f) => last.clone().lerp(tip0, f).setY(last.y + (tip0.y - last.y) * f - 0.5 * Math.sin(f * Math.PI));
        for (let i = 0; i < n; i++) {
          const [A, B] = [at(i / n), at((i + 0.82) / n)];
          const tip = A.clone().add(B).multiplyScalar(0.5);
          tip.y -= 0.8;
          const nx = B.z - A.z;
          const nz = A.x - B.x;
          const l = Math.hypot(nx, nz) || 1;
          c.set(FLAGS[k++ % 6]);
          for (const [v, h] of [[A, 0], [B, 0], [tip, 1]]) {
            flags.pos.push(v.x, v.y, v.z);
            flags.nor.push(nx / l, 0, nz / l);
            flags.col.push(c.r, c.g, c.b);
            flags.ph.push(h);
          }
        }
      }
      last = tip0;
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

  /* 最後飛出去的地方：兩支火把 */
  for (const e of [-1, 1]) {
    const s = map.drops[0] * d.L - 2;
    const w = t.at(s, 0, p).w + 3.3;
    rod(V(s, e * w, -0.6), V(s, e * w, 4.1), 0.2, 0.26, '#6d4429', 8);
    const v = V(s, e * w, 4.1);
    wood.push(paint(new THREE.CylinderGeometry(0.46, 0.26, 0.55, 9).translate(v.x, v.y + 0.2, v.z), '#4b3020', { rough: 0.9 }));
    glow.push(paint(new THREE.ConeGeometry(0.4, 1.3, 8).translate(v.x, v.y + 1.0, v.z), '#ff8a2a', { rough: 0.5, glow: 4 }), paint(new THREE.ConeGeometry(0.22, 0.8, 8).translate(v.x, v.y + 0.85, v.z), '#ffe07a', { rough: 0.5, glow: 6 }));
  }

  /* 山頂的牌樓：兩根大原木、一根橫木，掛著招牌 */
  const s = GATE(d);
  const { w, yaw } = { ...t.at(s, 0, p) };
  const X = w + 3.4;
  const hi = 8.6;
  for (const e of [-1, 1]) {
    rod(V(s, e * X, -1), V(s, e * (X - 0.35), hi + 1), 0.72, 0.52, '#7d5033', 10);
    rod(V(s - 1.8, e * (X + 0.9), -1), V(s, e * (X - 0.2), 5.4), 0.34, 0.28, '#8f6240', 8);
    for (const y of [1.3, hi - 0.9]) {
      const v = V(s, e * (X - 0.1), y);
      wood.push(paint(new THREE.CylinderGeometry(0.78, 0.78, 0.5, 10).translate(v.x, v.y, v.z), '#e8c37a', { rough: 0.9 }));
    }
  }
  rod(V(s, -X - 1.1, hi), V(s, X + 1.1, hi), 0.5, 0.5, '#8a5a38', 10);
  rod(V(s, -X - 0.4, hi - 3.1), V(s, X + 0.4, hi - 3.1), 0.3, 0.3, '#93623e', 9);
  for (let i = 0; i < 9; i++) {
    const v = V(s, (i - 4) * (X / 4.6), hi + 0.45);
    wood.push(paint(new THREE.IcosahedronGeometry(0.72 + (i % 3) * 0.16, 1).scale(1, 0.6, 0.8).translate(v.x, v.y, v.z), ['#e08a2e', '#d9622a', '#e8b03a'][i % 3], { rough: 0.95 }));
  }
  const tex = canvasTexture(1024, 224, () => {});
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 2.5), patchMaterial(new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.4, roughness: 0.7 }), { key: 'banner' }));
  sign.position.copy(V(s - 0.62, 0, hi - 1.55));
  sign.rotation.y = yaw + Math.PI;
  const back = V(s - 0.2, 0, hi - 1.55);
  wood.push(paint(new THREE.BoxGeometry(11.9, 2.9, 0.5).rotateY(yaw).translate(back.x, back.y, back.z), '#5b3a22', { rough: 0.9 }));
  group.add(sign);

  const m = new THREE.Mesh(mergeGeometries(wood), solidMaterial());
  m.castShadow = m.receiveShadow = true;
  const l = new THREE.Mesh(mergeGeometries(leaves), solidMaterial());
  l.castShadow = l.receiveShadow = true;
  group.add(m, l, new THREE.Mesh(mergeGeometries(glow), solidMaterial(true)));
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
    x.fillText('巨木螺旋坡', W / 2, h * 0.53);
    // 兩邊各畫一個往下轉的螺旋
    x.strokeStyle = '#ffb52e';
    x.lineWidth = 13;
    x.lineCap = 'round';
    for (const cx of [112, W - 112])
      for (let k = 0; k < 3; k++) {
        x.beginPath();
        x.ellipse(cx, 66 + k * 44, 44 - k * 9, 15, 0, -0.2, Math.PI * 1.15);
        x.stroke();
      }
    tex.needsUpdate = true;
  };
  group.userData.draw('sans-serif');
  return group;
}
