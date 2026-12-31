// 車頂上的小圖牌：用了什麼道具（白色圓牌）、中了什麼招（漫畫爆炸星）。
import * as THREE from 'three';

const S = 160;
const load = (src) =>
  new Promise((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = src;
  });

function star(g, x, y, r0, r1, n, turn) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / n) * Math.PI + turn;
    const r = (i % 2 ? r0 : r1) * (i % 4 === 1 ? 0.93 : 1);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

function round(g, img, r) {
  if (!img) return;
  g.save();
  g.beginPath();
  g.arc(S / 2, S / 2, r, 0, 7);
  g.clip();
  g.drawImage(img, S / 2 - r, S / 2 - r, r * 2, r * 2);
  g.restore();
}

/** icons：{ 道具: dataURL } → { use: {id: 貼圖}, hit: {id: 貼圖} } */
export function makeBadges(icons) {
  const out = { use: {}, hit: {} };
  for (const [id, src] of Object.entries(icons)) {
    const img = load(src);
    for (const k of ['use', 'hit']) {
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d');
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      out[k][id] = t;
      img.then((i) => {
        g.lineJoin = 'round';
        if (k === 'hit') {
          star(g, S / 2, S / 2, 56, 78, 11, 0.2);
          g.fillStyle = '#4a2c1c';
          g.fill();
          star(g, S / 2, S / 2, 50, 70, 11, 0.2);
          g.fillStyle = '#ff5a2e';
          g.fill();
          star(g, S / 2, S / 2, 45, 58, 11, 0.2);
          g.fillStyle = '#ffd23a';
          g.fill();
          round(g, i, 40);
        } else {
          g.beginPath();
          g.arc(S / 2, S / 2, 66, 0, 7);
          g.fillStyle = '#4a2c1c';
          g.fill();
          g.beginPath();
          g.arc(S / 2, S / 2, 61, 0, 7);
          g.fillStyle = '#fff7e8';
          g.fill();
          round(g, i, 53);
        }
        t.needsUpdate = true;
      });
    }
  }
  return out;
}

export function starGeo() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.075 : 0.16;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
  g.translate(0, 0, -0.025);
  return g;
}
