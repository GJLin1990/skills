// Sign atlas: every piece of painted text / artwork (shop signs, menus, posters, plates) lives in a few shared pages.
import * as THREE from 'three';
import { makeCanvas, css, roundRect } from './lib/tex.js';
import { quad, setQuadUV } from './lib/geo.js';

export const FONT = {
  sans: '"Noto Sans TC","PingFang TC","Heiti TC","Microsoft JhengHei","WenQuanYi Zen Hei",sans-serif',
  serif: '"Noto Serif TC","Songti TC","PMingLiU","WenQuanYi Zen Hei",serif',
  kai: '"LXGW WenKai TC","Kaiti TC","BiauKai","DFKai-SB","WenQuanYi Zen Hei",serif',
};
const FACES = [['900', '"Noto Sans TC"'], ['500', '"Noto Sans TC"'], ['900', '"Noto Serif TC"'], ['700', '"LXGW WenKai TC"']];

export class SignAtlas {
  constructor({ size = 2048, intensity = 1.7 } = {}) {
    this.size = size; this.pages = []; this.jobs = []; this.texts = new Set(); this.intensity = intensity; this.rendered = false;
  }
  _page() {
    const canvas = makeCanvas(this.size); const ctx = canvas.getContext('2d'); ctx.fillStyle = '#222'; ctx.fillRect(0, 0, this.size, this.size);
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const lit = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, vertexColors: true }); lit.color.setScalar(this.intensity); lit.name = 'signLit' + this.pages.length; lit.userData.noCast = true;
    const matte = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, vertexColors: true }); matte.name = 'signMatte' + this.pages.length;
    const cut = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }); cut.name = 'signCut' + this.pages.length;
    const p = { canvas, ctx, tex, lit, matte, cut, sky: [{ x: 0, y: 0, w: this.size }] }; this.pages.push(p); return p;
  }
  // skyline bottom-left packing: returns {x, y} or null
  _fit(p, w, h) {
    const S = this.size; let best = null;
    for (let i = 0; i < p.sky.length; i++) {
      const x = p.sky[i].x; if (x + w > S) break;
      let y = 0, rem = w, j = i; while (rem > 0 && j < p.sky.length) { y = Math.max(y, p.sky[j].y); rem -= p.sky[j].w; j++; }
      if (rem > 0 || y + h > S) continue;
      if (!best || y < best.y || (y === best.y && x < best.x)) best = { x, y, i };
    }
    if (!best) return null;
    // raise the skyline under the placed rectangle
    const x0 = best.x, x1 = best.x + w, top = best.y + h; const out = [];
    for (const sgm of p.sky) {
      const a = sgm.x, b = sgm.x + sgm.w;
      if (b <= x0 || a >= x1) { out.push(sgm); continue; }
      if (a < x0) out.push({ x: a, y: sgm.y, w: x0 - a });
      if (b > x1) out.push({ x: x1, y: sgm.y, w: b - x1 });
    }
    out.push({ x: x0, y: top, w }); out.sort((m, n) => m.x - n.x);
    // merge neighbours at the same height
    const merged = []; for (const sgm of out) { const l = merged[merged.length - 1]; if (l && l.y === sgm.y && l.x + l.w === sgm.x) l.w += sgm.w; else merged.push({ ...sgm }); }
    p.sky = merged; return best;
  }
  // Reserve a wPx×hPx rectangle. draw(ctx, w, h) runs later (after fonts load) with the origin at the rect's top-left.
  // `text` lists every character the painter will draw so the right font subsets can be fetched first.
  add(wPx, hPx, draw, text = '') {
    const pad = 3; const S = this.size; let w = Math.ceil(wPx), h = Math.ceil(hPx);
    const k = Math.min(1, (S - pad * 2) / w, (S - pad * 2) / h); w = Math.floor(w * k); h = Math.floor(h * k);
    let page = null, spot = null;
    for (const p of this.pages) { spot = this._fit(p, w + pad * 2, h + pad * 2); if (spot) { page = p; break; } }
    if (!spot) { page = this._page(); spot = this._fit(page, w + pad * 2, h + pad * 2); }
    const r = { page: this.pages.indexOf(page), x: spot.x + pad, y: spot.y + pad, w, h };
    r.u0 = r.x / S; r.u1 = (r.x + r.w) / S; r.v1 = 1 - r.y / S; r.v0 = 1 - (r.y + r.h) / S;
    for (const ch of text) this.texts.add(ch);
    this.jobs.push({ r, draw });
    if (this.rendered) this._run(this.jobs.pop());
    return r;
  }
  _run(job) {
    const p = this.pages[job.r.page]; const ctx = p.ctx;
    ctx.save(); ctx.beginPath(); ctx.rect(job.r.x, job.r.y, job.r.w, job.r.h); ctx.clip(); ctx.translate(job.r.x, job.r.y);
    ctx.clearRect(0, 0, job.r.w, job.r.h);
    try { job.draw(ctx, job.r.w, job.r.h); } catch (e) { console.warn('sign draw failed', e); }
    ctx.restore(); p.tex.needsUpdate = true;
  }
  // Load web fonts for the collected glyphs (best effort), then paint everything.
  async render(timeoutMs = 7000) {
    const text = [...this.texts].join('') || '雨';
    if (document.fonts && document.fonts.load) {
      const all = Promise.all(FACES.map(([w, f]) => document.fonts.load(`${w} 40px ${f}`, text).catch(() => null)));
      await Promise.race([all, new Promise(r => setTimeout(r, timeoutMs))]);
    }
    for (const j of this.jobs) this._run(j);
    this.jobs.length = 0; this.rendered = true;
  }
  lit(r) { return this.pages[r.page].lit; }
  matte(r) { return this.pages[r.page].matte; }
  cut(r) { return this.pages[r.page].cut; }   // alpha-tested (for cut-out shapes: banners with holes, plants on posters...)
  // Quad of w×h metres (XY plane, facing +Z) mapped to region r.
  quad(r, w, h) { return setQuadUV(quad(w, h, 0), r); }
}

// ---- generic Taiwanese sign painter ------------------------------------------------------------------------------
// spec: { text, sub, bg, fg, accent, vertical, font:'sans'|'serif'|'kai', style:'lightbox'|'board'|'paper', border, weight }
export function paintSign(ctx, w, h, spec) {
  const { text = '', sub = '', bg = '#c8281e', fg = '#fff8e6', accent = '#f2c230', vertical = h > w * 1.3, font = 'sans', style = 'lightbox', border = true, weight = 900, pad = 0.08, icon } = spec;
  // panel
  const g = ctx.createLinearGradient(0, 0, vertical ? w : 0, vertical ? 0 : h);
  if (style === 'lightbox') { g.addColorStop(0, css(bg)); g.addColorStop(0.5, css(bg)); g.addColorStop(1, css(bg)); } else { g.addColorStop(0, css(bg)); g.addColorStop(1, css(bg)); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (style === 'lightbox') {   // lit from inside: brighter core, dimmer rim
    const rg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
    rg.addColorStop(0, 'rgba(255,255,255,0.16)'); rg.addColorStop(1, 'rgba(0,0,0,0.26)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
  } else {
    const rg = ctx.createLinearGradient(0, 0, 0, h); rg.addColorStop(0, 'rgba(0,0,0,0.12)'); rg.addColorStop(0.3, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,0.18)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
  }
  const m = Math.min(w, h) * pad;
  if (border) { ctx.strokeStyle = css(accent); ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.022); ctx.strokeRect(m * 0.5, m * 0.5, w - m, h - m); }
  const chars = [...text]; const n = Math.max(1, chars.length);
  const fam = FONT[font] || FONT.sans; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const subN = [...sub].length;
  if (vertical) {
    const subH = sub ? Math.min(h * 0.16, w * 1.2) : 0; const top = m * 1.3 + (icon ? w * 0.8 : 0), bot = h - m * 1.3 - subH;
    const cell = Math.min((bot - top) / n, w * 0.86); const fs = Math.min(cell * 0.92, (w - m * 2) * 0.98);
    const y0 = top + ((bot - top) - cell * n) / 2;
    if (icon) icon(ctx, w / 2, m * 1.2 + w * 0.36, w * 0.3);
    ctx.font = `${weight} ${fs}px ${fam}`;
    chars.forEach((ch, i) => { const y = y0 + cell * (i + 0.5); ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillText(ch, w / 2 + fs * 0.03, y + fs * 0.04); ctx.fillStyle = css(fg); ctx.fillText(ch, w / 2, y); });
    if (sub) {
      ctx.fillStyle = css(accent); ctx.fillRect(m, bot + subH * 0.08, w - m * 2, Math.max(1.5, w * 0.012));
      const sfs = Math.min(subH * 0.5, (w - m * 2.4) / Math.max(1, subN) * 1.0); ctx.font = `500 ${sfs}px ${fam}`; ctx.fillStyle = css(fg); ctx.fillText(sub, w / 2, bot + subH * 0.58);
    }
  } else {
    const subH = sub ? h * 0.24 : 0; const left = m * 1.4 + (icon ? h * 0.8 : 0), right = w - m * 1.4;
    const fs = Math.min((h - m * 2 - subH) * 0.86, (right - left) / n * 0.96); const cell = Math.min((right - left) / n, fs * 1.18);
    const x0 = left + ((right - left) - cell * n) / 2; const cy = (h - subH) / 2 + (sub ? m * 0.2 : 0);
    if (icon) icon(ctx, m * 1.2 + h * 0.36, h / 2, h * 0.3);
    ctx.font = `${weight} ${fs}px ${fam}`;
    chars.forEach((ch, i) => { const x = x0 + cell * (i + 0.5); ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillText(ch, x + fs * 0.03, cy + fs * 0.04); ctx.fillStyle = css(fg); ctx.fillText(ch, x, cy); });
    if (sub) { const sfs = Math.min(subH * 0.62, (right - left) / Math.max(1, subN) * 1.5); ctx.font = `500 ${sfs}px ${fam}`; ctx.fillStyle = css(accent); ctx.fillText(sub, (left + right) / 2, h - m - subH * 0.42); }
  }
  // weathering: drips from the top edge and a dusty bottom
  if (style !== 'paper') {
    const dg = ctx.createLinearGradient(0, 0, 0, h); dg.addColorStop(0, 'rgba(30,40,40,0.20)'); dg.addColorStop(0.12, 'rgba(30,40,40,0)'); dg.addColorStop(0.9, 'rgba(30,40,40,0)'); dg.addColorStop(1, 'rgba(30,40,40,0.16)');
    ctx.fillStyle = dg; ctx.fillRect(0, 0, w, h);
  }
}

// Convenience: reserve + paint a sign, returns the region. pxPerM controls sharpness.
export function addSign(atlas, wM, hM, spec, pxPerM = 200) {
  const key = [wM.toFixed(2), hM.toFixed(2), pxPerM, spec.text, spec.sub, spec.bg, spec.fg, spec.accent, spec.font, spec.vertical, spec.style, spec.border].join('|');
  if (!atlas.signCache) atlas.signCache = new Map();
  if (!atlas.signCache.has(key)) atlas.signCache.set(key, atlas.add(wM * pxPerM, hM * pxPerM, (ctx, w, h) => paintSign(ctx, w, h, spec), (spec.text || '') + (spec.sub || '')));
  return atlas.signCache.get(key);
}
export { roundRect };
