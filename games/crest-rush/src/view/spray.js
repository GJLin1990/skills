/** 陸地上同一組粒子換成：揚起的煙塵（MIST）與彈起的小碎片（DROP） */
const LAND_LOOK = {
  pixel: { dust: '#ecd2a0', a: '#ffd24a', b: '#7cd06a', mud: '#c08a4a' },
  forest: { dust: '#c9a878', a: '#d9822e', b: '#7fa63c', mud: '#7a4a26' },
  city: { dust: '#d8c6a8', a: '#8a7458', b: '#d8c6a4', mud: '#7a5232' },
  snow: { dust: '#e6eefb', a: '#ffffff', b: '#bcd6f4', mud: '#c8daf2' },
  ruins: { dust: '#b9b0bc', a: '#6a6478', b: '#8fb45a', mud: '#3a3450' },
  egypt: { dust: '#e6c084', a: '#f4c65c', b: '#8fbf4a', mud: '#c48a3c' },
  huadong: { dust: '#dcc49a', a: '#f0a02e', b: '#8fbf4a', mud: '#8a6236' },
  tale: { dust: '#ffe3ee', a: '#ff8fb8', b: '#8fd0ff', mud: '#ff4d7c' },
};

// 水花：GPU 拋體粒子。每顆只在產生時寫一次，之後的飛行、變大、淡出全在頂點著色器算。
import * as THREE from 'three';
import { U, SKY_GLSL, SEA_GLSL } from './env.js';

export const KIND = { DROP: 0, MIST: 1, SPARK: 2 };

export class Spray {
  constructor(max) {
    this.max = max;
    this.head = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = max;
    const attr = (n, s) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(n, a);
      return a;
    };
    this.a0 = attr('a0', 4); // 位置、出生時間
    this.a1 = attr('a1', 4); // 速度、壽命
    this.a2 = attr('a2', 4); // 大小、種類、亂數、色相
    this.a0.array.fill(-1e4);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...U, uNow: { value: 0 }, uPx: { value: 1 }, uDirect: { value: 0 }, uLand: { value: 0 }, uDust: { value: new THREE.Color() }, uBitA: { value: new THREE.Color() }, uBitB: { value: new THREE.Color() }, uMud: { value: new THREE.Color() } },
      vertexShader: /* glsl */ `
        attribute vec4 a0, a1, a2;
        uniform float uNow, uLand;
        varying vec2 vQ; varying vec4 vC; varying vec3 vW; varying float vK, vSeed, vAge, vH;
        ${SEA_GLSL}
        vec3 hue(float h) { return h < 0.5 ? vec3(0.25, 0.95, 1.0) : h < 1.5 ? vec3(1.0, 0.78, 0.2) : h < 2.5 ? vec3(1.0, 0.32, 0.62) : h < 3.5 ? vec3(1.0) : h < 4.5 ? vec3(-1.0) : vec3(-2.0); }
        void main() {
          float age = uNow - a0.w;
          float u = age / a1.w;
          if (u < 0.0 || u >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vQ = vec2(0.0); vC = vec4(0.0); vW = vec3(0.0); vK = 0.0; vSeed = 0.0; vAge = 0.0; vH = 0.0; return; }
          float kind = a2.y;
          float k = kind > 1.5 ? 1.2 : kind > 0.5 ? 2.1 : 0.55;
          float grav = kind > 1.5 ? 5.0 : kind > 0.5 ? 3.4 : 11.5;
          float e = (1.0 - exp(-k * age)) / k;
          if (uLand > 0.5 && kind > 0.5 && kind < 1.5) { k = 2.6; grav = -0.5; e = (1.0 - exp(-k * age)) / k; }
          vec3 p = a0.xyz + a1.xyz * e;
          p.y -= grav * (age - e) / k;
          vec3 vel = a1.xyz * exp(-k * age);
          vel.y -= grav * (1.0 - exp(-k * age)) / k;
          float size = a2.x * (kind > 1.5 ? 1.0 - u * 0.7 : kind > 0.5 ? 0.45 + 1.35 * sqrt(u) : 1.0 - u * 0.35);
          vec3 toC = cameraPosition - p;
          float dc = length(toC);
          vec3 fz = toC / dc;
          vec3 dir = vel;
          vec3 up = dir - fz * dot(dir, fz);
          float ul = length(up);
          vec3 ay = kind > 0.5 && kind < 1.5 ? normalize(vec3(sin(a2.z * 40.0), cos(a2.z * 40.0), 0.0)) : (ul > 0.05 ? up / ul : vec3(0.0, 1.0, 0.0));
          ay = normalize(ay - fz * dot(ay, fz));
          vec3 ax = cross(ay, fz);
          float st = kind > 0.5 && kind < 1.5 ? 1.0 : 1.0 + min(ul * 0.2, 4.2);
          vec3 w = p + (ax * position.x + ay * position.y * st) * size;
          vQ = position.xy; vK = kind; vSeed = a2.z; vAge = u; vW = p; vH = w.y - a0.y;
          float fade = kind > 0.5 && kind < 1.5 ? smoothstep(0.0, 0.08, u) * pow(1.0 - u, 0.9) : 1.0 - smoothstep(0.6, 1.0, u);
          fade *= mix(0.12, 1.0, smoothstep(1.6, 6.5, dc)); // 貼臉的水花淡掉，不擋視線
          vC = vec4(hue(a2.w), fade);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vC; varying vec3 vW; varying float vK, vSeed, vAge, vH;
        uniform sampler2D uNoise; uniform vec3 uHemi, uDust, uBitA, uBitB, uMud; uniform float uDirect, uLand;
        ${SKY_GLSL}
        ${SEA_GLSL}
        void main() {
          float r2 = dot(vQ, vQ);
          if (r2 > 1.0) discard;
          float shade = 0.25 + 0.75 * sunShade(vW + vec3(0.0, 1.0, 0.0));
          vec3 toF = vW - cameraPosition; float dist = length(toF); vec3 d = toF / dist;
          vec3 lit = uSunCol * 0.36 * shade + uHemi * 0.62;
          lit = mix(lit, vec3(dot(lit, vec3(0.3, 0.5, 0.2))), 0.45);
          float fwdS = pow(max(dot(d, uSun), 0.0), 6.0);
          vec3 col; float a;
          if (vK > 1.5) {
            a = (1.0 - r2); a *= a; col = vC.rgb * 2.6; a *= vC.a;
          } else if (uLand > 0.5 && vK > 0.5) {
            // 煙塵：蓬鬆的一團，邊緣被雜訊咬開
            float n = texture2D(uNoise, vQ * 0.10 + vSeed * vec2(7.13, 3.71) + vAge * 0.02).r;
            float edge = 1.0 - r2;
            a = smoothstep(0.25 + vAge * 0.35, 0.95 + vAge * 0.25, edge * 0.8 + n * 0.55) * edge * vC.a * 0.6 * smoothstep(-0.25, 0.35, vH);
            lit = mix(lit, vec3(1.0, 0.72, 0.5) * 0.5, uNight * 0.6);
            col = (vC.r < -1.5 ? vec3(0.78, 0.96, 1.0) * 1.3 : uDust) * lit * (0.82 + 0.25 * vQ.y);
          } else if (uLand > 0.5) {
            a = smoothstep(1.0, 0.8, r2) * vC.a;
            col = (vC.r < -1.5 ? vec3(0.70, 0.94, 1.0) : vC.r < 0.0 ? uMud * (0.85 + 0.5 * smoothstep(0.6, 0.0, length(vQ - vec2(-0.25, 0.35)))) : mix(uBitA, uBitB, step(0.5, fract(vSeed * 7.0)))) * mix(lit, vec3(0.7, 0.6, 0.6), uNight * 0.5) * 1.2;
          } else if (vK > 0.5) {
            // 水膜：剛濺起時是一整片，接著被撕成水絲，最後剩薄霧
            vec2 q = vQ * 0.11 + vSeed * vec2(7.13, 3.71);
            float lace = texture2D(uNoise, q * 1.6 + vAge * 0.03).g;
            float n = texture2D(uNoise, q * 1.9).b;
            float edge = 1.0 - r2;
            float th = mix(0.34, 1.12, vAge);
            float web = smoothstep(th, th + 0.30, lace * 0.62 + n * 0.42 + edge * 0.42 - 0.12) * smoothstep(0.0, 0.35, edge);
            float haze = edge * edge * (0.3 + n) * 0.17;
            a = (web * 0.62 + haze) * vC.a * smoothstep(-0.45, 0.3, vH); // 靠近水面處柔化，不露出切線
            col = lit * (0.90 + 0.22 * vQ.y + 0.2 * web) + uSunCol * fwdS * 0.45 * shade;
            // 真的彩虹：水霧與反日點夾角約 41°
            float ang = degrees(acos(clamp(dot(d, -uSun), -1.0, 1.0)));
            float x = (ang - 40.2) / 2.2;
            if (x > -1.0 && x < 1.0) {
              float h = (x + 1.0) * 0.5;
              vec3 bow = clamp(vec3(smoothstep(0.45, 0.85, h) + 0.35 * smoothstep(0.18, 0.02, h), smoothstep(0.2, 0.5, h) * smoothstep(0.95, 0.6, h), smoothstep(0.55, 0.2, h)), 0.0, 1.0);
              col += bow * uSunCol * 0.20 * shade * smoothstep(1.0, 0.7, abs(x)) * (1.0 - uNight);
            }
          } else {
            a = (1.0 - r2 * r2) * vC.a * 0.92;
            col = lit * 1.12 + uSunCol * (fwdS * 0.9 + 0.35 * smoothstep(0.5, 0.0, length(vQ - vec2(-0.25, 0.35)))) * shade;
            col += vec3(0.05, 0.8, 0.9) * uNight * step(0.5, uNight) * 0.35;
          }
          if (vK < 1.5 && uLand < 0.5) col *= mix(vec3(1.0), vec3(0.42, 0.72, 0.88), uNight);
          col = aerial(col, d, dist);
          // 沒有後製時是在 sRGB 空間混色，水花會偏灰，補亮一點
          if (vK < 1.5) { col *= 1.0 + 0.45 * uDirect; a = min(1.0, a * (1.0 + 0.5 * uDirect)); }
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.now = 0;
    this.lo = 1e9;
    this.hi = -1;
    // 真的上傳到 GPU 之後才清掉範圍；一幀內多次更新也不會漏
    this.a2.onUpload(() => {
      this.lo = 1e9;
      this.hi = -1;
    });
  }

  emit(x, y, z, vx, vy, vz, life, size, kind, tint = 3) {
    const i = this.head;
    this.head = (i + 1) % this.max;
    const a = i * 4;
    const A = this.a0.array;
    const B = this.a1.array;
    const C = this.a2.array;
    A[a] = x;
    A[a + 1] = y;
    A[a + 2] = z;
    A[a + 3] = this.now;
    B[a] = vx;
    B[a + 1] = vy;
    B[a + 2] = vz;
    B[a + 3] = life;
    C[a] = size;
    C[a + 1] = kind;
    C[a + 2] = Math.random();
    C[a + 3] = tint;
    if (i < this.lo) this.lo = i;
    if (i > this.hi) this.hi = i;
  }

  update(dt) {
    this.now += dt;
    this.mat.uniforms.uNow.value = this.now;
    if (this.hi >= 0) {
      for (const a of [this.a0, this.a1, this.a2]) {
        a.clearUpdateRanges();
        a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4);
        a.needsUpdate = true;
      }
    }
  }

  setLand(id) {
    const u = this.mat.uniforms;
    this.land = id;
    u.uLand.value = id ? 1 : 0;
    if (!id) return;
    u.uDust.value.set(LAND_LOOK[id].dust);
    u.uBitA.value.set(LAND_LOOK[id].a);
    u.uBitB.value.set(LAND_LOOK[id].b);
    u.uMud.value.set(LAND_LOOK[id].mud);
  }

  clear() {
    this.a0.array.fill(-1e4);
    this.a0.clearUpdateRanges();
    this.a0.needsUpdate = true;
  }
}
