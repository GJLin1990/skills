// 三張陸地地圖的佈景：什麼東西放在哪裡。擺放前都先問過賽道，離路面和水太近就不放。
import { along, arc } from '../sim/bloom.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAND_SIZE } from '../sim/land.js';
import { lerp, mulberry, noise2, smooth } from '../sim/world.js';
import { patchMaterial } from './env.js';
import { canvasTexture, mat4 } from './kit.js';
import { model, paint, solidMaterial } from './solid.js';
import { shore } from './ground.js';
import { span } from './sewer.js';
import { well, WELL } from './shaft.js';
import { GATE } from './helix.js';
import { huadong } from './huadong.js';
import { egypt } from './egypt.js';
import { ruins } from './ruins.js';
import { snow } from './snow.js';

const HALF = LAND_SIZE / 2;
const C = (h) => new THREE.Color(h);
const pick = (rnd, a) => a[(rnd() * a.length) | 0];

/** 大量重複的道具：每一件各自依「看起來多大」決定精緻度，畫面外的不送進顯示卡 */
export class Scatter {
  constructor(q) {
    this.q = q;
    this.map = new Map();
    this.sets = [];
    this.group = new THREE.Group();
    this.turn = 0;
  }

  /** tiny：小東西，超過這個距離不畫。box：[寬, 高, 深]，更遠時換成方塊樓 */
  add(id, x, y, z, yaw = 0, k = 1, color = null, { tiny = 0, box = null, sy = 1, rx = 0, rz = 0, mat = null } = {}) {
    let l = this.map.get(id);
    if (!l) this.map.set(id, (l = { id, tiny, box, mat, list: [] }));
    l.list.push([mat4(x, y, z, rx, yaw, rz, k, k * sy, k), color ?? WHITE, k]);
  }

  build(facade) {
    const lv = this.q.level;
    const c = new THREE.Vector3();
    for (const { id, tiny, box, list, mat = null } of this.map.values()) {
      const n = list.length;
      const [g0, g1, g2] = [0, 1, 2].map((l) => model(id, l).geo);
      const M = mat ?? solidMaterial();
      const mk = (geo, m) => {
        const o = new THREE.InstancedMesh(geo, m, n);
        o.name = id;
        o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        o.instanceColor.setUsage(THREE.DynamicDrawUsage);
        o.frustumCulled = false;
        o.matrixAutoUpdate = false;
        o.receiveShadow = true;
        o.castShadow = !tiny;
        o.count = 0;
        this.group.add(o);
        return o;
      };
      if (!g0.boundingSphere) g0.computeBoundingSphere();
      const bs = g0.boundingSphere;
      const S = { M: new Float32Array(n * 16), C: new Float32Array(n * 3), P: new Float32Array(n * 4), n, lod: [null, null, null, null] };
      list.forEach(([m, col, k], i) => {
        m.toArray(S.M, i * 16);
        S.C.set([col.r, col.g, col.b], i * 3);
        c.copy(bs.center).applyMatrix4(m);
        S.P.set([c.x, c.y, c.z, bs.radius * k], i * 4);
      });
      if (lv > 0 || g2 === g0) S.lod[0] = mk(g0, M);
      if (g1 !== g0) S.lod[1] = mk(g1, M);
      if (g2 !== g1 && g2 !== g0) S.lod[2] = mk(g2, M);
      if (box && facade) {
        S.lod[3] = mk(facade.geo(box), facade.mat);
        S.lod[3].castShadow = false;
      }
      S.up = !S.lod[1] && S.lod[0] && g0.index.count < 5400; // 沒有中景版的小東西，中距離直接用原版
      S.low = S.lod[2] ? 2 : S.lod[1] ? 1 : 0;
      S.far = tiny ? tiny * [0.6, 0.85, 1.15][lv] : 1e9;
      this.sets.push(S);
    }
    this.map.clear();
    return this.group;
  }

  /** 陰影烘焙那一幀：全部用簡化版投影 */
  all() {
    for (const S of this.sets) {
      for (const o of S.lod) if (o) o.count = 0;
      const o = S.lod[S.low];
      o.instanceMatrix.array.set(S.M);
      o.instanceColor.array.set(S.C);
      this.#flush(o, S.n);
    }
  }

  #flush(o, n) {
    o.count = n;
    o.visible = n > 0;
    if (!n) return;
    for (const [a, k] of [[o.instanceMatrix, 16], [o.instanceColor, 3]]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * k);
      a.needsUpdate = true;
    }
  }

  /** 每幀只整理四分之一的種類；full：鏡頭跳接時全部重來 */
  update(cam, full = false) {
    const p = cam.position;
    const lv = this.q.level;
    const near = [0.55, 0.75, 1.15][lv];
    const boxAt = [80, 110, 165][lv];
    cam.updateMatrixWorld();
    PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    FR.setFromProjectionMatrix(PV);
    const pl = FR.planes;
    const { spot } = this;
    if (!!spot !== this.had) full = true;
    this.had = !!spot;
    if (!this.last || p.distanceToSquared(this.last) > 100 || cam.quaternion.dot(this.lq) < 0.985) full = true;
    // 四幀才輪到一次：轉彎時要照轉的速度多備一點，不然畫面邊緣的東西會突然冒出來
    const spin = full ? 0 : Math.min(0.2, 2 * Math.acos(Math.min(1, Math.abs(cam.quaternion.dot(this.lq)))) * 6);
    (this.last ??= new THREE.Vector3()).copy(p);
    (this.lq ??= new THREE.Quaternion()).copy(cam.quaternion);
    this.turn = (this.turn + 1) % 4;
    for (let k = 0; k < this.sets.length; k++) {
      if (!full && k % 4 !== this.turn) continue;
      const S = this.sets[k];
      const { P, M, C: K, lod } = S;
      const cnt = [0, 0, 0, 0];
      for (let i = 0; i < S.n; i++) {
        const j = i * 4;
        const x = P[j];
        const y = P[j + 1];
        const z = P[j + 2];
        const r = P[j + 3];
        if (this.hide && (this.hide > 0 ? y > LID : y < LID - 3)) continue; // 在地底就不畫地面上的，反過來也是
        let d = Math.sqrt((x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2);
        const at = spot ? Math.hypot(x - spot.x, z - spot.z) : 1e9; // 命中小視窗旁邊的東西也要畫
        if (at < 40 && at < d) d = at + 6;
        if (d - r > S.far || d > r * 260 + 40) continue;
        let out = false;
        for (let q = 0; q < 4 && !out; q++) out = pl[q].normal.x * x + pl[q].normal.y * y + pl[q].normal.z * z + pl[q].constant < -(r + 3.5 + Math.min(d, 220) * spin);
        if (out && at > 40) continue;
        const e = (d - r) / near;
        let l = lod[3] && d > boxAt ? 3 : e < 6 + 2.4 * r ? 0 : e < 15 + 3.6 * r ? 1 : 2;
        if (l === 1 && S.up) l = 0;
        while (l < 3 && !lod[l]) l = l < S.low ? l + 1 : S.low;
        const o = lod[l];
        const c = cnt[l]++;
        const A = o.instanceMatrix.array;
        for (let q = 0; q < 16; q++) A[c * 16 + q] = M[i * 16 + q];
        const B = o.instanceColor.array;
        B[c * 3] = K[i * 3];
        B[c * 3 + 1] = K[i * 3 + 1];
        B[c * 3 + 2] = K[i * 3 + 2];
      }
      for (let l = 0; l < 4; l++) if (lod[l] && (cnt[l] || lod[l].count)) this.#flush(lod[l], cnt[l]);
    }
  }
}
const LID = -3.5;
const PV = new THREE.Matrix4();
const FR = new THREE.Frustum();
const WHITE = C('#ffffff');

/** 遠景方塊樓：窗戶用著色器畫，一棟只有 12 個三角形 */
export function facades() {
  const mat = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.6 }), {
    key: 'facade',
    // 法線和亂數種子一定要 flat：內插會帶進每個像素不同的誤差，亂數把它放大成滿窗雜點
    vertPars: 'attribute vec3 aP, aD; varying vec3 vP; flat varying vec3 vNl, vD; flat varying float vSeed;',
    vert: 'vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vP = aP * sc; vD = aD * sc; vNl = normal; vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.071);',
    fragPars: 'varying vec3 vP; flat varying vec3 vNl, vD; flat varying float vSeed; float gLit; float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    color: /* glsl */ `{
      gLit = 0.0;
      if (abs(vNl.y) < 0.5) {
        // 窗格照這棟樓實際的寬高排，角落不會切到半扇窗，樓頂留一圈女兒牆
        float W = abs(vNl.x) > 0.5 ? vD.z : vD.x, n = max(2.0, floor(W / 2.3 + 0.5));
        vec2 g = vec2(((abs(vNl.x) > 0.5 ? vP.z : vP.x) / W + 0.5) * n, vP.y / 3.0);
        vec2 f = fract(g);
        float wall = step(3.4, vP.y) * step(floor(g.y) * 3.0 + 3.0, vD.y - 0.8);
        float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.26, f.y) * step(f.y, 0.80) * wall;
        float on = step(hash2(floor(g) + floor(vSeed * 57.0) + floor(vNl.x * 3.0 + vNl.z + 0.5)), 0.26);
        // 窗戶小到只剩一兩個像素時，改用整面牆的平均亮度，遠處才不會一直閃
        vec2 pw = fwidth(g);
        float far = smoothstep(0.30, 0.95, max(pw.x, pw.y));
        win = mix(win, 0.35 * wall, far);
        on = mix(on, 0.26, far);
        vec3 base = diffuseColor.rgb * (0.82 + 0.18 * step(0.05, f.y));
        base = mix(base, base * 1.35, step(vD.y - 0.5, vP.y));
        diffuseColor.rgb = mix(base, mix(vec3(0.16, 0.25, 0.33), vec3(1.0, 0.76, 0.42), on * (0.25 + 0.6 * uNight)), win);
        gLit = win * on;
        if (vP.y < 3.4) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.72, 0.40), 0.35); gLit = 0.25; }
      } else diffuseColor.rgb *= 0.75;
    }`,
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * gLit * (0.06 + 0.5 * uNight);',
  });
  const cache = {};
  return {
    mat,
    geo([w, h, d]) {
      return (cache[[w, h, d]] ??= (() => {
        const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
        const p = g.attributes.position.array;
        g.setAttribute('aP', new THREE.Float32BufferAttribute(Float32Array.from(p), 3));
        g.setAttribute('aD', new THREE.Float32BufferAttribute(Array.from({ length: p.length }, (_, i) => [w, h, d][i % 3]), 3));
        return g;
      })());
    },
  };
}

const SHOPS = ['鹽酥雞', '珍珠奶茶', '蚵仔煎', '地瓜球', '麵線', '豆花', '大雞排', '烤玉米', '木瓜牛奶', '刨冰', '章魚燒', '滷味', '撈金魚', '打彈珠', '射氣球', '車輪餅', '五金行', '小書局', '早餐店', '洗衣店', '理髮廳', '文具行', '玩具店', '照相館', '青草茶', '水果行', '麵包店', '雜貨店', '花店', '米店', '茶行', '眼鏡行'];
const TALL = ['熱炒', '旅社', '書局', '茶莊', '唱片', '冰果室', '電玩', '牙科'];
const SIGN = [['#e8402e', '#fff4d6'], ['#ffc02e', '#7a2413'], ['#1f8f7a', '#fff4d6'], ['#2f62c0', '#ffffff'], ['#ff6fa0', '#ffffff'], ['#fff4de', '#c4301c'], ['#7a3fc0', '#ffe48a'], ['#22252e', '#5ff0ff']];

/** 招牌：一張貼圖裝下所有字，每塊牌子取其中一格 */
export class Signs {
  constructor() {
    this.list = [];
    this.tall = [];
    this.tex = canvasTexture(1024, 1024, () => {});
    this.draw('sans-serif');
  }

  draw(font) {
    const g = this.tex.image.getContext('2d');
    const W = 256;
    const H = 80;
    SHOPS.forEach((s, i) => {
      const [bg, fg] = SIGN[(i * 5 + (i >> 3)) % SIGN.length];
      const [x, y] = [(i % 4) * W, (i >> 2) * H];
      g.fillStyle = bg;
      g.fillRect(x, y, W, H);
      g.strokeStyle = fg;
      g.lineWidth = 4;
      g.strokeRect(x + 7, y + 7, W - 14, H - 14);
      g.fillStyle = fg;
      g.font = `900 ${s.length > 3 ? 48 : 54}px ${font}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(s, x + W / 2, y + H / 2 + 3, W - 36);
    });
    TALL.forEach((s, i) => {
      const [bg, fg] = SIGN[(i * 3 + 7) % SIGN.length];
      const [x, y] = [i * 128, 640];
      g.fillStyle = bg;
      g.fillRect(x, y, 128, 384);
      g.strokeStyle = fg;
      g.lineWidth = 7;
      g.strokeRect(x + 10, y + 10, 108, 364);
      g.fillStyle = fg;
      g.font = `900 92px ${font}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      [...s].forEach((c, k) => g.fillText(c, x + 64, y + 192 + (k - (s.length - 1) / 2) * 112 * (s.length > 2 ? 0.95 : 1.15)));
    });
    this.tex.needsUpdate = true;
  }

  /** 橫招牌：中心、朝向、寬高 */
  flat(x, y, z, yaw, w, h, i) {
    i %= SHOPS.length;
    this.list.push([mat4(x, y, z, 0, yaw, 0, w, h, 1), [(i % 4) / 4, 1 - (((i >> 2) + 1) * 80) / 1024, 0.25, 80 / 1024]]);
  }

  /** 直招牌：從牆面伸出來，兩面都有字 */
  stick(x, y, z, yaw, w, h, i) {
    i %= TALL.length;
    const uv = [i / 8, 0, 1 / 8, 384 / 1024];
    this.list.push([mat4(x, y, z, 0, yaw, 0, w, h, 1), uv], [mat4(x, y, z, 0, yaw + Math.PI, 0, w, h, 1), uv]);
  }

  build() {
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ map: this.tex, emissive: '#ffffff', emissiveMap: this.tex, emissiveIntensity: 1, roughness: 0.5 }), {
      key: 'signs',
      vertPars: 'attribute vec4 aUv;',
      vert: 'vMapUv = uv * aUv.zw + aUv.xy; vEmissiveMapUv = vMapUv;',
      emissive: 'totalEmissiveRadiance *= 0.10 + 0.5 * uNight;',
    });
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('aUv', new THREE.InstancedBufferAttribute(new Float32Array(this.list.flatMap((l) => l[1])), 4));
    const m = new THREE.InstancedMesh(g, mat, this.list.length);
    this.list.forEach(([M], i) => m.setMatrixAt(i, M));
    m.computeBoundingSphere();
    this.mesh = m;
    return m;
  }
}

/** 所有地圖共用的擺放工具 */
export class Dresser {
  constructor(sim, ws, q) {
    Object.assign(this, { sim, ws, q, map: sim.map, land: sim.waves, track: sim.track, L: sim.track.length });
    this.s = new Scatter(q);
    this.rnd = mulberry(77);
    this.lamps = [];
    this.zones = []; // 地標佔用的圓：[x, z, 半徑]
    this.fans = [];
    this.wires = [];
    this.extra = [];
    this.o = {};
  }

  /** 離路邊、水邊、地標都夠遠嗎 */
  free(x, z, r = 0, road = 6) {
    if (Math.abs(x) > HALF - 4 || Math.abs(z) > HALF - 4) return false;
    const o = this.land.road(x, z, this.o);
    if (!o.under && o.dist - o.w < road + r) return false;
    if (this.ws.length && shore(this.ws, x, z) < r + 2) return false;
    return this.zones.every(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 > (c + r) ** 2);
  }

  y(x, z) {
    return this.land.terrain(x, z);
  }

  /** 這裡是隧道裡面或往地下的引道 */
  inside(u) {
    return [this.map.bore ?? this.map.tunnel, this.map.under].some((r) => r && u > r[0] - 0.002 && u < r[1] + 0.002);
  }

  /** 路邊的位置：d 是離路緣多遠，side 右正左負；yaw 面向賽道 */
  side(u, d, side) {
    const a = this.track.at(u * this.L, 0, {});
    const o = side * (a.w + d);
    const x = a.x - a.tz * o;
    const z = a.z + a.tx * o;
    return { x, z, y: this.y(x, z), yaw: Math.atan2(side * a.tz, -side * a.tx), head: a.yaw, tx: a.tx, tz: a.tz, w: a.w };
  }

  lamp(x, y, z, r, c) {
    const k = C(c).multiplyScalar({ city: 0.62, snow: 0.6 }[this.map.id] ?? 1);
    this.lamps.push({ x, y, z, r, c: [k.r, k.g, k.b] });
  }

  /** 一小群觀眾 */
  crowd(u0, u1, d = 5.2, gap = 1.5, rows = 2, side = 0) {
    const L = this.L;
    const cap = this.q.crowd / 150;
    for (const sd of side ? [side] : [-1, 1])
      for (let s = u0 * L; s < u1 * L; s += gap / cap)
        for (let r = 0; r < rows; r++) {
          const p = this.side(s / L, d + r * 1.25, sd);
          const o = this.land.road(p.x, p.z, this.o);
          if (o.dist < o.w + 4.2 || (this.ws.length && shore(this.ws, p.x, p.z) < 1.5)) continue;
          const j = this.rnd() * 0.7;
          this.fans.push([p.x + p.tx * j, p.y, p.z + p.tz * j, p.yaw + (this.rnd() - 0.5) * 0.7, 0.95 + this.rnd() * 0.35]);
        }
  }

  /** 橫跨賽道的燈串 */
  string(u, y0, sag, id, n, k, col, r = 15) {
    const a = this.track.at(u * this.L, 0, {});
    const w = a.w + 3;
    const p = (t) => {
      const o = (t - 0.5) * 2 * w;
      return [a.x - a.tz * o, a.y + y0 - sag * (1 - (2 * t - 1) ** 2), a.z + a.tx * o];
    };
    for (let i = 0; i < 16; i++) this.wires.push(...p(i / 16), ...p((i + 1) / 16));
    for (let i = 0; i < n; i++) {
      const [x, y, z] = p((i + 0.5) / n);
      this.s.add(id, x, y - 0.42 * k, z, a.yaw, k, null, { tiny: 190 });
    }
    this.lamp(a.x, a.y + 3, a.z, r, col);
    return p;
  }
}

/* ------------------------------------------------------------ 螢火森林 */
const GREENS = ['#5f9e3c', '#74b146', '#4f9147', '#8abb4a', '#669f35'].map(C);
const FALLC = ['#e08a2e', '#d9622a', '#e8b03a', '#c9472a', '#a9b23c'].map(C);
const PINES = ['#3d8a55', '#2f7a50', '#4c9a5c'].map(C);

export function forest(d) {
  const { rnd, s, track, L, q } = d;
  // 千年樹洞與出口：洞口附近不長別的樹
  for (const [u, dx, r] of [[d.map.under[0], 11, 17], [d.map.under[1], -10, 15]]) {
    const m = track.at(u * L + dx, 0, {});
    d.zones.push([m.x, m.z, r]);
  }
  {
    const m = track.at(d.map.under[0] * L - 8, 0, {});
    d.lamp(m.x - m.tz * 9, m.y + 3, m.z + m.tx * 9, 20, '#ffb85a');
    d.lamp(m.x + m.tz * 9, m.y + 3, m.z - m.tx * 9, 20, '#ffb85a');
  }
  // 螺旋坡：巨木和整圈路的底下不長別的樹，牌樓與火把的位置也留空
  d.zones.push([d.map.helix.x, d.map.helix.z, 47]);
  for (const s0 of [GATE(d), d.map.drops[0] * L - 2]) {
    const m = track.at(s0, 0, {});
    for (const e of [-1, 1]) d.zones.push([m.x - m.tz * e * (m.w + 3.6), m.z + m.tx * e * (m.w + 3.6), 2.6]);
  }
  // 大樹爺爺：中央 S 彎內側的空地
  const big = [66, 22];
  d.zones.push([...big, 15]);
  s.add('bigtree', big[0], d.y(...big) - 0.4, big[1], Math.atan2(-1, 0.6), 1.35);
  d.lamp(big[0], d.y(...big) + 9, big[1], 34, '#ffb85a');
  // 起點：橡果營地
  for (const [u, dd, sd, id, k, dy] of [
    [0.0034, 11, 1, 'acornhouse', 1.25, 0], [0.0206, 10.5, 1, 'acornhouse', 1, 0.3], [0.9872, 11, -1, 'acornhouse', 1.1, -0.2], [0.97, 12, 1, 'acornhouse', 0.95, 0.4],
    [0.0112, 9, -1, 'tent', 1.3, 0.5], [0.0258, 10, -1, 'tent', 1.2, -0.4], [0.9966, 9, 1, 'tent', 1.25, 0.2], [0.9794, 9.5, -1, 'tent', 1.15, 0.2],
    [0.018, 8.2, -1, 'campfire', 1.4, 0], [0.9914, 8, 1, 'campfire', 1.4, 0], [0.0309, 8, 1, 'logpile', 1.1, 0.3], [0.964, 8, -1, 'logpile', 1.1, -0.3],
    [0.1761, 13, 1, 'acornhouse', 1.2, 0.2], [0.2835, 13, -1, 'tent', 1.3, 0], [0.2887, 9, -1, 'campfire', 1.3, 0], [0.6736, 12, 1, 'acornhouse', 1.1, 0], [0.8437, 12, 1, 'acornhouse', 1.15, 0],
  ]) {
    const p = d.side(u, dd, sd);
    if (!d.free(p.x, p.z, 0, 5)) continue;
    s.add(id, p.x, p.y - 0.08, p.z, p.yaw + dy, k);
    if (id !== 'logpile') d.lamp(p.x, p.y + 1, p.z, id === 'campfire' ? 17 : 13, id === 'campfire' ? '#ff8a35' : '#ffc46a');
    d.zones.push([p.x, p.z, id === 'acornhouse' ? 4.5 : 2.6]);
  }
  for (const [u, sd] of [[0.0447, -1], [0.11, 1], [0.1847, -1], [0.2577, 1], [0.6091, 1], [0.7165, -1], [0.8368, 1], [0.9141, -1]]) {
    const p = d.side(u, 5.4, sd);
    s.add('signpost', p.x, p.y, p.z, p.yaw + 0.3, 1.2);
  }
  // 路燈
  for (let i = 0; i < L / 38; i++) {
    const u = (i + 0.3) / (L / 38);
    const p = d.side(u, 3.9, i % 2 ? 1 : -1);
    if (d.land.deck[track.idx(Math.round((u * L) / track.step))] > 0.1 || d.inside(u)) continue;
    s.add('lantern', p.x, p.y - 0.1, p.z, p.yaw - Math.PI / 2, 1.5);
    d.lamp(p.x, p.y + 2.6, p.z, 17, '#ffb650');
  }
  // 蘑菇小徑、螢火蟲谷：發光蘑菇
  for (const [u0, u1, n] of [[0.1718, 0.2191, 46], [0.8316, 0.8926, 54], [0.7036, 0.7217, 22], [0.5877, 0.6564, 26]])
    for (let i = 0; i < n * (q.level ? 1 : 0.6); i++) {
      const p = d.side(u0 + rnd() * (u1 - u0), 4.4 + rnd() ** 2 * 16, rnd() < 0.5 ? -1 : 1);
      if (!d.free(p.x, p.z, 0, 4.2)) continue;
      const t = rnd();
      const [id, k] = t < 0.45 ? ['shroomB', 0.8 + rnd() * 1.5] : t < 0.7 ? ['shroomR', 0.6 + rnd() * 1.2] : ['shroomS', 1.4 + rnd() * 1.5];
      s.add(id, p.x, p.y - 0.06, p.z, rnd() * 6.3, k, null, id === 'shroomS' ? { tiny: 80 } : {});
      if (id === 'shroomB' && rnd() < 0.5) d.lamp(p.x, p.y + 1, p.z, 9, '#39c8ea');
    }
  // 樹牆：整條賽道兩側都是一排排高大的樹，樹冠伸到路面上方；楓葉坡轉紅
  const plant = (x, z, u, k, front) => {
    const y = d.y(x, z) - 0.25;
    const maple = u > 0.262 && u < 0.6;
    const pineish = !maple && noise2(x * 0.03, z * 0.03 + 40) > 0.57;
    const yaw = rnd() * 6.3;
    if (pineish) return s.add(rnd() < 0.7 ? 'pine1' : 'pine2', x, y, z, yaw, k * 1.12, pick(rnd, PINES), { sy: 1.15 });
    const t = noise2(x * 0.05, z * 0.05) + rnd() * 0.3;
    s.add(t > 0.62 ? 'oak1' : t > 0.4 || front ? 'oak2' : 'oak3', x, y, z, yaw, k, pick(rnd, maple ? FALLC : GREENS), { sy: 1.1 });
  };
  const fansAt = (u, sd) => u > 0.9597 || u < 0.0447 || (u > 0.2818 && u < 0.3024 && sd < 0) || (u > 0.6203 && u < 0.6366);
  const trunks = [];
  const apart = (x, z, r) => trunks.every(([a, b]) => (a - x) ** 2 + (b - z) ** 2 > r * r);
  const gapS = [8.4, 6.6, 6][q.level];
  for (const [d0, d1, k0, k1, gap] of [[6.3, 8.4, 2.1, 2.9, gapS], [11.5, 15, 2.3, 3.2, gapS], [17.5, 24, 2.6, 3.6, gapS * 1.1]])
    for (const sd of [-1, 1])
      for (let at = rnd() * gap; at < L; at += gap * (0.8 + rnd() * 0.4)) {
        const u = at / L;
        const p = d.side(u, d0 + rnd() * (d1 - d0) + (d0 < 9 && fansAt(u, sd) ? 3.6 : 0), sd);
        if (!d.free(p.x, p.z, 1.2, 5) || !apart(p.x, p.z, gap * 0.62)) continue;
        trunks.push([p.x, p.z]);
        plant(p.x, p.z, u, k0 + rnd() * (k1 - k0), d0 < 9);
      }
  // 更外面的森林：往山坡上鋪開
  const step = [16, 13, 11.5][q.level];
  for (let z = -HALF + 6; z < HALF - 6; z += step)
    for (let x = -HALF + 6; x < HALF - 6; x += step) {
      const px = x + (rnd() - 0.5) * step;
      const pz = z + (rnd() - 0.5) * step;
      const o = d.land.road(px, pz, d.o);
      if ((!o.under && o.dist - o.w < 24) || rnd() > 0.92 || !d.free(px, pz, 1.5, 20)) continue;
      plant(px, pz, o.dist < 110 ? o.s / L : 0, 2.3 + rnd() * 1.3, false);
    }
  // 近處的灌木、蕨、花、石頭
  for (let i = 0; i < q.plants * 2.4; i++) {
    const p = d.side(rnd(), 4.1 + rnd() ** 1.7 * 22, rnd() < 0.5 ? -1 : 1);
    if (!d.free(p.x, p.z, 0, 3.8)) continue;
    const t = rnd();
    const yaw = rnd() * 6.3;
    if (t < 0.2) s.add('bush', p.x, p.y - 0.15, p.z, yaw, 0.7 + rnd() * 0.8, pick(rnd, GREENS), { tiny: 150 });
    else if (t < 0.55) s.add('fern', p.x, p.y - 0.05, p.z, yaw, 0.8 + rnd() * 0.9, pick(rnd, GREENS), { tiny: 60 });
    else if (t < 0.88) s.add('flower', p.x, p.y - 0.03, p.z, yaw, 0.9 + rnd() * 1.1, C(pick(rnd, ['#ffffff', '#ffd24a', '#ff8fb0', '#a9b8ff', '#ff7a4a'])), { tiny: 52 });
    else if (t < 0.95) s.add('rock1', p.x, p.y - 0.25, p.z, yaw, 0.5 + rnd() * 0.8);
    else s.add('stump', p.x, p.y - 0.05, p.z, yaw, 1 + rnd() * 0.6, null, { tiny: 100 });
  }
  // 瀑布兩側的岩石與河石
  const f = d.ws[0]?.fall;
  if (f) {
    const w = d.ws[0];
    for (let i = 0; i < 26; i++) {
      const sd = i % 2 ? 1 : -1;
      const side = sd * (f.w + 1.5 + rnd() * 9);
      const back = rnd() * 5 - 2;
      const [x, z] = [f.x - f.dx * back - f.dz * side, f.z - f.dz * back + f.dx * side];
      s.add('rock2', x, w.y + rnd() * f.h - 1.5, z, rnd() * 6.3, 0.8 + rnd() * 1.1);
    }
    for (let i = 0; i < 34; i++) {
      const a = w.path[1 + ((rnd() * (w.path.length - 2)) | 0)];
      const an = rnd() * 6.3;
      const [x, z] = [a[0] + Math.cos(an) * a[2] * 1.15, a[1] + Math.sin(an) * a[2] * 1.15];
      const o = d.land.road(x, z, d.o);
      if (o.dist > o.w + 4) s.add('rock1', x, w.y - 0.5, z, rnd() * 6.3, 0.7 + rnd() * 1.1);
    }
    d.lamp(f.x + f.dx * 6, w.y + 4, f.z + f.dz * 6, 30, '#5fb8e8');
  }
  d.crowd(0.9614, 0.9983, 5, 1.7, 2);
  d.crowd(0.0026, 0.043, 5, 1.7, 2);
  d.crowd(0.2835, 0.3007, 5, 1.6, 2, -1);
  d.crowd(0.622, 0.6349, 5, 1.6, 2);
}

/* ------------------------------------------------------------ 霓虹夜市 */
const WALLS = ['#f3e3c8', '#e9c9a9', '#cfe0dc', '#f2d0c4', '#dcd6e6', '#f6eccb', '#c9d8e6', '#e6d9c8'].map(C);
const GLASS = ['#c9d6e4', '#b9c4d6', '#d8c9c0', '#aebfd0', '#d9d9e2', '#b8a9c9'].map(C);
const PAINTS = ['#ff6a4a', '#ffc23d', '#4fb8d9', '#7fc46a', '#f3f3f0', '#ff9fb8', '#5a6a80'].map(C);
const APT = { apt1: [8.4, 16, 9], apt2: [7.2, 12.9, 9], apt3: [10, 19.1, 9.5] };

export function city(d) {
  const { rnd, s, track, L, q } = d;
  const signs = (d.signs = new Signs());
  const used = [];
  const room = (x, z, r) => used.every(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 > (c + r) ** 2);
  // 摩天輪廣場、竹節高塔、捷運線先佔位置
  const wheel = [62, -28];
  const tower = [-118, 48];
  d.zones.push([...wheel, 14], [...tower, 17]);
  // 豎井和下水道出口：上面不蓋房子
  {
    const { s1, q1 } = span(d.sim);
    const W = well(d.sim);
    d.zones.push([W.x, W.z, WELL.r + 6]);
    for (const [a, b] of [[q1 - 3, s1 + 2]]) for (let at = a; at <= b; at += 5) { const m = track.at(at, 0, {}); d.zones.push([m.x, m.z, 13]); }
  }
  d.wheel = { x: wheel[0], z: wheel[1], y: d.y(...wheel), yaw: 0.5 };
  s.add('wheelbase', wheel[0], d.y(...wheel) - 0.4, wheel[1], 0.5, 1);
  d.lamp(...[wheel[0], 6, wheel[1]], 40, '#ff8ab0');
  s.add('bamboo', tower[0], -0.5, tower[1], Math.PI / 4, 0.92);
  d.lamp(tower[0], 8, tower[1], 40, '#6ff0d0');
  // 夜市段：攤位、燈籠、燈串
  const market = (u) => u > 0.925 || u < 0.092 || (u > 0.822 && u < 0.885);
  let k = 0;
  for (let s0 = 0; s0 < L; s0 += 4.6) {
    const u = s0 / L;
    if (!market(u) || Math.abs(((s0 + L / 2) % L) - L / 2) < 7) continue;
    for (const sd of [-1, 1]) {
      const p = d.side(u, 5.3, sd);
      const o = d.land.road(p.x, p.z, d.o);
      if (o.dist < o.w + 4.9 || Math.abs(track.at(s0, 0, {}).k) > 0.022) continue;
      const id = `stall${1 + (k++ % 3)}`;
      s.add(id, p.x, p.y, p.z, p.yaw, 1, null, { tiny: 210 });
      const sh = (k * 7) % 16;
      const f = [Math.sin(p.yaw), Math.cos(p.yaw)];
      signs.flat(p.x + f[0] * 0.79, p.y + 0.76, p.z + f[1] * 0.79, p.yaw, 2.5, 0.5, sh);
      used.push([p.x, p.z, 1.8]);
      if (k % 2) d.lamp(p.x + f[0] * 1.5, p.y + 2, p.z + f[1] * 1.5, 11, pick(rnd, ['#ffb84a', '#ff9a4a', '#ffd27a']));
    }
  }
  for (let u = 0.927; u < 1.092; u += 17 / L) if (Math.abs(u - 1) > 0.004) d.string(u % 1, 7.9, 1.0, 'lanternR', 9, 1, '#ff6a3a', 17);
  for (const [a, b] of [[0.824, 0.885]]) for (let u = a; u < b; u += 19 / L) d.string(u, 7.4, 0.9, 'lanternR', 8, 0.9, '#ff6a3a', 16);
  // 街屋：沿路兩側一棟一棟排，轉角放不下就跳過
  for (const sd of [-1, 1]) {
    let at = 6;
    while (at < L - 6) {
      const u = at / L;
      const deck = d.land.deck[track.idx(Math.round(at / track.step))] > 0.2;
      const id = pick(rnd, ['apt1', 'apt2', 'apt3', 'apt1', 'apt2']);
      const [w, h, dep] = APT[id];
      const p = d.side(u, (deck ? 11 : market(u) ? 10.4 : 8.4) + dep / 2, sd);
      const r = Math.max(w, dep) * 0.5;
      const c = Math.cos(p.yaw);
      const sn = Math.sin(p.yaw);
      const ok = d.free(p.x, p.z, r * 0.7, 5) && room(p.x, p.z, r * 0.94) && [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1]].every(([a, b]) => {
        const [lx, lz] = [(a * w) / 2, (b * dep) / 2];
        const o = d.land.road(p.x + lx * c + lz * sn, p.z - lx * sn + lz * c, d.o);
        return o.dist - o.w > 5.6;
      });
      if (!ok || rnd() < 0.1) {
        at += 4;
        continue;
      }
      s.add(id, p.x, p.y - 0.1, p.z, p.yaw, 1, pick(rnd, WALLS), { box: [w, h, dep] });
      used.push([p.x, p.z, r]);
      const i = (rnd() * 32) | 0;
      const front = dep / 2 + 0.29;
      signs.flat(p.x + sn * front, p.y + 3.27, p.z + c * front, p.yaw, w * 0.88, 0.86, i);
      if (rnd() < 0.75) {
        // 直招牌伸到騎樓外
        const lx = (rnd() < 0.5 ? -1 : 1) * (w / 2 - 0.5);
        const lz = dep / 2 + 1.0;
        const hh = 2.8 + rnd() * 1.6;
        signs.stick(p.x + lx * c + lz * sn, p.y + 5.2 + rnd() * 3 + hh / 2, p.z - lx * sn + lz * c, p.yaw + Math.PI / 2, hh / 3, hh, (rnd() * 8) | 0);
      }
      d.lamp(p.x + sn * (front + 1.5), p.y + 2, p.z + c * (front + 1.5), 9, pick(rnd, ['#ffc98a', '#ff9f6a', '#8fd8ff', '#ff9ad0']));
      at += w + 0.5 + (rnd() < 0.2 ? 4 : 0);
    }
  }
  // 街燈、機車、販賣機、三角錐
  for (let i = 0; i < L / 30; i++) {
    const u = (i + 0.5) / (L / 30);
    if (market(u) || d.inside(u)) continue;
    const sd = i % 2 ? 1 : -1;
    const deck = d.land.deck[track.idx(Math.round((u * L) / track.step))] > 0.2;
    const p = d.side(u, deck ? 3.0 : 4.1, sd);
    const y = deck ? track.at(u * L, sd * (p.w + 3), {}).y : p.y;
    s.add('streetlamp', p.x, y - 0.05, p.z, p.yaw - Math.PI / 2, 1.05);
    const a = track.at(u * L, sd * p.w * 0.6, {});
    d.lamp(a.x, a.y + 4, a.z, 19, deck ? '#ffdca0' : pick(rnd, ['#ffcf8a', '#ffcf8a', '#9fd8ff', '#ff9ad8']));
  }
  for (let i = 0; i < 46 * (q.level ? 1 : 0.6); i++) {
    const u = rnd();
    const sd = rnd() < 0.5 ? -1 : 1;
    if (d.land.deck[track.idx(Math.round((u * L) / track.step))] > 0.05) continue;
    const t = rnd();
    const n = t < 0.7 ? 3 + ((rnd() * 4) | 0) : 1;
    for (let j = 0; j < n; j++) {
      const p = d.side(u + (j * 0.95) / L, 6.9, sd);
      if (!d.free(p.x, p.z, 0, 5.6) || !room(p.x, p.z, 0.6)) continue;
      if (t < 0.7) s.add('scooter', p.x, p.y, p.z, p.yaw + 0.25 * sd, 1.05, pick(rnd, PAINTS), { tiny: 120 });
      else if (t < 0.85) s.add('vending', p.x, p.y, p.z, p.yaw, 1.05, pick(rnd, PAINTS), { tiny: 140 });
      else s.add('hydrant', p.x, p.y, p.z, p.yaw, 1.1, null, { tiny: 70 });
    }
  }
  // 行道樹
  for (let i = 0; i < 130; i++) {
    const p = d.side(rnd(), 5 + rnd() * 14, rnd() < 0.5 ? -1 : 1);
    if (d.free(p.x, p.z, 1, 4.6) && room(p.x, p.z, 1.6)) (s.add('oak2', p.x, p.y - 0.1, p.z, rnd() * 6.3, 0.75 + rnd() * 0.3, pick(rnd, GREENS)), used.push([p.x, p.z, 1.4]));
  }
  // 後排大樓：越往外越高
  const f = (d.facade = facades());
  const blocks = [];
  const g = [15, 13.5, 12.5][q.level];
  for (let z = -HALF + 12; z < HALF - 12; z += g)
    for (let x = -HALF + 12; x < HALF - 12; x += g) {
      const px = x + (rnd() - 0.5) * 3;
      const pz = z + (rnd() - 0.5) * 3;
      const out = smooth(170, 310, Math.hypot(px, pz));
      if (!d.free(px, pz, 6.6, 9) || !room(px, pz, 6.6) || rnd() < 0.12) continue;
      used.push([px, pz, 6]);
      const o = d.land.road(px, pz, d.o);
      const yaw = Math.round(Math.atan2(o.tx, o.tz) / (Math.PI / 2)) * (Math.PI / 2);
      const h = 9 + rnd() * 12 + out * (18 + rnd() * 44);
      if (h > 17 && h < 30 && o.dist < 60 && rnd() < 0.55) s.add(h > 23 ? 'twr1' : 'twr2', px, d.y(px, pz) - 0.2, pz, yaw, 1, pick(rnd, GLASS), { box: h > 23 ? [11, 27, 11] : [13, 20, 10] });
      else blocks.push([mat4(px, d.y(px, pz) - 0.5, pz, 0, yaw, 0, (9 + rnd() * 3.4) / 10, h / 20, (9 + rnd() * 3.4) / 10), pick(rnd, rnd() < 0.6 ? GLASS : WALLS), px, pz]);
    }
  // 天際線
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * 6.2832 + rnd() * 0.05;
    const R = 380 + rnd() * 240;
    blocks.push([mat4(Math.cos(a) * R, -2, Math.sin(a) * R, 0, -a, 0, 1.4 + rnd() * 1.6, (30 + rnd() ** 2 * 110) / 20, 1.4 + rnd() * 1.6), pick(rnd, GLASS), 0, 0]);
  }
  const bm = new THREE.InstancedMesh(f.geo([10, 20, 10]), f.mat, blocks.length);
  blocks.forEach(([M, c], i) => {
    bm.setMatrixAt(i, M);
    bm.setColorAt(i, c);
  });
  bm.frustumCulled = false;
  bm.castShadow = bm.receiveShadow = true;
  d.extra.push(bm, signs.build());
  viaduct(d);
  d.crowd(0.935, 0.996, 4.3, 2.4, 1);
  d.crowd(0.006, 0.085, 4.3, 2.4, 1);
  d.crowd(0.6, 0.62, 5.2, 1.4, 2);
  d.crowd(0.826, 0.862, 4.3, 2.4, 1);
}

/** 捷運高架：一條直線跨過整張地圖，列車來回開 */
function viaduct(d) {
  const z0 = 18;
  const y = 14.5;
  const out = [paint(new THREE.BoxGeometry(LAND_SIZE + 500, 1.3, 7.4).translate(0, y, z0), '#aeb5be', { rough: 0.85 })];
  for (const s of [-1, 1]) out.push(paint(new THREE.BoxGeometry(LAND_SIZE + 500, 1.2, 0.3).translate(0, y + 1.1, z0 + s * 3.6), '#d5dae0', { rough: 0.85 }), paint(new THREE.BoxGeometry(LAND_SIZE + 500, 0.08, 0.1).translate(0, y + 1.75, z0 + s * 3.6), '#4fd8ff', { rough: 0.3, glow: 2.2 }), paint(new THREE.BoxGeometry(LAND_SIZE + 500, 0.14, 0.12).translate(0, y + 0.72, z0 + s * 0.75), '#5a6270', { rough: 0.4, metal: 0.7 }));
  for (let x = -HALF - 200; x < HALF + 200; x += 25) {
    const o = d.land.road(x, z0, d.o);
    if (o.dist < o.w + 6.5 || (Math.abs(x) < HALF && shore(d.ws, x, z0) < 2)) continue;
    out.push(paint(new THREE.CylinderGeometry(1.05, 1.2, y, 14).translate(x, y / 2 - 0.6, z0), '#b9c0c8', { rough: 0.85 }), paint(new THREE.BoxGeometry(2.4, 1.3, 6.4).translate(x, y - 1.2, z0), '#b9c0c8', { rough: 0.85 }));
    d.zones.push([x, z0, 1]);
  }
  const m = new THREE.Mesh(mergeGeometries(out), solidMaterial());
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  d.extra.push(m);
  d.train = { z: z0 + 0.0, y: y + 0.55 };
}

/* ------------------------------------------------------------ 愛心童話國 */
const CANDY = ['#f0719f', '#f3a3c0', '#7fc0ee', '#a68df0', '#f3bf52', '#6fcfa6'].map(C);
const FLUFF = ['#f083b2', '#f0a6c6', '#8dbff0', '#ab93ec', '#f2c369'].map(C);

export function tale(d) {
  const { rnd, s, track, L, q } = d;
  // 主城堡在愛心凹口上方，城門就在賽道上
  const cs = [0, -128];
  d.zones.push([...cs, 30]);
  s.add('castle', cs[0], d.y(...cs) - 0.5, cs[1], 0, 1.75);
  d.lamp(cs[0], d.y(...cs) + 6, cs[1] + 16, 46, '#ffb0d0');
  const g = track.at(d.map.castle * L, 0, {});
  s.add('gateCastle', g.x, g.y - 0.2, g.z, g.yaw, 1);
  d.lamp(g.x, g.y + 5, g.z, 26, '#ffc0d8');
  d.keepOut = [d.map.castle];
  // 花苞彈簧飛過去的那條弧線底下，不長大樹
  for (const f of [0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84, 0.95]) {
    const { buds: B } = d.sim;
    const p = along(arc(track, B, B.list[1].x, B.list[1].y, B.list[1].z, 0), f);
    d.zones.push([p.x, p.z, 6.5]);
  }
  // 薑餅村
  for (const [u, dd, sd, k, dy] of [
    [0.006, 11, 1, 1.25, 0], [0.006, 10.5, -1, 1.2, 0.2], [0.03, 12, 1, 1.1, -0.2], [0.028, 11, -1, 1.35, 0], [0.052, 11, 1, 1.2, 0.2], [0.05, 12, -1, 1.1, 0], [0.98, 11, 1, 1.2, 0.2], [0.975, 12, -1, 1.15, -0.2], [0.955, 14, 1, 1.3, 0], [0.94, 11, -1, 1.1, 0], [0.92, 11, 1, 1.2, 0],
    [0.075, 13, -1, 1.2, 0], [0.12, 12, 1, 1.2, 0], [0.14, 13, -1, 1.1, 0], [0.8, 12, 1, 1.2, 0], [0.83, 12, -1, 1.25, 0], [0.345, 13, 1, 1.2, 0], [0.37, 12, -1, 1.1, 0],
  ]) {
    const p = d.side(u, dd, sd);
    if (!d.free(p.x, p.z, 1.5, 5.5)) continue;
    s.add(`ginger${1 + ((rnd() * 3) | 0)}`, p.x, p.y - 0.15, p.z, p.yaw + dy, k);
    d.zones.push([p.x, p.z, 4.6 * k]);
    d.lamp(p.x + Math.sin(p.yaw) * 4, p.y + 1.5, p.z + Math.cos(p.yaw) * 4, 15, '#ffd08a');
  }
  // 路邊的拐杖糖燈與棒棒糖
  for (let i = 0; i < L / 26; i++) {
    const u = (i + 0.35) / (L / 26);
    if (d.land.deck[track.idx(Math.round((u * L) / track.step))] > 0.05) continue;
    const sd = i % 2 ? 1 : -1;
    const p = d.side(u, 4.2, sd);
    if (Math.abs(u - d.map.castle) < 0.008) continue;
    if (i % 3) {
      s.add(`lolly${1 + (i % 3)}`, p.x, p.y - 0.15, p.z, p.head + Math.PI, 1.15 + rnd() * 0.5);
      if (i % 3 === 1) d.lamp(p.x, p.y + 2.5, p.z, 14, pick(rnd, ['#ff9ac8', '#9fe0ff', '#ffe08a']));
    } else {
      s.add('cane', p.x, p.y - 0.2, p.z, p.yaw - Math.PI / 2, 1.2);
      d.lamp(p.x, p.y + 3, p.z, 15, '#ff9fb8');
    }
  }
  // 大甜點
  for (const [u, dd, sd, id, k] of [[0.09, 11, 1, 'cupcake', 1.7], [0.165, 13, -1, 'icecream', 1.8], [0.235, 13, 1, 'cupcake', 2.1], [0.26, 15, -1, 'icecream', 2.3], [0.31, 12, -1, 'cupcake', 1.6], [0.395, 13, -1, 'icecream', 1.8], [0.495, 13, 1, 'cupcake', 1.9], [0.52, 12, 1, 'icecream', 1.9], [0.745, 13, -1, 'cupcake', 2.0], [0.775, 12, 1, 'icecream', 1.8], [0.88, 13, 1, 'cupcake', 1.8], [0.905, 13, -1, 'icecream', 2.0], [0.965, 12, -1, 'cupcake', 1.5]]) {
    const p = d.side(u, dd, sd);
    if (!d.free(p.x, p.z, 1.5, 5)) continue;
    s.add(id, p.x, p.y - 0.2, p.z, p.yaw, k);
    d.zones.push([p.x, p.z, 3.4]);
  }
  // 蘑菇彈跳林
  for (let i = 0; i < 46; i++) {
    const p = d.side(0.18 + rnd() * 0.065, 4.8 + rnd() ** 1.5 * 20, rnd() < 0.5 ? -1 : 1);
    if (d.free(p.x, p.z, 0.6, 4.6)) s.add(rnd() < 0.55 ? 'shroomR' : 'shroomB', p.x, p.y - 0.1, p.z, rnd() * 6.3, rnd() < 0.55 ? 0.8 + rnd() * 1.5 : 1.4 + rnd() * 2.2);
  }
  // 棉花糖樹
  const step = [14, 11, 9.4][q.level];
  for (let z = -HALF + 6; z < HALF - 6; z += step)
    for (let x = -HALF + 6; x < HALF - 6; x += step) {
      const px = x + (rnd() - 0.5) * step;
      const pz = z + (rnd() - 0.5) * step;
      const o = d.land.road(px, pz, d.o);
      const e = o.dist - o.w;
      if (rnd() > (e < 45 ? 0.62 : 0.34) * (0.4 + noise2(px * 0.02, pz * 0.02 + 5))) continue;
      if (!d.free(px, pz, 1, 6.5)) continue;
      const pal = noise2(px * 0.012, pz * 0.012 + 20) > 0.5 ? FLUFF.slice(0, 2) : FLUFF.slice(2);
      s.add(rnd() < 0.6 ? 'cotton1' : 'cotton2', px, d.y(px, pz) - 0.12, pz, rnd() * 6.3, 0.9 + rnd() * 0.7 + (e > 45 ? 0.35 : 0), pick(rnd, pal));
    }
  for (let i = 0; i < q.plants * 1.3; i++) {
    const p = d.side(rnd(), 4 + rnd() ** 1.7 * 20, rnd() < 0.5 ? -1 : 1);
    if (!d.free(p.x, p.z, 0, 3.8)) continue;
    const t = rnd();
    if (t < 0.5) s.add('gumdrop', p.x, p.y - 0.04, p.z, 0, 0.7 + rnd() * 1.3, pick(rnd, CANDY), { tiny: 90 });
    else if (t < 0.92) s.add('flower', p.x, p.y - 0.03, p.z, rnd() * 6.3, 1.1 + rnd() * 1.3, pick(rnd, CANDY), { tiny: 55 });
    else s.add('gift', p.x, p.y, p.z, rnd() * 6.3, 1 + rnd(), null, { tiny: 90 });
  }
  for (let u = 0.965; u < 1.06; u += 22 / L) if (Math.abs(u - 1) > 0.005) d.string(u % 1, 8.4, 1.1, 'star', 5, 0.8, '#ffe2a0', 17);
  d.balloons = [[60, 60, 34], [-60, 30, 42], [0, 110, 50], [-170, 120, 30], [190, 100, 38], [-20, -230, 34], [120, -60, 44], [-150, -110, 36], [280, -200, 40]].map(([x, z, y], i) => ({ x, z, y: d.y(x, z) + y, k: 1.1 + (i % 3) * 0.25, c: pick(rnd, ['#ff9ec2', '#8fd0ff', '#ffd06a', '#b8a0ff', '#8fe0b8'].map(C)) }));
  // 雲霄飛車穿過雲海：越高的地方雲越多越大
  d.clouds = Array.from({ length: 64 }, (_, i) => {
    const u = 0.545 + ((i + rnd()) / 64) * 0.185;
    const sd = i % 2 ? 1 : -1;
    const far = i % 4 === 0;
    const r = far ? 7 + rnd() * 6 : 3 + rnd() * 3.6;
    const a = track.at(u * L, sd * (13 + r * 1.5 + rnd() * (far ? 40 : 10)), {});
    return [a.x, track.at(u * L, 0, {}).y - 5 - rnd() * 6 + (far ? rnd() * 10 : 0), a.z, r];
  });
  d.crowd(0.95, 0.996, 5, 1.7, 2);
  d.crowd(0.005, 0.055, 5, 1.7, 2);
  d.crowd(0.415, 0.432, 5, 1.5, 2);
  d.crowd(0.845, 0.875, 5, 1.6, 2);
}

export const DRESS = { forest, city, tale, huadong, egypt, ruins, snow };
