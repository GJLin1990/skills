// In-page capture helpers (injected into the running game copy). Everything renders through the game's own
// renderer, scene, character builder and cameras; nothing here draws new content.
(() => {
  const g = window.__game, T = window.__THREE, ev = window.__ev;
  const ue = ev('ue'), Wt = ev('Wt'), _s = ev('_s'), fl = ev('fl'), vt = ev('vt'), ui = ev('ui'), kt = ev('kt'), _0 = ev('_0');
  const C = (window.C = {});
  C.g = g; C.T = T;
  g.hold = true;                                   // the game's own loop stops ticking; we drive every frame
  const cam = new T.PerspectiveCamera(48, innerWidth / innerHeight, 0.08, 1600);
  cam.layers.mask = g.chase.camera.layers.mask;
  C.camera = cam;
  C.cam = (p, l, fov = 48, all = false) => {
    cam.aspect = innerWidth / innerHeight; cam.fov = fov; cam.updateProjectionMatrix();
    cam.position.set(p[0], p[1], p[2]); cam.up.set(0, 1, 0); cam.lookAt(l[0], l[1], l[2]); cam.updateMatrixWorld(true);
    if (all) cam.layers.enableAll(); else cam.layers.mask = g.chase.camera.layers.mask;
    return cam;
  };
  C.theme = (name) => { if (g.theme !== name) { g.theme = name; g.applyTheme(); } };
  C.rain = (on) => { try { const R = g.rain41; if (R && !!R.on !== !!on) g.rain41Toggle ? g.rain41Toggle() : (R.on = on); } catch (e) { return String(e); } };
  // hide moving traffic / pedestrians / waiting fares (the ending film does the same)
  C.hidden = [];
  C.quiet = (peds = true) => {
    const hide = (o) => o && o.visible && (C.hidden.push(o), (o.visible = false));
    for (const c of (g.city.traffic && g.city.traffic.list) || []) hide(c.g);
    for (const w of g.fareSys.waits || []) { hide(w.fig); hide(w.mk); }
  };
  C.unquiet = () => { C.hidden.forEach((o) => (o.visible = true)); C.hidden = []; };
  // put the car somewhere, moving at kmh (wheels, lean), the way the ending film drives it
  C.prev = null; C.sp = 0;
  C.car = (x, z, h, dt = 1 / 60, opts = {}) => {
    const V = g.vehicle, pv = C.prev;
    let sp = pv && dt > 0 ? Math.hypot(x - pv.x, z - pv.z) / dt : 0;
    const steer = pv && dt > 0 ? Math.max(-1, Math.min(1, (Math.atan2(Math.sin(h - pv.h), Math.cos(h - pv.h)) / dt) * 0.9)) : 0;
    C.prev = { x, z, h };
    if (opts.kmh !== undefined) sp = opts.kmh / 3.6;
    C.sp = sp;
    V.reset(x, z, h);
    const y = ue(x, z, Wt.sidewalkHeight), kmh = sp * 3.6;
    g.car.update(x, y, z, h, { speedKmh: kmh, rpm: 900 + kmh * 55, gear: kmh > 0.5 ? 'D' : 'P', engine: V.engine, steerRatio: steer, longAccel: 0, latAccel: -steer * sp * 0.6, zoneId: '', zoneName: '', ..._s(kmh > 0.5 ? 0.18 : 0, 0, sp), dt });
    g.robin.update(dt, { longAccel: 0, latAccel: 0, speedKmh: kmh, lookedAt: !!opts.look, mood: opts.mood || 'happy' });
    g.cast.update(dt);
    g.car.root.updateMatrixWorld(true);
    return { x, y, z, h, kmh };
  };
  C.tick = (dt = 1 / 60, peds = true) => {
    g.time += dt;
    const pos = g.car.root.position;
    g.city.update(g.time, pos);
    if (peds && g.city.peds) g.city.peds.update(dt, pos, C.sp * 3.6);
    try { g.v80Tick && g.v80Tick(dt); } catch {}
  };
  C.grab = (mime = 'image/png', q = 0.92) => g.renderer.domElement.toDataURL(mime, q);
  C.draw = (c = cam, dt = 1 / 60) => { g.draw(c, dt); };
  C.shot = (mime, q) => { C.draw(); return C.grab(mime, q); };
  // isolated, transparent render of some objects with the scene's own lights (no post, no sky, no fog)
  C.iso = (keep, c = cam) => {
    const S = g.scene, hidden = [];
    const keepSet = new Set(keep);
    const lit = new Set(); S.traverse((o) => { if (o.isLight) { let q = o; while (q) { lit.add(q); q = q.parent; } } });
    const walk = (o) => {
      for (const ch of o.children) {
        if (keepSet.has(ch)) continue;
        if (lit.has(ch) && !ch.isLight) { walk(ch); continue; }   // an ancestor of a light: keep it, hide its other children
        if (ch.isLight) continue;
        if (ch.visible) { hidden.push(ch); ch.visible = false; }
      }
    };
    // ancestors of kept objects must stay visible too
    const anc = new Set(); for (const k of keep) { let q = k.parent; while (q) { anc.add(q); q = q.parent; } }
    const walk2 = (o) => { for (const ch of o.children) { if (keepSet.has(ch)) continue; if (anc.has(ch) || (lit.has(ch) && !ch.isLight)) { walk2(ch); continue; } if (ch.isLight) continue; if (ch.visible) { hidden.push(ch); ch.visible = false; } } };
    walk2(S);
    const bg = S.background, fog = S.fog, r = g.renderer;
    S.background = null; S.fog = null;
    const cc = new T.Color(); r.getClearColor(cc); const ca = r.getClearAlpha();
    r.setRenderTarget(null); r.setClearColor(0x000000, 0);
    r.render(S, c);
    const url = r.domElement.toDataURL('image/png');
    r.setClearColor(cc, ca); S.background = bg; S.fog = fog; hidden.forEach((o) => (o.visible = true));
    return url;
  };
  // a story passenger built by the game's own figure builder
  C.figs = {};
  const ha = ev('ha'), pi = ev('pi'), da = ev('da'), Dt = ev('Dt');
  C.story = (id) => ev('P48S').find((s) => s.id === id);
  // standing street figure, exactly how the game builds waiting fares and the ending's family
  C.stand = (key, cfg) => {
    if (C.figs[key]) return C.figs[key];
    const f = ha(vt({ ...pi, ...cfg }), 1.5 * (cfg.size ?? 1));
    C.figs[key] = f; return f;
  };
  C.fig = (id, which = 'cfg') => C.stand(id + ':' + which, C.story(id)[which]);
  C.robinStand = () => C.stand('robin', da);
  C.xunStand = () => { const X = g.walker; X.parent !== g.scene && g.scene.add(X); Dt(X, false); X.scale.setScalar(X.userData.ws); X.visible = true; return X; };
  // seated copy for the back seat
  C.sit = (id, which = 'cfg') => {
    const key = 'sit:' + id + ':' + which;
    if (C.figs[key]) return C.figs[key];
    const st = C.story(id), cfg = st[which];
    const f = vt({ ...cfg, who: st.name });
    f.userData.cfgSize = cfg.size ?? 1;
    C.figs[key] = f; return f;
  };
  C.wave = (f, k = 0, both = false) => { const r = _0(f); r.arms[1].rotation.x = -2.55 + k * 0.28; r.arms[1].rotation.z = -0.28; if (both) { r.arms[0].rotation.x = -2.55 - k * 0.28; r.arms[0].rotation.z = 0.28; } };
  C.box = (o) => { const b = new T.Box3().setFromObject(o); return { min: b.min.toArray(), max: b.max.toArray() }; };
  C.face = (f, name) => { fl(f, name, false); try { ev('Pa')(f, 1000, true); } catch {} };
  C.idle = (f, dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) kt(f, false, dt); };
  C.walk = (f, dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) kt(f, true, dt); };
  C.seat = (f, x = -0.2, y = 0.5, z = 1.32) => { (g.car.chassis || g.car.root).add(f); ui(f, f.userData.cfgSize, x, y, z); };
  C.ud = _0;
  C.size = (w, h) => { g.renderer.setSize(w, h, false); g.fx && g.fx.setSize && g.fx.setSize(); };
})();
