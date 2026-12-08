// Gameplay capture session: boot the game copy, take over its clock, then step / skip / record frame by frame.
import fs from 'node:fs';
import { startGame } from './lib.mjs';
export async function open({ dsf = 1.5, w = 1280, h = 720 } = {}) {
  const s = await startGame({ w, h, dsf });
  const { page, cdp } = s;
  await page.addScriptTag({ path: 'vclock.js' });
  await page.addScriptTag({ path: 'gplib.js' });
  const A = { ...s, page };
  A.ev = (fn, arg) => page.evaluate(fn, arg);
  A.state = () => page.evaluate(() => GP.state());
  A.step = (n = 1) => page.evaluate((n) => V.step(1 / 60, n), n);
  A.skip = async (sec) => { let n = Math.round(sec * 60), r; while (n > 0) { const k = Math.min(n, 120); r = await page.evaluate((k) => V.skip(1 / 60, k), k); n -= k; } return r; };
  // drive without recording: each(i, state) sets the keys, then `sub` game frames pass undrawn
  A.run = async (n, each, sub = 2) => { let st = await A.state(); for (let i = 0; i < n; i++) { if ((await each(i, st)) === false) break; st = await page.evaluate((k) => { V.skip(1 / 60, k); return GP.state(); }, sub); } return st; };
  A.key = { down: (k) => page.keyboard.down(k), up: (k) => page.keyboard.up(k), press: (k) => page.keyboard.press(k) };
  // true composite still (slow path; previews only)
  A.still = async (file) => { await page.evaluate(() => { GP.split(false); V.step(); }); return s.snap(file, 88); };
  // record n frames as two layers: c_#####.jpg (game canvas) and h_#####.png (HUD, transparent)
  let split = false;
  A.rec = async (dir, n, each, { hud = true, q = 0.92 } = {}) => {
    fs.mkdirSync(dir, { recursive: true });
    if (!split) { await cdp.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } }); split = true; }
    await page.evaluate(() => GP.split(true));
    const log = fs.existsSync(`${dir}/log.json`) ? JSON.parse(fs.readFileSync(`${dir}/log.json`, 'utf8')) : [];
    const t0 = Date.now(), n0 = log.length;
    for (let i = 0; i < n; i++) {
      let sub = 1;
      if (each) { const r = await each(i, log[log.length - 1]); if (r === false) break; if (typeof r === 'number') sub = r; }
      // sub = 2 records every other game frame (30 fps) for mostly static interface moments
      // sub = 4 (15 fps): the controller gets a second look half-way through the step
      if (sub >= 4 && each) { const mid = await page.evaluate((k) => { V.skip(1 / 60, k); return GP.state(); }, sub / 2); await each(i + 0.5, mid); sub -= sub / 2; }
      const { url, st } = await page.evaluate(([q, sub]) => { if (sub > 1) V.skip(1 / 60, sub - 1); V.step(); return { url: GP.frame(q), st: GP.state() }; }, [q, sub]);
      const id = String(log.length).padStart(5, '0');
      fs.writeFileSync(`${dir}/c_${id}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
      if (hud) { const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: dsf } }); fs.writeFileSync(`${dir}/h_${id}.png`, Buffer.from(data, 'base64')); }
      log.push(st);
      if (i % 4 === 3) await cdp.send('HeapProfiler.collectGarbage');     // canvas read-backs pile up otherwise (tens of MB a frame)
      if (i % 30 === 29) console.log(`  ${dir.split('/').pop()} ${log.length} frames, ${(((Date.now() - t0) / (log.length - n0)) | 0)} ms/frame, z ${st.z} ${st.kmh} km/h ${st.toast.slice(0, 24)}`);
    }
    await page.evaluate(() => GP.split(false));
    fs.writeFileSync(`${dir}/log.json`, JSON.stringify(log));
    return log;
  };
  // held-key bookkeeping so per-frame control only sends changes
  const held = new Set();
  A.hold = async (...keys) => { const want = new Set(keys); for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); } for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); } };
  // lane keeping for a road running along z (heading 0 = north, PI = south): which arrow to hold to reach lateral position xT
  A.steerKeys = (st, xT, south = false) => {
    let h = st.h; if (south) { h = h > 0 ? h - Math.PI : h + Math.PI; }
    const e = (xT - st.x) * (south ? -1 : 1), hd = -Math.max(-0.26, Math.min(0.26, 0.11 * e)), err = h - hd;
    return err > 0.012 ? ['ArrowRight'] : err < -0.012 ? ['ArrowLeft'] : [];
  };
  // wait (in game time) until the lane ahead is clear of traffic
  // (and of anything close behind: a van on the taxi's tail fills the chase camera)
  A.gap = async (x, z, dir = -1, need = 70, back = 45) => {
    for (let k = 0; k < 14; k++) {
      const cars = await page.evaluate(() => GP.traffic());
      const near = cars.filter((c) => Math.abs(c.x - x) < 2.3 && (c.z - z) * dir > -back && (c.z - z) * dir < need);
      if (!near.length) return k;
      await A.skip(2.5);
    }
    return -1;
  };
  return A;
}
