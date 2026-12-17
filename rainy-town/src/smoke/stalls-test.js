// Review page for the stalls kit.  ?scene=carts|cart-<kind>|seating|fruit|noodle|shops|clutter|all
import * as THREE from 'three';
import { createStudio } from './studio.js';
import { createMaterials } from '../materials.js';
import { SignAtlas } from '../atlas.js';
import { Batcher, M } from '../lib/geo.js';
import { createStalls } from '../world/stalls.js';

(async () => {
  try {
    const studio = createStudio();
    const mat = createMaterials(); const atlas = new SignAtlas({ size: 2048 });
    const S = createStalls(mat, atlas); const b = new Batcher({ chunk: 0 });
    const scene = studio.q.get('scene') || 'carts'; const tris = {};
    const count = (name, fn) => { const t0 = b.tris; const r = fn(); tris[name] = Math.round(b.tris - t0); return r; };
    const infos = [];
    if (scene === 'carts' || scene === 'all') S.CART_KINDS.forEach((kind, i) => infos.push(count('cart:' + kind, () => S.addCart(b, M((i - 2.5) * 3.2, 0, 0), { kind }))));
    if (scene.startsWith('cart-')) infos.push(count(scene, () => S.addCart(b, M(0, 0, 0), { kind: scene.slice(5) })));
    if (scene === 'seating' || scene === 'all') {
      const z0 = scene === 'all' ? 4 : 0;
      count('table+set', () => S.addFoldingTable(b, M(0, 0, z0), { set: true }));
      count('stool', () => S.addStool(b, M(0, 0, z0 + 0.62)));
      S.addStool(b, M(0.62, 0, z0, 0.4), { color: 0x2a6fb8 }); S.addStool(b, M(-0.62, 0, z0), { color: 0xc8281e }); S.addStool(b, M(0, 0, z0 - 0.62), { color: 0x2a6fb8 });
      count('table', () => S.addFoldingTable(b, M(1.8, 0, z0, 0.2), { top: 0xd8e6d0 }));
      count('stool:low', () => S.addStool(b, M(1.8, 0, z0 + 0.7), { kind: 'low', color: 0xf2c230 }));
      count('stool:steel', () => S.addStool(b, M(2.6, 0, z0 + 0.1), { kind: 'steel' }));
    }
    if (scene === 'clutter' || scene === 'all') {
      const z0 = scene === 'all' ? 7 : 0;
      count('crate', () => S.addCrate(b, M(-2.2, 0, z0), {}));
      count('crate:stack3', () => S.addCrate(b, M(-1.5, 0, z0), { stack: 3, color: 0xc8281e, fill: 'greens' }));
      count('crate:oranges', () => S.addCrate(b, M(-0.8, 0, z0, 0.3), { color: 0x2f8a56, fill: 'oranges' }));
      count('boxes', () => S.addCardboardBoxes(b, M(0, 0, z0), { n: 3 }));
      count('bucket', () => S.addBucket(b, M(0.7, 0, z0), {}));
      count('gas', () => S.addGasCylinder(b, M(1.2, 0, z0)));
      count('cooler', () => S.addCooler(b, M(1.95, 0, z0, -0.2)));
      count('trolley', () => S.addTrolley(b, M(3.1, 0, z0, 0.3), {}));
      count('menu:chalk', () => S.addMenuBoard(b, M(-2.2, 0, z0 + 1.3, 0.3), {}));
      count('menu:lit', () => S.addMenuBoard(b, M(-1.3, 0, z0 + 1.3, -0.2), { kind: 'lit' }));
      count('parasol', () => S.addParasol(b, M(4.6, 0, z0 + 0.5), {}));
      count('newspaper', () => S.addNewspaperRack(b, M(-0.3, 0, z0 + 1.3, 0.2)));
      count('umbrellas', () => S.addUmbrellaStand(b, M(0.6, 0, z0 + 1.3)));
      count('bulb', () => S.addHangingBulb(b, M(1.4, 1.6, z0 + 1.3)));
    }
    if (scene === 'fruit' || scene === 'all') infos.push(count('fruit', () => S.addFruitDisplay(b, M(scene === 'all' ? -6 : 0, 0, scene === 'all' ? -5 : 0))));
    if (scene === 'noodle' || scene === 'all') infos.push(count('noodle', () => S.addNoodleStation(b, M(scene === 'all' ? -1.5 : 0, 0, scene === 'all' ? -5 : 0))));
    if (scene === 'shops' || scene === 'all') {
      const x0 = scene === 'all' ? 2.5 : -1.2, z0 = scene === 'all' ? -5 : 0;
      infos.push(count('steamer', () => S.addSteamerStack(b, M(x0, 0, z0))));
      infos.push(count('breakfast', () => S.addBreakfastGriddle(b, M(x0 + 2.2, 0, z0))));
    }
    b.build(studio.scene);
    // markers for the returned info (lights = yellow, steam = white, vendor = blue, customers = green)
    if (studio.q.get('marks')) for (const info of infos) {
      const mk = (p, c, s = 0.05) => { const m = new THREE.Mesh(new THREE.SphereGeometry(s, 8, 6), new THREE.MeshBasicMaterial({ color: c })); m.position.copy(p); studio.scene.add(m); };
      (info.lights || []).forEach(l => mk(l.pos, 0xffff00)); (info.steam || []).forEach(p => mk(p, 0xffffff));
      if (info.vendorSpot) { mk(info.vendorSpot.clone().setY(0.05), 0x2060ff, 0.12); const d = new THREE.Vector3(Math.sin(info.vendorFacing), 0, Math.cos(info.vendorFacing)); mk(info.vendorSpot.clone().addScaledVector(d, 0.3).setY(0.05), 0x80a0ff, 0.06); }
      (info.customerSpots || []).forEach(p => mk(p.clone().setY(0.05), 0x20c040, 0.1));
    }
    await atlas.render();
    console.warn('TRIS ' + JSON.stringify(tris) + ' pages=' + atlas.pages.length);
    studio.start();
  } catch (e) { console.error('stalls-test failed: ' + e.message + '\n' + e.stack); window.__fatal = true; }
})();
