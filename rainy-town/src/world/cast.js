// The townspeople: the player's character, walkers on their rounds, vendors, customers and people eating.
import * as THREE from 'three';
import { RNG } from '../lib/util.js';

export function createCast({ scene, mat, town, enabled = true, count = 20, createPeople = null }) {
  const group = new THREE.Group(); group.name = 'people'; scene.add(group);
  const out = { player: null, walkers: [], statics: [], group, update() {} };
  if (!enabled || !createPeople) return out;
  const people = createPeople(mat, { seed: 7 }); const rng = new RNG(99);
  const presets = people.presets; const byRole = (re) => presets.filter(p => re.test((p.role || '') + ' ' + (p.name || '') + ' ' + (p.id || '')));
  const vendors = byRole(/vendor|攤|老闆/i), walkersP = presets.filter(p => !/vendor|child|kid|小孩/i.test((p.role || '') + ' ' + (p.name || '') + ' ' + (p.id || '')));
  const make = (spec, over = {}) => { const p = people.make({ ...spec, ...over }); p.root.traverse(o => { if (o.isMesh) { o.castShadow = true; } }); group.add(p.root); return p; };

  out.player = make(people.playerSpec);

  let vi = 0, wi = 0;
  for (const s of town.statics) {
    let spec; const sheltered = s.pos.y > 0.1 || s.role === 'vendor' || s.pose === 'sit';
    if (s.role === 'vendor' && vendors.length) spec = vendors[vi++ % vendors.length]; else spec = walkersP[(wi += 3) % walkersP.length];
    const p = make(spec, sheltered ? { umbrella: null } : {});
    p.root.position.copy(s.pos); p.root.rotation.y = s.yaw || 0; if (p.setPose) p.setPose(s.pose || 'stand');
    out.statics.push({ person: p, ph: rng.range(0, 10) });
  }
  const lanes = town.walkLanes;
  for (let i = 0; i < count; i++) {
    const lane = lanes[i % lanes.length]; const spec = presets[(i * 5 + 2) % presets.length];
    const covered = lane.y > 0.1;
    const p = make(spec, covered && rng.chance(0.6) ? { umbrella: null } : {}); if (p.setPose) p.setPose('walk');
    const dir = rng.sign(); const z = lane.z1 + (lane.z0 - lane.z1) * rng.next();
    out.walkers.push({ person: p, lane, dir, z, speed: rng.range(0.85, 1.35), ph: rng.range(0, 100), yaw: dir > 0 ? 0 : Math.PI, off: rng.range(-1, 1) });
  }
  const _v = new THREE.Vector3();
  out.update = (dt, time, camera) => {
    out.statics.forEach(s => s.person.update(dt, 0));
    for (const w of out.walkers) {
      const L = w.lane; w.z += w.dir * w.speed * dt;
      if (w.z > L.z0) { w.z = L.z0; w.dir = -1; } else if (w.z < L.z1) { w.z = L.z1; w.dir = 1; }
      let x = L.x + Math.sin(time * 0.13 + w.ph) * L.w + w.off * L.w * 0.6;
      // step around kerbside obstacles
      for (const c of town.colliders) { const dz = w.z - c.z; if (Math.abs(dz) < c.r + 0.6) { const dx = x - c.x; const need = c.r + 0.38; if (Math.abs(dx) < need) x = c.x + (dx >= 0 ? 1 : -1) * need * Math.cos(dz / (c.r + 0.6) * Math.PI / 2) + dx * (1 - Math.cos(dz / (c.r + 0.6) * Math.PI / 2)); } }
      const root = w.person.root; const px = root.position.x;
      const want = Math.atan2((x - px) * 2.0, w.dir); let d = want - w.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); w.yaw += d * Math.min(1, dt * 4);
      root.position.set(px + (x - px) * Math.min(1, dt * 3), L.y, w.z); root.rotation.y = w.yaw;
      const far = _v.copy(root.position).sub(camera.position).lengthSq() > 70 * 70;
      if (!far) w.person.update(dt, w.speed);
      root.visible = !far || true;
    }
  };
  return out;
}
