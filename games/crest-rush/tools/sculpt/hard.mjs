// 硬表面零件：車床、擠出、管線、倒角方塊、貼花。邊緣銳利、法線乾淨，跟 sdf.mjs 的圓潤雕塑搭配使用。
import * as THREE from '../../node_modules/three/build/three.module.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from '../../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

const { PI, sin, cos, hypot, abs, max, min } = Math;
const strip = (g) => {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  return g;
};
/** 依夾角決定哪裡是稜線；smooth = false 時整塊重算 */
const crease = (g, a = 0.62) => {
  g = strip(g);
  g.deleteAttribute('normal');
  g = g.index ? g.toNonIndexed() : g;
  return mergeVertices(toCreasedNormals(g, a), 1e-5);
};
export const join = (...gs) => mergeGeometries(gs.flat().map((g) => (g.index ? g : mergeVertices(g))), false);
export const T = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)));
const flip = (g) => {
  const m = g.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
  const i = m.index.array;
  for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]];
  return m;
};
/** 左右各一個 */
export const S = (g) => join(g, flip(g));
/** 繞 Y、Z、X 軸車出來的零件；profile = [[半徑, 高]…]，由下往上走外側 */
export const lathe = (p, seg = 28, a = 0.62) => crease(new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(max(r, 1e-5), y)), seg), a);
export const latheZ = (...a) => lathe(...a).rotateX(PI / 2);
export const latheB = (...a) => lathe(...a).rotateX(-PI / 2);
export const latheX = (...a) => lathe(...a).rotateZ(-PI / 2);
export const cyl = (r, h, seg = 20, bev = 0.006) => lathe([[0, -h / 2], [r - bev, -h / 2], [r, -h / 2 + bev], [r, h / 2 - bev], [r - bev, h / 2], [0, h / 2]], seg, 0.5);
export const ball = (r, w = 20, h = 14) => mergeVertices(strip(new THREE.SphereGeometry(r, w, h)));
export const pill = (r, l, c = 6, s = 14) => mergeVertices(strip(new THREE.CapsuleGeometry(r, l, c, s)));
export const torus = (R, r, s = 32, t = 10, arc = PI * 2) => mergeVertices(strip(new THREE.TorusGeometry(R, r, t, s, arc)));
/** 倒角方塊：44 個面，邊緣會反光 */
export function box(w, h, d, b = 0.012) {
  b = min(b, w / 2.01, h / 2.01, d / 2.01);
  const s = new THREE.Shape();
  const [x, y] = [w / 2 - b, h / 2 - b];
  s.moveTo(-x, -y - 1e-6);
  [[x, -y], [x, y], [-x, y], [-x, -y]].forEach(([a, c]) => s.lineTo(a, c));
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  return crease(g, 0.3);
}
/** 圓潤的墊子 */
export function pad(w, h, d, r, n = 5) {
  const g = new THREE.BoxGeometry(1, 1, 1, n * 2, n * 2, n * 2);
  const p = g.attributes.position;
  const e = [w / 2 - r, h / 2 - r, d / 2 - r];
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).multiplyScalar(2);
    const f = (q) => Math.sign(q) * (abs(q) ** 0.75);
    v.set(f(v.x) * w * 0.5, f(v.y) * h * 0.5, f(v.z) * d * 0.5);
    c.set(max(-e[0], min(e[0], v.x)), max(-e[1], min(e[1], v.y)), max(-e[2], min(e[2], v.z)));
    v.sub(c).normalize().multiplyScalar(r).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return crease(g, 1.2);
}
const shape = (pts) => {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return s;
};
/** 2D 輪廓擠出，厚度 d、倒角 b，正面朝 +Z、背面在 z = 0 */
export function ext(pts, d, b = 0.006, holes = [], seg = 2) {
  const s = shape(pts);
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(s, { depth: max(1e-4, d - 2 * b), bevelEnabled: b > 0, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: seg, curveSegments: 1 });
  g.translate(0, 0, b);
  return crease(g, 0.55);
}
/** 沿路徑的管子；r 可以是函式 r(t) */
export function tube(pts, r, seg = 40, rad = 10, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed);
  const R = typeof r === 'function' ? r : () => r;
  const g = new THREE.TubeGeometry(c, seg, 1, rad, closed);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const o = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    c.getPointAt(i / seg, o);
    const k = R(i / seg);
    for (let j = 0; j <= rad; j++) {
      const q = i * (rad + 1) + j;
      v.fromBufferAttribute(p, q).sub(o).multiplyScalar(k).add(o);
      p.setXYZ(q, v.x, v.y, v.z);
    }
  }
  const parts = [mergeVertices(strip(g), 1e-6)];
  if (!closed) for (const t of [0, 1]) if (R(t) > 0.004) parts.push(T(ball(R(t), rad, 6), ...c.getPointAt(t).toArray()));
  return join(parts);
}
export const helix = (r, h, turns, wire, n = 90) => tube(Array.from({ length: n }, (_, i) => { const a = (i / (n - 1)) * turns * 2 * PI; return [cos(a) * r, (i / (n - 1) - 0.5) * h, sin(a) * r]; }), wire, n, 6);
/** 參數曲面 fn(u, v) → [x, y, z]；雙面，厚度 th */
export function sheet(fn, nu, nv, th = 0.006, one = 0) {
  const mk = (s) => {
    const pos = [];
    const nor = [];
    const idx = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const [u, v] = [i / nu, j / nv];
        const e = 1e-3;
        const p = fn(u, v);
        const a = fn(min(1, u + e), v).map((q, k) => q - fn(max(0, u - e), v)[k]);
        const b = fn(u, min(1, v + e)).map((q, k) => q - fn(u, max(0, v - e))[k]);
        const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const l = (hypot(...n) || 1) * s;
        pos.push(p[0] + (n[0] / l) * th * 0.5, p[1] + (n[1] / l) * th * 0.5, p[2] + (n[2] / l) * th * 0.5);
        nor.push(n[0] / l, n[1] / l, n[2] / l);
        if (i < nu && j < nv) {
          const q = j * (nu + 1) + i;
          s > 0 ? idx.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1) : idx.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2);
        }
      }
    return raw(pos, nor, idx);
  };
  return one ? mk(one) : join(mk(1), mk(-1)); // one = ±1：只要單面
}
const raw = (pos, nor, idx) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
};
/** 一片葉子：風箏形，兩面各兩個三角形。躺在 XZ 平面，從原點往 +Z 長 */
export const kite = (w, m, h, bend = 0) => {
  const p = [0, 0, 0, w, bend, m, 0, 0, h, -w, bend, m];
  return raw([...p, ...p], [...Array(4).fill([0, 1, 0]), ...Array(4).fill([0, -1, 0])].flat(), [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7]);
};
const gradN = (F, p) => {
  const e = 0.003;
  const [x, y, z] = p;
  const g = [F(x + e, y, z) - F(x - e, y, z), F(x, y + e, z) - F(x, y - e, z), F(x, y, z + e) - F(x, y, z - e)];
  const l = hypot(...g) || 1;
  return g.map((v) => v / l);
};
/** 從 o 沿 d 打到表面 */
export function cast(F, o, d) {
  let t = 0;
  let p = o;
  for (let i = 0; i < 90; i++) {
    p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
    const s = F(...p);
    if (s < 3e-4) break;
    t += max(6e-4, s * 0.8);
    if (t > 2.5) return null;
  }
  return p;
}
function wrap(F, uv, tri, place, lift) {
  const pos = [];
  const nor = [];
  const ok = uv.map(([u, v]) => {
    const [o, d] = place(u, v);
    const p = cast(F, o, d);
    const n = p ? gradN(F, p) : [0, 1, 0];
    const q = p ?? o;
    pos.push(q[0] + n[0] * lift, q[1] + n[1] * lift, q[2] + n[2] * lift);
    nor.push(...n);
    return !!p;
  });
  const idx = [];
  const P = (i) => pos.slice(i * 3, i * 3 + 3);
  for (const [a, b, c] of tri) {
    if (!ok[a] || !ok[b] || !ok[c]) continue;
    const [A, B, C] = [P(a), P(b), P(c)];
    const u = B.map((v, k) => v - A[k]);
    const w = C.map((v, k) => v - A[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    n[0] * nor[a * 3] + n[1] * nor[a * 3 + 1] + n[2] * nor[a * 3 + 2] >= 0 ? idx.push(a, b, c) : idx.push(a, c, b);
  }
  return raw(pos, nor, idx);
}
/** 貼花：2D 輪廓貼到曲面上，邊緣永遠銳利。place(u, v) → [起點, 方向] */
export function decal(F, outline, place, { rings = 4, lift = 0.0055, seg = 0.03 } = {}) {
  const pts = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length];
    const n = max(1, Math.ceil(hypot(q[0] - p[0], q[1] - p[1]) / seg));
    for (let k = 0; k < n; k++) pts.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
  const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
  const uv = [c];
  const tri = [];
  const n = pts.length;
  for (let r = 1; r <= rings; r++) for (const p of pts) uv.push([c[0] + ((p[0] - c[0]) * r) / rings, c[1] + ((p[1] - c[1]) * r) / rings]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tri.push([0, 1 + i, 1 + j]);
    for (let r = 1; r < rings; r++) {
      const [a, b] = [1 + (r - 1) * n, 1 + r * n];
      tri.push([a + i, b + i, b + j], [a + i, b + j, a + j]);
    }
  }
  return wrap(F, uv, tri, place, lift);
}
/** 貼在表面上的帶狀色塊 */
export function band(F, nu, nv, place, lift = 0.003) {
  const uv = [];
  const tri = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      uv.push([i / nu, j / nv]);
      if (i < nu && j < nv) {
        const q = j * (nu + 1) + i;
        tri.push([q, q + 1, q + nu + 1], [q + 1, q + nu + 2, q + nu + 1]);
      }
    }
  return wrap(F, uv, tri, place, lift);
}
/** 沿表面走的滾邊／飾條：pts 為 [起點, 方向] 的陣列 */
export function trim(F, rays, r, { closed = false, seg = 60, rad = 8, sink = 0 } = {}) {
  const pts = rays.map(([o, d]) => cast(F, o, d)).filter(Boolean).map((p) => (sink ? p.map((v, k) => v - gradN(F, p)[k] * sink) : p));
  return tube(pts, r, seg, rad, closed);
}
/** 貼著表面撒小東西：rays → 每點依法線擺一份 */
export function scatter(F, rays, g, lift = 0, spin = () => 0) {
  const up = new THREE.Vector3(0, 1, 0);
  return join(
    rays.map(([o, d], i) => {
      const p = cast(F, o, d);
      if (!p) return null;
      const n = new THREE.Vector3(...gradN(F, p));
      const q = new THREE.Quaternion().setFromUnitVectors(up, n).multiply(new THREE.Quaternion().setFromAxisAngle(up, spin(i)));
      return g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p).addScaledVector(n, lift), q, new THREE.Vector3(1, 1, 1)));
    }).filter(Boolean),
  );
}

/* ------------------------------------------------------------------ 輪廓 */
export const round = (n, f) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * PI; const r = f(a); return Array.isArray(r) ? r : [cos(a) * r, sin(a) * r]; });
export const oval = (rx, ry = rx, n = 28, x = 0, y = 0) => round(n, (a) => [x + cos(a) * rx, y + sin(a) * ry]);
export const star = (r, k = 0.5, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = PI / 2 + (i * PI) / n; const q = i % 2 ? r * k : r; return [cos(a) * q, sin(a) * q]; });
/** 圓角星星 */
export const puffStar = (r, n = 5, m = 50) => round(m, (a) => r * (0.76 + 0.24 * cos((a - PI / 2) * n)));
export const poly = (r, n, rot = 0) => Array.from({ length: n }, (_, i) => [cos((i / n) * 2 * PI + rot) * r, sin((i / n) * 2 * PI + rot) * r]);
export const heart = (r, n = 40) => round(n, (a) => [(r * 16 * sin(a) ** 3) / 17, (r * (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a))) / 17]).reverse();
export const rrect = (w, h, r, n = 5) => {
  const o = [];
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) { const a = ((a0 + i / n) * PI) / 2; o.push([sx * (w / 2 - r) + cos(a) * r, sy * (h / 2 - r) + sin(a) * r]); }
  return o;
};
/** 肉球：四趾一掌 */
export const pawPrint = (s) => [
  round(36, (a) => [cos(a) * (0.088 - 0.012 * max(0, sin(a))) * s, (sin(a) * 0.066 - 0.024 + (sin(a) < 0 ? 0.03 * Math.exp(-((cos(a) / 0.42) ** 2)) : 0)) * s]),
  ...[[-0.105, 0.058, 0.3], [-0.04, 0.108, 0.1], [0.04, 0.108, -0.1], [0.105, 0.058, -0.3]].map(([x, y, r]) => oval(0.028 * s, 0.039 * s, 18).map(([u, v]) => [x * s + u * cos(r) - v * sin(r), y * s + u * sin(r) + v * cos(r)])),
];
export const boneShape = (l, r) => {
  const o = [];
  const arc = (cx, cy, a0, a1) => { for (let i = 0; i <= 9; i++) { const a = a0 + ((a1 - a0) * i) / 9; o.push([cx + cos(a) * r, cy + sin(a) * r]); } };
  const h = r * 0.8;
  arc(l, h, -0.45, PI * 0.95 + 0.25);
  arc(-l, h, PI * 0.05 - 0.25, PI + 0.45);
  arc(-l, -h, PI - 0.45, PI * 1.95 + 0.25);
  arc(l, -h, PI * 1.05 - 0.25, PI * 2 + 0.45);
  return o;
};
/** 小魚：頭在 +x */
export const fishShape = (s) => {
  const o = [];
  for (let i = 0; i <= 22; i++) { const a = 2.62 - (5.24 * i) / 22; o.push([cos(a) * 0.15 * s, sin(a) * 0.085 * s]); }
  o.push([-0.235 * s, -0.085 * s], [-0.21 * s, 0], [-0.235 * s, 0.085 * s]);
  return o.reverse();
};

/** 把疏疏的輪廓點變成滑順的曲線（給 lathe 用） */
export const sleek = (p, n = 4) => p.flatMap((b, i) => {
  if (i === p.length - 1) return [b];
  const [a, c, d] = [p[max(0, i - 1)], p[i + 1], p[min(p.length - 1, i + 2)]];
  return Array.from({ length: n }, (_, k) => { const t = k / n; return [0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)); });
});
/** 糖果條紋：沿平面曲線繞 n 圈的螺旋帶，回傳 [單數條, 雙數條]，邊界剛好在格線上所以不會有鋸齒 */
export function stripes(pts, r, n, seg = 14) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const o = new THREE.Vector3();
  const t = new THREE.Vector3();
  const at = (a, q) => {
    const s = min(1, max(0, q));
    c.getPointAt(s, o);
    c.getTangentAt(s, t);
    o.addScaledVector(t, (q - s) * 0.01); // 端點外留一點點，法線才算得出來
    return [o.x + t.y * cos(a) * r, o.y - t.x * cos(a) * r, o.z + sin(a) * r];
  };
  const make = (k) => join(Array.from({ length: n + 2 }, (_, i) => i - 1).filter((i) => (i & 1) === k).map((i) => sheet((u, v) => at(u * 2 * PI, (i + v + u) / n), seg, 3, 0, -1)));
  return [make(0), make(1)];
}
