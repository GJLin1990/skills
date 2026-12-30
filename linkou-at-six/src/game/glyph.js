// 圖案：畫法範本與辨識。座標是螢幕方向（x 向右、y 向下，-1～1）
const arc = (cx, cy, rx, ry, a0, a1, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; });
const T = Math.PI * 2;
const heart = Array.from({ length: 61 }, (_, i) => { const t = i / 60 * T; return [16 * Math.sin(t) ** 3 / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 - 0.1]; });
const star = [0, 2, 4, 1, 3, 0].map(i => { const a = -Math.PI / 2 + i * T / 5 + Math.PI * 4 / 5 * 0; return [Math.cos(a + T * 2 / 5 * 0), Math.sin(a)]; });
export const GLYPHS = {
  line: { name: '光刃', tip: '一直線', p: [[-0.9, 0.25], [0.9, -0.25]] },
  wind: { name: '乘風', tip: '往上的尖尖', p: [[-0.8, 0.6], [0, -0.7], [0.8, 0.6]] },
  circle: { name: '護盾', tip: '一個圓', p: arc(0, 0, 0.85, 0.85, -Math.PI / 2, T - Math.PI / 2) },
  fire: { name: '火花', tip: '三角形', p: [[0, -0.85], [0.88, 0.7], [-0.88, 0.7], [0, -0.85]] },
  spiral: { name: '漩渦', tip: '蚊香一樣的螺旋', p: Array.from({ length: 71 }, (_, i) => { const t = i / 70, a = t * T * 2.4; return [Math.cos(a) * (0.08 + 0.82 * t), Math.sin(a) * (0.08 + 0.82 * t)]; }) },
  bolt: { name: '雷光', tip: '閃電', p: [[0.45, -0.95], [-0.45, 0.05], [0.42, -0.02], [-0.42, 0.95]] },
  heart: { name: '治癒', tip: '一顆心', p: heart },
  star: { name: '流星', tip: '一筆畫的星星', p: star },
};
export const ORDER = ['line', 'wind', 'circle', 'fire', 'spiral', 'bolt', 'heart', 'star'];
export const svgPath = (k) => 'M' + GLYPHS[k].p.map(p => p.map(v => (v * 40 + 50).toFixed(1)).join(' ')).join('L');

const N = 64, len = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
function resample(p, n = N) { const L = len(p), I = L / (n - 1), o = [p[0]]; let d = 0; p = p.map(q => q.slice()); for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d + l >= I && l > 0) { const t = (I - d) / l, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; o.push(q); p.splice(i, 0, q); d = 0; } else d += l; } while (o.length < n) o.push(p[p.length - 1]); return o.slice(0, n); }
function norm(p) { const c = [0, 0]; for (const q of p) { c[0] += q[0] / p.length; c[1] += q[1] / p.length; } let m = 0; for (const q of p) m += (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2; m = Math.sqrt(m / p.length) || 1; return p.map(q => [(q[0] - c[0]) / m, (q[1] - c[1]) / m]); }
const rot = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return p.map(q => [q[0] * c - q[1] * s, q[0] * s + q[1] * c]); };
const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]); return s / a.length; };
// 量筆畫的特徵：頭尾有沒有接上、總共轉了幾圈、有沒有交叉
export function feats(raw) { const p = resample(raw, 48), L = len(p); let sum = 0, abs = 0, cross = 0; for (let i = 2; i < p.length; i++) { const a = Math.atan2(p[i - 1][1] - p[i - 2][1], p[i - 1][0] - p[i - 2][0]), b = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]); let d = b - a; while (d > Math.PI) d -= T; while (d < -Math.PI) d += T; sum += d; abs += Math.abs(d); }
  const X = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; }; for (let i = 3; i < p.length - 3; i++) for (let j = 3; j < i - 2; j++) if (X(p[i - 1], p[i], p[j - 1], p[j])) cross++; const ang = (i) => { const a = p[(i + 43) % 47], b = p[i % 47], c = p[(i + 4) % 47]; let d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); while (d > Math.PI) d -= T; while (d < -Math.PI) d += T; return Math.abs(d); }; const w = Array.from({ length: 47 }, (_, i) => ang(i)); let c3 = 0; for (let k = 0; k < 3; k++) { let m = 0; for (let i = 1; i < 47; i++) if (w[i] > w[m]) m = i; c3 += w[m] / T; for (let j = -7; j <= 7; j++) w[(m + j + 47) % 47] = 0; } const gap = Math.hypot(p[0][0] - p[47][0], p[0][1] - p[47][1]); return { c3, gap: gap / L, turn: Math.abs(sum) / T, abs: abs / T, cross, straight: gap / L }; }
const TPL = []; for (const k of ORDER) { if (k === 'line') continue; const base = GLYPHS[k].p, closed = ['circle', 'fire', 'heart', 'star'].includes(k); const v = [base]; if (k === 'spiral') v.push(base.map(q => [-q[0], q[1]]), rot(base, 1.57), rot(base, 3.14), rot(base, -1.57), rot(base.map(q => [-q[0], q[1]]), 1.57), rot(base.map(q => [-q[0], q[1]]), 3.14), rot(base.map(q => [-q[0], q[1]]), -1.57)); if (k === 'bolt') v.push(base.map(q => [-q[0], q[1]]), [[-0.95, -0.4], [-0.3, 0.45], [0.3, -0.45], [0.95, 0.4]], [[-0.95, 0.4], [-0.3, -0.45], [0.3, 0.45], [0.95, -0.4]], [[-1, 0.4], [-0.5, -0.4], [0, 0.4], [0.5, -0.4], [1, 0.4]], [[0.3, -1], [-0.25, 0.1], [0.3, -0.1], [-0.3, 1]], [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]); if (k === 'wind') v.push([[-0.45, 0.8], [0, -0.8], [0.45, 0.8]], [[-0.95, 0.35], [0, -0.45], [0.95, 0.35]]);
  for (const q of v) for (const dir of [q, q.slice().reverse()]) { const r = resample(dir, N); const starts = closed ? (k === 'star' ? [0, 13, 25, 38, 50] : [0, 8, 16, 24, 32, 40, 48, 56]) : [0]; for (const s of starts) TPL.push([k, norm(resample(r.slice(s).concat(r.slice(1, s + 1)), N))]); } }
export function recognize(raw, allow = ORDER) {
  if (raw.length < 4) return null; const p0 = raw.filter((q, i) => !i || Math.hypot(q[0] - raw[i - 1][0], q[1] - raw[i - 1][1]) > 1e-4); const L = len(p0); if (p0.length < 3 || L < 0.12) return { k: 'tap', s: 1 };
  const f = feats(p0); if (f.straight > 0.90) return allow.includes('line') ? { k: 'line', s: f.straight } : null; const n = norm(resample(p0)); const best = {};
  for (const [k, t] of TPL) { if (!allow.includes(k)) continue; let b = 9; for (const a of [-0.36, -0.18, 0, 0.18, 0.36]) b = Math.min(b, dist(a ? rot(n, a) : n, t) + Math.abs(a) * 0.12); if (best[k] === undefined || b < best[k]) best[k] = b; }
  const pen = { wind: (f.gap < 0.24 ? 0.35 : 0) + (f.cross ? 0.3 : 0), circle: (f.gap > 0.2 ? 0.5 : 0) + Math.max(0, f.turn - 1.45) * 0.8 + (f.cross > 3 ? 0.3 : 0) + Math.max(0, f.c3 - 0.56) * 1.6, fire: (f.gap > 0.2 ? 0.45 : 0) + Math.max(0, 0.56 - f.c3) * 1.4, heart: f.gap > 0.2 ? 0.45 : 0, star: (f.cross < 2 ? 0.4 : 0) + (f.gap > 0.25 ? 0.3 : 0), spiral: f.turn < 1.35 ? 0.6 : -0.12, bolt: (f.gap < 0.14 ? 0.4 : 0) + (f.turn > 0.8 ? 0.3 : 0) };
  let k = null, s = 9; for (const q in best) { const v = best[q] + (pen[q] || 0); if (v < s) { s = v; k = q; } } return s < 0.56 ? { k, s: 1 - s } : { k: null, near: k, s: 1 - s };
}
