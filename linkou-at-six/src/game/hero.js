// 主角：真人模型。身體自己會走、跑、跳、坐、蹲；雙手照著一段一段的動作去碰東西、拿東西
import * as THREE from 'three';
import { Human, GRIP, BONES } from '../people/human.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const B = Object.fromEntries(BONES.map((n, i) => [n, i])), eq = new THREE.Euler(), qr = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), Zv = V(0, 0, 1), a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), a6 = V();
// 手的角度 [指尖往上, 往內轉, 翻掌（負：手心朝內，-π 手心朝上）, 整隻手左右歪] → 手指方向 f、手心方向 n。座標都是「自己這一側」：x 往外、y 往上、z 往前
const dirs = (r, f, n) => { q1.setFromEuler(eq.set(r[0], r[1], r[2], 'YXZ')); if (r[3]) q1.premultiply(qr.setFromAxisAngle(Zv, r[3])); f.set(0, 0, -1).applyQuaternion(q1); f.z = -f.z; n.set(0, -1, 0).applyQuaternion(q1); n.z = -n.z; };
const frame = (f, n, o) => { a5.copy(f).normalize(); a6.copy(n).addScaledVector(a5, -n.dot(a5)).normalize(); a4.crossVectors(a5, a6); return o.setFromRotationMatrix(m4.makeBasis(a5, a6, a4)); };
// 拿著東西的樣子：p 手腕（肩膀高度算起）、f 手指、n 手心、g 手勢
const HOLD = {
  ball: { two: 1, p: [0.165, -0.335, 0.225], f: [0.02, 0.05, 1], n: [-1, 0.15, 0.12], g: 'ball' },
  can: { p: [0.19, -0.25, 0.235], f: [-0.30, 0.22, 1], n: [-1, 0.10, -0.2], g: 'hold' },
  caps: { p: [0.10, -0.17, 0.27], f: [-0.42, 0.16, 1], n: [0.1, 1, 0], g: 'cup' },
  pud: { p: [0.10, -0.17, 0.27], f: [-0.42, 0.16, 1], n: [0.1, 1, 0], g: 'cup' },
  dish: { p: [0.105, -0.185, 0.285], f: [-0.42, 0.16, 1], n: [0.1, 1, 0], g: 'cup' },
  book: { two: 1, p: [0.128, -0.245, 0.270], f: [-0.30, 0.42, 1], n: [-0.45, 0.85, -0.45], g: 'hold' },
  baby: { two: 1, p: [0.20, -0.36, 0.33], f: [-0.75, 0.10, 0.75], n: [-0.75, 0.35, -0.6], g: 'pat' },
};
const UMB = { p: [0.115, 0.265, 0.17], f: [-0.45, 0.10, 1], n: [-1, 0, -0.35], g: 'stick', e: [1, -0.5, 0.1] }, LOON = { p: [0.20, -0.13, 0.22], f: [-0.10, 0.45, 1], n: [-1, 0, 0], g: 'fist' };
export function createHero(W, M) {
  const { scene, site } = W, h = new Human(M, 1.5), g = h.root; h.pre = true; h.mir = false; scene.add(g); g.visible = false;
  const OFF = { none: V(), palm: V(0.085, 0.028, 0), hold: V(0.085, 0.050, 0), ball: V(0.105, 0.030, 0), cup: V(0.090, 0.045, 0), stick: V(0.075, 0.035, 0), tip: h.tipOf(1, 'point', [[1, 1]]), pinch: h.tipOf(1, 'pinch', [[0, 1], [1, 1]]), fist: h.tipOf(1, 'fist', [[1, 0], [2, 0], [3, 0], [4, 0]]) };
  const side = (hs) => ({ hs, q: [], cur: null, t: 0, done: null, w: 0, p: V(), v: V(), tp: V(), o: new THREE.Quaternion(), to: new THREE.Quaternion(), f: V(0, 0, 1), n: V(0, -1, 0), g: GRIP.relax.map(r => [...r]), tg: 'relax', e: V(), te: V(0.55, -1, -0.25), k: 120, on: false }), S = { R: side(-1), L: side(1) };
  const H = { h, g, S, OFF, hold: null, left: null, at: V(), wrist: V(0, -999, 0), show: 0, want: 1, air: 0, sq: 0, sqv: 0, need: 0, dip: 0, ln: 0, fwd: 0, face: null }, C = { P: null }; let tm = 0, stepPh = 0, fl = 0;
  const next = (c) => { c.cur = c.q.shift() || null; c.t = 0; if (c.cur) { if (c.cur.f && c.lead) c.cur.f(); } else if (c.done) { const f = c.done; c.done = null; f(); } };
  // 動作：每一格 {d 秒, p 眼睛前面的位置 或 at 世界座標的點, o 再偏一點, c 用手的哪裡去碰, r 角度, g 手勢, k 快慢, f 開始時要做的事, u 每幀更新}
  H.play = (sd, keys, done) => { const l = sd === 'B' ? ['R', 'L'] : [sd]; l.forEach((n, i) => { const c = S[n]; c.q = keys.map(k => ({ ...k })); c.lead = !i; c.done = i ? null : done || null; next(c); }); };
  H.stop = () => { for (const n of ['R', 'L']) { S[n].q.length = 0; S[n].cur = null; S[n].done = null; } }; H.free = (n) => !S[n].cur;
  // 手上某一點的世界座標
  H.world = (n, off, o) => { const c = S[n], i = B[(c.hs > 0 ? 'L' : 'R') + '_Hand'], f = typeof off === 'string' ? OFF[off] : off; o.set(f.x, f.y, f.z * c.hs).applyQuaternion(h.w[i]).add(h.p[i]); return h.toWorld(o); };
  H.take = (kind, obj, extra) => { H.hold = { k: kind, obj, ...HOLD[kind], ...extra, t: 0 }; if (obj) { scene.add(obj); place(); } return H.hold; }; H.drop = () => { const d = H.hold; H.hold = null; return d; };
  // 拿著的東西跟著手
  const place = () => { const d = H.hold; if (!d) return; if (d.two) { H.world('R', 'palm', a1); H.world('L', 'palm', a2); a1.add(a2).multiplyScalar(0.5); if (d.k === 'baby') H.at.copy(a1); else if (d.obj) { d.obj.position.copy(a1); if (d.k === 'book') { d.obj.position.y += 0.012; d.obj.rotation.set(-0.62, g.rotation.y, 0, 'YXZ'); } else if (d.k !== 'ball') d.obj.rotation.set(0, g.rotation.y, 0); } } else if (d.obj) { const cup = d.k === 'caps' || d.k === 'pud' || d.k === 'dish'; H.world('R', cup ? 'cup' : 'hold', d.obj.position); if (cup) { d.obj.position.y += 0.018; d.obj.rotation.set(0, g.rotation.y + (d.yaw || 0), 0); } else d.obj.quaternion.setFromEuler(eq.set(0, g.rotation.y, 0, 'XYZ')).multiply(h.w[B.R_Hand]).multiply(q2.setFromEuler(eq.set(Math.PI / 2, 0, 0, 'XYZ'))); } if (d.obj) d.obj.updateMatrixWorld(true); };
  // ---- 身體：蹲下、往前彎、在空中的腳 ----
  const AK = [V(), V()], AQ = [new THREE.Quaternion(), new THREE.Quaternion()], kn = V();
  h.bodyFn = (h, dt) => { const { p, w, q } = h, D = clamp(H.sq + H.dip, 0, 1), ln = 0.92 * D + H.ln, ar = H.air; if (D < 0.004 && Math.abs(ln) < 0.004 && ar < 0.004) { h.fk(); return; } const k = [B.L_Foot, B.R_Foot]; for (let i = 0; i < 2; i++) { AK[i].copy(p[k[i]]); AQ[i].copy(w[k[i]]); }
    if (D > 0.004) { h.pos.y -= 0.66 * D * h.hipK; h.pos.z -= (0.20 * D + 0.10 * H.ln) * h.hipK; const s = ss(0.15, 0.8, D); AK[1].z -= 0.17 * s; AK[1].y += 0.055 * s; AK[0].z += 0.05 * s; AK[0].x += 0.02 * s; AK[1].x -= 0.03 * s; q1.setFromAxisAngle(a1.set(1, 0, 0), 0.62 * s); AQ[1].premultiply(q1); }
    h.fk(); if (Math.abs(ln) > 0.004) { h.turn(B.Spine, ln * 0.42, 0, 0); h.fk(); h.turn(B.Spine1, ln * 0.33, 0, 0); h.turn(B.Spine2, ln * 0.25, 0, 0); h.fk(); }
    if (ar > 0.004) { const P = C.P, gl = P.glide ? 1 : 0; H.gl = lerp(H.gl || 0, gl, 1 - Math.exp(-dt * 6)); const up = clamp(0.5 + P.vel.y / 9), sw = Math.sin(tm * 2.1) * 0.035 * H.gl, G = H.gl, hp = h.pos.y; for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, x = 0.095 * s, y = hp - lerp(i ? lerp(0.74, 0.62, up) : lerp(0.76, 0.86, up), i ? 0.79 : 0.84, G) * h.hipK, z = lerp(i ? lerp(0.10, 0.26, up) : lerp(-0.06, -0.24, up), (i ? 0.05 : -0.14) - P.spd * 0.022 + sw * s, G); AK[i].lerp(a1.set(x, y, z), ar); AQ[i].slerp(q1.setFromAxisAngle(a2.set(1, 0, 0), lerp(i ? 0.25 : 0.75, 0.62, G)).multiply(AQ[i]), ar); } }
    for (let i = 0; i < 2; i++) h.leg(i ? -1 : 1, AK[i], AQ[i], kn.set(i ? -0.16 : 0.16, 0, 1)); };
  // ---- 雙手 ----
  const T0 = V(), F0 = V(), N0 = V(), SH = V(); h.armFn = (h, dt) => {
    const c = C, P = c.P, sy = h.shYn, sz = h.shZ; let need = 0, fw = 0;
    for (const n of ['R', 'L']) { const s = S[n], hs = s.hs, hi = B[(hs > 0 ? 'L' : 'R') + '_Hand']; let k = s.cur; if (k) { s.t += dt; if (k.u) k.u(Math.min(1, s.t / k.d), dt); if (s.t >= k.d) { next(s); k = s.cur; } } let act = true; const own = (p) => { s.tp.set(p[0], sy + p[1], sz + p[2]); };
      const aim = (wp, of, o) => { h.toLocal(wp, T0); T0.x *= hs; if (o) { T0.x += o[0]; T0.y += o[1]; T0.z -= o[2]; } const low = clamp((1.38 - T0.y - 0.42) / 1); if (T0.z < 1.2 && T0.y < 1.9) { need = Math.max(need, T0.y < 0.82 ? low : 0); fw = Math.max(fw, clamp((T0.z - 0.52) * 0.9, 0, 0.42)); } a5.copy(F0).normalize(); a6.copy(N0).addScaledVector(a5, -N0.dot(a5)).normalize(); a4.crossVectors(a5, a6); s.tp.copy(T0).addScaledVector(a5, -of.x).addScaledVector(a6, -of.y).addScaledVector(a4, -of.z); };
      const holds = H.hold && (H.hold.two || n === 'R') ? H.hold : null; s.te.set(0.55, -1, -0.25);
      if (k) { const r = typeof k.r === 'function' ? k.r(clamp(s.t / k.d)) : k.r || [0.3, 0.2, -0.6]; dirs(r, F0, N0); if (k.F) F0.set(...k.F); if (k.N) N0.set(...k.N); s.tg = k.g || 'relax'; s.k = k.k || 170; if (k.s) own(k.s); else if (k.at) aim(k.at(n), k.c ? OFF[k.c] : OFF.palm, k.o); else { const q = typeof k.p === 'function' ? k.p(clamp(s.t / k.d)) : k.p; s.tp.set(q[0] * 1.12 + 0.02, sy + 0.20 + q[1], sz + 0.06 - q[2] * 0.78); } }
      else if (n === 'R' && c.um) { own(UMB.p); F0.set(...UMB.f); N0.set(...UMB.n); s.tg = UMB.g; s.te.set(...UMB.e); s.k = 210; }
      else if (holds) { own(holds.p); s.tp.y += Math.sin(tm * 1.6) * 0.003; F0.set(...holds.f); N0.set(...holds.n); s.tg = holds.g; s.k = 130; if (holds.two) s.te.set(0.8, -0.9, -0.3); }
      else if (n === 'L' && H.left) { own(LOON.p); F0.set(...LOON.f); N0.set(...LOON.n); s.tg = LOON.g; s.k = 120; }
      else if (H.sq > 0.30 && !P.sit) { const kb = h.p[B[(hs > 0 ? 'L' : 'R') + '_Calf']]; s.tp.set(kb.x * hs + 0.015, kb.y + 0.095, kb.z - 0.055); F0.set(-0.35, -0.30, 1); N0.set(-0.1, -1, -0.1); s.tg = 'flat'; s.k = 120; s.te.set(0.9, 0.1, -0.5); }
      else if (H.air > 0.3) { const f = P.vel.y < 0 ? 1 : 0.5, G = H.gl || 0; own([lerp(0.30 + 0.12 * f, 0.36, G), lerp(-0.24 + 0.14 * f, -0.18, G), lerp(0.10, 0.12, G)]); F0.set(0.7, -0.25, 0.6); N0.set(0.1, -1, 0.1); s.tg = 'open'; s.k = 90; s.te.set(0.3, -1, -0.5); }
      else act = false;
      const wp = h.p[hi], wq = h.w[hi]; if (!act || s.w < 0.02) { a1.set(1, 0, 0).applyQuaternion(wq); a2.set(0, 1, 0).applyQuaternion(wq); a1.x *= hs; a2.x *= hs; if (!act) { s.tp.set(wp.x * hs, wp.y, wp.z); F0.copy(a1); N0.copy(a2); s.tg = 'relax'; s.k = 220; } if (s.w < 0.02) { s.p.set(wp.x * hs, wp.y, wp.z); s.v.set(0, 0, 0); frame(a1, a2, s.o); if (!act) { s.w = 0; s.on = false; } } }
      if (s.te.y === -1 && s.tp.y > sy + 0.02) s.te.lerp(a1.set(1, -0.55, 0), ss(0.02, 0.35, s.tp.y - sy)); else if (s.te.y === -1 && s.tp.y < sy - 0.42) s.te.lerp(a1.set(0.75, 0.0, -0.8), ss(0.42, 0.62, sy - s.tp.y));
      if (!s.on && act) { s.on = true; s.e.copy(s.te); } s.w += ((act ? 1 : 0) - s.w) * (1 - Math.exp(-dt * (act ? 15 : 7))); if (act && s.w > 0.985) s.w = 1; if (s.w < 0.005) continue;
      frame(F0, N0, s.to); const st = dt > 0.02 ? 2 : 1, hh = dt / st, K = s.k; for (let i = 0; i < st; i++) { const cc = 2 * Math.sqrt(K) * 0.82; s.v.addScaledVector(a1.copy(s.tp).sub(s.p).multiplyScalar(K).addScaledVector(s.v, -cc), hh); s.p.addScaledVector(s.v, hh); } if (H.snapN) { s.p.copy(s.tp); s.v.set(0, 0, 0); s.o.copy(s.to); s.w = act ? 1 : 0; } const sl = 1 - Math.exp(-dt * Math.sqrt(K) * 1.2); s.o.slerp(s.to, sl); s.e.lerp(s.te, 1 - Math.exp(-dt * 9)); const G = GRIP[s.tg]; for (let i = 0; i < 5; i++) for (let j = 0; j < s.g[i].length; j++) s.g[i][j] += (G[i][j] - s.g[i][j]) * Math.min(1, sl * 1.1);
      if (s.p.z < sz + 0.10 && s.p.x < 0.16) s.p.z += (sz + 0.10 - s.p.z) * 0.5; // 手不會穿進身體
      s.f.set(1, 0, 0).applyQuaternion(s.o); s.n.set(0, 1, 0).applyQuaternion(s.o); a1.copy(s.f); a1.x *= hs; a2.copy(s.n); a2.x *= hs; a3.copy(s.e); a3.x *= hs; h.ik(hs, T0.set(s.p.x * hs, s.p.y, s.p.z), a1, a2, a3, s.w); h.fingers(hs, s.g, s.w); }
    H.need = need; H.fwd = fw; if (H.snapN) H.snapN--; };
  H.snap = () => { H.snapN = 3; };
  H.update = (dt, P, c) => { tm += dt; C.P = P; C.um = c.um; H.show += ((H.want && !c.hide ? 1 : 0) - H.show) * Math.min(1, dt * 9); if (c.hide || !H.want) H.show = 0; g.visible = H.show > 0.4 && (P.camD === undefined || P.camD > 0.62);
    // 蹲多低：照著要碰的東西有多低，加上每個動作自己要的高度
    const sit = !!P.sit, D = sit ? 0 : Math.max(P.ground ? Math.max((P.duck || 0) * 1.02, H.need) : 0, 0), n = dt > 0.02 ? 2 : 1, hh = dt / n; for (let i = 0; i < n; i++) { H.sqv += ((D - H.sq) * 95 - H.sqv * 17.5) * hh; H.sq += H.sqv * hh; } H.dip = P.ground && !sit ? clamp(P.dip || 0, 0, 0.45) : 0; H.ln += ((sit ? H.fwd * 0.8 : H.fwd) - H.ln) * (1 - Math.exp(-dt * 8)); if (!P.ground && !sit) fl += dt; else fl = 0; const ar = fl > 0.05 && !sit ? 1 : 0; H.air += (ar - H.air) * (1 - Math.exp(-dt * (ar ? 11 : 16)));
    if (H.snapN) { H.sq = D; H.sqv = 0; }
    g.position.set(P.pos.x, P.pos.y + (sit ? H.sitY || 0 : 0), P.pos.z); g.rotation.y = P.face; h.air = ar === 1; h.set(sit ? 'sit' : H.pose || 'stand'); h.roll = clamp(-(P.turnV || 0) * 0.030 * Math.min(1, P.spd / 4), -0.10, 0.10); h.lean = P.ground && !sit ? clamp((P.spd - 2.2) * 0.012, 0, 0.05) : 0; h.look = H.eye || null; const sm = H.smile || 0; h.mood(0.28 + 0.62 * sm, Math.max(0.25 * sm, 0.75 * (H.talk || 0)), 0.12 * sm, sm > 0.6 ? sm * 0.7 : 0, H.wow || 0);
    const p0 = h.ph; h.update(dt, P.ground && !sit ? P.spd : 0); place(); if (H.hold && H.hold.each) H.hold.each(H.hold, dt); H.world('L', 'fist', H.wrist); if (P.ground && !sit && h.key === 'walk' && P.spd > 0.5 && (Math.floor(p0 * 2) !== Math.floor(h.ph * 2))) P.on.step(P.spd, P.kind); };
  return H;
}
