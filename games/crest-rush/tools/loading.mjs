// 加載畫面的照片：node tools/loading.mjs [forest,city-2…] （需要 dev server 在 5199、系統裝有 playwright）
// 每張地圖一張群像（六台真的在跑，抓拍）、兩張純風景。種子固定，重拍會是同一個畫面。
import { createRequire } from 'node:module';
import path from 'node:path';
const { chromium } = createRequire(process.env.PW ?? '/opt/')('playwright');
const root = path.resolve(import.meta.dirname, '../src/assets/load');
const PACK = 'pack=1&dist=9&up=1.5&aim=1.1&fov=44&roll=1.3';
const VIEW = 'view=fly&cars=0';
const SHOTS = {
  'forest-1': `map=forest&t=day&${PACK}&u=0.17&side=-4&seed=2`,
  'forest-2': `map=forest&t=day&${VIEW}&u=0.42&back=60&up=30&side=40&fwd=0`,
  'forest-3': `map=forest&t=day&${VIEW}&u=0.745&back=8&up=3&fwd=20&fov=60`,
  'city-1': `map=city&t=night&${PACK}&u=0.035&side=-7&seed=2&up=1.6&aim=1.2&fov=46&sky=8`,
  'city-2': `map=city&t=night&${VIEW}&u=0.5&back=10&up=4&side=0&fwd=30&sky=8`,
  'city-3': `map=city&t=night&${VIEW}&u=0.895&back=6&up=3.2&fwd=34&fov=58&sky=5`,
  'tale-1': `map=tale&t=day&${PACK}&u=0.03&side=4&seed=9`,
  'tale-2': `map=tale&t=day&${VIEW}&u=0.4&back=10&up=6&fwd=30`,
  'tale-3': `map=tale&t=day&${VIEW}&u=0.56&back=70&up=34&side=-30&fwd=30`,
  'huadong-1': `map=huadong&t=day&${PACK}&u=0.985&side=-4&seed=2`,
  'huadong-2': `map=huadong&t=day&${VIEW}&u=0.69&back=14&up=7&fwd=40`,
  'huadong-3': `map=huadong&t=day&${VIEW}&u=0.80&back=50&up=18&side=-26&fwd=40`,
  'egypt-1': `map=egypt&t=day&${PACK}&dist=10&u=0.243&side=-5&seed=5`,
  'egypt-2': `map=egypt&t=day&${VIEW}&u=0.302&back=16&up=7&fwd=20&side=-5&fov=62`,
  'egypt-3': `map=egypt&t=dusk&${VIEW}&u=0.755&back=40&up=16&side=-20&fwd=40`,
  'ruins-1': `map=ruins&t=dusk&${PACK}&u=0.04&side=-4&seed=2`,
  'ruins-2': `map=ruins&t=dusk&${VIEW}&u=0.03&back=20&up=6&side=-5&fwd=30&fov=55`,
  'ruins-3': `map=ruins&t=night&${VIEW}&u=0.56&back=20&up=6&side=-3&fwd=20&fov=55`,
  'snow-1': `map=snow&t=night&${PACK}&dist=10&u=0.985&side=-4&seed=5`,
  'snow-2': `map=snow&t=night&${VIEW}&u=0.60&back=20&up=8&side=-5&fwd=40&fov=58`,
  'snow-3': `map=snow&t=night&${VIEW}&u=0.005&back=40&up=16&side=-14&fwd=40&fov=55`,
  'sea-1': `map=sea&t=day&${PACK}&u=0.85&side=-4&seed=6&roll=1&v=17&up=2.2&fov=46`,
  'sea-2': `map=sea&t=day&${VIEW}&u=0.05&back=30&up=10&fwd=40`,
  'sea-3': `map=sea&t=day&${VIEW}&u=0.5&back=40&up=16&fwd=40`,
};
const want = process.argv[2]?.split(',') ?? ['']; // 可以只寫地圖，也可以寫某一張
const jobs = Object.keys(SHOTS).filter((k) => want.some((w) => k.startsWith(w)));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await Promise.all([0, 1, 2].map(async () => {
  for (let k; (k = jobs.shift()); ) {
    const p = await b.newPage({ viewport: { width: 1280, height: 592 } });
    await p.goto(`http://127.0.0.1:5199/tools/sculpt/land.html?w=1280&h=592&tier=2&info=0&${SHOTS[k]}`);
    await p.waitForFunction(() => window.done, null, { timeout: 80000 });
    await p.screenshot({ path: path.join(root, `${k}.jpg`), type: 'jpeg', quality: 76 });
    await p.close();
  }
}));
await b.close();
