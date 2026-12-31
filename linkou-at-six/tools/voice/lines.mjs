// 把每個角色要唸的話整理成一份清單（給 make.py 用）。用法：node tools/voice/lines.mjs > 清單.json
import { VOICES } from '../../src/game/voices.js'; import * as L from '../../src/game/lines.js'; import { DREAM, CLUE } from '../../src/game/riddles.js';
const out = {}, add = (id, l, how = '') => { const o = out[id] ||= {}; for (const s of [l].flat(9)) if (s && !(s in o)) o[s] = how; };
const { B, N } = L.RAW, KIDS = ['k1', 'k2'], OLD = ['a7', 'a8'], who = (id) => KIDS.includes(id) ? 'kid' : OLD.includes(id) ? 'old' : 'any', soft = new Set(['dream', 'held']);
for (const b of ['ba', 'bb', 'bc']) { for (const k in B.common) add(b, B.common[k], soft.has(k) ? 'soft' : ''); add(b, L.EXTRA.bs.filter(s => /^[呼呣嗯]/.test(s)), 'soft'); add(b, L.EXTRA.bs); add(b, L.TOUCH.baby); }
B.who.forEach((w, i) => { const id = 'b' + (i + 1) + 'x'; for (const k in w) if (k !== 'n') add(id, w[k], soft.has(k) ? 'soft' : ''); add(id, DREAM[i], 'soft'); add(id, L.EXTRA.b[i] || []); });
for (const id in N) { const w = who(id), P = L.PLAY; for (const k in N[id]) add(id, N[id][k]); if (L.HUGS[id]) add(id, [L.HUGS[id][1]]); if (L.WISH[id]) add(id, [L.WISH[id].ask, L.WISH[id].got, L.WISH[id].after]); for (const k in L.SAY) add(id, L.SAY[k][w] || L.SAY[k].any); add(id, Object.values(L.FUSS[id])); add(id, L.THEFT[w]); add(id, L.EXTRA.p.all); add(id, [L.EXTRA.p[id] || [], L.EXTRA.p[w] || [], w === 'old' ? [] : L.EXTRA.p.young]);
  add(id, [P.bump, w === 'kid' ? P.catchKid : w === 'old' ? P.catchOld : P.catch, w === 'old' ? P.canOld : P.can, P.loon, w === 'kid' ? P.fiveKid : w === 'old' ? P.fiveOld : P.five, P.baby, w === 'kid' ? P.bookKid : w === 'old' ? P.bookOld : P.book]); }
for (const d of L.DUOS) for (const ph of ['stop', 'wet', 'night']) for (const t of d[ph] || []) for (const [i, s] of t) add(d.ids[i], s); for (const c of CLUE) add(c.id, c.s);
for (const id in L.SHOP) { for (const k in L.SHOP[id]) if (k !== 'n') add(id, L.SHOP[id][k]); add(id, L.FUSS[id]?.bump || []); }
for (const k in L.HERO) add('hero', L.HERO[k]);
let n = 0, ch = 0; for (const id in out) for (const s in out[id]) { n++; ch += s.length; } process.stderr.write(`${Object.keys(out).length} 個聲音，${n} 句，${ch} 字\n`); process.stdout.write(JSON.stringify({ voices: VOICES, lines: out }, null, 1));
