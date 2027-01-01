// 把打包好的遊戲放進工作室網站：node tools/site.mjs <cavisindiestudio.github.io 資料夾>
// 用的是 dist/web/（要玩哪張地圖才下載哪張）。只在 <head> 補上分享預覽、圖示與加到主畫面的設定。圖片放在網站的 zoom/ 裡，不會被蓋掉。
import fs from 'node:fs';
import path from 'node:path';
const site = process.argv[2];
if (!site || !fs.existsSync(path.join(site, 'xiaochibu'))) throw new Error('請給工作室網站的資料夾');
const out = path.join(site, 'zoom');
const url = 'https://cavisindiestudio.github.io/zoom/';
const text = '六隻小動物開著自己的車，從森林、花火神社、童話國、像素世界、埃及、廢墟怪獸街、極光雪國一路飆到海上。甩尾、丟香蕉皮，還能開房間，最多六個人一起比。手機和電腦打開就能玩，免費，不用註冊。';
// 圖示換過就把 ?2 加一，手機才會抓新的
const head = `
<meta name="description" content="${text}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Cavis Indie Studio">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="ZOOM">
<meta property="og:description" content="${text}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${url}thumb.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1600">
<meta property="og:image:height" content="840">
<meta property="og:image:alt" content="狗狗、麻雀、天竺鼠、大象、黑熊和貓咪，開著各自的車在童話國迎面衝過來">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png?2">
<link rel="apple-touch-icon" sizes="180x180" href="icon-180.png?2">
<link rel="manifest" href="manifest.webmanifest">
<meta name="apple-mobile-web-app-title" content="ZOOM">`;
const web = path.resolve(import.meta.dirname, '../dist/web');
const html = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
const mark = '<title>ZOOM</title>';
if (html.split(mark).length !== 2) throw new Error('找不到標題的位置');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html.replace(mark, () => mark + head));
// 各張地圖的檔案。檔名帶內容的指紋，沒改的不會重複上傳；上一版用到的多留一版，正開著舊頁面的人才不會突然下載不到
const maps = path.join(out, 'maps');
const list = path.join(maps, 'files.json');
fs.mkdirSync(maps, { recursive: true });
const now = fs.readdirSync(path.join(web, 'maps'));
const last = fs.existsSync(list) ? JSON.parse(fs.readFileSync(list, 'utf8')) : [];
for (const f of fs.readdirSync(maps)) if (f !== 'files.json' && !now.includes(f) && !last.includes(f)) fs.rmSync(path.join(maps, f));
for (const f of now) fs.copyFileSync(path.join(web, 'maps', f), path.join(maps, f));
fs.writeFileSync(list, `${JSON.stringify(now, null, 1)}\n`);
fs.copyFileSync(path.resolve(import.meta.dirname, '../THIRD_PARTY_NOTICES.txt'), path.join(out, 'THIRD_PARTY_NOTICES.txt'));
fs.writeFileSync(
  path.join(out, 'manifest.webmanifest'),
  `${JSON.stringify(
    {
      name: 'ZOOM', short_name: 'ZOOM', description: '六隻小動物的賽車遊戲。', lang: 'zh-Hant', start_url: './', scope: './', display: 'fullscreen', orientation: 'landscape', background_color: '#0a0e12', theme_color: '#0a0e12',
      icons: [
        { src: 'icon-192.png?2', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png?2', sizes: '512x512', type: 'image/png' },
        { src: 'icon-mask.png?2', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  )}\n`,
);
for (const f of ['thumb.jpg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-mask.png']) if (!fs.existsSync(path.join(out, f))) console.warn('還缺', f);
console.log('放好了', out);
