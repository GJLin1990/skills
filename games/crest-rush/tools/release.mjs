// vite build 之後執行，產出兩種版本：
// release/ZOOM.html：全部包在一個檔案，可以直接分享；dist/web/：網站版，每張地圖的模型、歌、照片分開放，要玩才下載（tools/site.mjs 會搬到網站）
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const notices = fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.txt'), 'utf8');
const splash = fs.readFileSync(path.join(root, 'src/splash.html'), 'utf8').trim();
const MB = (n) => `${(n / 1048576).toFixed(2)} MB`;
const pack = (from, to) => {
  const built = fs.readFileSync(path.join(root, from), 'utf8');
  // 開源授權全文跟著檔案走，單獨分享出去也合規
  const end = built.lastIndexOf('</body>');
  const html = `${built.slice(0, end)}<script type="text/plain" id="third-party-notices">\n${notices}</script>\n${built.slice(end)}`;
  if (!html.includes(splash)) throw new Error('開場動畫區塊被改動了');
  if (/<(script|link)[^>]+(src|href)="(?!data:)/.test(html.replace(splash, ''))) throw new Error('還有外部資源沒內嵌');
  fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
  fs.writeFileSync(path.join(root, to), html);
  console.log(to, MB(Buffer.byteLength(html)));
  return html;
};
const one = pack('dist/one/index.html', 'release/ZOOM.html');
if (/maps\/[\w-]+\.(bin|mp3|jpg)/.test(one)) throw new Error('單一檔案版還有檔案沒包進去');
const web = pack('dist/web/index.html', 'dist/web/index.html');
const files = fs.readdirSync(path.join(root, 'dist/web/maps'));
for (const f of files) if (!web.includes(`maps/${f}`)) throw new Error(`網站版沒有用到 ${f}`);
console.log(`dist/web/maps ${files.length} 個檔案，共 ${MB(files.reduce((n, f) => n + fs.statSync(path.join(root, 'dist/web/maps', f)).size, 0))}`);
