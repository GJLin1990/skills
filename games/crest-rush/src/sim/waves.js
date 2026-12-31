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

export class WaveField {
  /** ampAt(x, z)：該處的浪高倍率（外海大、峽谷與石滬裡小） */
  constructor(ampAt) {
    this.ampAt = ampAt;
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
  return /* glsl */ `
void gerstner(vec2 p, float t, float amp, vec2 fade, out vec3 disp, out vec3 slope) {
  float th, s, c, a;
  disp = vec3(0.0); slope = vec3(0.0);${body}
}
vec3 gerstnerNormal(vec3 slope) { return normalize(vec3(-slope.x, 1.0 - slope.y, -slope.z)); }
`;
}
