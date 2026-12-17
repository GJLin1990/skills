// Asset review page for street furniture. ?set=pole|signals|kerb|machines|wall|roof|all
import * as THREE from 'three';
import { createStudio } from './studio.js';
import { createMaterials, PAL } from '../materials.js';
import { SignAtlas } from '../atlas.js';
import { Batcher, M, box, boxB, gradY } from '../lib/geo.js';
import { createFurniture } from '../world/furniture.js';

const studio = createStudio({});
const q = studio.q; const set = q.get('set') || 'all';
const mat = createMaterials(); const atlas = new SignAtlas(); const F = createFurniture(mat, atlas);
const b = new Batcher({ chunk: 0 });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const counts = {};
const count = (name, fn) => { const t0 = b.tris; const r = fn(); counts[name] = Math.round(b.tris - t0); return r; };
const lights = [];
const keep = r => { if (r && r.lights) lights.push(...r.lights); return r; };

function poleSet(ox = 0) {
  const p1 = count('utilityPole(2 transformers)', () => keep(F.addUtilityPole(b, M(ox - 7, 0, 0), { transformers: 2, plate: '12' })));
  const p2 = count('utilityPole(1 transformer)', () => keep(F.addUtilityPole(b, M(ox + 7, 0, 0), { transformers: 1, plate: '13', lampOn: true })));
  count('wires x7', () => { for (let i = 0; i < 3; i++) F.addWire(b, p1.top[i], p2.top[i], { sag: 0.45 }); for (let i = 0; i < 4; i++) F.addWire(b, p1.low[i], p2.low[i], { sag: 0.55, r: 0.01 }); });
  count('wireBundle', () => F.addWireBundle(b, p1.telecom[0], p2.telecom[0], { seed: 3 }));
  F.addWireBundle(b, p1.telecom[1], p2.telecom[1], { seed: 5, count: 4, sag: 0.9, splice: false });
  count('streetLamp', () => keep(F.addStreetLamp(b, M(ox, 0, -1.5))));
}
function signalSet(ox = 0) {
  count('trafficLight(red)', () => keep(F.addTrafficLight(b, M(ox - 4.5, 0, 0), { state: 'red', countdown: 27 })));
  count('trafficLight(green)', () => keep(F.addTrafficLight(b, M(ox + 4.6, 0, 3.5, Math.PI), { state: 'green', countdown: 8, arm: 4.5 })));
  ['speed30', 'noParking', 'stop', 'slow', 'arrow'].forEach((kind, i) => count('roadSign:' + kind, () => F.addRoadSign(b, M(ox - 3 + i * 1.25, 0, 2.2), { kind, dir: 'right' })));
  count('streetNameSign', () => F.addStreetNameSign(b, M(ox + 3.6, 0, 2.2), {}));
  count('convexMirror', () => F.addConvexMirror(b, M(ox - 4.4, 0, 2.4, 0.5), {}));
  F.addConvexMirror(b, M(ox + 6.0, 0, 2.4, -0.3), { double: true });
  count('busStop', () => F.addBusStop(b, M(ox + 5.0, 0, 2.6), {}));
}
function kerbSet(ox = 0) {
  count('hydrant', () => F.addHydrant(b, M(ox - 2.6, 0, 0)));
  count('mailboxes', () => F.addMailboxes(b, M(ox - 1.5, 0, 0)));
  count('bollard:steel', () => F.addBollard(b, M(ox - 0.5, 0, 0.3), { kind: 'steel' }));
  count('bollard:flex', () => F.addBollard(b, M(ox - 0.1, 0, 0.3), { kind: 'flex' }));
  count('bollard:stone', () => F.addBollard(b, M(ox + 0.4, 0, 0.3), { kind: 'stone' }));
  count('trafficCone', () => F.addTrafficCone(b, M(ox + 1.0, 0, 0.3)));
  F.addTrafficCone(b, M(ox + 1.45, 0, 0.55, 0.5));
  count('guardRail(4m)', () => F.addGuardRail(b, M(ox + 0.2, 0, -0.9), { length: 4 }));
  F.addGuardRail(b, M(ox + 3.6, 0, 0.2, Math.PI / 2), { length: 2, bars: true, color: 0x8d9499 });
  F.addRoadSign(b, M(ox + 2.3, 0, 0.3), { kind: 'slow' });
}
function machineSet(ox = 0) {
  // a back wall so the machines sit in context
  b.add(mat.tileSmall, gradY(box(7.5, 3, 0.2), 0.75, 1), M(ox, 1.5, -0.55), PAL.cream);
  for (let i = 0; i < 3; i++) count('vendingMachine:' + i, () => keep(F.addVendingMachine(b, M(ox - 2.9 + i * 1.08, 0, 0), { variant: i })));
  for (let i = 0; i < 3; i++) count('clawMachine:' + i, () => keep(F.addClawMachine(b, M(ox + 0.55 + i * 0.86, 0, 0), { variant: i, seed: i + 1 })));
  count('gashaponRack', () => F.addGashaponRack(b, M(ox + 3.25, 0, -0.1), {}));
}
function wallSet(ox = 0) {
  b.add(mat.tileSmall, gradY(box(7, 5, 0.3), 0.75, 1), M(ox, 2.5, -0.15), PAL.mint);
  b.add(mat.glassTint, box(1.4, 1.1, 0.02), M(ox - 2.0, 3.4, 0.012), 0x3a4a50);
  b.add(mat.glassTint, box(1.9, 1.1, 0.02), M(ox + 0.6, 3.4, 0.012), 0x3a4a50);
  count('acUnit', () => F.addACUnit(b, M(ox - 2.6, 1.6, 0), { pipe: 'down', pipeLen: 1.5 }));
  count('acUnit(old)', () => F.addACUnit(b, M(ox - 1.3, 1.9, 0), { pipe: 'right', pipeLen: 1.0, old: true, w: 0.72, h: 0.5 }));
  count('meterBox(3)', () => F.addMeterBox(b, M(ox + 0.3, 1.2, 0), { count: 3 }));
  count('downpipe', () => F.addDownpipe(b, [[ox + 1.6, 5.0, 0.08], [ox + 1.6, 2.6, 0.08], [ox + 2.0, 2.2, 0.08], [ox + 2.0, 0.1, 0.08]], { hopper: true }));
  count('windowGrille:diamond', () => F.addWindowGrille(b, M(ox - 2.0, 2.8, 0), { w: 1.6, h: 1.4, pattern: 'diamond' }));
  count('windowGrille:circle', () => F.addWindowGrille(b, M(ox + 0.6, 2.8, 0), { w: 2.1, h: 1.4, pattern: 'circle', color: 0xd8d8d0, roofColor: 0x3f7d68 }));
  count('windowGrille:cross', () => F.addWindowGrille(b, M(ox + 2.7, 3.2, 0), { w: 1.0, h: 1.2, pattern: 'cross', color: 0x6a4a3a, roof: false }));
  count('signArm', () => F.addRollingSignArm(b, M(ox + 2.9, 1.7, 0), { length: 1.0, height: 1.8 }));
  b.add(mat.paint, box(0.16, 1.8, 0.78), M(ox + 2.9, 1.7, 0.55), PAL.signRed);
}
function roofSet(ox = 0) {
  b.add(mat.concrete, boxB(9, 0.3, 6, 1), M(ox, 0, 0), PAL.concrete);
  const y = 0.3;
  count('waterTower', () => F.addWaterTower(b, M(ox - 2.6, y, -0.6, 0.3), {}));
  F.addWaterTower(b, M(ox - 0.6, y, -1.6, -0.5), { r: 0.5, tankH: 1.2, legH: 0.6, ladder: false });
  count('satelliteDish', () => F.addSatelliteDish(b, M(ox + 0.9, y, 0.8), { yaw: 0.5 }));
  count('roofAntenna', () => F.addRoofAntenna(b, M(ox + 0.4, y, -1.4), { yaw: 0.4 }));
  count('solarHeater', () => F.addSolarHeater(b, M(ox + 2.9, y, -0.6, -0.3), {}));
  count('acUnit(roof wall)', () => F.addACUnit(b, M(ox + 1.3, y + 0.5, -2.7), { pipe: null }));
  b.add(mat.concrete, boxB(9, 1.1, 0.2, 1), M(ox, y, -2.8), PAL.concreteWarm);
}

if (set === 'pole') poleSet(); else if (set === 'signals') signalSet(); else if (set === 'kerb') kerbSet(); else if (set === 'machines') machineSet();
else if (set === 'wall') wallSet(); else if (set === 'roof') roofSet();
else { poleSet(0); signalSet(0); kerbSet(-12); machineSet(12); }

(async () => {
await atlas.render();
b.build(studio.scene);
if (q.get('lights')) for (const l of lights) { const pl = new THREE.PointLight(new THREE.Color(...l.color), l.intensity, l.distance, 2); pl.position.copy(l.pos); studio.scene.add(pl); }
console.warn('TRIS ' + JSON.stringify(counts));
console.warn('ATLAS pages ' + atlas.pages.length);
studio.start();
})();
