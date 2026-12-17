// Character review page.  Params: only=<index|player>  pose=<walk|stand|phone|vendor|sit>  speed=<m/s>  t=<seconds simulated>
//                           lineup=1 (everyone)  phases=1 (same person at 4 walk phases)  cam=x,y,z,tx,ty,tz  yaw=<deg>
import * as THREE from 'three';
import { createStudio } from './studio.js';
import { createMaterials } from '../materials.js';
import { createPeople } from '../world/people.js';

const studio = createStudio({});
const q = studio.q;
const mat = createMaterials({});
const t0 = performance.now();
const people = createPeople(mat, {});
const tAtlas = performance.now() - t0;
const specOf = (k) => (k === 'player' ? people.playerSpec : people.presets[Number(k) || 0]);
const list = [];
const speedQ = q.get('speed');
const add = (spec, x, z, yaw = 0, opt = {}) => {
  const s = { ...spec }; if (q.get('pose')) s.pose = q.get('pose');
  const p = people.make(s); p.root.position.set(x, 0, z); p.root.rotation.y = yaw; studio.scene.add(p.root);
  const sp = opt.speed ?? (speedQ !== null ? Number(speedQ) : (s.pose && s.pose !== 'walk' ? 0 : (s.speed || 1.2)));
  list.push({ p, speed: sp, phase: opt.phase }); return p;
};
const yaw = (Number(q.get('yaw') || 0)) * Math.PI / 180;
if (q.get('lineup')) {
  const all = [people.playerSpec, ...people.presets]; const per = 10;
  all.forEach((s, i) => add(s, (i % per - (per - 1) / 2) * 0.95, -Math.floor(i / per) * 1.6, yaw, { speed: speedQ !== null ? Number(speedQ) : 0 }));
} else if (q.get('phases')) {
  for (let i = 0; i < 4; i++) add(specOf(q.get('only') || 'player'), (i - 1.5) * 1.15, 0, yaw, { phase: i / 4 * 0.5 + 0.02, speed: Number(speedQ ?? 1.3) });
} else add(specOf(q.get('only') || 'player'), 0, 0, yaw);

// simulate t seconds so poses settle and walk cycles reach a readable phase
const T = Number(q.get('t') || 1); const dt = 1 / 60;
for (const e of list) {
  if (e.phase !== undefined) e.p.phase = e.phase;
  for (let i = 0; i < Math.round(T / dt); i++) { e.p.update(dt, e.speed); if (e.phase !== undefined) e.p.phase = e.phase; }
  e.p.update(0, e.speed);
}
let tris = 0, draws = 0; for (const e of list) { tris += e.p.tris; draws += e.p.draws; }
console.warn(`atlas ${tAtlas.toFixed(0)} ms; people: ${list.length}  tris/person≈${Math.round(tris / list.length)}  draws/person≈${(draws / list.length).toFixed(1)}  max tris ${Math.max(...list.map(e => e.p.tris))}`);
studio.state.update = () => {};
studio.start();
