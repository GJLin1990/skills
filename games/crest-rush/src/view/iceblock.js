// 下雪雲的效果：整台車連動物一起凍在一大塊冰裡。冰塊照每台車實際的大小做，永遠包得住，不會穿出來。
import * as THREE from 'three';
import { U } from './env.js';
import { clamp } from '../sim/world.js';

const N = 6;
const b0 = new THREE.Box3();
const inv = new THREE.Matrix4();
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const pos = new THREE.Vector3();
const size = new THREE.Vector3();
const mid = new THREE.Vector3();

/** 一台車連同駕駛的外框（車身座標，公尺） */
function bounds(view) {
  const box = new THREE.Box3();
  view.root.updateMatrixWorld(true);
  inv.copy(view.root.matrixWorld).invert();
  view.root.traverse((o) => {
    if (!o.isMesh || o === view.tag || view.flames?.includes(o)) return;
    for (let p = o; p && p !== view.root; p = p.parent) if (!p.visible) return;
    const g = o.geometry;
    g.boundingBox ?? g.computeBoundingBox();
    box.union(b0.copy(g.boundingBox).applyMatrix4(m0.multiplyMatrices(inv, o.matrixWorld)));
  });
  return box;
}

/** 圓角的方塊：邊長 2，r 是圓角佔多少 */
function block(n = 9, r = 0.2) {
  const g = new THREE.BoxGeometry(2, 2, 2, n, n, n);
  const p = g.attributes.position;
  const q = g.attributes.normal;
  const c = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    c.fromBufferAttribute(p, i);
    // 角落的格子擠密一點，圓角才順
    for (const k of ['x', 'y', 'z']) c[k] = Math.sign(c[k]) * (1 - (1 - Math.abs(c[k])) ** 1.5);
    d.copy(c);
    for (const k of ['x', 'y', 'z']) c[k] = clamp(c[k], -1 + r, 1 - r);
    d.sub(c).normalize();
    q.setXYZ(i, d.x, d.y, d.z);
    c.addScaledVector(d, r);
    p.setXYZ(i, c.x, c.y, c.z);
  }
  return g;
}

const mat = (side) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side,
    uniforms: { uNoise: U.uNoise, uSun: U.uSun, uSunCol: U.uSunCol, uHemi: U.uHemi, uNight: U.uNight, uZenith: U.uZenith, uHorizon: U.uHorizon },
    vertexShader: /* glsl */ `
      attribute vec3 aK; attribute vec3 aS; varying vec3 vP, vN, vV, vW, vS; varying vec3 vK;
      void main() {
        vec3 p = position;
        // 敲出來的冰塊，邊不會筆直
        p += normal * 0.035 * sin(p.yzx * 4.3 + p.zxy * 2.7 + aK.z * 9.0);
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        mat3 R = mat3(modelMatrix) * mat3(instanceMatrix);
        vN = R * (normal / (aS * aS)); vP = p; vS = aS; vV = cameraPosition - w.xyz; vW = w.xyz; vK = aK;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vN, vV, vW, vS, vK;
      uniform vec3 uSun, uSunCol, uHemi, uZenith, uHorizon; uniform float uNight;
      float h3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + 1.0), f.x), f.y), f.z);
      }
      /** 碎冰的邊界：離最近兩塊一樣遠的地方，線是直的 */
      float split(vec3 x) {
        vec3 i = floor(x), f = fract(x); float a = 9.0, b = 9.0;
        for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int k = -1; k <= 1; k++) {
          vec3 o = vec3(k, y, z), r = o + 0.15 + 0.7 * vec3(h3(i + o), h3(i + o + 31.7), h3(i + o + 67.3)) - f;
          float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d;
        }
        return sqrt(b) - sqrt(a);
      }
      void main() {
        vec3 m = vP * vS;                       // 公尺
        float n = n3(m * 1.7 + vK.z * 7.0), f = n3(m * 6.0 + vK.z * 3.0);
        // 從地面往上結冰
        float front = mix(-1.25, 1.35, vK.x) + (n - 0.5) * 0.3;
        if (vP.y > front) discard;
        float ice = 1.0 - smoothstep(0.0, 0.22, front - vP.y);
        vec3 N = normalize(vN), V = normalize(vV);
        if (${side === THREE.BackSide ? 'true' : 'false'}) N = -N;
        float d = clamp(dot(N, V), 0.0, 1.0), rim = pow(1.0 - d, 2.2);
        vec3 a = abs(vP);
        // 稜線磨得霧霧的，面上很清
        float e = max(max(min(a.x, a.y), min(a.y, a.z)), min(a.z, a.x));
        float bevel = smoothstep(0.80, 0.97, e + (f - 0.5) * 0.08);
        float top = smoothstep(0.52, 0.98, vP.y + (n - 0.5) * 0.7) * smoothstep(0.2, 0.9, N.y * ${side === THREE.BackSide ? '-1.0' : '1.0'} + 0.35);
        float foot = smoothstep(-0.35, -1.0, vP.y + (n - 0.5) * 0.5);
        // 冰裡面的白紋，快裂開的時候長出裂縫
        float c0 = split(m * 0.95 + vec3(4.0, vK.z * 5.0, 1.0));
        float vein = (1.0 - smoothstep(0.0, 0.035, c0)) * 0.22 * smoothstep(0.42, 0.62, n);
        float crack = 0.0;
        if (vK.y > 0.0) {
          // 從下面往上一路裂開
          float go = smoothstep(0.0, 0.25, vK.y * 2.6 - (vP.y + 1.0) * 0.8 - n * 0.3);
          crack = go * ((1.0 - smoothstep(0.008, 0.030, c0)) + 0.8 * (1.0 - smoothstep(0.008, 0.035, split(m * 2.1 + vec3(vK.z * 3.0, 9.0, 2.0)))) * smoothstep(0.4, 0.9, vK.y));
        }
        // 斜斜的反光
        float g = dot(m, vec3(0.62, 0.78, 0.62)) * 0.9;
        float glint = (smoothstep(0.30, 0.34, fract(g * 0.42)) - smoothstep(0.44, 0.48, fract(g * 0.42)) + 0.7 * (smoothstep(0.52, 0.54, fract(g * 0.42)) - smoothstep(0.56, 0.58, fract(g * 0.42)))) * (1.0 - bevel) * smoothstep(-0.7, 0.3, vP.y);
        vec3 R = reflect(-V, N);
        vec3 sky = mix(uHorizon, uZenith, clamp(R.y, 0.0, 1.0));
        float spec = pow(clamp(dot(R, uSun), 0.0, 1.0), 60.0);
        float lit = mix(1.0, 0.74, uNight) * (0.72 + 0.28 * clamp(dot(N, uSun) * 0.5 + 0.5, 0.0, 1.0));
        vec3 body = mix(vec3(0.05, 0.42, 0.86), vec3(0.22, 0.68, 0.98), 0.5 + 0.5 * vP.y);
        float white = clamp(bevel * 0.62 + top * 0.85 + foot * 0.45 + vein + crack + ice * 0.9, 0.0, 1.0);
        vec3 col = mix(body, vec3(0.88, 0.965, 1.0), white) * lit;
        col = mix(col, sky * 0.5 + vec3(0.28, 0.46, 0.55), rim * 0.4);
        float al = ${side === THREE.BackSide ? '0.24 + 0.30 * white' : '0.20 + 0.40 * rim + 0.62 * white + 0.22 * glint'};
        col += (glint * 0.18 + spec * uSunCol * 0.5) * ${side === THREE.BackSide ? '0.0' : '1.0'};
        gl_FragColor = vec4(col, clamp(al + spec * 0.5, 0.0, 0.94));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

export class IceBlocks {
  constructor() {
    const geo = block();
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); // 長到多高、裂了多少、花紋
    this.s = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    geo.setAttribute('aK', this.k);
    geo.setAttribute('aS', this.s);
    this.mesh = [THREE.BackSide, THREE.FrontSide].map((side, i) => {
      const m = new THREE.InstancedMesh(geo, mat(side), N);
      m.frustumCulled = false;
      m.renderOrder = 5 + i;
      m.count = 0;
      return m;
    });
    this.fit = new WeakMap();
    this.n = 0;
  }

  /** view 這台車被凍住了：u 凍了幾秒、left 還剩幾秒 */
  put(view, i, u, left) {
    if (this.n >= N) return;
    let b = this.fit.get(view);
    if (!b) {
      const q = bounds(view);
      // 每一面都留一點冰；底下貼著地面
      q.min.x -= 0.24; q.max.x += 0.24; q.min.z -= 0.28; q.max.z += 0.28; q.max.y += 0.3; q.min.y -= 0.05;
      this.fit.set(view, (b = { c: q.getCenter(new THREE.Vector3()), s: q.getSize(new THREE.Vector3()).multiplyScalar(0.5) }));
    }
    const root = view.root;
    // 冒出來的時候鼓一下
    const pop = 1 + 0.1 * Math.exp(-u * 8) * Math.sin(Math.min(u, 0.5) * 24);
    mid.copy(b.c);
    size.copy(b.s).multiplyScalar(pop);
    mid.y += b.s.y * (pop - 1);
    m1.compose(pos.copy(mid).applyQuaternion(root.quaternion).add(root.position), root.quaternion, size);
    for (const m of this.mesh) m.setMatrixAt(this.n, m1);
    this.k.setXYZ(this.n, clamp(u / 0.3, 0, 1) ** 0.7, clamp(1 - left / 0.9, 0, 1), i * 0.37 + 0.1);
    this.s.setXYZ(this.n, b.s.x, b.s.y, b.s.z);
    this.n++;
    return b;
  }

  flush() {
    for (const m of this.mesh) {
      if (!this.n && !m.count) continue;
      m.count = this.n;
      m.visible = this.n > 0;
      m.instanceMatrix.needsUpdate = true;
    }
    if (this.n) this.k.needsUpdate = this.s.needsUpdate = true;
    this.n = 0;
  }
}
