// 存檔：版本號 + 逐欄驗證。讀不到或壞掉就退回預設，不讓遊戲停住。
import { CHARS } from './sim/chars.js';

const KEY = 'crest-rush';
const VERSION = 1;
const DEFAULTS = {
  v: VERSION,
  name: '',
  char: 'hound',
  level: 'normal',
  time: 'day',
  opts: { sfx: 0.8, music: 0.5, autoGas: false, steerMode: 'stick', assist: true, quality: 'auto', view: 0, far: false },
  boards: {},
  ghost: null,
};
export const BOARDS = ['easy', 'normal', 'hard', 'trial'];
const TOP = 10;

// 初始紀錄：無頭模擬跑出來的真實 AI 成績（tools/records.mjs 產生）
import RECORDS from './records.json';

const num = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : d);

function clean(raw) {
  const o = structuredClone(DEFAULTS);
  if (!raw || typeof raw !== 'object' || raw.v !== VERSION) return o;
  if (typeof raw.name === 'string') o.name = raw.name.slice(0, 8);
  if (CHARS.some((c) => c.id === raw.char)) o.char = raw.char;
  if (['easy', 'normal', 'hard'].includes(raw.level)) o.level = raw.level;
  if (['day', 'dusk', 'night'].includes(raw.time)) o.time = raw.time;
  const p = raw.opts ?? {};
  o.opts.sfx = num(p.sfx, 0, 1, 0.8);
  o.opts.music = num(p.music, 0, 1, 0.5);
  o.opts.autoGas = p.autoGas === true;
  o.opts.assist = p.assist !== false;
  o.opts.steerMode = p.steerMode === 'arrows' ? 'arrows' : 'stick';
  o.opts.quality = ['auto', '0', '1', '2'].includes(p.quality) ? p.quality : 'auto';
  o.opts.view = p.view === 1 ? 1 : 0;
  o.opts.far = p.far === true;
  for (const b of BOARDS) {
    const l = raw.boards?.[b];
    if (!Array.isArray(l)) continue;
    o.boards[b] = l
      .filter((r) => r && num(r.t, 60, 3600, 0) && num(r.lap, 15, 1200, 0) && CHARS.some((c) => c.id === r.c))
      .map((r) => ({ n: String(r.n ?? '').slice(0, 8), t: r.t, lap: r.lap, c: r.c, d: num(r.d, 0, 1e14, 0) }))
      .slice(0, TOP);
  }
  const g = raw.ghost;
  if (g && num(g.t, 60, 3600, 0) && typeof g.data === 'string' && g.data.length < 400000 && CHARS.some((c) => c.id === g.c)) o.ghost = { t: g.t, c: g.c, data: g.data };
  return o;
}

export class Store {
  constructor() {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(KEY));
    } catch {
      this.volatile = true;
    }
    this.data = clean(raw);
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
      this.volatile = false;
    } catch {
      this.volatile = true; // 無痕模式或被擋：本次照常玩，只是不保存
    }
  }

  /** 玩家紀錄與預設 AI 紀錄合併排序 */
  board(key) {
    const mine = (this.data.boards[key] ?? []).map((r) => ({ ...r, me: true }));
    const ai = (RECORDS[key] ?? []).map((r) => ({ n: CHARS.find((c) => c.id === r.c).name, ...r, me: false }));
    return [...mine, ...ai].sort((a, b) => a.t - b.t).slice(0, TOP);
  }

  /** 這個時間能不能上榜；回傳名次（1 起算）或 0 */
  placing(key, t) {
    const l = this.board(key);
    const i = l.findIndex((r) => t < r.t);
    if (i >= 0) return i + 1;
    return l.length < TOP ? l.length + 1 : 0;
  }

  add(key, rec) {
    const l = (this.data.boards[key] ??= []);
    l.push(rec);
    l.sort((a, b) => a.t - b.t);
    l.length = Math.min(l.length, TOP);
    this.save();
  }

  bestLap(key) {
    return Math.min(Infinity, ...(this.data.boards[key] ?? []).map((r) => r.lap));
  }
}

export const fmt = (t) => {
  if (!Number.isFinite(t)) return '--:--.---';
  const ms = Math.round(t * 1000);
  const m = Math.floor(ms / 60000);
  return `${m}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
};
