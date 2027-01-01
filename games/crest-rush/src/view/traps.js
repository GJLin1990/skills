// 魔王城堡的機關：三格輪流升降的閘門、魔王吐的火球（落地前地上先亮紅圈）、炸開的方塊
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../sim/world.js';
import { canvasTexture } from './kit.js';
import { model } from './solid.js';

const hash = (n, k) => { const s = Math.sin(n * 91.7 + k * 47.3 + 3.1) * 43758.5453; return s - Math.floor(s); };
const AIM = 0.32; // 仰頭吸一口氣要多久，火球才從嘴巴出來
const BITS = 26;
const TRAIL = 6;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const M = new THREE.Matrix4();
const V = new THREE.Vector3();
const S = new THREE.Vector3();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const mat4 = (x, y, z, rx, ry, rz, k) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.setScalar(k));

/** 16 格的像素圖：'x' 塗滿 */
function icon(rows, ink, back) {
  const n = rows.length;
  const t = canvasTexture(n * 8, n * 8, (g) => {
    g.fillStyle = back;
    g.fillRect(0, 0, n * 8, n * 8);
    g.fillStyle = ink;
    rows.forEach((r, y) => [...r].forEach((c, x) => c === 'x' && g.fillRect(x * 8, y * 8, 8, 8)));
  });
  t.magFilter = THREE.NearestFilter;
  return t;
}
const DOWN = ['...........', '....xxx....', '....xxx....', '....xxx....', '....xxx....', '.xxxxxxxxx.', '..xxxxxxx..', '...xxxxx...', '....xxx....', '.....x.....', '...........'];
const STOP = ['...........', '.xx.....xx.', '.xxx...xxx.', '..xxx.xxx..', '...xxxxx...', '....xxx....', '...xxxxx...', '..xxx.xxx..', '.xxx...xxx.', '.xx.....xx.', '...........'];

/** 地上的紅圈：外圈固定，裡面那塊慢慢變大，滿了就是落地 */
function disc(ring) {
  const N = 30;
  const t = canvasTexture(N * 4, N * 4, (g) => {
    g.clearRect(0, 0, N * 4, N * 4);
    g.fillStyle = '#fff';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const r = Math.hypot(x - N / 2 + 0.5, y - N / 2 + 0.5);
      if (r < N / 2 && (!ring || r > N / 2 - 2.6)) g.fillRect(x * 4, y * 4, 4, 4);
    }
  });
  t.magFilter = THREE.NearestFilter;
  return t;
}

/** castle：sim.castle；g：城堡的群組；mouth：火球從哪裡出來（群組座標） */
export function traps(sim, g, mat, mouth) {
  const C = sim.castle;
  const inv = g.position;
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const glow = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...o });
  const put = (m, x, y, z, ry = 0) => { m.position.set(x - inv.x, y - inv.y, z - inv.z); m.rotation.y = ry; g.add(m); return m; };

  /* 閘門 */
  const go = new THREE.MeshBasicMaterial({ map: icon(DOWN, '#b8ffb0', '#1f4a3a') });
  const no = new THREE.MeshBasicMaterial({ map: icon(STOP, '#ffd9d2', '#c22a3c') });
  const plate = new THREE.PlaneGeometry(2, 2);
  const gates = C.gates.map((q) => {
    const frame = put(new THREE.Mesh(model('pxGateway', 0).geo, mat), q.x, q.y, q.z, q.yaw);
    frame.castShadow = frame.receiveShadow = true;
    const back = [Math.sin(q.yaw), Math.cos(q.yaw)];
    return q.lanes.map((l) => {
      const grate = put(new THREE.Mesh(model('pxGrate', 0).geo, mat), l.x, q.y, l.z, q.yaw);
      grate.castShadow = true;
      const sign = put(new THREE.Mesh(plate, go), l.x - back[0] * 1.3, q.y + 7.95, l.z - back[1] * 1.3, q.yaw + Math.PI);
      const mark = put(new THREE.Mesh(flat, glow({ color: '#ff2f45', opacity: 0 })), l.x - back[0] * 3.2, q.y + 0.07, l.z - back[1] * 3.2, q.yaw);
      mark.scale.set(q.wide - 0.3, 1, 5.2);
      mark.renderOrder = 2;
      return { grate, sign, mark, y: q.y - inv.y };
    });
  });

  /* 火球 */
  const ringT = disc(true);
  const fillT = disc(false);
  const balls = [0, 1, 2].map(() => {
    const ball = new THREE.Mesh(model('pxBall', 0).geo, mat);
    const ring = new THREE.Mesh(flat, glow({ map: ringT, color: '#ff3a4a' }));
    const fill = new THREE.Mesh(flat, glow({ map: fillT, color: '#ff6a3a' }));
    for (const m of [ring, fill]) { m.renderOrder = 3; g.add(m); }
    g.add(ball);
    return { ball, ring, fill };
  });
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const bits = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: '#ffffff' }), 3 * (BITS + TRAIL));
  bits.frustumCulled = false;
  const hot = ['#fff2b0', '#ffc23a', '#ff8a2a', '#ff5a2a', '#6a4a86'].map((c) => new THREE.Color(c));
  for (let i = 0; i < 3 * BITS; i++) bits.setColorAt(i, hot[Math.floor(hash(i, 1) * 5)]);
  for (let i = 0; i < 3 * TRAIL; i++) bits.setColorAt(3 * BITS + i, hot[1 + Math.floor((i % TRAIL) / 2)]);
  g.add(bits);

  const from = new THREE.Vector3(...mouth);
  const at = (b, k, o) => {
    const x = lerp(from.x, b.x - inv.x, k);
    const z = lerp(from.z, b.z - inv.z, k);
    return o.set(x, lerp(from.y, b.y - inv.y + 0.6, k) + 24 * k * (1 - k), z);
  };
  const p = new THREE.Vector3();
  return {
    AIM,
    tick(t, cam) {
      const dt = this.was === undefined ? 9 : clamp(t - this.was, 0, 0.1);
      this.was = t;
      if (cam && Math.abs(cam.z - C.gates[0].z) > 300) return; // 離城堡很遠，看不到
      const T = sim.racing ? sim.raceT : 0;
      C.gates.forEach((q, i) => gates[i].forEach((m, k) => {
        const l = q.lanes[k];
        const red = C.closing(q, k, T);
        m.grate.position.y = m.y + 6 * (1 - l.h) + (l.h < 0.02 && red && C.plan(q, k, T + 0.5) > 0 ? 0.05 * Math.sin(t * 42) : 0); // 要掉下來以前先抖一抖
        m.sign.material = red ? no : go;
        const o = m.mark.material;
        o.opacity += ((red ? 0.5 : 0) - o.opacity) * (1 - Math.exp(-dt * 9));
        m.mark.visible = o.opacity > 0.01;
      }));
      balls.forEach((m, i) => {
        const b = C.shots.find((s) => s.n % 3 === i);
        m.ring.visible = m.fill.visible = !!b;
        m.ball.visible = false;
        for (let j = 0; j < TRAIL; j++) bits.setMatrixAt(3 * BITS + i * TRAIL + j, ZERO);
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
        m.ball.scale.setScalar(0.5 + 0.5 * smooth(0, 0.25, k));
        for (let j = 0; j < TRAIL; j++) {
          const kk = k - (j + 1.4) * 0.032;
          if (kk < 0) continue;
          at(b, kk, p);
          bits.setMatrixAt(3 * BITS + i * TRAIL + j, mat4(p.x + (hash(j, 4) - 0.5) * 0.9, p.y + (hash(j, 5) - 0.5) * 0.9, p.z, t * 5 + j, j, 0, 1.25 - j * 0.17));
        }
      });
      for (let i = 0; i < 3; i++) {
        const b = C.booms.find((s) => s.n % 3 === i && T - s.t1 < 0.95 && T >= s.t1);
        for (let j = 0; j < BITS; j++) {
          const id = i * BITS + j;
          if (!b) { bits.setMatrixAt(id, ZERO); continue; }
          const a = T - b.t1;
          const w = hash(id, 2) * Math.PI * 2;
          const v = 3 + hash(id, 3) * 7;
          const up = 7 + hash(id, 4) * 9;
          const k = (0.3 + hash(id, 5) * 0.55) * smooth(0.95, 0.35, a) * smooth(-0.02, 0.05, a);
          p.set(b.x - inv.x + Math.cos(w) * v * a, Math.max(0.2, b.y - inv.y + 0.5 + up * a - 13 * a * a), b.z - inv.z + Math.sin(w) * v * a);
          const near = cam ? smooth(3, 11, Math.hypot(p.x + inv.x - cam.x, p.y + inv.y - cam.y, p.z + inv.z - cam.z)) : 1; // 飛到鏡頭前就縮小，不擋視線
          bits.setMatrixAt(id, mat4(p.x, p.y, p.z, a * 6 + id, id, 0, Math.max(0.001, k * near)));
        }
      }
      bits.instanceMatrix.needsUpdate = true;
    },
  };
}
