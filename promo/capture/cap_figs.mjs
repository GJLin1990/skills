// Transparent cut-outs of each character, built by the game's own figure builder and lit by its daylight.
//   node cap_figs.mjs <outDir> <key,key,...>      keys: story ids (m01..), m19:cfg2, m19:kid, robin, xun
import fs from 'node:fs';
import { startGame } from './lib.mjs';
const OUT = process.argv[2];
const keys = process.argv[3].split(',');
const W = 1200, H = 1500;
const { page, close } = await startGame({ w: W, h: H });
await page.addScriptTag({ path: 'caplib.js' });
await page.evaluate(() => { C.theme('day'); C.g.rain41Force(0); C.quiet(); C.car(37.25, -44.5, Math.PI, 1 / 60, { kmh: 0 }); C.tick(); });
const FACES = ['base', 'joy', 'laugh', 'shy', 'worry', 'wow', 'moved', 'calm', 'sad'];
const meta = {};
for (const key of keys) {
  const info = await page.evaluate((key) => {
    const g = C.g, T = C.T;
    let fig;
    if (key === 'robin') fig = C.robinStand();
    else if (key === 'xun') fig = C.xunStand();
    else { const [id, which] = key.split(':'); fig = C.fig(id, which || 'cfg'); }
    g.scene.add(fig); fig.visible = true;
    fig.position.set(0, 0, 0); fig.rotation.set(0, 0.32, 0);
    C.idle(fig, 1 / 60, 30);
    fig.updateMatrixWorld(true);
    const b = new T.Box3().setFromObject(fig);
    window.__cur = fig;
    return { min: b.min.toArray(), max: b.max.toArray() };
  }, key);
  // frame: the idle figure fills ~80% of the height, with headroom for a raised arm
  const h = info.max[1] - info.min[1], cy = info.min[1] + h * 0.56, fov = 20;
  const dist = (h * 1.3) / (2 * Math.tan((fov * Math.PI) / 360));
  meta[key] = { h, cy, dist, fov, w: W, hpx: H };
  const shoot = async (name, face, wave) => {
    const url = await page.evaluate(({ face, wave, cy, dist, fov }) => {
      const fig = window.__cur, r = C.ud(fig);
      try { C.face(fig, face); } catch (e) { return 'ERR ' + e.message; }
      C.idle(fig, 1 / 60, 6);
      if (wave) C.wave(fig, 0.5);
      try { window.__ev('Pa')(fig, 1000, true); } catch {}   // re-apply the face so a blink mid-idle can't close the eyes
      C.cam([0, cy + 0.12, dist], [0, cy, 0], fov, true);
      return C.iso([fig]);
    }, { face, wave, ...meta[key] });
    if (url.startsWith('ERR')) { console.log(key, name, url); return; }
    fs.writeFileSync(`${OUT}/${key.replace(':', '_')}_${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  };
  for (const f of FACES) await shoot(f, f, false);
  for (const f of ['joy', 'laugh']) await shoot(f + '_wave', f, true);
  await page.evaluate(() => { const f = window.__cur; f.parent && f.parent.remove(f); });
  console.log(key, 'done', JSON.stringify(meta[key]));
}
fs.writeFileSync(`${OUT}/meta_${keys[0].replace(':', '_')}.json`, JSON.stringify(meta, null, 1));
await close();
