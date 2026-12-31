// 競速水上摩托與六位賽手：全部程序建模，塗裝與號碼用畫布貼圖。
import * as THREE from 'three';
import { gloveGeometry } from './cockpit.js';
import { Builder, loft, mat4, stretch, canvasTexture } from './kit.js';
import { patchMaterial, U } from './env.js';
import { clamp, lerp } from '../sim/world.js';


const glowPart = {
  vertPars: 'attribute float glow; varying float vGlow;',
  vert: 'vGlow = glow;',
  fragPars: 'varying float vGlow;',
  emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vGlow;',
};
let gloss;
let soft;
let ghostMat;
// 鏡面風鏡：金屬反射整片天空，帶一點車手代表色
const visors = new Map();
function chrome(ch) {
  if (!visors.has(ch.id)) visors.set(ch.id, patchMaterial(new THREE.MeshStandardMaterial({ color: new THREE.Color(ch.color).lerp(new THREE.Color('#0b1015'), 0.5), metalness: 1, roughness: 0.07, side: THREE.DoubleSide, envMap: envTex ?? null, envMapIntensity: 0.9 }), { key: 'visor' }));
  return visors.get(ch.id);
}
export const cockpitMaterial = () => soft;
let envTex;
export function skiMaterials(env) {
  gloss ??= patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.0, side: THREE.DoubleSide }), { ...glowPart, key: 'gloss' });
  soft ??= patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), { ...glowPart, key: 'soft' });
  if (env) {
    envTex = env;
    for (const m of [...[...liveries.values()].map((l) => l.mat), ...visors.values()]) {
      m.envMap = env;
      m.needsUpdate = true;
    }
    gloss.envMap = soft.envMap = env;
    gloss.envMapIntensity = 0.85;
    soft.envMapIntensity = 0.3;
    gloss.needsUpdate = soft.needsUpdate = true;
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
  return { gloss, soft, ghostMat };
}

/* ---------------------------------------------------------------- 塗裝貼圖 */

// 1024×1024：上兩排左右船側，第三排引擎蓋與背號，下半部左安全帽、右上衣
const liveries = new Map();
let liveryFont = 'italic 800 100px "Arial Narrow", sans-serif';

function paintLivery(ch, c) {
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, 1024, 1024);
  const poly = (pts, col) => {
    g.fillStyle = col;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fill();
  };
  // 船側：nose 在左的版本，右舷用鏡射座標畫圖形、文字維持正向
  const side = (y0, mirror) => {
    g.save();
    g.beginPath();
    g.rect(0, y0, 1024, 160);
    g.clip();
    g.translate(mirror ? 1024 : 0, y0);
    g.scale(mirror ? -1 : 1, 1);
    g.fillStyle = ch.hull;
    g.fillRect(0, 0, 1024, 160);
    poly([[560, 0], [1024, 0], [1024, 160], [430, 160]], ch.carbon);
    poly([[520, 0], [552, 0], [422, 160], [390, 160]], ch.trim);
    poly([[486, 0], [500, 0], [370, 160], [356, 160]], ch.trim);
    // 船尾速度切線
    for (let i = 0; i < 7; i++) poly([[800 + i * 34, 0], [816 + i * 34, 0], [686 + i * 34, 160], [670 + i * 34, 160]], i < 5 ? ch.hull : ch.trim);
    poly([[0, 118], [420, 118], [386, 160], [0, 160]], ch.carbon);
    poly([[0, 108], [430, 108], [424, 116], [0, 116]], ch.trim);
    g.restore();
    g.save();
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = liveryFont.replace('100px', '156px');
    g.fillStyle = ch.trim === '#14181c' || ch.trim === '#14121c' ? '#f5f7f8' : ch.trim;
    g.lineWidth = 10;
    g.strokeStyle = ch.carbon;
    const nx = mirror ? 1024 - 600 : 600;
    g.strokeText(ch.no, nx, y0 + 88);
    g.fillText(ch.no, nx, y0 + 88);
    g.font = liveryFont.replace('100px', '66px');
    g.fillStyle = ch.trim;
    g.fillText('CREST RUSH', mirror ? 1024 - 240 : 240, y0 + 60);
    g.restore();
  };
  side(0, false);
  side(160, true);
  // 引擎蓋
  g.fillStyle = ch.hull;
  g.fillRect(0, 320, 384, 192);
  g.fillStyle = ch.carbon;
  g.fillRect(132, 320, 120, 192);
  g.fillStyle = ch.trim;
  g.fillRect(146, 320, 14, 192);
  g.fillRect(224, 320, 14, 192);
  g.fillStyle = ch.neon;
  g.fillRect(186, 320, 12, 192);
  // 背號
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = liveryFont.replace('100px', '190px');
  g.fillStyle = '#ffffff';
  g.fillText(ch.no, 516, 428);
  // 安全帽與上衣：逐像素算配色，邊緣才乾淨
  const R = RIDERS[ch.gear](ch);
  bake(g, 0, 512, 512, 512, (u, v) => {
    const [x, y, z] = helmPos(u, v);
    if (z > 0.045 && y > -0.03 + Math.abs(x) * 0.12 && y < 0.064 - Math.abs(x) * 0.1) return '#07090b';
    return R.line(x, y, z) ?? R.shell;
  });
  bake(g, 512, 512, 512, 512, (u, v) => {
    const [x, y, z] = torsoPos(u, v);
    const e = Math.abs(x);
    const k = y - e * (z > 0 ? 0.95 : 0.6);
    if (y > 0.545) return ch.carbon;
    if (k > 0.2 && k < 0.226) return ch.trim;
    if (k > 0.24 && k < 0.25) return ch.trim;
    if (k >= 0.226 && y < 0.53) return ch.hull;
    if (e > 0.118 && y < 0.24 && y > 0.02 && ((y + z * 0.5) * 34) % 1 > 0.42) return ch.hull;
    return ch.suit;
  });
}

const rgb = new Map();
function bake(g, X, Y, W, H, fn) {
  const im = g.createImageData(W, H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const h = fn((i + 0.5) / W, (j + 0.5) / H);
      let c = rgb.get(h);
      if (!c) rgb.set(h, (c = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16))));
      im.data.set([c[0], c[1], c[2], 255], (j * W + i) * 4);
    }
  g.putImageData(im, X, Y);
}

/** u：0 在正後方、0.5 在正前方；v：由上往下 */
function helmPos(u, v) {
  const a = v * Math.PI;
  const f = u * Math.PI * 2;
  let x = Math.sin(a) * Math.sin(f);
  let y = Math.cos(a);
  let z = -Math.sin(a) * Math.cos(f);
  const low = clamp(-y - 0.1, 0, 1);
  if (z > 0) {
    z *= 1 + low * 0.34;
    x *= 1 - low * 0.16;
  } else z *= 1 + clamp(y + 0.35, 0, 1) * 0.12;
  y = Math.max(y, -0.86);
  x *= 1 - 0.1 * clamp(z, 0, 1);
  return [x * 0.138, y * 0.152, z * 0.166];
}
const TORSO = [
  [-0.05, 0.135, 0.115],
  [0.03, 0.128, 0.108],
  [0.12, 0.138, 0.112],
  [0.22, 0.165, 0.124],
  [0.33, 0.196, 0.134],
  [0.42, 0.21, 0.128],
  [0.48, 0.19, 0.108],
  [0.525, 0.115, 0.085],
  [0.57, 0.06, 0.062],
];
/** u：0.5 在正前方；v：由上往下 */
function torsoPos(u, v) {
  const y = lerp(0.57, -0.05, v);
  let i = 1;
  while (i < TORSO.length - 1 && TORSO[i][0] < y) i++;
  const [a, b] = [TORSO[i - 1], TORSO[i]];
  const k = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  const f = u * Math.PI * 2;
  const s = Math.sin(f);
  const c = -Math.cos(f);
  return [Math.sign(s) * Math.abs(s) ** 0.86 * lerp(a[1], b[1], k), y, Math.sign(c) * Math.abs(c) ** 0.86 * lerp(a[2], b[2], k)];
}
/** 參數曲面 → 帶貼圖座標的幾何，(X,Y,W,H) 是它在 1024×1024 貼圖中的位置 */
function skin(fn, nu, nv, X, Y, W, H) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      pos.push(...fn(i / nu, j / nv));
      uv.push((X + 1 + (i / nu) * (W - 2)) / 1024, 1 - (Y + 1 + (j / nv) * (H - 2)) / 1024);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // 接縫兩側法線對齊
  const n = g.attributes.normal;
  for (let j = 0; j <= nv; j++) {
    const a = j * (nu + 1);
    const b = a + nu;
    const m = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, m.x, m.y, m.z);
    n.setXYZ(b, m.x, m.y, m.z);
  }
  return g;
}

function livery(ch) {
  let l = liveries.get(ch.id);
  if (!l) {
    const tex = canvasTexture(1024, 1024, () => {});
    paintLivery(ch, tex.image);
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.24, alphaTest: 0.5, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.05 }), { key: 'livery' });
    mat.envMap = envTex ?? null;
    mat.envMapIntensity = 0.85;
    l = { tex, mat, ch };
    liveries.set(ch.id, l);
  }
  return l;
}
/** 賽事字型載入後重畫塗裝 */
export function refreshLiveries(font) {
  liveryFont = font;
  for (const l of liveries.values()) {
    paintLivery(l.ch, l.tex.image);
    l.tex.needsUpdate = true;
  }
}

/* ---------------------------------------------------------------- 車體 */

//       z      w     rail   gun   keel   floor  hw     top
const ST = [
  [-1.44, 0.47, 0.06, 0.3, -0.22, 0.2, 0.17, 0.46],
  [-1.32, 0.55, 0.045, 0.34, -0.31, 0.16, 0.18, 0.6],
  [-1.0, 0.6, 0.035, 0.345, -0.37, 0.1, 0.165, 0.64],
  [-0.72, 0.6, 0.03, 0.335, -0.39, 0.08, 0.15, 0.565],
  [-0.3, 0.575, 0.03, 0.33, -0.4, 0.08, 0.135, 0.545],
  [0.06, 0.56, 0.04, 0.36, -0.4, 0.09, 0.15, 0.565],
  [0.24, 0.565, 0.055, 0.42, -0.395, 0.34, 0.19, 0.74],
  [0.52, 0.57, 0.08, 0.475, -0.37, 0.475, 0.2, 0.745],
  [0.85, 0.5, 0.13, 0.475, -0.31, 0.475, 0.17, 0.655],
  [1.18, 0.375, 0.2, 0.445, -0.2, 0.445, 0.12, 0.555],
  [1.46, 0.22, 0.27, 0.415, -0.05, 0.415, 0.065, 0.47],
  [1.64, 0.09, 0.325, 0.4, 0.12, 0.4, 0.025, 0.425],
  [1.74, 0.015, 0.36, 0.395, 0.3, 0.395, 0.005, 0.4],
];
const TOPW = 0.9; // 船舷上緣相對於護舷的內收

function hullGeometry(ch) {
  const pal = [ch.hull, ch.trim, ch.carbon, '#23282d', ch.neon];
  const b = new Builder();
  const mirror = (half) => [...half, ...half.slice().reverse().map(([x, y, z, c]) => [-x, y, z, c])];
  // 船底：銳利的 V 型與雙折線
  b.add(
    loft(
      ST.map(([z, w, r, , k]) =>
        mirror([
          [w, r, z, 2],
          [w * 0.93, lerp(r, k, 0.4), z, 2],
          [w * 0.93, lerp(r, k, 0.4), z, 0],
          [w * 0.7, lerp(r, k, 0.72), z, 0],
          [w * 0.7, lerp(r, k, 0.72), z, 2],
          [0, k, z, 2],
        ]),
      ),
      pal,
    ),
  );
  // 上甲板：直立船舷、內凹踏腳槽、折線引擎蓋
  const top = ST.map(([z, w, r, gy, , fl, hw, ty]) => {
    const front = z > 0.2;
    const sh = front ? 0 : 3;
    return mirror([
      [w * 1.03, r - 0.03, z, 2],
      [w * 1.055, r + 0.015, z, 2],
      [w * 1.01, r + 0.055, z, 2],
      [w * 1.0, r + 0.055, z, 0],
      [w * TOPW, gy, z, 0],
      [w * TOPW, gy, z, 1],
      [w * (TOPW - 0.09), gy + 0.012, z, 1],
      [w * (TOPW - 0.09), gy + 0.012, z, 2],
      [front ? w * 0.72 : Math.max(w * 0.66, hw * 1.3), fl, z, 2],
      [front ? hw * 2.05 : hw * 1.25, front ? lerp(gy, ty, 0.3) : fl, z, 2],
      [front ? hw * 2.05 : hw * 1.25, front ? lerp(gy, ty, 0.3) : fl, z, sh],
      [hw, ty - (front ? 0.035 : 0.05), z, sh],
      [hw, ty - (front ? 0.035 : 0.05), z, front ? 0 : 3],
      [hw * 0.62, ty, z, front ? 0 : 3],
    ]);
  });
  b.add(loft(top.map((r) => r.slice().reverse()), pal));
  // 進氣口與散熱鰭片
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) b.box(0.13, 0.014, 0.05, mat4(s * 0.3, 0.6 - i * 0.022, 0.5 + i * 0.1, 0.24, 0, s * -0.62), ch.carbon);
    b.box(0.045, 0.09, 0.34, mat4(s * 0.585, 0.2, 0.5, 0, s * -0.1, 0), ch.carbon);
    // 日行燈：鷹眼
    b.box(0.2, 0.022, 0.05, mat4(s * 0.19, 0.452, 1.33, 0.2, s * 0.62, s * -0.16), '#f2fbff', 2.4);
    b.box(0.13, 0.016, 0.04, mat4(s * 0.235, 0.41, 1.27, 0.2, s * 0.62, s * -0.16), ch.neon, 1.8);
    // 船側霓虹線
    for (let i = 1; i < 8; i++) {
      const A = ST[i];
      const B = ST[i + 1];
      b.rod([s * A[1] * 1.06, A[2] + 0.015, A[0]], [s * B[1] * 1.06, B[2] + 0.015, B[0]], 0.011, ch.neon, 4, 1.5);
    }
  }
  // 船尾：擴散器、雙噴口、尾燈條、小尾翼
  b.box(0.98, 0.16, 0.06, mat4(0, 0.17, -1.45), ch.carbon);
  b.box(0.84, 0.026, 0.03, mat4(0, 0.292, -1.465), '#ff2a1e', 2.6);
  for (let i = -2; i <= 2; i++) b.box(0.018, 0.15, 0.2, mat4(i * 0.09, -0.08, -1.46), ch.carbon);
  b.cyl(0.095, 0.12, 0.2, 16, mat4(0, -0.13, -1.47, Math.PI / 2), '#3a4148');
  for (const s of [-1, 1]) {
    b.cyl(0.105, 0.085, 0.24, 18, mat4(s * 0.31, 0.16, -1.47, Math.PI / 2), '#59636b');
    b.add(new THREE.TorusGeometry(0.1, 0.016, 6, 20), mat4(s * 0.31, 0.16, -1.592), '#c4ccd2');
    b.add(new THREE.CircleGeometry(0.086, 18), mat4(s * 0.31, 0.16, -1.594, 0, Math.PI), '#05080a');
    b.add(new THREE.RingGeometry(0.034, 0.05, 18), mat4(s * 0.31, 0.16, -1.596, 0, Math.PI), ch.neon, 1.1);
    // 尾翼支架
    b.box(0.022, 0.26, 0.2, mat4(s * 0.3, 0.52, -1.3, -0.38), ch.carbon);
    b.box(0.022, 0.13, 0.26, mat4(s * 0.52, 0.67, -1.41, -0.1), ch.hull);
  }
  b.box(1.04, 0.022, 0.2, mat4(0, 0.655, -1.41, -0.2), ch.carbon);
  b.box(1.04, 0.012, 0.035, mat4(0, 0.682, -1.5, -0.2), ch.neon, 1.3);
  return b.build();
}

/** 船側、引擎蓋貼塗裝；u,v 直接對應到 1024×512 貼圖 */
function liveryGeometry() {
  const pos = [];
  const uv = [];
  const idx = [];
  const strip = (rows) => {
    const base = pos.length / 3;
    for (const [a, b, ua, ub] of rows) {
      pos.push(...a, ...b);
      uv.push(...ua, ...ub);
    }
    for (let i = 0; i < rows.length - 1; i++) {
      const k = base + i * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  };
  const zs = ST.slice(0, 12);
  const z0 = zs[0][0];
  const z1 = zs.at(-1)[0];
  for (const s of [1, -1]) {
    const rows = zs.map(([z, w, r, gy]) => {
      const f = (z1 - z) / (z1 - z0); // 0 = 船頭
      const u = s > 0 ? f : 1 - f;
      const V = (t) => 1 - (s > 0 ? 0 : 160 / 1024) - (t * 160) / 1024;
      return [
        [s * (w * 1.0 + 0.007), r + 0.058, z],
        [s * (w * TOPW + 0.007), gy + 0.002, z],
        [u, V(1)],
        [u, V(0)],
      ];
    });
    strip(s > 0 ? rows.reverse() : rows);
  }
  const hood = ST.slice(6, 12);
  const h0 = hood[0][0];
  const h1 = hood.at(-1)[0];
  const row = hood.map(([z, , , , , , hw, ty]) => {
    const v = 1 - (320 + ((z - h0) / (h1 - h0)) * 192) / 1024;
    const x = hw * 0.62;
    return [[x, ty + 0.004, z], [-x, ty + 0.004, z], [(192 + x * 1480) / 1024, v], [(192 - x * 1480) / 1024, v]];
  });
  strip(row.reverse());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function backGeometry() {
  const g = new THREE.PlaneGeometry(0.235, 0.19);
  const p = g.attributes.uv;
  for (let i = 0; i < p.count; i++) p.setXY(i, lerp(396, 636, p.getX(i)) / 1024, 1 - lerp(504, 340, p.getY(i)) / 1024);
  g.applyMatrix4(mat4(0, 0.315, -0.163, 0.1, Math.PI));
  return g;
}

function barGeometry(ch) {
  const b = new Builder();
  const bar = '#20262c';
  b.rod([0, -0.16, 0.05], [0, 0.03, 0], 0.045, ch.carbon, 8);
  b.box(0.1, 0.035, 0.075, mat4(0, 0.045, 0), '#4a545c');
  for (const x of [-0.034, 0.034]) for (const z of [-0.024, 0.024]) b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.008, 6), mat4(x, 0.066, z), '#aab4bb', 0, true);
  b.rod([-0.18, 0.05, 0], [0.18, 0.05, 0], 0.0165, bar, 10);
  // 龍頭護墊
  b.box(0.17, 0.03, 0.036, mat4(0, 0.088, -0.004, 0.2), ch.hull);
  b.box(0.172, 0.006, 0.038, mat4(0, 0.1, -0.004, 0.2), ch.trim);
  for (const s of [-1, 1]) {
    b.rod([s * 0.075, 0.088, -0.004], [s * 0.15, 0.054, 0], 0.009, bar, 8);
    b.rod([s * 0.18, 0.05, 0], [s * 0.38, 0.065, -0.08], 0.0165, bar, 10);
    b.rod([s * 0.285, 0.056, -0.041], [s * 0.4, 0.066, -0.088], 0.0235, '#0d1013', 10);
    b.rod([s * 0.4, 0.066, -0.088], [s * 0.414, 0.067, -0.094], 0.031, ch.neon, 10, 0.6);
    // 控制盒：左紅色熄火、右青色氮氣
    b.box(0.052, 0.05, 0.05, mat4(s * 0.232, 0.055, -0.02, 0, s * 0.42), ch.carbon);
    b.cyl(0.012, 0.012, 0.016, 12, mat4(s * 0.226, 0.076, -0.03, 0.3), s > 0 ? '#ff2d1c' : '#29d9ff', 1.3);
    b.box(0.022, 0.008, 0.01, mat4(s * 0.246, 0.081, -0.012, 0.3), '#f2f5f7', 0.4);
    b.rod([s * 0.225, 0.045, 0.02], [s * 0.37, 0.052, -0.02], 0.007, '#c4ccd2', 6);
  }
  return b.build();
}

/** 第一人稱看到的前臂：賽車服袖子，兩圈飾條 */
function sleeveGeometry(ch) {
  // 由手肘（-0.5）到手腕（0.5）；最後一段是護腕，跟著前臂的方向，手腕才不會折成兩截
  const prof = [[0.052, -0.5], [0.055, -0.2], [0.049, 0.1], [0.04, 0.3], [0.0395, 0.301], [0.045, 0.302], [0.042, 0.47], [0.034, 0.5]];
  const bands = [[-0.5, -0.2, ch.hull], [-0.2, -0.165, ch.trim], [-0.165, 0.3, ch.suit], [0.3, 0.335, ch.trim], [0.335, 0.5, ch.hull]];
  const r = (y) => {
    let i = 1;
    while (prof[i][1] < y - 1e-6) i++;
    return lerp(prof[i - 1][0], prof[i][0], (y - prof[i - 1][1]) / (prof[i][1] - prof[i - 1][1]));
  };
  const b = new Builder();
  for (const [a, c, col] of bands) {
    const n = Math.max(1, Math.round((c - a) / 0.14));
    const pts = Array.from({ length: n + 1 }, (_, i) => a + ((c - a) * i) / n).map((y) => new THREE.Vector2(r(y), y));
    b.add(new THREE.LatheGeometry(pts, 18), null, col);
  }
  // 圓滑的手腕關節（長度方向先壓扁，拉伸後剛好是球）
  b.add(new THREE.SphereGeometry(1, 14, 10), mat4(0, 0.5, 0, 0, 0, 0, 0.034, 0.1, 0.034), '#15191e');
  return b.build();
}

/* ---------------------------------------------------------------- 賽手 */

/** 安全帽配件：通風口、鎖點、擾流尾。殼用貼圖、風鏡用鏡面材質，另外掛上 */
function helmet(ch) {
  const b = new Builder();
  for (const s of [-1, 1]) {
    b.cyl(0.022, 0.022, 0.012, 12, mat4(s * 0.137, 0.02, 0.026, 0, 0, Math.PI / 2), ch.carbon);
    b.cyl(0.009, 0.009, 0.016, 8, mat4(s * 0.139, 0.02, 0.026, 0, 0, Math.PI / 2), ch.neon, 0.6);
    b.box(0.03, 0.008, 0.05, mat4(s * 0.055, 0.137, 0.045, 0.32, 0, s * -0.3), ch.carbon);
  }
  b.box(0.07, 0.026, 0.02, mat4(0, -0.086, 0.196, -0.2), ch.carbon);
  b.box(0.15, 0.012, 0.075, mat4(0, 0.088, -0.17, 0.16), ch.carbon);
  return b;
}
const visorGeometry = () => new THREE.SphereGeometry(1, 30, 14, Math.PI * 0.5 - 1.14, 2.28, Math.PI * 0.5 - 0.43, 0.65).scale(-0.1415, 0.154, 0.1712);

const cone = (b, from, to, r, col, seg = 6, glow = 0) => b.rod(from, to, r, col, seg, glow, 0.002);

function ribbon(col, tip, len, w) {
  const b = new Builder();
  const n = 7;
  const pos = [];
  const c = [];
  const A = new THREE.Color(col);
  const B = new THREE.Color(tip);
  for (let i = 0; i < n; i++) {
    const quad = [i / n, (i + 1) / n].map((u) => [w * (1 - u * 0.55), -u * u * len * 0.12, -u * len]);
    const [a, d] = quad;
    for (const [q, s] of [[a, -1], [a, 1], [d, -1], [d, -1], [a, 1], [d, 1]]) {
      pos.push(q[0] * s, q[1], q[2]);
      const k = i / n > 0.72 ? B : A;
      c.push(k.r, k.g, k.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...pos, ...pos.map((_, i) => pos[(Math.floor(i / 9) * 3 + 2 - (Math.floor(i / 3) % 3)) * 3 + (i % 3)])], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([...c, ...c.map((_, i) => c[(Math.floor(i / 9) * 3 + 2 - (Math.floor(i / 3) % 3)) * 3 + (i % 3)])], 3));
  g.computeVertexNormals();
  b.add(g, null, undefined);
  return b.build();
}

// 每位賽手回傳 { head, armor(b): 加在軀幹上的護甲, flops: 飄動物 }
const RIDERS = {
  // 獵犬：後掠耳鰭、獠牙線條
  hound(ch) {
    const shell = ch.hull;
    const line = (x, y, z) => (Math.abs(x) < 0.02 && y > 0 ? ch.trim : y < -0.05 && z > 0.02 ? ch.carbon : Math.abs(y - 0.075 - z * 0.25) < 0.011 ? ch.trim : null);
    const b = helmet(ch);
    for (const s of [-1, 1]) {
      b.add(new THREE.ConeGeometry(0.045, 0.2, 4), mat4(s * 0.088, 0.135, -0.105, -1.02, s * -0.16, 0, 0.42, 1, 1), ch.carbon, 0, true);
      b.add(new THREE.ConeGeometry(0.026, 0.13, 4), mat4(s * 0.098, 0.137, -0.085, -1.02, s * -0.16, 0, 0.42, 1, 1), ch.neon, 0.5, true);
    }
    return { shell, line, head: b.build(), flops: [] };
  },
  // 藍鵲：黑帽紅喙簷、兩條長尾飄帶
  magpie(ch) {
    const shell = '#12161c';
    const line = (x, y, z) => (y > 0.045 && z < -0.02 ? ch.hull : Math.abs(y - 0.04) < 0.008 && z < 0.05 ? ch.trim : null);
    const b = helmet(ch);
    const peak = new THREE.Shape([new THREE.Vector2(-0.1, 0), new THREE.Vector2(0.1, 0), new THREE.Vector2(0.062, 0.12), new THREE.Vector2(0, 0.165), new THREE.Vector2(-0.062, 0.12)]);
    b.add(new THREE.ExtrudeGeometry(peak, { depth: 0.01, bevelEnabled: false }), mat4(0, 0.082, 0.112, Math.PI / 2 - 0.12), '#ff3b28', 0.1);
    b.add(new THREE.ExtrudeGeometry(peak, { depth: 0.006, bevelEnabled: false }), mat4(0, 0.09, 0.112, Math.PI / 2 - 0.12, 0, 0, 0.55, 0.8, 1), ch.carbon);
    b.box(0.014, 0.07, 0.17, mat4(0, 0.165, -0.07, -0.24), ch.hull);
    const r = ribbon(ch.hull, ch.trim, 0.95, 0.032);
    return {
      shell,
      line,
      head: b.build(),
      flops: [],
      tails: [-1, 1].map((s) => ({ geo: r, pos: [s * 0.055, 0.1, -0.15], out: s })),
    };
  },
  // 玄武：六角岩甲
  basalt(ch) {
    const shell = '#1f2924';
    const line = (x, y, z) => (Math.abs(Math.abs(x) - 0.05) < 0.009 && y > 0.03 ? ch.trim : y < -0.055 ? '#0f1412' : null);
    const b = helmet(ch);
    for (const [x, y, z, r] of [[0, 0.142, -0.05, 0.034], [0, 0.112, -0.115, 0.034], [0, 0.057, -0.158, 0.034]]) b.add(new THREE.CylinderGeometry(r * 0.78, r, 0.024, 6), mat4(x, y, z, -Math.atan2(-z, y) - 0.08), ch.trim, 0.12, true);
    return {
      shell,
      line,
      head: b.build(),
      flops: [],
      armor(t) {
        for (const [x, y, s] of [[0, 0.45, 1], [-0.118, 0.4, 0.9], [0.118, 0.4, 0.9], [-0.115, 0.2, 0.85], [0.115, 0.2, 0.85], [0, 0.13, 0.8]]) t.add(new THREE.CylinderGeometry(0.052 * s, 0.068 * s, 0.035, 6), mat4(x, y, -0.128 - (Math.abs(x) < 0.01 ? 0.018 : 0), -Math.PI / 2), '#2f3d36', 0, true);
        for (const s of [-1, 1]) t.add(new THREE.CylinderGeometry(0.062, 0.09, 0.06, 6), mat4(s * 0.215, 0.475, 0, 0, 0, s * -0.85), '#2f3d36', 0, true).add(new THREE.CylinderGeometry(0.03, 0.034, 0.012, 6), mat4(s * 0.243, 0.499, 0, 0, 0, s * -0.85), ch.trim, 0.5, true);
      },
    };
  },
  // 墨影：拉長的流線帽，後方墨色飄帶
  ink(ch) {
    const shell = '#17132a';
    const line = (x, y, z) => (Math.abs(x) > 0.03 + z * 0.12 && Math.abs(x) < 0.048 + z * 0.12 && y > 0.02 ? ch.trim : null);
    const b = helmet(ch);
    const t = new THREE.ConeGeometry(0.1, 0.27, 20);
    b.add(t, mat4(0, 0.07, -0.22, -Math.PI / 2 - 0.2, 0, 0, 0.92, 1, 0.8), '#17132a');
    for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.06, 0.17, 3), mat4(s * 0.068, 0.108, -0.235, -Math.PI / 2 - 0.2, s * -0.5, 0, 1, 1, 0.16), ch.trim, 0.25, true);
    const r = ribbon('#1a1530', ch.trim, 0.52, 0.02);
    return { shell, line, head: b.build(), flops: [-0.075, -0.027, 0.027, 0.075].map((x, i) => ({ geo: r, pos: [x, -0.07 + (i % 2) * 0.03, -0.14], out: x * 5 })) };
  },
  // 黑棘：龐克棘冠、肩刺
  thorn(ch) {
    const shell = '#15121c';
    const line = (x, y, z) => (Math.abs(x) < 0.03 && y > 0.02 ? ch.hull : y < -0.07 ? ch.hull : null);
    const b = helmet(ch);
    for (let i = 0; i < 7; i++) {
      const a = 0.62 - i * 0.36;
      const d = [Math.cos(a), Math.sin(a)];
      const y = Math.cos(a - 0.05);
      const z = Math.sin(a - 0.05);
      void d;
      cone(b, [0, y * 0.14, z * 0.165], [0, y * (0.27 - Math.abs(i - 3) * 0.012), z * 0.27 - 0.06], 0.021, i % 2 ? ch.hull : '#c4b2ff', 5);
      for (const s of [-1, 1]) if (i > 0 && i < 6) cone(b, [s * 0.05, y * 0.13, z * 0.16], [s * 0.1, y * 0.215, z * 0.235 - 0.05], 0.015, ch.hull, 5);
    }
    return {
      shell,
      line,
      head: b.build(),
      flops: [],
      armor(t) {
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) cone(t, [s * (0.17 + i * 0.03), 0.5 - i * 0.03, -0.02], [s * (0.25 + i * 0.055), 0.6 - i * 0.055, -0.08], 0.022, i % 2 ? ch.hull : '#c4b2ff', 5);
      },
    };
  },
  // 橫行：雙角、鉗形臂甲
  crab(ch) {
    const shell = ch.hull;
    const line = (x, y, z) => (y < -0.035 && z > 0 ? ch.carbon : Math.abs(x) < 0.016 && y > 0.04 ? ch.carbon : Math.abs(x) > 0.09 && y < 0.01 ? ch.carbon : null);
    const b = helmet(ch);
    for (const s of [-1, 1]) {
      cone(b, [s * 0.07, 0.115, 0.03], [s * 0.15, 0.22, 0.02], 0.026, ch.carbon, 8);
      cone(b, [s * 0.148, 0.215, 0.02], [s * 0.105, 0.3, 0.05], 0.013, '#ff4a22', 8, 0.3);
      b.ball(0.02, mat4(s * 0.148, 0.216, 0.02), ch.carbon, 0, 8, 6);
    }
    return {
      shell,
      line,
      head: b.build(),
      flops: [],
      claw: true,
      armor(t) {
        for (const s of [-1, 1]) t.add(new THREE.SphereGeometry(0.1, 12, 6, 0, 6.3, 0, 1.5), mat4(s * 0.2, 0.44, -0.01, 0, 0, s * -0.7, 0.9, 0.8, 1.15), ch.hull);
      },
    };
  },
};

function handGeometry(ch, claw) {
  const b = new Builder();
  b.ball(0.046, mat4(0, 0, 0, 0, 0, 0, 0.9, 0.85, 1.25), ch.carbon, 0, 10, 8);
  b.box(0.07, 0.022, 0.05, mat4(0, 0.034, 0.02, 0.2), claw ? ch.hull : ch.trim);
  if (claw) {
    b.add(new THREE.ConeGeometry(0.04, 0.19, 4), mat4(0.02, 0.05, 0.12, Math.PI / 2 - 0.12, 0.12, 0, 0.55, 1, 1), ch.hull, 0, true);
    b.add(new THREE.ConeGeometry(0.03, 0.14, 4), mat4(-0.028, 0.015, 0.11, Math.PI / 2 + 0.12, -0.12, 0, 0.55, 1, 1), ch.carbon, 0, true);
  }
  return b.build();
}

function torsoGeometry(ch, r) {
  const b = new Builder();
  // 背部護甲與導流背囊
  b.add(new THREE.CylinderGeometry(0.115, 0.075, 0.3, 6, 1), mat4(0, 0.29, -0.108, 0, Math.PI / 6, 0, 1, 1, 0.42), ch.carbon, 0, true);
  b.add(new THREE.SphereGeometry(1, 14, 10), mat4(0, 0.49, -0.085, 0.5, 0, 0, 0.062, 0.1, 0.055), ch.carbon);
  b.box(0.012, 0.13, 0.01, mat4(0, 0.14, -0.135, 0.12), ch.neon, 1.2);
  b.add(new THREE.TorusGeometry(0.062, 0.014, 6, 18), mat4(0, 0.56, 0, Math.PI / 2), ch.carbon);
  r.armor?.(b);
  return b.build();
}

function legsGeometry(ch) {
  const b = new Builder();
  // 儀表座（第一人稱會換成完整座艙，所以跟著雙腿一起隱藏）
  b.box(0.3, 0.13, 0.05, mat4(0, 0.84, 0.37, 0.5), ch.carbon);
  b.box(0.24, 0.085, 0.006, mat4(0, 0.855, 0.343, 0.5), ch.neon, 0.9);
  b.box(0.34, 0.012, 0.1, mat4(0, 0.905, 0.38, 0.16), ch.hull);
  b.ball(0.135, mat4(0, 0.665, -0.46, 0, 0, 0, 1.12, 0.82, 1.05), ch.suit, 0, 16, 10);
  for (const s of [-1, 1]) {
    b.rod([s * 0.085, 0.65, -0.45], [s * 0.235, 0.6, -0.02], 0.088, ch.suit, 12, 0, 0.066);
    b.ball(0.068, mat4(s * 0.235, 0.6, -0.02), ch.suit, 0, 12, 8);
    b.add(new THREE.CylinderGeometry(0.036, 0.055, 0.05, 6), mat4(s * 0.255, 0.63, 0.03, 0.9, 0, s * -0.3), ch.hull, 0, true);
    b.rod([s * 0.235, 0.6, -0.02], [s * 0.345, 0.25, -0.3], 0.062, ch.suit, 12, 0, 0.047);
    // 賽車靴
    b.rod([s * 0.31, 0.36, -0.21], [s * 0.352, 0.17, -0.33], 0.058, ch.carbon, 12, 0, 0.05);
    b.box(0.1, 0.06, 0.27, mat4(s * 0.36, 0.135, -0.25), ch.carbon);
    b.box(0.104, 0.018, 0.15, mat4(s * 0.36, 0.165, -0.2), ch.trim);
    b.box(0.06, 0.02, 0.16, mat4(s * 0.192, 0.675, -0.22, 0.1, s * 0.34, s * -0.3), ch.hull);
  }
  return b.build();
}

const cache = new Map();
let shared;
function charGeos(ch) {
  shared ??= { livery: liveryGeometry(), back: backGeometry(), torso: skin(torsoPos, 36, 22, 512, 512, 512, 512), shell: skin(helmPos, 48, 32, 0, 512, 512, 512), visor: visorGeometry() };
  if (!cache.has(ch.id)) {
    const r = RIDERS[ch.gear](ch);
    const up = new Builder().cyl(0.05, 0.064, 1, 12, null, ch.suit).build();
    const low = new Builder().cyl(0.036, 0.05, 1, 12, null, ch.hull).build();
    cache.set(ch.id, { hull: hullGeometry(ch), bars: barGeometry(ch), torso: torsoGeometry(ch, r), legs: legsGeometry(ch), hand: handGeometry(ch, r.claw), gloves: [-1, 1].map((s) => gloveGeometry(ch, s)), sleeve: sleeveGeometry(ch), up, low, r });
  }
  return cache.get(ch.id);
}

const flameGeo = new THREE.CylinderGeometry(0.02, 0.098, 1, 14, 6, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2);
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q0 = new THREE.Quaternion();

export class SkiView {
  /** 名牌只在比賽中顯示，標題與選角畫面要乾淨 */
  static tags = false;

  constructor(ch, { ghost = false } = {}) {
    this.char = ch;
    this.ghost = ghost;
    const g = charGeos(ch);
    const G = ghost ? ghostMat : gloss;
    const S = ghost ? ghostMat : soft;
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    const mesh = (geo, m, parent) => {
      const o = new THREE.Mesh(geo, m);
      parent.add(o);
      return o;
    };
    this.hull = mesh(g.hull, G, this.root);
    const L = ghost ? ghostMat : livery(ch).mat;
    if (!ghost) mesh(shared.livery, L, this.root);
    this.legs = mesh(g.legs, S, this.root);
    this.bars = mesh(g.bars, S, this.root);
    this.bars.position.set(0, 0.86, 0.26);
    this.torso = new THREE.Group();
    this.torso.rotation.order = 'YXZ';
    this.torso.position.set(0, 0.68, -0.44);
    this.root.add(this.torso);
    mesh(g.torso, S, this.torso);
    mesh(shared.torso, L, this.torso);
    if (!ghost) mesh(shared.back, L, this.torso);
    this.head = new THREE.Group();
    this.head.rotation.order = 'YXZ';
    this.head.position.set(0, 0.665, 0.045);
    this.torso.add(this.head);
    mesh(g.r.head, G, this.head);
    mesh(shared.shell, L, this.head);
    if (!ghost) mesh(shared.visor, chrome(ch), this.head);
    this.flops = g.r.flops.map((f) => {
      const m = mesh(f.geo, S, this.head);
      m.position.set(...f.pos);
      m.userData = f;
      return m;
    });
    this.tails = (g.r.tails ?? []).map((f) => {
      const m = mesh(f.geo, S, this.torso);
      m.position.set(...f.pos);
      m.userData = f;
      return m;
    });
    this.arms = [-1, 1].map((s) => ({
      s,
      up: mesh(g.up, S, this.root),
      low: mesh(g.low, S, this.root),
      hand: mesh(g.hand, S, this.root),
    }));
    // 氮氣火焰
    if (!ghost) {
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
      this.flames = [-1, 1].map((s) => {
        const m = mesh(flameGeo, this.flameMat, this.root);
        m.position.set(s * 0.31, 0.16, -1.58);
        m.renderOrder = 7;
        m.visible = false;
        return m;
      });
    }
    this.fp = false;
    this.flame = 0;
    this.lean = 0;
    this.look = 0;
    this.crouch = 0;
    this.bump = 0;
    this.cheer = 0;
    this.up = new THREE.Vector3(0, 1, 0);
  }

  addTag(font) {
    const ch = this.char;
    const tex = canvasTexture(256, 72, (g, w, h) => {
      g.transform(1, 0, -0.22, 1, 14, 0);
      g.fillStyle = 'rgba(10,14,18,.86)';
      g.fillRect(6, 6, w - 24, h - 20);
      g.fillStyle = ch.color;
      g.fillRect(6, 6, 20, h - 20);
      g.fillStyle = '#fff';
      g.font = `900 36px ${font}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(ch.name, w / 2 + 12, h / 2 - 3, w - 70);
    });
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, sizeAttenuation: true }));
    this.tag.scale.set(1.9, 0.53, 1);
    this.tag.position.set(0, 2.55, 0);
    this.tag.renderOrder = 9;
    this.root.add(this.tag);
  }

  /** 第一人稱：藏起自己的身體，換成近看用的手套與前臂 */
  setFirstPerson(on) {
    if (this.fp === on) return;
    this.fp = on;
    const g = charGeos(this.char);
    this.torso.visible = this.legs.visible = !on;
    this.arms.forEach((a, i) => {
      a.up.visible = !on;
      a.hand.geometry = on ? g.gloves[i] : g.hand;
      a.low.geometry = on ? g.sleeve : g.low;
    });
  }

  setPose(p, q) {
    this.root.position.copy(p);
    this.root.quaternion.copy(q);
  }

  /** ski 為模擬物件；alpha 為固定步長的插值比例 */
  update(ski, alpha, dt, t) {
    const r = this.root;
    r.position.set(lerp(ski.pp.x, ski.p.x, alpha), lerp(ski.pp.y, ski.p.y, alpha), lerp(ski.pp.z, ski.p.z, alpha));
    r.quaternion.copy(ski.pq).slerp(q0.copy(ski.q), alpha);
    this.animate(
      {
        steer: ski.steer,
        drift: ski.drift,
        speed: ski.speed,
        nitro: ski.nitroOn ? 1 : ski.mini > 0 ? 0.6 : 0,
        air: ski.airborne,
        vy: ski.v.y,
        stun: ski.stun,
        level: ski.driftLevel,
        finished: ski.finished,
      },
      dt,
      t,
    );
    if (this.tag) {
      const d = v1.copy(r.position).sub(this.camPos ?? r.position).length();
      this.tag.material.opacity = (SkiView.tags ? 1 : 0) * clamp((d - 9) / 5, 0, 1) * clamp((140 - d) / 30, 0, 1);
      this.tag.visible = this.tag.material.opacity > 0.02;
      const k = clamp(d / 26, 0.62, 2.1);
      this.tag.scale.set(1.9 * k, 0.53 * k, 1);
    }
    // 重置後的無敵時間：閃爍
    r.visible = ski.ghost > 0 && !this.fp ? Math.sin(t * 34) > -0.25 : true;
  }

  animate(s, dt, t) {
    const k = 1 - Math.exp(-dt * 9);
    const sp = clamp(s.speed / 34, 0, 1.3);
    this.lean = lerp(this.lean, s.steer * 0.3 * sp + s.drift * 0.22, k);
    this.look = lerp(this.look, -s.steer * 0.35 - s.drift * 0.25, k);
    this.crouch = lerp(this.crouch, s.nitro > 0.5 ? 0.42 : s.air ? -0.12 : 0.1 + sp * 0.12, k);
    this.bump = lerp(this.bump, clamp(-s.vy * 0.02, -0.1, 0.12), 1 - Math.exp(-dt * 14));
    this.cheer = lerp(this.cheer, s.finished ? 1 : 0, 1 - Math.exp(-dt * 3));
    const id = this.char.id.charCodeAt(0);
    const { torso, head, bars } = this;
    const tilt = 0.74 + this.crouch * 0.62 - this.cheer * 0.62 + s.stun * 0.25 * Math.sin(t * 40);
    torso.rotation.set(tilt, this.look * 0.22, this.lean * 1.05);
    torso.position.set(-this.lean * 0.3, 0.68 + this.bump + this.cheer * 0.03, -0.44);
    head.rotation.set(-tilt * 0.86 + 0.06, this.look, -this.lean * 0.8 + s.stun * 0.2 * Math.sin(t * 33));
    bars.rotation.y = -s.steer * (this.fp ? 0.24 : 0.42); // 第一人稱轉小一點，手才不會蓋到儀表
    this.flops.forEach((f, i) => {
      const u = f.userData;
      const w = Math.sin(t * (13 + i * 1.7) + i * 2 + id) * 0.16 * sp;
      f.rotation.set(-0.85 + Math.min(sp, 1) * 0.8 + w * 1.2 - this.bump * 3, u.out * -0.25 + w * 0.6 - this.lean * 0.5, 0);
    });
    this.tails.forEach((f, i) => {
      const w = Math.sin(t * (9 + i * 1.3) + i * 2.4) * 0.13 * (0.4 + sp);
      f.rotation.set(-tilt + (sp < 0.4 ? -0.7 + sp * 1.75 : 0) + w, f.userData.out * -0.1 + w * 0.7 - this.lean * 0.6, 0);
    });
    torso.updateMatrix();
    bars.updateMatrix();
    for (const a of this.arms) {
      v1.set(a.s * 0.195, 0.45, 0.005).applyMatrix4(torso.matrix);
      v2.set(a.s * 0.335, 0.085, -0.075).applyMatrix4(bars.matrix);
      if (this.cheer > 0.02 && a.s === 1) {
        v3.set(a.s * 0.3, 1.72 + Math.sin(t * 9) * 0.05, -0.2);
        v2.lerp(v3, this.cheer);
      }
      v3.addVectors(v1, v2).multiplyScalar(0.5);
      v3.x += a.s * 0.15;
      v3.y += 0.015 * (1 - this.cheer);
      v3.z -= 0.05;
      if (this.fp) v3.set(a.s * 0.39 - this.lean * 0.06, 0.7 - this.flame * 0.06, -0.05 + this.flame * 0.03); // 手肘收在手的正下方，畫面只留一小段前臂
      stretch(a.up, v1, v3);
      stretch(a.low, v3, v2);
      a.hand.position.copy(v2);
      a.hand.rotation.set(this.fp ? -0.05 - this.bump * 2 : -0.2, a.s * -0.15 + bars.rotation.y, 0);
      if (this.fp) stretch(a.low, v3, v1.set(0, 0.026, -0.058).applyEuler(a.hand.rotation).add(v2));
    }
    if (this.flames) {
      this.flame = lerp(this.flame, s.nitro, 1 - Math.exp(-dt * 16));
      const on = this.flame > 0.03;
      this.flameU.uP.value = this.flame;
      this.flameU.uCol.value.set(s.nitro === 0.6 ? '#ffab2e' : '#2be0ff');
      for (const f of this.flames) f.visible = on;
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.flameMat?.dispose();
    if (this.tag) {
      this.tag.material.map.dispose();
      this.tag.material.dispose();
    }
  }
}
