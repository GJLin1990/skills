// 賽道與海域：以澎湖內海為藍本。島嶼是距離場，賽道會自動在島上切出航道。
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';

export const WORLD_SIZE = 1040; // 公尺
export const HALF = WORLD_SIZE / 2;
export const FIELD_N = 416; // 2.5 m 一格

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const simplex = new SimplexNoise({ random: mulberry(77) });
export const noise2 = (x, y) => simplex.noise(x, y);

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

/* ------------------------------------------------------------------ 賽道 */

//  x, z, 半寬（陸地賽道再加高度）
export const SEA_CONTROL = [
  [-100, 250, 17],
  [10, 252, 17],
  [122, 243, 16],
  [212, 201, 15],
  [246, 118, 13],
  [226, 25, 12],
  [252, -72, 13],
  [240, -178, 17],
  [160, -248, 19],
  [52, -228, 19],
  [-58, -262, 18],
  [-178, -250, 16],
  [-264, -200, 16],
  [-280, -116, 15],
  [-212, -48, 15],
  [-172, 30, 15],
  [-206, 104, 15],
  [-284, 134, 14],
  [-318, 196, 12.5],
  [-276, 248, 14],
  [-190, 256, 16],
];

function catmull(p0, p1, p2, p3, t, out) {
  const t2 = t * t;
  const t3 = t2 * t;
  for (let i = 0; i < 4; i++) {
    const [a, b, c, d] = [p0[i] ?? 0, p1[i] ?? 0, p2[i] ?? 0, p3[i] ?? 0];
    out[i] = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
  }
  return out;
}

/** 雲霄飛車的起伏：每一點都是坡頂或谷底，中間用餘弦接起來，坡度才會順 */
const hill = (keys, u) => {
  for (let i = 1; i < keys.length; i++) {
    const [a, y0] = keys[i - 1];
    const [b, y1] = keys[i];
    if (u >= a && u < b) return y0 + (y1 - y0) * (0.5 - 0.5 * Math.cos((Math.PI * (u - a)) / (b - a)));
  }
  return 0;
};

export class Track {
  /** hills：在原本的高度上再疊的起伏 [賽道比例, 加高幾公尺]；banked：這一段彎道傾得更斜 */
  constructor(CONTROL = SEA_CONTROL, bankK = 0, { hills = [], banked = null, narrow = [], helix = null, cliff = null, lake = null } = {}) {
    const dense = [];
    const n = CONTROL.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 60; j++) {
        dense.push(
          catmull(CONTROL[(i + n - 1) % n], CONTROL[i], CONTROL[(i + 1) % n], CONTROL[(i + 2) % n], j / 60, [0, 0, 0, 0]),
        );
      }
    }
    let len = 0;
    const cum = [0];
    for (let i = 0; i < dense.length; i++) {
      const a = dense[i];
      const b = dense[(i + 1) % dense.length];
      len += Math.hypot(b[0] - a[0], b[1] - a[1]);
      cum.push(len);
    }
    this.length = len;
    this.count = Math.round(len / 3);
    this.step = len / this.count;
    const c = this.count;
    this.x = new Float32Array(c);
    this.z = new Float32Array(c);
    this.tx = new Float32Array(c);
    this.tz = new Float32Array(c);
    this.w = new Float32Array(c);
    this.y = new Float32Array(c); // 路面中線高度
    this.bank = new Float32Array(c); // 路面傾斜：高度 = y − bank·off，右彎為正
    this.k = new Float32Array(c); // 有號曲率，正值＝向右彎
    this.line = new Float32Array(c); // 賽車線的橫向偏移（正＝右側）
    let j = 0;
    for (let i = 0; i < c; i++) {
      const s = i * this.step;
      while (cum[j + 1] < s) j++;
      const u = (s - cum[j]) / (cum[j + 1] - cum[j]);
      const a = dense[j];
      const b = dense[(j + 1) % dense.length];
      this.x[i] = lerp(a[0], b[0], u);
      this.z[i] = lerp(a[1], b[1], u);
      this.w[i] = lerp(a[2], b[2], u);
      for (const [at, w, l] of narrow) this.w[i] = lerp(this.w[i], w, smooth(l, l * 0.15, Math.abs(i / c - at)));
      this.y[i] = lerp(a[3], b[3], u) + hill(hills, i / c);
    }
    for (let i = 0; i < c; i++) {
      const a = (i + c - 1) % c;
      const b = (i + 1) % c;
      const dx = this.x[b] - this.x[a];
      const dz = this.z[b] - this.z[a];
      const l = Math.hypot(dx, dz);
      this.tx[i] = dx / l;
      this.tz[i] = dz / l;
    }
    for (let i = 0; i < c; i++) {
      const a = (i + c - 3) % c;
      const b = (i + 3) % c;
      const ya = Math.atan2(this.tx[a], this.tz[a]);
      const yb = Math.atan2(this.tx[b], this.tz[b]);
      this.k[i] = -wrapAngle(yb - ya) / (6 * this.step);
    }
    if (bankK) {
      const raw = Float32Array.from(this.k, (k, i) => {
        const z = banked ? smooth(banked.from, banked.from + 0.02, i / c) * smooth(banked.to, banked.to - 0.02, i / c) : 0;
        const m = lerp(0.13, banked?.max ?? 0, z);
        const flat = lake ? 1 - smooth(lake.u[0] - 0.006, lake.u[0], i / c) * smooth(lake.u[1] + 0.004, lake.u[1] - 0.004, i / c) : 1; // 結冰的湖面是平的
        return clamp(k * lerp(bankK, banked?.k ?? 0, z), -m, m) * flat;
      });
      const R = 6;
      for (let i = 0; i < c; i++) {
        let s = 0;
        for (let d = -R; d <= R; d++) s += raw[(i + d + c) % c] * (R + 1 - Math.abs(d));
        this.bank[i] = s / (R + 1) ** 2;
      }
    }
    // 斷崖：路在兩個取樣點的正中間斷掉，兩邊各自平順，中間沒有斜坡
    this.brk = cliff === null ? -1 : Math.ceil(cliff * c) - 1;
    this.cliff = cliff === null ? null : (this.brk + 0.5) * this.step;
    // 螺旋坡傾得很斜，電腦也敢開快一點
    this.lean = Float32Array.from(this.k, (_, i) => (helix ? 0.62 * smooth(helix.from - 0.012, helix.from, i / c) * smooth(helix.to + 0.004, helix.to - 0.01, i / c) : 0));
    this.#racingLine(bankK ? 3.1 : 5.5);
  }

  // 反覆拉直折線（限制在航道內），得到較大半徑的走法
  #racingLine(edge) {
    const c = this.count;
    const px = Float32Array.from(this.x);
    const pz = Float32Array.from(this.z);
    for (let it = 0; it < 900; it++) {
      for (let i = 0; i < c; i++) {
        const a = (i + c - 2) % c;
        const b = (i + 2) % c;
        const mx = (px[a] + px[b]) / 2;
        const mz = (pz[a] + pz[b]) / 2;
        const rx = -this.tz[i];
        const rz = this.tx[i];
        const lim = this.w[i] - edge;
        const o = clamp((mx - this.x[i]) * rx + (mz - this.z[i]) * rz, -lim, lim);
        this.line[i] = lerp(this.line[i], o, 0.5);
        px[i] = this.x[i] + rx * this.line[i];
        pz[i] = this.z[i] + rz * this.line[i];
      }
    }
    // 賽車線自身的曲率（AI 用來決定入彎速度與轉向量）
    this.lk = new Float32Array(c);
    const yaw = (i) => {
      const a = this.idx(i - 1);
      const b = this.idx(i + 1);
      return Math.atan2(px[b] - px[a], pz[b] - pz[a]);
    };
    for (let i = 0; i < c; i++) this.lk[i] = -wrapAngle(yaw(i + 3) - yaw(i - 3)) / (6 * this.step);
  }

  idx(i) {
    const c = this.count;
    return ((i % c) + c) % c;
  }

  /** 斷崖那一格的高度：前半是上面的路，後半是下面的路 */
  split(i, j, u) {
    return u < 0.5 ? this.y[i] + (this.y[i] - this.y[i - 1]) * u : this.y[j] - (this.y[j + 1] - this.y[j]) * (1 - u);
  }

  /** 沿賽道距離 s、右偏 off 的位置 */
  at(s, off = 0, out = {}) {
    const c = this.count;
    const f = (((s / this.step) % c) + c) % c;
    const i = Math.floor(f) % c;
    const j = (i + 1) % c;
    const u = f - Math.floor(f);
    let tx = lerp(this.tx[i], this.tx[j], u);
    let tz = lerp(this.tz[i], this.tz[j], u);
    const l = Math.hypot(tx, tz);
    tx /= l;
    tz /= l;
    out.x = lerp(this.x[i], this.x[j], u) - tz * off;
    out.z = lerp(this.z[i], this.z[j], u) + tx * off;
    out.tx = tx;
    out.tz = tz;
    out.yaw = Math.atan2(tx, tz);
    out.w = lerp(this.w[i], this.w[j], u);
    out.k = lerp(this.k[i], this.k[j], u);
    out.line = lerp(this.line[i], this.line[j], u);
    out.y = (i === this.brk ? this.split(i, j, u) : lerp(this.y[i], this.y[j], u)) - lerp(this.bank[i], this.bank[j], u) * off;
    return out;
  }

  /** 最近點；給 hint 時只搜尋前後 range 公尺，避免跳到隔壁航道 */
  nearest(x, z, hint = -1, range = 70, out = {}) {
    const c = this.count;
    let best = 1e18;
    let bi = 0;
    if (hint >= 0) {
      const h = Math.round(hint / this.step);
      const r = Math.ceil(range / this.step);
      for (let d = -r; d <= r; d++) {
        const i = this.idx(h + d);
        const q = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
        if (q < best) {
          best = q;
          bi = i;
        }
      }
    } else {
      for (let i = 0; i < c; i++) {
        const q = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
        if (q < best) {
          best = q;
          bi = i;
        }
      }
    }
    const dx = x - this.x[bi];
    const dz = z - this.z[bi];
    const along = clamp(dx * this.tx[bi] + dz * this.tz[bi], -this.step, this.step);
    out.i = bi;
    out.s = (bi * this.step + along + this.length) % this.length;
    out.off = -dx * this.tz[bi] + dz * this.tx[bi];
    out.dist = Math.sqrt(best);
    out.w = this.w[bi];
    return out;
  }
}

/* ------------------------------------------------------------------ 島嶼 */

// basalt：柱狀玄武岩崖；cut：航道切過時的淨空加寬
export const ISLANDS = [
  { name: 'canyon', x: 240, z: 22, rx: 78, rz: 104, top: 15, edge: 5, basalt: true, wob: 9 },
  { name: 'central', x: 4, z: -8, rx: 126, rz: 118, top: 7.5, edge: 26, wob: 14 },
  { name: 'cape', x: 196, z: 296, rx: 50, rz: 40, top: 11, edge: 6, basalt: true, wob: 6 },
  { name: 'harbour', x: -70, z: 420, rx: 330, rz: 128, top: 5.5, edge: 16, wob: 5 },
  { name: 'north', x: -128, z: -372, rx: 74, rz: 48, top: 10, edge: 6, basalt: true, wob: 8 },
  { name: 'whale', x: -326, z: 184, rx: 58, rz: 40, top: 19, edge: 5, basalt: true, wob: 5 },
  { name: 'westbar', x: -372, z: 20, rx: 46, rz: 70, top: 4, edge: 22, wob: 8 },
  { name: 'jibei', x: 104, z: -176, rx: 62, rz: 15, top: 2.6, edge: 10, wob: 5 },
  { name: 'chipei2', x: -196, z: -142, rx: 24, rz: 34, top: 3.4, edge: 12, wob: 6 },
  { name: 'far1', x: 408, z: -330, rx: 74, rz: 52, top: 18, edge: 9, wob: 10 },
  { name: 'far2', x: -430, z: -300, rx: 62, rz: 46, top: 14, edge: 8, wob: 9 },
  { name: 'far3', x: 96, z: -448, rx: 92, rz: 34, top: 12, edge: 8, wob: 9 },
  { name: 'far4', x: 440, z: 190, rx: 44, rz: 70, top: 13, edge: 8, wob: 8 },
];

function islandSD(isl, x, z) {
  const dx = (x - isl.x) / isl.rx;
  const dz = (z - isl.z) / isl.rz;
  const l = Math.hypot(dx, dz);
  const m = Math.min(isl.rx, isl.rz);
  return (l - 1) * m + noise2(x * 0.021 + isl.x, z * 0.021) * isl.wob + noise2(x * 0.07, z * 0.07 + isl.z) * isl.wob * 0.25;
}

/** 島（扣掉航道）的距離場。負值在陸地上。 */
export function landAt(x, z, dTrack, half, out) {
  let best = 1e9;
  let isl = null;
  const gap = half + 6 - dTrack + noise2(x * 0.05, z * 0.05 + 9) * 1.6;
  for (const i of ISLANDS) {
    if (Math.abs(x - i.x) > i.rx + 90 || Math.abs(z - i.z) > i.rz + 90) continue;
    const d = Math.max(islandSD(i, x, z), i.basalt ? gap : gap + 7);
    if (d < best) {
      best = d;
      isl = i;
    }
  }
  out.d = best;
  out.isl = isl;
  return out;
}

export function heightFromLand(l, x, z) {
  const d = l.d;
  if (!l.isl) return -15;
  if (d > 0) {
    const slope = l.isl.basalt ? 0.42 : 0.16;
    const start = l.isl.basalt ? -2.6 : -0.7;
    return Math.max(-15, start - d * slope);
  }
  const i = l.isl;
  const t = smooth(0, i.edge, -d);
  const plateau = i.top + noise2(x * 0.018 + 4, z * 0.018) * i.top * 0.16 + noise2(x * 0.06, z * 0.06) * 0.35;
  return lerp(i.basalt ? -2.6 : -0.7, plateau, i.basalt ? t : Math.pow(t, 0.8));
}

/* ----------------------------------------------------------- 烘焙的場資料 */

export class SeaMap {
  constructor(track) {
    this.track = track;
    const n = FIELD_N;
    this.n = n;
    this.height = new Float32Array(n * n); // 地形高
    this.amp = new Float32Array(n * n); // 浪高倍率
    this.shore = new Float32Array(n * n); // 離岸距離
    this.isl = new Int8Array(n * n);
    const cell = WORLD_SIZE / (n - 1);
    this.cell = cell;
    const l = {};
    const nb = {};
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -HALF + i * cell;
        const z = -HALF + j * cell;
        track.nearest(x, z, -1, 0, nb);
        landAt(x, z, nb.dist, nb.w, l);
        const id = j * n + i;
        this.height[id] = heightFromLand(l, x, z);
        this.shore[id] = Math.min(l.d, 80);
        this.isl[id] = l.isl ? ISLANDS.indexOf(l.isl) : -1;
        this.amp[id] = this.#ampRaw(x, z, l.d);
      }
    }
    this.#lowerWeir();
  }

  #ampRaw(x, z, d) {
    // 北邊是外海，南邊港內平靜；石滬潟湖幾乎無浪
    const open = lerp(0.62, 1.2, smooth(150, -210, z));
    const lagoon = 1 - 0.72 * smooth(105, 40, Math.hypot(x + 248, z - 28));
    const edge = smooth(HALF, HALF - 90, Math.max(Math.abs(x), Math.abs(z)));
    return open * lagoon * lerp(0.3, 1, smooth(-2, 46, d)) * lerp(0.5, 1, edge);
  }

  #lowerWeir() {
    // 石滬一帶是淺沙底，水色會變成薄荷綠
    const n = this.n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -HALF + i * this.cell;
        const z = -HALF + j * this.cell;
        const r = Math.hypot(x + 252, z - 30);
        const lift = smooth(92, 38, r);
        const id = j * n + i;
        if (this.height[id] < -1.7) this.height[id] = lerp(this.height[id], -1.7, lift);
      }
    }
  }

  sample(arr, x, z) {
    const n = this.n;
    const fx = clamp((x + HALF) / this.cell, 0, n - 1.001);
    const fz = clamp((z + HALF) / this.cell, 0, n - 1.001);
    const i = fx | 0;
    const j = fz | 0;
    const u = fx - i;
    const v = fz - j;
    const a = j * n + i;
    return (
      (arr[a] * (1 - u) + arr[a + 1] * u) * (1 - v) + (arr[a + n] * (1 - u) + arr[a + n + 1] * u) * v
    );
  }

  ampAt = (x, z) => this.sample(this.amp, x, z);
  heightAt = (x, z) => this.sample(this.height, x, z);
  shoreAt = (x, z) => this.sample(this.shore, x, z);
}

/* ------------------------------------------------------------- 場景佈置表 */

/** 柱狀玄武岩：六角格沿崖邊排列，回傳 [x, z, 半徑, 底, 頂, 亂數] */
export function basaltColumns(track) {
  const cols = [];
  const rnd = mulberry(4);
  const nb = {};
  const l = {};
  for (const isl of ISLANDS) {
    if (!isl.basalt) continue;
    const R = 1.75;
    const px = R * Math.sqrt(3);
    const pz = R * 1.5;
    const x0 = isl.x - isl.rx - 22;
    const x1 = isl.x + isl.rx + 22;
    const z0 = isl.z - isl.rz - 22;
    const z1 = isl.z + isl.rz + 22;
    let row = 0;
    for (let z = z0; z < z1; z += pz, row++) {
      for (let x = x0 + (row % 2 ? px / 2 : 0); x < x1; x += px) {
        const r = rnd();
        track.nearest(x, z, -1, 0, nb);
        if (nb.dist > 115) continue;
        landAt(x, z, nb.dist, nb.w, l);
        if (l.isl !== isl || l.d > 0.6 || l.d < -7.5) continue;
        const t = smooth(0.6, -5.2, l.d);
        const step = noise2(x * 0.11, z * 0.11) * 0.16 + (r - 0.5) * 0.2;
        const top = lerp(0.6, isl.top + noise2(x * 0.018 + 4, z * 0.018) * isl.top * 0.16 + 0.7, clamp(t + step, 0, 1.05));
        if (top < 0.35) continue;
        cols.push([x, z, R * 0.985, -7, top, r]);
      }
    }
  }
  return cols;
}

export const WHALE = { s: 0, x: 0, z: 0, yaw: 0 };

/** 鯨魚洞：柱頂連成一片、柱底沿拱形挖空，賽道從底下穿過 */
export function whaleArch(track) {
  const isl = ISLANDS.find((i) => i.name === 'whale');
  // 找出賽道最靠近島心的一點
  const nb = track.nearest(isl.x + 24, isl.z, -1, 0, {});
  const c = track.at(nb.s);
  Object.assign(WHALE, { s: nb.s, x: c.x, z: c.z, yaw: c.yaw });
  const cols = [];
  const rnd = mulberry(9);
  const R = 1.75;
  const px = R * Math.sqrt(3);
  const pz = R * 1.5;
  const span = c.w + 5;
  let row = 0;
  for (let v = -13; v <= 13; v += pz, row++) {
    for (let u = -span; u <= span; u += px) {
      const uu = u + (row % 2 ? px / 2 : 0);
      const e = Math.abs(uu) / span;
      if (e > 1) continue;
      const depth = Math.abs(v) / 13;
      const rag = rnd();
      if (depth > 0.8 && rag < 0.35) continue;
      const bottom = 11.5 * Math.sqrt(Math.max(0, 1 - Math.pow(e, 2.4))) + (rag - 0.5) * 1.5 + depth * 1.2;
      const top = 20.5 + noise2(uu * 0.09, v * 0.09) * 1.5 - depth * depth * 3 + (rag - 0.5) * 0.9;
      // 右手方向 = (-tz, tx)
      const x = c.x - c.tz * uu + c.tx * v;
      const z = c.z + c.tx * uu + c.tz * v;
      cols.push([x, z, R * 0.985, Math.max(-7, e > 0.93 ? -7 : bottom), top, rag]);
    }
  }
  return cols;
}

/** 雙心石滬的石牆折線（兩顆相連的心） */
export function weirWalls() {
  const cx = -254;
  const cz = 26;
  const pts = [];
  const heart = (ox, oz, s, rot, open) => {
    const list = [];
    for (let i = 0; i <= 40; i++) {
      const t = lerp(open, Math.PI * 2 - open, i / 40);
      const hx = 16 * Math.sin(t) ** 3;
      const hz = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      const c = Math.cos(rot);
      const sn = Math.sin(rot);
      list.push([cx + ox + (hx * c - hz * sn) * s, cz + oz + (hx * sn + hz * c) * s]);
    }
    return list;
  };
  pts.push(heart(-9, -15, 1.12, -0.35, 0.02));
  pts.push(heart(14, 14, 1.34, -0.35, 0.02));
  return pts;
}

export const BRIDGE = { x0: -104, z0: -88, x1: -120, z1: -346, deck: 13.5 };

export function bridgePiers(track) {
  const { x0, z0, x1, z1 } = BRIDGE;
  const len = Math.hypot(x1 - x0, z1 - z0);
  const piers = [];
  const nb = {};
  for (let d = 12; d < len - 4; d += 24) {
    const u = d / len;
    const x = lerp(x0, x1, u);
    const z = lerp(z0, z1, u);
    track.nearest(x, z, -1, 0, nb);
    // 主航道淨空（中央跨）
    if (nb.dist < nb.w + 5.5) continue;
    piers.push([x, z]);
  }
  return piers;
}

/** 漁港碼頭（觀眾席），也是碰撞體 */
export const QUAY = { x0: -158, x1: 74, z0: 281, z1: 300, top: 1.7 };

// 跳台：s 用賽道比例表示，建構時轉成座標
/** 巨浪：一道道立在航道上的陡浪。l 迎面坡長、f 浪尖後落下的距離、h 高 */
export const SWELLS = [
  { at: 0.36, l: 34, f: 11, h: 5.2 },
  { at: 0.572, l: 36, f: 11, h: 5.8 },
  { at: 0.952, l: 38, f: 12, h: 6.4 },
];

export const RAMPS = [
  { at: 0.092, off: -5, w: 7, l: 11, h: 2.3 },
  { at: 0.405, off: 7, w: 8, l: 12, h: 2.7 },
  { at: 0.475, off: -6, w: 8, l: 12, h: 2.7 },
];

export const LANDMARKS = [
  { name: '漁港直線', x: -40, z: 250, r: 90 },
  { name: '漁翁島燈塔', x: 190, z: 222, r: 55 },
  { name: '玄武岩峽谷', x: 238, z: 70, r: 60 },
  { name: '吼門外海', x: 150, z: -258, r: 80 },
  { name: '吉貝沙尾', x: 40, z: -226, r: 42 },
  { name: '吼門巨浪', x: 238, z: -178, r: 34 },
  { name: '跨海大橋', x: -112, z: -262, r: 48 },
  { name: '姑婆嶼巨浪', x: -160, z: -254, r: 34 },
  { name: '回港大浪', x: -205, z: 256, r: 30 },
  { name: '雙心石滬', x: -200, z: 10, r: 60 },
  { name: '鯨魚洞', x: -310, z: 150, r: 48 },
];
