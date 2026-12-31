// vite build 之後執行：產出可直接分享的單一 HTML，並檢查沒有漏掉外部資源
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const notices = fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.txt'), 'utf8');
const built = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
// 開源授權全文跟著檔案走，單獨分享出去也合規
const end = built.lastIndexOf('</body>');
const html = `${built.slice(0, end)}<script type="text/plain" id="third-party-notices">\n${notices}</script>\n${built.slice(end)}`;
const splash = fs.readFileSync(path.join(root, 'src/splash.html'), 'utf8').trim();
if (!html.includes(splash)) throw new Error('開場動畫區塊被改動了');
if (/<(script|link)[^>]+(src|href)="(?!data:)/.test(html.replace(splash, ''))) throw new Error('還有外部資源沒內嵌');
fs.mkdirSync(path.join(root, 'release'), { recursive: true });
fs.writeFileSync(path.join(root, 'release/ZOOM.html'), html);
console.log(`release/ZOOM.html ${(Buffer.byteLength(html) / 1048576).toFixed(2)} MB`);
