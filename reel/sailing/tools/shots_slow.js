// The slow cut (84 BPM): the same shots, held longer so the camera drifts instead of pushes.
const all = [...require('./shots_final.js'), ...require('./shots_fix.js'), ...require('./shots_voy2.js')];
const A = 226, B = 192;
const out = [];
for (const s of all) {
  let n = null;
  if (/^c\d+a_/.test(s.id) && !['c9a_cloud', 'c6a_pier'].includes(s.id)) n = A;
  else if (/^c\d+b_/.test(s.id)) n = B;
  else if (s.id === 'v3_island') n = A;
  else if (s.id === 'v4_top') n = B;
  if (n) out.push(Object.assign({}, s, { frames: n }));
}
module.exports = out;
