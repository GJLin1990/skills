// 動畫貼圖特效：氮氣點火光環、吃到補給的水柱、終點光柱。
// 貼圖取自 TsubuNova 的動畫圖集（MIT，見 THIRD_PARTY_NOTICES.txt），整組只用一次繪製。
import * as THREE from 'three';
import atlasUrl from '../assets/vfx.webp';
import { U } from './env.js';

const N = 14;
const FRAMES = 16;
// 圖集每一列：row、秒數、中心要抬高多少（佔尺寸比例，讓底盤貼在水面）
export const FLIP = {
  nitro: { row: 0, dur: 0.62, lift: 0.1, gain: 1.5 },
  orb: { row: 1, dur: 0.75, lift: 0.17, gain: 1.45 },
  pillar: { row: 2, dur: 2.1, lift: 0.21, gain: 1.5 },
};

export class Flipbooks {
  constructor() {
    this.items = Array.from({ length: N }, () => ({ t: 1, dur: 0 }));
    this.next = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.fx = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPos', this.pos);
    g.setAttribute('aFx', this.fx);
    g.instanceCount = 0;
    const map = new THREE.TextureLoader().load(atlasUrl);
    map.colorSpace = THREE.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uNight: U.uNight },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aPos; attribute vec4 aFx;
        varying vec2 vUv; varying vec4 vFx; varying float vNear;
        void main() {
          vUv = position.xy + 0.5; vFx = aFx;
          vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
          mv.xy += position.xy * aPos.w;
          gl_Position = projectionMatrix * mv;
          // 深度往鏡頭拉近一點，底部才不會被浪面切出直線；太靠近鏡頭就淡掉
          float d = -mv.z;
          vNear = smoothstep(1.2, 5.5, d);
          // 氮氣光環（第 0 列）反過來往後推，讓騎士擋在光的前面
          float dz = aFx.x < 0.5 ? -1.3 : min(aPos.w * 0.5, max(0.0, d - 2.2));
          vec4 q = projectionMatrix * vec4(mv.xy, mv.z + dz, 1.0);
          gl_Position.z = q.z / q.w * gl_Position.w;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uNight;
        varying vec2 vUv; varying vec4 vFx; varying float vNear;
        vec4 cell(float f) { return texture2D(uMap, vec2((f + clamp(vUv.x, 0.02, 0.98)) / ${FRAMES}.0, 1.0 - (vFx.x + 1.0 - clamp(vUv.y, 0.02, 0.98)) / 3.0)); }
        void main() {
          float f = min(vFx.y, ${FRAMES - 1}.0);
          vec4 a = cell(floor(f)), b = cell(min(floor(f) + 1.0, ${FRAMES - 1}.0));
          vec4 c = mix(vec4(a.rgb * a.a, a.a), vec4(b.rgb * b.a, b.a), fract(f)) * vFx.z * mix(0.22, 1.0, vNear);
          // 白天海面很亮：加重飽和度並多蓋掉一些背景；夜裡純發光就夠
          float l = dot(c.rgb, vec3(0.3, 0.59, 0.11));
          vec3 col = max(vec3(0.0), mix(vec3(l), c.rgb, mix(1.7, 1.15, uNight)));
          gl_FragColor = vec4(col * vFx.w * mix(1.5, 1.2, uNight), min(1.0, c.a * mix(1.15, 0.5, uNight)));
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }

  /** follow：跟著這台車跑（每秒的速度比例） */
  play(kind, x, y, z, size, follow = null, delay = 0) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % N;
    Object.assign(it, FLIP[kind], { x, y, z, size, follow, t: -delay });
  }

  clear() {
    for (const it of this.items) it.t = it.dur = 0;
  }

  update(dt) {
    let k = 0;
    for (const it of this.items) {
      if (it.t >= it.dur) continue;
      it.t += dt;
      if (it.t < 0) continue;
      if (it.follow) {
        it.x += it.follow.v.x * dt * 0.94;
        it.y += it.follow.v.y * dt * 0.5;
        it.z += it.follow.v.z * dt * 0.94;
      }
      const u = Math.min(1, it.t / it.dur);
      const s = it.size * (0.72 + 0.28 * Math.min(1, u * 5));
      this.pos.setXYZW(k, it.x, it.y + it.lift * s, it.z, s);
      this.fx.setXYZW(k, it.row, u * (FRAMES - 1), Math.min(1, u * 14) * (1 - Math.max(0, (u - 0.62) / 0.38) ** 1.5), it.gain);
      k++;
    }
    this.mesh.geometry.instanceCount = k;
    this.mesh.visible = k > 0;
    this.pos.needsUpdate = this.fx.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mat.uniforms.uMap.value.dispose();
    this.mat.dispose();
  }
}
