// 配樂〈六點零一分〉：F 大調，三十二小節加四小節留白。時間停住時只有鋼琴和音樂盒；每讓一座時鐘走動，就多幾樣樂器
// 樂器全部在這裡用算的做出來（鋼琴、音樂盒、烏克麗麗、長笛、弦樂、低音、刷子鼓），不用下載
const R = 32000, mtof = (m) => 440 * 2 ** ((m - 69) / 12), sleep = () => new Promise(r => setTimeout(r));
const ping = (d, f, a, tau, ph = 0, from = 0) => { if (f > R * 0.45 || a < 1e-4) return; const w = 6.283185 * f / R, r = Math.exp(-1 / (tau * R)), c = 2 * r * Math.cos(w), q = r * r; let y1 = a / r * Math.sin(ph - w), y2 = a / q * Math.sin(ph - 2 * w); for (let i = from; i < d.length; i++) { const y = c * y1 - q * y2; y2 = y1; y1 = y; d[i] += y; } };
const norm = (d, p) => { let m = 1e-6; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); const g = p / m; for (let i = 0; i < d.length; i++) d[i] *= g; return d; }, buf = (s) => new Float32Array(R * s | 0), fadeEdge = (d, a, z) => { const na = a * R | 0, nz = z * R | 0, n = d.length; for (let i = 0; i < na; i++) d[i] *= i / na; for (let i = 0; i < nz; i++) d[n - 1 - i] *= i / nz; return d; };
const MAKE = {
  piano(f) { const d = buf(2.9), B = 0.00035, s = Math.sqrt(261 / f); for (const dt of [-0.00035, 0.0004]) for (let k = 1; k <= 11; k++) { const a = Math.exp(-0.36 * (k - 1)) * (0.25 + Math.abs(Math.sin(Math.PI * k / 7.4))) , fk = k * f * (1 + dt) * Math.sqrt(1 + B * k * k), tau = 1.5 * s / (1 + 0.32 * (k - 1)); ping(d, fk, a * 0.62, tau * 0.3, k); ping(d, fk, a * 0.38, tau, k); } let lp = 0; for (let i = 0; i < R * 0.05; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.09; d[i] += lp * 1.5 * Math.exp(-i / R / 0.011); } return norm(fadeEdge(d, 0.004, 0.5), 0.9); },
  box(f) { const d = buf(2.4); for (const [k, a, t] of [[1, 1, 1.0], [1.003, 0.4, 0.8], [2.756, 0.16, 0.30], [4.02, 0.10, 0.22], [5.404, 0.07, 0.10]]) ping(d, f * k, a, t); return norm(fadeEdge(d, 0.0015, 0.5), 0.9); },
  pluck(f) { const d = buf(1.5), N = R / f - 0.5, n = Math.ceil(N) + 2, q = new Float32Array(n), ex = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.42; ex[i] = lp; } const pk = Math.max(1, Math.round(N * 0.2)); for (let i = 0; i < n; i++) q[i] = ex[i] - ex[(i + n - pk) % n]; let p = 0, z = 0; const fr = N - Math.floor(N), M = Math.floor(N), dmp = Math.exp(-1 / (0.9 * f)) ** 1; for (let i = 0; i < d.length; i++) { const a = q[p % n], b = q[(p + 1) % n], x = a * fr + b * (1 - fr); const y = (x * 0.62 + z * 0.38) * dmp; z = x; d[i] = x; q[(p + M + 1) % n] = y; p++; } const bd = buf(1.5); ping(bd, 210, 0.05, 0.05); for (let i = 0; i < d.length; i++) d[i] += bd[i]; return norm(fadeEdge(d, 0.002, 0.4), 0.9); },
  flute(f) { const d = buf(3.6), A = [1, 0.34, 0.15, 0.05, 0.02]; let ph = 0, lp = 0, bp = 0; for (let i = 0; i < d.length; i++) { const t = i / R, v = Math.min(1, Math.max(0, t - 0.25) / 0.5), vib = Math.sin(6.283 * 4.9 * t); ph += f * (1 + 0.0052 * v * vib - 0.012 * Math.exp(-t / 0.03)) / R; const e = 1 - Math.exp(-t / 0.045), w = 6.283185 * ph; let y = 0; for (let k = 0; k < 5; k++) y += A[k] * (k ? e : 1) * Math.sin(w * (k + 1)); lp += ((Math.random() * 2 - 1) - lp) * 0.32; bp += (lp - bp) * 0.05; d[i] = y * e * (1 + 0.10 * v * vib) + (lp - bp) * (0.05 + 0.16 * Math.exp(-t / 0.05)); } return norm(fadeEdge(d, 0.01, 0.3), 0.9); },
  strings(f) { const d = buf(5.2); for (const c of [-8, -3, 1, 5, 11]) { const g = f * 2 ** (c / 1200), p0 = Math.random() * 6; for (let k = 1; k * g < 5200 && k < 13; k++) ping(d, g * k, 1 / k * Math.exp(-k * g / 1500), 60, p0 * k); } return norm(fadeEdge(d, 0.05, 0.4), 0.9); },
  bass(f) { const d = buf(1.9); for (const [k, a, t] of [[1, 1, 0.75], [2, 0.62, 0.42], [3, 0.26, 0.25], [4, 0.10, 0.16], [5, 0.05, 0.1]]) ping(d, f * k * (1 + 0.0004 * k * k), a, t, k); let lp = 0; for (let i = 0; i < R * 0.03; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.2; d[i] += lp * 0.7 * Math.exp(-i / R / 0.006); } return norm(fadeEdge(d, 0.004, 0.4), 0.9); },
  shaker() { const d = buf(0.11); let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const x = Math.random() * 2 - 1, t = i / R; a += (x - a) * 0.6; b += (a - b) * 0.55; d[i] = (a - b) * Math.min(1, t / 0.014) * Math.exp(-Math.max(0, t - 0.014) / 0.024); } return norm(d, 0.9); },
  brush() { const d = buf(0.26); let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const x = Math.random() * 2 - 1, t = i / R; a += (x - a) * 0.42; b += (a - b) * 0.16; d[i] = (a - b) * (Math.exp(-t / 0.05) + 0.22 * Math.exp(-t / 0.12)) * Math.min(1, t / 0.002); } ping(d, 196, 0.10, 0.05); return norm(d, 0.9); },
  kick() { const d = buf(0.3); let p = 0; for (let i = 0; i < d.length; i++) { const t = i / R; p += (56 + 62 * Math.exp(-t / 0.022)) / R; d[i] = Math.sin(6.283 * p) * Math.exp(-t / 0.085) * Math.min(1, t / 0.002); } return norm(d, 0.9); },
};
const BASE = { piano: [41, 48, 54, 60, 66, 72, 79], box: [67, 76, 85], pluck: [55, 62, 69, 76], flute: [62, 69, 76, 83], strings: [50, 57, 64, 72, 79], bass: [36, 43], shaker: [0], brush: [0], kick: [0] }, BANK = {};
export async function buildMusic() { for (const k in BASE) { BANK[k] = []; for (const m of BASE[k]) { BANK[k].push({ m, d: MAKE[k](mtof(m)) }); await sleep(); } } }
// ---- 樂譜 ----　和弦：[低音, 上面的音]
const CH = { F: [41, [57, 60, 64, 67]], F6: [41, [57, 60, 62, 67]], Em: [40, [58, 62, 64, 67]], A7: [45, [55, 61, 64, 69]], Dm: [38, [57, 60, 64, 65]], Cm: [36, [55, 58, 63, 67]], F7: [41, [57, 60, 63, 67]], Bb: [46, [57, 60, 62, 65]], Bd: [47, [56, 59, 62, 65]], Bbm: [46, [55, 58, 61, 65]], Am: [45, [55, 60, 64, 67]], Gm: [43, [58, 62, 65, 69]], C7: [36, [58, 62, 64, 69]], Cs: [36, [58, 62, 65, 67]], D7: [38, [54, 60, 64, 66]], D9: [38, [54, 60, 63, 69]] };
// 每小節：和弦（一個或兩個）｜旋律 音,拍 音,拍 ……（0 是休止）
const S = (t) => t.trim().split('\n').map(l => { const [c, m] = l.split('|'); let b = 0; return { c: c.trim().split(' '), m: (m || '').trim().split(/\s+/).filter(Boolean).map(x => { const [n, d] = x.split(',').map(Number), o = [b, n, d]; b += d; return o; }).filter(o => o[1]) }; });
const A = S(`F|69,1 72,.5 77,1.5 76,1
Em A7|79,1 77,.5 76,.5 73,1 76,1
Dm|74,1.5 77,.5 81,2
Cm F7|79,.5 77,.5 75,1 72,2
Bb|74,1 77,.5 81,1.5 79,1
Am Dm|77,1 76,.5 72,.5 74,2
Gm|70,1 74,.5 79,1.5 77,1
C7|76,1.5 74,.5 72,2`), A2 = [...A.slice(0, 4), ...S(`Bb|74,1 77,.5 81,1.5 84,1
Bd|83,1 80,1 77,1 74,1
Am D7|76,1 79,.5 84,.5 78,1 81,1
Gm C7|82,1 79,1 76,1 74,1`)], BB = S(`Bb|77,.5 79,.5 81,1 86,2
C7|84,.5 82,.5 79,1 76,2
Am|76,.5 79,.5 81,1 84,2
Dm|81,1 77,1 74,2
Gm|74,.5 77,.5 82,1 81,1 79,1
C7|76,.5 79,.5 82,1 81,.5 79,.5 76,1
F|81,3 79,.5 77,.5
F7|75,2 72,2`), B2 = S(`Bb|74,1 77,1 81,2
Bbm|79,1 77,1 73,2
Am|72,1 76,1 79,2
D9|78,1 75,1 74,1 72,1
Gm|70,1 74,1 77,1 81,1
Cs|79,2 77,1 74,1
F6|77,4
Cs|`), REST = S(`F6|0,2 84,.5 81,1.5
Bb|0,2 81,.5 77,1.5
F6|0,2 79,.5 76,1.5
Cs|`);
export const SONG = [...A.map(b => ({ ...b, s: 'A' })), ...A2.map(b => ({ ...b, s: 'A2' })), ...BB.map(b => ({ ...b, s: 'B' })), ...B2.map(b => ({ ...b, s: 'B2' })), ...REST.map(b => ({ ...b, s: 'R' }))];
export const CHORDS = CH;
export function createMusic(ctx, dest) {
  const bus = {}, LV = { piano: 0.56, box: 0.32, pluck: 0.34, flute: 0.115, strings: 0.070, bass: 0.36, shaker: 0.13, brush: 0.15, kick: 0.28 }, M = { bar: 0, at: 0, lv: 0, night: 0, title: false, on: false, chord: CH.F, played: 0, log: null }; for (const k in BASE) { bus[k] = ctx.createGain(); bus[k].gain.value = LV[k]; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = { piano: -0.12, box: 0.25, pluck: 0.34, flute: -0.24, shaker: 0.4, brush: -0.2 }[k] || 0; bus[k].connect(p); p.connect(dest); } else bus[k].connect(dest); }
  const near = (k, m) => { let b = null; for (const q of BANK[k]) if (!b || Math.abs(q.m - m) < Math.abs(b.m - m)) b = q; return b; }, get = (q) => { if (!q.ab) { q.ab = ctx.createBuffer(1, q.d.length, R); q.ab.getChannelData(0).set(q.d); } return q.ab; };
  function note(k, m, t, dur, v) { if (!BANK[k] || !BANK[k].length) return; const q = near(k, m), s = ctx.createBufferSource(), g = ctx.createGain(), T = Math.max(ctx.currentTime, t + (Math.random() - 0.5) * 0.014), rel = { piano: 0.35, box: 0.5, pluck: 0.18, flute: 0.14, strings: 0.7, bass: 0.12 }[k] || 0.05, atk = { strings: 0.55, flute: 0.02 }[k] || 0; s.buffer = get(q); s.playbackRate.value = m ? 2 ** ((m - q.m) / 12) : 1; const V = v * (0.93 + Math.random() * 0.14); if (atk) { g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(V, T + Math.min(atk, dur * 0.6)); } else g.gain.setValueAtTime(V, T); g.gain.setValueAtTime(V, T + Math.max(atk, dur)); g.gain.linearRampToValueAtTime(0, T + Math.max(atk, dur) + rel); s.connect(g); g.connect(bus[k]); s.start(T); s.stop(T + Math.max(atk, dur) + rel + 0.02); M.played++; M.log && M.log.push([k, m, T, dur, V]); }
  function playBar(b, t, q) { // q：一拍幾秒
    const { lv, night: nt } = M, s = b.s, n = b.c.length, half = 4 / n, full = lv >= 1 && nt < 0.5, sw = (x) => { const f = x % 1; return (Math.floor(x) + (f >= 0.5 ? 0.5 + (f - 0.5) + 0.055 : f)) * q; }; M.chord = CH[b.c[0]];
    // 旋律：誰來唱
    const lead = s === 'R' ? 'box' : lv === 0 && !M.title ? (s === 'B' ? null : 'box') : lv < 2 ? (s === 'B2' ? 'box' : 'piano') : s === 'A' ? 'piano' : 'flute'; if (lead) for (const [x, m, d] of b.m) { const v = lead === 'flute' ? 0.95 : lead === 'box' ? 0.8 : 0.78; note(lead, lead === 'box' ? m + (s === 'R' ? 0 : lv ? 12 : 0) : lead === 'flute' && nt > 0.5 ? m - 12 : m, t + sw(x), d * q * (lead === 'piano' ? 1.05 : 0.94), v); if (lead === 'piano' && s === 'A2' && x % 2 === 0) note('box', m + 12, t + sw(x), d * q, 0.36); if (lead === 'flute' && s === 'B2' && x === 0) note('box', m + 12, t + sw(x), d * q, 0.4); }
    b.c.forEach((c, i) => { const [bs, v] = CH[c], x0 = i * half;
      // 鋼琴伴奏：停住時慢慢滾奏，流動後變成一顆一顆
      if (!full || s === 'R') { v.forEach((m, j) => note('piano', m, t + (x0 + j * 0.10) * q, half * q * 0.98, 0.30 + 0.03 * j)); note('piano', bs + (bs < 41 ? 12 : 0), t + x0 * q, half * q, 0.40); if (n === 1 && s !== 'R') note('piano', v[3] + 12, t + sw(2.5), q * 1.4, 0.16); }
      else { note('piano', bs + (bs < 41 ? 12 : 0), t + x0 * q, half * q * 0.9, 0.30); const P = n === 1 ? [[0.5, 0], [1, 2], [1.5, 1], [2.5, 3], [3, 2], [3.5, 1]] : [[0.5, 1], [1, 3], [1.5, 2]]; for (const [x, j] of P) note('piano', v[j], t + sw(x0 + x), q * 0.9, 0.22); }
      if (full && s !== 'R') { const U = n === 1 ? [[0, 0], [1, 2], [1.5, 3], [2.5, 1], [3, 3], [3.5, 2]] : [[0, 1], [1, 3], [1.5, 2]]; for (const [x, j] of U) note('pluck', v[j] + (v[j] < 60 ? 12 : 0), t + sw(x0 + x), q * 0.6, x % 1 ? 0.72 : 0.55); note('bass', bs < 40 ? bs : bs, t + x0 * q, half * q * 0.62, 0.8); if (n === 1) { note('bass', bs + 7 > 50 ? bs - 5 : bs + 7, t + sw(2.5), q * 1.1, 0.55); } }
      if ((lv >= 2 || nt > 0.5) && s !== 'R' || M.title && s[0] === 'B') { const g = nt > 0.5 ? 1 : lv >= 3 ? 0.9 : 0.62; for (const m of [v[0], v[2], v[3] + (s[0] === 'B' ? 12 : 0)]) note('strings', m, t + x0 * q - 0.12, half * q * 0.98, g); } });
    if (lv >= 2 && nt < 0.5 && s !== 'R') for (let x = 0; x < 4; x += 0.5) note('shaker', 0, t + sw(x), 0.1, x % 1 ? 0.95 : 0.5); if (lv >= 3 && nt < 0.5 && s !== 'R') { note('kick', 0, t, 0.3, 0.8); note('kick', 0, t + sw(2.5), 0.3, 0.5); note('brush', 0, t + q, 0.26, 0.7); note('brush', 0, t + 3 * q, 0.26, 0.8); } }
  // 固定用計時器往前排，畫面再慢、選單打開也不會斷
  M.tick = (ahead = 0.4) => { if (!M.on || !BANK.kick) return; const now = ctx.currentTime; if (M.at < now - 1) M.at = now + 0.15; while (M.at < now + ahead) { const bpm = M.night > 0.5 ? 70 : M.lv === 0 ? 74 : 84, q = 60 / bpm; playBar(SONG[M.bar], M.at, q); M.at += 4 * q; M.bar = (M.bar + 1) % SONG.length; } };
  M.jump = (bar, wait = 0) => { M.bar = bar; M.at = Math.max(M.at, ctx.currentTime + wait); };
  // 描圖案、踢到雨滴的聲音都靠到現在的和弦上，聽起來才會和音樂一起
  M.fit = (m) => { const pc = new Set([...M.chord[1], M.chord[0]].map(x => x % 12)); for (let i = 0; i < 6; i++) { if (pc.has((m + i) % 12)) return m + i; if (pc.has((m - i + 120) % 12)) return m - i; } return m; };
  M.bus = bus; M.LV = LV; M.note = note; return M; }
