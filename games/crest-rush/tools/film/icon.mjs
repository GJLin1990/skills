// 主畫面圖示：遊戲畫面（shoot.mjs 拍的正方形照片）疊上 ZOOM 標題　node tools/film/icon.mjs <照片.jpg> <輸出.png> [標題寬 0.9] [標題上緣 0.06] [放大 1] [放大中心 y 0.5] [放大中心 x 0.5]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { LOGO } from '../../src/ui/logo.js';
const { chromium } = createRequire('/opt/')('playwright');
const [photo, out, w = '0.9', top = '0.06', zoom = '1', oy = '0.5', ox = '0.5'] = process.argv.slice(2);
const S = 1024;
const css = fs.readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf8').match(/^\.lg-.*$/gm).join('\n');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: S, height: S } });
await p.setContent(`<style>*{margin:0}body{width:${S}px;height:${S}px;overflow:hidden;position:relative;background:#0a3a4a}
img{position:absolute;inset:0;width:100%;height:100%;transform:scale(${zoom});transform-origin:${ox * 100}% ${oy * 100}%}
i{position:absolute;inset:0;background:linear-gradient(rgba(8,24,34,.2),rgba(8,24,34,.08) 34%,rgba(8,24,34,0) 50%)}
.logo{position:absolute;left:50%;top:${top * 100}%;width:${w * 100}%;transform:translateX(-50%) skewX(-8deg);overflow:visible}
${css}.lg-hub{animation:none!important}</style><img src="data:image/jpeg;base64,${fs.readFileSync(photo).toString('base64')}"><i></i>${LOGO}`);
await p.waitForTimeout(200);
await p.screenshot({ path: out });
await b.close();
