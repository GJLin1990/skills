// In-page virtual clock for frame-exact gameplay capture. The real game keeps running its own tick(); we only decide
// when a frame happens and how much time it covers, so timers, toasts and CSS animations stay in step with game time.
(() => {
  const g = window.__game;
  const V = (window.V = { t: performance.now(), frame: 0, timers: new Map(), id: 5e6, seen: new WeakSet(), live: false });
  const t0 = V.t, d0 = Date.now();
  const nct = window.clearTimeout.bind(window), nci = window.clearInterval.bind(window);
  performance.now = () => V.t;
  Date.now = () => Math.round(d0 + (V.t - t0));
  window.setTimeout = (fn, ms = 0, ...a) => { const id = ++V.id; V.timers.set(id, { at: V.t + Math.max(0, +ms || 0), fn, a, every: 0 }); return id; };
  window.setInterval = (fn, ms = 0, ...a) => { const id = ++V.id; const e = Math.max(1, +ms || 0); V.timers.set(id, { at: V.t + e, fn, a, every: e }); return id; };
  window.clearTimeout = (id) => { if (!V.timers.delete(id)) nct(id); };
  window.clearInterval = (id) => { if (!V.timers.delete(id)) nci(id); };
  g.hold = true;
  V.fire = () => {
    for (let guard = 0; guard < 400; guard++) {
      let best = null, bid = 0;
      for (const [id, tm] of V.timers) if (tm.at <= V.t && (!best || tm.at < best.at)) { best = tm; bid = id; }
      if (!best) break;
      if (best.every) best.at += best.every; else V.timers.delete(bid);
      try { if (typeof best.fn === 'function') best.fn(...best.a); } catch (e) { console.error('vtimer ' + e); }
    }
  };
  V.anim = (ms) => {
    void document.body.offsetWidth;
    for (const a of document.getAnimations()) {
      try {
        if (!V.seen.has(a)) { V.seen.add(a); a.pause(); if (V.live) a.currentTime = 0; continue; }
        a.currentTime = (a.currentTime || 0) + ms;
      } catch {}
    }
  };
  V.anim(0); V.live = true;
  const gl = g.renderer.getContext(), realDraw = g.draw;
  // one captured frame: advance the clock, run the game's own tick (which draws), wait for the GPU to finish
  V.step = (dt = 1 / 60, n = 1) => {
    for (let i = 0; i < n; i++) { V.t += dt * 1000; V.fire(); g.tick(dt); V.anim(dt * 1000); V.frame++; gl.finish(); }
    return V.state();
  };
  // fast-forward without drawing (to reach a moment in game time)
  V.skip = (dt = 1 / 60, n = 1) => {
    g.draw = () => {};
    try { for (let i = 0; i < n; i++) { V.t += dt * 1000; V.fire(); g.tick(dt); V.anim(dt * 1000); V.frame++; } } finally { delete g.draw; }
    return V.state();
  };
  V.state = () => { const v = g.vehicle; return { f: V.frame, x: +v.x.toFixed(2), z: +v.z.toFixed(2), h: +v.heading.toFixed(3), kmh: +v.speedKmh.toFixed(1) }; };
})();
