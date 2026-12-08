// Location plates: the 20 camera set-ups the game's own credits use (F60.slides), in day / dusk / night.
import fs from 'node:fs';
import { startGame } from './lib.mjs';
const OUT = process.argv[2];
const W = 1920, H = 1080;
const { page, close } = await startGame({ w: W, h: H });
await page.addScriptTag({ path: 'caplib.js' });
const KEYS = ['zz', 'fude', 'haori', 'lib', 'univ', 'police', 'sport', 'gym', 'bus', 'park', 'chaoxi', 'care', 'gas', 'port', 'light', 'ferry', 'market', 'sol', 'acheng', 'boat'];
const slides = await page.evaluate(() => window.__ev('F60').slides.map((s) => ({ n: s.n, p: s.p, l: s.l, fov: s.fov })));
fs.writeFileSync(`${OUT}/plates.json`, JSON.stringify(slides.map((s, i) => ({ key: KEYS[i], ...s })), null, 1));
await page.evaluate(() => { C.quiet(); C.car(37.25, -44.5, Math.PI, 0); });   // car parked in its lot, out of frame
for (const th of ['day', 'dusk', 'night']) {
  await page.evaluate((th) => { C.theme(th); }, th);
  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    const url = await page.evaluate((s) => { C.cam(s.p, s.l, s.fov); C.tick(); C.tick(); C.tick(); return C.shot('image/jpeg', 0.93); }, s);
    fs.writeFileSync(`${OUT}/${KEYS[i]}_${th}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(th, 'done');
}
await close();
