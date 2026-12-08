// Sol 改裝坊: the car in every mod the shop sells (game's own mod47Apply), as transparent hero cut-outs and
// in the real shop scene, plus the shop's own panel UI.
import fs from 'node:fs';
import { startGame } from './lib.mjs';
const OUT = process.argv[2];
const part = process.argv[3] || 'all';
const W = 1920, H = 1080;
const { page, close } = await startGame({ w: W, h: H });
await page.addScriptTag({ path: 'caplib.js' });
const COMBOS = [
  ['navy', 'none', 'taxi'], ['yellow', 'none', 'taxi'], ['red', 'none', 'taxi'], ['black', 'none', 'taxi'], ['cream', 'none', 'taxi'],
  ['cream', 'wave', 'taxi'], ['black', 'totem', 'taxi'], ['navy', 'star', 'taxi'], ['red', 'flame', 'taxi'],
  ['yellow', 'none', 'dog'], ['navy', 'wave', 'robin'], ['red', 'flame', 'heart'], ['cream', 'wave', 'boat'], ['black', 'star', 'cavis'], ['navy', 'star', 'star'],
  ['yellow', 'flame', 'robin'], ['cream', 'star', 'heart'], ['red', 'wave', 'dog'],
];
const save = (name, url) => fs.writeFileSync(`${OUT}/${name}`, Buffer.from(url.split(',')[1], 'base64'));
await page.evaluate(() => {
  C.theme('day'); C.g.rain41Force(0); C.quiet();
  const fe = window.__ev('fe');
  window.__bay = { x: (fe.bay.x0 + fe.bay.x1) / 2, z: (fe.bay.z0 + fe.bay.z1) / 2 };
  // nose toward the road (+z is the road side of the shop), slightly turned
  C.prev = null; C.car(__bay.x, __bay.z, Math.PI * 0.5, 1 / 60, { kmh: 0 });
  for (let i = 0; i < 5; i++) C.tick(1 / 60, false);
});
if (part === 'all' || part === 'iso') {
  // CARS="navy_none_taxi:b yellow_none_taxi:a" limits the set (default: every combo from three sides)
  const only = (process.env.CARS || '').split(' ').filter(Boolean);
  for (const [c, p, r] of COMBOS) {
    for (const [an, deg] of [['a', 38], ['b', 90], ['c', -40], ['d', -90]]) {
      if (only.length && !only.includes(`${c}_${p}_${r}:${an}`)) continue;
      const url = await page.evaluate(({ c, p, r, deg }) => {
        const g = C.g; g.mod47Apply({ c, p, r });
        const pos = g.car.root.position, h = g.vehicle.heading;
        // forward = (-sin h, -cos h); orbit the camera around the car by `deg` from its nose
        const a = h + Math.PI + (deg * Math.PI) / 180;
        const R = 9.6;
        C.cam([pos.x + Math.sin(a) * R, 2.5, pos.z + Math.cos(a) * R], [pos.x, 0.82, pos.z], 26, false);
        C.tick(1 / 60, false);
        return C.iso([g.car.root]);
      }, { c, p, r, deg });
      save(`car_${c}_${p}_${r}_${an}.png`, url);
    }
    console.log('iso', c, p, r);
  }
}
if (part === 'all' || part === 'scene') {
  // the real shop: exterior from the credits camera, and two interior looks
  const CAMS = {
    ext: { p: [58, 3, -194], l: [63.5, 3.2, -220], fov: 52 },
    ext2: { p: [70.5, 2.2, -199.5], l: [61.5, 1.4, -213], fov: 44 },
    in1: { p: [63.5, 2.3, -207.2], l: [63.5, 1.7, -226], fov: 62 },
    in2: { p: [54.5, 2.4, -209], l: [69.5, 1.6, -226], fov: 58 },
  };
  for (const th of ['day', 'dusk']) {
    await page.evaluate((th) => { C.theme(th); const b = window.__bay; C.prev = null; C.car(b.x, b.z, Math.PI * 0.5, 1 / 60, { kmh: 0 }); }, th);
    for (const [name, cam] of Object.entries(CAMS)) {
      for (const [c, p, r] of (name === 'ext2' ? COMBOS : COMBOS.slice(0, 1).concat([COMBOS[11]]))) {
        if (th === 'dusk' && name !== 'ext' && name !== 'ext2') continue;
        if (th === 'dusk' && name === 'ext2' && !['heart', 'cavis', 'star', 'boat'].includes(r)) continue;
        const url = await page.evaluate(({ c, p, r, cam }) => {
          const g = C.g; g.mod47Apply({ c, p, r });
          try { const b = g.g47.boss; if (b && b.g) { b.g.visible = true; } } catch {}
          C.cam(cam.p, cam.l, cam.fov);
          for (let i = 0; i < 3; i++) C.tick(1 / 60, false);
          return C.shot('image/jpeg', 0.93);
        }, { c, p, r, cam });
        save(`shop_${name}_${th}_${c}_${p}_${r}.jpg`, url);
      }
      console.log('scene', th, name);
    }
  }
}
await close();
