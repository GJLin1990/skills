// 海浪：CPU（浮力物理）與 GPU（頂點著色器）共用同一組 Gerstner 波，
// 所以摩托看起來在浪上，物理上也真的在同一道浪上。
const G = 9.81;
const DEG = Math.PI / 180;

//            方向°   波長m  振幅m  尖銳度
const RAW = [
  [28, 66, 0.6, 1.5],
  [58, 40, 0.36, 1.5],
  [-4, 26, 0.23, 1.4],
  [81, 16.5, 0.14, 1.3],
  [-27, 10.5, 0.08, 1.2],
  [39, 6.6, 0.042, 1.1],
];

export const WAVES = RAW.map(([dir, len, amp, steep], i) => {
  const k = (2 * Math.PI) / len;
  return {
    dx: Math.cos(dir * DEG),
    dz: Math.sin(dir * DEG),
    k,
    w: Math.sqrt(G * k),
    a: amp,
    q: steep,
    ph: i * 1.7,
  };
});

export function makeSurface() {
  return { h: 0, nx: 0, ny: 1, nz: 0, vy: 0, amp: 1 };
}

const N = WAVES.length;
let placed = []; // 巨浪的位置：海圖建好之後才知道，著色器跟物理讀同一份
let dents = []; // 漩渦也是
export const dented = () => dents;

export class WaveField {
  /** ampAt(x, z)：該處的浪高倍率（外海大、峽谷與石滬裡小） */
  constructor(ampAt, swells = [], whirls = [], dip = 0) {
    this.ampAt = ampAt;
    this.swells = placed = swells;
    this.whirls = dents = whirls.map((w) => ({ ...w, dip }));
    this.scale = 1;
  }

  surface(x, z, t, out) {
    const amp = this.ampAt(x, z) * this.scale;
    let px = x;
    let pz = z;
    // 反解水平位移：找出哪個靜止水面點此刻漂到 (x, z)
    for (let it = 0; it < 2; it++) {
      let ox = 0;
      let oz = 0;
      for (let i = 0; i < N; i++) {
        const w = WAVES[i];
        const c = Math.cos(w.k * (w.dx * px + w.dz * pz) - w.w * t + w.ph) * w.a * w.q * amp;
        ox += w.dx * c;
        oz += w.dz * c;
      }
      px = x - ox;
      pz = z - oz;
    }
    let h = 0;
    let vy = 0;
    let sx = 0;
    let sz = 0;
    let sy = 0;
    for (let i = 0; i < N; i++) {
      const w = WAVES[i];
      const th = w.k * (w.dx * px + w.dz * pz) - w.w * t + w.ph;
      const s = Math.sin(th);
      const c = Math.cos(th);
      const a = w.a * amp;
      h += a * s;
      vy -= a * w.w * c;
      sx += w.dx * w.k * a * c;
      sz += w.dz * w.k * a * c;
      sy += w.q * w.k * a * s;
    }
    for (const w of this.swells) {
      const rx = x - w.x;
      const rz = z - w.z;
      const a = rx * w.tx + rz * w.tz;
      if (a <= -w.l || a >= w.f) continue;
      const b = rz * w.tx - rx * w.tz;
      const q = (b / w.w) ** 2;
      if (q > 2.4) continue;
      const g = Math.exp(-q * q);
      const H = w.h * (0.92 + 0.08 * Math.sin(t * 0.8 + w.ph));
      const u = a < 0 ? 1 + a / w.l : a / w.f;
      const p = a < 0 ? u ** 1.7 : 1 - u * u * (3 - 2 * u);
      const d = (a < 0 ? (1.7 * u ** 0.7) / w.l : (-6 * u * (1 - u)) / w.f) * g;
      const e = (-4 * q * b * p * g) / (w.w * w.w);
      h += H * p * g;
      sx += H * (d * w.tx - e * w.tz);
      sz += H * (d * w.tz + e * w.tx);
    }
    // 漩渦：中間凹下去，邊緣微微隆起
    for (const w of this.whirls) {
      const rx = x - w.x;
      const rz = z - w.z;
      const q = (rx * rx + rz * rz) / (w.r * w.r);
      if (q > 4) continue;
      const g = w.dip * Math.exp(-2 * q);
      const d = (8 * (1 - q) * g) / (w.r * w.r);
      h += (2 * q - 1) * g;
      sx += d * rx;
      sz += d * rz;
    }
    const ny = 1 - sy;
    const inv = 1 / Math.hypot(sx, ny, sz);
    out.h = h;
    out.vy = vy;
    out.nx = -sx * inv;
    out.ny = ny * inv;
    out.nz = -sz * inv;
    out.amp = amp;
    return out;
  }

  height(x, z, t) {
    return this.surface(x, z, t, tmp).h;
  }
}
const tmp = makeSurface();

const f = (n) => {
  const s = n.toFixed(6);
  return s.includes('.') ? s : s + '.0';
};

/** 產生與 CPU 完全相同的 GLSL（展開成常數，手機 GPU 也快） */
export function wavesGLSL() {
  const body = WAVES.map(
    (w, i) => `
  th = dot(vec2(${f(w.dx * w.k)}, ${f(w.dz * w.k)}), p) - ${f(w.w)} * t + ${f(w.ph)};
  s = sin(th); c = cos(th); a = ${f(w.a)} * amp * fade${i > 2 ? '.y' : '.x'};
  disp += vec3(${f(w.dx * w.q)} * a * c, a * s, ${f(w.dz * w.q)} * a * c);
  slope += vec3(${f(w.dx * w.k)} * a * c, ${f(w.q * w.k)} * a * s, ${f(w.dz * w.k)} * a * c);`,
  ).join('');
  const big = placed.map((w) => `
  r = q - vec2(${f(w.x)}, ${f(w.z)}); l = dot(r, vec2(${f(w.tx)}, ${f(w.tz)}));
  if (l > ${f(-w.l)} && l < ${f(w.f)}) {
    b = dot(r, vec2(${f(-w.tz)}, ${f(w.tx)})); k = b * b / ${f(w.w * w.w)};
    if (k < 2.4) {
      g = exp(-k * k); H = ${f(w.h)} * (0.92 + 0.08 * sin(0.8 * t + ${f(w.ph)}));
      u = l < 0.0 ? 1.0 + l / ${f(w.l)} : l / ${f(w.f)};
      a = l < 0.0 ? pow(u, 1.7) : 1.0 - u * u * (3.0 - 2.0 * u);
      e = (l < 0.0 ? 1.7 * pow(u, 0.7) / ${f(w.l)} : -6.0 * u * (1.0 - u) / ${f(w.f)}) * g;
      c = -4.0 * k * b * a * g / ${f(w.w * w.w)};
      gSwell += H * a * g; gCrest += g * (l < 0.0 ? smoothstep(0.80, 0.98, u) : smoothstep(1.0, 0.2, u));
      slope.x += H * (e * ${f(w.tx)} - c * ${f(w.tz)}); slope.z += H * (e * ${f(w.tz)} + c * ${f(w.tx)});
    }
  }`).join('');
  const holes = dents.map((w) => `
  r = q - vec2(${f(w.x)}, ${f(w.z)}); k = dot(r, r) / ${f(w.r * w.r)};
  if (k < 4.0) {
    g = ${f(w.dip)} * exp(-2.0 * k); H = 8.0 * (1.0 - k) * g / ${f(w.r * w.r)};
    disp.y += (2.0 * k - 1.0) * g; slope.x += H * r.x; slope.z += H * r.y;
  }`).join('');
  return /* glsl */ `
float gSwell, gCrest; // 巨浪多高、浪尖有多白
void gerstner(vec2 p, float t, float amp, vec2 fade, out vec3 disp, out vec3 slope) {
  float th, s, c, a;
  disp = vec3(0.0); slope = vec3(0.0); gSwell = 0.0; gCrest = 0.0;${body}
  ${big && `vec2 q = p + disp.xz, r; float l, b, k, g, H, u, e;${big}
  disp.y += gSwell;${holes}`}
}
vec3 gerstnerNormal(vec3 slope) { return normalize(vec3(-slope.x, 1.0 - slope.y, -slope.z)); }
`;
}
