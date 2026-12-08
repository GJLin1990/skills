// One "pickup" scene per chapter: 小噗噗 at the chapter's real pickup spot, the passenger waiting on the kerb.
// Camera placement is a generic 3/4 view; per-chapter overrides in TW after review.
import fs from 'node:fs';
import { startGame } from './lib.mjs';
const OUT = process.argv[2];
const only = process.argv[3] ? process.argv[3].split(',') : null;
const W = 1920, H = 1080;
const { page, close } = await startGame({ w: W, h: H });
await page.addScriptTag({ path: 'caplib.js' });
// theme / rain / face per chapter, plus camera tweaks: ahead (m along travel), side (m toward road centre), y, fov, look offsets
const TW = {
  m01: { th: 'day', face: 'joy' }, m02: { th: 'day', face: 'worry' }, m05: { th: 'day', face: 'calm' }, m06: { th: 'day', face: 'laugh' },
  m17: { th: 'day', face: 'worry' }, m08: { th: 'day', face: 'base' }, m09: { th: 'day', face: 'joy' }, m18: { th: 'dusk', face: 'worry' },
  m10: { th: 'day', face: 'shy' }, m12: { th: 'dusk', face: 'sad' }, m14: { th: 'day', face: 'laugh' }, m03: { th: 'day', face: 'worry', rain: 0.35 },
  m13: { th: 'dusk', face: 'calm', rain: 1 }, m16: { th: 'day', face: 'laugh' }, m15: { th: 'dusk', face: 'worry' }, m19: { th: 'dusk', face: 'joy' },
};
const ids = await page.evaluate(() => window.__ev('P48S').map((s) => s.id));
await page.evaluate(() => C.quiet());
for (const id of ids) {
  if (only && !only.includes(id)) continue;
  const t = TW[id] || {};
  const res = await page.evaluate(({ id, t }) => {
    const g = C.g, st = C.story(id), spots = window.__ev('_t');
    const s = spots.find((q) => q.name === st.spot);
    if (!s) return { err: 'no spot ' + st.spot };
    C.theme(t.th || 'day'); g.rain41Force(t.rain || 0);
    const f = { x: -s.dz, z: s.dx };                       // travel direction, kerb on the right
    const h = Math.atan2(-f.x, -f.z);
    const cx = s.x + s.dx * 3.0, cz = s.z + s.dz * 3.0;
    C.prev = null; C.car(cx, cz, h, 1 / 60, { kmh: 0 });
    for (const k in C.figs) { const o = C.figs[k]; o.parent && o.parent.remove(o); }
    const fig = C.fig(id); g.scene.add(fig);
    const fx = s.x - s.dx * 1.0 + f.x * 1.3, fz = s.z - s.dz * 1.0 + f.z * 1.3;
    fig.position.set(fx, window.__ev('ue')(fx, fz, 0.15), fz);
    fig.rotation.y = Math.atan2(s.dx * 0.8 + f.x * 0.6, s.dz * 0.8 + f.z * 0.6);
    C.face(fig, t.face || 'base'); C.idle(fig, 1 / 60, 40); C.wave(fig, 0.4);
    let fig2 = null;
    if (st.cfg2) { fig2 = C.fig(id, 'cfg2'); g.scene.add(fig2); const x2 = fx + f.x * 1.2, z2 = fz + f.z * 1.2; fig2.position.set(x2, window.__ev('ue')(x2, z2, 0.15), z2); fig2.rotation.y = fig.rotation.y; C.face(fig2, 'joy'); C.idle(fig2, 1 / 60, 25); }
    const a = t.ahead ?? 7.5, sd = t.side ?? 3.4, y = t.y ?? 1.55;
    C.cam([cx + f.x * a + s.dx * sd, y, cz + f.z * a + s.dz * sd], [s.x + f.x * (t.lx ?? 0.9) - s.dx * (t.ld ?? 0), t.ly ?? 1.25, s.z + f.z * (t.lx ?? 0.9) - s.dz * (t.ld ?? 0)], t.fov ?? 40);
    for (let i = 0; i < 4; i++) C.tick(1 / 60, false);
    for (let i = 0; i < (t.rain ? 30 : 1); i++) C.draw();
    return { url: C.grab('image/jpeg', 0.93), spot: st.spot };
  }, { id, t });
  if (res.err) { console.log(id, res.err); continue; }
  fs.writeFileSync(`${OUT}/${id}.jpg`, Buffer.from(res.url.split(',')[1], 'base64'));
  console.log(id, res.spot);
}
await close();
