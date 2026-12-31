// 第三人稱：主角走、跑、跳、撐傘飄落；鏡頭跟在肩膀後面，會繞、會避開牆，互動的時候慢慢轉到看得見臉和手的角度
import * as THREE from 'three';
const EYE = 1.6, PIV = 1.45, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function createPlayer(camera, site) {
  const P = { pos: V(), vel: V(), yaw: 0, pitch: -0.1, face: Math.PI, fwd: V(0, 0, 1), ground: true, kind: 'ground', glide: false, hp: 5, max: 5, on: { step() {}, jump() {}, land() {}, glide() {} }, eye: V(), piv: V(), shake: 0, inv: 0, open: 0, spd: 0, dip: 0, duck: 0, dist: 2.9, camD: 2.9, free: 9, aim: null, auto: null, slide: null, shot: null, first: false, turnV: 0 }; let dk = 0, dipV = 0, fov = 60, coy = 0, py = null, fk = 0, side = 0.4, nr = 0, ofx = 0, ofz = 0; const cam = V(), q = V();
  P.warp = (x, z, yaw, y) => { P.sit = P.aim = P.auto = P.slide = P.shot = null; P.pos.set(x, site.support(x, z, y ?? site.base + 1).h, z); P.vel.set(0, 0, 0); if (yaw !== undefined) { P.yaw = yaw; P.face = yaw + Math.PI; } P.pitch = -0.1; P.ground = true; P.glide = false; py = null; P.camD = P.dist; };
  P.launch = (v) => { P.vel.y = v; P.ground = false; coy = 0; P.pos.y += 0.05; };
  // 走幾步，站到剛好的位置
  P.step = (x, z, t = 0.4) => { P.slide = { x, z, t }; };
  P.update = (dt, I, real, frozen) => {
    // ---- 轉鏡頭 ----
    const lk = Math.abs(I.lx) + Math.abs(I.ly); P.free = lk > 1e-5 ? 0 : P.free + real; if (lk > 0.004) P.shot = null; P.yaw -= I.lx * I.sens; P.pitch = clamp(P.pitch - I.ly * I.sens, -1.15, P.first ? 1.3 : 0.95); I.lx = I.ly = 0;
    // ---- 往哪裡走 ----
    const v = P.vel; let mx = frozen ? 0 : I.mx, mz = frozen ? 0 : I.mz, ml = Math.hypot(mx, mz), wx, wz; if (ml > 1) { mx /= ml; mz /= ml; ml = 1; } const s = Math.sin(P.yaw), c = Math.cos(P.yaw); wx = mx * c + mz * s; wz = -mx * s + mz * c; let run = I.run; if (P.auto && !frozen) { wx = P.auto.x; wz = P.auto.z; run = P.auto.run; ml = Math.hypot(wx, wz); }
    const sp = P.glide ? 7.5 : P.first ? 2.2 : run ? 6.0 : 3.5, acc = P.ground ? 10 : P.glide ? 1.9 : 3.0; if (P.glide && ml < 0.2) { v.x *= Math.exp(-dt * 0.8); v.z *= Math.exp(-dt * 0.8); } else { const k = 1 - Math.exp(-dt * (ml < 0.05 && P.ground ? 13 : acc)); v.x += (wx * sp - v.x) * k; v.z += (wz * sp - v.z) * k; if (ml < 0.05 && P.ground && Math.hypot(v.x, v.z) < 0.12) v.x = v.z = 0; }
    if (P.slide) { const l = P.slide, dx = l.x - P.pos.x, dz = l.z - P.pos.z, d = Math.hypot(dx, dz); l.t -= dt; if (l.t < -0.5 || d < 0.03 || !P.ground) { P.slide = null; v.x = v.z = 0; } else { const u = Math.min(3.4, d / Math.max(0.12, l.t)); v.x = dx / d * u; v.z = dz / d * u; } }
    if (!frozen && I.jump && (P.ground || coy > 0)) { v.y = 6.3; P.ground = false; coy = 0; P.on.jump(); } I.jump = false; coy -= dt;
    if (P.ground && v.y <= 0) P.ride = false; const g = !P.ground && !frozen && (I.hold || P.ride) && v.y < 1.2; if (g !== P.glide) { P.glide = g; P.on.glide(g); } if (!P.ground) { v.y -= (P.glide ? 7 : v.y < 0 && P.lift ? 17 - P.lift : 17) * dt; if (P.glide) v.y = Math.max(v.y, P.ride ? -1.5 : -2.3); v.y = Math.max(v.y, -34); }
    P.sitting = !!P.sit; if (P.sit) { const k = 1 - Math.exp(-dt * 6); P.pos.x += (P.sit.x - P.pos.x) * k; P.pos.z += (P.sit.z - P.pos.z) * k; P.pos.y += (P.sit.y - P.pos.y) * k; v.set(0, 0, 0); P.ground = true; }
    const st = Math.max(1, Math.ceil(Math.hypot(v.x, v.z) * dt / 0.22)); let x = P.pos.x, z = P.pos.z, y = P.pos.y; if (!P.sit) for (let i = 0; i < st; i++) { const w = site.wall(x + v.x * dt / st, z + v.z * dt / st, y); if (w.hit) { const k = v.x * w.nx + v.z * w.nz; if (k < 0) { v.x -= w.nx * k; v.z -= w.nz * k; } } x = w.x; z = w.z; }
    y += v.y * dt; const cl = site.ceil(x, z, P.pos.y); if (v.y > 0 && y + 1.85 > cl) { y = Math.max(P.pos.y, cl - 1.86); v.y = 0; } if (v.y > 0 && y > site.base + 10.2) v.y *= Math.exp(-dt * 6); const u = site.support(x, z, P.pos.y);
    if (P.sit) y = P.pos.y; else if (P.ground) { if (y > u.h + 0.02 && P.pos.y - u.h < 0.55) y = u.h; else if (P.pos.y - u.h >= 0.55) { P.ground = false; coy = 0.13; } if (P.ground) { y = u.h; v.y = 0; } } else if (y <= u.h && v.y <= 0.5) { const f = -v.y; y = u.h; P.ground = true; P.ride = false; v.y = 0; dipV += Math.min(f, 14) * 0.42; P.on.land(f, u.k); if (P.glide) { P.glide = false; P.on.glide(false); } } P.kind = u.k; P.high = y - u.h;
    P.pos.set(x, y, z); P.spd = Math.hypot(v.x, v.z); P.inv = Math.max(0, P.inv - dt); P.open += ((P.glide ? 1 : 0) - P.open) * Math.min(1, dt * 9);
    // ---- 身體面向哪裡 ----
    let to = null, r = 0; if (P.sit) { to = P.sit.face; r = 6; } else if (P.aim) { const dx = P.aim.x - x, dz = P.aim.z - z; if (Math.hypot(dx, dz) > 0.12) { to = Math.atan2(dx, dz); r = P.aimK || 9; } } else if (P.first) { to = P.yaw + Math.PI; r = 14; } else if (P.spd > 0.3) { to = Math.atan2(v.x, v.z); r = P.glide ? 3.5 : P.ground ? 6 + 6 * Math.min(1, P.spd / 3) : 5; }
    { const a = to === null ? 0 : wrap(to - P.face) * (1 - Math.exp(-dt * r)); P.face = wrap(P.face + a); P.turnV += (a / Math.max(dt, 1e-3) - P.turnV) * Math.min(1, dt * 7); P.fwd.set(Math.sin(P.face), 0, Math.cos(P.face)); }
    dipV += (-P.dip * 190 - dipV * 19) * dt; P.dip = Math.max(-0.02, P.dip + dipV * dt); dk += ((P.sit ? 0.42 : P.duck) - dk) * Math.min(1, dt * 7); P.eye.set(x, y + EYE - dk, z);
    P.lens(real, I, frozen, ml);
  };
  // ---- 鏡頭 ----
  P.lens = (real, I, frozen, ml) => { const wide = camera.aspect > 1, { x, y, z } = P.pos, e = (k) => 1 - Math.exp(-real * k);
    // 一直往旁邊走的時候，鏡頭輕輕跟著轉；手指正在轉鏡頭就不動它
    if (!P.first && !P.shot && !P.aim && !frozen && ml > 0.35 && P.free > 0.5) { const d = wrap(P.face + Math.PI - P.yaw); if (Math.abs(d) < 2.2) P.yaw += Math.sin(d) * 0.85 * Math.min(1, P.spd / 3) * real; }
    let far = P.sit ? (wide ? 2.5 : 3.0) : wide ? 2.75 : 3.05; if (P.glide || P.ride) far += 1.3; else if (P.spd > 4.5) far += 0.25; else if (!wide) far += nr * 0.45; if (P.shot) { const q = P.shot; q.t -= real; if (q.d) far = q.d; if (P.free > 0.2) { P.yaw += wrap(q.yaw - P.yaw) * e(q.k || 3); P.pitch += (q.pitch - P.pitch) * e(q.k || 3); } if (q.t <= 0) P.shot = null; }
    P.dist += (far - P.dist) * e(3.2); fk += ((P.first ? 1 : 0) - fk) * e(9); if (fk < 0.004) fk = 0; const ty = y + (PIV - dk * 0.55) * (1 - fk) + (EYE - 0.04) * fk; if (py === null || Math.abs(ty - py) > 2.5) py = ty; py += (ty - py) * e(P.ground ? 13 : 20);
    const cy = Math.cos(P.yaw), sy = Math.sin(P.yaw), cp = Math.cos(P.pitch), sn = Math.sin(P.pitch); P.piv.set(x, py, z); nr += ((P.by && !P.shot && P.spd < 5 ? 1 : 0) - nr) * e(1.8); side += ((P.shot && P.shot.side !== undefined ? P.shot.side : wide ? 0.52 + nr * 0.42 : 0.16 + nr * 0.36) - side) * e(4); // 走近的時候往旁邊讓，主角才不會擋住傘寶寶
    let sd = 0; for (let i = 1; i <= 3; i++) { const t = side * i / 3; if (site.solid(x + cy * t, py, z - sy * t)) break; sd = t; } sd *= 1 - fk;
    { const q = P.shot, l = q && q.mx !== undefined ? Math.min(1, 0.75 / (Math.hypot(q.mx, q.mz) || 1)) : 0, k = e(q ? 4 : 3); ofx += ((q ? q.mx * l || 0 : 0) - ofx) * k; ofz += ((q ? q.mz * l || 0 : 0) - ofz) * k; if (site.solid(x + ofx, py, z + ofz)) ofx = ofz = 0; } // 互動時畫面中心放在兩個人中間
    const ox = x + cy * sd + ofx * (1 - fk), oz = z - sy * sd + ofz * (1 - fk), D = P.dist * (1 - fk); let free = D; for (let t = 0.12; t < D + 0.12; t += 0.11) { if (site.solid(ox + sy * cp * t, py - sn * t, oz + cy * cp * t)) { free = Math.max(0.12, t - 0.14); break; } } P.camD += (free - P.camD) * e(free < P.camD ? 26 : 4); if (P.camD > free + 0.25) P.camD = free + 0.25; const d = P.camD;
    cam.set(ox + sy * cp * d, py - sn * d, oz + cy * cp * d); camera.position.copy(cam); P.shake = Math.max(0, P.shake - real * 1.8); const k = P.shake * P.shake, t = performance.now() * 0.001; camera.rotation.order = 'YXZ'; camera.rotation.set(P.pitch + k * 0.04 * Math.sin(t * 41) - P.dip * 0.02, P.yaw + k * 0.04 * Math.sin(t * 37 + 2), k * 0.03 * Math.sin(t * 29));
    const F = (P.base || 60) + (P.glide ? 6 : P.spd > 5 ? 4 : 0); fov += (F - fov) * e(4); P.fovNow = fov; if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(); };
  // 把鏡頭轉到主角側前方：看得到臉、手，還有正在碰的東西。a 是離背後多少弧度
  P.look = (tx, tz, { a = 1.15, t = 1, pitch = -0.14, d, k, front, side = 0.05, at = P.pos } = {}) => { if (P.first) return; if (camera.aspect < 1 && !front) a *= 0.68; const D = d || (camera.aspect > 1 ? 2.2 : 2.7), ml = front ? 0 : Math.min(0.48, 0.75 / (Math.hypot(tx - at.x, tz - at.z) || 1)), mx = (tx - at.x) * ml, mz = (tz - at.z) * ml, b = Math.atan2(at.x - tx, at.z - tz), now = wrap(P.yaw - b);
    // 鏡頭要退得出去，也要看得到主角和目標，中間不能有柱子
    const cost = (y) => { const ox = at.x + mx + Math.cos(y) * side, oz = at.z + mz - Math.sin(y) * side, h = P.pos.y + 1.55, cx = ox + Math.sin(y) * D, cz = oz + Math.cos(y) * D; let c = Math.hypot(cx - tx, cz - tz) < 1.35 ? 4 : 0; { const dx = at.x - cx, dz = at.z - cz, u = Math.max(0, Math.min(1, ((tx - cx) * dx + (tz - cz) * dz) / (dx * dx + dz * dz))); if (u < 0.85 && Math.hypot(cx + dx * u - tx, cz + dz * u - tz) < 0.55) c += 3; } for (const q of [0.35, 0.5, 0.65, 0.8, 1]) if (site.solid(ox + Math.sin(y) * D * q, h, oz + Math.cos(y) * D * q)) { c += 4 * (1.25 - q); break; } for (const q of [0.3, 0.45, 0.6, 0.75]) { if (site.solid(cx + (at.x - cx) * q, h, cz + (at.z - cz) * q)) c += 1.5; if (site.solid(cx + (tx - cx) * q, h, cz + (tz - cz) * q)) c += 0.8; } return c; };
    let best = P.yaw, bs = 1e9; if (!(front ? Math.abs(now) > 1.6 && Math.abs(now) < 2.7 : Math.abs(now) > 0.75 && Math.abs(now) < 1.9) || cost(P.yaw) > 0.5) for (const o of [a, -a, a * 0.6, -a * 0.6, a * 1.4, -a * 1.4, a * 1.8, -a * 1.8]) { const y = b + o, c = Math.abs(wrap(y - P.yaw)) * 0.6 + Math.abs(Math.abs(o) - a) * 1.3 + cost(y); if (c < bs) { bs = c; best = y; } }
    P.shot = { yaw: best, pitch, t, d: D, k: k || 4, side, mx, mz }; };
  P.surface = () => P.kind;
  return P;
}
