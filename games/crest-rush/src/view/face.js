// 表情：六格畫在同一張圖上（睜眼、眨眼、開心、好痛、專注、驚訝），貼在雕好的臉上
import * as THREE from 'three';

export const FACE = { open: 0, blink: 1, happy: 2, hurt: 3, focus: 4, wow: 5 };
const CW = 640;
const CH = 480;

const LOOK = {
  shiba: { iris: '#7a4320', line: '#3a2418', mouth: 0.552 },
  sparrow: { iris: '#3a2a22', line: '#4a3226' },
  cavy: { iris: '#5a2f1c', line: '#5a3a2c', mouth: 0.566, teeth: true },
  elephant: { iris: '#4a3a5c', line: '#56617a', mouth: 0.5, lash: true, smile: 0.118 },
  bear: { iris: '#8a5a24', line: '#1c1614', mouth: 0.57 },
  cat: { iris: '#5fa83c', line: '#3c4250', mouth: 0.576, lash: true },
};

export function faceTexture(id, meta) {
  const c = document.createElement('canvas');
  c.width = CW * 3;
  c.height = CH * 2;
  const g = c.getContext('2d');
  const L = LOOK[id];
  const [X0, X1, Y0, Y1] = meta.box;
  const E = meta.eyes;
  const k = CW / (X1 - X0);
  for (let i = 0; i < 6; i++) {
    g.save();
    g.beginPath();
    g.rect((i % 3) * CW, Math.floor(i / 3) * CH, CW, CH);
    g.clip();
    // 之後一律用公尺座標（y 往上）
    g.translate((i % 3) * CW, Math.floor(i / 3) * CH);
    g.scale(k, -k);
    g.translate(-X0, -Y1);
    draw(g, L, E, i, id);
    g.restore();
  }
  void Y0;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function draw(g, L, E, mode, id) {
  const oval = (x, y, rx, ry, a = 0) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, a, 0, 7);
  };
  g.lineCap = g.lineJoin = 'round';
  // 眼睛
  const dark = id === 'bear' ? '#120d0b' : '#1b1412';
  for (const s of [-1, 1]) {
    const x = s * E.x;
    const { y, rx, ry } = E;
    g.strokeStyle = id === 'bear' ? '#f3e2cd' : dark;
    g.lineWidth = 0.0145;
    if (mode === FACE.blink || mode === FACE.happy) {
      const u = mode === FACE.happy ? 1 : -0.6;
      g.beginPath();
      g.moveTo(x - rx * 1.05, y - ry * 0.25 * u);
      g.quadraticCurveTo(x, y + ry * 1.15 * u, x + rx * 1.05, y - ry * 0.25 * u);
      g.stroke();
      continue;
    }
    if (mode === FACE.hurt) {
      g.beginPath();
      g.moveTo(x + s * rx * 0.9, y + ry * 0.75);
      g.lineTo(x - s * rx * 0.75, y + ry * 0.02);
      g.lineTo(x + s * rx * 0.9, y - ry * 0.7);
      g.lineWidth = 0.021; // >< 畫粗一點，遠遠就看得出來暈了
      g.stroke();
      continue;
    }
    const w = mode === FACE.wow ? 1.12 : 1;
    g.save();
    if (mode === FACE.focus) {
      // 專注：上眼皮斜斜壓下來
      g.beginPath();
      g.moveTo(x - s * rx * 1.6, y + ry * 0.28);
      g.lineTo(x + s * rx * 1.6, y + ry * 1.0);
      g.lineTo(x + s * rx * 1.6, y - ry * 2);
      g.lineTo(x - s * rx * 1.6, y - ry * 2);
      g.clip();
    }
    if (id === 'bear') {
      oval(x, y, rx * w * 1.2, ry * w * 1.17);
      g.fillStyle = '#6b4a33';
      g.fill();
    }
    oval(x, y, rx * w * 1.04, ry * w * 1.03);
    g.fillStyle = dark;
    g.fill();
    oval(x, y, rx * w * 0.93, ry * w * 0.93);
    g.save();
    g.clip();
    const gr = g.createLinearGradient(0, y + ry, 0, y - ry);
    gr.addColorStop(0, dark);
    gr.addColorStop(0.42, dark);
    gr.addColorStop(1, L.iris);
    g.fillStyle = id === 'cat' ? L.iris : gr;
    g.fillRect(x - rx * 1.3, y - ry * 1.3, rx * 2.6, ry * 2.6);
    if (id === 'cat') {
      const sh = g.createLinearGradient(0, y + ry, 0, y);
      sh.addColorStop(0, '#1f3a1e');
      sh.addColorStop(1, '#1f3a1e00');
      g.fillStyle = sh;
      g.fillRect(x - rx * 1.3, y, rx * 2.6, ry * 1.3);
      g.fillStyle = dark;
      oval(x, y, rx * 0.56, ry * 0.78);
      g.fill();
    } else {
      g.fillStyle = dark;
      oval(x, y + ry * 0.05, rx * 0.55, ry * 0.6);
      g.fill();
    }
    // 虹膜的放射紋理與邊緣的深色圈
    g.save();
    g.lineWidth = 0.0011;
    for (let q = 0; q < 40; q++) {
      const a = (q / 40) * Math.PI * 2;
      const r0 = 0.56 + 0.05 * Math.sin(q * 5.3);
      g.globalAlpha = 0.16 + 0.14 * Math.sin(q * 2.7);
      g.strokeStyle = q % 2 ? '#fff2d8' : dark;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * rx * r0, y + Math.sin(a) * ry * r0);
      g.lineTo(x + Math.cos(a) * rx * 0.9, y + Math.sin(a) * ry * 0.9);
      g.stroke();
    }
    g.globalAlpha = 0.55;
    g.strokeStyle = dark;
    g.lineWidth = 0.004;
    oval(x, y, rx * 0.92, ry * 0.92);
    g.stroke();
    g.restore();
    // 下緣的反光
    g.globalAlpha = 0.5;
    g.strokeStyle = '#fff0dc';
    g.lineWidth = 0.005;
    g.beginPath();
    g.ellipse(x, y, rx * 0.74, ry * 0.76, 0, Math.PI * 1.2, Math.PI * 1.8);
    g.stroke();
    g.globalAlpha = 1;
    g.restore();
    g.fillStyle = '#ffffff';
    oval(x - rx * 0.3, y + ry * 0.36, rx * 0.33, ry * 0.3, 0.3);
    g.fill();
    oval(x + rx * 0.36, y - ry * 0.38, rx * 0.15, ry * 0.14);
    g.fill();
    g.restore();
    if (L.lash) {
      g.strokeStyle = L.line;
      g.lineWidth = 0.011;
      g.beginPath();
      if (mode === FACE.focus) {
        g.moveTo(x - s * rx * 1.0, y + ry * 0.5);
        g.lineTo(x + s * rx * 1.25, y + ry * 0.95);
      } else {
        g.ellipse(x, y, rx * 1.1, ry * 1.1, 0, s > 0 ? 0.35 : Math.PI * 0.42, s > 0 ? Math.PI * 0.58 : Math.PI - 0.35);
        g.moveTo(x + s * rx * 1.02, y + ry * 0.42);
        g.lineTo(x + s * rx * 1.36, y + ry * 0.62);
      }
      g.stroke();
    } else if (mode === FACE.focus) {
      g.strokeStyle = id === 'bear' ? '#c9905c' : L.line;
      g.lineWidth = 0.015;
      g.beginPath();
      g.moveTo(x - s * rx * 1.05, y + ry * 0.42);
      g.lineTo(x + s * rx * 1.15, y + ry * 1.05);
      g.stroke();
    }
  }
  if (!L.mouth) return;
  // 嘴
  const my = L.mouth;
  g.strokeStyle = L.line;
  g.lineWidth = 0.0095;
  const open = mode === FACE.happy || mode === FACE.wow;
  if (L.smile) {
    // 大象的嘴巴在鼻子下面，從兩邊彎上來
    const q = L.smile;
    g.beginPath();
    if (mode === FACE.hurt) {
      g.moveTo(-q, my - 0.004);
      g.quadraticCurveTo(0, my + 0.06, q, my - 0.004);
    } else {
      g.moveTo(-q, my + 0.034);
      g.quadraticCurveTo(0, my - (open ? 0.095 : 0.04), q, my + 0.034);
      if (open) {
        g.quadraticCurveTo(0, my + 0.0, -q, my + 0.034);
        g.fillStyle = '#7c2430';
        g.fill();
      }
      for (const s of [-1, 1]) {
        g.moveTo(s * (q - 0.006), my + 0.047);
        g.quadraticCurveTo(s * (q + 0.012), my + 0.042, s * (q + 0.01), my + 0.022);
      }
    }
    g.stroke();
    return;
  }
  const w = 0.056;
  if (open) {
    g.beginPath();
    g.moveTo(-w * 0.8, my);
    g.quadraticCurveTo(0, my + 0.012, w * 0.8, my);
    g.quadraticCurveTo(w * 0.72, my - 0.078, 0, my - 0.08);
    g.quadraticCurveTo(-w * 0.72, my - 0.078, -w * 0.8, my);
    g.fillStyle = '#7c2430';
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = '#ff8f97';
    oval(0, my - 0.078, 0.034, 0.034);
    g.fill();
    g.restore();
  }
  if (L.teeth && mode !== FACE.hurt) {
    // 兩顆小門牙
    g.fillStyle = '#fffdf6';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.roundRect(s > 0 ? 0.001 : -0.0165, my - 0.024, 0.0155, 0.026, 0.004);
      g.fill();
      g.lineWidth = 0.003;
      g.stroke();
    }
    g.lineWidth = 0.0095;
  }
  g.beginPath();
  g.moveTo(0, my + 0.045);
  g.lineTo(0, my + 0.012);
  if (mode === FACE.hurt) {
    g.moveTo(-w * 0.8, my - 0.012);
    for (let i = 1; i <= 4; i++) g.lineTo(-w * 0.8 + i * w * 0.4, my - 0.012 + (i % 2 ? 0.014 : 0));
  } else
    for (const s of [-1, 1]) {
      g.moveTo(0, my + 0.012);
      g.quadraticCurveTo(s * w * 0.12, my - 0.018, s * w * 0.55, my - 0.012);
      g.quadraticCurveTo(s * w * 0.95, my - 0.006, s * w, my + 0.016);
    }
  g.stroke();
}
