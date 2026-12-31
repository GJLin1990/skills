// 第一人稱座艙：儀表外殼、會動的螢幕、換檔燈、握把與手套。掛在玩家的車上，只在第一人稱時顯示。
import * as THREE from 'three';
import { Builder, mat4 } from './kit.js';
import { paintDash, DASH_W, DASH_H } from '../ui/cluster.js';

const W = 0.6;
const H = (W * DASH_H) / DASH_W;
const LED = 13;

const poly = (pts) => {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
};

function housing(ch) {
  const b = new Builder();
  const w = W / 2;
  const h = H / 2;
  // 外框：上寬下收、兩肩往外切
  const outer = poly([[-w - 0.045, h - 0.03], [-w + 0.02, h + 0.052], [w - 0.02, h + 0.052], [w + 0.045, h - 0.03], [w + 0.014, -h - 0.024], [w - 0.07, -h - 0.05], [-w + 0.07, -h - 0.05], [-w - 0.014, -h - 0.024]]);
  b.add(new THREE.ExtrudeGeometry(outer, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), mat4(0, 0, -0.068), '#12171c');
  // 兩側車色飾條與鎖點
  for (const s of [-1, 1]) {
    b.add(new THREE.ExtrudeGeometry(poly([[s * (w + 0.05), h - 0.035], [s * (w - 0.02), h + 0.06], [s * (w - 0.09), h + 0.06], [s * (w + 0.018), h - 0.045]]), { depth: 0.012, bevelEnabled: false }), mat4(0, 0, -0.004), ch.hull);
    b.rod([s * (w + 0.008), h - 0.05, 0.001], [s * (w - 0.008), -h - 0.012, 0.001], 0.0035, ch.neon, 5, 1.4);
    for (const y of [h + 0.026, -h - 0.028]) b.add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.012, 6), mat4(s * (w - 0.115), y, 0.002, Math.PI / 2), '#9aa5ad', 0, true);
    // 支架
    b.rod([s * 0.12, -h - 0.03, -0.05], [s * 0.09, -h - 0.15, -0.12], 0.014, '#5c666e', 8);
  }
  // 遮光罩
  b.add(new THREE.ExtrudeGeometry(poly([[-w + 0.01, 0], [w - 0.01, 0], [w - 0.05, 0.012], [-w + 0.05, 0.012]]), { depth: 0.07, bevelEnabled: false }), mat4(0, h + 0.05, -0.05, 0.12), '#0b0f13');
  return b.build();
}

/** 包住握把的手套：手背、四指、拇指、指節護甲 */
export function gloveGeometry(ch, s) {
  const b = new Builder();
  const fab = '#15191e';
  b.add(new THREE.SphereGeometry(1, 14, 10), mat4(0, 0.03, -0.018, 0.35, 0, 0, 0.047, 0.026, 0.05), fab);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0225;
    const l = i === 0 || i === 3 ? 0.9 : 1;
    // 手指沿著握把往前、往下、往回扣
    b.rod([x, 0.034, 0.018], [x * 1.02, 0.018, 0.05 * l], 0.0125, fab, 8);
    b.ball(0.0128, mat4(x * 1.02, 0.018, 0.05 * l), fab, 0, 8, 6);
    b.rod([x * 1.02, 0.018, 0.05 * l], [x, -0.022, 0.04 * l], 0.0118, fab, 8);
    b.ball(0.0118, mat4(x, -0.022, 0.04 * l), fab, 0, 8, 6);
    b.rod([x, -0.022, 0.04 * l], [x, -0.034, 0.012], 0.011, fab, 8);
    b.box(0.017, 0.007, 0.022, mat4(x, 0.045, 0.014, 0.42), ch.hull);
    b.box(0.013, 0.005, 0.017, mat4(x * 1.02, 0.0345, 0.039, 0.75), ch.carbon);
  }
  b.rod([-s * 0.044, 0.022, -0.012], [-s * 0.062, 0.0, 0.03], 0.0135, fab, 8);
  b.ball(0.0135, mat4(-s * 0.062, 0.0, 0.03), fab, 0, 8, 6);
  // 手背護甲（護腕畫在前臂上）
  b.add(new THREE.CylinderGeometry(0.02, 0.032, 0.012, 6), mat4(0, 0.053, -0.024, 0.3, 0, 0, 1.05, 1, 1.1), ch.carbon, 0, true);
  b.box(0.03, 0.004, 0.006, mat4(0, 0.0605, -0.021, 0.3), ch.neon, 1.2);
  return b.build();
}

export class Cockpit {
  constructor(ch, material, bright = 1) {
    this.ch = ch;
    this.post = bright === 1;
    this.root = new THREE.Group();
    const dash = (this.dash = new THREE.Group());
    dash.rotation.order = 'YXZ';
    dash.rotation.set(-0.46, Math.PI, 0);
    dash.position.set(0, 1.045, 0.35);
    this.root.add(dash);
    this.geos = [housing(ch)];
    dash.add(new THREE.Mesh(this.geos[0], material));
    this.canvas = Object.assign(document.createElement('canvas'), { width: DASH_W, height: DASH_H });
    this.g = this.canvas.getContext('2d', { alpha: false });
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(1.5, 1.5, 1.5).multiplyScalar(bright) });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(W, H), this.mat);
    scr.position.z = 0.0015;
    dash.add(scr);
    this.geos.push(scr.geometry);
    // 換檔燈
    this.leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.026, 0.0105, 0.008), new THREE.MeshBasicMaterial(), LED);
    const m = new THREE.Matrix4();
    for (let i = 0; i < LED; i++) {
      m.makeTranslation((i - (LED - 1) / 2) * 0.034, H / 2 + 0.024, 0.004);
      this.leds.setMatrixAt(i, m);
      this.leds.setColorAt(i, new THREE.Color(0.03, 0.03, 0.035));
    }
    this.leds.frustumCulled = false;
    dash.add(this.leds);
    this.geos.push(this.leds.geometry);
    this.col = new THREE.Color();
    this.acc = 1;
    this.root.visible = false;
  }

  /** 小螢幕把儀表拉大拉近，數字才看得清楚 */
  fit(cssH) {
    const k = cssH < 520 ? 1.18 : 1;
    this.dash.scale.setScalar(k);
    this.dash.position.y = 1.045 + (k - 1) * 0.3;
  }

  /** 夜間自動降亮度，避免光暈蓋住數字 */
  setNight(n) {
    this.led = this.post ? 1 - n * 0.6 : 0.3;
    this.mat.color.setScalar(this.post ? 1.45 - n * 0.75 : 1.2 - n * 0.25);
  }

  update(S, dt) {
    this.acc += dt;
    if (this.acc < 1 / 31) return;
    this.acc = 0;
    paintDash(this.g, S, this.ch);
    this.tex.needsUpdate = true;
    const sw = S.boot > 0.45 && S.boot < 1.6 ? (S.boot < 1 ? (S.boot - 0.45) / 0.55 : 1 - (S.boot - 1) / 0.6) : 0;
    const f = Math.max(sw, (S.rpm - 0.42) / 0.5);
    const blink = S.rpm > 0.93 && Math.floor(S.t * 5) % 2 === 0;
    for (let i = 0; i < LED; i++) {
      // 從兩側往中間點亮
      const k = 1 - Math.abs(i - (LED - 1) / 2) / ((LED - 1) / 2);
      const on = f > k * 0.92 + 0.02 && !blink;
      if (blink) this.col.setRGB(0.6, 3.2, 5.0);
      else if (!on) this.col.setRGB(0.035, 0.04, 0.045);
      else if (k > 0.72) this.col.setRGB(5, 0.35, 0.2);
      else if (k > 0.38) this.col.setRGB(4.2, 2.1, 0.15);
      else this.col.setRGB(0.3, 3.4, 0.9);
      if (on || blink) this.col.multiplyScalar(this.led);
      this.leds.setColorAt(i, this.col);
    }
    this.leds.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    this.tex.dispose();
    this.mat.dispose();
    this.leds.material.dispose();
    for (const g of this.geos) g.dispose();
  }
}
