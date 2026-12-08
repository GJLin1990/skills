// In-page helpers for gameplay capture (after vclock.js). Reads game state and nudges set-up; all drawing is the game's.
(() => {
  const g = window.__game, ev = window.__ev;
  const GP = (window.GP = {});
  const oi = ev('oi'), Ds = ev('Ds');
  GP.cycle = Ds.nsGreen + Ds.nsYellow + Ds.allRed1 + Ds.ewGreen + Ds.ewYellow + Ds.allRed2;
  GP.place = (x, z, h) => { const v = g.vehicle; v.reset(x, z, h); try { g.chase.snap && g.chase.snap(); } catch {} return V.state(); };
  // move game time forward (never back) to a given phase of the signal cycle: 0 = ns turns green, nsGreen+nsYellow = ns red starts
  GP.sigPhase = (ph) => { const c = GP.cycle, cur = ((g.time % c) + c) % c; g.time += ((ph - cur) % c + c) % c; return oi(g.time); };
  GP.sig = () => oi(g.time);
  GP.state = () => {
    const v = g.vehicle, F = g.fareSys, a = F.act, R = g.rule38 || {};
    const vis = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').map((e) => (e.innerText || '').replace(/\s+/g, ' ').slice(0, 80)).filter(Boolean);
    return {
      f: V.frame, t: +g.time.toFixed(2), phase: g.phase, view: g.view, x: +v.x.toFixed(2), z: +v.z.toFixed(2), h: +v.heading.toFixed(3), kmh: +v.speedKmh.toFixed(1), eng: v.engine, gear: v.gear,
      steer: +v.steerAngle.toFixed(3), talk: !!g.talk, foot: !!g.foot, sig: oi(g.time), red: R.red, bump: R.bump, day: F.day && F.day.n, theme: g.theme,
      act: a ? { st: a.st, main: !!a.main, id: a.story && a.story.id, need: a.need, dest: a.dest && a.dest.name } : null,
      waits: (F.waits || []).map((w) => ({ main: !!w.main, id: w.story && w.story.id, st: w.st, x: +(w.pos || w).x.toFixed(1), z: +(w.pos || w).z.toFixed(1), sx: w.spot && w.spot.x, sz: w.spot && w.spot.z, dx: w.spot && w.spot.dx, dz: w.spot && w.spot.dz, spot: w.spot && w.spot.name })),
      cine: (() => { const c = document.querySelector('.cine.on'); return c ? c.innerText.replace(/\s+/g, ' ').slice(0, 160) : ''; })(), imp: g.lastImpact && g.lastImpact.tag,
      toast: g.hud.toastEl ? g.hud.toastEl.textContent : '', safe: !!(g.safeCard38 && g.safeCard38.classList.contains('on')),
    };
  };
  // jump the fare system to the morning of story day n (earlier chapters marked done), the way a save file would
  GP.day = (n) => {
    const TY = ev('TY63'), F = g.fareSys, done = Object.entries(TY.day).filter(([, d]) => d < n).map(([id]) => id);
    F.load({ total: 0, rides: (n - 1) * 3, f36: { day: { n, rides: 0, main: false, earn: 0, tip: 0 }, done, tips: 0, cmp: 0, p48: g.p48 || null } });
    return { day: F.day, main: F.mainToday && F.mainToday.story ? F.mainToday.story.id : (F.mainToday && F.mainToday.id) || null };
  };
  GP.theme = (name) => { if (g.theme !== name) { g.theme = name; g.applyTheme(); } try { const T = g.tod65 && g.tod65(); if (T) T.mode = name; } catch {} return g.theme; };
  GP.traffic = () => (g.city.traffic.list || []).map((c) => ({ x: +c.x.toFixed(1), z: +c.z.toFixed(1), h: +c.h.toFixed(2) }));
  // layer split for recording: WebGL canvas hidden so screenshots hold only the DOM HUD on a transparent page
  GP.split = (on) => { const c = g.renderer.domElement; c.style.visibility = on ? 'hidden' : ''; for (const e of [document.documentElement, document.body]) e.style.background = on ? 'transparent' : ''; };
  GP.frame = (q = 0.92) => g.renderer.domElement.toDataURL('image/jpeg', q);
  // No guidance in the promo footage: the flowing route line (on the road, the minimap and the dash screen) is never
  // drawn, and the two bottom read-outs that tell the player where to go and which keys to press stay out of the HUD.
  GP.guides = (on) => {
    const N = ev('NAV79');
    if (on) delete g.nav79Tick;
    else g.nav79Tick = function () { for (const m of [this.nav79m, this.nav70m]) m && (m.visible = false); N.mini = null; };
    g.nav79Tip = 1;
    // toasts that coach the player (where to pull over, how to read the line) are dropped; event toasts stay
    if (!g.hud.__toast) { const T0 = (g.hud.__toast = g.hud.toast.bind(g.hud)); g.hud.toast = (e, t) => (GP.coach && /停到.{0,3}旁邊|跟著路上|路線指引|想要有人帶路/.test(e) ? undefined : T0(e, t)); }
    GP.coach = !on;
    let s = document.getElementById('gp-guides');
    if (!on && !s) { s = document.createElement('style'); s.id = 'gp-guides'; s.textContent = '.farechip,.glass.hint,.k72hint,.k77hint{display:none!important}'; document.head.appendChild(s); }
    if (on && s) s.remove();
    return { line: !g.hasOwnProperty('nav79Tick'), chip: !!document.querySelector('.farechip'), hint: !!document.querySelector('.glass.hint') };
  };
  GP.guides(false);
})();
