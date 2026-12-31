// 命中小視窗：打中別人時，用第二台攝影機拍那一台的反應，貼在畫面右邊。
// 先畫進一張小貼圖（跟主畫面同一套材質，不必重新編譯），再貼上主畫布，圓角由著色器切。
import * as THREE from 'three';
import { frame } from '../ui/frame.js';
import { clamp, lerp } from '../sim/world.js';

const v = new THREE.Vector3();

export class Pip {
  constructor(renderer, tier) {
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(16, 9, { type: THREE.HalfFloatType, samples: tier ? 4 : 0 });
    this.cam = new THREE.PerspectiveCamera(36, 16 / 9, 0.2, 900);
    this.scene = new THREE.Scene();
    this.lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { tMap: { value: this.rt.texture }, uSize: { value: new THREE.Vector2(16, 9) }, uR: { value: 1 }, uFlash: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        #include <tonemapping_pars_fragment>
        varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uSize; uniform float uR, uFlash;
        void main() {
          vec2 q = abs(vUv - 0.5) * uSize - uSize * 0.5 + uR;
          float a = clamp(0.5 - (length(max(q, 0.0)) - uR), 0.0, 1.0);
          vec3 c = ACESFilmicToneMapping(texture2D(tMap, vUv).rgb);
          gl_FragColor = vec4(mix(c, vec3(1.0), uFlash), a);
          #include <colorspace_fragment>
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.on = null;
  }

  /** view：被打中的那一台　ski：牠的模擬物件 */
  start(view, ski, sec) {
    const fresh = !this.on;
    if (this.on) this.on.view.spot = false;
    this.on = { view, ski, t: 0, T: sec, yaw: Math.atan2(ski.v.x || ski.fwd.x, ski.v.z || ski.fwd.z), side: Math.random() < 0.5 ? 1 : -1 };
    view.spot = true;
    this.flip = 0;
    return fresh;
  }

  stop() {
    if (this.on) this.on.view.spot = false;
    this.on = null;
  }

  /** 回傳 false 表示演完了 */
  update(dt, ground) {
    const o = this.on;
    if (!o) return false;
    o.t += dt;
    if (o.t > o.T || !o.view.root.parent) {
      this.stop();
      return false;
    }
    // 站在牠斜前方，慢慢繞一點點
    const p = o.view.root.position;
    const a = o.yaw + o.side * lerp(0.75, 0.35, clamp(o.t / o.T, 0, 1));
    const d = 6.4;
    const x = p.x + Math.sin(a) * d;
    const z = p.z + Math.cos(a) * d;
    this.cam.position.set(x, Math.max(p.y + 1.9, ground(x, z) + 0.7), z);
    this.cam.lookAt(v.set(p.x, p.y + 0.75, p.z));
    this.cam.updateMatrixWorld();
    this.mat.uniforms.uFlash.value = Math.max(0, 1 - o.t * 7) * 0.8;
    return true;
  }

  /** box：[左, 上, 寬, 高]，框內座標 */
  render(scene, box, warm = false) {
    const { r, rt } = this;
    const dpr = r.getPixelRatio();
    const [x, y, w, h] = box;
    const W = Math.max(2, Math.round(w * dpr));
    const H = Math.max(2, Math.round(h * dpr));
    if (rt.width !== W || rt.height !== H) {
      rt.setSize(W, H);
      this.flip = 0;
      this.mat.uniforms.uSize.value.set(W, H);
      this.mat.uniforms.uR.value = 13 * dpr;
    }
    // 小視窗每兩幀更新一次就夠順
    if (this.flip++ % 2 === 0) {
      const old = r.toneMapping;
      r.toneMapping = THREE.NoToneMapping;
      r.setRenderTarget(rt);
      r.render(scene, this.cam);
      r.setRenderTarget(null);
      r.toneMapping = old;
    }
    if (warm) return;
    const auto = r.autoClear;
    r.autoClear = false;
    r.setViewport(x, frame.h - y - h, w, h);
    r.render(this.scene, this.lens);
    r.setViewport(0, 0, frame.w, frame.h);
    r.autoClear = auto;
  }

  dispose() {
    this.stop();
    this.rt.dispose();
    this.mat.dispose();
    this.quad.geometry.dispose();
  }
}
