// 誰用哪個頭、哪個身體、什麼頭髮；CLIPS 是用到的動作
const A = 'Adults/', P = 'Professions/', C = 'Children/', D = Math.PI / 180;
export const CAST = [
  { id: 'hero', name: '主角', voice: 0.84, s: 0.985, head: [A + 'Male_Adult_10'], body: [A + 'Male_Adult_07'], cut: 'lash', scaleHead: [0.965, 1.0, 0.985], jaw: 0.055, legs: 0.86, boots: 1, hair: { seed: 21, front: 47 * D, side: 9 * D, back: -24 * D, len: [8.0, 13.0], w: 2.6, curl: 0.72, turns: 1.05, grav: 0.13, mess: 0.55, sweep: -0.75, fwd: 0.30, crown: [0.22, 0.80, -0.50], layers: [[46, { lift: 0.55, gap: 0.5, crown: 1, len: 0.8 }], [130, { lift: 0.35, gap: 0.1 }], [150, { lift: 0.7, gap: 0.7 }], [80, { lift: 1.0, gap: 1.5, top: 1, len: 0.95 }], [34, { lift: 1.1, gap: 1.1, front: 1, up: 0.02, len: 0.85 }]] } },
  { id: 'a1', name: '女大生', voice: 1.25, s: 0.95, f: 1, head: [A + 'Female_Adult_03'], body: [A + 'Female_Adult_17'] },
  { id: 'a2', name: '男大生', voice: 0.82, s: 0.965, head: [P + 'Business_Male_02'], body: [A + 'Male_Adult_06'], cut: 'lash', scaleHead: [0.955, 1.0, 0.98], jaw: 0.05, legs: 0.88, glasses: { r: 2.3 }, hair: { seed: 5, front: 40 * D, side: 6 * D, back: -20 * D, len: [6.0, 10.0], w: 2.6, curl: 0.22, turns: 0.5, grav: 0.18, mess: 0.38, sweep: 0.35, fwd: 0.85, crown: [0.10, 0.84, -0.48], layers: [[46, { lift: 0.4, gap: 0.3, crown: 1, len: 0.9 }], [120, { lift: 0.25, gap: 0.05 }], [140, { lift: 0.5, gap: 0.5 }], [70, { lift: 0.7, gap: 1.0, top: 1, len: 1 }], [40, { lift: 0.7, gap: 0.7, front: 1, up: 0.02, len: 0.8 }]] } },
  { id: 'a3', name: '上班族', voice: 0.74, s: 0.965, head: [P + 'Business_Male_02'], body: [P + 'Business_Male_02'] },
  { id: 'a4', name: '上班族姐姐', voice: 1.12, s: 0.955, f: 1, head: [A + 'Female_Adult_11'], body: [A + 'Female_Adult_05'] },
  { id: 'a5', name: '媽媽', voice: 1.05, s: 0.95, f: 1, head: [P + 'Sports_Female_02'], body: [A + 'Female_Adult_14'] },
  { id: 'a6', name: '機車大哥', voice: 0.70, s: 0.975, head: [P + 'Police_Male_05'], body: [A + 'Male_Adult_12'], cut: 'lash', nocap: 1, hat: { k: 'helmet', dy: -1.6, uv: [0.015, 0.985], uv2: [0.985, 0.985] } },
  { id: 'a7', name: '阿嬤', voice: 0.95, s: 0.90, f: 1, old: 1, head: [A + 'Female_Adult_02'], body: [A + 'Female_Adult_02'], glasses: { r: 2.35 } },
  { id: 'a8', name: '阿公', voice: 0.62, s: 0.935, old: 1, head: [P + 'Business_Male_07'], body: [A + 'Male_Adult_05'], hat: { k: 'bucket', dy: -0.9, uv: [0.015, 0.985] } },
  { id: 'a9', name: '高中生', voice: 1.32, s: 0.935, f: 1, head: [A + 'Female_Adult_12'], body: [A + 'Female_Adult_12'] },
  { id: 'b1', name: '攝影社學長', voice: 0.88, s: 0.97, head: [A + 'Male_Adult_09'], body: [A + 'Male_Adult_09'], hat: { k: 'cap', dy: -1.3, uv: [0.015, 0.985], uv2: [0.015, 0.985] } },
  { id: 'k1', name: '小妹妹', voice: 1.60, s: 0.86, f: 1, head: [C + 'Female_Child_01'], body: [C + 'Female_Child_01'] },
  { id: 'k2', name: '小弟弟', voice: 1.50, s: 0.86, head: [C + 'Male_Child_01'], body: [C + 'Male_Child_01'] },
  // 七家店的店員
  { id: 's1', name: '傘店姐姐', voice: 1.18, s: 0.95, f: 1, head: [A + 'Female_Adult_15'], body: [A + 'Female_Adult_15'] },
  { id: 's2', name: '鐘錶師傅', voice: 0.66, s: 0.95, old: 1, head: [A + 'Male_Adult_13'], body: [A + 'Male_Adult_13'], glasses: { r: 2.3 } },
  { id: 's3', name: '點心師傅', voice: 1.08, s: 0.95, f: 1, head: [P + 'Chef_Female_01'], body: [P + 'Chef_Female_01'] },
  { id: 's4', name: '服飾店店員', voice: 1.15, s: 0.955, f: 1, head: [A + 'Female_Adult_09'], body: [A + 'Female_Adult_09'] },
  { id: 's5', name: '茶舖弟弟', voice: 0.86, s: 0.965, head: [A + 'Male_Adult_09'], body: [A + 'Male_Adult_20'], cut: 'lash', scaleHead: [0.95, 1.0, 0.98], jaw: 0.06, hair: { seed: 14, front: 44 * D, side: 8 * D, back: -22 * D, len: [6.0, 10.5], w: 2.6, curl: 0.42, turns: 0.7, grav: 0.16, mess: 0.45, sweep: -0.45, fwd: 0.65, crown: [-0.12, 0.84, -0.48], layers: [[46, { lift: 0.45, gap: 0.3, crown: 1, len: 0.9 }], [120, { lift: 0.3, gap: 0.05 }], [140, { lift: 0.55, gap: 0.5 }], [72, { lift: 0.8, gap: 1.1, top: 1, len: 1 }], [40, { lift: 0.8, gap: 0.8, front: 1, up: 0.02, len: 0.8 }]] } },
  { id: 's6', name: '書店店長', voice: 0.72, s: 0.975, head: [A + 'Male_Adult_01'], body: [A + 'Male_Adult_01'], glasses: { r: 2.3 } },
  { id: 's7', name: '主廚姐姐', voice: 1.14, s: 0.95, f: 1, head: [A + 'Female_Adult_11'], body: [P + 'Chef_Female_01'] },
];
const s = (k, f, o = {}) => ({ k, f: 'static/' + f, ...o }), w = (k, f, o = {}) => ({ k, f: 'xy/' + f, go: 1, fps: 30, ...o });
export const CLIPS = [
  s('m.idle', 'm_idle_neutral_01'), s('m.idle2', 'm_idle_neutral_03', { t1: 12 }), s('m.look', 'm_idle_look_around_01'), s('m.hair', 'm_idle_touch_hair_01'), s('f.idle', 'f_idle_neutral_01', { t1: 12 }), s('f.idle2', 'f_idle_neutral_03', { t1: 12 }),
  w('m.walk', 'm_walk_neutral'), w('f.walk', 'f_walk_neutral'), w('m.jog', 'm_run_slow_01'), w('m.run', 'm_run_neutral'), w('m.fast', 'm_run_fast_01'), w('m.stroll', 'm_walk_stroll_01'), w('f.stroll', 'f_walk_stroll_01'),
  s('m.wave', 'm_wave_01'), s('f.wave', 'f_wave_01'), s('m.clap', 'm_claphands_01'), s('f.clap', 'f_claphands_01', { t1: 7 }), s('m.cheer', 'm_cheer_01', { t1: 8 }), s('f.cheer', 'f_cheer_01', { t1: 8 }), s('m.text', 'm_cell_phone_textmessage', { t1: 11 }), s('f.text', 'f_cell_phone_textmessage', { t1: 11 }), s('m.photo', 'm_take_picture'), s('m.talk', 'm_gestic_talk_neutral_01', { t1: 12 }), s('m.talk2', 'm_gestic_talk_relaxed_01', { t1: 12 }), s('f.talk', 'f_gestic_talk_neutral_01', { t1: 12 }), s('f.talk2', 'f_gestic_talk_relaxed_01', { t1: 12 }), s('m.laugh', 'm_gestic_laugh_low'), s('m.crouch', 'm_crouch_idle'), s('m.umb', 'm_umbrella_idle_01', { t1: 8 }), s('m.drink', 'm_drink_drinking', { t1: 14 }), s('m.sit', 'm_sit_chair_idle_neutral_01', { t1: 12 }), s('m.sit2', 'm_sit_chair_idle_look_around'), s('m.think', 'm_gestic_thoughtful_01'),
];
