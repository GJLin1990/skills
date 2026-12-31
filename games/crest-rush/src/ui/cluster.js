// 儀表繪製。paintDash 給第一人稱的車上螢幕，paintGauge 給第三人稱畫面右下角。
// 不會變的部分先畫成底圖，每次更新只補上會動的東西。
import { fmt } from '../store.js';

export const DASH_W = 1024;
export const DASH_H = 290;
export const GAUGE_W = 600;
export const GAUGE_H = 420;

const CYAN = '#29d9ff';
const HOT = '#ff3a24';
const AMBER = '#ffbe2e';
const DIM = '#8796a2';
const DRIFT = ['#29d9ff', '#ffbe2e', '#ff4f9a'];
const num = (px, w = 800) => `italic ${w} ${px}px "CR Num","Barlow Condensed","Arial Narrow",sans-serif`;
const zh = (px, w = 900) => `${w} ${px}px "CR Display","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`;
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const quad = (g, a, b, c, d) => {
  g.beginPath();
  g.moveTo(a[0], a[1]);
  g.lineTo(b[0], b[1]);
  g.lineTo(c[0], c[1]);
  g.lineTo(d[0], d[1]);
  g.fill();
};
const text = (g, s, x, y, font, col, align = 'left') => {
  g.font = font;
  g.fillStyle = col;
  g.textAlign = align;
  g.fillText(s, x, y);
};
/** 開機掃描：指針衝到底再回來 */
const sweep = (t) => (t < 0.45 ? 0 : t < 1.0 ? (t - 0.45) / 0.55 : t < 1.6 ? 1 - (t - 1.0) / 0.6 : 0);

/* ------------------------------------------------ 轉速帶：從左下甩上來再往右拉開 */
const SEG = 64;
const TACH = (() => {
  const P = [];
  const B = (a, b, c, d, t) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
  for (let i = 0; i <= 60; i++) P.push([B(34, 44, 78, 216, i / 60), B(270, 130, 40, 30, i / 60)]);
  for (let i = 1; i <= 40; i++) P.push([216 + (782 * i) / 40, 30 - (12 * i) / 40]);
  const L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (u) => {
    const s = Math.min(1, Math.max(0, u)) * L.at(-1);
    let i = 1;
    while (i < L.length - 1 && L[i] < s) i++;
    const k = (s - L[i - 1]) / (L[i] - L[i - 1]);
    const dx = P[i][0] - P[i - 1][0];
    const dy = P[i][1] - P[i - 1][1];
    const l = Math.hypot(dx, dy);
    return [P[i - 1][0] + dx * k, P[i - 1][1] + dy * k, dx / l, dy / l];
  };
  const segs = [];
  for (let i = 0; i < SEG; i++) {
    const a = at(i / SEG + 0.002);
    const b = at((i + 1) / SEG - 0.0035);
    const h = 20 + 30 * Math.min(1, (i / SEG) * 1.6);
    const sk = 0.34 * h; // 往前傾
    const e = (p, s) => [p[0] - p[3] * s + (s ? p[2] * -sk * 0.9 : 0), p[1] + p[2] * s + (s ? p[3] * -sk * 0.9 : 0)];
    segs.push([e(a, 0), e(b, 0), e(b, h), e(a, h)]);
  }
  return { at, segs };
})();
const tachColor = (f, accent) => (f > 0.9 ? HOT : f > 0.76 ? AMBER : accent);

function dashBase(ch) {
  const c = canvas(DASH_W, DASH_H);
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, DASH_H);
  bg.addColorStop(0, '#0a1016');
  bg.addColorStop(1, '#030507');
  g.fillStyle = bg;
  g.fillRect(0, 0, DASH_W, DASH_H);
  // 斜向碳紋
  g.strokeStyle = 'rgba(255,255,255,.028)';
  g.lineWidth = 5;
  for (let x = -400; x < 1100; x += 14) {
    g.beginPath();
    g.moveTo(x, DASH_H);
    g.lineTo(x + 230, 0);
    g.stroke();
  }
  const glow = g.createRadialGradient(560, 210, 20, 560, 210, 420);
  glow.addColorStop(0, `${ch.neon}26`);
  glow.addColorStop(1, `${ch.neon}00`);
  g.fillStyle = glow;
  g.fillRect(0, 0, DASH_W, DASH_H);
  TACH.segs.forEach((s, i) => {
    g.fillStyle = i / SEG > 0.9 ? 'rgba(255,58,36,.34)' : 'rgba(150,185,205,.17)';
    quad(g, ...s);
  });
  quad(g, [682, 96], [686, 96], [648, 268], [644, 268]);
  text(g, 'km/h', 566, 262, num(38, 700), '#b9c7d0');
  text(g, '氮氣', 694, 142, zh(48), '#eef4f7');
  text(g, '甩尾', 672, 242, zh(48), '#eef4f7');
  return c;
}

/** 車上螢幕 */
export function paintDash(g, S, ch) {
  const base = (paintDash.cache ??= new Map());
  if (!base.has(ch.id)) base.set(ch.id, dashBase(ch));
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.textBaseline = 'alphabetic';
  g.globalAlpha = 1;
  if (S.boot < 0.45) {
    // 開機畫面
    g.fillStyle = '#030507';
    g.fillRect(0, 0, DASH_W, DASH_H);
    g.globalAlpha = Math.min(1, S.boot / 0.16) * (S.boot > 0.36 ? (0.45 - S.boot) / 0.09 : 1);
    text(g, 'CREST RUSH', 512, 176, num(128), '#fff', 'center');
    g.fillStyle = ch.neon;
    quad(g, [276, 206], [276 + 470 * Math.min(1, S.boot / 0.3), 206], [270 + 470 * Math.min(1, S.boot / 0.3), 220], [270, 220]);
    g.globalAlpha = 1;
    return;
  }
  g.drawImage(base.get(ch.id), 0, 0);
  const sw = S.boot < 1.6 ? sweep(S.boot) : 0;
  const boost = S.nitroOn || S.mini > 0;
  const accent = S.nitroOn ? CYAN : S.mini > 0 ? AMBER : ch.neon;
  const rpm = Math.max(S.rpm, sw);
  if (boost) {
    const e = g.createRadialGradient(512, 145, 240, 512, 145, 620);
    e.addColorStop(0, 'rgba(0,0,0,0)');
    e.addColorStop(1, S.nitroOn ? 'rgba(41,217,255,.5)' : 'rgba(255,190,46,.4)');
    g.fillStyle = e;
    g.fillRect(0, 0, DASH_W, DASH_H);
  }
  // 轉速
  const lit = Math.round(rpm * SEG);
  const flash = rpm > 0.93 && Math.floor(S.t * 5) % 2 === 0;
  for (let i = 0; i < lit; i++) {
    g.fillStyle = flash ? '#fff' : tachColor(i / SEG, accent);
    quad(g, ...TACH.segs[i]);
  }
  const pk = TACH.segs[Math.min(SEG - 1, Math.round(S.peak * SEG))];
  if (S.peak > rpm + 0.015) {
    g.fillStyle = '#fff';
    quad(g, ...pk);
  }
  // 時速
  const sp = Math.round(sw ? sw * 199 : S.speed);
  text(g, String(sp), 552, 264, num(226), '#fff', 'right');
  // 左下：名次；計時賽換成與最佳圈的差距。剛過線先閃單圈時間
  if (S.lastLapT < 2.6 && S.lastLap) text(g, fmt(S.lastLap), 74, 262, num(64), AMBER);
  else if (S.field > 1) {
    text(g, 'P', 92, 262, num(70), accent);
    text(g, String(S.rank), 134, 262, num(132), '#fff');
  } else if (S.delta !== null) text(g, `${S.delta < 0 ? '−' : '+'}${Math.abs(S.delta).toFixed(2)}`, 84, 262, num(84), S.delta < 0 ? '#25e583' : '#ff6a55');
  // 氮氣
  const n = sw || S.nitro;
  for (let i = 0; i < 8; i++) {
    const x = 806 + i * 23;
    const on = i < Math.ceil(n * 8 - 0.02);
    g.fillStyle = on ? (S.nitroOn && Math.floor(S.t * 5) % 2 ? '#fff' : CYAN) : 'rgba(150,185,205,.17)';
    quad(g, [x, 98], [x + 18, 98], [x + 6, 150], [x - 12, 150]);
  }
  // 甩尾蓄力
  for (let i = 0; i < 3; i++) {
    const x = 786 + i * 61;
    const f = Math.min(1, Math.max(0, (sw ? sw * 3 : S.charge) - i));
    g.fillStyle = 'rgba(150,185,205,.17)';
    quad(g, [x, 198], [x + 54, 198], [x + 42, 250], [x - 12, 250]);
    if (f > 0) {
      g.fillStyle = f >= 1 ? DRIFT[i] : `${DRIFT[i]}88`;
      quad(g, [x, 198], [x + 54 * f, 198], [x - 12 + 54 * f, 250], [x - 12, 250]);
    }
  }
  if (S.wrong && Math.floor(S.t * 5) % 2) {
    g.fillStyle = HOT;
    g.fillRect(0, 70, DASH_W, 190);
    text(g, '方向反了', 512, 206, zh(120), '#fff', 'center');
  }
  // 螢幕玻璃的反光，跟著車身傾斜滑動
  const x = 540 + S.roll * 900;
  g.globalCompositeOperation = 'lighter';
  const s = g.createLinearGradient(x - 170, 0, x + 170, 90);
  s.addColorStop(0, 'rgba(180,220,255,0)');
  s.addColorStop(0.5, 'rgba(180,220,255,.075)');
  s.addColorStop(0.52, 'rgba(180,220,255,.03)');
  s.addColorStop(1, 'rgba(180,220,255,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, DASH_W, DASH_H);
  g.globalCompositeOperation = 'source-over';
}

/* ------------------------------------------------ 第三人稱：右下角圓弧錶 */
const CX = 344;
const CY = 230;
const A0 = Math.PI * 0.8;
const A1 = Math.PI * 2.12;
const ring = (g, r0, r1, a, b) => {
  g.beginPath();
  g.arc(CX, CY, r1, a, b);
  g.arc(CX, CY, r0, b, a, true);
  g.fill();
};

function gaugeBase() {
  const c = canvas(GAUGE_W, GAUGE_H);
  const g = c.getContext('2d');
  const d = g.createRadialGradient(CX, CY, 60, CX, CY, 214);
  d.addColorStop(0, 'rgba(4,8,11,.72)');
  d.addColorStop(0.86, 'rgba(4,8,11,.62)');
  d.addColorStop(1, 'rgba(4,8,11,0)');
  g.fillStyle = d;
  g.fillRect(0, 0, GAUGE_W, GAUGE_H);
  for (let i = 0; i < 48; i++) {
    const a = A0 + ((A1 - A0) * i) / 48;
    g.fillStyle = i / 48 > 0.9 ? 'rgba(255,58,36,.42)' : 'rgba(190,215,228,.24)';
    ring(g, 168, 192, a + 0.012, a + (A1 - A0) / 48 - 0.012);
  }
  g.fillStyle = 'rgba(190,215,228,.18)';
  ring(g, 142, 158, A0, A1);
  text(g, 'km/h', CX + 6, CY + 62, num(32, 700), '#b8c6cf', 'center');
  return c;
}

export function paintGauge(g, S, ch) {
  const base = (paintGauge.base ??= gaugeBase());
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, GAUGE_W, GAUGE_H);
  g.textBaseline = 'alphabetic';
  g.drawImage(base, 0, 0);
  const sw = S.boot < 1.6 ? sweep(S.boot) : 0;
  const rpm = Math.max(S.rpm, sw);
  const accent = S.nitroOn ? CYAN : S.mini > 0 ? AMBER : ch.neon;
  const lit = Math.round(rpm * 48);
  const flash = rpm > 0.93 && Math.floor(S.t * 5) % 2 === 0;
  for (let i = 0; i < lit; i++) {
    const a = A0 + ((A1 - A0) * i) / 48;
    g.fillStyle = flash ? '#fff' : tachColor(i / 48, accent);
    ring(g, 168, 192 + (i === lit - 1 ? 8 : 0), a + 0.012, a + (A1 - A0) / 48 - 0.012);
  }
  const n = sw || S.nitro;
  if (n > 0.005) {
    g.fillStyle = S.nitroOn && Math.floor(S.t * 5) % 2 ? '#fff' : CYAN;
    ring(g, 142, 158, A0, A0 + (A1 - A0) * n);
  }
  text(g, String(Math.round(sw ? sw * 199 : S.speed)), CX + 82, CY + 28, num(136), '#fff', 'right');
  for (let i = 0; i < 3; i++) {
    const x = CX - 72 + i * 54;
    const y = CY + 84;
    const f = Math.min(1, Math.max(0, (sw ? sw * 3 : S.charge) - i));
    g.fillStyle = 'rgba(190,215,228,.24)';
    quad(g, [x, y], [x + 44, y], [x + 36, y + 24], [x - 8, y + 24]);
    if (f > 0) {
      g.fillStyle = f >= 1 ? DRIFT[i] : `${DRIFT[i]}99`;
      quad(g, [x, y], [x + 44 * f, y], [x - 8 + 44 * f, y + 24], [x - 8, y + 24]);
    }
  }
  text(g, `氮氣 ${Math.round(n * 100)}`, CX + 6, CY + 146, zh(25), S.nitroOn ? CYAN : '#e6eef2', 'center');
}

/* ------------------------------------------------ 觸控：貼底的扁平儀表，不擋車 */
export const STRIP_W = 620;
export const STRIP_H = 150;
export function paintStrip(g, S, ch) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, STRIP_W, STRIP_H);
  g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(6,10,13,.78)';
  quad(g, [34, 4], [STRIP_W - 4, 4], [STRIP_W - 34, STRIP_H - 4], [4, STRIP_H - 4]);
  const sw = S.boot < 1.6 ? sweep(S.boot) : 0;
  const rpm = Math.max(S.rpm, sw);
  const accent = S.nitroOn ? CYAN : S.mini > 0 ? AMBER : ch.neon;
  g.fillStyle = accent;
  quad(g, [34, 4], [44, 4], [14, STRIP_H - 4], [4, STRIP_H - 4]);
  text(g, String(Math.round(sw ? sw * 199 : S.speed)), 212, 122, num(136), '#fff', 'right');
  text(g, 'km/h', 218, 122, num(32, 700), '#b8c6cf');
  const flash = rpm > 0.93 && Math.floor(S.t * 5) % 2 === 0;
  const n = sw || S.nitro;
  for (let i = 0; i < 28; i++) {
    const x = 236 + i * 12.6;
    const lit = i < rpm * 28;
    g.fillStyle = !lit ? 'rgba(190,215,228,.22)' : flash ? '#fff' : tachColor(i / 28, accent);
    quad(g, [x, 18], [x + 9, 18], [x + 1, 58], [x - 8, 58]);
  }
  for (let i = 0; i < 10; i++) {
    const x = 296 + i * 20.5;
    g.fillStyle = i < Math.ceil(n * 10 - 0.02) ? (S.nitroOn && Math.floor(S.t * 5) % 2 ? '#fff' : CYAN) : 'rgba(190,215,228,.22)';
    quad(g, [x, 74], [x + 16, 74], [x + 10, 104], [x - 6, 104]);
  }
  for (let i = 0; i < 3; i++) {
    const x = 510 + i * 27;
    const f = Math.min(1, Math.max(0, S.charge - i));
    g.fillStyle = f > 0 ? (f >= 1 ? DRIFT[i] : `${DRIFT[i]}88`) : 'rgba(190,215,228,.22)';
    quad(g, [x, 74], [x + 21, 74], [x + 15, 104], [x - 6, 104]);
  }
  text(g, '氮氣', 292, 135, zh(24), '#dfe8ed');
  text(g, `${Math.round(n * 100)}`, 350, 136, num(30), CYAN);
  text(g, '甩尾', 500, 135, zh(24), '#dfe8ed');
}
