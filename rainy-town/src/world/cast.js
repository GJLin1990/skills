// The townspeople: the player's character, walkers on their rounds, vendors, customers and people eating.
import * as THREE from 'three';
import { RNG } from '../lib/util.js';

export function createCast({ scene, mat, town, enabled = true, count = 20, createPeople = null }) {
  const group = new THREE.Group(); group.name = 'people'; scene.add(group);
  const out = { player: null, walkers: [], statics: [], followers: [], group, update() {} };
  if (!enabled || !createPeople) return out;
  const people = createPeople(mat, { seed: 7 }); const rng = new RNG(99);
  const presets = people.presets; const isVendor = (p) => !!p.apron, isChild = (p) => p.age === 'child';
  const vendors = presets.filter(isVendor), child = presets.find(isChild), partner = presets.find(p => p.group === 'couple' && !p.umbrella), walkersP = presets.filter(p => !isVendor(p) && !isChild(p) && !(p.group === 'couple' && !p.umbrella));
  // give repeated presets their own colours so the street does not look cloned
  const TOPS = ['#c8553d', '#3f6f8f', '#e3d7bf', '#5d7f6b', '#d9a441', '#7a6a9a', '#2f4a66', '#d98f9a', '#8fa7c4', '#4a4f57', '#b9c7a6'];
  const BROLLY = ['#2f4a7a', '#b3362a', '#2f7f66', '#e0a52e', '#3a3f48', '#c06a8f', '#5f86b3', '#7a4a8a', '#d9d4c6'];
  const COATS = ['#f2c22c', '#e58fb0', '#3f78b5', '#6fbf9a', '#e2e2dc'];
  const used = new Map();
  const vary = (spec) => {
    const n = used.get(spec.name) || 0; used.set(spec.name, n + 1); if (n === 0) return spec;
    const v = { ...spec, seed: (spec.seed || 1) + n * 17 };
    if (spec.top && spec.top.color && !spec.top.pattern && spec.top.type !== 'shirtS') v.top = { ...spec.top, color: spec.top.type === 'raincoat' ? COATS[(n + (spec.seed || 0)) % COATS.length] : TOPS[(n * 3 + (spec.seed || 0)) % TOPS.length] };
    if (spec.umbrella) v.umbrella = n % 3 === 1 ? { type: 'clear' } : { type: 'solid', color: BROLLY[(n * 2 + (spec.seed || 0)) % BROLLY.length] };
    if (spec.bagColor) v.bagColor = TOPS[(n * 5 + 1) % TOPS.length];
    return v;
  };
  const make = (spec, over = {}) => { const p = people.make({ ...spec, ...over }); p.root.traverse(o => { if (o.isMesh) { o.castShadow = true; } }); group.add(p.root); return p; };

  out.player = make(people.playerSpec);

  let vi = 0, wi = 0;
  for (const s of town.statics) {
    let spec; const sheltered = s.pos.y > 0.1 || s.role === 'vendor' || s.pose === 'sit';
    if (s.role === 'vendor' && vendors.length) spec = vendors[vi++ % vendors.length]; else { do { spec = walkersP[(wi += 3) % walkersP.length]; } while (sheltered && spec.top && spec.top.type === 'raincoat'); }
    const vs = vary(spec); const p = make(vs, { ...(sheltered ? { umbrella: null } : {}), pose: undefined, bag: s.pose === 'sit' ? undefined : vs.bag });
    p.root.position.copy(s.pos); p.root.rotation.y = s.yaw || 0; if (p.setPose) p.setPose(s.pose || 'stand');
    out.statics.push({ person: p, ph: rng.range(0, 10) });
  }
  const lanes = town.walkLanes;
  for (let i = 0; i < count; i++) {
    const lane = lanes[i % lanes.length]; const spec = walkersP[(i * 5 + 2) % walkersP.length];
    const covered = lane.y > 0.1;
    const p = make(vary(spec), { pose: undefined, ...(covered && rng.chance(0.6) ? { umbrella: null } : {}) }); if (p.setPose) p.setPose('walk');
    const dir = rng.sign(); const z = lane.z1 + (lane.z0 - lane.z1) * rng.next();
    const w = { person: p, lane, dir, z, speed: (spec.speed || 1) * rng.range(0.95, 1.25), ph: rng.range(0, 100), yaw: dir > 0 ? 0 : Math.PI, off: rng.range(-1, 1) };
    p.root.position.set(lane.x + w.off * lane.w * 0.6, lane.y, z); p.root.rotation.y = w.yaw;
    out.walkers.push(w);
    // the child in the yellow raincoat trots along beside mum
    if (child && spec.name === '媽媽' && !out.followers.some(f => f.kind === 'kid')) { const k = make(child, {}); if (k.setPose) k.setPose('walk'); k.root.position.copy(p.root.position); out.followers.push({ kind: 'kid', person: k, lead: w, yaw: w.yaw, side: 0.55, wander: 0.25 }); }
    if (spec.group === 'couple' && spec.umbrella && partner && !out.followers.some(f => f.kind === 'couple')) { const g = make(partner, { umbrella: null, pose: undefined }); if (g.setPose) g.setPose('walk'); g.root.position.copy(p.root.position); out.followers.push({ kind: 'couple', person: g, lead: w, yaw: w.yaw, side: -0.4, wander: 0.0 }); }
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
    }
    for (const k of out.followers) { const lead = k.lead.person.root;
      const tx = lead.position.x + Math.cos(k.lead.yaw) * k.side, tz = lead.position.z - Math.sin(k.lead.yaw) * k.side + Math.sin(time * 0.7) * k.wander;
      const r = k.person.root; const dx = tx - r.position.x, dz = tz - r.position.z; const dist = Math.hypot(dx, dz); const sp = Math.min(2.2, dist * 2.5 + k.lead.speed * 0.5);
      if (dist > 0.02) { r.position.x += dx / dist * Math.min(dist, sp * dt); r.position.z += dz / dist * Math.min(dist, sp * dt); }
      let d = (dist > 0.25 ? Math.atan2(dx, dz) : k.lead.yaw) - k.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); k.yaw += d * Math.min(1, dt * 6);
      r.position.y = lead.position.y; r.rotation.y = k.yaw; k.person.update(dt, Math.min(sp, k.lead.speed * 1.15)); }
  };
  return out;
}
