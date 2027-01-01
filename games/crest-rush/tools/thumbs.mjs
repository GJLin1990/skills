// 地圖卡片照片：node tools/thumbs.mjs （需要 dev server 在 5199、系統裝有 playwright）
import { createRequire } from 'node:module';
import path from 'node:path';
const { chromium } = createRequire(process.env.PW ?? '/opt/')('playwright');
const root = path.resolve(import.meta.dirname, '../src/assets');
const SHOTS = {
  forest: 'map=forest&t=night&u=0.852',
  city: 'map=city&t=night&u=0.985&sky=8',
  tale: 'map=tale&t=day&u=0.525',
  huadong: 'map=huadong&t=day&u=0.988',
  egypt: 'map=egypt&t=day&u=0.225',
  ruins: 'map=ruins&t=dusk&u=0.052',
  snow: 'map=snow&t=night&u=0.742',
  sea: 'map=sea&t=day&u=0.05',
};
const only = process.argv[2]?.split(',') ?? Object.keys(SHOTS);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await Promise.all(only.map(async (k) => {
  const p = await b.newPage({ viewport: { width: 520, height: 400 } });
  await p.goto(`http://127.0.0.1:5199/tools/sculpt/land.html?w=520&h=400&tier=2&info=0&${SHOTS[k]}`);
  await p.waitForFunction(() => window.done, null, { timeout: 40000 });
  await p.screenshot({ path: path.join(root, `map-${k}.jpg`), type: 'jpeg', quality: 80 });
}));
await b.close();
