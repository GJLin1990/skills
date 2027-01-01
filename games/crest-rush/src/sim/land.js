// 陸地：路面高度用算的（中線曲線＋彎道傾斜＋跳台），輪胎踩到哪裡就是哪裡，沒有牆角可以卡車。
// 介面和海浪一樣（surface / height），車輛物理兩邊共用。
import { clamp, lerp, mulberry, noise2, smooth } from './world.js';
import { RAIL } from './ski.js';

export const LAND_SIZE = 680;
const HALF = LAND_SIZE / 2;
const CELL = 4;
const N = LAND_SIZE / CELL + 1;
const EDGE = RAIL.at + 1.4; // 路面往護欄外多鋪一點
/** 峽谷：靠山的石壁離路緣多遠、靠溪那側的路肩多寬 */
export const GORGE = { wall: 3.3, shelf: 3.1 };
/** 溪水比路面低多少：剛進峽谷時就在路旁邊，越往下游切得越深 */
export const brook = (u) => lerp(2.5, 8.6, smooth(0.676, 0.706, u));

export class Land {
  constructor(track, map) {
    this.track = track;
    this.map = map;
    const c = track.count;
    const L = track.length;
    // 橋面比例（0 = 路基貼地，1 = 懸空）
    this.deck = new Float32Array(c);
    for (let i = 0; i < c; i++) {
      const u = i / c;
      for (const [a, b] of map.decks ?? []) this.deck[i] = Math.max(this.deck[i], smooth(a - 0.004, a + 0.006, u) * smooth(b + 0.004, b - 0.006, u));
    }
    // 隧道往地下挖的那一段：旁邊的地面不跟著路降下去
    this.bore = new Float32Array(c);
    if (map.bore) for (let i = 0; i < c; i++) this.bore[i] = smooth(map.bore[0], map.bore[0] + 0.003, i / c) * smooth(map.bore[1], map.bore[1] - 0.003, i / c);
    // 完全在地底的那一段：地面當作沒有這條路
    this.under = new Float32Array(c);
    if (map.under) for (let i = 0; i < c; i++) this.under[i] = i / c > map.under[0] && i / c < map.under[1] ? 1 : 0;
    // 洞口上方隆起的小丘
    this.knolls = (map.knolls ?? []).map(([u, r, h]) => { const a = track.at(u * L, 0); return [a.x, a.z, r, h]; });
    this.ramps = (map.ramps ?? []).map((r) => {
      const a = track.at(r.at * L, r.off);
      return { ...r, s: r.at * L, x: a.x, z: a.z, y: a.y, yaw: a.yaw };
    });
    // 最近路段查表：每 4 公尺一格，之後只要在附近微調
    // 冰面：多滑（0～1）
    this.ice = new Float32Array(c);
    for (const [a, b, k] of map.ice ?? []) for (let i = 0; i < c; i++) this.ice[i] = Math.max(this.ice[i], k * smooth(a, a + 0.005, i / c) * smooth(b + 0.002, b - 0.003, i / c));
    // 螺旋坡上下重疊，光看平面位置分不出是哪一層；這一段要靠呼叫的人告訴我大概在賽道的哪裡
    this.twist = map.helix ? [map.helix.from * L - 60, map.helix.to * L + 60] : null;
    this.grid = new Int16Array(N * N);
    const nb = {};
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.grid[j * N + i] = track.nearest(i * CELL - HALF, j * CELL - HALF, -1, 0, nb).i;
    this.#base();
    this.r = {};
    this.q = {};
  }

  /**
   * 峽谷：靠近賽道的兩側是垂直的石壁，石壁外面才是山。
   * 回傳 k（0 = 沒有峽谷）、e0（石壁離路緣多遠）、bed（溪底高度，只有左邊有溪）、top（牆頂那一帶的山有多高）
   */
  gorgeAt(o, x, z, out = {}) {
    out.k = 0;
    const g = this.map.gorge;
    if (!g) return out;
    const u = o.s / this.track.length;
    const left = o.off < 0;
    const [a, b] = left ? g.left : g.right;
    if (u < a - 0.006 || u > b + 0.012) return out;
    const fade = left ? [0.004, 0.006] : [0.004, 0.012];
    out.k = smooth(a - 0.005, a + 0.001, u) * smooth(b + fade[0], b - fade[1], u);
    out.left = left;
    out.e0 = left ? GORGE.shelf + g.river + 1.2 : GORGE.wall;
    const base = this.baseAt(x, z);
    const e = o.dist - o.w;
    const { coast } = this.map;
    const sea = coast ? smooth(coast.x - 6, coast.x + 16, x + 5 * noise2(z * 0.03, 4)) : 0;
    const peak = g.top + 5.5 * noise2(x * 0.021 + 5, z * 0.021) + 2.2 * noise2(x * 0.07, z * 0.07 + 2) + 0.16 * Math.min(40, Math.max(0, e - out.e0));
    out.top = base + Math.max(0, peak - base) * smooth(112, 46, e) * (1 - sea);
    out.bed = Math.max(-1.2, o.y - brook(u) - 1.3);
    return out;
  }

  /** 地形底：用路的高度往外推，再加起伏。橋段不算進來 */
  #base() {
    const { track: t, map } = this;
    const M = (this.bn = 86);
    this.bc = LAND_SIZE / (M - 1);
    this.base = new Float32Array(M * M);
    const hill = { forest: 1, tale: 0.7, city: 0, huadong: 0.55, egypt: 0.42, ruins: 0.3, snow: 1.05 }[map.id] ?? 0.5;
    const { coast } = map;
    for (let j = 0; j < M; j++)
      for (let i = 0; i < M; i++) {
        const x = i * this.bc - HALF;
        const z = j * this.bc - HALF;
        let s = 0;
        let w = 0;
        let near = 1e9;
        for (let k = 0; k < t.count; k += 3) {
          const d2 = (t.x[k] - x) ** 2 + (t.z[k] - z) ** 2 + 60;
          near = Math.min(near, d2);
          const q = ((1 - this.deck[k]) * (1 - this.bore[k]) * (1 - this.under[k])) / (d2 * d2) + 1e-14;
          s += q * t.y[k];
          w += q;
        }
        const far = smooth(18, 90, Math.sqrt(near));
        const out = smooth(240, 340, Math.hypot(x, z));
        const v = map.valley;
        const flat = v ? smooth(v.r1, v.r0, Math.hypot(x - v.x, z - v.z)) : 0;
        this.base[j * M + i] = lerp(s / w, v?.y ?? 0, flat) + (1 - flat * 0.8) * hill * (noise2(x * 0.012 + 3, z * 0.012) * 7 * far + out * 26 * (map.nile ? far : 1) + noise2(x * 0.035, z * 0.035 + 7) * 1.6 * smooth(12, 40, Math.sqrt(near)));
        if (!coast) continue;
        // 靠海的地圖：西邊是山，過了海岸線就沉到水裡，只有礁島露出來
        const wave = coast.bend * (Math.sin(z * 0.021) + 0.5 * Math.sin(z * 0.053 + 1));
        const sea = smooth(coast.x + wave - 3, coast.x + wave + 24, x);
        const isle = coast.isle.reduce((m, [a, b, r]) => Math.max(m, smooth(r, r * 0.55, Math.hypot(x - a, z - b) * (1 + 0.16 * Math.sin(Math.atan2(z - b, x - a) * 3)))), 0);
        const hump = smooth(-60, -300, x) * smooth(20, 110, Math.sqrt(near)) * (34 + 26 * noise2(x * 0.014, z * 0.014 + 9));
        const k = j * M + i;
        this.base[k] = lerp(this.base[k] * (1 - sea) + hump, lerp(-10, coast.isle[0][3], isle), sea);
      }
  }

  baseAt(x, z) {
    const M = this.bn;
    const fx = clamp((x + HALF) / this.bc, 0, M - 1.001);
    const fz = clamp((z + HALF) / this.bc, 0, M - 1.001);
    const i = fx | 0;
    const j = fz | 0;
    // 平滑內插，地形才沒有稜線
    const u = (fx - i) ** 2 * (3 - 2 * (fx - i));
    const v = (fz - j) ** 2 * (3 - 2 * (fz - j));
    const a = j * M + i;
    const b = this.base;
    return (b[a] * (1 - u) + b[a + 1] * u) * (1 - v) + (b[a + M] * (1 - u) + b[a + M + 1] * u) * v;
  }

  /** 最近的賽道位置：i 索引、f 小數、off 橫向、w 半寬、y 路面高（不含跳台）、dy 沿線坡度。at：大概在賽道的哪裡（公尺），螺旋坡才分得出上下層 */
  road(x, z, o = this.r, at = -1) {
    const { track: t } = this;
    const c = t.count;
    const gi = clamp(Math.round((x + HALF) / CELL), 0, N - 1);
    const gj = clamp(Math.round((z + HALF) / CELL), 0, N - 1);
    const near = this.twist && at > this.twist[0] && at < this.twist[1];
    let i = near ? t.idx(Math.round(at / t.step)) : this.grid[gj * N + gi];
    let q = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2;
    for (const st of [1, -1])
      for (let k = 0; k < (near ? 16 : 5); k++) {
        const n = (i + st + c) % c;
        const d = (t.x[n] - x) ** 2 + (t.z[n] - z) ** 2;
        if (d >= q) break;
        q = d;
        i = n;
      }
    const al = (x - t.x[i]) * t.tx[i] + (z - t.z[i]) * t.tz[i];
    const j = al < 0 ? (i + c - 1) % c : i;
    const f = clamp(al < 0 ? 1 + al / t.step : al / t.step, 0, 1);
    const n = (j + 1) % c;
    const tx = lerp(t.tx[j], t.tx[n], f);
    const tz = lerp(t.tz[j], t.tz[n], f);
    const l = Math.hypot(tx, tz);
    o.tx = tx / l;
    o.tz = tz / l;
    const px = lerp(t.x[j], t.x[n], f);
    const pz = lerp(t.z[j], t.z[n], f);
    o.off = -(x - px) * o.tz + (z - pz) * o.tx;
    o.dist = Math.sqrt(q);
    o.i = j;
    o.f = f;
    o.s = (j + f) * t.step;
    o.w = lerp(t.w[j], t.w[n], f);
    o.deck = lerp(this.deck[j], this.deck[n], f);
    o.bore = lerp(this.bore[j], this.bore[n], f);
    o.under = this.under[f < 0.5 ? j : n];
    // 高度用三次曲線，坡度才會連續
    const a = t.y[j];
    const b = t.y[n];
    const p = j - 1 === t.brk ? 2 * a - b : t.y[(j + c - 1) % c]; // 斷崖的另一邊不算進來
    const e = n === t.brk ? 2 * b - a : t.y[(n + 1) % c];
    const m0 = (b - p) / 2;
    const m1 = (e - a) / 2;
    const c2 = 3 * (b - a) - 2 * m0 - m1;
    const c3 = 2 * (a - b) + m0 + m1;
    o.bank = lerp(t.bank[j], t.bank[n], f);
    const db = (t.bank[n] - t.bank[j]) / t.step;
    const cut = j === t.brk;
    o.y = (cut ? t.split(j, n, f) : a + f * (m0 + f * (c2 + f * c3))) - o.bank * o.off;
    o.dy = (cut ? 0 : (m0 + f * (2 * c2 + 3 * f * c3)) / t.step) - db * o.off;
    return o;
  }

  /** 跳台：回傳高度，坡度寫進 o.rs */
  #ramp(o) {
    o.rs = 0;
    for (const r of this.ramps) {
      const L = this.track.length;
      let ds = o.s - r.s;
      if (ds > L / 2) ds -= L;
      if (ds < -L / 2) ds += L;
      const u = (ds + r.l / 2) / r.l;
      if (u < 0 || u > 1) continue;
      const side = r.w / 2 - Math.abs(o.off - r.off);
      if (side <= 0) continue;
      const e = clamp(side / 0.5, 0, 1);
      o.rs = ((r.h * 1.35 * u ** 0.35) / r.l) * e;
      return r.h * u ** 1.35 * e;
    }
    return 0;
  }

  /** 畫面用的地形高度（不含橋面） */
  terrain(x, z) {
    const o = this.road(x, z);
    const d = Math.abs(o.off) > o.dist - 0.5 ? Math.abs(o.off) : o.dist;
    const base = this.baseAt(x, z);
    const e = smooth(EDGE, lerp(17, 4.4, o.bore), d - o.w);
    const keep = (1 - e) * (1 - o.deck) * (1 - o.under);
    let up = this.carve?.(x, z) ?? 0;
    for (const [a, b, r, h] of this.knolls) up += h * smooth(r, r * 0.35, Math.hypot(x - a, z - b));
    const y = lerp(base, o.y, keep) + up * (1 - keep);
    if (!this.map.gorge) return y;
    const g = this.gorgeAt(o, x, z, this.q);
    if (!g.k) return y;
    const e2 = o.dist - o.w;
    const inner = g.left ? lerp(o.y, g.bed, smooth(EDGE, EDGE + 1.6, e2)) : o.y;
    return lerp(y, lerp(inner, g.top, smooth(g.e0, g.e0 + 2.4, e2)), g.k);
  }

  height(x, z, t, at) {
    const o = this.road(x, z, this.r, at);
    if (o.dist < o.w + EDGE + 1) return o.y + this.#ramp(o);
    return this.terrain(x, z);
  }

  surface(x, z, t, out, at) {
    const o = this.road(x, z, this.r, at);
    out.vy = 0;
    if (o.dist < o.w + EDGE + 1) {
      out.h = o.y + this.#ramp(o);
      const a = o.dy + o.rs;
      const gx = a * o.tx + o.bank * o.tz;
      const gz = a * o.tz - o.bank * o.tx;
      const l = 1 / Math.hypot(gx, 1, gz);
      out.nx = -gx * l;
      out.ny = l;
      out.nz = -gz * l;
    } else {
      out.h = this.terrain(x, z);
      out.nx = 0;
      out.ny = 1;
      out.nz = 0;
    }
    return out;
  }
}

/** 路邊可以撞飛的小東西：只給畫面和聲音，不影響速度 */
export function toys(track, map, blocks = [], seed = 5) {
  const rnd = mulberry(seed);
  const list = [];
  const L = track.length;
  const busy = [...(map.ramps ?? []), ...(map.pads ?? []), ...(map.bounce ?? [])].map((r) => r.at * L).concat(blocks.map((b) => b.s));
  const [gap, more, most] = map.strew ?? [34, 26, 3.4];
  for (let s = 40; s < L - 30; s += gap + rnd() * more) {
    if (busy.some((b) => Math.abs(b - s) < 14)) continue;
    // 整條路面哪裡都可能有，一小群散著放
    const at = (rnd() * 2 - 1) * (track.at(s, 0).w - 1.3);
    const n = 1 + ((rnd() * most) | 0);
    const kind = (rnd() * 3) | 0;
    for (let k = 0; k < n; k++) {
      const a = track.at(s + k * 1.9, 0);
      const off = clamp(at + (k ? (rnd() - 0.5) * 5.5 : 0), 1.1 - a.w, a.w - 1.1);
      const p = track.at(s + k * 1.9, off);
      list.push({ x: p.x, y: p.y, z: p.z, s: s + k * 1.9, off, kind, yaw: rnd() * 6.28, id: list.length, t: 0 });
    }
  }
  return list;
}
