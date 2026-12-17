// Set dressing: food carts, tables, scooters, plants, clutter — and where the townspeople stand and walk.
import * as THREE from 'three';
import { M, boxB, box, tint, cylB } from '../lib/geo.js';
import { RNG, TAU } from '../lib/util.js';
import { DIM } from './buildings.js';
import { ROAD } from './street.js';
import { createCritters } from './critters.js';

export function dressTown(env, town) {
  const { B, mat, flora } = env; const F = env.furn || {}, S = env.stalls || {}, V = env.vehicles || {}; const K = createCritters(mat);
  const rng = new RNG(4242); const { ARC, CURB } = DIM;
  const lot = (side, shop) => town.lots[side < 0 ? 'L' : 'R'].find(l => l.shop && l.spec.shop === shop && !l.spec.far);
  // building-local (lx along the street, lz toward the road) -> world
  const lp = (info, lx, lz, y = 0) => info.side < 0 ? new THREE.Vector3(-ROAD + lz, y, info.zc - lx) : new THREE.Vector3(ROAD - lz, y, info.zc + lx);
  const yawOut = (info) => info.side < 0 ? Math.PI / 2 : -Math.PI / 2;
  const add = (r) => { if (!r) return r; if (r.lights) for (const l of r.lights) town.lights.push({ ...l, kind: l.kind || 'stall' }); if (r.steam) for (const s of r.steam) town.steam.push({ pos: s.pos || s, kind: 'steam' }); return r; };
  const call = (obj, fn, ...a) => (obj[fn] ? add(obj[fn](...a)) : null);
  const blocked = (x, z, r = 0.9) => town.colliders.some(c => Math.hypot(c.x - x, c.z - z) < c.r + r);

  // ---------- street-food carts along the kerb ----------
  const cart = (kind, x, z, ry, people = true) => {
    const info = call(S, 'addCart', B, M(x, 0, z, ry), { kind }); town.colliders.push({ x, z, r: 1.15 });
    if (info && people) {
      if (info.vendorSpot) town.statics.push({ pos: info.vendorSpot, yaw: info.vendorFacing ?? ry, pose: 'vendor', role: 'vendor' });
      if (info.customerSpots && info.customerSpots[0]) town.statics.push({ pos: info.customerSpots[0], yaw: ry + Math.PI, pose: 'stand', role: 'customer' });
    }
    return info;
  };
  cart('cottoncandy', -ROAD + 1.0, 5.3, Math.PI / 2);
  cart('tanghulu', ROAD - 1.0, 4.4, -Math.PI / 2);
  cart('wheelcake', -ROAD + 1.0, 1.7, Math.PI / 2);
  cart('bubbletea', -ROAD + 1.0, -6.3, Math.PI / 2);
  cart('sausage', ROAD - 1.0, -0.9, -Math.PI / 2);
  cart('scallion', -ROAD + 1.0, -21.6, Math.PI / 2);
  cart('douhua', ROAD + 2.6, town.PLAZA.z0 - 3.2, -Math.PI / 2 - 0.5);
  cart('sweetpotato', ROAD + 3.2, town.PLAZA.z1 + 3.0, -Math.PI / 2 + 0.4, true);
  cart('wheelcake', ROAD - 1.0, -52.5, -Math.PI / 2); cart('sausage', -ROAD + 1.0, -66, Math.PI / 2, false);

  // ---------- shopfront life ----------
  const seat = (p, yaw, n = 4, seed = 1) => {
    call(S, 'addFoldingTable', B, M(p.x, p.y, p.z, yaw), { set: true, seed }); town.colliders.push({ x: p.x, z: p.z, r: 0.55 });
    const spots = [];
    for (let i = 0; i < n; i++) { const a = yaw + i * Math.PI / 2 + Math.PI / 4 * 0; const sx = p.x + Math.cos(a) * 0.72, sz = p.z + Math.sin(a) * 0.72; call(S, 'addStool', B, M(sx, p.y, sz, rng.range(0, 6)), { color: i % 2 ? 0xc8281e : 0x2a5fa8 }); spots.push({ pos: new THREE.Vector3(sx, p.y, sz), yaw: Math.atan2(p.x - sx, p.z - sz) }); }
    return spots;
  };
  let l;
  if ((l = lot(-1, 'douhua'))) { const s1 = seat(lp(l, -1.1, -1.5, CURB), 0.2, 4, 3), s2 = seat(lp(l, 1.3, -1.9, CURB), 0.9, 4, 4);
    town.statics.push({ ...s1[0], pose: 'sit', role: 'eater' }, { ...s1[2], pose: 'sit', role: 'eater' }, { ...s2[1], pose: 'sit', role: 'eater' });
    call(S, 'addMenuBoard', B, M(lp(l, 2.0, 0.35).x, 0, lp(l, 2.0, 0.35).z, yawOut(l)), { kind: 'chalk', title: '阿滿姨豆花', items: [['花生豆花', 40], ['粉圓豆花', 40], ['紅豆湯圓', 50]] }); }
  if ((l = lot(-1, 'noodle'))) { const p = lp(l, 1.2, -0.55, CURB); const r = call(S, 'addNoodleStation', B, M(p.x, CURB, p.z, yawOut(l)), {}); town.colliders.push({ x: p.x, z: p.z, r: 1.0 });
    if (r && r.vendorSpot) town.statics.push({ pos: r.vendorSpot, yaw: r.vendorFacing ?? yawOut(l), pose: 'vendor', role: 'vendor' });
    const s1 = seat(lp(l, -1.3, -1.7, CURB), 0.5, 4, 6); town.statics.push({ ...s1[1], pose: 'sit', role: 'eater' }, { ...s1[3], pose: 'sit', role: 'eater' });
    call(S, 'addGasCylinder', B, M(lp(l, 2.3, -0.3).x, CURB, lp(l, 2.3, -0.3).z), {}); }
  if ((l = lot(-1, 'fruit'))) { const p = lp(l, 0, -0.75, CURB); call(S, 'addFruitDisplay', B, M(p.x, CURB, p.z, yawOut(l)), { w: 3.4 }); town.colliders.push({ x: p.x, z: p.z - 0.9, r: 0.9 }, { x: p.x, z: p.z + 0.9, r: 0.9 });
    town.statics.push({ pos: lp(l, 0.6, -2.1, CURB), yaw: yawOut(l), pose: 'vendor', role: 'vendor' }, { pos: lp(l, -0.4, 0.5, 0), yaw: yawOut(l) + Math.PI, pose: 'stand', role: 'customer' });
    for (let i = 0; i < 3; i++) call(S, 'addCrate', B, M(lp(l, -2.3 + i * 0.1, -2.6).x, CURB, lp(l, -2.3, -2.6).z + i * 0.02), { stack: 2 + (i % 2), color: [0x1f5fae, 0xc8281e, 0x2f8f4e][i], seed: i }); }
  if ((l = lot(-1, 'breakfast'))) { const p = lp(l, 0.9, -0.6, CURB); const r = call(S, 'addBreakfastGriddle', B, M(p.x, CURB, p.z, yawOut(l)), {}); town.colliders.push({ x: p.x, z: p.z, r: 0.9 });
    const q = lp(l, -1.5, -0.5, CURB); call(S, 'addSteamerStack', B, M(q.x, CURB, q.z, yawOut(l)), {}); town.colliders.push({ x: q.x, z: q.z, r: 0.5 });
    if (r && r.vendorSpot) town.statics.push({ pos: r.vendorSpot, yaw: r.vendorFacing ?? yawOut(l), pose: 'vendor', role: 'vendor' }); }
  if ((l = lot(-1, 'tea'))) { const p = lp(l, -1.7, 0.4); call(S, 'addMenuBoard', B, M(p.x, 0, p.z, yawOut(l) + 0.3), { kind: 'lit', text: '青霧茶舖', sub: '第二杯半價' }); town.statics.push({ pos: lp(l, 0.2, -2.4, CURB), yaw: yawOut(l), pose: 'vendor', role: 'vendor' }, { pos: lp(l, 0.5, -1.2, CURB), yaw: yawOut(l) + Math.PI, pose: 'phone', role: 'customer' }); }
  if ((l = lot(-1, 'bookstore'))) { const p = lp(l, -2.0, -2.7, CURB); call(S, 'addUmbrellaStand', B, M(p.x, CURB, p.z), {}); const q = lp(l, 1.6, -2.6, CURB); call(S, 'addNewspaperRack', B, M(q.x, CURB, q.z, yawOut(l)), {}); town.statics.push({ pos: lp(l, 0.9, -1.9, CURB), yaw: yawOut(l) + Math.PI + 0.3, pose: 'phone', role: 'reader' }); }
  if ((l = lot(-1, 'grocery'))) { for (let i = 0; i < 3; i++) { const p = lp(l, -1.8 + i * 0.7, -2.5, CURB); call(S, 'addCrate', B, M(p.x, CURB, p.z, 0.1 * i), { stack: 1 + (i % 2), color: 0xe0a52e, seed: i + 5 }); } const p = lp(l, 1.9, -2.4, CURB); call(S, 'addCooler', B, M(p.x, CURB, p.z, 0.2), {}); }
  if ((l = lot(-1, 'mart'))) { const p = lp(l, -3.9, -2.75, CURB); call(S, 'addUmbrellaStand', B, M(p.x, CURB, p.z), {}); town.statics.push({ pos: lp(l, 2.6, -1.4, CURB), yaw: yawOut(l) + 0.4, pose: 'phone', role: 'idle' }); }
  if ((l = lot(-1, 'hardware'))) { for (let i = 0; i < 2; i++) { const p = lp(l, -1.6 + i * 2.6, -2.4, CURB); call(S, 'addCardboardBoxes', B, M(p.x, CURB, p.z, i), { n: 3 + i, seed: i }); } const p = lp(l, 0.6, -0.4, CURB); call(S, 'addBucket', B, M(p.x, CURB, p.z), { color: 0x2a5fa8 }); call(S, 'addTrolley', B, M(lp(l, 1.9, -1.2).x, CURB, lp(l, 1.9, -1.2).z, 0.6), {}); }
  if ((l = lot(1, 'scooter'))) { for (let i = 0; i < 2; i++) { const p = lp(l, -1.2 + i * 1.5, -1.6, CURB); call(V, 'addScooter', B, M(p.x, CURB, p.z, yawOut(l) + 0.4 - i * 0.9), { parked: true, stand: 'center', color: [0x9aa3a6, 0x2a5fa8][i], seed: 80 + i }); } const p = lp(l, 2.0, -2.6, CURB); call(S, 'addCardboardBoxes', B, M(p.x, CURB, p.z), { n: 4, seed: 9 }); }
  if ((l = lot(1, 'bakery'))) { const p = lp(l, 1.8, 0.4); call(S, 'addMenuBoard', B, M(p.x, 0, p.z, yawOut(l) - 0.25), { kind: 'chalk', title: '麥香烘焙', items: [['菠蘿麵包', 25], ['蔥花麵包', 30], ['紅豆吐司', 45]] }); }
  if ((l = lot(1, 'rice'))) { for (let i = 0; i < 3; i++) { const p = lp(l, -1.5 + i * 0.75, -2.5, CURB); B.add(mat.cloth, boxB(0.55, 0.3 + (i % 2) * 0.28, 0.4, 2), M(p.x, CURB, p.z, 0.1 * i), 0xe8dcc0); } }
  // a free-standing market parasol with a table in the square
  { const px = ROAD + 5.5, pz = town.PLAZA.z1 + 6.5; call(S, 'addParasol', B, M(px, 0, pz), { color: 0xb3362a }); const sp = seat(new THREE.Vector3(px + 0.2, 0, pz + 0.3), 0.3, 4, 12); town.statics.push({ ...sp[0], pose: 'sit', role: 'eater' }); town.colliders.push({ x: px, z: pz, r: 0.3 }); }

  // ---------- scooters lining the kerb ----------
  const COLORS = [0xd9d6cc, 0x1c1e22, 0x2a5fa8, 0xb3261e, 0x9aa3a6, 0xe0a52e, 0x2f8f7a, 0xd58aa8, 0x6a7a8c, 0xf2f0ea, 0x39424a];
  let si = 0;
  const scooterRow = (side, za, zb, step = 0.82) => {
    for (let z = za; z > zb; z -= step) {
      si++; const x = side * (ROAD - 1.02 + rng.range(-0.06, 0.06));
      if (blocked(x, z, 0.85) || rng.chance(0.14)) continue;
      const style = rng.pick(['classic', 'classic', 'sport', 'classic', 'delivery']);
      const ry = (side > 0 ? Math.PI / 2 : -Math.PI / 2) + rng.range(-0.12, 0.12) + (side > 0 ? 0.22 : -0.22);
      call(V, 'addScooter', B, M(x, 0, z, ry), { parked: true, color: rng.pick(COLORS), style, helmet: rng.chance(0.5) ? rng.pick(['seat', 'mirror']) : false, helmetColor: rng.pick([0x1c1e22, 0xf2f0ea, 0xb3261e, 0xe0a52e, 0x2a5fa8]), raincover: rng.chance(0.22), basket: rng.chance(0.2), seed: si });
      town.colliders.push({ x, z, r: 0.42 });
    }
  };
  scooterRow(-1, 19.5, 7.2); scooterRow(-1, -0.2, -3.6); scooterRow(-1, -9.0, -9.9); scooterRow(-1, -15.4, -19.2); scooterRow(-1, -24.4, -46); scooterRow(-1, -57, -64); scooterRow(-1, -68.5, -100, 0.9);
  scooterRow(1, 13.5, 11.2); scooterRow(1, 2.8, 1.0); scooterRow(1, -3.2, -7.6); scooterRow(1, -41.2, -43); scooterRow(1, -55.2, -99, 0.9);
  // the little blue truck, a taxi and two bicycles
  call(V, 'addTruck', B, M(ROAD - 1.25, 0, 17.6, Math.PI), { cargo: 'crates', lettering: '順發貨運', seed: 3 }); town.colliders.push({ x: ROAD - 1.25, z: 17.6, r: 1.5 }, { x: ROAD - 1.25, z: 19.4, r: 1.3 }, { x: ROAD - 1.25, z: 15.9, r: 1.3 });
  call(V, 'addCar', B, M(-ROAD + 1.3, 0, -12.3, 0), { taxi: true, lightsOn: false, seed: 5 }); town.colliders.push({ x: -ROAD + 1.3, z: -12.3, r: 1.4 }, { x: -ROAD + 1.3, z: -10.6, r: 1.2 }, { x: -ROAD + 1.3, z: -14.0, r: 1.2 });
  call(V, 'addCar', B, M(ROAD - 1.3, 0, -47.9, Math.PI), { color: 0x8a9aa6, seed: 7 }); town.colliders.push({ x: ROAD - 1.3, z: -47.9, r: 1.6 });
  call(V, 'addBicycle', B, M(-ROAD - 0.55, CURB, 8.0, 0.25), { parked: true, color: 0x2f8f7a, seed: 2 }); call(V, 'addBicycle', B, M(ROAD + 1.0, 0, town.PLAZA.z0 - 5.2, 1.2), { parked: true, color: 0xb3261e, seed: 4 });
  call(V, 'addTruck', B, M(-ROAD - 12, 0, (town.ALLEY.z0 + town.ALLEY.z1) / 2 - 0.2, Math.PI / 2), { cargo: 'gas', seed: 6 });

  // ---------- plants ----------
  const POTS = [0xa0553a, 0x8d4a34, 0x3b6ea0, 0xd9d6cc, 0x5a6a5a, 0xb9793f, 0x2a2e30];
  const KINDS = ['leaf', 'leaf', 'fern', 'round', 'yellow', 'bougainvillea', 'tree', 'leaf'];
  let pi = 0;
  for (const side of ['L', 'R']) for (const info of town.lots[side]) {
    if (info.spec.far && rng.chance(0.5)) continue; const hw = info.w / 2;
    const n = info.spec.front === 'home' || !info.shop ? rng.int(3, 6) : rng.int(1, 3);
    for (let i = 0; i < n; i++) {
      pi++; const sx = rng.sign(); const lx = sx * (hw - 0.62 - rng.range(0, 0.9) * (i > 1 ? 1 : 0)); const lz = i < 2 ? rng.range(-0.05, 0.22) : -ARC + rng.range(0.25, 0.5);
      const p = lp(info, lx, lz, lz > 0 ? 0 : CURB); if (blocked(p.x, p.z, 0.3)) continue;
      flora.addPot(B, p.x, p.y, p.z, { kind: rng.pick(KINDS), s: rng.range(0.85, 1.5), pot: rng.pick(POTS), seed: pi });
    }
    // greenery on balconies and roof edges
    if (!info.spec.far && info.spec.upper.includes('balcony')) { const fi = info.spec.upper.indexOf('balcony'); const y = DIM.H0 + fi * DIM.FH + 1.2;
      for (let i = 0; i < rng.int(1, 3); i++) { const p = lp(info, rng.range(-hw + 0.6, hw - 0.6), -0.06, y); flora.addPot(B, p.x, p.y - 0.02, p.z, { kind: rng.pick(['leaf', 'fern', 'bougainvillea', 'yellow', 'round']), s: rng.range(0.8, 1.1), pot: rng.pick(POTS), seed: pi * 3 + i }); } }
    if (!info.spec.far && rng.chance(0.35)) { const p0 = lp(info, -hw + 0.5, -0.1, info.top + 1.05), p1 = lp(info, hw - 0.5, -0.1, info.top + 1.05); flora.addDrift([p0.x, p0.y, p0.z], [p1.x, p1.y, p1.z], { r: 0.35, kind: 'leaf', n: 4, per: 9, size: 0.45, tone: 0x9cc084, seed: pi }); }
  }
  // bougainvillea: over the bookstore's sign beam, a balcony opposite, and the wall by the square
  if ((l = lot(-1, 'bookstore'))) { const a = lp(l, -2.5, 0.25, DIM.H0 + 0.55), b = lp(l, -0.4, 0.3, DIM.H0 + 0.5); flora.addDrift([a.x, a.y, a.z], [b.x, b.y, b.z], { r: 0.5, n: 5, per: 16, size: 0.5, seed: 5 }); const c = lp(l, -2.55, 0.3, 1.6); flora.addDrift([a.x, a.y, a.z], [c.x, c.y, c.z], { r: 0.3, n: 4, per: 10, size: 0.42, seed: 6 }); flora.addPot(B, c.x, 0, c.z, { kind: 'bougainvillea', s: 1.6, pot: 0x8d4a34, seed: 77 }); }
  if ((l = lot(1, 'bakery'))) { const a = lp(l, -2.2, 0.15, DIM.H0 + 1.1), b = lp(l, 2.2, 0.2, DIM.H0 + 1.0); flora.addDrift([a.x, a.y, a.z], [b.x, b.y, b.z], { r: 0.45, n: 6, per: 15, size: 0.5, seed: 8 }); }
  { const z0 = town.PLAZA.z0 - 0.4; flora.addDrift([ROAD + 1.2, 2.4, z0], [ROAD + 9, 2.9, z0], { r: 0.65, n: 9, per: 16, size: 0.55, seed: 11 }); flora.addDrift([ROAD + 1.0, 0.5, z0 - 0.3], [ROAD + 9, 0.5, z0 - 0.3], { r: 0.4, kind: 'leaf', n: 8, per: 10, size: 0.5, tone: 0x8fb57c, seed: 12 }); }
  // a row of big planters with yellow blossoms in front of the square, and weeds along the kerbs
  for (let i = 0; i < 6; i++) { const z = town.PLAZA.z0 - 3.6 - i * 3.6; if (Math.abs(z - (town.PLAZA.z0 + town.PLAZA.z1) / 2) < 3.2) continue; flora.addPot(B, ROAD + 0.55, 0, z, { kind: i % 2 ? 'yellow' : 'bougainvillea', s: 2.0, pot: 0x8f8d84, seed: 200 + i }); town.colliders.push({ x: ROAD + 0.55, z, r: 0.45 }); }
  for (let i = 0; i < 40; i++) { const side = rng.sign(), z = rng.range(-100, 20); flora.clump(side * (ROAD - 0.08), 0.05, z, 0.14, { n: 3, kind: 'fern', tone: 0x9dbd83, size: 0.3, sway: 0.25, rng, squash: 0.5, shadeMin: 0.8 }); }

  // ---------- the back alley ----------
  { const A = town.ALLEY; const zl = A.z0 - 0.35, zr = A.z1 + 0.35;
    for (let i = 0; i < 9; i++) { const x = -ROAD - 4.2 - i * 1.9 - rng.range(0, 0.6); flora.addPot(B, x, 0, i % 2 ? zl : zr, { kind: rng.pick(KINDS), s: rng.range(0.9, 1.6), pot: rng.pick(POTS), seed: 300 + i }); }
    call(V, 'addScooter', B, M(-ROAD - 6.4, 0, zr + 0.35, 0.15), { parked: true, color: 0x9aa3a6, style: 'classic', helmet: 'seat', helmetColor: 0xb3261e, seed: 91 });
    call(V, 'addBicycle', B, M(-ROAD - 9.6, 0, zl - 0.3, -0.1), { parked: true, color: 0x39424a, seed: 9 });
    call(S, 'addCrate', B, M(-ROAD - 3.2, 0, zr + 0.05), { stack: 3, color: 0x2f8f4e, seed: 31 }); call(S, 'addGasCylinder', B, M(-ROAD - 3.9, 0, zl - 0.0), {}); call(S, 'addGasCylinder', B, M(-ROAD - 4.3, 0, zl + 0.02), {});
    call(S, 'addBucket', B, M(-ROAD - 7.5, 0, zl - 0.05), { color: 0x2a5fa8 }); call(S, 'addCardboardBoxes', B, M(-ROAD - 12.5, 0, zr + 0.1, 0.3), { n: 4, seed: 15 });
    flora.addDrift([-ROAD - 14, 2.6, zl + 0.1], [-ROAD - 18, 3.0, zl + 0.1], { r: 0.55, n: 6, per: 14, size: 0.5, seed: 41 });
  }
  // ---------- the robins of 知更街, and the bookstore's dog ----------
  if ((l = lot(-1, 'bookstore'))) {
    const hw = l.w / 2; const a = lp(l, -hw + 0.9, -ARC * 0.42 + 0.22, DIM.H0 - 0.75); K.addRobin(B, M(a.x, a.y, a.z, yawOut(l) + 0.6));
    const b = lp(l, 1.4, 0.22, DIM.H0 + 0.38); K.addRobin(B, M(b.x, b.y, b.z, yawOut(l) - 0.3)); const b2 = lp(l, 1.62, 0.2, DIM.H0 + 0.38); K.addRobin(B, M(b2.x, b2.y, b2.z, yawOut(l) + 2.4));
    const d = lp(l, -1.25, -2.35, CURB); K.addDog(B, M(d.x, d.y, d.z, yawOut(l) + 0.25)); town.colliders.push({ x: d.x, z: d.z, r: 0.3 });
  }
  K.addRobin(B, M(town.BAN.x + 1.72, 0.56, town.BAN.z + 0.9, -1.2)); K.addRobin(B, M(town.BAN.x - 1.3, 0.56, town.BAN.z - 1.45, 2.2));
  if ((l = lot(-1, 'douhua'))) { const a = lp(l, 0.4, -0.02, DIM.H0 + 3.15 + 1.16); K.addRobin(B, M(a.x, a.y, a.z, yawOut(l) + 0.9)); }
  if ((l = lot(1, 'bakery'))) { const a = lp(l, -0.8, 0.2, DIM.H0 + 0.38); K.addRobin(B, M(a.x, a.y, a.z, yawOut(l) + 0.5)); }
  K.addRobin(B, M(-ROAD + 0.42, 1.28, town.GATE_Z + 0.2, 0.4));

  // ---------- where people walk ----------
  town.walkLanes.push(
    { x: -ROAD - 1.75, y: CURB, z0: 20, z1: -100, w: 0.5 }, { x: -ROAD - 1.1, y: CURB, z0: 16, z1: -46, w: 0.3 },
    { x: ROAD + 1.75, y: CURB, z0: 20, z1: -12.6, w: 0.5 }, { x: ROAD + 1.6, y: CURB, z0: -41.5, z1: -100, w: 0.4 },
    { x: -2.55, y: 0, z0: 22, z1: -100, w: 0.35 }, { x: 2.6, y: 0, z0: 22, z1: -100, w: 0.35 }, { x: 0.9, y: 0, z0: 10, z1: -60, w: 0.5 }, { x: -1.0, y: 0, z0: -4, z1: -90, w: 0.4 },
    { x: ROAD + 4.2, y: 0, z0: town.PLAZA.z0 - 2, z1: town.PLAZA.z1 + 2, w: 1.2 });
  // a few people simply standing about
  town.statics.push({ pos: new THREE.Vector3(ROAD + 9.5, 0.75, (town.PLAZA.z0 + town.PLAZA.z1) / 2 + 0.5), yaw: Math.PI / 2, pose: 'stand', role: 'worshipper' },
    { pos: new THREE.Vector3(ROAD + 1.9, CURB, 4.2), yaw: -Math.PI / 2 - 0.6, pose: 'phone', role: 'idle' });
}
