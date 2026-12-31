// 主角的雙手：骨架、姿勢、跟著鏡頭的晃動。所有姿勢都用右手的數字寫，左手自動鏡射
import * as THREE from 'three';
import { patch } from '../fx/env.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export async function loadHands(url = 'hands.bin') {
  const r = await fetch(url); if (!r.ok) throw new Error('hands ' + r.status); const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), M = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + n; const al = (v) => v + (4 - v % 4) % 4, { nv, ni } = M; const P = new Float32Array(buf, o, nv * 3); o += nv * 12; const N = new Int8Array(buf, o, nv * 4); o += nv * 4; const J = new Uint8Array(buf, o, nv * 4); o += nv * 4; const W = new Uint8Array(buf, o, nv * 4); o += nv * 4; const I = new Uint16Array(buf, o, ni);
  const g = new THREE.BufferGeometry(), k = new Float32Array(nv * 2); for (let i = 0; i < nv; i++) { const e = N[i * 4 + 3]; k[i * 2] = (e & 63) / 63; k[i * 2 + 1] = e > 63 ? 1 : 0; } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(k, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); M.geo = g; return M;
}
// 拿在手上的東西和手：影子只看烘好的遠景影子，走路時不會被自己的影子蓋住一閃一閃
export const FARONLY = () => THREE.ShaderChunk.lights_fragment_begin.replace('sv = sunShadow(sv, vFogWorld,', 'sv = farShadow(vFogWorld + uSun * 0.9); if (false) sv = sunShadow(sv, vFogWorld,');
// 皮膚、指甲、關節的紅潤、袖子的車線都在這裡畫，靠近看也不會糊
function handMat(M) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6 }); m.defines = { ...m.defines, NO_RING: 1 }; const v3 = (a) => `vec3(${a.map(v => v.toFixed(5)).join(',')})`; let nails = '', red = '';
  M.fg.forEach((f, i) => { const X = f.fr[2][0], Y = f.fr[2][1], Z = f.fr[2][2].map(v => -v), tip = f.p[3], r = f.r[3], c = tip.map((v, k) => v - Z[k] * r * 0.22 + Y[k] * r * 0.80); nails += `{ vec3 q = vB - ${v3(c)}; vec2 e = vec2(dot(q, ${v3(X)}) / ${(r * 0.70).toFixed(5)}, dot(q, ${v3(Z)}) / ${(r * 0.98).toFixed(5)}); float up = dot(q, ${v3(Y)}); float d = pow(pow(abs(e.x), 2.6) + pow(abs(e.y), 2.6), 1.0 / 2.6), w = fwidth(d) + 0.02; float a = (1.0 - smoothstep(1.0 - w, 1.0 + w, d)) * step(-0.004, up); nail = max(nail, a); moon = max(moon, a * smoothstep(0.72, 0.95, e.y)); rim = max(rim, (1.0 - smoothstep(1.0, 1.35, d)) * (1.0 - a) * step(-0.004, up)); }\n`; for (const [k, s, a] of [[3, 1.5, 1], [2, 1.05, 0.42], [1, 1.15, 0.42]]) red += `{ vec3 q = vB - ${v3(f.p[k])}; blush = max(blush, ${a.toFixed(2)} * exp(-dot(q, q) / ${((r * s) ** 2).toFixed(7)})); }\n`; if (i) red += `{ vec3 q = vB - ${v3(f.p[0].map((v, k) => v + (k === 1 ? 0.007 : 0)))}; blush = max(blush, 0.45 * exp(-dot(q, q) / 0.00006)); }\n`; });
  return patch(m, 'hand', sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aK; varying vec3 vB; varying vec2 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = position; vK = aK;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB; varying vec2 vK; float nail = 0.0, moon = 0.0, rim = 0.0, blush = 0.0;\n#ifndef USE_FOG\nuniform float uNight;\n#endif').replace('#include <color_fragment>', `
      { if (vK.y < 0.5) { ${nails}${red} vec3 sk = vec3(0.855, 0.545, 0.385); sk = mix(sk, vec3(0.86, 0.40, 0.30), blush * 0.52); sk = mix(sk, sk * vec3(1.02, 0.93, 0.90), (1.0 - smoothstep(-0.008, 0.004, vB.y)) * 0.6); vec3 nc = mix(vec3(0.90, 0.52, 0.45), vec3(0.95, 0.84, 0.76), moon); sk = mix(sk * (1.0 - 0.16 * rim), nc, nail); diffuseColor.rgb = sk * mix(vec3(0.62, 0.40, 0.36), vec3(1.0), smoothstep(0.1, 0.85, vK.x)); }
        else { float t = vB.z - 0.016, a = atan(vB.y, vB.x); vec3 c = vec3(0.90, 0.50, 0.055); float st = (1.0 - smoothstep(0.0002, 0.0006, abs(t - 0.024))) * step(0.35, fract(a * 15.0)) + (1.0 - smoothstep(0.0002, 0.0006, abs(t - 0.0052))) * step(0.35, fract(a * 15.0)); c = mix(c, vec3(1.0, 0.86, 0.55), st * 0.85); c *= 1.0 - 0.22 * (1.0 - smoothstep(0.0006, 0.0024, abs(t - 0.031))); diffuseColor.rgb = c * mix(0.42, 1.0, smoothstep(0.1, 0.8, vK.x)); } }`)
      .replace('#include <lights_fragment_begin>', FARONLY()).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vK.y > 0.5 ? 0.36 : mix(0.58, 0.20, nail);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if (vK.y < 0.5) { float nv = saturate(dot(normal, normalize(vViewPosition))); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.12, 0.04, 0.022) * (0.6 + 0.9 * (1.0 - nv)); } reflectedLight.indirectDiffuse *= mix(0.55, 1.0, vK.x); reflectedLight.indirectDiffuse += diffuseColor.rgb * RECIPROCAL_PI * vec3(1.0, 0.74, 0.48) * 1.5 * uNight;'); });
}
// ---- 手指姿勢 ---- 每根手指 [根部彎、左右張、中節彎、末節彎]，拇指 [往掌心收、往外張、中節、末節]
const F5 = (t, a, b, c, d) => [...t, ...a, ...b, ...c, ...d], cu = (c, s = 0) => [1.42 * c, s, 1.72 * c, 1.05 * c];
export const GRIP = {
  relax: F5([0.18, 0.05, 0.18, 0.25], cu(0.17, -0.02), cu(0.23), cu(0.28), cu(0.33, 0.03)),
  open: F5([-0.10, 0.22, -0.05, -0.05], cu(0.02, -0.10), cu(0.02, -0.01), cu(0.03, 0.08), cu(0.05, 0.16)),
  flat: F5([0.10, 0.02, 0.08, 0.05], cu(0.03, 0.07), cu(0.02, 0.02), cu(0.03, -0.04), cu(0.05, -0.10)),
  soft: F5([0.30, 0.02, 0.26, 0.34], cu(0.40, -0.02), cu(0.46), cu(0.50), cu(0.54, 0.03)),
  loose: F5([0.34, -0.10, 0.42, 0.46], cu(0.60, -0.02), cu(0.67), cu(0.70), cu(0.72, 0.03)),
  fist: F5([0.34, -0.34, 0.62, 0.70], cu(0.96), cu(0.98), cu(0.98), cu(0.96)),
  point: F5([0.42, -0.30, 0.60, 0.62], [0.10, 0, 0.12, 0.08], cu(0.88), cu(0.92), cu(0.92)),
  pinch: F5([0.52, 0.02, 0.22, 0.30], [0.78, 0, 0.72, 0.30], cu(0.40), cu(0.36), cu(0.36)),
  hold: F5([0.42, 0.16, 0.22, 0.30], cu(0.40, -0.03), cu(0.43), cu(0.46), cu(0.50)),
  ball: F5([0.10, 0.26, 0.12, 0.16], [0.30, -0.16, 0.34, 0.24], [0.32, -0.04, 0.34, 0.24], [0.33, 0.08, 0.36, 0.26], [0.34, 0.22, 0.38, 0.28]),
  cup: F5([0.34, 0.02, 0.10, 0.10], [0.42, 0.06, 0.34, 0.20], [0.40, 0.02, 0.36, 0.20], [0.42, -0.03, 0.36, 0.20], [0.44, -0.10, 0.38, 0.20]),
  peace: F5([0.55, -0.34, 0.60, 0.60], [0.02, -0.17, 0.03, 0.02], [0.02, 0.15, 0.03, 0.02], cu(0.93), cu(0.92)),
  pat: F5([0.12, 0.10, 0.10, 0.08], [0.20, -0.06, 0.16, 0.10], [0.20, 0, 0.16, 0.10], [0.22, 0.05, 0.18, 0.10], [0.24, 0.12, 0.20, 0.12]),
};
const Zv = new THREE.Vector3(0, 0, 1), eq = new THREE.Euler(), qr = new THREE.Quaternion();
export const qe = (x, y, z, w = 0, o = new THREE.Quaternion()) => { o.setFromEuler(eq.set(x, y, z, 'YXZ')); return w ? o.premultiply(qr.setFromAxisAngle(Zv, w)) : o; }; // x 指尖往上、y 往內轉、z 翻掌（負：手心朝內，-π 手心朝上）、w 整隻手在畫面上左右歪
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qh = new THREE.Quaternion(), e1 = new THREE.Euler(), a1 = V(), a2 = V(), a3 = V(), m4 = new THREE.Matrix4(), XA = V(1, 0, 0), YA = V(0, 1, 0);
class Hand {
  constructor(M, mat, side) { // side: 1 右、-1 左
    this.side = side; this.root = new THREE.Group(); this.root.scale.x = side; const B = this.b = Array.from({ length: 17 }, () => new THREE.Bone()); this.bq = []; M.fg.forEach((f, i) => { let pq = new THREE.Quaternion(), pp = V(); f.fr.forEach((fr, j) => { const b = B[2 + i * 3 + j], q = new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(V(...fr[0]), V(...fr[1]), V(...fr[2]))), p = V(...f.p[j]), c = pq.clone().invert(); (j ? B[1 + i * 3 + j] : B[1]).add(b); b.position.copy(p.clone().sub(pp).applyQuaternion(c)); this.bq[2 + i * 3 + j] = c.multiply(q); b.quaternion.copy(this.bq[2 + i * 3 + j]); pq = q; pp = p; }); });
    const mesh = this.mesh = new THREE.SkinnedMesh(M.geo, mat); mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.noFar = true; mesh.add(B[0], B[1]); this.root.add(mesh); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(B), new THREE.Matrix4()); mesh.bindMode = 'attached';
    this.f = Float32Array.from(GRIP.relax); this.ft = GRIP.relax; this.p = V(0.2, -0.3, -0.4); this.v = V(); this.pt = V(0.2, -0.3, -0.4); this.q = new THREE.Quaternion(); this.qt = new THREE.Quaternion(); this.elbow = V(0.27, -0.50, 0.06); this.k = 90; this.w = V();
  }
  fingers() { const f = this.f, B = this.b; for (let i = 0; i < 5; i++) { const o = i * 4, b0 = 2 + i * 3; q1.setFromAxisAngle(YA, -f[o + 1]); q2.setFromAxisAngle(XA, -f[o]); B[b0].quaternion.copy(this.bq[b0]).multiply(q1).multiply(q2); B[b0 + 1].quaternion.copy(this.bq[b0 + 1]).multiply(q2.setFromAxisAngle(XA, -f[o + 2])); B[b0 + 2].quaternion.copy(this.bq[b0 + 2]).multiply(q2.setFromAxisAngle(XA, -f[o + 3])); } }
  // 手腕、手掌、前臂：前臂永遠指向畫面外的手肘
  pose() { const B = this.b, z = a1.copy(this.elbow).sub(this.p).normalize(); a2.set(0, 1, 0).applyQuaternion(this.q); a2.lerp(YA, 0.45); a2.addScaledVector(z, -a2.dot(z)).normalize(); a3.crossVectors(a2, z); m4.makeBasis(a3, a2, z); B[0].position.copy(this.p); B[0].quaternion.setFromRotationMatrix(m4); B[0].scale.z = Math.max(1, this.elbow.distanceTo(this.p) / 0.54); B[1].position.copy(this.p); B[1].quaternion.copy(this.q); this.fingers(); }
  update(dt) { // 位置用彈簧，會有一點點衝過頭再回來的感覺
    const n = dt > 0.02 ? 2 : 1, h = dt / n; for (let i = 0; i < n; i++) { const c = 2 * Math.sqrt(this.k) * 0.78; a1.copy(this.pt).sub(this.p).multiplyScalar(this.k).addScaledVector(this.v, -c); this.v.addScaledVector(a1, h); this.p.addScaledVector(this.v, h); } const s = 1 - Math.exp(-dt * Math.sqrt(this.k) * 1.35); this.q.slerp(this.qt, s); for (let i = 0; i < 20; i++) this.f[i] += (this.ft[i] - this.f[i]) * Math.min(1, s * 1.1); this.pose(); }
  snap() { this.p.copy(this.pt); this.v.set(0, 0, 0); this.q.copy(this.qt); this.f.set(this.ft); this.pose(); }
}
export function createHandRig(M) { const mat = handMat(M), g = new THREE.Group(), R = new Hand(M, mat, 1), L = new Hand(M, mat, -1); g.add(R.root, L.root); g.userData.noFar = true; return { g, R, L, mat, M }; }

// ---- 第一人稱：平常的晃動＋一段一段的動作 ----
const HOLD = {
  ball: { R: { p: [0.150, -0.285, -0.44], r: [0.34, 0.10, -1.42], g: 'ball' }, L: { p: [0.150, -0.285, -0.44], r: [0.34, 0.10, -1.42], g: 'ball' }, o: [0, -0.272, -0.540] },
  can: { R: { p: [0.135, -0.175, -0.40], r: [0.10, 0.30, -1.35], g: 'hold' }, on: 'R', off: [-0.006, -0.052, -0.070], q: [0, 0, 1.45] },
  caps: { R: { p: [0.075, -0.15, -0.36], r: [0.35, 0.30, -2.75], g: 'cup' }, on: 'R', off: [0, -0.060, -0.085], q: [0, 0, 0], up: 1 },
  baby: { R: { p: [0.185, -0.275, -0.47], r: [0.25, 0.35, -1.95], g: 'cup' }, L: { p: [0.185, -0.275, -0.47], r: [0.25, 0.35, -1.95], g: 'cup' }, o: [0, -0.40, -0.66] },
  phone: { R: { p: [0.112, -0.185, -0.31], r: [0.75, 0.42, -1.25], g: 'hold' }, L: { p: [0.112, -0.185, -0.31], r: [0.75, 0.42, -1.25], g: 'hold' }, o: [0, -0.118, -0.365] },
};
export function createHands(W, M) {
  const { scene, camera, site } = W, rig = createHandRig(M), g = rig.g, { R, L } = rig; g.matrixAutoUpdate = false; scene.add(g); const OFF = { palm: V(0, -0.026, -0.078), none: V() };
  { const inv = (B, x) => x.applyMatrix4(B); for (const [n, gr, bones] of [['tip', 'point', [[7, 0.0142]]], ['pinch', 'pinch', [[7, 0.012], [4, 0.012]]], ['fist', 'fist', [[6, 0], [9, 0], [12, 0], [15, 0]]]]) { R.pt.set(0, 0, 0); R.qt.identity(); R.ft = GRIP[gr]; R.elbow.set(0, 0, 0.5); R.snap(); R.root.updateMatrixWorld(true); const o = V(); for (const [b, l] of bones) o.add(inv(R.b[b].matrixWorld, V(0, 0, -l))); OFF[n] = o.divideScalar(bones.length); } OFF.hold = V(-0.006, -0.052, -0.070); OFF.ball = V(0, -0.024, -0.095); OFF.cup = V(0, -0.045, -0.085); }
  const S = { R: { h: R, s: 1, q: [], cur: null, t: 0, z: [] }, L: { h: L, s: -1, q: [], cur: null, t: 0, z: [] } }, H = { g, R, L, rig, OFF, HOLD, S, show: 0, want: 1, hold: null, left: null, busy: false, wrist: V(0, -999, 0) }, v = V(), v2 = V(), q = new THREE.Quaternion(), inv = new THREE.Matrix4();
  let lx = 0, ly = 0, py = null, pp = 0, wall = 0, land = 0, was = true, tm = 0, sw = 0; const rp = [0, 0, 0];
  const next = (c) => { c.cur = c.q.shift() || null; c.t = 0; if (c.cur) { if (c.cur.f && c.lead) c.cur.f(); } else if (c.done) { const f = c.done; c.done = null; f(); } };
  // 動作：每一格 {d 秒, p 畫面座標 或 at 世界座標的點, o 再偏一點, c 用手的哪裡去碰, r 角度, g 手勢, k 快慢, f 開始時要做的事, u 每幀更新}
  H.play = (side, keys, done) => { const l = side === 'B' ? ['R', 'L'] : [side]; l.forEach((n, i) => { const c = S[n]; c.q = keys.map(k => ({ ...k })); c.lead = !i; c.done = i ? null : done || null; next(c); }); };
  H.stop = () => { for (const n of ['R', 'L']) { S[n].q.length = 0; S[n].cur = null; S[n].done = null; } }; H.free = (n) => !S[n].cur; H.world = (n, off, o) => { const c = S[n], h = c.h; o.copy(typeof off === 'string' ? OFF[off] : off).applyQuaternion(h.q).add(h.p); o.x *= c.s; return o.applyMatrix4(camera.matrixWorld); };
  H.take = (kind, obj, extra) => { H.hold = { k: kind, obj, ...HOLD[kind], ...extra, t: 0 }; if (obj) g.add(obj); return H.hold; }; H.drop = () => { const h = H.hold; H.hold = null; if (h && h.obj) { h.obj.updateWorldMatrix(true, false); const p = V().setFromMatrixPosition(h.obj.matrixWorld), r = new THREE.Quaternion().setFromRotationMatrix(h.obj.matrixWorld); scene.add(h.obj); h.obj.position.copy(p); h.obj.quaternion.copy(r); } return h; };
  H.update = (dt, P, c) => {
    tm += dt; if (py === null) { py = P.yaw; pp = P.pitch; } let dy = P.yaw - py; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); lx = clamp(lx + dy * 0.30, -0.075, 0.075) * Math.exp(-dt * 8.5); ly = clamp(ly + (P.pitch - pp) * 0.24, -0.06, 0.06) * Math.exp(-dt * 8.5); py = P.yaw; pp = P.pitch; if (P.ground && !was) land = 1; was = P.ground; land *= Math.exp(-dt * 7);
    const tr = c.trace, on = tr && tr.on, mix = tr ? tr.mix : 0, away = on || mix > 0.1; if (H.hold && H.hold.obj) H.hold.obj.visible = !away; H.show += ((H.want && !c.hide ? 1 : 0) - H.show) * Math.min(1, dt * 7); const fov = (P.fovNow || 70) * Math.PI / 360, hh = Math.tan(fov), hw = hh * camera.aspect, nar = clamp(hw / 0.60, 0.62, 1), rx = Math.min(0.205, hw * 0.42 * 0.66), ry = -Math.min(0.236, hh * 0.42 * 0.80);
    // 牆在眼前就把手收回來，不會穿進去
    { camera.getWorldDirection(v); const f = Math.hypot(v.x, v.z) || 1, x = P.eye.x + v.x / f * 0.34, z = P.eye.z + v.z / f * 0.34, w = site.wall(x, z, P.pos.y), d = w.hit ? Math.min(1, Math.hypot(w.x - x, w.z - z) / 0.30) : 0; wall += (d - wall) * Math.min(1, dt * 9); }
    const A = P.bobA || 0, b = P.bob || 0, run = P.spd > 5.2 && P.ground ? 1 : 0; sw += (run - sw) * Math.min(1, dt * 6); g.matrix.copy(camera.matrixWorld); g.matrixWorldNeedsUpdate = true; inv.copy(camera.matrixWorld).invert(); g.visible = H.show > 0.02;
    for (const n of ['R', 'L']) { const s = S[n], h = s.h, side = s.s; let k = s.cur; if (k) { s.t += dt; if (k.u) k.u(Math.min(1, s.t / k.d), dt); if (s.t >= k.d) { next(s); k = s.cur; } }
      const hold = !away && H.hold && (H.hold[n] || null), lf = n === 'L' && H.left; let stiff = 95;
      if (k) { const r = typeof k.r === 'function' ? k.r(s.t / k.d) : k.r || [0.3, 0.2, -0.6]; qe(r[0], r[1], r[2], r[3] || 0, h.qt); h.ft = GRIP[k.g || 'relax']; stiff = k.k || 170;
        if (k.at) { v.copy(k.at(side)).applyMatrix4(inv); v.x *= side; if (k.o) v.add(v2.set(...k.o)); const of = k.c ? OFF[k.c] : OFF.palm; v.sub(v2.copy(of).applyQuaternion(h.qt)); v2.set(0.17, -0.20, 0.02); const d = v.distanceTo(v2), m = k.m || 0.86; if (d > m) v.sub(v2).multiplyScalar(m / d).add(v2); v.z = Math.min(v.z, -0.16); h.pt.copy(v); }
        else { const q = typeof k.p === 'function' ? k.p(s.t / k.d) : k.p; h.pt.set(q[0] * nar, q[1], q[2]); } }
      else { const ph = Math.sin(b) * side; let g0 = c.near ? 'soft' : 'loose', x = rx * 1.02, y = ry * 1.12 + (c.near ? 0.018 : 0), z = -0.40, r0 = 0.60, r1 = 0.30, r2 = -0.72, w = 0;
        if (hold) { [x, y, z] = hold.p; x *= n === 'R' && !H.hold.L ? nar : lerp(1, nar, 0.35); [r0, r1, r2] = hold.r; w = hold.r[3] || 0; g0 = hold.g; z += Math.sin(b) * 0.008 * A; y += Math.cos(b * 2) * 0.006 * A; }
        else if (lf) { x = 0.15 * nar; y = -0.165; z = -0.40; r0 = 0.55; r1 = 0.10; r2 = -1.05; g0 = 'fist'; y += Math.cos(b * 2) * 0.008 * A; }
        else { const am = 0.040 + 0.040 * sw; z += ph * am * A + 0.02 * sw; y += (0.035 + 0.030 * ph) * sw * A - Math.abs(ph) * 0.012 * A; x -= 0.018 * sw * A; r0 += 0.32 * sw * A - ph * 0.10 * A; r2 -= 0.2 * sw; if (sw > 0.5) g0 = 'fist'; if (P.sitting) { y = -0.255; z = -0.40; r0 = -0.05; r1 = 0.30; r2 = -0.25; g0 = 'flat'; } else if (!P.ground && !P.glide) { const f = P.vel.y < 0 ? 1 : 0.35; y += 0.075 * f; x += 0.035 * f; r0 += 0.35 * f; r2 += 0.35; g0 = 'open'; } }
        y += Math.sin(tm * 1.5 + side) * 0.0035 - land * 0.055; if (n === 'R' && !H.hold && c.um) { v.copy(c.um).applyMatrix4(inv); qe(1.15, 0.35, -0.9, 0, h.qt); v.sub(v2.copy(OFF.fist).applyQuaternion(h.qt)); x = v.x; y = v.y; z = v.z; g0 = 'fist'; stiff = 220; } else qe(r0, r1, r2, w, h.qt); h.ft = GRIP[g0]; h.pt.set(x, y, z);
        // 畫圖的時候：右手的食指跟著手指走，左手收到畫面外
        if (on && n === 'R') { const T = tr.tip.y > -900 ? tr.tip : null; if (T && (tr.down || tr.idle < 0.7)) { s.last = s.last || V(); s.last.copy(T); } if (s.last && mix > 0.6) { v.copy(s.last); if (!tr.down) { camera.getWorldDirection(v2); v.addScaledVector(v2, -0.10); v.y -= 0.02; } v.applyMatrix4(inv); if (!tr.down) v.x += 0.07; } else { v.set(0.16, -0.62 * tr.d * Math.tan(tr.fov * Math.PI / 360), -tr.d + 0.42); } qe(0.55, 0.42, -0.30, 0.25, h.qt); v.sub(v2.copy(OFF.tip).applyQuaternion(h.qt)); h.pt.copy(v); h.ft = GRIP.point; stiff = tr.down ? 900 : 120; } else if (on || mix > 0.1) { h.pt.y -= 0.35; } if (!on) s.last = null; }
      h.pt.x += lx * side; h.pt.y -= ly; if (!k || k.p) { h.pt.z += wall * 0.15; h.pt.y -= wall * 0.10; } h.pt.y -= (1 - H.show) * 0.42; h.k = stiff;
      // 手肘：平常在畫面右下角外面；伸很遠的時候跟著往前，袖口才不會被拉長
      const dz = -h.p.z, far = ss(0.62, 1.2, dz), H0 = Math.tan(camera.fov * Math.PI / 360) * 1.18, l = clamp((h.p.y + H0 * dz) / (0.80 + H0 * 0.50), 0.54, 1.5); h.elbow.set(lerp(0.27 + Math.max(0, h.p.x - 0.2) * 0.5, h.p.x + 0.33 * l, far), lerp(Math.min(-0.52, h.p.y - 0.30), h.p.y - 0.80 * l, far), lerp(0.08, h.p.z + 0.50 * l, far)); h.update(dt); }
    { const h = H.hold; if (h && h.obj) { h.t += dt; if (h.on) { const t = S[h.on].h; v.set(...h.off).applyQuaternion(t.q).add(t.p); h.obj.position.copy(v); if (h.up) h.obj.quaternion.setFromEuler(e1.set(0, h.yaw || 0, 0)); else h.obj.quaternion.copy(t.q).multiply(q.setFromEuler(e1.set(...h.q))); } else { v.copy(R.p); v2.copy(L.p); v2.x *= -1; v.add(v2).multiplyScalar(0.5); const r = h.R.p; v.set(v.x + h.o[0], v.y + h.o[1] - r[1], v.z + h.o[2] - r[2]); if (h.k === 'baby') { H.at = H.at || V(); H.at.copy(v).applyMatrix4(camera.matrixWorld); } else h.obj.position.copy(v); if (h.k === 'phone') h.obj.quaternion.setFromEuler(e1.set(-0.15, 0, 0)); } if (h.each) h.each(h, dt); } else if (h && h.k === 'baby') { v.copy(R.p); v2.copy(L.p); v2.x *= -1; v.add(v2).multiplyScalar(0.5); v.set(v.x, v.y + h.o[1] - h.R.p[1], v.z + h.o[2] - h.R.p[2]); H.at = H.at || V(); H.at.copy(v).applyMatrix4(camera.matrixWorld); } }
    g.updateMatrixWorld(true); H.world('L', 'fist', H.wrist); };
  H.snap = () => { for (const n of ['R', 'L']) { S[n].h.p.copy(S[n].h.pt); S[n].h.v.set(0, 0, 0); S[n].h.q.copy(S[n].h.qt); } };
  return H;
}
