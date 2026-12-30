// 頭：公分為單位，下巴尖 y=0，頭頂約 23，臉朝 +z。先在標準臉上雕好五官，再依每個人的比例變形
import { clamp, lerp, ss, gau, smin, smax, ell, rcone, noise, fbm, hex, mix3, mul3 } from './sdf.mjs';
const pl = (T) => (x) => { let i = 0; while (i < T.length - 2 && x > T[i + 1][0]) i++; const a = T[i], b = T[i + 1]; return a[1] + (x - a[0]) / (b[0] - a[0]) * (b[1] - a[1]); };
export const AX = -1.0, A1 = 1.15, U1 = 0.37; // 展開：正面 ±66 度佔 74% 寬
export const uOf = (a) => { const s = Math.sign(a), b = Math.abs(a); return 0.5 + s * (b < A1 ? b / A1 * U1 : U1 + (b - A1) / (Math.PI - A1) * (0.5 - U1)); }, aOf = (u) => { const s = Math.sign(u - 0.5), b = Math.abs(u - 0.5); return s * (b < U1 ? b / U1 * A1 : A1 + (b - U1) / (0.5 - U1) * (Math.PI - A1)); };
const vT = pl([[-9, 0], [-1, 0.08], [19, 0.92], [24, 1]]), yT = pl([[0, -9], [0.08, -1], [0.92, 19], [1, 24]]); export const vOf = vT, yOf = yT;
export function makeHead(F) {
  F = { fw: 1, jaw: 1, chin: 1, cheek: 1, eyeW: 1, eyeH: 1, tilt: 0.12, eyeX: 1, nose: 1, noseW: 1, lip: 1, mouthW: 1, brow: 1, browT: 0, age: 0, kid: 0, male: 0, skin: '#d8a88a', lipC: '#b5645a', beard: 0, lid: 1, seed: 1, blush: 1, hairC: '#1c1512', depth: 1, ...F };
  const k = F.kid, Y = pl([[-9, -9], [0, 0], [lerp(4.6, 3.95, k), 4.6], [lerp(7, 5.8, k), 7], [lerp(11.3, 9.3, k), 11.3], [lerp(13.4, 11.3, k), 13.4], [23, 23], [30, 30]]), Yi = pl([[-9, -9], [0, 0], [4.6, lerp(4.6, 3.95, k)], [7, lerp(7, 5.8, k)], [11.3, lerp(11.3, 9.3, k)], [13.4, lerp(13.4, 11.3, k)], [23, 23], [30, 30]]);
  const Wd = (y) => lerp(0.965 * F.jaw * (1 - 0.02 * k), F.fw, ss(2.5, 10.5, y)), sk0 = hex(F.skin), lipC = hex(F.lipC), sd = F.seed * 13.7, old = ss(0.35, 1, F.age), hc = hex(F.hairC);
  const ew = 1.42 * F.eyeW, eU = 0.50 * F.eyeH * (1 - 0.30 * old), eL = 0.40 * F.eyeH * (1 - 0.1 * old), EX = 3.18 * F.eyeX, EY = 11.25;
  const lidU = (e) => { const t = clamp(1 - (e / ew) ** 2); return eU * Math.pow(t, 0.62) * (1 - 0.10 * e / ew) + F.tilt * e / ew; }, lidL = (e) => { const t = clamp(1 - (e / ew) ** 2); return -eL * Math.pow(t, 0.72) * (1 + 0.16 * e / ew) + F.tilt * e / ew; }; const open = (e, y) => Math.abs(e) > ew ? Math.abs(e) - ew + 0.02 : Math.max(y - lidU(e), lidL(e) - y);
  const lipY = (x) => 4.6 + 0.10 * Math.cos(x * 2.6) * gau(x, 1.4) - 0.09 * (x / 2.3) ** 2 + 0.05 * (1 - F.age);
  // 頭骨（頭髮也沿著它長）
  const skull = (x, y, z) => { const ax = Math.abs(x) / Wd(y), v = Y(y); let d = smin(ell(ax, v - 14.5, z + 0.9, 7.45, 8.45, 9.2), ell(ax, v - 15.2, z - 1.5, 6.5, 5.7, 7.1), 2); d = smin(d, ell(ax, v - 9.3, z - 1.3, 6.35, 7.6, 6.9), 2); return d * 0.95; };
  // fine：烘貼圖時加上眼皮、唇紋、皺紋、毛孔
  function skin(x, y, z, fine) {
    const w = Wd(y), ax = Math.abs(x) / w, v = Y(y); let d = smin(ell(ax, v - 14.5, z + 0.9, 7.45, 8.45, 9.2), ell(ax, v - 15.2, z - 1.5, 6.5, 5.7, 7.1), 2); d = smin(d, ell(ax, v - 9.3, z - 1.3, 6.35, 7.6, 6.9), 2);
    const nr = lerp(4.7, 5.65, F.male) * (1 - 0.14 * k); d = smin(d, rcone(ax * w, y, z, 0, 5, -2.0, nr * 0.93, 0, -10, -3.3, nr), 1.8);
    if (d > 4) return d * 0.95;
    d = smin(d, rcone(ax, v, z, 4.75, 5.0, 0.6, 1.35 + 0.25 * F.male, 1.15, 1.55, 6.55, 1.35), 2.4); d = smin(d, ell(ax, v - 4.6, z - 3.2, 4.7, 4.0, 5.0), 1.6); d = smin(d, ell(ax, v - 1.35 * F.chin, z - 7.05, 1.75, 1.25, 1.35), 1.4);
    d = smin(d, ell(ax - 3.5, v - 6.5, z - 4.75, 2.75 + 0.35 * k, 3.1, 2.75 * F.cheek), 2.6); d = smin(d, ell(ax - 4.4, v - 9.0, z - 4.7, 2.0, 1.5, 2.15), 2.2); d = smin(d, ell(ax - 2.7, v - 13.35, z - 7.10, 2.6, 0.8, 1.05 + 0.32 * F.male - 0.1 * k), 1.6);
    d = smax(d, -ell(ax - EX - 0.05, v - 11.55, z - 9.80, 2.30, 1.30, 1.50 - 0.25 * k), 1.6);
    const e = ax - EX, ey = v - EY, eb = Math.sqrt(e * e + ey * ey + (z - 6.85) ** 2); if (z > 6 && eb < 3) { const o = open(e, ey), r = fine ? 1.24 + 0.15 * ss(-0.02, 0.07, o) : 1.33; d = smin(d, eb - r, fine ? 0.3 : 0.5); if (fine) { const fy = ey - (lidU(e) + 0.34), cr = gau(fy, 0.07) * ss(1.7, 1.1, Math.abs(e)) * F.lid; d += cr * 0.09; d -= gau(fy - 0.22, 0.2) * ss(1.8, 1.1, Math.abs(e)) * 0.05; const lb = ey - (lidL(e) - 0.30); d -= gau(lb, 0.17) * ss(1.5, 0.8, Math.abs(e)) * 0.045; } }
    // 鼻子
    const nh = F.nose * (1 - 0.34 * k), nw = F.noseW * lerp(0.86, 1, F.male) * (1 - 0.14 * k); let n = rcone(ax, v, z, 0, 11.7, 7.55 + 0.25 * nh, 0.66, 0, 8.35, 8.75 + 0.95 * nh, 0.74); n = smin(n, ell(ax, v - 8.02, z - (8.75 + 1.1 * nh), 0.98 * nw, 0.84, 0.98), 0.7); n = smin(n, ell(ax - 1.28 * nw, v - 7.62, z - (8.35 + 0.65 * nh), 0.80 * nw, 0.76, 0.98), 0.55); d = smin(d, n, 0.95); d = smax(d, -ell(ax - 0.64 * nw, v - 6.98, z - (8.55 + 1.05 * nh), 0.44 * nw, 0.36, 0.62), 0.28);
    // 嘴
    d = smin(d, ell(ax, v - 5.0, z - 6.55, 3.15, 2.7, 2.55), 1.5); const mx = ax / F.mouthW, L = F.lip; let li = ell(mx - 0.72, v - 5.08 + 0.10 * (mx - 0.72), z - 8.78, 1.62, 0.50 * L, 0.80); li = smin(li, ell(mx, v - 4.04, z - 8.68, 1.92, 0.60 * L, 0.84), 0.12); d = smin(d, li, 0.42);
    if (z > 5 && v > 3 && v < 7.4 && mx < 3) { const my = v - lipY(ax); d += (fine ? 0.17 : 0.10) * gau(my, fine ? 0.12 : 0.2) * ss(2.7, 2.2, mx); d += 0.08 * gau(ax, 0.32) * ss(5.5, 5.9, v) * ss(7.2, 6.6, v); d += 0.10 * gau(mx - 2.5, 0.32) * gau(my, 0.3); }
    d += (0.03 + 0.13 * old + 0.04 * F.age) * gau(ax - lerp(3.05, 1.95, ss(4.6, 7.8, v)), 0.32) * ss(3.9, 5, v) * ss(8.3, 7.2, v) * (z > 4 ? 1 : 0);
    // 耳朵
    if (ax > 5.2) { const ca = 0.94, sa = 0.34, ex = ax - 6.95, eyy = v - 10.2, ez = z + 0.9, a = ex * ca + ez * sa, c = -ex * sa + ez * ca, b = eyy * 0.985 + c * 0.17, c2 = c * 0.985 - eyy * 0.17; let q = ell(a, b, c2, 0.42, 2.9, 1.65); const rr = Math.sqrt((b / 2.75) ** 2 + (c2 / 1.5) ** 2), rim = Math.hypot((rr - 1) * 1.75, a - 0.32) - 0.27; q = smin(q, rim + (b < -1.6 ? (-1.6 - b) * 0.25 : 0), 0.3); q = smax(q, -ell(a - 0.55, b + 0.15, c2 - 0.15, 0.62, 1.05, 0.78), 0.3); d = smin(d, q, 0.35); }
    if (fine && z > 0) { const f = old; if (f > 0) { for (const h of [15.4, 16.5, 17.5]) d += 0.05 * f * gau(v - h - 0.18 * Math.sin(ax * 0.9 + h), 0.11) * ss(5, 3, ax); d += 0.09 * f * gau(ey + lerp(0.75, 1.05, ss(-1, 1.2, e)), 0.14) * ss(1.7, 0.9, Math.abs(e)); if (e > 1.3) for (const q of [-0.35, 0.05, 0.42]) d += 0.05 * f * gau(ey - q * (e - 0.6), 0.07) * ss(1.35, 1.7, e) * ss(3.1, 2.3, e); d += 0.06 * f * gau(ax - 2.75 - (4 - v) * 0.15, 0.16) * ss(1.9, 2.8, v) * ss(4.7, 3.9, v); } d += 0.010 * fbm(x * 5 + sd, y * 5, z * 5, 3) + 0.05 * f * noise(x * 1.1 + sd, y * 0.8, z); }
    return d * 0.9;
  }
  // 皮膚顏色
  function color(x, y, z) {
    const w = Wd(y), ax = Math.abs(x) / w, v = Y(y), e = ax - EX, ey = v - EY, front = ss(1, 5, z), mx = ax / F.mouthW; let c = [...sk0]; const tint = (k, m) => { c = [c[0] * lerp(1, m[0], k), c[1] * lerp(1, m[1], k), c[2] * lerp(1, m[2], k)]; };
    tint(gau(Math.hypot(ax - 4.3, (v - 8.4) * 1.1), 2.6) * front * 0.75 * F.blush, [1.0, 0.86, 0.85]); tint(gau(Math.hypot(ax, (v - 7.9)), 1.6) * front * 0.55, [0.99, 0.84, 0.82]); tint(gau(Math.hypot(ax, v - 1.2), 1.6) * front * 0.35, [1, 0.88, 0.86]); tint(ss(6.3, 7.6, ax) * ss(6, 8, v) * ss(14, 12, v) * 0.6, [1, 0.80, 0.78]); tint(ss(14, 17, v) * front * 0.35, [1.0, 0.97, 0.90]);
    tint(gau(Math.hypot(e * 0.55, ey + 0.05), 0.95) * front * (0.42 + 0.2 * F.age), [0.88, 0.79, 0.77]); tint(gau(Math.hypot(e * 0.5 - 0.1, ey + 0.95), 0.5) * front * (0.35 + 0.35 * F.age), [0.90, 0.83, 0.86]); tint(ss(3.2, 0.5, y) * 0.22, [0.93, 0.86, 0.82]);
    const n1 = fbm(x * 0.7 + sd, y * 0.7, z * 0.7, 4), n2 = noise(x * 7 + sd, y * 7, z * 7), n3 = fbm(x * 2.6 + sd, y * 2.6, z * 2.6 + 9, 3); tint(clamp(0.5 + n1) * 0.35, [0.97, 0.90, 0.88]); c = mul3(c, 1 + 0.035 * n3 + 0.018 * n2); if (F.age > 0.6) { const sp = fbm(x * 1.6 + 40 + sd, y * 1.6, z * 1.6, 3); tint(ss(0.34, 0.5, sp) * 0.26 * old, [0.84, 0.76, 0.70]); }
    for (let i = 0; i < 2; i++) { const px = (noise(sd + i * 7, 3) * 4.5), py = 6 + noise(sd + i * 5, 9) * 3.5; if (F.age > -0.1 && !k) tint(front * ss(0.09, 0.05, Math.hypot(x - px, v - py)) * 0.6, [0.5, 0.42, 0.4]); }
    let rough = 0.52 - 0.08 * gau(ax, 2.2) * front * ss(7, 9, v) + 0.03 * n2;
    if (F.beard) { const b = Math.max(ss(5.6, 6.3, v) * ss(7.1, 6.6, v) * ss(3.0, 2.2, ax), ss(5.2, 3.2, v) * ss(-0.5, 1.5, v) * ss(2, 4.5, z), ss(5, 6, ax) * ss(8.5, 6, v) * ss(0, 1.6, v) * ss(6, 4, z) * ss(-1.6, 0.2, z)) * F.beard * (0.7 + 0.5 * noise(x * 11, y * 11, z * 11)); c = mix3(c, [0.38, 0.35, 0.34], clamp(b) * 0.38); }
    // 嘴唇
    const my = v - lipY(ax), up = 0.92 * F.lip * (1 - (mx / 2.5) ** 2 * 0.75) * (1 - 0.16 * gau(mx, 0.4)) , lo = 1.02 * F.lip * Math.sqrt(clamp(1 - (mx / 2.42) ** 2)); const lm = front * ss(2.5, 2.25, mx) * (my > 0 ? ss(up + 0.07, up - 0.10, my) : ss(lo + 0.10, lo - 0.14, -my)); if (lm > 0) { const st = 1 + 0.06 * noise(x * 9, y * 1.2, 4); c = mix3(c, mul3(my > 0 ? mul3(lipC, 0.90) : lipC, st), lm * lerp(0.86, 0.52, F.male)); rough = lerp(rough, 0.36, lm * 0.8); } const ln = front * gau(my, 0.10) * ss(2.6, 2.2, mx); c = mix3(c, [0.23, 0.09, 0.08], ln * 0.72);
    // 眉毛
    const bx = ax - EX, bt = (bx + 1.75) / 3.9, by = v - (13.35 + F.browT * (bt - 0.3) + 0.42 * Math.sin(clamp(bt) * 2.3) - 0.25 * ss(0.65, 1, bt) - 0.3 * k); if (bt > -0.05 && bt < 1.05 && front > 0.1) { const th = 0.36 * F.brow * (1 - 0.6 * ss(0.55, 1.02, bt)) * ss(-0.06, 0.10, bt), st = noise((bx * 1.0 - by * 1.6) * 7 + sd, by * 2.4, 2), m = ss(th + 0.13, th - 0.13, Math.abs(by) + 0.10 * st) * (0.62 + 0.38 * ss(-0.4, 0.35, st)) * ss(1.05, 0.95, bt); c = mix3(c, mul3(hc, F.age > 0.8 ? 1.4 : 1.0), clamp(m) * (0.60 + 0.24 * F.male)); }
    // 眼皮褶線與眼線陰影（眼珠和睫毛由遊戲即時畫，才能眨眼、看人）
    if (z > 5 && Math.abs(e) < 2.2 && Math.abs(ey) < 1.8) { const fy = ey - (lidU(e) + 0.34); tint(gau(fy, 0.08) * ss(1.65, 1.0, Math.abs(e)) * 0.55 * F.lid, [0.68, 0.52, 0.48]); const o = open(e, ey); tint(ss(0.3, 0, o) * 0.35, [0.80, 0.62, 0.58]); }
    return [c[0], c[1], c[2], rough];
  }
  // 眼睛在貼圖裡的位置：遊戲用它畫眼珠
  const eyeUV = () => { const u0 = uOf(Math.atan2((EX - ew) * Wd(Yi(EY)), 7.75 - AX)), u1 = uOf(Math.atan2((EX + ew) * Wd(Yi(EY)), 7.35 - AX)); return { u: (u0 + u1) / 2 - 0.5, su: 2 * ew / (u1 - u0), v: vT(Yi(EY)), sv: (Y(Yi(EY) + 0.5) - Y(Yi(EY) - 0.5)) / (vT(Yi(EY) + 0.5) - vT(Yi(EY) - 0.5)), ew, eU, eL, tilt: F.tilt, lipV: vT(Yi(4.62)), lipS: 2.3 * F.mouthW * Wd(Yi(4.6)), browV: vT(Yi(13.4)), kid: k }; };
  return { F, skin, color, skull, Wd, Y, Yi, eyeUV };
}
// ---------------- 頭髮 ----------------
export const HC = [0, 12, -1.0]; // 頭髮展開：上半球用仰角、下面用高度
export const hairS = (x, y, z) => { const r = Math.hypot(x, z - HC[2]); return y > HC[1] ? HC[1] + Math.atan2(y - HC[1], r) * 9.6 : y; };
export function makeHair(head, S) {
  S = { T: 1.6, side: 1.0, part: 1.6, len: null, bang: null, color: '#1c1512', perm: 0, seed: 1, ear: 1, ...S }; const base = hex(S.color), sd = S.seed * 7.3, k = head.F.kid, Yi = head.Yi;
  // 髮際線：正中、太陽穴、鬢角、耳上、後頸
  const HLm = pl([[0, 17.9], [0.55, 17.5], [0.9, 16.2], [1.12, 13.6], [1.24, 9.8], [1.50, 9.4], [1.60, 12.6], [1.95, 12.4], [2.12, 8.0], [2.5, 4.2], [3.15, 3.2]]), HLf = pl([[0, 17.7], [0.55, 17.2], [0.9, 15.9], [1.12, 13.8], [1.3, 11.0], [1.50, 10.6], [1.60, 12.6], [1.95, 12.2], [2.12, 7.5], [2.5, 3.8], [3.15, 2.6]]);
  const HL = head.F.male ? HLm : HLf, long = S.len != null;
  const strand = (x, y, z) => { const px = x - S.part * 0.4, a = Math.atan2(px, z + 4.2); return a + 0.012 * (y - 15) * Math.sin(a * 1.5 + 0.6) + (S.swirl || 0) * Math.exp(-(Math.hypot(px, z + 4.2) ** 2) / 60); };
  const groove = (a, y, fine) => { const c = noise(a * 5.2 + sd, y * 0.10, 1), m = noise(a * 13 + sd, y * 0.13 + c, 5); let h = 0.34 * c + (S.lock || 0.24) * (1 - Math.abs(m) * 2.2); if (fine) h += 0.05 * noise(a * 46, y * 0.16, 7) + 0.025 * noise(a * 95, y * 0.2, 3); return h; };
  const rec = (S.recede || 0);
  function edge(x, y, z, fine) { // 正值在頭髮裡
    const a = Math.atan2(x, z - AX), aa = Math.abs(a), r = Math.hypot(x, z - AX), v = head.Y(y), st = strand(x, y, z), jag = 0.75 * noise(st * 8 + sd, 0, 4) + 0.55 * noise(st * 21 + sd, 0, 8) + (fine ? 0.30 * noise(st * 60 + sd, 0, 2) : 0);
    if (!long) { let h = HL(aa) + rec * gau(aa - 0.62, 0.3) * 1.6; if (S.bang != null) { const q = x - S.part, b = S.bang + (S.bangCurve || 0) * q * q * 0.05 + jag * 1.3; h = lerp(b, h, ss(0.70, 1.05, aa)); } return (v - h) * 0.85 + jag * 0.35; }
    const a0 = lerp(S.open || 0.92, 0.80, ss(8, 0, y)) + jag * 0.05, side = (aa - a0) * r; let top; if (S.bang != null) top = v - (S.bang + jag * 1.5 + 1.2 * ss(0.55, 0.9, aa) * -1); else { const q = Math.abs(x - S.part); top = v - (17.9 - 0.10 * q * q + jag * 0.4); } return smax(side, top, 1.0); }
  function d(x, y, z, fine) {
    const r2 = Math.hypot(x, y - 12, z + 1); if (r2 > 32) return r2 - 30; const st = strand(x, y, z), g = groove(st, y, fine), e = edge(x, y, z, fine); const top = ss(14, 20, y); let T = lerp(S.side, S.T, top) + (S.vol || 0) * gau(z - 6, 5) * top; if (S.perm) { const n = noise(x * 0.85 + sd, y * 0.85, z * 0.85), m = noise(x * 1.9 + sd, y * 1.9, z * 1.9); T += 0.75 * S.perm * (Math.abs(n) * 2 - 0.5) + 0.35 * S.perm * m; }
    const th = 0.16 + (T + g * lerp(0.7, 1.15, clamp(T / 2))) * ss(-0.1, long ? 1.5 : 2.4, e); let q = head.skull(x, y, z) - th;
    if (long) { const L = S.len, t = clamp((13 - y) / (13 - L)), c = (S.flare || 0); const rx = lerp(8.6, 8.4 + c, t) + 0.5 * S.side, rz = lerp(9.6, 7.6 + c * 0.5, t) + 0.4 * S.side, cz = lerp(-1.3, L < -4 ? -4.0 : -2.2, t); let q2 = ell(x, 0, z - cz, rx + g * 0.8, 1e3, rz + g * 0.8); const tip = noise(st * 11 + sd, 3, 3) * 0.9 + noise(st * 27, 3, 3) * 0.6; q2 = smax(q2, y - 13.5, 2.5); q2 = smax(q2, L + tip - y, 0.7); q = smin(q, q2, 2.2); }
    q = smax(q, -e, 0.5);
    if (S.tail) { const t = clamp((15.2 - y) / (15.2 - S.tail)), cz = -10.8 - 3.0 * Math.sin(t * 1.9), cx = 0.7 * Math.sin(t * 2), a = Math.atan2(x - cx, z - cz), gg = 0.35 * noise(a * 2.4 + sd, y * 0.12) + (fine ? 0.10 * noise(a * 13, y * 0.15) : 0); let tq = Math.hypot(x - cx, (z - cz) * 1.15) - (0.8 + 1.7 * Math.sin(clamp(t * 1.05 + 0.12) * 2.75) + gg); tq = smax(tq, y - 16.2, 0.6); tq = smax(tq, S.tail + gg * 2 - y, 0.5); q = smin(q, tq, 0.7); q = smin(q, Math.hypot(Math.hypot(x, y - 15.2) - 1.1, z + 10.3) - 0.42, 0.25); }
    if (S.bun) { const by = 17.2, a = Math.atan2(x, y - by), gg = 0.22 * noise(a * 4 + z * 0.6, z * 0.5 + sd) + (fine ? 0.08 * noise(a * 14 + z * 2, z) : 0); q = smin(q, ell(x, y - by, z + 10.0, 3.0 + gg, 2.9 + gg, 2.5 + gg), 0.5); }
    return q * 0.85; }
  const color = (x, y, z) => { const st = strand(x, y, z), g = noise(st * 46, y * 0.16, 7) * 0.5 + noise(st * 15 + sd, y * 0.13, 5) * 0.5, tipL = long ? ss(6, S.len, y) * (S.fade || 0) : 0; let c = mul3(base, 1 + 0.30 * g + 0.10 * noise(st * 120, y * 0.3, 2)); if (S.grey) { const w = ss(0.55 - S.grey, 0.75 - S.grey * 0.6, noise(st * 38, y * 0.1, 11) * 0.5 + 0.5); c = mix3(c, [0.62, 0.60, 0.58], w * 0.85); } c = mix3(c, mul3(base, 1.6), tipL); return [c[0], c[1], c[2], 0.50 + 0.10 * g]; };
  return { S, d, color, edge, strand };
}
