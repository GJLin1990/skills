// 介面：標題、遊戲中的資訊、設定面板、存檔
import { GLYPHS, svgPath } from './glyph.js';
const $ = (i) => document.getElementById(i), KEY = 'linkou-at-six-v1';
export const loadSave = () => { let s = {}; try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {} return { clocks: Array.isArray(s.clocks) ? s.clocks : [], done: !!s.done, secs: +s.secs || 0, set: { a: 0.9, m: 0.7, s: 1, q: 'auto', ...(s.set || {}) } }; }; export const store = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
const INFO = { line: '往前飛出一道光，也能劃破泡泡', circle: '擋住泡泡；對著時鐘畫，時間會流動', heart: '補回兩顆愛心', wind: '把自己吹到二樓高，按住跳可以慢慢飄下來', bolt: '同時點到三隻傘寶寶', star: '在天上放一朵煙火' };
export const svg = (k, c = '') => `<svg class="${c}" viewBox="0 0 100 100" aria-hidden="true"><path pathLength="1" d="${svgPath(k)}"/></svg>`;
export function createUI() {
  const u = { hud: $('hud'), t: {} }, show = (e, on) => { e.classList.toggle('off', !on); }; u.show = show; const body = document.body;
  $('hearts').innerHTML = '<svg viewBox="0 0 26 24"><path d="M13 22C-6 9 6-3 13 6c7-9 19 3 0 16z"/></svg>'.repeat(5);
  u.touch = (on) => body.classList.toggle('touch', on);
  u.hearts = (n) => { [...$('hearts').children].forEach((e, i) => e.classList.toggle('f', i < n)); $('hearts').setAttribute('aria-label', `愛心 ${n} 顆`); };
  let gt = ''; u.goal = (s) => { if (s !== gt) { gt = s; $('goal').lastElementChild.textContent = s; $('goal').style.display = s ? '' : 'none'; } };
  u.book = (ks, fresh) => { $('book').innerHTML = ks.map(k => `<div class="gl${k === fresh ? ' new' : ''}" data-k="${k}">${svg(k)}${GLYPHS[k].name}</div>`).join(''); }; u.cool = (k, on) => { const e = $('book').querySelector(`[data-k=${k}]`); e && e.classList.toggle('cd', on); };
  u.say = (s, t = 4.2) => { const e = $('say'); clearTimeout(u.t.say); if (!s) { show(e, false); return; } e.textContent = s; show(e, true); u.t.say = setTimeout(() => show(e, false), t * 1000); };
  let tk = ''; u.tip = (k, b, s) => { const e = $('tip'), id = k + b + s; if (!b) { tk = ''; show(e, false); return; } if (id === tk) return; tk = id; e.innerHTML = `${k ? svg(k, 'big').replace('<path', `<path class="bg" d="${svgPath(k)}"/><path`) : ''}<div><b></b><span></span></div>`; e.querySelector('b').textContent = b; e.querySelector('span').textContent = s || ''; show(e, true); };
  // 路人說的話：跟著那個人的頭頂走
  const TK = [0, 1].map(() => { const e = document.createElement('div'); e.className = 'tk off'; e.innerHTML = '<b></b><span></span>'; u.hud.insertBefore(e, $('dot')); return { e, t: 0, m: null, w: 0, h: 0 }; });
  u.talk = (m, name, s, sec) => { const q = TK.find(q => q.m === m) || TK.find(q => q.t <= 0) || TK.reduce((a, b) => a.t < b.t ? a : b); q.m = m; q.t = sec; q.e.firstChild.textContent = name; q.e.lastChild.textContent = s; q.w = q.e.offsetWidth; q.h = q.e.offsetHeight; };
  u.talkAt = (dt, project) => { for (const q of TK) { if (q.t <= 0) { if (q.m) { q.m = null; show(q.e, false); } continue; } q.t -= dt; const p = q.t > 0 && project(q.m); if (!p) { show(q.e, false); continue; } const tip = $('tip'), lo = tip.classList.contains('off') ? 70 : tip.offsetTop + tip.offsetHeight + 8, x = Math.max(q.w / 2 + 8, Math.min(innerWidth - q.w / 2 - 8, p.x)), y = Math.max(lo + q.h, Math.min(innerHeight - (innerHeight < 480 ? 70 : 190), p.y)); q.e.style.transform = `translate(${x | 0}px,${y | 0}px) translate(-50%,-100%)`; show(q.e, true); } };
  u.talking = () => TK.filter(q => q.t > 0).map(q => q.e.textContent);
  u.spell = (s) => { const e = $('spell'); e.textContent = s; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); };
  u.mark = (x, y, s) => { const e = $('mark'); e.hidden = s === null; if (s !== null) { e.style.transform = `translate(${x | 0}px,${y | 0}px) translate(-50%,-100%)`; if (e.lastElementChild.textContent !== s) e.lastElementChild.textContent = s; } };
  u.dot = (on) => { $('dot').style.opacity = on ? 1 : 0; };
  u.menu = (on, S, has, inGame) => { $('menu').hidden = !on; if (!on) return; $('s1').value = S.a; $('s2').value = S.m; $('s3').value = S.s; $('s4').value = S.q; $('back').textContent = inGame ? '回到遊戲' : '回到標題'; $('spells').innerHTML = ['line', 'circle', 'heart', 'wind', 'bolt', 'star'].map(k => { const h = has.includes(k); return `<div class="${h ? '' : 'no'}">${svg(k)}<span><b>${GLYPHS[k].name}</b>${h ? INFO[k] : '還沒學會'}</span></div>`; }).join(''); $('how').innerHTML = body.classList.contains('touch') ? '左邊按住走路，推到底會跑。右邊滑動轉頭。按住仙女棒鍵直接拖出去畫，或是點一下仙女棒，再用手指在畫面上畫一筆。' : 'W A S D 走路，Shift 跑，空白鍵跳（在空中按住會撐傘飄）。移動滑鼠轉頭，按住左鍵畫一筆，放開就施法。Esc 暫停。'; $('menu').firstElementChild.scrollTop = 0; $('back').focus({ preventScroll: true }); };
  u.end = (on, s) => { $('end').hidden = !on; if (on) { $('stat').textContent = s; $('stay').focus({ preventScroll: true }); } };
  u.titlePage = (on, cont) => { if (on) { $('go').textContent = cont ? '繼續' : '開始'; $('anew').hidden = !cont; } show($('title'), on); $('title').inert = !on; };
  u.fatal = (s) => { $('err').hidden = false; $('err').firstElementChild.textContent = s; }; u.$ = $; $('title').inert = true; return u;
}
