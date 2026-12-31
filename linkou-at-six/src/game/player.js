// 第一人稱主角：走、跑、跳、撐傘飄落，走路時的晃動與落地感
import * as THREE from 'three';
const EYE = 1.6;
export function createPlayer(camera, site) {
  const P = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, ground: true, kind: 'ground', glide: false, hp: 5, max: 5, step: 0, on: { step() {}, jump() {}, land() {}, glide() {} }, eye: new THREE.Vector3(), shake: 0, inv: 0, open: 0, spd: 0 }; let bob = 0, bobA = 0, dip = 0, dipV = 0, roll = 0, fov = 70, coy = 0;
  P.warp = (x, z, yaw, y) => { P.sit = null; P.pos.set(x, site.support(x, z, y ?? site.base + 1).h, z); P.vel.set(0, 0, 0); if (yaw !== undefined) P.yaw = yaw; P.pitch = 0; P.ground = true; P.glide = false; };
  P.launch = (v) => { P.vel.y = v; P.ground = false; coy = 0; P.pos.y += 0.05; };
  P.duck = 0; let dk = 0; P.update = (dt, I, real, frozen) => {
    P.yaw -= I.lx * I.sens; P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - I.ly * I.sens)); I.lx = I.ly = 0;
    let mx = frozen ? 0 : I.mx, mz = frozen ? 0 : I.mz; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; } const s = Math.sin(P.yaw), c = Math.cos(P.yaw), wx = mx * c + mz * s, wz = -mx * s + mz * c; const v = P.vel, sp = P.glide ? 7.5 : I.run ? 7.2 : 4.1, acc = P.ground ? 15 : P.glide ? 1.9 : 3.4;
    if (P.glide && ml < 0.2) { v.x *= Math.exp(-dt * 0.8); v.z *= Math.exp(-dt * 0.8); } else { v.x += (wx * sp - v.x) * Math.min(1, dt * acc); v.z += (wz * sp - v.z) * Math.min(1, dt * acc); }
    if (!frozen && I.jump && (P.ground || coy > 0)) { v.y = 6.6; P.ground = false; coy = 0; P.on.jump(); } I.jump = false; coy -= dt;
    if (P.ground && v.y <= 0) P.ride = false; const g = !P.ground && !frozen && (I.hold || P.ride) && v.y < 1.2; if (g !== P.glide) { P.glide = g; P.on.glide(g); } if (!P.ground) { v.y -= (P.glide ? 7 : v.y < 0 && P.lift ? 17 - P.lift : 17) * dt; if (P.glide) v.y = Math.max(v.y, (P.ride ? -1.5 : -2.3) + Math.max(0, P.pitch) * 0.6 + Math.min(0, P.pitch) * 7); v.y = Math.max(v.y, -34); }
    P.sitting = !!P.sit; if (P.sit) { const k = 1 - Math.exp(-dt * 7); P.pos.x += (P.sit.x - P.pos.x) * k; P.pos.z += (P.sit.z - P.pos.z) * k; P.pos.y += (P.sit.y - P.pos.y) * k; v.set(0, 0, 0); P.ground = true; }
    const st = Math.max(1, Math.ceil(Math.hypot(v.x, v.z) * dt / 0.22)); let x = P.pos.x, z = P.pos.z, y = P.pos.y; if (!P.sit) for (let i = 0; i < st; i++) { const w = site.wall(x + v.x * dt / st, z + v.z * dt / st, y); if (w.hit) { const k = v.x * w.nx + v.z * w.nz; if (k < 0) { v.x -= w.nx * k; v.z -= w.nz * k; } } x = w.x; z = w.z; }
    y += v.y * dt; const cl = site.ceil(x, z, P.pos.y); if (v.y > 0 && y + 1.75 > cl) { y = Math.max(P.pos.y, cl - 1.76); v.y = 0; } if (v.y > 0 && y > site.base + 10.2) v.y *= Math.exp(-dt * 6); const u = site.support(x, z, P.pos.y);
    if (P.sit) y = P.pos.y; else if (P.ground) { if (y > u.h + 0.02 && P.pos.y - u.h < 0.55) y = u.h; else if (P.pos.y - u.h >= 0.55) { P.ground = false; coy = 0.13; } if (P.ground) { y = u.h; v.y = 0; } } else if (y <= u.h && v.y <= 0.5) { const f = -v.y; y = u.h; P.ground = true; P.ride = false; v.y = 0; dipV -= Math.min(f, 16) * 0.16; P.on.land(f, u.k); if (P.glide) { P.glide = false; P.on.glide(false); } } P.kind = u.k; P.high = y - u.h;
    P.pos.set(x, y, z); P.spd = Math.hypot(v.x, v.z); P.inv = Math.max(0, P.inv - dt); P.open += ((P.glide ? 1 : 0) - P.open) * Math.min(1, dt * 9);
    const wk = P.ground ? Math.min(1, P.spd / 3.7) : 0; bobA += (wk - bobA) * Math.min(1, dt * 8); const pb = bob; bob += dt * (P.spd > 5 ? 10.6 : 7.6) * (0.35 + 0.65 * wk) * (wk > 0.05 ? 1 : 0); if (P.ground && wk > 0.2 && Math.floor(pb / Math.PI) !== Math.floor(bob / Math.PI)) P.on.step(P.spd, u.k);
    dipV += (-dip * 170 - dipV * 17) * dt; dip += dipV * dt; roll += ((-mx * (P.glide ? 0.07 : 0.012)) - roll) * Math.min(1, dt * 4); P.shake = Math.max(0, P.shake - dt * 1.8); const k = P.shake * P.shake, t = performance.now() * 0.001; P.bob = bob; P.bobA = bobA; P.fovNow = fov;
    dk += ((P.sit ? P.sit.duck : P.duck) - dk) * Math.min(1, dt * 8); P.eye.set(x, y + EYE - dk + Math.abs(Math.sin(bob)) * 0.028 * bobA + dip * 0.35, z); camera.position.copy(P.eye); camera.rotation.order = 'YXZ'; camera.rotation.set(P.pitch + k * 0.05 * Math.sin(t * 41) + dip * 0.03, P.yaw + k * 0.05 * Math.sin(t * 37 + 2) + Math.sin(bob) * 0.003 * bobA, roll + Math.sin(bob) * 0.0022 * bobA + k * 0.04 * Math.sin(t * 29));
    const F = (P.zoom || P.base || 70) + (P.glide ? 9 : I.run && wk > 0.9 ? 5 : 0); fov += (F - fov) * Math.min(1, real * 4); P.fovNow = fov; if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
  };
  P.surface = () => P.kind;
  return P;
}
