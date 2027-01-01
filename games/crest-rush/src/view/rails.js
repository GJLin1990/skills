// 賽道兩側的浮欄：紅白浮筒 + 發光流光帶（流向＝前進方向）+ 彎道外側的箭頭牌。
// 頂點著色器用和海面同一組波，整條都貼著浪起伏，CPU 不用逐一更新。
import * as THREE from 'three';
import { RAIL } from '../sim/ski.js';
import { wavesGLSL } from '../sim/waves.js';
import { U, SEA_GLSL, SKY_GLSL, patchMaterial } from './env.js';
import { Builder, canvasTexture, mat4 } from './kit.js';

const STEP = 1.5; // 沿賽道每幾公尺一圈頂點
const CHUNK = 102; // 每段長度，方便視錐剔除
export const seaVert = () => /* glsl */ `
${SEA_GLSL}
uniform float uTime;
${wavesGLSL()}
vec3 ride(vec2 p) { vec3 d, s; gerstner(p, uTime, seaMap(p).r, vec2(1.0), d, s); return d; }`;
const FLAT = 'uniform float uTime; vec3 ride(vec2 p) { return vec3(0.0); }';

/** 每張地圖的護欄長相：條紋兩色、柱子、流光兩色；r 粗細、y 高度、strip 流光帶上下緣；run 流光裡往前跑的箭頭多明顯；lit 白天、晚上自己亮多少
 *  veil 流光帶多濃（路邊有人的地圖要淡一點，才看得到人）
 *  gap 是一段顏色幾公尺：全速時一格畫面走半公尺，太短會像閃光燈一樣一直跳 */
const LOOK = {
  sea: { a: '#eb3f22', b: '#f7f7f7', gap: 3, r: 0.52, y: 0.14, strip: [0.6, 1.8], g1: '#ff5d19', g2: '#ffcb70' },
  pixel: { a: '#f0655c', b: '#fff4e0', post: '#c9a884', gap: 4, run: 0, r: 0.27, y: 0.66, box: true, lit: [0.30, 0.34], strip: [0.9, 1.45], g1: '#ffd24a', g2: '#fff6c8', veil: 0.12 },
  forest: { a: '#8a5a36', b: '#a87448', post: '#5f3c24', gap: 3, r: 0.3, y: 0.62, strip: [0.86, 1.6], g1: '#ff9a1f', g2: '#ffe08a' },
  city: { a: '#8e2415', b: '#7c1f13', post: '#241f28', gap: 4, run: 0, lit: [0.1, 0.16], r: 0.22, y: 0.70, strip: [0.90, 1.16], g1: '#ff9a3a', g2: '#ffd9a0', board: '#5a1710', veil: 0.10 },
  egypt: { a: '#1f7db4', b: '#f0d9a8', post: '#b8823e', gap: 4, run: 0.55, r: 0.26, y: 0.66, strip: [0.9, 1.55], g1: '#ffac2a', g2: '#fff0b8' },
  snow: { a: '#c83238', b: '#eef2f8', post: '#7a5238', gap: 4, run: 0.45, r: 0.22, y: 0.70, strip: [0.92, 1.5], g1: '#ffb45a', g2: '#fff0c8' },
  ruins: { a: '#8a8a84', b: '#b0623a', post: '#4a3f40', gap: 4, run: 0.55, r: 0.26, y: 0.66, strip: [0.9, 1.55], g1: '#d8c86a', g2: '#f0f0c8' },
  huadong: { a: '#b98a42', b: '#dcb768', post: '#7d5c2e', gap: 4, run: 0.55, r: 0.26, y: 0.66, strip: [0.9, 1.55], g1: '#ff8f3a', g2: '#ffe59a' },
  tale: { a: '#ec93b0', b: '#f6e3e2', post: '#f3dfda', gap: 4, run: 0, lit: [0.3, 0.42], r: 0.32, y: 0.6, strip: [0.92, 1.6], g1: '#ffc4da', g2: '#fff3d6' },
};

export class Rails {
  /** bare(s, L)：這一段沒有護欄（滑道和冰洞自己有牆） */
  constructor(group, sim, q) {
    const bare = (s) => sim.map.id === 'snow' && [sim.map.chute, sim.map.tunnel].some(([p, r]) => s > p * sim.track.length - 1 && s < r * sim.track.length + 1);
    this.hit = { value: new THREE.Vector4(0, 0, 0, 0) };
    const tr = sim.track;
    const L = tr.length;
    // 一圈的斷面 [cos, sin, 法線 x, 法線 y]；box 是方方正正的積木欄杆
    const ring = LOOK[sim.map.id].box ? [[1, -1, 1, 0], [1, 1, 1, 0], [1, 1, 0, 1], [-1, 1, 0, 1], [-1, 1, -1, 0], [-1, -1, -1, 0], [-1, -1, 0, -1], [1, -1, 0, -1]] : Array.from({ length: (q.level > 0 ? 9 : 6) + 1 }, (_, k, n = q.level > 0 ? 9 : 6) => { const t = (k / n) * Math.PI * 2; return [Math.cos(t), Math.sin(t), Math.cos(t), Math.sin(t)]; });
    const sides = ring.length - 1;
    const land = !!sim.land;
    const K = LOOK[sim.map.id];
    const V = land ? FLAT : seaVert();
    const tag = land ? 'L' : '';
    const uni = { uA: { value: new THREE.Color(K.a) }, uB: { value: new THREE.Color(K.b) }, uP: { value: new THREE.Color(K.post ?? K.a) }, uGap: { value: K.gap }, uLit: { value: new THREE.Vector2(...(K.lit ?? [0.1, 0.65])) } };
    this.boom = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.45 }), {
      key: `boom${tag}${sim.map.fine && !K.box ? 'f' : ''}`,
      vertPars: `attribute vec2 aRoot; attribute float aS; varying float vS;\n${V}`,
      vert: 'vS = aS; transformed += ride(aRoot);',
      fragPars: 'varying float vS; uniform vec3 uA, uB, uP; uniform float uGap; uniform vec2 uLit;',
      uniforms: uni,
      color: /* glsl */ `
        float sx = vS / (uGap * 2.0), fw = fwidth(sx);
        float stripe = mix(clamp((0.25 - abs(fract(sx - 0.25) - 0.5)) / max(fw, 1e-4) + 0.5, 0.0, 1.0), 0.5, smoothstep(0.3, 0.7, fw)); // 遠處細到分不出來就混成一色，才不會閃
        float seam = smoothstep(0.0, 0.035, abs(fract(vS / uGap) - 0.5) - 0.46) * ${land ? '0.35' : '1.0'};
        diffuseColor.rgb = vS < -0.5 ? uP : mix(mix(uA, uB, stripe), vec3(0.02), seam);${sim.map.fine && !K.box ? `
        { float l = texture2D(uFine, vec2(vWPos.y * 1.6, vS * 0.16)).b; diffuseColor.rgb *= 0.50 + 1.0 * l; }` : ''}`,
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * mix(uLit.x, uLit.y, uNight);',
      ...(sim.map.fine && { rough: 'roughnessFactor = 0.62;' }),
    });
    this.glow = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { ...U, uHit: this.hit, uG1: { value: new THREE.Color(K.g1) }, uG2: { value: new THREE.Color(K.g2) }, uRun: { value: K.run ?? 1 } },
      vertexShader: /* glsl */ `
        attribute vec2 aRoot; attribute vec2 aSV;
        varying vec2 vSV; varying vec3 vW;
        ${V}
        void main() {
          vec3 w = position + ride(aRoot);
          vSV = aSV; vW = w;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vSV; varying vec3 vW;
        uniform vec4 uHit; uniform vec3 uG1, uG2; uniform float uRun;
        ${SKY_GLSL}
        void main() {
          float v = vSV.y;
          float d = length(vW - cameraPosition);
          // 往前跑的箭頭
          float x = fract((vSV.x - abs(v - 0.5) * 2.4) / 8.0 - uTime * 1.5);
          float chev = smoothstep(0.0, 0.05, x) * smoothstep(0.34, 0.26, x) * uRun;
          float top = smoothstep(0.86, 0.9, v);
          float hit = uHit.z * smoothstep(9.0, 0.0, length(vW.xz - uHit.xy));
          float a = 0.34 * (1.0 - v * 0.7) + chev * 0.6 * (0.5 + 0.5 * (1.0 - v)) + top * 0.95;
          vec3 col = mix(uG1, uG2, chev * 0.75 + top * 0.3);
          col = mix(col, vec3(1.0, 0.96, 0.85), clamp(hit, 0.0, 1.0));
          a *= mix(0.5, 1.0, smoothstep(0.0, 0.4, uNight)) + 0.5 * top; // 白天淡一點，讓得出後面的風景
          ${land ? `a *= mix(${(K.veil ?? 0.55).toFixed(2)}, 0.55, top);` : ''}
          a = (a + hit * 0.7) * smoothstep(420.0, 200.0, d) * smoothstep(0.8, 3.0, d);
          gl_FragColor = vec4(col * (1.0 + 0.7 * uNight + hit), clamp(a, 0.0, 1.0));
        }`,
    });
    const n = Math.round(L / STEP);
    const per = Math.round(CHUNK / STEP);
    const a = {};
    for (let c = 0; c < n; c += per) {
      const len = Math.min(per, n - c);
      const B = { pos: [], nor: [], root: [], s: [], idx: [] };
      const G = { pos: [], root: [], sv: [], idx: [] };
      const posts = [];
      for (const side of [-1, 1]) {
        const b0 = B.s.length;
        const g0 = G.sv.length / 2;
        for (let i = 0; i <= len; i++) {
          const s = ((c + i) % n) * (L / n);
          const sv = (c + i) * (L / n);
          tr.at(s, 0, a);
          const o = (a.w + RAIL.at) * side;
          tr.at(s, o, a);
          const { x, z, y: h } = a; // 海上 h = 0，由著色器跟著浪走
          for (let k = 0; k <= sides; k++) {
            const [cx, cy, nx, ny] = ring[k];
            B.pos.push(x - a.tz * cx * K.r, h + cy * K.r + K.y, z + a.tx * cx * K.r);
            B.nor.push(-a.tz * nx, ny, a.tx * nx);
            B.root.push(x, z);
            B.s.push(sv);
          }
          for (const v of [0, 1]) {
            G.pos.push(x, h + K.strip[v], z);
            G.root.push(x, z);
            G.sv.push(sv, v);
          }
          if (land && i < len && (c + i) % 2 === 0 && !bare(s) && !sim.map.torn?.some(([p, q]) => s > p * L - 0.5 && s < q * L + 0.5)) posts.push([x, h, z, a.tx, a.tz]);
          if (i === len) break;
          if (bare(s + L / n / 2)) continue;
          if (sim.map.torn?.some(([p, q]) => s + L / n > p * L - 0.3 && s < q * L + 0.3)) continue; // 鐵軌斷掉的地方
          if (tr.cliff && s < tr.cliff + 0.2 && s + L / n > tr.cliff - 0.2) continue; // 路斷掉的地方護欄也斷掉
          for (let k = 0; k < sides; k++) {
            const p = b0 + i * (sides + 1) + k;
            const r = p + sides + 1;
            B.idx.push(p, p + 1, r, p + 1, r + 1, r);
          }
          const p = g0 + i * 2;
          G.idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
        }
      }
      for (const [x, h, z, tx, tz] of posts) {
        // 立柱：四面的小方柱，跟護欄同一次繪製
        for (const [nx, nz] of [[-tz, tx], [tz, -tx], [tx, tz], [-tx, -tz]]) {
          const b = B.s.length;
          for (const [u, y] of [[-1, -0.3], [1, -0.3], [1, K.y + 0.1], [-1, K.y + 0.1]]) {
            B.pos.push(x + (nx - nz * u) * 0.12, h + y, z + (nz + nx * u) * 0.12);
            B.nor.push(nx, 0, nz);
            B.root.push(x, z);
            B.s.push(-1);
          }
          B.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
        }
      }
      const f = (arr, k) => new THREE.Float32BufferAttribute(arr, k);
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', f(B.pos, 3)).setAttribute('normal', f(B.nor, 3)).setAttribute('aRoot', f(B.root, 2)).setAttribute('aS', f(B.s, 1));
      bg.setIndex(B.idx);
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', f(G.pos, 3)).setAttribute('aRoot', f(G.root, 2)).setAttribute('aSV', f(G.sv, 2));
      gg.setIndex(G.idx);
      const m1 = new THREE.Mesh(bg, this.boom);
      m1.material.side = THREE.DoubleSide;
      const m2 = new THREE.Mesh(gg, this.glow);
      m2.renderOrder = 6;
      for (const m of [m1, m2]) {
        m.geometry.computeBoundingSphere();
        if (!land) m.geometry.boundingSphere.radius += 4; // 浪會把它推離原位
        m.receiveShadow = land && m === m1;
        m.matrixAutoUpdate = false;
        group.add(m);
      }
    }
    this.#boards(group, sim, V, tag, K);
  }

  /** 彎道外側的箭頭牌 */
  #boards(group, sim, V, tag, K) {
    const tr = sim.track;
    const L = tr.length;
    const list = { '-1': [], 1: [] };
    const a = {};
    for (let s = 0; s < L; s += 12) {
      tr.at(s, 0, a);
      if (Math.abs(a.k) < 0.0105) continue;
      if (sim.gates.some((g) => Math.abs(g.s - s) < 9)) continue;
      const turn = Math.sign(a.k); // 正 = 右彎，牌子立在左側
      if (sim.land && s < 8) continue;
      tr.at(s, -(a.w + RAIL.at + (tag ? 1.0 : 1.7)) * turn, a);
      list[turn].push([a.x, a.z, a.yaw + Math.PI + turn * 0.5, a.y]);
    }
    for (const turn of [-1, 1]) {
      const tex = canvasTexture(256, 128, (g, w, h) => {
        g.fillStyle = tag ? K.board ?? '#2a2030' : '#0a0e12';
        g.fillRect(0, 0, w, h);
        g.fillStyle = tag ? K.g1 : '#ff4a22';
        g.fillRect(0, 0, w, 9);
        g.fillRect(0, h - 9, w, 9);
        if (turn < 0) g.setTransform(-1, 0, 0, 1, w, 0);
        for (let i = 0; i < 3; i++) {
          const x = 26 + i * 72;
          g.fillStyle = i === 2 ? '#ffffff' : i ? '#ffd257' : '#ffb01f';
          g.beginPath();
          for (const [px, py] of [[0, 24], [30, 24], [62, 64], [30, 104], [0, 104], [32, 64]]) g.lineTo(x + px, py);
          g.fill();
        }
      });
      const face = patchMaterial(new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.5, roughness: 0.6, side: THREE.DoubleSide }), {
        key: `board${tag}`,
        vertPars: V,
        vert: 'transformed.y += ride((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz).y;',
      });
      const b = new Builder();
      b.box(3.5, 0.14, 0.14, mat4(0, 1.15, 0.12), '#1b242b').box(0.16, 2.6, 0.16, mat4(-1.2, 0.8, 0.14), '#1b242b').box(0.16, 2.6, 0.16, mat4(1.2, 0.8, 0.14), '#1b242b');
      if (!tag) b.box(3.3, 0.55, 1.1, mat4(0, -0.05, 0.2), '#d6401c');
      const frame = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), {
        key: `boardf${tag}`,
        vertPars: V,
        vert: 'transformed.y += ride((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz).y;',
      });
      const pl = new THREE.PlaneGeometry(3.6, 1.7);
      pl.rotateY(Math.PI).translate(0, 2.05, 0); // 正面朝 -Z，再由實例轉向來車
      const at = list[turn];
      for (const [g, m] of [[pl, face], [b.build(), frame]]) {
        const im = new THREE.InstancedMesh(g, m, at.length);
        at.forEach(([x, z, yaw, y], i) => im.setMatrixAt(i, mat4(x, y, z, 0, yaw + Math.PI, 0, tag ? 0.82 : 1)));
        im.frustumCulled = false;
        group.add(im);
      }
    }
    this.count = list[1].length + list['-1'].length;
  }

  /** 撞上浮欄：那一段亮起來 */
  flash(x, z, power) {
    this.hit.value.set(x, z, Math.max(this.hit.value.z, 0.5 + power));
  }

  update(dt) {
    this.hit.value.z *= Math.exp(-dt * 4.5);
  }
}
