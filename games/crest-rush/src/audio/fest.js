// 花火神社現場的聲音：屋簷下的風鈴、遠遠近近的太鼓、天上的煙火。全部用算的合成，不用另外下載。
// 太鼓會對著配樂的拍子打，離舞台越近越大聲、越清楚；鑽進隧道就悶悶的。
import { clamp, mulberry, smooth } from '../sim/world.js';

const SR = 24000;
const TAU = Math.PI * 2;
const make = (sec, f) => {
  const o = new Float32Array(Math.round(sec * SR));
  for (let i = 0; i < o.length; i++) o[i] = f(i / SR, i);
  return o;
};
const lowpass = (x, hz) => { const k = 1 - Math.exp((-TAU * hz) / SR); let y = 0; for (let i = 0; i < x.length; i++) x[i] = y += (x[i] - y) * k; return x; };
const noise = (seed) => { const r = mulberry(seed); return () => r() * 2 - 1; };

/** 玻璃風鈴：叮～。幾個不成倍數的泛音，越高的消失得越快 */
export const chime = (hz, seed = 1) => {
  const r = mulberry(seed);
  const P = [[1, 0.62, 1.15], [1.006, 0.3, 1.0], [2.74, 0.3, 0.5], [5.1, 0.1, 0.16]].map(([k, v, d]) => [hz * k, v, d, r() * 6]).filter((p) => p[0] < SR * 0.46);
  const n = noise(seed);
  return make(1.9, (t) => {
    let y = n() * 0.10 * Math.exp(-t / 0.003);
    for (const [f, v, d, a] of P) y += Math.sin(TAU * f * t + a) * v * Math.exp(-t / d);
    return y * Math.min(1, t / 0.0015) * smooth(1.9, 1.5, t) * 0.5;
  });
};
/** 太鼓：咚。皮繃緊的那一下音比較高，馬上掉下來；中頻的鼓皮聲讓手機喇叭也聽得到 */
export const don = (seed = 3, big = 1) => {
  const n = noise(seed);
  let ph = 0;
  let hit = 0;
  return make(0.9, (t) => {
    const f = (78 + 74 * Math.exp(-t / 0.028)) / big;
    ph += (TAU * f) / SR;
    hit += (n() - hit) * 0.22;
    const y = Math.sin(ph) * Math.exp(-t / (0.24 * big)) + 0.42 * Math.sin(ph * 1.59 + 0.4) * Math.exp(-t / 0.12) + 0.42 * Math.sin(ph * 2.3 + 1) * Math.exp(-t / 0.1) + 0.3 * Math.sin(ph * 4.1 + 2) * Math.exp(-t / 0.07) + hit * 1.5 * Math.exp(-t / 0.014);
    return Math.tanh(y * 1.25) * Math.min(1, t / 0.001) * smooth(0.9, 0.6, t) * 0.8;
  });
};
/** 敲鼓邊：咔 */
export const ka = (seed = 5) => {
  const n = noise(seed);
  return make(0.16, (t) => (Math.sin(TAU * 810 * t) * 0.6 * Math.exp(-t / 0.022) + Math.sin(TAU * 1490 * t) * 0.4 * Math.exp(-t / 0.014) + n() * 0.35 * Math.exp(-t / 0.004)) * Math.min(1, t / 0.0006) * 0.7);
};
/** 煙火：遠遠的一聲「咚～～」，後面跟著細細碎碎的火星 */
export const boom = (seed = 7, rain = 0) => {
  const n = noise(seed);
  const r = mulberry(seed + 1);
  const low = lowpass(lowpass(make(2.4, (t) => n() * (Math.exp(-t / 0.16) + 0.32 * Math.exp(-t / 0.62))), 420), 900);
  let ph = 0;
  let pop = 0;
  const sp = rain ? 0.016 : 0.007;
  const tail = make(2.4, (t) => { if (t > 0.3 && r() < sp * smooth(0.3, 0.7, t) * smooth(2.3, 1.2, t)) pop = 0.25 + r() * 0.4; pop *= 0.985; return pop * n(); });
  lowpass(tail, 4200);
  return make(2.4, (t, i) => { ph += (TAU * (44 + 52 * Math.exp(-t / 0.07))) / SR; return Math.tanh(low[i] * 3.2 + Math.sin(ph) * 0.75 * Math.exp(-t / 0.2)) * 0.72 * Math.min(1, t / 0.006) + tail[i] * 0.34; });
};
/** 升空：咻～，小小聲 */
export const whistle = () => {
  let ph = 0;
  return make(1.5, (t) => { ph += (TAU * (980 + 900 * Math.sqrt(t / 1.5) + 26 * Math.sin(t * 46))) / SR; return Math.sin(ph) * smooth(0, 0.5, t) * smooth(1.5, 0.9, t) * 0.5; });
};

/* 鼓譜：[八分音符的位置, 哪一種, 力道]，兩小節一句 */
const D = 0;
const S = 1; // 小一點的鼓
const K = 2;
const PHRASE = [
  [[0, D, 1], [2, D, 0.8], [3, S, 0.6], [4, D, 0.9], [6, K, 0.7], [7, K, 0.6], [8, D, 1], [10, S, 0.7], [11, S, 0.7], [12, D, 0.9], [14, K, 0.7], [15, K, 0.7]],
  [[0, D, 1], [3, S, 0.7], [4, D, 0.9], [6, K, 0.7], [8, S, 0.8], [9, S, 0.7], [10, D, 0.9], [12, K, 0.7], [12.5, K, 0.5], [13, K, 0.7], [14, D, 0.9]],
  null,
  [[0, D, 1], [4, D, 0.9], [8, S, 0.55], [9, S, 0.6], [10, S, 0.65], [11, S, 0.7], [12, D, 0.75], [12.5, S, 0.7], [13, D, 0.8], [13.5, S, 0.75], [14, D, 0.9], [15, D, 1]],
];
const SWING = 0.62;
/** 八分音符 → 第幾拍（搖擺過的） */
const beatOf = (e) => { const q = Math.floor(e / 2); const f = e / 2 - q; return q + (f <= 0.5 ? f * 2 * SWING : SWING + (f - 0.5) * 2 * (1 - SWING)); };

export class Fest {
  constructor(ctx, out, score) {
    this.ctx = ctx;
    this.score = score;
    this.rnd = mulberry(88);
    const bus = (hz) => {
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      const p = ctx.createStereoPanner?.();
      f.type = 'lowpass';
      f.frequency.value = hz;
      g.gain.value = 0;
      (p ? f.connect(g).connect(p) : f.connect(g)).connect(out);
      return { in: f, g: g.gain, hz: f.frequency, pan: p?.pan };
    };
    this.drum = bus(6000);
    this.bell = bus(11000);
    this.sky = bus(5000);
    // 鼓聲撞到對面的山，遠遠彈回來一下
    const d = ctx.createDelay(1);
    const k = ctx.createGain();
    const f = ctx.createBiquadFilter();
    d.delayTime.value = 0.37;
    k.gain.value = 0.2;
    f.frequency.value = 900;
    this.drum.in.connect(d).connect(f).connect(k).connect(this.drum.in);
  }

  /** 先把聲音算好（載入畫面時呼叫）；換到別張地圖就安靜 */
  prepare(sim) {
    const { map, track } = sim;
    this.on = map.id === 'city';
    if (!this.on) return;
    const at = (u) => { const a = track.at(((u + 1) % 1) * track.length, 0, {}); return [a.x, a.z]; };
    this.stages = [0.004, 0.05, 0.43, 0.6076].map(at);
    this.eaves = [0.825, 0.838, 0.851, 0.864, 0.877].map(at);
    if (this.kit) return;
    const buf = (x) => { const b = this.ctx.createBuffer(1, x.length, SR); b.getChannelData(0).set(x); return b; };
    this.kit = {
      // 風鈴的音高都在配樂的五聲音階上，什麼時候響都好聽
      bell: [1760, 1975.5, 2349.3, 2637, 2960, 3520].map((f, i) => buf(chime(f, 11 + i))),
      hit: [buf(don(3, 1.12)), buf(don(4, 0.8)), buf(ka())],
      boom: [buf(boom(7)), buf(boom(9)), buf(boom(8, 1))],
      up: buf(whistle()),
    };
  }

  #shot(b, to, when, vol, rate = 1) {
    const s = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    s.buffer = b;
    s.playbackRate.value = rate;
    g.gain.value = vol;
    s.connect(g).connect(to.in);
    s.onended = () => g.disconnect();
    s.start(Math.max(when, this.ctx.currentTime));
  }

  /** 最近的一個在多遠、在左邊還是右邊 */
  #near(list, e) {
    let best = 1e9;
    let pan = 0;
    for (const [x, z] of list) {
      const [dx, dz] = [x - e.x, z - e.z];
      const d = Math.hypot(dx, dz);
      if (d < best) { best = d; pan = (-(dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw)) / Math.max(d, 12)) * 0.6; }
    }
    return [best, pan];
  }

  /** 每幀呼叫。e：{ x, z, yaw, cave }，沒有在比賽就給 null */
  tick(e) {
    if (!this.kit || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const set = (p, v, k = 0.12) => p?.setTargetAtTime(v, now, k);
    if (!e || !this.on) {
      if (this.live) for (const b of [this.drum, this.bell, this.sky]) set(b.g, 0, 0.2);
      this.live = false;
      return;
    }
    if (!this.live) { this.live = true; this.nextBell = now + 0.6; this.bar = null; }
    const out = 1 - e.cave;
    const [d1, p1] = this.#near(this.stages, e);
    const k1 = 1 / (1 + (d1 / 46) ** 2);
    set(this.drum.g, (0.15 + 0.5 * k1) * (0.45 + 0.55 * out));
    set(this.drum.hz, 420 + (1500 + 5200 * k1) * out * out);
    set(this.drum.pan, p1 * out);
    const [d2, p2] = this.#near(this.eaves, e);
    const k2 = 1 / (1 + (d2 / 34) ** 2);
    set(this.bell.g, (0.17 + 0.3 * k2) * out);
    set(this.bell.pan, p2 * k2 * 0.8);
    set(this.sky.g, 0.34 * (0.15 + 0.85 * out));
    set(this.sky.hz, 300 + 4700 * out * out);

    // 風鈴：風吹過來就連著響幾聲。老街上一陣接一陣，其他地方隔幾秒飄來一下
    if (now > this.nextBell) {
      const r = this.rnd;
      let t = now + 0.02;
      for (let n = 2 + Math.floor(r() * (2 + 3 * k2)), v = 0.9; n-- > 0; t += 0.09 + r() * 0.3, v *= 0.55 + r() * 0.4) this.#shot(this.kit.bell[Math.floor(r() * 6)], this.bell, t, v * (0.7 + 0.3 * r()), 0.995 + r() * 0.01);
      this.nextBell = now + (2.6 + r() * 3.4) * (1 - 0.72 * k2);
    }

    // 太鼓：下一句快到了才排進去，永遠踩在配樂的小節上
    const m = this.score?.beat(now);
    if (!m) return;
    const bar = Math.floor(m.beat / 8) + 1;
    const go = bar * 8 - m.beat; // 還有幾拍
    if (bar === this.bar || go > 0.6) return;
    this.bar = bar;
    const sec = 60 / m.bpm;
    for (const [q, kind, v] of PHRASE[bar % PHRASE.length] ?? []) this.#shot(this.kit.hit[kind], this.drum, now + (go + beatOf(q)) * sec, v, 0.985 + this.rnd() * 0.03);
  }

  /** 放了一顆煙火。wait：幾秒後炸開；dist：離多遠（聲音比光慢一點到） */
  fire({ wait, dist, kind, R }) {
    if (!this.live) return;
    const now = this.ctx.currentTime;
    const at = now + wait + clamp(dist / 340, 0, 1.1);
    if (at < (this.lastPop ?? 0) + 0.9) return; // 一起放的時候只響一聲，不會吵
    this.lastPop = at;
    if (this.rnd() < 0.5) this.#shot(this.kit.up, this.sky, at - 1.5, 0.05 + this.rnd() * 0.04, 0.92 + this.rnd() * 0.2);
    const rain = kind === 'yanagi' || kind === 'kamuro' || kind === 'senrin';
    this.#shot(this.kit.boom[rain ? 2 : this.rnd() < 0.5 ? 0 : 1], this.sky, at, clamp(R / 95, 0.5, 1), 0.86 + this.rnd() * 0.22);
  }
}
