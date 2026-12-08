// Shared boot for capture scripts: serve cap/, open the game copy headless (software WebGL), wait for the instance.
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
export async function launch({ w = 1280, h = 720, dsf = 1 } = {}) {
  const server = await serve(0);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', ...(process.env.CAP_ARGS ? process.env.CAP_ARGS.split(' ') : [])] });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text().slice(0, 300)); });
  // the game asks Google Fonts for Huninn + Fraunces; serve the same two families from local copies
  const base = `http://127.0.0.1:${server.address().port}`;
  const css = `@font-face{font-family:'Huninn';font-style:normal;font-weight:400;font-display:block;src:url(${base}/fonts/Huninn-Regular.ttf) format('truetype');}
@font-face{font-family:'Fraunces';font-style:normal;font-weight:100 900;font-display:block;src:url(${base}/fonts/Fraunces-VF.ttf) format('truetype');}`;
  await page.route(/fonts\.googleapis\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', headers: { 'access-control-allow-origin': '*' }, body: css }));
  await page.route(/fonts\.gstatic\.com/, (r) => r.abort());
  await page.goto(`${base}/${process.env.GAME || "game.html"}`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180000 });
  const close = async () => { await browser.close(); server.close(); };
  // fast screenshots straight from the compositor (Playwright's own screenshot waits on fonts and extra frames)
  const cdp = await page.context().newCDPSession(page);
  const snap = async (file, quality = 90) => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: false });
    const buf = Buffer.from(data, 'base64');
    if (file) (await import('node:fs')).writeFileSync(file, buf);
    return buf;
  };
  return { page, browser, server, close, cdp, snap };
}
