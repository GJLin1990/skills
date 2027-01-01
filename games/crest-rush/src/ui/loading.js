// 進入地圖的加載畫面：那張地圖的遊戲畫面當背景，配幾句正在佈置什麼的悄悄話。
// 佈置的時候主執行緒會卡住，所以照片的推近和換句子都交給 CSS 動畫（只動 transform 與 opacity），畫面才不會停住。
import { bytes, picsOf } from '../packs.js';
import { THUMBS } from './thumbs.js';

const SAY = {
  forest: ['噓～正在把螢火蟲一隻一隻點亮⋯', '嘿咻嘿咻～千年樹洞大掃除中⋯', '請大樹爺爺往旁邊站一點點⋯', '正在數螺旋坡有幾圈⋯數到頭暈了⋯', '蘑菇剛冒出來，先幫它們排排站⋯'],
  city: ['紅燈籠一顆一顆掛上去⋯', '鯛魚燒正在翻面，再等一下下⋯', '刨冰淋上草莓醬⋯滋～好冰！', '金魚游進隧道裡了⋯', '煙火師傅說：三、二、一⋯', '櫻花瓣飄到引擎蓋上了⋯'],
  tale: ['正在幫彩虹塗上第七個顏色⋯', '啵！花苞彈簧測試中⋯', '薑餅屋剛出爐，先不要偷吃⋯', '棉花糖雲太蓬了，正在壓一壓⋯', '城堡的愛心擦得亮晶晶⋯'],
  huadong: ['早安～太陽正在從太平洋爬上來⋯', '把路邊的花一朵一朵串成花環⋯', '熱氣球呼～呼～正在充氣⋯', '請太魯閣的溪水再藍一點點⋯', '釋迦熟了沒？小心不要壓到喔⋯'],
  egypt: ['嘿咻～金字塔還差最後一塊石頭⋯', '幫貓咪獅身像順一順鬍子⋯', '天花板的星星一顆一顆貼上去⋯', '駱駝在排隊，請不要插隊⋯', '把沙子從鞋子裡倒出來⋯好多喔⋯'],
  ruins: ['噓⋯先不要開燈，牠會看到⋯', '正在數窗戶裡有幾雙眼睛⋯又多了一雙⋯', '幫喪屍把手手接回去⋯咦，少一隻⋯', '鞦韆自己在動⋯是風，一定是風⋯', '怪獸正在刷牙，牙齒有點多⋯'],
  snow: ['正在幫雪怪織圍巾⋯脖子好粗喔⋯', '把極光一條一條晾在天空上⋯', '湖面擦得亮晶晶⋯哎呀！滑倒了⋯', '請海豹往旁邊滾一圈⋯再一圈⋯', '雪人的紅蘿蔔鼻子⋯是誰咬了一口？'],
  sea: ['呼呼呼～游泳圈正在灌氣⋯', '正在跟海浪商量，今天可以高一點嗎⋯', '漩渦轉太快了，請它慢慢來⋯', '燈塔換燈泡中，小心刺眼⋯', '防曬擦了嗎？耳朵後面也要喔⋯'],
};
const HOLD = 2.1; // 至少停幾秒，讓人看得完一句話

export class Loading {
  constructor(el) {
    this.el = el;
    this.img = el.querySelector('img');
    this.name = el.querySelector('b');
    this.says = el.querySelector('p');
    this.bar = el.querySelector('i');
    this.bag = {};
    this.skip = null;
    el.addEventListener('pointerdown', () => this.skip?.());
  }

  /** 輪流出現，全部看過一輪才會重複 */
  #next(key, list) {
    const b = this.bag[key];
    if (!b?.length) {
      const l = [...list].sort(() => Math.random() - 0.5);
      if (l.length > 1 && l[0] === this.bag[`${key}.last`]) l.push(l.shift());
      this.bag[key] = l;
    }
    return (this.bag[`${key}.last`] = this.bag[key].shift());
  }

  async open(map) {
    const says = [0, 1, 2].map(() => this.#next(map.id, SAY[map.id]));
    const pic = this.#next(`${map.id}.pic`, picsOf(map.id));
    this.bar.hidden = true;
    this.img.removeAttribute('src');
    const shot = !pic ? Promise.reject() : pic.startsWith('data:') ? Promise.resolve(pic) : bytes(pic).then((u) => (this.blob && URL.revokeObjectURL(this.blob), (this.blob = URL.createObjectURL(new Blob([u], { type: 'image/jpeg' })))));
    const ready = shot.then((u) => ((this.img.src = u), this.img.decode?.())).catch(() => {}); // 照片沒下載到也照樣進得去
    // 照片和字型都先備好，蓋上來的第一眼就是完整的
    const soon = Promise.race([ready, new Promise((r) => setTimeout(r, 500))]).then(() => this.img.hasAttribute('src') || (this.img.src = THUMBS[map.id])); // 網路慢的話先放卡片那張小的，點下去馬上有反應
    await Promise.allSettled([soon, document.fonts?.load('500 20px "CR Body"', says.join('')), document.fonts?.load('900 60px "CR Display"', map.name)]);
    this.name.textContent = map.name;
    this.says.replaceChildren(...says.map((textContent) => Object.assign(document.createElement('span'), { textContent })));
    this.el.classList.remove('out');
    this.el.hidden = false;
    this.t0 = performance.now();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r)))); // 先畫出來，再開始佈置
  }

  /** 網站版要先下載這張地圖：0～1 */
  progress(k) {
    this.bar.hidden = false;
    this.bar.firstElementChild.style.transform = `scaleX(${k})`;
  }

  /** 佈置好了：還沒看完一句話就再等一下，點一下可以直接進去 */
  async wait() {
    const left = HOLD * 1000 - (performance.now() - this.t0);
    if (left > 0) await new Promise((r) => { this.skip = r; setTimeout(r, left); });
    this.skip = null;
  }

  close() {
    const { el } = this;
    el.classList.add('out');
    clearTimeout(this.bye);
    this.bye = setTimeout(() => (el.hidden = true), 380);
  }
}
