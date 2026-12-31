// 解時鐘謎題時的鏡頭：退到一個看得清楚的位置，結束後順順地回到主角背後
import * as THREE from 'three';
const ss = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); }, UP = new THREE.Vector3(0, 1, 0);
export function createStage({ camera, site }) {
  const S = { on: false, mix: 0, cam: new THREE.Vector3(), look: new THREE.Vector3(), fov: 40, yaw: 0 }, m = new THREE.Matrix4(), q = new THREE.Quaternion();
  // ctr 畫面中心、yaw0 想從哪個方向看、w h 要看得到多大的範圍；被柱子、牆或人擋住就往旁邊轉
  S.begin = (ctr, yaw0, { w, h, up = 0.05, fr = 0 }, avoid, floor) => {
    const asp = innerWidth / innerHeight, por = asp < 1, tan = (f) => Math.tan(f * Math.PI / 360), kw = por ? 0.90 : 0.50, kh = por ? 0.56 : 0.88, th0 = tan(por ? 44 : 34), d = Math.max(h / kh / (2 * th0), w / kw / (2 * th0 * asp) + fr), cy = ctr.y + up * h;
    const pot = (x, z) => site.solid(x, floor + 0.35, z) || site.support(x, z, floor + 0.7).h > floor + 0.22, room = (y) => { const dx = Math.sin(y), dz = Math.cos(y); for (let t = 1.2; t <= d + 0.3; t += 0.25) { const x = ctr.x + dx * t, z = ctr.z + dz * t; if (site.solid(x, cy, z) || site.blocked(ctr, { x, y: cy, z })) return t - 0.4; } return d; }; let bs = 1e9, D = d;
    // 時鐘兩面都看得到，兩邊各找幾個角度，選空間夠、沒有盆栽和人擋住的
    for (const back of [0, Math.PI]) for (const a of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8]) { const y = yaw0 + back + a, r = room(y), dx = Math.sin(y), dz = Math.cos(y); let s = Math.abs(a) * 1.2 + (back ? 0.4 : 0) + (d - r) * 0.9; for (const u of [-0.5, 0, 0.5]) for (let t = fr + 0.9; t < r + 0.6; t += 0.5) { const q = u * w * (1 - t / (r + 0.6)); if (pot(ctr.x + dx * t + dz * q, ctr.z + dz * t - dx * q)) { s += 1.6; break; } } for (const o of avoid) { const t = Math.max(0.6, Math.min(r + 0.4, (o.x - ctr.x) * dx + (o.z - ctr.z) * dz)); if (Math.hypot(o.x - ctr.x - dx * t, o.z - ctr.z - dz * t) < 0.8) s += 1.0; } if (s < bs) { bs = s; S.yaw = y; D = Math.max(fr + 1.6, r); } }
    const th = Math.max(h / kh / (2 * D), w / kw / (2 * asp * (D - fr))), f = S.fov = Math.min(66, Math.atan(th) * 360 / Math.PI), tf = tan(f);
    S.cam.set(ctr.x + Math.sin(S.yaw) * D, Math.max(cy, floor + 0.6), ctr.z + Math.cos(S.yaw) * D); S.look.copy(ctr);
    // 面板在右邊（直拿時在下面），畫面往另一邊讓
    if (por) S.look.y -= 0.36 * D * tf; else for (const p of [S.cam, S.look]) { p.x += Math.cos(S.yaw) * 0.40 * (D - fr * 0.8) * tf * asp; p.z -= Math.sin(S.yaw) * 0.40 * (D - fr * 0.8) * tf * asp; } S.on = true; };
  S.end = (now) => { S.on = false; if (now) S.mix = 0; };
  S.update = (real, P) => { S.mix = Math.max(0, Math.min(1, S.mix + (S.on ? real / 0.55 : -real / 0.45))); if (S.mix <= 0) return; const k = ss(S.mix); camera.position.lerp(S.cam, k); m.lookAt(S.cam, S.look, UP); q.setFromRotationMatrix(m); camera.quaternion.slerp(q, k); camera.fov = P.fovNow + (S.fov - P.fovNow) * k; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); };
  return S;
}
