// 計時賽幻影：15 Hz 記錄姿態，壓成 Int16 → base64
const HZ = 15;
const POS = 50; // 1/50 m
const ROT = 32000;

export class GhostRecorder {
  constructor() {
    this.buf = [];
    this.n = 0;
  }
  sample(t, s) {
    if (t * HZ < this.n || this.n > 6000) return;
    this.n++;
    this.buf.push(s.p.x * POS, s.p.y * POS, s.p.z * POS, s.q.x * ROT, s.q.y * ROT, s.q.z * ROT, s.q.w * ROT);
  }
  encode() {
    const a = Int16Array.from(this.buf, (v) => Math.max(-32767, Math.min(32767, Math.round(v))));
    const u = new Uint8Array(a.buffer);
    let s = '';
    for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
    return btoa(s);
  }
}

export class GhostPlayer {
  constructor(data) {
    const s = atob(data);
    const u = new Uint8Array(s.length - (s.length % 14));
    for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i);
    this.a = new Int16Array(u.buffer);
    this.n = this.a.length / 7;
  }
  /** 回傳 false 表示已跑完 */
  at(t, p, q) {
    const f = t * HZ;
    const i = Math.floor(f);
    if (i < 0 || i >= this.n - 1) return false;
    const u = f - i;
    const { a } = this;
    const k = i * 7;
    const L = (j, sc) => (a[k + j] + (a[k + 7 + j] - a[k + j]) * u) / sc;
    p.set(L(0, POS), L(1, POS), L(2, POS));
    let sgn = 1;
    let d = 0;
    for (let j = 3; j < 7; j++) d += a[k + j] * a[k + 7 + j];
    if (d < 0) sgn = -1;
    const R = (j) => (a[k + j] * (1 - u) + sgn * a[k + 7 + j] * u) / ROT;
    q.set(R(3), R(4), R(5), R(6)).normalize();
    return true;
  }
}
