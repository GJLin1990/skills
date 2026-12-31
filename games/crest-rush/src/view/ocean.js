// 海面：Gerstner 大浪（與物理同源）+ 風浪頻譜細波 + 即時波動方程尾流 + 泡沫
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { dented, wavesGLSL } from '../sim/waves.js';
import { U, SKY_GLSL, SEA_GLSL } from './env.js';
import { Spectrum, TILES } from './spectrum.js';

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
  constructor(renderer, time, q) {
    this.spectrum = new Spectrum(renderer, [128, 192, 256][q.level], 2);
    const [rip0, rip1] = this.spectrum.maps;
    this.uniforms = {
      ...U,
      uDeep: { value: new THREE.Color() },
      uScatter: { value: new THREE.Color() },
      uSand: { value: new THREE.Color() },
      uSss: { value: new THREE.Color() },
      uRip0: { value: rip0.texture },
      uRip1: { value: rip1.texture },
      uWake: { value: null },
      uWakeRect: { value: new THREE.Vector4(0, 0, 1, 0) },
      uWakeTexel: { value: 1 / 512 },
      uMirror: { value: null },
      uMirrorM: { value: new THREE.Matrix4() },
      uMirrorOn: { value: 0 },
      uAmpScale: { value: 1 },
      uBlob: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, -99)) },
      uWhirl: { value: Array.from({ length: 2 }, () => new THREE.Vector4(1e6, 1e6, 1, 1)) }, // 最近的兩個漩渦：xz、半徑、方向
      uLamp: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) },
      uLampCol: { value: Array.from({ length: 6 }, () => new THREE.Color(0, 0, 0)) },
    };
    this.setTime(time);
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      defines: { DETAIL: q.waterDetail, TILE0: TILES[0].toFixed(2), TILE1: TILES[1].toFixed(2) },
      vertexShader: /* glsl */ `
        uniform float uTime, uAmpScale;
        uniform sampler2D uWake;
        uniform vec4 uWakeRect;
        varying vec3 vW;
        varying vec2 vP;
        varying vec3 vSlope;
        varying float vH;
        varying vec3 vFoam; // 剛碎的浪、碎過的浪、風的強弱
        varying vec3 vBig; // 大尺度的斑塊：沙洲、礁石、泡沫帶（變化很慢，在頂點取樣就夠）
        uniform sampler2D uNoise, uRip0;
        ${SEA_GLSL}
        ${wavesGLSL()}
        float broke(vec2 p, float t, float amp, vec2 fade) {
          vec3 d, s;
          gerstner(p, t, amp, fade, d, s);
          return s.y * 1.18 + (d.y - gSwell) * 0.17 + gCrest * 0.75;
        }
        void main() {
          vec2 p = (modelMatrix * vec4(position, 1.0)).xz;
          float dist = length(p - cameraPosition.xz);
          float amp = seaMap(p).r * uAmpScale;
          vec2 fade = vec2(1.0 - smoothstep(500.0, 900.0, dist), 1.0 - smoothstep(110.0, 230.0, dist));
          vec3 disp, slope;
          gerstner(p, uTime, amp, fade, disp, slope);
          vec3 w = vec3(p.x, 0.0, p.y) + disp;
          // 貓掌風：一塊一塊的粗糙海面；近處讓短浪真的隆起來
          float cat = 0.50 + 0.95 * smoothstep(0.30, 0.70, textureLod(uNoise, p * 0.0045 + uTime * 0.0006, 1.0).r);
          cat *= 0.72 + 0.28 * min(amp, 1.2);
          if (dist < 60.0) w.y += textureLod(uRip0, p / TILE0, 1.0).b * cat * (1.0 - smoothstep(22.0, 60.0, dist));
          // 浪往前走，碎掉的泡沫留在原地：回頭看這個點剛剛有沒有碎過
          float now = slope.y * 1.18 + (disp.y - gSwell) * 0.17 + gCrest * 0.75, was = now;
          #if DETAIL > 0
            if (dist < 420.0) {
              was = max(was, broke(p, uTime - 0.55, amp, fade) - 0.03);
              was = max(was, broke(p, uTime - 1.25, amp, fade) - 0.08);
              was = max(was, broke(p, uTime - 2.3, amp, fade) - 0.15);
            }
          #endif
          vFoam = vec3(now, was, cat);
          vBig = vec3(textureLod(uNoise, w.xz * 0.0046 + 0.17, 0.0).r, textureLod(uNoise, w.zx * 0.0083 + 0.43, 0.0).r, textureLod(uNoise, vec2(dot(p, vec2(0.82, 0.57)), dot(p, vec2(-0.57, 0.82))) * 0.0071 + 0.6, 0.0).r);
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
        varying vec3 vFoam;
        varying vec3 vBig;
        uniform sampler2D uNoise, uRip0, uRip1, uWake;
        uniform vec4 uWakeRect;
        uniform float uWakeTexel, uCover;
        uniform vec3 uDeep, uScatter, uSand, uSss, uHemi, uCloud;
        #if DETAIL > 0
          uniform sampler2D uMirror; uniform mat4 uMirrorM; uniform float uMirrorOn;
        #endif
        uniform vec4 uBlob[6];
        uniform vec4 uWhirl[2];
        uniform vec4 uLamp[6];
        uniform vec3 uLampCol[6];
        ${SKY_GLSL}
        ${SEA_GLSL}
        const mat2 M1 = mat2(0.8, 0.6, -0.6, 0.8), M2 = mat2(0.28, -0.96, 0.96, 0.28);
        void main() {
          vec3 toCam = cameraPosition - vW;
          float dist = length(toCam);
          vec3 V = toCam / dist;
          vec4 sea = seaMap(vW.xz);
          float amp = sea.r;
          float far = smoothstep(60.0, 420.0, dist);

          // --- 法線：大浪 + 風浪頻譜（轉不同角度疊起來，看不出重複）+ 尾流梯度 ---
          vec2 sl = vSlope.xz;
          float cat = vFoam.z;
          vec4 a0 = texture2D(uRip0, vP / TILE0);
          vec4 a1 = texture2D(uRip1, M1 * vP / TILE1);
          vec2 chop = a0.rg + a1.rg * M1 * 0.9;
          float pinch = a0.a * 0.5 + a1.a * 0.12;
          #if DETAIL > 1
            chop = chop * 0.82 + texture2D(uRip0, M2 * vP / (TILE0 * 1.83)).rg * M2 * 0.62;
            float cap1 = 1.0 - smoothstep(3.0, 16.0, dist);
            if (cap1 > 0.0) chop += (texture2D(uRip1, M2 * vP.yx / (TILE1 * 0.27)).rg * M2).yx * 0.42 * cap1;
          #endif
          sl += chop * cat;
          // 看不清的細波不會消失，而是變成「粗糙度」：反射變糊、反光變寬
          float s2 = 0.0011 + cat * cat * 0.040 * smoothstep(5.0, 150.0, dist);
          float sv = sqrt(s2);

          float wf = 0.0; vec2 wg = vec2(0.0);
          vec2 wu = (vW.xz - uWakeRect.xy) / uWakeRect.z + 0.5;
          vec2 we = min(wu, 1.0 - wu);
          if (uWakeRect.w > 0.5 && min(we.x, we.y) > 0.004) {
            vec4 wk = texture2D(uWake, wu);
            wf = wk.b;
            wg = (vec2(texture2D(uWake, wu + vec2(uWakeTexel, 0.0)).r, texture2D(uWake, wu + vec2(0.0, uWakeTexel)).r) - wk.r) / (uWakeTexel * uWakeRect.z);
            sl += clamp(wg * 1.6, -0.9, 0.9);
          }
          // --- 漩渦：三道白色的水臂往中間捲，水面一絲一絲跟著轉，正中間是深不見底的洞 ---
          float whF = 0.0, whM = 0.0, whEye = 0.0, whWeb = 0.0;
          for (int i = 0; i < 2; i++) {
            vec4 wh = uWhirl[i];
            vec2 d = vW.xz - wh.xy;
            float r = length(d) / wh.z;
            if (r > 1.7) continue;
            float a = atan(d.x, d.y) * wh.w, lr = log(r + 0.05);
            float u1 = a / 6.28318, lod = clamp(log2(dist * 0.045), 0.0, 4.0);
            float s1 = textureLod(uNoise, vec2(u1 - uTime * 0.30, lr * 1.15 + u1 + uTime * 0.16), lod).g;
            float s3 = textureLod(uNoise, vec2(u1 * 3.0 - uTime * 0.90, lr * 2.6 + u1 * 2.0 + uTime * 0.30), lod).b;
            float ph = 3.0 * a + lr * 5.6 - uTime * 5.2 + (s1 - 0.5) * 2.2;
            float arm = 0.5 + 0.5 * sin(ph);
            float ring = smoothstep(1.55, 0.95, r) * smoothstep(0.10, 0.34, r);
            whM = smoothstep(1.6, 1.0, r);
            whWeb = s1 * 0.6 + s3 * 0.4;
            whF = ring * clamp(arm * arm * arm * 0.95 + 0.30 * smoothstep(1.35, 1.0, r) * smoothstep(0.75, 1.0, r) + 0.16, 0.0, 1.0);
            whEye = smoothstep(0.52, 0.06, r);
            vec2 rd = d / max(length(d), 0.05), td = vec2(rd.y, -rd.x) * wh.w;
            sl *= 1.0 - 0.45 * whM; // 被轉得滑滑亮亮的，小碎浪少一點
            sl += (rd * 5.6 + td * 3.0) / (r * wh.z + 1.4) * cos(ph) * 0.20 * ring;
          }
          vec3 N = normalize(vec3(-sl.x, 1.0 - vSlope.y, -sl.y));
          // 遠處把法線往上壓，避免閃爍
          N = normalize(mix(N, vec3(0.0, 1.0, 0.0), far * 0.35));
          if (dot(N, V) < 0.02) N = normalize(N + V * (0.02 - dot(N, V)));

          float shade = smoothstep(sea.a - 1.6, sea.a + 0.7, vW.y + 0.3);
          float NV = max(dot(N, V), 0.0);
          // 粗糙海面的平均菲涅耳（Bruneton 2010）：遠處不會變成一面鏡子
          float F = 0.02 + 0.98 * pow(1.0 - NV, 5.0 * exp(-2.69 * sv)) / (1.0 + 22.7 * pow(sv, 1.5));

          // --- 水體顏色：吸收 + 散射，淺處透出沙底與焦散 ---
          float dep = max(sea.g + vH * 0.6, 0.02);
          // 澎湖的海是拼布：沙洲透亮、礁石和海草暗沉，中間才是深藍
          float fl2 = texture2D(uNoise, vW.xz * 0.019).b;
          float bar = smoothstep(0.53, 0.68, vBig.x + (fl2 - 0.5) * 0.22);
          float reef = smoothstep(0.55, 0.70, vBig.y + (fl2 - 0.5) * 0.45);
          dep = mix(dep, min(dep, 1.7 + fl2 * 1.6), bar * 0.86 * smoothstep(2.0, 7.0, dep));
          float path = dep * (1.0 + 0.7 * (1.0 - NV));
          vec3 absorb = exp(-path * vec3(0.62, 0.115, 0.085));
          vec3 L = uSun;
          float sunUp = max(L.y, 0.0);
          vec3 amb = uHemi;
          vec3 light = uSunCol * (0.25 + 0.75 * shade) * (0.34 + 0.66 * mix(sunUp, max(dot(N, L), 0.0), 0.65)) * 0.30 + amb * 0.62;
          light = mix(light, vec3(dot(light, vec3(0.3, 0.55, 0.15))), 0.45); // 水裡來回散射過的光會變得比較中性
          vec3 bed = mix(uSand, uSand * vec3(0.16, 0.25, 0.20), reef * 0.85);
          #if DETAIL > 0
            if (dep < 6.0) {
              vec2 cp = vW.xz + V.xz / max(V.y, 0.25) * dep * -0.5 + sl * 1.4;
              float ca = min(texture2D(uNoise, cp * 0.118 + uTime * 0.017).a, texture2D(uNoise, cp * 0.101 - uTime * 0.019 + 0.4).a);
              bed *= mix(1.0, 0.80 + pow(ca, 1.3) * 2.3 * shade, smoothstep(6.0, 2.5, dep));
            }
          #endif
          vec3 water = mix(uScatter, uDeep, 1.0 - exp(-dep * 0.17)) * (1.0 - 0.34 * reef * smoothstep(9.0, 3.0, dep));
          vec3 body = (bed * absorb + water * (1.0 - absorb)) * light;
          body *= 1.0 - 0.86 * whEye - 0.24 * whM * (1.0 - whEye);
          // 浪尖透光
          float back = pow(max(dot(V, -normalize(vec3(L.x, 0.12, L.z))), 0.0), 3.0);
          float crest = clamp(vH * 0.75 + 0.22 + length(vSlope.xz) * 0.35, 0.0, 1.6);
          body += uSss * uSunCol * (0.03 + 0.24 * back) * crest * crest * (0.3 + 0.7 * shade) * (0.4 + amp * 0.6);

          // --- 反射：天空 + 雲 ---
          vec3 R = reflect(-V, N);
          R.y = abs(R.y) + 0.015 + s2 * 3.0; // 遠處看得到的都是朝向自己的波面，映的是比較高的天空
          R = normalize(R);
          vec3 refl = skyBase(R);
          #if DETAIL > 0
            float cl = texture2D(uNoise, R.xz / (R.y + 0.16) * 0.085, 1.0).r;
            refl = mix(refl, uCloud, smoothstep(1.0 - uCover * 0.62 - 0.18, 1.0 - uCover * 0.62 + 0.1, cl * 1.06) * 0.42 * smoothstep(0.02, 0.2, R.y));
          #endif
          // 岸邊的崖壁倒影：離岸近且視線往岸邊時，把反射壓暗
          float cliff = 1.0 - smoothstep(0.0, 15.0, sea.b);
          float mir = 0.0;
          #if DETAIL > 0
          mir = uMirrorOn;
          #endif
          vec3 rockRef = mix(vec3(0.055, 0.05, 0.045), uHemi * 0.12, 0.4) * (0.6 + 0.8 * shade);
          refl = mix(refl, rockRef, (1.0 - mir) * cliff * 0.62 * smoothstep(0.75, 0.15, R.y) * step(0.0, 9.0 - dep));

          #if DETAIL > 0
            if (mir > 0.5) {
              // 真倒影：波面斜率把影子上下拉長、左右揉碎；越遠越模糊
              vec4 mp = uMirrorM * vec4(vW.x, vW.y * 0.3, vW.z, 1.0);
              vec2 vd = normalize(V.xz + 1e-5);
              vec2 ns = N.xz * (0.35 + 0.65 * smoothstep(3.0, 40.0, dist));
              vec2 mu = mp.xy / mp.w + vec2((ns.x * vd.y - ns.y * vd.x) * 0.11, dot(ns, vd) * 0.24);
              vec2 me = min(mu, 1.0 - mu);
              vec4 mc = texture2D(uMirror, mu, 0.6 + 1.6 * smoothstep(20.0, 220.0, dist));
              mc *= smoothstep(0.0, 0.05, min(me.x, me.y)) * (1.0 - far * 0.35);
              refl = refl * (1.0 - mc.a) + mc.rgb;
              F = mix(F, min(0.85, F * 1.3 + 0.07), mc.a);
            }
          #endif

          // --- 陽光碎片：依波面斜率的機率分布（Cox–Munk）算反光，太陽下方自然拉出一條光路 ---
          vec3 H = normalize(L + V);
          float Fs = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
          vec2 dz = N.xz / N.y - H.xz / max(H.y, 0.08);
          float sg = s2 + 0.0009;
          float pd = exp(-0.5 * dot(dz, dz) / sg) / (6.2832 * sg);
          float hy = H.y * H.y;
          vec3 sunSpec = uSunCol * min(pd * Fs / (4.0 * max(NV, 0.14) * hy * hy) * 0.42, 10.0) * shade;
          #if DETAIL > 0
            // 中距離：一個像素裡只有少數波面剛好反光，所以是閃爍的亮點而不是一片霧
            if (pd > 0.02 && dist > 8.0 && dist < 260.0) {
            float g1 = texture2D(uNoise, vP * 0.83 + uTime * vec2(0.035, 0.021)).b * texture2D(uNoise, vP * 1.31 - uTime * vec2(0.027, 0.033)).b;
            sunSpec *= mix(1.0, 0.35 + 3.4 * smoothstep(0.26, 0.52, g1), smoothstep(8.0, 40.0, dist) * (1.0 - smoothstep(90.0, 260.0, dist)));
            }
          #endif
          vec3 col = mix(body, refl, F * (1.0 - 0.75 * whEye)) + sunSpec * (1.0 - whEye);

          // --- 泡沫：剛碎的又厚又白，舊的散成半透明的網 ---
          float lace = texture2D(uNoise, vP * 0.115 + sl * 0.05).g;
          float lace2 = texture2D(uNoise, vP * 0.036 + uTime * 0.003).g;
          vec4 fine = texture2D(uNoise, vP * 0.43 + sl * 0.07);
          float grain = mix(fine.g, 0.45, smoothstep(12.0, 60.0, dist));
          float fresh = smoothstep(0.33, 0.62, vFoam.x + (lace2 - 0.5) * 0.12 + pinch * 0.05) * (1.0 - far * 0.6);
          float old = smoothstep(0.29, 0.66, vFoam.y + (lace2 - 0.5) * 0.20) * (1.0 - far * 0.7);
          // 風把碎浪拖成一條一條的泡沫線
          vec2 wd = vec2(dot(vP, vec2(0.82, 0.57)), dot(vP, vec2(-0.57, 0.82)));
          float st = texture2D(uNoise, vec2(wd.x * 0.008 + uTime * 0.004, wd.y * 0.062)).g * vBig.z;
          float streak = smoothstep(0.26, 0.52, st) * smoothstep(0.6, 1.2, amp) * (1.0 - smoothstep(50.0, 240.0, dist)) * 0.36;
          float shoreD = sea.b + (lace2 - 0.5) * 3.0 + sin(uTime * 0.7 + vP.x * 0.11 + vP.y * 0.09) * 0.8;
          float shoreF = smoothstep(4.6, -0.4, shoreD) * 0.95 + smoothstep(1.1, 0.0, abs(shoreD - 7.4 + sin(uTime * 0.45) * 1.8)) * 0.32 * (1.0 - cliff * 0.3);
          float amt = clamp(max(max(fresh * 0.80, max(old * 0.52, streak)), max(shoreF * 0.8, wf * 0.96)), 0.0, 1.0);
          float web = lace * 0.46 + lace2 * 0.18 + grain * 0.22 + fine.b * 0.16;
          amt = max(amt * (1.0 - 0.8 * whEye), whF);
          web = mix(web, 0.12 + whWeb * 0.95, whM);
          float foam = smoothstep(1.0 - amt, 1.40 - amt * 0.92, web) * smoothstep(0.02, 0.2, amt);
          foam = max(foam, smoothstep(0.62, 1.0, wf) * (0.55 + 0.45 * smoothstep(0.25, 0.6, web)));
          foam *= 0.62 + 0.38 * smoothstep(0.35, 0.95, amt);
          vec3 foamCol = (uSunCol * (0.24 + 0.2 * max(dot(N, L), 0.0)) * (0.22 + 0.78 * shade) + amb * 0.62);
          foamCol = mix(foamCol, vec3(dot(foamCol, vec3(0.3, 0.5, 0.2))), 0.4) * (0.80 + 0.26 * smoothstep(0.1, 0.8, grain));
          // 泡沫底下打進水裡的氣泡：一圈淺綠的乳光
          col = mix(col, (uSss * 0.42 + uScatter * 0.35) * light, clamp(amt * 1.1 - 0.12, 0.0, 0.42) * (1.0 - F));
          // 夜光浪：晚上的尾流會發出藍綠光
          vec3 biolum = vec3(0.05, 0.9, 1.0) * uNight * step(0.5, uNight) * (wf * wf * 1.5 + min(length(wg), 1.0) * 0.45 + fresh * 0.2) * (0.35 + lace);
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

  update(camera, wake, mirror) {
    const u = this.uniforms;
    this.spectrum.update(U.uTime.value);
    u.uMirrorOn.value = mirror ? 1 : 0;
    if (mirror) {
      u.uMirror.value = mirror.rt.texture;
      u.uMirrorM.value = mirror.matrix;
    }
    // 著色器只算離鏡頭最近的兩個漩渦
    const c = camera.position;
    const far = (w) => (w.x - c.x) ** 2 + (w.z - c.z) ** 2;
    const l = [...dented()].sort((a, b) => far(a) - far(b));
    u.uWhirl.value.forEach((q, i) => (l[i] ? q.set(l[i].x, l[i].z, l[i].r, l[i].e) : q.set(1e6, 1e6, 1, 1)));
    this.mesh.position.set(camera.position.x, 0, camera.position.z);
    this.mesh.updateMatrixWorld();
    if (wake) {
      this.uniforms.uWake.value = wake.a.texture;
      this.uniforms.uWakeRect.value.copy(wake.rect);
      this.uniforms.uWakeTexel.value = 1 / wake.res;
    }
  }
}
