// 把雕塑烘焙成遊戲用的網格：node tools/sculpt/bake.mjs [animals|cars|props|huadong|egypt|ruins|snow|city|forest]
// 產出 src/assets/<名稱>.bin：[標頭長度 u32][JSON 標頭][資料]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { combine, mesh, occlusion, weigh, paint, simplify, smooth } from './sdf.mjs';
import { ANIMALS, BONES } from './animals.mjs';

const OUT = new URL('../../src/assets/', import.meta.url);
const i8 = (v) => Math.max(-127, Math.min(127, Math.round(v * 127)));
const u8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
const SCALE = 16000; // 1/16000 m，範圍 ±2 m

const STRIDE = { pos: 3, nor: 3, col: 4, surf: 4, uv: 2, bi: 4, bw: 4, fur: 1, idx: 1 };
/** 差分＋位元平面，gzip 才壓得小；view/models.js 會還原 */
function squeeze(a, st) {
  const B = a.BYTES_PER_ELEMENT;
  const n = a.length;
  const m = n / st;
  const out = new Uint8Array(n * B);
  const bits = 32 - B * 8;
  for (let i = 0; i < n; i++) {
    const d = ((a[i] - (i < st ? 0 : a[i - st])) << bits) >> bits;
    const z = (d << 1) ^ (d >> 31);
    const at = (i % st) * m + ((i / st) | 0);
    for (let b = 0; b < B; b++) out[b * n + at] = (z >>> (8 * b)) & 255;
  }
  return out;
}

function pack(parts) {
  // parts: [{name, meta, buffers: {key: TypedArray}}]
  let off = 0;
  const head = [];
  const bufs = [];
  for (const p of parts) {
    const h = { name: p.name, ...p.meta, b: {} };
    for (const [k, a] of Object.entries(p.buffers)) {
      h.b[k] = [off, a.length, a.constructor.name, STRIDE[k]];
      bufs.push(squeeze(a, STRIDE[k]));
      off += a.byteLength;
    }
    head.push(h);
  }
  const j = Buffer.from(JSON.stringify(head));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(j.length);
  return Buffer.concat([len, j, ...bufs]);
}

async function animal(id) {
  const A = ANIMALS[id];
  const F = combine(A.prims);
  const lo = A.lo ?? [-0.52, -0.08, -0.85];
  const hi = A.hi ?? [0.52, 1.2, 0.56];
  const m = mesh(F, lo, hi, A.cell ?? 0.0108);
  const n = m.pos.length / 3;
  const col = new Float32Array(n * 3);
  const ao = new Float32Array(n);
  const fur = new Float32Array(n);
  const bi = new Uint8Array(n * 4);
  const bw = new Float32Array(n * 4);
  const at = new Float32Array(n * 10); // 減面時要保留的屬性：法線、顏色、權重
  for (let i = 0; i < n; i++) {
    const [x, y, z] = m.pos.subarray(i * 3, i * 3 + 3);
    const N = m.nor.subarray(i * 3, i * 3 + 3);
    let c = paint(A.prims, x, y, z);
    // 幾乎是單一零件的顏色就換回原物件，花色函式才能用 === 判斷
    const near = A.prims.find((p) => p.c && Math.hypot(p.c[0] - c[0], p.c[1] - c[1], p.c[2] - c[2]) < 0.03);
    let tag = null;
    let dm = 1e9;
    for (const p of A.prims) {
      if (p.sub) continue;
      const d = p.f(x, y, z);
      if (d < dm) [dm, tag] = [d, p.tag ?? (Array.isArray(p.bone) ? p.bone[0].slice(0, 3) : p.bone)];
    }
    c = A.color(x, y, z, N, near ? near.c : c, tag);
    if (A.blush && tag === 'head' && z > 0) {
      const b = Math.hypot((Math.abs(x) - A.eyes.x - (A.blushX ?? 0.062)) / 0.062, (y - A.eyes.y + (A.blushY ?? 0.098)) / 0.044);
      const k = (A.blushK ?? 0.62) * smooth(1.15, 0.3, b);
      c = c.map((v, j) => v + (A.blush[j] - v) * k);
    }
    col.set(c, i * 3);
    ao[i] = occlusion(F, x, y, z, N[0], N[1], N[2]);
    // 眼睛周圍沒有毛
    const e = A.eyes;
    const de = Math.hypot((Math.abs(x) - e.x) / (e.rx * 1.25), (y - e.y) / (e.ry * 1.25));
    // 眼睛與嘴巴周圍沒有毛，表情才不會被蓋住
    const dm2 = A.mouth ? Math.hypot(x / 0.1, (y - A.mouth + 0.02) / 0.068) : 9;
    fur[i] = (/^beak/.test(tag) ? 0 : A.fur(x, y, z)) * (z > 0.05 ? smooth(0.95, 1.7, de) * smooth(0.8, 1.35, dm2) : 1);
    weigh(A.prims, BONES, x, y, z, 0.022).forEach(([b, w], k) => {
      bi[i * 4 + k] = b;
      bw[i * 4 + k] = w;
    });
    at.set([N[0], N[1], N[2], c[0], c[1], c[2], ao[i], bi[i * 4] / 10, bw[i * 4], fur[i]], i * 10);
  }
  const W = [0.35, 0.35, 0.35, 1.6, 1.6, 1.6, 0.3, 0.6, 0.3, 0.2];
  const parts = [];
  for (const [lod, tris] of [[0, 11000], [1, 2600]]) {
    const s = await simplify(m, at, 10, W, lod ? tris : (A.tris ?? tris));
    const k = s.keep;
    const take = (src, st, Arr, f) => Arr.from({ length: k.length * st }, (_, i) => f(src[k[(i / st) | 0] * st + (i % st)]));
    parts.push({
      name: `${id}.${lod}`,
      meta: { tris: s.idx.length / 3 },
      buffers: {
        pos: take(m.pos, 3, Int16Array, (v) => Math.round(v * SCALE)),
        nor: take(m.nor, 3, Int8Array, i8),
        col: Uint8Array.from({ length: k.length * 4 }, (_, i) => u8(i % 4 === 3 ? ao[k[i >> 2]] : col[k[i >> 2] * 3 + (i % 4)])),
        fur: take(fur, 1, Uint8Array, u8),
        bi: take(bi, 4, Uint8Array, (v) => v),
        bw: take(bw, 4, Uint8Array, u8),
        idx: k.length > 65535 ? s.idx : Uint16Array.from(s.idx),
      },
    });
  }
  // 站起來時要抬高多少，腳底才會剛好貼地
  let sole = 0;
  for (let i = 0; i < n; i++) if (m.pos[i * 3 + 1] < 0.12) sole = Math.max(sole, m.pos[i * 3 + 2]);
  const stand = sole - A.pivots.leg[2] - A.pivots.leg[1];
  // 臉：從正面投影到頭上的薄片，眼睛處鼓起來。表情由遊戲用畫布畫上去
  const HF = combine(A.prims.filter((p) => !['trunk', 'beak', 'beak2'].includes(p.tag)).filter((p) => p.sub || (Array.isArray(p.bone) ? p.bone[0] !== 'armL' : p.bone !== 'body')));
  const X = 0.36;
  const [Y0, Y1] = [0.4, 0.94];
  const [nx, ny] = [36, 27];
  const pos = [];
  const nor = [];
  const uv = [];
  const vid = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const x = -X + (2 * X * i) / nx;
      const y = Y0 + ((Y1 - Y0) * j) / ny;
      let z = 0.7;
      let hit = false;
      for (let k = 0; k < 90; k++) {
        const d = HF(x, y, z);
        if (d < 0.0006) {
          hit = true;
          break;
        }
        z -= Math.max(0.0008, d * 0.75);
        if (z < -0.05) break;
      }
      vid.push(hit && z > 0.02 ? pos.length / 3 : -1);
      if (!hit || z <= 0.02) continue;
      const e = 0.004;
      const g = [HF(x + e, y, z) - HF(x - e, y, z), HF(x, y + e, z) - HF(x, y - e, z), HF(x, y, z + e) - HF(x, y, z - e)];
      const l = Math.hypot(...g);
      const E = A.eyes;
      const r2 = ((Math.abs(x) - E.x) / (E.rx * 1.2)) ** 2 + ((y - E.y) / (E.ry * 1.2)) ** 2;
      const o = 0.003 + 0.014 * Math.max(0, 1 - r2) ** 0.6;
      pos.push(x + (g[0] / l) * o, y + (g[1] / l) * o, z + (g[2] / l) * o);
      nor.push(g[0] / l, g[1] / l, g[2] / l);
      uv.push(i / nx, j / ny);
    }
  const idx = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = vid[j * (nx + 1) + i];
      const b = vid[j * (nx + 1) + i + 1];
      const c = vid[(j + 1) * (nx + 1) + i];
      const d = vid[(j + 1) * (nx + 1) + i + 1];
      const ok = (...v) => v.every((q) => q >= 0) && Math.max(...v.map((q) => pos[q * 3 + 2])) - Math.min(...v.map((q) => pos[q * 3 + 2])) < 0.07;
      if (ok(a, b, c)) idx.push(a, b, c);
      if (ok(b, d, c)) idx.push(b, d, c);
    }
  parts.push({
    name: `${id}.face`,
    meta: { box: [-X, X, Y0, Y1], eyes: A.eyes, pivots: A.pivots, stand, furLen: A.furLen },
    buffers: { pos: Int16Array.from(pos, (v) => Math.round(v * SCALE)), nor: Int8Array.from(nor, i8), uv: Uint16Array.from(uv, (v) => Math.round(v * 65535)), idx: Uint16Array.from(idx) },
  });
  return parts;
}

/** 細紋的記號：借用金屬度最小的那幾格（solid.js 會把它當成 0） */
const GRAIN = { fur: 3 / 255, bark: 5 / 255, wood: 6 / 255, ruin: 9 / 255, thatch: 11 / 255, snow: 14 / 255, rock: 16 / 255, bloom: 17 / 255, plaster: 19 / 255, weave: 21 / 255, totem: 22 / 255, glyph: 23 / 255, glyphc: 24 / 255, tile: 10 / 255 };

/** 車與道具：雕塑零件（f）＋硬表面零件（g）合併成一個模型，材質參數存在頂點上 */
async function solid(id, def) {
  const g = { pos: [], nor: [], col: [], surf: [], idx: [] };
  const spans = []; // 每個零件的範圍，遠景版逐件簡化
  const all = def.occ ?? (() => 1);
  const put = (n, P, N, C, p) => {
    for (let i = 0; i < n; i++) {
      const [x, y, z] = P(i);
      let m = N(i);
      if (!(Math.hypot(...m) > 0.5)) m = [0, 1, 0]; // 收成一點的尖端算不出法線，會爆成一團白光
      const c = C(i, x, y, z, m);
      const ao = p.glow || p.ao === false ? 1 : occlusion(all, x + m[0] * 0.012, y + m[1] * 0.012, z + m[2] * 0.012, m[0], m[1], m[2], 0.22);
      g.pos.push(x, y, z);
      g.nor.push(...m);
      g.col.push(c[0], c[1], c[2], ao * (p.dim ?? 1));
      g.surf.push(p.rough ?? 0.28, GRAIN[p.grain] ?? p.metal ?? 0, (p.glow ?? 0) / 8, p.tint ?? 0);
    }
  };
  for (const p of def.parts.flat(3)) {
    const lv = p.lv ?? (p.far === false ? '0' : '012'); // 這個零件出現在哪幾級
    const base = g.pos.length / 3;
    const col = (i, x, y, z, m) => (typeof p.c === 'function' ? p.c(x, y, z, m) : p.c);
    if (p.g) {
      const { position: P, normal: N } = p.g.attributes;
      put(P.count, (i) => [P.getX(i), P.getY(i), P.getZ(i)], (i) => [N.getX(i), N.getY(i), N.getZ(i)], col, p);
      const ix = p.g.index?.array ?? Uint32Array.from({ length: P.count }, (_, i) => i);
      if (lv.includes('0')) for (const v of ix) g.idx.push(v + base);
      if (lv !== '0') spans.push([base, g.pos.length / 3, Array.from(ix), p.keep ? 1 : undefined, lv]); // keep：薄薄的布，減面會把正反面的法線混在一起，整片保留
      continue;
    }
    const m = mesh(p.f, p.lo ?? def.lo, p.hi ?? def.hi, p.cell ?? 0.016);
    const n = m.pos.length / 3;
    if (!n) throw new Error(`${id} 有空的零件 ${def.parts.flat(3).indexOf(p)}`);
    const at = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const N = m.nor.subarray(i * 3, i * 3 + 3);
      at.set([...N, ...col(i, m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], N)], i * 6);
    }
    const s = await simplify(m, at, 6, [0.3, 0.3, 0.3, 1.2, 1.2, 1.2], p.tris ?? 1200);
    const k = s.keep;
    put(k.length, (i) => [...m.pos.subarray(k[i] * 3, k[i] * 3 + 3)], (i) => [...m.nor.subarray(k[i] * 3, k[i] * 3 + 3)], (i) => at.subarray(k[i] * 6 + 3, k[i] * 6 + 6), p);
    for (const v of s.idx) g.idx.push(v + base);
    spans.push([base, g.pos.length / 3, Array.from(s.idx), 0.42]);
  }
  const out = [];
  const size = Math.max(1, g.pos.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 2.04); // 超過 2 公尺的模型要放大，Int16 才裝得下
  const pick = (name, k, idx, meta) => out.push({
    name,
    meta: { tris: idx.length / 3, ...(size > 1 ? { size } : {}), ...meta },
    buffers: {
      pos: Int16Array.from({ length: k.length * 3 }, (_, i) => Math.round((g.pos[k[(i / 3) | 0] * 3 + (i % 3)] * SCALE) / size / 4) * 4),
      nor: Int8Array.from({ length: k.length * 3 }, (_, i) => i8(g.nor[k[(i / 3) | 0] * 3 + (i % 3)])),
      col: Uint8Array.from({ length: k.length * 4 }, (_, i) => u8(g.col[k[i >> 2] * 4 + (i % 4)])),
      surf: Uint8Array.from({ length: k.length * 4 }, (_, i) => u8(g.surf[k[i >> 2] * 4 + (i % 4)])),
      idx: k.length > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx),
    },
  });
  const N = g.pos.length / 3;
  pick(id, Array.from({ length: N }, (_, i) => i), g.idx, def.meta ?? {});
  // 遠景用的簡化版：每個零件各自減面，小零件才不會碎掉。~1 對手與中景，~2 更遠（小零件直接省略）
  const slim = async (tag, ratio, err, drop) => {
    const far = [];
    const kids = [];
    for (const [b, e, ix, part = 0.12, lv = '012'] of spans) {
      if (!lv.includes(tag)) continue;
      const n = e - b;
      if (drop) {
        const lo = [1e9, 1e9, 1e9];
        const hi = [-1e9, -1e9, -1e9];
        for (let i = b; i < e; i++) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], g.pos[i * 3 + a]); hi[a] = Math.max(hi[a], g.pos[i * 3 + a]); }
        kids.push(Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
        if (kids.at(-1) < drop) continue;
      }
      if (part === 1) { for (const v of ix) far.push(v + b); continue; }
      const at = new Float32Array(n * 7);
      for (let i = 0; i < n; i++) { const q = b + i; at.set([g.nor[q * 3], g.nor[q * 3 + 1], g.nor[q * 3 + 2], g.col[q * 4], g.col[q * 4 + 1], g.col[q * 4 + 2], g.surf[q * 4 + 1]], i * 7); }
      const s = await simplify({ pos: Float32Array.from(g.pos.slice(b * 3, e * 3)), idx: Uint32Array.from(ix) }, at, 7, part > 0.2 ? [0.05, 0.05, 0.05, 0.1, 0.1, 0.1, 0.02] : [0.012, 0.012, 0.012, 0.05, 0.05, 0.05, 0.02], (ix.length / 3) * part * ratio, err);
      for (const v of s.idx) far.push(s.keep[v] + b);
    }
    const map = new Map();
    const idx = far.map((v) => { if (!map.has(v)) map.set(v, map.size); return map.get(v); });
    if (idx.length) pick(`${id}~${tag}`, [...map.keys()], idx, {});
  };
  if (def.lod) await slim(1, 1, def.err ?? 0.006, 0);
  if (def.low !== false && g.idx.length > 1000) await slim(2, 0.3, size * 2.04 * (def.low ?? 0.02), size * 2.04 * 0.12);
  return out;
}

if (!isMainThread) {
  const { kind } = workerData;
  const defs = kind === 'animals' ? null : (await import(`./${kind}.mjs`)).default;
  parentPort.on('message', async (id) => parentPort.postMessage(defs ? await solid(id, defs[id]) : await animal(id)));
} else {
  const kinds = process.argv[2] ? [process.argv[2]] : ['animals', 'cars', 'props', 'huadong', 'egypt', 'ruins', 'snow', 'city', 'forest'];
  for (const kind of kinds) {
    const t = Date.now();
    const ids = kind === 'animals' ? Object.keys(ANIMALS) : Object.keys((await import(`./${kind}.mjs`)).default);
    const res = new Array(ids.length);
    let next = 0;
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        const w = new Worker(new URL(import.meta.url), { workerData: { kind } });
        const die = new Promise((_, no) => w.once('error', no));
        while (next < ids.length) {
          const i = next++;
          res[i] = await Promise.race([die, new Promise((ok) => (w.once('message', ok), w.postMessage(ids[i])))]);
        }
        await w.terminate();
      }),
    );
    const parts = res.flat();
    fs.mkdirSync(OUT, { recursive: true });
    const flat = pack(parts);
    const out = zlib.gzipSync(flat, { level: 9 });
    fs.writeFileSync(new URL(`${kind}.bin`, OUT), out);
    console.log(`${kind}.bin ${(out.length / 1024).toFixed(0)} KB（解開 ${(flat.length / 1024).toFixed(0)}）${((Date.now() - t) / 1000).toFixed(1)} 秒`, parts.filter((p) => p.meta.tris).map((p) => `${p.name}:${p.meta.tris}`).join(' '));
  }
}
