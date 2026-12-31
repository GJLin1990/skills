// 水面倒影：把鏡頭對水平面鏡射，只畫「岸上看得到的東西」到一張小圖，海面再用波紋把它揉碎。
import * as THREE from 'three';

export const MIRROR_LAYER = 3;
const S = new THREE.Matrix4().makeScale(1, -1, 1);
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const plane = new THREE.Plane();
const clip = new THREE.Vector4();
const q = new THREE.Vector4();
const col = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);
const LOW = new THREE.Vector3(0, -0.35, 0); // 水面下一點點才開始裁，浪谷不會露出縫

export class Mirror {
  constructor(renderer, scene, camera, level) {
    Object.assign(this, { renderer, scene, camera, every: level > 1 ? 1 : 2, n: 0 });
    const w = level > 1 ? 768 : 448;
    this.rt = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
    this.cam = new THREE.PerspectiveCamera();
    this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false;
    this.cam.layers.set(MIRROR_LAYER);
    this.matrix = new THREE.Matrix4();
  }

  render() {
    if (this.n++ % this.every) return;
    const { renderer, cam, camera } = this;
    camera.updateMatrixWorld();
    // 鏡射後再翻一次本地 Y，左右手系才不會反（貼圖座標由矩陣算，不用另外翻）
    cam.matrixWorld.multiplyMatrices(S, camera.matrixWorld).multiply(S);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    this.matrix.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // 斜的近裁面：水面以下不畫
    plane.setFromNormalAndCoplanarPoint(UP, LOW).applyMatrix4(cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1;
    p[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    const old = renderer.getRenderTarget();
    renderer.getClearColor(col);
    const a = renderer.getClearAlpha();
    const tone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(this.rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.scene, cam);
    renderer.setRenderTarget(old);
    renderer.setClearColor(col, a);
    renderer.toneMapping = tone;
  }

  dispose() {
    this.rt.dispose();
  }
}
