// Shared steps for capture scripts.
import fs from 'node:fs';
import { launch } from './boot.mjs';
export async function startGame(opts) {
  const s = await launch(opts);
  const { page } = s;
  const { w = 1280, h = 720 } = opts || {};
  await page.waitForTimeout(1500);
  await page.mouse.click(w / 2, h / 2);          // dismiss the studio splash
  await page.waitForTimeout(6000);
  await page.evaluate(() => { window.__noPro = true; });
  await page.waitForSelector('button.mbtn.pri', { timeout: 120000 });
  await page.evaluate(() => document.querySelector('button.mbtn.pri').click());   // 新遊戲 (new game, prologue skipped)
  await page.waitForFunction(() => window.__game.phase !== 'menu', null, { timeout: 180000 });
  await page.waitForTimeout(4000);
  return s;
}
export const savePng = (file, dataUrl) => fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
