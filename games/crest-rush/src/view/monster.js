// 追人的大怪物：毛茸茸的一大顆，從頭追到尾。平常看不到牠，只看得到牠的影子從背後爬上來、越爬越前面；
// 隔一陣子衝到旁邊，高高跳到你前面，雙手一起拍在路邊（sim/slam.js 決定什麼時候拍），等你開過去，又回到你背後。
// 怪物只是畫面和聲音，不會碰到任何人；每個人看到的怪物追的都是自己，第幾名都一樣。真的會讓車子晃的是拍地板那一下。
// 每踩一步地板就震一下：鏡頭輕輕頓一下、車上的小動物彈一下、路邊的小東西跟著跳。
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../sim/world.js';
import { AFTER, QUAKE_GLSL, U } from './env.js';
import { model, solidMaterial } from './solid.js';

const K = 2.9; // 模型 3.7 公尺高，放大成一棟三層樓
const SIDE = 8.2; // 跑的時候離路緣多遠
const CLEAR = 11.5; // 身體中心至少離鏡頭多遠
const WIDE = 2.6; // 在鏡頭後面、經過鏡頭旁邊的時候再讓開多遠
const SLAM = 4.6; // 拍地板的時候靠近一點，手才拍得到路邊
const BEHIND = -31; // 平常躲在車子後面多遠
const CHASE = -19; // 快要衝出來的時候追到多近
const SWERVE = 1.15; // 衝出來之前幾秒開始從正後方繞到左邊
const RUSH = 3.5; // 拍下去之前幾秒衝出來
const LEAP = 0.82; // 拍下去之前幾秒跳起來
const AHEAD = 25; // 落在車子前面幾公尺
/** 左邊太窄、怪物擠不進去的路：巷子、歪歪大樓。這時候只有影子和震動 */
const TIGHT = [[0.392, 0.428], [0.738, 0.862]];
/** 斷掉的鐵軌：沒有地方可以落腳 */
const GAP = [0.288, 0.352];

const SPAN = 36; // 影子那塊布一次畫幾排（一排 2 公尺）
const COLS = 9;

const v = new THREE.Vector3();
const bell = (x) => Math.max(0, Math.sin(Math.PI * clamp(x, 0, 1)));
const ease = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };

export class Monster {
  /** zones：路邊已經有東西的地方 [x, z, 半徑]，落地的時候要避開 */
  constructor(parent, sim, q, zones = []) {
    Object.assign(this, { zones, sim, L: sim.track.length, o: {} });
    const g = (this.group = new THREE.Group());
    const lv = q.level > 1 ? 0 : 1;
    const mk = (id, to, x, y, z) => {
      const m = new THREE.Mesh(model(id, lv).geo, solidMaterial());
      m.position.set(x, y, z);
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
      to.add(m);
      return m;
    };
    this.hips = new THREE.Group();
    this.top = new THREE.Group(); // 身體、臉、手：會轉過來看人，腳繼續往前跑
    g.add(this.hips);
    this.hips.add(this.top);
    this.body = mk('monBody', this.top, 0, 0, 0);
    this.eyes = mk('monEyes', this.top, 0, 2.36, 0);
    this.arms = [1, -1].map((e) => mk('monArm', this.top, e * 1.36, 2.12, 0.08));
    this.legs = [1, -1].map((e) => mk('monLeg', this.hips, e * 0.62, 0.9, 0.06));
    g.scale.setScalar(K);
    // 腳下的影子
    this.shade = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uA: { value: 1 }, uQuake: U.uQuake },
        vertexShader: `varying vec2 vU; ${QUAKE_GLSL} void main() { vU = uv * 2.0 - 1.0; vec4 w = modelMatrix * vec4(position, 1.0); w.y += quakeTop(w.xz); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: 'varying vec2 vU; uniform float uA; void main() { gl_FragColor = vec4(0.03, 0.02, 0.07, uA * 0.55 * smoothstep(1.0, 0.2, length(vU))); }',
      }),
    );
    this.shade.renderOrder = 2;
    parent.add(g, this.shade, (this.cast = this.#cast()));
    this.reset();
  }

  reset() {
    this.mode = 'stalk'; // stalk 在背後　rush 衝到旁邊　leap 跳到前面　down 拍下去、等車子過去
    this.rel = BEHIND; // 在車子前面幾公尺
    this.off = SIDE + WIDE;
    this.away = 0;
    this.ph = 0;
    this.fell = -1; // 絆倒多久了，-1 = 沒有
    this.hitT = 9; // 拍下去多久了
    this.turn = 0;
    this.up = 0; // 兩隻手舉多高
    this.fresh = true;
    this.dread = 0; // 有多可怕：心跳、畫面邊緣變暗都看它
    this.over = 0; // 影子蓋過來多少
    this.claw = 0; // 影子的手舉多高
    this.mid = 0;
    this.side = 0; // 0 在路中間、你的正後方　1 在左邊路旁
    this.pose = 0; // 影子的手：0 一路舉著要抓你　1 跟本尊的手一樣
    this.low = 6.6; // 在高架旁邊的時候，腳踩在路面下面多深
    this.beatT = 0;
    this.mad = 0;
    this.off0 = SIDE;
    this.t0 = RUSH; // 從拍下去之前幾秒開始衝
  }

  #fits(s, a, b) {
    for (let d = a; d <= b; d += 8) {
      const u = (((s + d) / this.L) % 1 + 1) % 1;
      if (TIGHT.some(([p, q]) => u > p && u < q)) return false;
    }
    return true;
  }

  /** 從這裡往前找一個落地不會卡到燈柱、門柱、房子的位置 */
  #spot(at) {
    const { L, sim } = this;
    const a = {};
    for (const k of [0, 3, -3, 6, 9, -6, 12]) {
      const s = ((at + k) % L + L) % L;
      sim.track.at(s, 0, a);
      sim.track.at(s, -(a.w + SLAM), a);
      if (this.zones.every(([x, z, r]) => (x - a.x) ** 2 + (z - a.z) ** 2 > (r + 3.6) ** 2)) return at + k;
    }
    return at;
  }

  /** who：正在看的那台車。plan：{ to 還有幾秒拍下去, n 第幾次 }。回傳這一幀踩了幾步、多大力（0～1）；事件放在 this.cue */
  update(t, dt, who, cam, plan) {
    this.cue = null;
    this.beat = false;
    let hit = 0;
    if (!who) return (this.group.visible = this.shade.visible = this.cast.visible = false), (this.dread = 0);
    const { L, sim } = this;
    const s = ((who.s % L) + L) % L;
    const jump = Math.abs(((s - (this.seen ?? s) + L * 1.5) % L) - L / 2) > 40;
    if (this.fresh || jump) Object.assign(this, { mode: 'stalk', rel: BEHIND, off: SIDE + WIDE, side: plan ? 0 : 1, fell: -1, hitT: 9, fresh: false, n: plan?.n }); // 剛開始或車子被送回去
    this.seen = s;
    const sp = Math.max(0, who.speed ?? 0);
    const run = smooth(2, 12, sp);
    const to = plan?.to ?? 99;
    const struck = plan && this.n !== undefined && plan.n !== this.n; // 就是現在
    this.n = plan?.n;
    this.hitT += dt;
    const rel = (at) => ((at - s + L * 1.5) % L) - L / 2;

    // 牠在哪裡
    const was = this.rel;
    if (this.mode === 'stalk') {
      const want = lerp(BEHIND + 2.2 * Math.sin(t * 0.9) + Math.sin(t * 2.3), CHASE, smooth(6.6, 3.7, to)); // 一直待在鏡頭後面：這時候只看得到影子，一下近一下遠
      this.rel += (want - this.rel) * (1 - Math.exp(-dt * 1.9));
      this.off += (SIDE + WIDE - this.off) * (1 - Math.exp(-dt * 3));
      const land = ((s + sp * to + AHEAD) / L) % 1;
      const free = to < RUSH + SWERVE && to > LEAP + 0.9 && (land < GAP[0] || land > GAP[1]) && this.#fits(s + sp * Math.max(0, to - RUSH), -14, sp * Math.min(to, RUSH) + AHEAD + 12);
      // 平常就跟在你正後方；要衝出來了，先往左邊繞，影子也跟著滑到左邊
      this.side = clamp(this.side + (dt / 1.05) * (free || !plan || this.rel > -13 ? 1 : -1), 0, 1);
      if (free && to < RUSH && this.side > 0.97) { // 一定要先繞到左邊，才不會從鏡頭中間穿過去
        this.mode = 'rush';
        this.from = this.rel;
        this.t0 = to;
        this.cue = 'roar';
      }
    } else if (this.mode === 'rush') {
      this.side = Math.min(1, this.side + dt * 3);
      this.off = SIDE + WIDE * (1 - smooth(-3, 5, this.rel)); // 經過鏡頭旁邊的時候讓開一點，手也先收著
      this.rel = lerp(this.from, 9.5 + 2 * Math.sin(t * 1.9), ease((this.t0 - to) / Math.min(1.35, this.t0 - LEAP - 0.2))); // 衝上來之後就在旁邊一起跑，一直盯著你
      if (to < LEAP) {
        this.mode = 'leap';
        this.a0 = s + this.rel;
        this.off0 = this.off;
        this.a1 = this.#spot(s + sp * to + AHEAD);
        this.leapT = Math.max(0.2, to);
      }
    }
    if (this.mode === 'leap') {
      const k = clamp(1 - to / this.leapT, 0, 1);
      this.rel = rel(lerp(this.a0, this.a1, struck ? 1 : k));
      this.off = lerp(this.off0, SLAM, ease(struck ? 1 : k));
    }
    if (struck) {
      this.hitT = 0;
      this.cue = 'slam';
      if (this.mode === 'leap') {
        this.mode = 'down';
        if (plan.n % 5 === 4) (this.fell = 0), (this.thump = true); // 偶爾落地沒站穩，趴在地上
      } else this.mode = 'stalk';
    }
    if (this.mode === 'down') {
      this.rel = rel(this.a1);
      if (this.rel < 9) this.off += (SIDE - this.off) * (1 - Math.exp(-dt * 7)); // 你要從旁邊開過去了：身體收回去，才不會擋住鏡頭
      if (this.rel < -15 || this.rel > 60 || (this.hitT > 3.4 && to < RUSH + 0.6)) Object.assign(this, { mode: 'stalk', fell: -1 }); // 開過去了：繼續跟在後面
    }
    if (this.fell >= 0) this.fell += dt;
    const at = s + this.rel;
    const own = clamp(sp + (this.rel - was) / Math.max(dt, 1e-3), 0, 60); // 牠自己跑多快
    const pace = this.mode === 'down' ? 0 : this.mode === 'leap' ? 0.15 : smooth(2, 12, own);

    // 影子和心跳：拍下去之前最可怕
    const T = plan?.T ?? 0;
    const live = smooth(0.8, 3, T) * (plan ? 1 : 0);
    const close = smooth(6.8, 3.6, to); // 越來越近
    const hid = this.mode === 'stalk';
    const fear = live * (hid ? 0.16 + 0.84 * close : this.mode === 'down' ? 0.5 * smooth(1.6, 0.2, this.hitT) : 1);
    this.dread += (fear * run - this.dread) * (1 - Math.exp(-dt * (fear > this.dread ? 2.6 : 1.3)));
    const creep = 0.6 + 0.09 * Math.sin(t * 0.9) + 0.04 * Math.sin(t * 2.3);
    const up = this.mode === 'leap' ? clamp(1 - to / this.leapT, 0, 1) : 0;
    const over = live * (hid ? lerp(creep, 1, close) : this.mode === 'rush' ? 1 : this.mode === 'leap' ? 1 - smooth(0.15, 0.55, up) : 0); // 跳起來以後，影子縮回腳底下那一塊
    this.over += (over - this.over) * (1 - Math.exp(-dt * (over > this.over ? 3.2 : this.mode === 'leap' ? 14 : 4.5)));
    const claw = hid ? smooth(1.15, 0.28, to) * (1 - smooth(0.1, 0, to)) : 0;
    this.claw += (claw - this.claw) * (1 - Math.exp(-dt * (claw > this.claw ? 9 : 26)));
    this.mid += ((who.off ?? 0) * 0.6 - this.mid) * (1 - Math.exp(-dt * 3)); // 牠一直追著你，你往哪邊牠就往哪邊
    if ((this.beatT -= dt) < 0 && this.dread > 0.42) {
      this.beat = true;
      this.beatT = lerp(0.95, 0.52, this.dread);
    }

    // 站在哪裡：貼著左邊的地面。高架鐵軌旁邊踩著廢墟，頭和手剛好高過路面
    const a = sim.track.at(((at % L) + L) % L, 0, {});
    const road = a.y;
    const w0 = a.w;
    const lat = (away) => lerp(this.mid, -(w0 + this.off + away), ease(this.side));
    sim.track.at(((at % L) + L) % L, lat(0), a);
    // 車子貼著左邊開、或剛好在彎道內側的時候，鏡頭會離牠很近：看真正的距離再讓開一點，才不會整個畫面都是牠的手
    const room = hid ? 0 : clamp(CLEAR - Math.hypot(cam.x - a.x, cam.z - a.z), 0, 6);
    this.away += (room - this.away) * (1 - Math.exp(-dt * (room > this.away ? 12 : 2.5)));
    if (this.away > 0.01) sim.track.at(((at % L) + L) % L, lat(this.away), a);
    const land = sim.waves.terrain(a.x, a.z);
    this.low += ((this.mode === 'leap' || this.mode === 'down' ? 2.2 : 6.6) - this.low) * (1 - Math.exp(-dt * 7)); // 拍地板的時候要爬上來，才看得到臉、拍得到路
    const gy = Math.max(land, road - this.low);
    // 步伐：快的時候一秒三步
    const old = Math.floor(this.ph);
    this.ph += pace * clamp(own / 15, 1.5, 3) * dt;
    const step = Math.floor(this.ph) !== old && this.mode !== 'leap';
    const w = this.ph * Math.PI;
    const air = Math.abs(Math.sin(w)) * pace;
    const d = v.set(a.x, gy + 5, a.z).distanceTo(cam);
    const near = clamp(1 - (Math.min(d, 24 + Math.abs(this.rel)) - 12) / 62, 0, 1);
    if (step) hit = (0.1 + 0.9 * near ** 1.5) * (hid ? lerp(0.2, 0.62, close) : 0.75); // 跟在後面的時候只有悶悶的腳步聲，畫面不能整圈一直震

    const { group: g, top, hips, legs, arms, eyes } = this;
    g.position.set(a.x, gy - 0.15, a.z);
    // 跳起來、拍下去的那幾個關鍵動作
    const fly = this.mode === 'leap' ? clamp(1 - to / this.leapT, 0, 1) : 0;
    const h = this.hitT;
    const down = this.mode === 'down' && this.fell < 0;
    // 雙手按在地上，再補兩下：舉起來一點、拍下去（時間跟餘震一樣）
    const again = down ? 0.55 * bell((h - 0.3) / (AFTER[0][0] - 0.3)) + 0.4 * bell((h - 0.95) / (AFTER[1][0] - 0.95)) : 0;
    const pass = down ? smooth(-3, 6, this.rel) : 1; // 你正要從牠旁邊開過去：手先收回來，才不會擋在鏡頭前面
    const pound = down ? (1 - smooth(1.6, 2.3, h)) * (1 - again) * pass : 0;
    const reach = this.mode === 'leap' ? smooth(0.02, 0.45, fly) : 0; // 雙手舉過頭
    // 轉過來看車子：上半身轉，腳繼續跑。拍地板的時候整隻斜斜地對著路
    const face = Math.atan2(cam.x - a.x, cam.z - a.z) - a.yaw;
    const wrap = this.turn + Math.atan2(Math.sin(face - this.turn), Math.cos(face - this.turn)); // 從現在的方向接著轉，彎道上才不會突然轉錯邊
    const seen = this.rel > -4 && this.fell < 0;
    const look = !seen ? 0 : clamp(wrap + 0.22, -3.7, 3.7);
    this.turn += (look - this.turn) * (1 - Math.exp(-dt * (this.mode === 'leap' ? 9 : 5))); // 跳起來的時候在空中轉過來，面對著大家拍下去
    const back = smooth(1.2, 2.1, Math.abs(this.turn)); // 已經整個轉過來面對後面了
    const idle = 1 - pace;
    const beat = t * 2.1;
    let pitch = 0.3 * pace * (1 - 0.8 * back); // 駝著背往前撲
    let roll = 0.13 * Math.sin(w) * pace + 0.04 * Math.sin(beat) * idle;
    let lift = air * 0.42;
    let wave = 1;
    let kick = 0;
    if (this.mode === 'leap') {
      lift = 1.35 * bell(fly * 0.94 + 0.03);
      pitch = lerp(-0.12, 0.4, smooth(0.6, 1, fly));
    }
    if (down) {
      const q = h < 0.5 ? Math.exp(-h * 7) * Math.cos(h * 26) : 0; // 砸下去彈一下
      pitch = 0.62 * pound + 0.1 * q * pound;
      lift = -0.5 * pound + 0.1 * q;
      roll *= 1 - pound;
    }
    if (this.fell >= 0) {
      const f = this.fell;
      const flat = smooth(0, 0.16, f) * (1 - smooth(1.15, 1.8, f));
      pitch = lerp(0.6, 1.42, smooth(0, 0.16, f)) * flat - 0.1 * smooth(1.15, 1.8, f);
      roll = 0.12 * Math.sin(f * 9) * smooth(1.5, 1.9, f) * Math.exp(-(f - 1.5));
      lift = 0.3 * bell(f / 0.3) - 0.32 * smooth(1.15, 1.8, f); // 坐在地上揉頭
      kick = flat;
      wave = 1 - flat * 0.6;
      if (this.thump && f > 0.5) (this.thump = false), (this.cue ??= 'fall');
    }
    hips.position.y = lift;
    hips.rotation.set(pitch, 0, roll);
    const body = this.mode === 'leap' ? lerp(0.25, 0.9, ease(fly * 1.3)) : down ? 0.9 : 0.25;
    g.rotation.set(0, a.yaw + body * this.turn, 0); // 整隻也斜一點
    top.rotation.set(down ? lerp(0.2, -0.42, pound) : this.fell < 0 ? 0.24 * back * (1 - reach) : 0, (1 - body) * this.turn, 0, 'YXZ'); // 低下頭來盯著你
    const sq = 1 - 0.09 * (1 - air) * pace - 0.02 * Math.sin(beat) * idle - (down ? 0.2 * Math.exp(-h * 9) : 0) + 0.08 * bell(fly); // 落地壓扁一點
    top.scale.set(1 + (1 - sq) * 0.6, sq, 1 + (1 - sq) * 0.6);
    legs.forEach((m, i) => m.rotation.set((i ? -1 : 1) * Math.cos(w) * 0.95 * pace - 0.7 * bell(fly) + (down ? -pitch * 0.8 : 0) + kick * (0.5 + 0.5 * Math.sin(t * 17 + i * 3.1)) + (this.fell > 1.4 ? -1.3 * smooth(1.4, 1.9, this.fell) : 0), 0, 0));
    // 手：外面那隻跟著跑步擺，靠路的那隻高高舉起來，往車子這邊一抓一抓；跳起來時兩隻一起舉過頭，落地砸下去
    const grab = (t * 0.85) % 1;
    const swipe = grab < 0.45 ? smooth(0, 0.45, grab) : 1 - smooth(0.45, 0.62, grab); // 慢慢舉起來，很快地抓下去
    const mad = this.fell < 0 && seen && ((this.mode === 'rush' && this.rel > 2.5) || (down && h > 0.9 && this.rel > 6)) ? 1 : 0;
    this.mad += (mad - this.mad) * (1 - Math.exp(-dt * 5));
    arms.forEach((m, i) => {
      const e = i ? -1 : 1;
      const r = this.mad * (i ? 1 - 0.35 * back : back); // 轉過來之後兩隻手都舉起來，靠路的那隻舉得更高
      const tuck = hid ? 1 : this.mode === 'rush' ? 1 - smooth(0, 5, this.rel) : 1 - pass;
      const free = -0.35 - 0.9 * Math.sin(w + (i ? 0 : Math.PI)) * pace;
      const spread = (0.5 + 0.25 * idle + 0.12 * Math.sin(beat + i)) * (1 - 0.7 * tuck);
      let x = lerp(free, -1.15 - 1.35 * swipe, r);
      let z = lerp(spread, 0.95 + 0.75 * swipe, r) * wave;
      x = lerp(x, -2.95, reach);
      z = lerp(z, 0.34, reach);
      x = lerp(x, -0.72, pound);
      z = lerp(z, 0.12, pound);
      m.rotation.set(x + kick * -1.2, 0, e * z + e * kick * 1.1);
    });
    this.pose += ((hid ? 0 : 1) - this.pose) * (1 - Math.exp(-dt * 6));
    this.#shadow(s, a, w, lift, roll, pace);
    const b = (t * 0.27) % 1;
    const lid = this.fell > 0.1 && this.fell < 1.8 ? 0.12 : b < 0.02 && hid ? Math.abs(b / 0.01 - 1) : 1;
    eyes.scale.set(1, 0.1 + 0.9 * lid, 1);
    const hide = hid && !this.#fits(s, this.rel, this.rel);
    g.visible = !hide && d < 260 && !(hid && (plan ? this.rel < -12 : this.side < 0.6)); // 比賽中躲在鏡頭後面的時候不用畫，手機省力
    this.shade.visible = g.visible && land > gy - 0.5;
    this.shade.position.set(a.x, gy + 0.06, a.z);
    const far = clamp(lift / 1.35, 0, 1);
    this.shade.scale.setScalar(K * (3.6 - 0.9 * air + 1.6 * far));
    this.shade.material.uniforms.uA.value = 1 - 0.3 * air - 0.45 * far;
    this.at = a;
    this.ground = gy;
    this.near = near;
    if (struck) {
      // 震央：拍在路邊；只有影子的時候在車子正後方
      const q = this.mode === 'down' ? sim.track.at((((at + 3) % L) + L) % L, -(a.w - 0.5), {}) : sim.track.at((((s - 7) % L) + L) % L, 0, {});
      this.epi = { x: q.x, y: q.y, z: q.z, shown: this.mode === 'down' };
      return 1;
    }
    return hit;
  }

  /**
   * 牠的影子：後面像有一盞很低的燈照著牠，影子從牠的腳底下長出來，往前倒在你的路上，越遠拉得越長。
   * 布是整條賽道先鋪好的（路面＋兩邊的草地），之後只告訴顯示卡牠站在哪裡、面向哪裡、手舉多高，手機不用每格重算。
   */
  #cast() {
    const { sim, L } = this;
    const n = (this.rows = Math.round(L / 2));
    const step = L / n;
    const torn = sim.map.torn ?? [];
    const [P, E, I] = [[], [], []];
    const o = {};
    const q = {};
    for (let i = 0; i <= n + SPAN; i++) {
      const s = (i % n) * step;
      sim.track.at(s, 0, o);
      const { w, y, tx, tz } = o;
      sim.track.at(s + 2, 0, q);
      const turn = ((q.tx - tx) * -tz + (q.tz - tz) * tx) / 2; // 往右彎是正的
      const see = torn.some(([a, b]) => s > a * L - 1.5 && s < b * L + 1.5) ? 0 : 1;
      const put = (x, land, e) => {
        if (x * turn > 0) x = Math.sign(x) * Math.min(Math.abs(x), 0.8 / Math.abs(turn)); // 彎道內側不要摺在一起
        sim.track.at(s, x, q);
        const h = land ? sim.waves.terrain(q.x, q.z) + 0.16 : q.y + 0.05;
        return [q.x, h, q.z, e * see, x];
      };
      for (const e of [-1, 1]) {
        let was = put(e * (w + 0.5), false, 1);
        const row = [was];
        for (const [d, k] of e < 0 ? [[1.8, 1], [5, 1], [10, 1], [16, 0]] : [[1.8, 1], [5, 0.7], [9, 0]]) {
          let c = put(e * (w + d), true, k);
          if (Math.abs(c[1] - was[1]) > 0.6 + 1.1 * Math.abs(c[4] - was[4]) || c[1] < y - 5) c = [was[0], was[1], was[2], 0, was[4]]; // 高架旁邊是空的：到路邊就收起來
          row.push((was = c));
        }
        if (e < 0) row.reverse();
        for (const c of row) P.push(c[0], c[1], c[2]), E.push(c[3]);
      }
    }
    for (let i = 0; i < n + SPAN; i++) for (let c = 0; c < COLS - 1; c++) { const a = i * COLS + c; I.push(a, a + COLS, a + 1, a + 1, a + COLS, a + COLS + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 1));
    g.setIndex(I);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
        uniforms: { uA: { value: 0 }, uF: { value: new THREE.Vector4() }, uS: { value: 1 }, uLift: { value: 0 }, uLean: { value: 0 }, uC: { value: 1 }, uH: { value: new THREE.Vector4() }, uLeg: { value: new THREE.Vector2() }, uQuake: U.uQuake },
        // uF：腳的位置 x、z，影子倒的方向 x、z
        vertexShader: `attribute float aE; uniform vec4 uF; varying vec3 vR; ${QUAKE_GLSL} void main() { vec3 w = position; vec2 q = w.xz - uF.xy; vR = vec3(dot(q, vec2(-uF.w, uF.z)), dot(q, uF.zw), aE); w.y += quakeTop(w.xz); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec3 vR; uniform float uA, uS, uLift, uLean, uC; uniform vec4 uH; uniform vec2 uLeg;
          float cap(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return length(q - d * h) - mix(r0, r1, h); }
          float arm(vec2 p, float sd, vec2 h) {
            vec2 a = vec2(2.8 * sd, 7.6), n = normalize(h - a), t = vec2(-n.y, n.x);
            float d = cap(p, a, h, 1.0, 0.85);
            for (float i = -1.5; i < 2.0; i += 1.0) d = min(d, cap(p, h, h + n * (3.6 - abs(i) * 0.7) + t * i, 0.36, 0.03));
            return d;
          }
          void main() {
            float far = vR.y * uS - uLift; // 離腳多遠（uS 越大影子越短，離地的時候影子往前跑）
            float s = far - 7.0, y = 26.0 * (1.0 - 9.0 / max(s, 1.5)) - 0.8; // 低低的燈：越前面拉得越長、越寬
            vec2 p = vec2(vR.x / pow(max(s, 7.0) / 12.0, 0.36) - uLean * clamp(y, 0.0, 18.0), y);
            float d = max((length(vec2(p.x, max(p.y - 9.0, 0.0)) / vec2(3.4, 5.0)) - 1.0) * 3.4, (8.0 - far) * 0.5); // 圓圓的頭和身體
            float k = max(abs(uC), 0.35);
            d = min(d, cap(vec2(abs(p.x), p.y), vec2(2.1 * k, 12.4), vec2(3.0 * k, 17.9 - 1.4 * step(0.0, p.x * uC)), 0.9, 0.05));
            d = min(d, min(arm(p, -uC, uH.xy), arm(p, uC, uH.zw)));
            vec2 g = vec2(vR.x, far * 0.6); // 腳
            d = min(d, min(cap(g, vec2(-1.8 * uC, uLeg.x), vec2(-1.6, 7.0), 1.15, 1.5), cap(g, vec2(1.8 * uC, uLeg.y), vec2(1.6, 7.0), 1.15, 1.5)));
            float soft = mix(0.10, 0.34, clamp(far / 42.0, 0.0, 1.0)); // 腳邊清楚，越遠越糊
            gl_FragColor = vec4(0.020, 0.012, 0.045, smoothstep(soft, -soft, d) * 0.72 * vR.z * smoothstep(0.0, 0.25, uA));
          }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 3;
    m.visible = false;
    return m;
  }

  /** a：腳站在哪裡；w：跑步的節奏。本尊怎麼動，影子就怎麼動 */
  #shadow(s, a, w, lift, lean, pace) {
    const { cast: m, sim, L, o, rel } = this;
    m.visible = this.over > 0.03;
    if (!m.visible) return;
    const u = m.material.uniforms;
    // 影子永遠往你這邊倒：在背後就從後面蓋過來，從旁邊超車的時候就橫著掃過你的車
    const by = smooth(CHASE, 7, rel);
    sim.track.at((((s + lerp(9, 3.5, by)) % L) + L) % L, this.mid, o);
    const d = Math.hypot(o.x - a.x, o.z - a.z) || 1;
    const [dx, dz] = [(o.x - a.x) / d, (o.z - a.z) / d];
    u.uF.value.set(a.x, a.z, dx, dz);
    u.uA.value = this.over;
    u.uS.value = 1 + 0.6 * by; // 衝到旁邊的時候影子短一點，才看得到整隻
    u.uLift.value = lift * 4;
    u.uLean.value = lean;
    const c = (u.uC.value = Math.cos(a.yaw + this.turn - Math.atan2(dx, dz)));
    const hand = this.arms.map((m, i) => {
      const [x, z] = [m.rotation.x, Math.abs(m.rotation.z)];
      const real = Math.atan2(-Math.cos(z) * Math.cos(x), 0.15 + Math.sin(z));
      const grab = lerp(0.78 + 0.34 * Math.sin(w + i * Math.PI) * (0.35 + 0.65 * pace), 1.3, this.claw); // 躲在後面的時候兩隻手輪流往前抓，一步抓一下；要拍了就一起舉高
      const k = lerp(grab, real, this.pose);
      const side = (i ? 1 : -1) * c;
      return [side * (2.8 + 6.2 * Math.cos(k)), 7.6 + 6.6 * Math.sin(k)];
    });
    u.uH.value.set(...hand[0], ...hand[1]);
    u.uLeg.value.set(2.4 * Math.max(0, Math.sin(w)) * pace, 2.4 * Math.max(0, -Math.sin(w)) * pace);
    m.geometry.setDrawRange((Math.floor(((((s - 14) % L) + L) % L) / (L / this.rows)) % this.rows) * (COLS - 1) * 6, SPAN * (COLS - 1) * 6);
  }
}

/** 又大又低的月亮：上面的坑剛好像一張空洞的臉，一直看著你。顏色跟著時段走（紅月亮那一版是紅的） */
export function moon(dir, r = 84) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2 * r, 3.2 * r),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, uniforms: { uNight: U.uNight, uNoise: U.uNoise, uGlow: U.uGlow },
      vertexShader: 'varying vec2 vU; void main() { vU = (uv * 2.0 - 1.0) * 1.6; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }',
      fragmentShader: /* glsl */ `
        varying vec2 vU; uniform float uNight; uniform vec3 uGlow; uniform sampler2D uNoise;
        float pit(vec2 c, vec2 r, float e) { return smoothstep(1.0 + e, 1.0 - e, length((vU - c) / r)); }
        void main() {
          float d = length(vU), body = smoothstep(1.0, 0.985, d);
          float n = texture2D(uNoise, vU * 0.16 + 0.3).r, n2 = texture2D(uNoise, vU * 0.55 + 0.1).b;
          vec3 c = mix(uGlow, vec3(1.0, 0.99, 0.94), 0.35) * (0.62 + 0.62 * n) * (1.0 - 0.28 * d * d);
          float e = 0.20 + 0.25 * (n2 - 0.5);
          float f = pit(vec2(-0.34, 0.18), vec2(0.23, 0.27), e) + pit(vec2(0.36, 0.14), vec2(0.20, 0.24), e) + 0.8 * pit(vec2(0.03, -0.14), vec2(0.07, 0.10), e);
          vec2 q = vU - vec2(0.0, -0.42 - 0.10 * vU.x + 0.16 * vU.x * vU.x); // 歪歪的嘴
          f += smoothstep(0.50, 0.42, abs(q.x)) * smoothstep(0.085, 0.035, abs(q.y)) * (0.45 + 0.55 * step(0.34, abs(fract(q.x * 5.5) - 0.5) + 0.16));
          f += 0.35 * (pit(vec2(-0.62, 0.58), vec2(0.13), e) + pit(vec2(0.66, -0.46), vec2(0.15), e) + pit(vec2(-0.66, -0.40), vec2(0.10), e) + pit(vec2(0.16, 0.74), vec2(0.11), e));
          c *= 1.0 - 0.66 * min(f, 1.0);
          float halo = pow(max(0.0, 1.0 - (d - 0.96) / 0.62), 2.2) * (1.0 - body) * 0.34;
          gl_FragColor = vec4(mix(uGlow, c, body), max(body * (0.70 + 0.30 * uNight), halo));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 6;
  const at = dir.clone().multiplyScalar(620);
  m.userData.tick = (cam) => (m.position.copy(cam).add(at), m.lookAt(cam));
  return m;
}
