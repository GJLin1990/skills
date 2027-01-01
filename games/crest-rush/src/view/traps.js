// 魔王吐的火球：落地前地上先亮紅圈，落地炸成一堆方塊
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../sim/world.js';
import { canvasTexture } from './kit.js';
import { model } from './solid.js';

const hash = (n, k) => { const s = Math.sin(n * 91.7 + k * 47.3 + 3.1) * 43758.5453; return s - Math.floor(s); };
const AIM = 0.32; // 仰頭吸一口氣要多久，火球才從嘴巴出來
const N = 6; // 同時最多幾顆在天上（一口兩顆）
const BITS = 24;
const TRAIL = 6;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const M = new THREE.Matrix4();
const V = new THREE.Vector3();
const S = new THREE.Vector3();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const mat4 = (x, y, z, rx, ry, rz, k) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.setScalar(k));

/** 地上的紅圈：外圈固定，裡面那塊慢慢變大，滿了就是落地 */
function disc(ring) {
  const P = 30;
  const t = canvasTexture(P * 4, P * 4, (g) => {
    g.clearRect(0, 0, P * 4, P * 4);
    g.fillStyle = '#fff';
    for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
      const r = Math.hypot(x - P / 2 + 0.5, y - P / 2 + 0.5);
      if (r < P / 2 && (!ring || r > P / 2 - 2.6)) g.fillRect(x * 4, y * 4, 4, 4);
    }
  });
  t.magFilter = THREE.NearestFilter;
  return t;
}

/** g：城堡的群組；mouth：火球從哪裡出來（群組座標） */
export function traps(sim, g, mat, mouth) {
  const C = sim.castle;
  const inv = g.position;
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const glow = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...o });

  /* 火球 */
  const ringT = disc(true);
  const fillT = disc(false);
  const balls = Array.from({ length: N }, () => {
    const ball = new THREE.Mesh(model('pxBall', 0).geo, mat);
    const ring = new THREE.Mesh(flat, glow({ map: ringT, color: '#ff3a4a' }));
    const fill = new THREE.Mesh(flat, glow({ map: fillT, color: '#ff6a3a' }));
    for (const m of [ring, fill]) { m.renderOrder = 3; g.add(m); }
    g.add(ball);
    for (const m of [ball, ring, fill]) m.visible = false; // 還沒吐之前什麼都看不到
    return { ball, ring, fill };
  });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const bits = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: '#ffffff' }), N * (BITS + TRAIL));
  bits.frustumCulled = false;
  for (let i = 0; i < bits.count; i++) bits.setMatrixAt(i, ZERO);
  const hot = ['#fff2b0', '#ffc23a', '#ff8a2a', '#ff5a2a', '#6a4a86'].map((c) => new THREE.Color(c));
  for (let i = 0; i < N * BITS; i++) bits.setColorAt(i, hot[Math.floor(hash(i, 1) * 5)]);
  for (let i = 0; i < N * TRAIL; i++) bits.setColorAt(N * BITS + i, hot[1 + Math.floor((i % TRAIL) / 2)]);
  g.add(bits);

  const from = new THREE.Vector3(...mouth);
  const at = (b, k, o) => {
    const x = lerp(from.x, b.x - inv.x, k);
    const z = lerp(from.z, b.z - inv.z, k);
    return o.set(x, lerp(from.y, b.y - inv.y + 0.6, k) + 24 * k * (1 - k), z);
  };
  const p = new THREE.Vector3();
  /** 飛到鏡頭前就縮小，不擋視線 */
  const far = (q, cam, a = 7, b = 19) => (cam ? smooth(a, b, Math.hypot(q.x + inv.x - cam.x, q.y + inv.y - cam.y, q.z + inv.z - cam.z)) : 1);
  return {
    AIM,
    tick(t, cam) {
      const on = C.shots.length + C.booms.length > 0 && !(cam && Math.abs(cam.z - inv.z - from.z) > 320); // 沒人在裡面、或離城堡很遠
      if (!on && !this.on) return;
      this.on = on;
      const T = sim.racing ? sim.raceT : 0;
      balls.forEach((m, i) => {
        const b = C.shots.find((s) => s.n % N === i);
        m.ring.visible = m.fill.visible = !!b;
        m.ball.visible = false;
        for (let j = 0; j < TRAIL; j++) bits.setMatrixAt(N * BITS + i * TRAIL + j, ZERO);
        if (!b) return;
        const a = T - b.t0;
        const all = b.t1 - b.t0;
        const R = (C.fire.r + 0.6) * 2;
        for (const q of [m.ring, m.fill]) q.position.set(b.x - inv.x, b.y - inv.y + 0.09, b.z - inv.z);
        m.ring.scale.setScalar(R * smooth(0, 0.16, a));
        m.fill.scale.setScalar(R * clamp(a / all, 0.02, 1));
        m.ring.material.opacity = 0.95;
        m.fill.material.opacity = 0.42;
        if (a < AIM) return;
        const k = (a - AIM) / (all - AIM);
        m.ball.visible = true;
        at(b, k, m.ball.position);
        m.ball.rotation.set(t * 7, t * 3, 0);
        m.ball.scale.setScalar(Math.max(0.001, (0.5 + 0.5 * smooth(0, 0.25, k)) * far(m.ball.position, cam, 5, 9.5)));
        for (let j = 0; j < TRAIL; j++) {
          const kk = k - (j + 1.4) * 0.032;
          if (kk < 0) continue;
          at(b, kk, p);
          bits.setMatrixAt(N * BITS + i * TRAIL + j, mat4(p.x + (hash(j, 4) - 0.5) * 0.9, p.y + (hash(j, 5) - 0.5) * 0.9, p.z, t * 5 + j, j, 0, Math.max(0.001, (1.25 - j * 0.17) * far(p, cam))));
        }
      });
      for (let i = 0; i < N; i++) {
        const b = C.booms.find((s) => s.n % N === i && T - s.t1 < 0.95 && T >= s.t1);
        for (let j = 0; j < BITS; j++) {
          const id = i * BITS + j;
          if (!b) { bits.setMatrixAt(id, ZERO); continue; }
          const a = T - b.t1;
          const w = hash(id, 2) * Math.PI * 2;
          const v = 3 + hash(id, 3) * 7;
          const up = 7 + hash(id, 4) * 9;
          const k = (0.3 + hash(id, 5) * 0.55) * smooth(0.95, 0.35, a) * smooth(-0.02, 0.05, a);
          p.set(b.x - inv.x + Math.cos(w) * v * a, Math.max(0.2, b.y - inv.y + 0.5 + up * a - 13 * a * a), b.z - inv.z + Math.sin(w) * v * a);
          bits.setMatrixAt(id, mat4(p.x, p.y, p.z, a * 6 + id, id, 0, Math.max(0.001, k * far(p, cam))));
        }
      }
      bits.instanceMatrix.needsUpdate = true;
    },
  };
}
