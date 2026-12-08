// Clean cinematic shots (no HUD): the car follows the game's own ending-film paths and cameras (F60),
// plus a few tracking set-ups of our own. Everything is drawn by the game's renderer through caplib (window.C).
(() => {
  const g = C.g, T = C.T, ev = window.__ev;
  const F60 = ev('F60'), ease = ev('f60Ease'), fl = ev('fl');
  const CI = (window.CI = {});
  const curveOf = (path) => new T.CatmullRomCurve3(path.map((q) => new T.Vector3(q[0], 0, q[1])), false, 'centripetal');
  const fwd = (h) => ({ x: -Math.sin(h), z: -Math.cos(h) });
  const right = (h) => ({ x: Math.cos(h), z: -Math.sin(h) });
  // camera in car-body coordinates, the way the game's own in-car film camera does it
  const inCar = (p, l, fov) => {
    const ch = g.car.chassis || g.car.root; ch.updateWorldMatrix(true, false);
    const P = ch.localToWorld(new T.Vector3(...p)), L = ch.localToWorld(new T.Vector3(...l));
    return { p: P, l: L, fov, near: 0.03, cine: true };
  };
  const f60 = (key) => F60.shots.find((s) => s.key === key);
  const pax = [];
  const seatFamily = () => {
    if (pax.length) return;
    const a = C.sit('m19'), b = C.sit('m19', 'cfg2');
    C.seat(a, 0.3, 0.5, 1.32); C.seat(b, -0.3, 0.5, 1.32);
    fl(a, 'moved', true); fl(b, 'joy', true);
    pax.push(a, b);
  };
  const paxTick = (dt, look = 0.75) => {
    for (const [i, f] of pax.entries()) {
      C.idle(f, dt);
      const hd = C.ud(f).head; if (hd) hd.rotation.y += ((i === 0 ? -look : -look * 0.55) - hd.rotation.y) * (1 - Math.exp(-dt * 4));
    }
  };
  CI.clearPax = () => { for (const f of pax) f.parent && f.parent.remove(f); pax.length = 0; };
  const SH = (CI.shots = {
    // hero: low three-quarter front tracking shot on 中正路 (day)
    hero: {
      theme: 'day', dur: 4, path: [[1.7, 96], [1.7, 30]], ease: 'none',
      cam(t, c, k) { const f = fwd(c.h), r = right(c.h); const a = 7.6 - k * 1.3, s = 2.9 - k * 0.5; return { p: { x: c.x + f.x * a + r.x * s, y: 0.8 + k * 0.25, z: c.z + f.z * a + r.z * s }, l: { x: c.x + f.x * 0.4, y: 0.95, z: c.z + f.z * 0.4 }, fov: 34 }; },
    },
    // the game's own high shot down 中正路
    zz: { theme: 'day', dur: 8.5, rate: 1.7, ...pick(f60('zz')) },
    market: { theme: 'day', dur: 8, rate: 1.5, ...pick(f60('market')) },
    // profile tracking on the coast road, sea behind (day)
    coast: {
      theme: 'day', dur: 4, path: [[117.8, 100], [117.8, 44]], ease: 'none',
      cam(t, c, k) { return { p: { x: c.x - 9.5, y: 1.25, z: c.z - 3.2 + k * 2.2 }, l: { x: c.x + 2, y: 1.0, z: c.z - 1.2 }, fov: 36 }; },
    },
    // the last ride: 阿祥 and 阿祥嫂 in the back seat, the game's sunset coast shot
    sea: { theme: 'dusk', ...pick(f60('sea')), setup: seatFamily, each: (t, c, k, dt) => paxTick(dt) },
    // the game's own in-car two-shot, with the family behind
    two: {
      theme: 'dusk', dur: 9, path: [[117.8, 104], [117.8, 40]], ease: 'none', setup: seatFamily,
      each: (t, c, k, dt) => paxTick(dt),
      cam(t, c, k) { return inCar([0.0, 1.22, -0.68 + k * 0.05], [0.0, 1.17, 0.4], 58); },
    },
    // inside, from the land-side rear corner across the back seat to the sea-side window
    side: {
      theme: 'dusk', dur: 9, path: [[117.8, 104], [117.8, 40]], ease: 'none', setup: seatFamily,
      each: (t, c, k, dt) => paxTick(dt),
      cam(t, c, k) { return inCar([-0.66, 1.16, 0.98 + k * 0.05], [0.5, 1.08, 1.4], 62); },
    },
    // from outside the sea-side rear window, travelling with the car
    win: {
      theme: 'dusk', dur: 9, path: [[117.8, 104], [117.8, 40]], ease: 'none', setup: seatFamily,
      each: (t, c, k, dt) => paxTick(dt),
      cam(t, c, k) { const f = fwd(c.h), r = right(c.h); const a = -1.05 + k * 0.5; return { p: { x: c.x + r.x * 3.1 + f.x * a, y: 1.3, z: c.z + r.z * 3.1 + f.z * a }, l: { x: c.x - f.x * 1.1, y: 1.1, z: c.z - f.z * 1.1 }, fov: 27 }; },
    },
    // the game's closing crane shot at the boat house
    sun: { theme: 'dusk', ...pick(f60('sun')), rate: 2.2, setup: () => { CI.clearPax(); } },
  });
  function pick(S) { return { dur: S.dur, path: S.path, park: S.park, ease: S.ease, cam: S.cam }; }
  CI.begin = (name) => {
    const S = SH[name]; CI.S = S; CI.st = 0; CI.state = {};
    C.unquiet(); C.theme(S.theme); g.rain41Force(0); C.quiet();
    CI.curve = S.path ? curveOf(S.path) : null; C.prev = null;
    if (S.setup) S.setup(); else CI.clearPax();
    try { g.cast.driver.visible = true; g.robin.group.visible = true; } catch {}
    CI.frame(0, 0, true); for (let i = 0; i < 6; i++) CI.frame(1 / 60, 0, true);
    CI.st = S.from || 0;
    return { dur: S.dur, rate: S.rate || 1 };
  };
  CI.seek = (st) => { CI.st = st; C.prev = null; };
  CI.frame = (dt, q = 0.92, dry = false) => {
    const S = CI.S, gdt = dt * (S.rate || 1);
    CI.st += gdt;
    const k = Math.min(1, CI.st / S.dur);
    let car;
    if (CI.curve) {
      const u = ease(S.ease, k), p = CI.curve.getPointAt(u), tg = CI.curve.getTangentAt(Math.min(0.999, Math.max(0.001, u)));
      car = { x: p.x, z: p.z, h: Math.atan2(-tg.x, -tg.z) };
    } else car = { x: S.park[0], z: S.park[1], h: S.park[2] };
    C.car(car.x, car.z, car.h, gdt || 1 / 60, S.park ? { kmh: 0 } : {});
    C.tick(dt || 1 / 600, true);
    if (S.each) S.each(CI.st, car, k, dt);
    const c = S.cam.call(CI.state, CI.st, car, k);
    const cam = C.cam([c.p.x, c.p.y, c.p.z], [c.l.x, c.l.y, c.l.z], c.fov);
    if (c.near) { cam.near = c.near; cam.updateProjectionMatrix(); } else if (cam.near !== 0.08) { cam.near = 0.08; cam.updateProjectionMatrix(); }
    if (c.cine) { try { cam.layers.mask = g.car.cine.get('two').cam.layers.mask; } catch {} }
    if (dry) return null;
    return C.shot('image/jpeg', q);
  };
})();
