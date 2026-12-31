// 「我往左，車子還往右」偵測器：模擬會滑手指／按鍵、會甩尾的玩家，
// 找出玩家已經持續往某一邊打 0.2 秒以上，車子的行進方向卻還往另一邊轉的每一刻，並分類原因。
// 用法: node tools/fight.mjs [swipe|keys] [level] [seed]
import R from '@dimforge/rapier3d-compat';
import { RaceSim, DT } from '../src/sim/race.js';
import { CHARS } from '../src/sim/chars.js';
import * as A from '../src/sim/assist.js';
await R.init();
const [mode = 'swipe', level = 'normal', seed = '3'] = process.argv.slice(2);
const sim = new RaceSim(R, 1);
sim.t = 34;
sim.setup({ racers: [1, 2, 0, 3, 4, 5].map((i) => ({ kind: i ? 'ai' : 'player', char: CHARS[i], stats: CHARS[i].stats, persona: CHARS[i].persona })), level, seed: +seed });
for (let i = 0; i < 180; i++) sim.step();
sim.start();
const m = sim.player;
const tr = sim.track;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const OLD = process.env.OLD || !A.TouchSteer;
const ts = OLD ? null : new A.TouchSteer();
let x0 = 0;
const oldTouch = (x) => {
  let d = x - x0;
  if (Math.abs(d) > 62) { x0 += d - Math.sign(d) * 62; d = Math.sign(d) * 62; }
  const v = d / 62;
  return Math.sign(v) * Math.min(1, Math.max(0, (Math.abs(v) - 0.06) / 0.94)) ** 1.15;
};
ts?.down(0, 0);
const st = { v: 0 };
let finger = 0, n = 0, u = 0, uq = [], held = 0, dir = 0, prevC = 0, lastHit = -9, driftHold = 0, nit = false, slow = 0;
const why = {}, ep = {}, ht = {};
let cur = null, total = 0, hits = 0, bad = 0;
while (!m.finished && sim.raceT < 400) {
  if (n % 6 === 0) {
    // 看前方約 0.85 秒，反應延遲 0.2 秒
    const a = tr.at(m.s + 6 + m.speed * 0.85, 0);
    const want = Math.atan2(a.x - m.p.x, a.z - m.p.z);
    const head = Math.atan2(m.fwd.x, m.fwd.z);
    const course = m.speed > 5 ? Math.atan2(m.v.x, m.v.z) : head;
    uq.push(wrap(want - (head * 0 + course + 0.4 * wrap(head - course))) * -2.6);
    u = Math.max(-1, Math.min(1, uq[uq.length - 3] ?? 0));
    const k = Math.abs(tr.at(m.s + m.speed * 0.5, 0).k);
    if (driftHold <= 0 && k > 0.012 && Math.abs(u) > 0.5 && m.speed > 18) driftHold = 1.0; // 進彎就按甩尾約 1 秒
    nit = m.nitro > 50 || (nit && m.nitro > 4);
  }
  driftHold -= DT;
  const c = m.controls;
  c.throttle = 1; c.brake = 0;
  c.drift = driftHold > 0.15;
  c.nitro = nit && Math.abs(u) < 0.35;
  let intent;
  if (mode === 'keys') {
    const key = Math.abs(u) > 0.2 ? Math.sign(u) : 0;
    c.steer = A.keySteer(st, key, DT);
    intent = key;
  } else {
    // 拇指每秒最多滑 420 px，用力時會滑過頭
    const tx = u * 80;
    const dx = Math.max(-420 * DT, Math.min(420 * DT, tx - finger));
    finger += dx;
    c.steer = ts ? ts.move(finger) : oldTouch(finger);
    // 正在往左滑、或已經停在左邊，都算「我往左」
    intent = Math.abs(dx) > 2 ? Math.sign(dx) : Math.abs(finger) > 14 ? Math.sign(finger) : 0;
    if (Math.sign(intent) !== Math.sign(u) || Math.abs(u) < 0.25) intent = 0;
  }
  const raw = c.steer;
  A.assist(m, tr, level);
  sim.step();
  for (const e of sim.events) if (e.type === 'hit' && (e.ski === m || e.otherSki === m)) { lastHit = sim.raceT; if (e.other !== 'buoy') { hits++; ht[e.other] = (ht[e.other] ?? 0) + 1; if (cur || (cur === null && sim.raceT - (ep.last ?? -9) < 0.5)) bad++; } }
  sim.events.length = 0;
  held = intent && intent === dir ? held + DT : 0;
  dir = intent;
  const C = Math.atan2(m.v.x, m.v.z);
  const rate = -wrap(C - prevC) / DT; // 正 = 往右轉
  prevC = C;
  if (m.speed < 12) slow++;
  const fight = held > 0.2 && m.speed > 6 && rate * intent < -0.05;
  if (fight) {
    total += DT;
    const r = m.airborne || m.air > 0.12 ? '騰空' : sim.raceT - lastHit < 0.5 ? '剛撞到' : m.drift && m.drift !== intent ? '甩尾方向鎖死' : raw * intent <= 0.05 ? '滑桿還沒過中線' : (m.controls.steer - raw) * intent < -0.03 ? '輔助搶舵' : '慣性（車頭回正中）';
    why[r] = (why[r] ?? 0) + DT;
    if (!cur) {
      cur = { t: 0, r };
      ep.n = (ep.n ?? 0) + 1;
      if (process.env.V) {
        const near = Math.min(...sim.list.filter((o) => o !== m).map((o) => Math.hypot(o.p.x - m.p.x, o.p.z - m.p.z)));
        console.log(`t${sim.raceT.toFixed(1)} s${(m.s / tr.length).toFixed(3)} 意圖${intent} 舵${raw.toFixed(2)}→${m.controls.steer.toFixed(2)}→${m.steer.toFixed(2)} 率${rate.toFixed(2)} 側滑${(m.slip * 57).toFixed(0)}° 甩${m.drift} 偏${m.near.off.toFixed(0)}/${m.near.w.toFixed(0)} 緩衝${m.cushion.toFixed(2)} 浸${m.imm.toFixed(2)} 空${m.air.toFixed(2)} 牆${m.wallT.toFixed(2)} 暈${m.stun.toFixed(2)} 最近車${near.toFixed(1)}m 俯${(Math.asin(m.fwd.y) * 57).toFixed(0)} km/h${(m.speed * 3.6).toFixed(0)}`);
      }
    }
    cur.t += DT;
    ep.last = sim.raceT;
  } else if (cur) { ep.max = Math.max(ep.max ?? 0, cur.t); cur = null; }
  n++;
}
console.log(`[${mode} ${level} ${seed}${OLD ? ' 舊滑桿' : ''}]`, `第 ${m.rank} 名 ${m.finishTime.toFixed(0)} 秒 撞 ${hits}（${Object.entries(ht).map((x) => x.join('')).join(' ')}） 重置 ${m.respawns} 慢速 ${(slow / 60).toFixed(0)}s｜搶方向 ${total.toFixed(1)} 秒、${ep.n ?? 0} 次、最長 ${(ep.max ?? 0).toFixed(2)} 秒、造成碰撞 ${bad}｜`, Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(1)}s`).join('、'));
