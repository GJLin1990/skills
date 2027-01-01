// 命中小視窗：打中別人時，用第二台攝影機拍那一台的反應，貼在畫面右邊。
// 先畫進一張小貼圖（跟主畫面同一套材質，不必重新編譯），再貼上主畫布，圓角由著色器切。
import * as THREE from 'three';
import { frame } from '../ui/frame.js';
import { clamp, lerp } from '../sim/world.js';

const v = new THREE.Vector3();
const at = {};

export class Pip {
  constructor(renderer, q) {
    this.r = renderer;
    // 格式跟主畫面用一樣的：主畫面在這支手機上畫得出來，小視窗就畫得出來
    this.rt = new THREE.WebGLRenderTarget(16, 9, q.post ? { type: THREE.HalfFloatType, samples: q.msaa } : { colorSpace: THREE.SRGBColorSpace });
    this.fine = q.msaa ? 1 : 1.5; // 沒有多重取樣時，畫大一點再縮回來，邊緣才不會有鋸齒
    this.cam = new THREE.PerspectiveCamera(36, 16 / 9, 0.2, 900);
    this.scene = new THREE.Scene();
    this.lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false, // 色調在下面自己算。交給 three 會重複宣告，著色器編不過，只剩畫框
      uniforms: { uExp: { value: 1 }, tMap: { value: this.rt.texture }, uSize: { value: new THREE.Vector2(16, 9) }, uR: { value: 1 }, uFlash: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uSize; uniform float uR, uFlash, uExp;
        vec3 aces(vec3 c) {
          c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * (c * uExp / 0.6);
          c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
          return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
        }
        void main() {
          vec2 q = abs(vUv - 0.5) * uSize - uSize * 0.5 + uR;
          float a = clamp(0.5 - (length(max(q, 0.0)) - uR), 0.0, 1.0);
          vec3 c = aces(texture2D(tMap, vUv).rgb);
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
    this.on = { view, ski, t: 0, far: 0, T: sec, side: (ski.near.off ?? 0) > 0 ? -1 : 1 };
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
    // 站在牠斜前方，慢慢靠過去一點點。冰塊、飛碟、頭上的星星比較高，往後退才拍得完整
    const p = o.view.root.position;
    const want = o.ski.out > 0 ? ({ snow: 2.6, bubble: 5.2 }[o.ski.outKind] ?? 0) : o.ski.dizzy > 0 ? 1 : 0;
    o.far = o.t < 0.1 ? want : lerp(o.far, want, 1 - Math.exp(-dt * 6));
    // 一定站在路面上：隧道、樹洞裡也不會跑到牆外或山坡上面
    const { track, land } = o.ski.sim;
    const a = track.at(o.ski.s + 5.4 + o.far, 0, at);
    const off = clamp((o.ski.near.off ?? 0) + o.side * lerp(4.4, 2.2, clamp(o.t / o.T, 0, 1)), 1 - a.w, a.w - 1);
    track.at(o.ski.s + 5.4 + o.far, off, at);
    this.cam.position.set(at.x, Math.max(p.y + 1.9, land ? at.y + 1.2 : ground(at.x, at.z) + 0.7), at.z);
    this.cam.lookAt(v.set(p.x, p.y + 0.75 + Math.min(o.far, 2.6) * 0.3, p.z));
    this.cam.updateMatrixWorld();
    this.mat.uniforms.uFlash.value = Math.max(0, 1 - o.t * 7) * 0.8;
    return true;
  }

  /** box：[左, 上, 寬, 高]，框內座標 */
  render(scene, box, warm = false, views = [], boxes = null) {
    const { r, rt } = this;
    const dpr = r.getPixelRatio();
    const [x, y, w, h] = box;
    const W = Math.max(2, Math.round(w * dpr));
    const H = Math.max(2, Math.round(h * dpr));
    const S = this.fine;
    if (rt.width !== Math.round(W * S) || rt.height !== Math.round(H * S)) {
      rt.setSize(Math.round(W * S), Math.round(H * S));
      this.flip = 0;
      this.mat.uniforms.uSize.value.set(W, H);
      this.mat.uniforms.uR.value = 13 * dpr;
    }
    // 小視窗每兩幀更新一次就夠順
    if (this.flip++ % 2 === 0) {
      const old = r.toneMapping;
      const keep = r.autoClear;
      r.toneMapping = THREE.NoToneMapping;
      r.autoClear = true; // 後製會把自動清空關掉；不清空的話，前幾格的車和雪會一直留在小視窗裡
      r.setRenderTarget(rt);
      // 剛好擋在鏡頭前面的別台車先藏起來
      const block = this.on ? views.filter((o) => o !== this.on.view && o.root.visible && o.root.position.distanceTo(this.cam.position) < 4.6) : [];
      if (this.on && boxes) boxes.visible = false; // 道具箱也不要入鏡
      for (const o of block) o.root.visible = false;
      r.render(scene, this.cam);
      for (const o of block) o.root.visible = true;
      if (boxes) boxes.visible = true;
      r.setRenderTarget(null);
      r.toneMapping = old;
      r.autoClear = keep;
    }
    this.mat.uniforms.uExp.value = r.toneMappingExposure;
    const auto = r.autoClear;
    r.autoClear = false;
    r.setViewport(x, frame.h - y - h, w, h);
    if (warm) r.setViewport(0, 0, 0, 0); // 只編譯，不留痕跡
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
