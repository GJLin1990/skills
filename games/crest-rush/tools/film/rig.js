// 攝影機。數字寫成 [開頭, 結尾] 就會在鏡頭裡慢慢變
const ease = { lin: (k) => k, io: (k) => k * k * (3 - 2 * k), out: (k) => 1 - (1 - k) ** 3, in: (k) => k ** 2.4 };
const val = (v, k) => (Array.isArray(v) ? v[0] + (v[1] - v[0]) * k : v);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** 跟著走的點：算的是相對位置的平滑，不會拖在後面 */
class Glide {
  constructor(tau) { this.tau = tau; this.on = false; }
  step(v, dt) {
    if (!this.on) { this.on = true; this.p = [...v]; this.v = v.map(() => 0); return this.p; }
    const e = Math.exp(-dt / this.tau);
    v.forEach((x, i) => {
      this.p[i] += this.v[i] * dt;
      const d = x - this.p[i];
      this.p[i] += d * (1 - e * e);
      this.v[i] += (d * (1 - e) ** 2) / dt;
    });
    return this.p;
  }
}

/**
 * ring　繞著主角：turn（度，0 是車頭正前方）dist up aim（看車身多高）fov side（讓主角靠畫面左右）
 * tri　 腳架：架在賽道 at 的位置、off up，轉頭跟拍主角；at 可以寫 [起, 迄] 慢慢移動
 * free　自己算：(ctx, p, k) => [x, y, z, 看x, 看y, 看z, fov]
 */
export function rig(ctx, C) {
  const { sim, stage, hero, L } = ctx;
  const cam = stage.camera;
  const tr = sim.track;
  const e = ease[C.ease ?? 'io'];
  const ga = new Glide(C.soft ?? 0.12);
  const gp = new Glide(C.soft ?? 0.12);
  let head = null;
  let s0 = null;
  const P = {};
  return (p, dt) => {
    const k = e(ctx.k ?? 0);
    let pos;
    let at;
    if (C.ring) {
      const R = C.ring;
      s0 ??= hero.s;
      for (let i = 0; i < 4; i++) { const c = tr.at(s0, 0, P); s0 += Math.max(-4, Math.min(4, (p.x - c.x) * c.tx + (p.z - c.z) * c.tz)); }
      const c = tr.at(s0 + (R.lead ?? 0), 0, P);
      const want = Math.atan2(c.tx, c.tz);
      head = head === null ? want : head + wrap(want - head) * (1 - Math.exp(-dt / 0.22));
      const a = head + (val(R.turn, k) * Math.PI) / 180;
      const d = val(R.dist, k);
      let y = p.y + val(R.up, k);
      const x = p.x + Math.sin(a) * d;
      const z = p.z + Math.cos(a) * d;
      if (!R.low) y = Math.max(y, sim.waves.height(x, z, sim.t, s0 + Math.cos(a - head) * d) + 0.55);
      const o = ga.step([x - p.x, y - p.y, z - p.z], dt);
      pos = [p.x + o[0], p.y + o[1], p.z + o[2]];
      // 往旁邊看一點，主角就靠邊
      const sd = val(R.side ?? 0, k);
      at = [p.x + Math.cos(a) * sd, p.y + val(R.aim ?? 0.8, k), p.z - Math.sin(a) * sd];
    } else if (C.tri) {
      const T = C.tri;
      const q = tr.at(val(T.at, k) * L, val(T.off, k), P);
      pos = [q.x, q.y + val(T.up, k), q.z];
      const m = T.look === undefined ? [p.x, p.y + (T.aim ?? 0.8), p.z] : (() => { const g = tr.at(val(T.look, k) * L, val(T.lookOff ?? 0, k), {}); return [g.x, g.y + val(T.aim ?? 1, k), g.z]; })();
      at = gp.step(m, dt);
    } else {
      const r = C.free(ctx, p, k);
      pos = r.slice(0, 3);
      at = r.slice(3, 6);
      if (r[6]) C.fov = r[6];
    }
    cam.position.set(...pos);
    const sh = (C.shake ?? 0) * Math.exp(-Math.max(0, ctx.t() - (C.shakeAt ?? 0)) * 3.5) * (ctx.t() >= (C.shakeAt ?? 0) ? 1 : 0);
    const T = ctx.t() * 30;
    cam.up.set(0, 1, 0);
    cam.lookAt(at[0] + Math.sin(T) * sh, at[1] + Math.sin(T * 1.3 + 1) * sh, at[2]);
    if (C.roll) cam.rotateZ((val(C.roll, k) * Math.PI) / 180);
    cam.fov = val(C.fov ?? 45, k);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  };
}
