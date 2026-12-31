import R from '@dimforge/rapier3d-compat';
import './ui/fonts.css';
import './ui/style.css';
import { layout } from './ui/frame.js';
import { Game } from './game.js';
import { GameAudio } from './audio/audio.js';

const splash = () => window.CavisSplash;

async function boot() {
  layout(document.getElementById('app'));
  await R.init();
  const game = new Game(R, document.getElementById('gl'), document.getElementById('ui'));
  try {
    game.audio = new GameAudio();
    game.applyOpts();
  } catch (e) {
    console.warn('這個瀏覽器沒有 Web Audio，改為無聲模式', e);
  }
  const tune = game.audio?.prepare(game.sim.map.id);
  const css = getComputedStyle(document.documentElement);
  const f = css.getPropertyValue('--disp');
  await Promise.race([Promise.allSettled(['900 40px "CR Display"', '500 40px "CR Body"', 'italic 800 40px "CR Num"', 'italic 700 40px "CR Num"', '600 40px "CR Num"'].map((s) => document.fonts.load(s, `${document.getElementById('ui').textContent}柴犬麻雀天竺鼠大象黑熊貓咪狗寶第一二分段方向反了衝刺0`))), new Promise((r) => setTimeout(r, 2500))]);
  game.setFont(f, `italic 800 100px ${css.getPropertyValue('--num')}`);
  game.toTitle(true);
  // 暖機：先把著色器編譯完、每種材質都畫過，再交給開場動畫
  for (let i = 0; i < 4; i++) game.frame(1 / 60);

  await tune;

  let last = 0;
  let live = false;
  const loop = (now) => {
    if (!live) return;
    const dt = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    game.frame(dt);
    requestAnimationFrame(loop);
  };
  const go = () => {
    live = true;
    last = 0;
    game.screens.title.classList.add('enter');
    requestAnimationFrame(loop);
  };
  if (new URLSearchParams(location.search).has('qa')) {
    window.__game = game;
    game.stopLoop = () => (live = false);
    game.startLoop = () => !live && ((live = true), (last = 0), requestAnimationFrame(loop));
  }
  if (splash()) await splash().play();
  go();
  window.__ready = true;
}

boot().catch((e) => {
  console.error(e);
  splash()?.kill();
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;padding:24px;background:#f8f1e0;color:#16252c;font:18px/1.7 system-ui;text-align:center;z-index:9';
  d.textContent = '這台裝置沒辦法啟動 3D 畫面。請更新瀏覽器，或換一台支援 WebGL 2 的裝置再試一次。';
  document.body.append(d);
});
