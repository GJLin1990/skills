// 賽道兩側的浮欄：紅白浮筒 + 發光流光帶（流向＝前進方向）+ 彎道外側的箭頭牌。
// 頂點著色器用和海面同一組波，整條都貼著浪起伏，CPU 不用逐一更新。
import * as THREE from 'three';
import { RAIL } from '../sim/ski.js';
import { wavesGLSL } from '../sim/waves.js';
import { U, SEA_GLSL, SKY_GLSL, patchMaterial } from './env.js';
import { Builder, canvasTexture, mat4 } from './kit.js';

const STEP = 1.5; // 沿賽道每幾公尺一圈頂點
const CHUNK = 102; // 每段長度，方便視錐剔除
export const VERT = /* glsl */ `
${SEA_GLSL}
uniform float uTime;
${wavesGLSL()}
vec3 ride(vec2 p) { vec3 d, s; gerstner(p, uTime, seaMap(p).r, vec2(1.0), d, s); return d; }`;

export class Rails {
  constructor(group, sim, q) {
    this.hit = { value: new THREE.Vector4(0, 0, 0, 0) };
    const tr = sim.track;
    const L = tr.length;
    const sides = q.level > 0 ? 7 : 5;
    this.boom = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.45 }), {
      key: 'boom',
      vertPars: `attribute vec2 aRoot; attribute float aS; varying float vS;\n${VERT}`,
      vert: 'vS = aS; transformed += ride(aRoot);',
      fragPars: 'varying float vS;',
      color: /* glsl */ `
        float stripe = step(0.5, fract(vS / 6.0));
        float seam = smoothstep(0.0, 0.035, abs(fract(vS / 3.0) - 0.5) - 0.46);
        diffuseColor.rgb = mix(mix(vec3(0.83, 0.05, 0.015), vec3(0.93), stripe), vec3(0.02), seam);`,
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * (0.1 + 0.55 * uNight);',
    });
    this.glow = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { ...U, uHit: this.hit },
      vertexShader: /* glsl */ `
        attribute vec2 aRoot; attribute vec2 aSV;
        varying vec2 vSV; varying vec3 vW;
        ${VERT}
        void main() {
          vec3 w = position + ride(aRoot);
          vSV = aSV; vW = w;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vSV; varying vec3 vW;
        uniform vec4 uHit;
        ${SKY_GLSL}
        void main() {
          float v = vSV.y;
          float d = length(vW - cameraPosition);
          // 往前跑的箭頭
          float x = fract((vSV.x - abs(v - 0.5) * 2.4) / 8.0 - uTime * 1.5);
          float chev = smoothstep(0.0, 0.05, x) * smoothstep(0.34, 0.26, x);
          float top = smoothstep(0.86, 0.9, v);
          float hit = uHit.z * smoothstep(9.0, 0.0, length(vW.xz - uHit.xy));
          float a = 0.34 * (1.0 - v * 0.7) + chev * 0.6 * (0.5 + 0.5 * (1.0 - v)) + top * 0.95;
          vec3 col = mix(vec3(1.0, 0.11, 0.01), vec3(1.0, 0.62, 0.16), chev * 0.75 + top * 0.3);
          col = mix(col, vec3(1.0, 0.96, 0.85), clamp(hit, 0.0, 1.0));
          a *= mix(0.5, 1.0, smoothstep(0.0, 0.4, uNight)) + 0.5 * top; // 白天淡一點，讓得出後面的風景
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
      for (const side of [-1, 1]) {
        const b0 = B.s.length;
        const g0 = G.sv.length / 2;
        for (let i = 0; i <= len; i++) {
          const s = ((c + i) % n) * (L / n);
          const sv = (c + i) * (L / n);
          tr.at(s, 0, a);
          const o = (a.w + RAIL.at) * side;
          const x = a.x - a.tz * o;
          const z = a.z + a.tx * o;
          for (let k = 0; k <= sides; k++) {
            const t = (k / sides) * Math.PI * 2;
            const cx = Math.cos(t);
            const cy = Math.sin(t);
            B.pos.push(x - a.tz * cx * 0.52, cy * 0.52 + 0.14, z + a.tx * cx * 0.52);
            B.nor.push(-a.tz * cx, cy, a.tx * cx);
            B.root.push(x, z);
            B.s.push(sv);
          }
          for (const v of [0, 1]) {
            G.pos.push(x, 0.6 + v * 1.2, z);
            G.root.push(x, z);
            G.sv.push(sv, v);
          }
          if (i === len) break;
          for (let k = 0; k < sides; k++) {
            const p = b0 + i * (sides + 1) + k;
            const r = p + sides + 1;
            B.idx.push(p, p + 1, r, p + 1, r + 1, r);
          }
          const p = g0 + i * 2;
          G.idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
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
        m.geometry.boundingSphere.radius += 4; // 浪會把它推離原位
        m.matrixAutoUpdate = false;
        group.add(m);
      }
    }
    this.#boards(group, sim);
  }

  /** 彎道外側的箭頭牌 */
  #boards(group, sim) {
    const tr = sim.track;
    const L = tr.length;
    const list = { '-1': [], 1: [] };
    const a = {};
    for (let s = 0; s < L; s += 12) {
      tr.at(s, 0, a);
      if (Math.abs(a.k) < 0.0105) continue;
      if (sim.gates.some((g) => Math.abs(g.s - s) < 9)) continue;
      const turn = Math.sign(a.k); // 正 = 右彎，牌子立在左側
      const o = -(a.w + RAIL.at + 1.7) * turn;
      list[turn].push([a.x - a.tz * o, a.z + a.tx * o, a.yaw + Math.PI + turn * 0.5]);
    }
    for (const turn of [-1, 1]) {
      const tex = canvasTexture(256, 128, (g, w, h) => {
        g.fillStyle = '#0a0e12';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ff4a22';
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
        key: 'board',
        vertPars: VERT,
        vert: 'transformed.y += ride((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz).y;',
      });
      const b = new Builder();
      b.box(3.5, 0.14, 0.14, mat4(0, 1.15, 0.12), '#1b242b').box(0.16, 2.6, 0.16, mat4(-1.2, 0.8, 0.14), '#1b242b').box(0.16, 2.6, 0.16, mat4(1.2, 0.8, 0.14), '#1b242b').box(3.3, 0.55, 1.1, mat4(0, -0.05, 0.2), '#d6401c');
      const frame = patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), {
        key: 'boardf',
        vertPars: VERT,
        vert: 'transformed.y += ride((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz).y;',
      });
      const pl = new THREE.PlaneGeometry(3.6, 1.7);
      pl.rotateY(Math.PI).translate(0, 2.05, 0); // 正面朝 -Z，再由實例轉向來車
      const at = list[turn];
      for (const [g, m] of [[pl, face], [b.build(), frame]]) {
        const im = new THREE.InstancedMesh(g, m, at.length);
        at.forEach(([x, z, yaw], i) => im.setMatrixAt(i, mat4(x, 0, z, 0, yaw + Math.PI)));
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
