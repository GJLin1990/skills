// Final gameplay recordings (two layers per frame). usage: node sc_final.mjs <scenario> <outRoot>
import fs from 'node:fs';
import { open } from './gp.mjs';
const name = process.argv[2], root = process.argv[3];
const A = await open({ dsf: 1.5 });
console.log(`[${name}] guides`, JSON.stringify(await A.ev(() => GP.guides(false))));
const g = (fn, arg) => A.ev(fn, arg);
const say = (...a) => console.log(`[${name}]`, ...a);
const boot = async ({ day, theme, wait = 0 } = {}) => {
  if (day) say('day', JSON.stringify(await g((n) => GP.day(n), day)));
  await A.key.press('KeyV'); await A.key.press('KeyE'); await A.skip(2.5);
  if (theme) await g((t) => GP.theme(t), theme);
  if (wait) await A.skip(wait);
};
const dir = (d) => `${root}/${d}`;
try {
  if (name === 'drive') {
    await boot({ theme: 'day', wait: 22 });
    await g(() => { GP.place(1.7, 108, 0); GP.sigPhase(1); });
    say('gap', await A.gap(1.7, 108)); await g(() => GP.sigPhase(1));
    await A.hold('ArrowUp'); await A.skip(1.0);
    await A.rec(dir('drive'), 256, async (i, st) => {
      if (i === 150) await A.key.press('KeyV');
      if (st) await A.hold('ArrowUp', ...A.steerKeys(st, 1.7));
    });
    await A.hold();
  }
  if (name === 'red') {
    await boot({ day: 2, theme: 'day' });
    let s;
    for (let i = 0; i < 40; i++) { await A.skip(1); s = await A.state(); if (s.waits.some((w) => w.main)) break; }
    const w = s.waits.find((w) => w.main); say('wait', JSON.stringify(w));
    const fx = -w.dz, fz = w.dx;
    await g(([x, z, h]) => GP.place(x, z, h), [w.sx + w.dx * 3.0, w.sz + w.dz * 3.0, Math.atan2(-fx, -fz)]);
    let choice = false;
    for (let i = 0; i < 90; i++) {
      await A.skip(0.7); s = await A.state();
      if (s.cine && / 1 .+ 2 /.test(s.cine) && !choice) {
        choice = true; say('choice', s.cine.slice(0, 80));
        await A.skip(1.2);
        await A.key.press('Digit1');
        await A.skip(1.7);
      } else if (s.cine) await A.key.press(/ 1 .+ 2 /.test(s.cine) ? 'Digit1' : 'Enter');
      if (s.act && s.act.st === 'ride' && !s.talk && !s.cine) break;
    }
    say('ride', JSON.stringify(s.act)); await A.skip(2.2);
    await g(() => { GP.place(1.7, 36, 0); GP.sigPhase(18.2); });
    await A.hold('ArrowUp'); await A.skip(1.2);
    // the first stretch of the approach is driven unrecorded (the film picks the take up about 1 s before the stop)
    await A.run(80, async (i, st) => { await A.hold('ArrowUp', ...A.steerKeys(st, 1.7)); return st.z > 17.5; });
    let mode = 'go', cardAt = -1, pickAt = -1;
    await A.rec(dir('red'), 200, async (i, st) => {
      if (!st) return 2;
      const v = st.kmh / 3.6, d = st.z - (-6.3);
      if (mode === 'go') { if (d <= v * v / (2 * 6.5) + 0.9) mode = 'brake'; await A.hold(...(mode === 'go' ? ['ArrowUp'] : ['ArrowDown']), ...A.steerKeys(st, 1.7)); }
      else if (mode === 'brake') { if (st.kmh < 0.6) { mode = 'wait'; await A.hold(); } }
      else if (mode === 'wait') { if (st.safe && cardAt < 0) { cardAt = i; say('card at', i); } if (cardAt >= 0 && i - cardAt >= 42) { await A.key.press('Digit1'); mode = 'pick'; pickAt = i; } }
      else if (mode === 'pick') { if (i === pickAt + 2 && st.safe) { say('key did not pick, calling game'); await g(() => window.__game.safe38Pick(1)); } if (i - pickAt > 34) return false; }
      if (i > 130 && cardAt < 0) { say('no card'); return false; }
      return 2;
    });
    s = await A.state(); say('after', s.toast, JSON.stringify(s.sig));
  }
  if (name === 'crash' || name === 'redcam') {
    await boot({ theme: 'day', wait: 22 });
    // 1) running a red light with nobody in the back
    await g(() => { GP.place(1.7, 24, 0); GP.sigPhase(19.5); });
    await A.hold('ArrowUp'); await A.skip(2.0);
    // the approach is driven unrecorded; the take starts just short of the stop line (z -6.3)
    let st0 = await A.run(120, async (i, st) => { await A.hold('ArrowUp', ...A.steerKeys(st, 1.7)); return st.z > -5.0; });
    say('take from z', st0.z, st0.kmh, 'km/h');
    let hitAt = -1;
    await A.rec(dir('redcam'), 90, async (i, st) => {
      if (!st) return 2;
      await A.hold('ArrowUp', ...A.steerKeys(st, 1.7));
      if (st.red > 0 && hitAt < 0) { hitAt = i; say('camera at', i, 'z', st.z); }
      if (hitAt >= 0 && i - hitAt > 42) return false;
      return 2;
    });
    await A.hold(); await A.skip(6);
    // 2) the lamp post
    for (const [tag, pre] of name === 'crash' ? [['crash', 0]] : []) {
      if (pre) await g((b) => { window.__game.rule38.bump = b; }, pre);
      await g(() => GP.place(4.6, 70, 0));
      await A.hold('ArrowUp'); await A.skip(1.5);
      let at = -1, b0 = null;
      await A.rec(dir(tag), 140, async (i, st) => {
        if (!st) return 2;
        if (b0 === null) b0 = st.bump;
        if (at < 0 && st.bump > b0) { at = i; say(tag, 'impact at', i, st.toast); await A.hold(); }
        else if (at < 0) await A.hold('ArrowUp', ...(i >= 21 ? ['ArrowRight'] : []));
        if (at >= 0 && i - at > 52) return false;
        return 2;
      });
      await A.hold(); await A.skip(5);
    }
  }
  if (name === 'storm') {
    // typhoon day: full rain on a grey afternoon (rain only builds while frames are drawn, so it is set outright)
    await boot({ day: 13, theme: 'day' });
    await g(() => { window.__game.rain41Force(1); });
    await A.skip(14);
    await g(() => { window.__game.rain41Force(1); GP.place(117.8, 100, 0); });
    say('gap', await A.gap(117.8, 100, -1, 40), JSON.stringify(await g(() => { const R = window.__game.rain41; return { k: R.k, mode: R.mode }; })));
    await g(() => { window.__game.rain41Force(1); });
    await A.hold('ArrowUp'); await A.skip(1.6);
    await A.rec(dir('storm'), 100, async (i, st) => {
      if (i === 50) await A.key.press('KeyV');
      if (st) await A.hold('ArrowUp', ...A.steerKeys(st, 117.8));
      return 2;
    });
    await A.hold(); await A.key.press('KeyV');
  }
  if (name === 'night') {
    await boot({ day: 13 });
    await g(() => { window.__game.st62Prep(13); });
    await A.skip(4);
    say('st62', await g(() => { const S = window.__game.st62; return JSON.stringify({ on: S.on, leg: S.leg, left: S.left, obs: (S.obs || []).length, flood: (S.flood || []).length }); }));
    await g(() => GP.place(1.7, 116, 0));
    await A.hold('ArrowUp'); await A.skip(1.3);
    // every recorded frame covers four game frames: the film plays this run at twice its speed
    await A.rec(dir('night'), 104, async (i, st) => {
      if (!st) return 4;
      const xT = st.z < 96 && st.z > 61 ? -2.0 : 1.7;
      const fast = st.kmh > (st.z < 100 && st.z > 60 ? 30 : 44);
      await A.hold(...(fast ? [] : ['ArrowUp']), ...A.steerKeys(st, xT));
      return 4;
    });
    await A.hold();
  }
  if (name === 'mod') {
    await boot({ theme: 'day', wait: 26 });
    await g(() => { const G = window.__game; G.mod47.pts = 30; GP.place(62, -210.9, Math.PI / 2); });
    await A.skip(1.5);
    const click = (sel) => g((sel) => { const b = window.__game.g47.el.querySelector(sel); if (b) b.click(); return !!b; }, sel);
    const pick = (k) => click(`[data-a="pick"][data-k="${k}"]`), tab = (k) => click(`[data-a="tab"][data-k="${k}"]`), buy = () => click('[data-a="buy"]');
    const plan = { 0: () => g(() => window.__game.mod47Open()), 28: () => pick('yellow'), 46: () => pick('red'), 64: () => buy(), 82: () => tab('p'), 92: () => pick('wave'), 110: () => pick('flame'), 128: () => buy(),
      146: () => tab('r'), 156: () => pick('dog'), 174: () => pick('heart'), 183: () => pick('cavis'), 192: () => pick('robin'), 210: () => buy() };     // v0.89: ghost, ramen, burger, then the bubble tea is bought
    await A.rec(dir('mod'), 262, async (i) => { if (plan[i]) say(i, await plan[i]()); return 2; });
    say('eq', JSON.stringify(await g(() => window.__game.mod47.eq)));
    await g(() => window.__game.mod47Close()); await A.skip(1);
  }
  if (name === 'modrun') {
    // the modified car out on the road (the look the shop take ends with)
    await boot({ theme: 'day', wait: 26 });
    say('eq', await g(() => { const G = window.__game; G.mod47.eq = { c: 'red', p: 'flame', r: 'robin' }; G.mod47Apply(G.mod47.eq); return JSON.stringify({ shop: !!G.g47, eq: G.mod47.eq }); }));
    await g(() => { GP.place(1.7, 108, 0); GP.sigPhase(1); });
    say('gap', await A.gap(1.7, 108)); await g(() => GP.sigPhase(1));
    await A.hold('ArrowUp'); await A.skip(1.6);
    await A.rec(dir('modrun'), 124, async (i, st) => { if (st) await A.hold('ArrowUp', ...A.steerKeys(st, 1.7)); });
    await A.hold();
  }
} catch (e) { say('ERROR', e.stack || e.message); }
await A.close();
say('done');
