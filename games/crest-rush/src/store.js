// 存檔：版本號 + 逐欄驗證。讀不到或壞掉就退回預設，不讓遊戲停住。
import { CHARS } from './sim/chars.js';
import { MAPS } from './sim/maps.js';
// 初始紀錄：無頭模擬跑出來的真實 AI 成績（tools/records.mjs 產生）
import RECORDS from './records.json';

const KEY = 'crest-rush';
const VERSION = 2;
const TIMES = { forest: 'day', city: 'night', tale: 'day', pixel: 'day', egypt: 'day', ruins: 'dusk', snow: 'night', sea: 'day' };
const DEFAULTS = {
  v: VERSION,
  name: '',
  char: 'shiba',
  level: 'normal',
  map: 'forest',
  times: TIMES,
  opts: { sfx: 0.8, music: 0.5, autoGas: false, steerMode: 'stick', hand: 'right', assist: true, quality: 'auto', far: false },
  boards: {},
  ghosts: {},
};
/** 每張地圖各有五個排行榜 */
export const BOARDS = ['easy', 'normal', 'hard', 'item', 'trial'];
const TOP = 10;
// 舊版（水上摩托車）的車手對應到現在的小動物，舊成績才不會消失
const OLD = { hound: 'shiba', magpie: 'sparrow', basalt: 'bear', ink: 'cat', thorn: 'cavy', crab: 'elephant' };

/** 賽道改過幾次。路線不一樣，舊的時間和幻影就不能拿來比：資料還留著，只是不列出來 */
const REV = { forest: 2, city: 2, tale: 2, sea: 1 };
export const revOf = (map) => REV[map] ?? 1;
const now = (map) => (r) => (r.r ?? 1) === revOf(map);

const num = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : d);
const known = (c) => CHARS.some((x) => x.id === c);

/** 第一版只有一張海上地圖 */
function migrate(raw) {
  if (raw?.v !== 1) return raw;
  const boards = {};
  for (const [k, l] of Object.entries(raw.boards ?? {})) if (Array.isArray(l)) boards[`sea.${k}`] = l.map((r) => ({ ...r, c: OLD[r?.c] }));
  return { ...raw, v: VERSION, char: OLD[raw.char], boards, ghosts: raw.ghost ? { sea: { ...raw.ghost, c: OLD[raw.ghost.c] } } : {}, times: { ...TIMES, ...(raw.time ? { sea: raw.time } : {}) } };
}

function clean(input) {
  const o = structuredClone(DEFAULTS);
  if (!input || typeof input !== 'object') return o;
  const raw = migrate(input);
  if (raw.v !== VERSION) return o;
  if (typeof raw.name === 'string') o.name = raw.name.slice(0, 8);
  if (known(raw.char)) o.char = raw.char;
  if (['easy', 'normal', 'hard'].includes(raw.level)) o.level = raw.level;
  if (MAPS.some((m) => m.id === raw.map)) o.map = raw.map;
  for (const m of MAPS) if (['day', 'dusk', 'night'].includes(raw.times?.[m.id])) o.times[m.id] = raw.times[m.id];
  const p = raw.opts ?? {};
  o.opts.sfx = num(p.sfx, 0, 1, 0.8);
  o.opts.music = num(p.music, 0, 1, 0.5);
  o.opts.autoGas = p.autoGas === true;
  o.opts.assist = p.assist !== false;
  o.opts.steerMode = p.steerMode === 'arrows' ? 'arrows' : 'stick';
  o.opts.hand = p.hand === 'left' ? 'left' : 'right';
  o.opts.quality = ['auto', '0', '1', '2'].includes(p.quality) ? p.quality : 'auto';
  o.opts.far = p.far === true;
  for (const m of MAPS) {
    for (const b of BOARDS) {
      const k = `${m.id}.${b}`;
      const l = raw.boards?.[k];
      if (!Array.isArray(l)) continue;
      o.boards[k] = l
        .filter((r) => r && num(r.t, 60, 3600, 0) && num(r.lap, 15, 1200, 0) && known(r.c))
        .map((r) => ({ n: String(r.n ?? '').slice(0, 8), t: r.t, lap: r.lap, c: r.c, d: num(r.d, 0, 1e14, 0), r: num(r.r, 1, 99, 1) }))
        .slice(0, TOP * 2);
    }
    const g = raw.ghosts?.[m.id];
    if (g && num(g.t, 60, 3600, 0) && typeof g.data === 'string' && g.data.length < 400000 && known(g.c)) o.ghosts[m.id] = { t: g.t, c: g.c, data: g.data, r: num(g.r, 1, 99, 1) };
  }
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

  /** 這台裝置上有沒有自己的成績 */
  scored() {
    return Object.values(this.data.boards).some((l) => l.length > 0);
  }

  /** 玩家紀錄與預設 AI 紀錄合併排序；key 是「地圖.分類」 */
  board(key) {
    const [map, b] = key.split('.');
    const mine = this.#mine(key).map((r) => ({ ...r, me: true }));
    const ai = (RECORDS[map]?.[b] ?? []).map((r) => ({ n: CHARS.find((c) => c.id === r.c).name, ...r, me: false }));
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
    const map = key.split('.')[0];
    const old = (this.data.boards[key] ?? []).filter((r) => !now(map)(r)).slice(0, TOP);
    const l = [...this.#mine(key), { ...rec, r: revOf(map) }].sort((a, b) => a.t - b.t).slice(0, TOP);
    this.data.boards[key] = [...l, ...old];
    this.save();
  }

  /** 自己在現在這版賽道上跑的 */
  #mine(key) {
    return (this.data.boards[key] ?? []).filter(now(key.split('.')[0]));
  }

  /** 自己最快那次的幻影；賽道改過就不能用 */
  ghost(map) {
    const g = this.data.ghosts[map];
    return g && now(map)(g) ? g : null;
  }

  bestLap(key) {
    return Math.min(Infinity, ...this.#mine(key).map((r) => r.lap));
  }

  /** 這張地圖自己跑過的最佳總時間（所有分類） */
  bestOf(map) {
    return Math.min(Infinity, ...BOARDS.flatMap((b) => this.#mine(`${map}.${b}`).map((r) => r.t)));
  }
}

export const fmt = (t) => {
  if (!Number.isFinite(t)) return '--:--.---';
  const ms = Math.round(t * 1000);
  const m = Math.floor(ms / 60000);
  return `${m}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
};
