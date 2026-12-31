// 海面：Gerstner 大浪（與物理同源）+ 即時波動方程尾流 + 細波法線 + 泡沫
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { wavesGLSL } from '../sim/waves.js';
import { U, SKY_GLSL, SEA_GLSL } from './env.js';

const WAKE_SPAN = 132; // 尾流模擬覆蓋的公尺數

/** 跟著玩家移動的 2D 波動方程：R 高度　G 速度　B 泡沫 */
export class WakeField {
  constructor(renderer, res) {
    this.renderer = renderer;
    this.res = res;
    const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    this.a = new THREE.WebGLRenderTarget(res, res, opt);
    this.b = new THREE.WebGLRenderTarget(res, res, opt);
    this.cell = WAKE_SPAN / res;
    this.center = new THREE.Vector2(1e6, 1e6);
    this.rect = new THREE.Vector4(0, 0, WAKE_SPAN, 0); // 中心 xz、跨度、啟用
    this.segs = Array.from({ length: 6 }, () => new THREE.Vector4());
    this.str = Array.from({ length: 6 }, () => new THREE.Vector4());
    this.mat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uPrev: { value: null },
        uShift: { value: new THREE.Vector2() },
        uTexel: { value: 1 / res },
        uCenter: { value: new THREE.Vector2() },
        uSpan: { value: WAKE_SPAN },
        uC2: { value: 0.1 },
        uSeg: { value: this.segs },
        uStr: { value: this.str },
        uDecay: { value: 0.986 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D uPrev;
        uniform vec2 uShift, uCenter;
        uniform float uTexel, uSpan, uC2, uDecay;
        uniform vec4 uSeg[6];
        uniform vec4 uStr[6];
        void main() {
          vec2 uv = vUv + uShift;
          vec3 c = texture2D(uPrev, uv).rgb;
          vec3 l = texture2D(uPrev, uv - vec2(uTexel, 0.0)).rgb;
          vec3 r = texture2D(uPrev, uv + vec2(uTexel, 0.0)).rgb;
          vec3 d = texture2D(uPrev, uv - vec2(0.0, uTexel)).rgb;
          vec3 u = texture2D(uPrev, uv + vec2(0.0, uTexel)).rgb;
          vec2 e = min(uv, 1.0 - uv);
          float inside = step(0.0, min(e.x, e.y));
          float edge = smoothstep(0.0, 0.05, min(vUv.x, min(vUv.y, min(1.0 - vUv.x, 1.0 - vUv.y))));
          float lap = l.r + r.r + d.r + u.r - 4.0 * c.r;
          float v = (c.g + lap * uC2) * 0.985;
          float h = (c.r + v) * 0.9965;
          float f = mix(c.b, (l.b + r.b + d.b + u.b) * 0.25, 0.06) * uDecay;
          h *= inside; v *= inside; f *= inside;
          vec2 p = uCenter + (vUv - 0.5) * uSpan;
          for (int i = 0; i < 6; i++) {
            vec4 sg = uSeg[i]; vec4 st = uStr[i];
            if (st.x + st.y <= 0.0) continue;
            vec2 ab = sg.zw - sg.xy; vec2 ap = p - sg.xy;
            float k = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
            float q = length(ap - ab * k);
            v -= st.x * exp(-q * q / (0.55 * 0.55));
            float n = fract(sin(dot(floor(p * 5.0), vec2(12.9898, 78.233))) * 43758.5453);
            f = max(f, st.y * smoothstep(st.z, st.z * 0.2, q) * (0.62 + 0.38 * n));
          }
          gl_FragColor = vec4(clamp(h, -0.9, 0.9) * edge, clamp(v, -0.5, 0.5) * edge, f * edge, 1.0);
        }`,
    });
    this.quad = new FullScreenQuad(this.mat);
    this.clear();
  }

  clear() {
    const r = this.renderer;
    const old = r.getRenderTarget();
    r.setClearColor(0x000000, 1);
    for (const t of [this.a, this.b]) {
      r.setRenderTarget(t);
      r.clear(true, false, false);
    }
    r.setRenderTarget(old);
    this.last = null;
  }

  /** skis: [{x,z, press, foam, width}] 最多 6 個；steps 為固定步數 */
  update(cx, cz, skis, steps) {
    const { cell, mat, renderer } = this;
    const nx = Math.round(cx / cell) * cell;
    const nz = Math.round(cz / cell) * cell;
    if (Math.hypot(nx - this.center.x, nz - this.center.y) > WAKE_SPAN * 0.5) {
      this.center.set(nx, nz);
      this.clear();
    }
    const u = mat.uniforms;
    u.uShift.value.set((nx - this.center.x) / WAKE_SPAN, (nz - this.center.y) / WAKE_SPAN);
    this.center.set(nx, nz);
    u.uCenter.value.copy(this.center);
    const dx = this.cell;
    const wave = 5.2 / 60 / dx;
    u.uC2.value = Math.min(0.24, wave * wave);
    const prev = this.last ?? skis.map((s) => ({ x: s.x, z: s.z }));
    const old = renderer.getRenderTarget();
    const n = Math.max(1, Math.min(3, steps));
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < 6; i++) {
        const s = skis[i];
        if (!s || !prev[i] || Math.hypot(s.x - prev[i].x, s.z - prev[i].z) > 6) {
          this.str[i].set(0, 0, 1, 0);
          continue;
        }
        const a = k / n;
        const b = (k + 1) / n;
        this.segs[i].set(
          prev[i].x + (s.x - prev[i].x) * a,
          prev[i].z + (s.z - prev[i].z) * a,
          prev[i].x + (s.x - prev[i].x) * b,
          prev[i].z + (s.z - prev[i].z) * b,
        );
        this.str[i].set(s.press, s.foam, s.width, 0);
      }
      u.uPrev.value = this.a.texture;
      renderer.setRenderTarget(this.b);
      this.quad.render(renderer);
      [this.a, this.b] = [this.b, this.a];
      u.uShift.value.set(0, 0);
    }
    renderer.setRenderTarget(old);
    this.last = skis.map((s) => ({ x: s.x, z: s.z }));
    this.rect.set(this.center.x, this.center.y, WAKE_SPAN, 1);
  }

  dispose() {
    this.a.dispose();
    this.b.dispose();
    this.quad.dispose();
    this.mat.dispose();
  }
}

export class Ocean {
  constructor(time, q) {
    this.uniforms = {
      ...U,
      uDeep: { value: new THREE.Color() },
      uScatter: { value: new THREE.Color() },
      uSand: { value: new THREE.Color() },
      uSss: { value: new THREE.Color() },
      uWake: { value: null },
      uWakeRect: { value: new THREE.Vector4(0, 0, 1, 0) },
      uWakeTexel: { value: 1 / 512 },
      uAmpScale: { value: 1 },
      uBlob: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, -99)) },
      uLamp: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) },
      uLampCol: { value: Array.from({ length: 6 }, () => new THREE.Color(0, 0, 0)) },
    };
    this.setTime(time);
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      defines: { DETAIL: q.waterDetail },
      vertexShader: /* glsl */ `
        uniform float uTime, uAmpScale;
        uniform sampler2D uWake;
        uniform vec4 uWakeRect;
        varying vec3 vW;
        varying vec2 vP;
        varying vec3 vSlope;
        varying float vH;
        ${SEA_GLSL}
        ${wavesGLSL()}
        void main() {
          vec2 p = (modelMatrix * vec4(position, 1.0)).xz;
          float dist = length(p - cameraPosition.xz);
          float amp = seaMap(p).r * uAmpScale;
          vec2 fade = vec2(1.0 - smoothstep(500.0, 900.0, dist), 1.0 - smoothstep(110.0, 230.0, dist));
          vec3 disp, slope;
          gerstner(p, uTime, amp, fade, disp, slope);
          vec3 w = vec3(p.x, 0.0, p.y) + disp;
          vec2 wu = (w.xz - uWakeRect.xy) / uWakeRect.z + 0.5;
          if (uWakeRect.w > 0.5 && dist < 46.0 && wu.x > 0.0 && wu.x < 1.0 && wu.y > 0.0 && wu.y < 1.0)
            w.y += clamp(texture2D(uWake, wu).r, -0.45, 0.5) * (1.0 - smoothstep(24.0, 46.0, dist));
          vW = w; vP = p; vSlope = slope; vH = disp.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW;
        varying vec2 vP;
        varying vec3 vSlope;
        varying float vH;
        uniform sampler2D uNoise, uRipple, uWake;
        uniform vec4 uWakeRect;
        uniform float uWakeTexel, uCover;
        uniform vec3 uDeep, uScatter, uSand, uSss, uHemi, uCloud;
        uniform vec4 uBlob[6];
        uniform vec4 uLamp[6];
        uniform vec3 uLampCol[6];
        ${SKY_GLSL}
        ${SEA_GLSL}
        vec4 rip(vec2 p) { return texture2D(uRipple, p) * 2.0 - 1.0; }
        void main() {
          vec3 toCam = cameraPosition - vW;
          float dist = length(toCam);
          vec3 V = toCam / dist;
          vec4 sea = seaMap(vW.xz);
          float amp = sea.r;
          float near = 1.0 - smoothstep(20.0, 150.0, dist);
          float far = smoothstep(60.0, 420.0, dist);

          // --- 法線：大浪 + 兩層細波 + 尾流梯度 ---
          vec2 sl = vSlope.xz;
          vec2 q = vP;
          vec4 r1 = rip(q * 0.043 + uTime * vec2(0.018, 0.011));
          vec4 r2 = rip(q * vec2(0.121, 0.109) + uTime * vec2(-0.026, 0.031));
          float cat = (0.55 + 0.75 * texture2D(uNoise, q * 0.0045 + uTime * 0.0006).r); // 貓掌風：一塊一塊的粗糙海面
          sl += (r1.rg * 0.30 + r1.ba * 0.10 * near) * cat * (1.0 - far * 0.55);
          sl += (r2.rg * 0.17 + r2.ba * 0.10) * cat * (0.25 + 0.75 * near);
          #if DETAIL > 0
            sl += rip(q * 0.41 + uTime * vec2(0.05, -0.043)).rg * 0.13 * (1.0 - smoothstep(4.0, 46.0, dist));
          #endif

          float wf = 0.0; vec2 wg = vec2(0.0);
          vec2 wu = (vW.xz - uWakeRect.xy) / uWakeRect.z + 0.5;
          vec2 we = min(wu, 1.0 - wu);
          if (uWakeRect.w > 0.5 && min(we.x, we.y) > 0.004) {
            vec4 wk = texture2D(uWake, wu);
            wf = wk.b;
            float x1 = texture2D(uWake, wu + vec2(uWakeTexel, 0.0)).r - texture2D(uWake, wu - vec2(uWakeTexel, 0.0)).r;
            float y1 = texture2D(uWake, wu + vec2(0.0, uWakeTexel)).r - texture2D(uWake, wu - vec2(0.0, uWakeTexel)).r;
            wg = vec2(x1, y1) / (2.0 * uWakeTexel * uWakeRect.z);
            sl += clamp(wg * 1.6, -0.9, 0.9);
          }
          vec3 N = normalize(vec3(-sl.x, 1.0 - vSlope.y, -sl.y));
          // 遠處把法線往上壓，避免閃爍
          N = normalize(mix(N, vec3(0.0, 1.0, 0.0), far * 0.55));
          if (dot(N, V) < 0.02) N = normalize(N + V * (0.02 - dot(N, V)));

          float shade = sunShade(vW + vec3(0.0, 0.3, 0.0));
          float NV = max(dot(N, V), 0.0);
          float F = 0.02 + 0.98 * pow(1.0 - NV, 5.0);
          F = mix(F, min(F, 0.62), far); // 遠處粗糙海面不會全反射

          // --- 水體顏色：吸收 + 散射，淺處透出沙底與焦散 ---
          float dep = max(sea.g + vH * 0.6, 0.02);
          float path = dep * (1.0 + 0.7 * (1.0 - NV));
          vec3 absorb = exp(-path * vec3(0.62, 0.115, 0.085));
          vec3 L = uSun;
          float sunUp = max(L.y, 0.0);
          vec3 amb = uHemi;
          vec3 light = uSunCol * (0.25 + 0.75 * shade) * (0.34 + 0.66 * sunUp) * 0.30 + amb * 0.62;
          vec3 bed = uSand;
          #if DETAIL > 0
            if (dep < 7.0) {
              vec2 cp = vW.xz + V.xz / max(V.y, 0.25) * dep * -0.5 + sl * 1.4;
              float ca = min(texture2D(uNoise, cp * 0.062 + uTime * 0.012).a, texture2D(uNoise, cp * 0.055 - uTime * 0.014 + 0.4).a);
              bed *= 0.72 + ca * 2.6 * shade;
            }
          #endif
          vec3 water = mix(uScatter, uDeep, 1.0 - exp(-dep * 0.17));
          vec3 body = (bed * absorb + water * (1.0 - absorb)) * light;
          // 浪尖透光
          float back = pow(max(dot(V, -normalize(vec3(L.x, 0.12, L.z))), 0.0), 3.0);
          float crest = clamp(vH * 0.75 + 0.22 + length(vSlope.xz) * 0.35, 0.0, 1.6);
          body += uSss * uSunCol * (0.018 + 0.17 * back) * crest * crest * (0.3 + 0.7 * shade) * (0.4 + amp * 0.6);

          // --- 反射：天空 + 雲 ---
          vec3 R = reflect(-V, N);
          R.y = abs(R.y) + 0.02;
          R = normalize(R);
          vec3 refl = skyBase(R);
          #if DETAIL > 0
            float cl = texture2D(uNoise, R.xz / (R.y + 0.16) * 0.085, 1.0).r;
            refl = mix(refl, uCloud, smoothstep(1.0 - uCover * 0.62 - 0.18, 1.0 - uCover * 0.62 + 0.1, cl * 1.06) * 0.42 * smoothstep(0.02, 0.2, R.y));
          #endif
          // 岸邊的崖壁倒影：離岸近且視線往岸邊時，把反射壓暗
          float cliff = 1.0 - smoothstep(0.0, 15.0, sea.b);
          vec3 rockRef = mix(vec3(0.055, 0.05, 0.045), uHemi * 0.12, 0.4) * (0.6 + 0.8 * shade);
          refl = mix(refl, rockRef, cliff * 0.62 * smoothstep(0.75, 0.15, R.y) * step(0.0, 9.0 - dep));

          // --- 陽光碎片 ---
          vec3 H = normalize(L + V);
          float NH = max(dot(N, H), 0.0);
          float rough = mix(0.085, 0.23, smoothstep(10.0, 300.0, dist));
          float a2 = rough * rough * rough * rough + 1e-5;
          float dn = NH * NH * (a2 - 1.0) + 1.0;
          float spec = a2 / (3.14159 * dn * dn);
          float Fs = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
          vec3 sunSpec = uSunCol * min(spec * Fs * 0.26 * max(dot(N, L), 0.0), 9.0) * shade;

          vec3 col = mix(body, refl, F) + sunSpec;

          // --- 泡沫 ---
          float lace = texture2D(uNoise, vP * 0.115 + sl * 0.03).g;
          float lace2 = texture2D(uNoise, vP * 0.036 + uTime * 0.003).g;
          float cap = smoothstep(0.30, 0.62, vSlope.y * 1.15 + vH * 0.16 + (lace2 - 0.5) * 0.12) * (1.0 - far * 0.6);
          float shoreD = sea.b + (lace2 - 0.5) * 3.0 + sin(uTime * 0.7 + vP.x * 0.11 + vP.y * 0.09) * 0.8;
          float shoreF = smoothstep(4.6, -0.4, shoreD) * 0.95 + smoothstep(1.1, 0.0, abs(shoreD - 7.4 + sin(uTime * 0.45) * 1.8)) * 0.32 * (1.0 - cliff * 0.3);
          float amt = clamp(max(cap * 0.8, max(shoreF * 0.8, wf * 1.08)), 0.0, 1.0);
          float foam = smoothstep(1.0 - amt, 1.0 - amt + 0.36, lace * 0.62 + lace2 * 0.30 + 0.10) * smoothstep(0.02, 0.16, amt);
          foam = max(foam, smoothstep(0.80, 1.0, wf) * 0.88);
          vec3 foamCol = (uSunCol * (0.24 + 0.2 * max(dot(N, L), 0.0)) * (0.22 + 0.78 * shade) + amb * 0.62);
          foamCol = mix(foamCol, vec3(dot(foamCol, vec3(0.3, 0.5, 0.2))), 0.4);
          // 夜光浪：晚上的尾流會發出藍綠光
          vec3 biolum = vec3(0.05, 0.9, 1.0) * uNight * step(0.5, uNight) * (wf * wf * 1.5 + min(length(wg), 1.0) * 0.45 + cap * 0.2) * (0.35 + lace);
          col = mix(col, foamCol, foam * 0.93);
          col += biolum;

          // --- 摩托的接觸陰影 ---
          for (int i = 0; i < 6; i++) {
            vec4 b = uBlob[i];
            vec2 dv = vW.xz - b.xy;
            if (dot(dv, dv) > 16.0) continue;
            vec2 hd = vec2(sin(b.z), cos(b.z));
            float u = dot(dv, hd) / 1.9, w = (dv.x * hd.y - dv.y * hd.x) / 0.85;
            float air = clamp(b.w - vW.y, 0.0, 6.0);
            float rr = sqrt(u * u + w * w) / (1.0 + air * 0.35);
            col *= 1.0 - 0.62 * smoothstep(1.25, 0.35, rr) / (1.0 + air * 1.1);
          }
          // 夜間燈火倒影
          if (uNight > 0.5) {
            for (int i = 0; i < 6; i++) {
              vec4 lm = uLamp[i];
              if (lm.w <= 0.0) continue;
              vec3 lv = lm.xyz - vW; float ld = length(lv); lv /= ld;
              float hs = pow(max(dot(N, normalize(lv + V)), 0.0), 90.0);
              col += uLampCol[i] * lm.w * (hs * 1.4 + 0.02 * max(dot(N, lv), 0.0)) / (1.0 + ld * ld * 0.004);
            }
          }
          col = aerial(col, -V, dist);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(this.#grid(q.waterRings, q.waterSegs), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  setTime(t) {
    this.uniforms.uDeep.value.copy(t.deep);
    this.uniforms.uScatter.value.copy(t.scatter);
    this.uniforms.uSand.value.copy(t.sand);
    this.uniforms.uSss.value.copy(t.sss);
  }

  // 以鏡頭為中心的極座標網格：近處密、遠處疏
  #grid(rings, segs) {
    const pos = [];
    const idx = [];
    pos.push(0, 0, 0);
    const R = 2600;
    for (let i = 1; i <= rings; i++) {
      const u = i / rings;
      const r = i * 0.34 * (1 - u) + R * Math.pow(u, 5.2) + 34 * u * u;
      for (let j = 0; j < segs; j++) {
        const a = ((j + (i % 2) * 0.5) / segs) * Math.PI * 2;
        pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
      }
    }
    for (let j = 0; j < segs; j++) idx.push(0, 1 + j, 1 + ((j + 1) % segs));
    for (let i = 0; i < rings - 1; i++) {
      const a = 1 + i * segs;
      const b = a + segs;
      const odd = (i + 1) % 2;
      for (let j = 0; j < segs; j++) {
        const k = (j + 1) % segs;
        if (odd) idx.push(a + j, b + j, b + k, a + j, b + k, a + k);
        else idx.push(a + j, b + j, a + k, a + k, b + j, b + k);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }

  update(camera, wake) {
    this.mesh.position.set(camera.position.x, 0, camera.position.z);
    this.mesh.updateMatrixWorld();
    if (wake) {
      this.uniforms.uWake.value = wake.a.texture;
      this.uniforms.uWakeRect.value.copy(wake.rect);
      this.uniforms.uWakeTexel.value = 1 / wake.res;
    }
  }
}
