// 比賽途中的動物台詞：誰、在什麼情況、說哪一句。跟畫面無關，可以在 Node 裡快轉測試（tools/chat.mjs）。
// 節奏：一圈大約六、七句。中招、超車會搶先講，沒事的時候才閒聊。

/** 每圈幾句；計時賽只有自己一個，少講一點 */
export const PER_LAP = 6.6;
const SOLO_LAP = 3.6;

// 誰都能說的
const ALL = {
  behind: ['開這麼快是有人跟你搶飼料嗎？', '等等我啦！又沒有人在追你！', '前面的，你家瓦斯沒關喔？', '你的車尾燈閃到我眼睛了啦！', '你是不是偷吃了兩份早餐？', '開慢一點，風景都沒看到耶。'],
  hit: ['啊啊啊啊啊！你給我站住！', '誰丟的！給我出來面對！', '很痛耶！我要去跟老師說！', '你完蛋了，我記住你了！', '嗚哇哇哇！我的車車！'],
  pass: ['欸嘿～看得到我的車尾燈嗎？', '借過借過～不用送了！', '先走一步，終點見～', '咻～剛剛是不是有風吹過？'],
  passed: ['欸欸欸！不可以插隊！', '等一下！我剛剛在看風景啦！', '哼，是我讓你的。', '可惡，你給我回來！'],
  got: ['哎呀，手滑了一下～', '嘿嘿，中獎囉！', '不要生氣嘛，送你的禮物～'],
  bump: ['欸！開車要看路啦！', '撞我幹嘛！想交朋友喔？', '我的烤漆！昨天才打蠟耶！'],
  block: ['嘿嘿，打不到～', '就這樣？再來啊！', '早就猜到你會來這招！'],
  jump: ['哇啊啊啊～飛起來了！', '我還沒準備好啦啊啊啊！', '耶呼～！再高一點！'],
  fall: ['我沒事，我只是下車看一下。', '剛剛那個不算！重來！'],
  last: ['最後一圈了，都給我讓開！', '最後一圈，我要認真了喔！'],
  lead: ['第一名的風景真好～', '後面好安靜，都睡著了嗎？', '要不要我停下來等你們？', '前面沒有人，路都是我的！', '我是不是開太快了？'],
  tail: ['我不是最後，我是壓軸。', '慢慢開，安全第一嘛…', '你們先跑，我等等就到。'],
};

// 各自的口頭禪
const OWN = {
  shiba: {
    behind: ['前面的，你掉了一塊肉肉喔！', '再不讓路，漢堡就不分你了！'],
    hit: ['嗷嗚！我的漢堡飛出去了啦！', '汪！敢動我的肉肉！'],
    pass: ['聞到漢堡香了沒？掰掰～', '搖尾巴給你看，追不到吧！'],
    passed: ['汪汪汪！那是我的位子！'],
    got: ['汪哈哈！這是外送，不用簽收！'],
    bump: ['漢堡被你撞扁了啦！'],
    jump: ['漢堡抓緊！要飛囉！'],
    lead: ['漢堡肉肉號，準時送達！'],
    solo: ['這個彎，昨天的我開得比較慢。', '漢堡要趁熱，再快一點！', '沒有人追，我自己追自己。'],
  },
  sparrow: {
    behind: ['啾！開那麼快是趕著孵蛋嗎？', '前面的，車頂借我停一下好嗎？'],
    hit: ['啾啾啾！我的羽毛亂掉了！', '欺負小鳥會長不高喔！'],
    pass: ['啾～翅膀都還沒拍呢！', '小小一隻，咻一下就過去了～'],
    passed: ['啾？！你踩到我的影子了！'],
    got: ['啾嘿～天上掉下來的禮物！'],
    bump: ['輕一點！我骨頭很細的！'],
    jump: ['這個我熟，飛就對了～啾！'],
    lead: ['飛第一的，才吃得到蟲～啾！'],
    solo: ['風向剛好，再快一點點～', '啾，這裡可以開得更漂亮。', '哼著歌，就不會緊張了。'],
  },
  cavy: {
    behind: ['噗咿！前面是胡蘿蔔特價嗎？', '你開慢一點，我腿短啦！'],
    hit: ['噗咿咿咿！胡蘿蔔斷掉了啦！', '我才一口大，你也打得下手！'],
    pass: ['噗咿～短腿也追得過你！', '胡蘿蔔火箭，通過！'],
    passed: ['噗？我才低頭啃一口而已耶！'],
    got: ['噗咿咿～請你吃點心！'],
    bump: ['不要擠！我會變成鼠餅！'],
    jump: ['噗咿～肚子飄起來了！'],
    lead: ['第一名可以吃三根胡蘿蔔嗎？'],
    solo: ['噗咿，肚子開始餓了。', '這一圈跑完就開飯！', '輪子轉，腮幫子也轉。'],
  },
  elephant: {
    behind: ['前面的，再不讓我要噴水囉！', '跑那麼快，要去搶泡澡水嗎？'],
    hit: ['叭～！我的洗澡水全灑了！', '大象會記仇的，記一輩子！'],
    pass: ['本象通過，小心地震～', '大隻的也可以很快喔！'],
    passed: ['喂！欺負我轉彎慢是不是！'],
    got: ['叭～幫你沖個澡！'],
    bump: ['撞大象？你的車還好嗎？'],
    jump: ['底下的快閃開！大象來了！'],
    lead: ['鼻子長的，果然先到。'],
    solo: ['水不要灑出來，慢慢轉…', '叭～前面都沒有車，真寬敞。', '這個速度，泡泡都追不上我。'],
  },
  bear: {
    behind: ['吼，前面的，蜂蜜留下來！', '你跑那麼快，我追到更餓耶。'],
    hit: ['吼～！害我從冬眠醒來了！', '我數到三，你最好跑快一點。'],
    pass: ['熊來了，請靠邊～', '慢慢來，我先去吃蜂蜜。'],
    passed: ['嗯？剛剛什麼東西過去了？'],
    got: ['吼哈哈，這叫熊抱！'],
    bump: ['別撞，蜂蜜會倒出來啦！'],
    jump: ['吼～熊在天上飛！'],
    lead: ['到終點再叫我起床。'],
    solo: ['開完這圈就去睡覺。', '蜂蜜聞起來更近了。', '吼，這個彎不錯。'],
  },
  cat: {
    behind: ['前面的，你晃得我好想抓。', '跑那麼快，是有罐頭開了嗎？'],
    hit: ['喵嗚！毛都炸開了啦！', '今晚我要去抓你家沙發！'],
    pass: ['喵～連看你一眼都懶。', '貓走路沒聲音，超車也是～'],
    passed: ['喵？我只是在舔毛而已。'],
    got: ['喵呵，推下去的感覺真好～'],
    bump: ['別碰我，毛會亂！'],
    jump: ['喵～反正我會四腳著地。'],
    lead: ['第一名的位子，剛好曬太陽。'],
    solo: ['沒人在看？那我開帥一點。', '喵，這個彎閉著眼也會過。', '開完要睡十六個小時。'],
  },
};

// 被不同的道具打到，抱怨的內容也不一樣
const BY = {
  banana: ['誰亂丟香蕉皮！叫你家長來！', '滑滑滑滑滑倒啦～！'],
  bubble: ['放我下來！我不好吃啦！', '媽媽！我被外星人抓走了！'],
  cloud: ['好…好冷…哈、哈啾！', '誰把我堆成雪人的啦！'],
  flip: ['左邊是右邊，右邊是哪邊啊？！', '天啊，世界反過來了！'],
  magnet: ['不要吸我！我沒有要跟你走！', '誰黏在我後面！放手啦！'],
  giant: ['飯糰？！飯糰怎麼會撞人啊！', '那個飯糰也太大顆了吧！'],
};

// 開到有名的地方。鍵是地標的名字（maps.js 的 marks）
const SPOT = {
  '巨木螺旋坡': ['轉圈圈～轉圈圈～好像溜滑梯！', '還有幾圈啊？我頭好暈～', '衝啊啊啊啊啊～～！'],
  '千年樹洞': ['樹洞洞～有人在家嗎？', '洞好黑，誰幫我牽一下手…'],
  '地底螢光洞': ['蘑菇會發光耶！可以吃嗎？'],
  '螢火蟲谷': ['噓～不要吵醒螢火蟲。'],
  '夏祭參道': ['鯛魚燒！先幫我留一個！', '聞到章魚燒了…肚子咕嚕咕嚕～', '刨冰好大一碗，我可以整個泡進去！'],
  '鯉魚旗朱橋': ['魚魚飛在天上耶！', '櫻花瓣掉進我的嘴巴裡了。'],
  '金魚隧道': ['金魚在牆壁上游泳耶！', '哇～我們是不是在水裡面？', '金魚金魚，來比賽！'],
  '花火高台': ['煙火！！你看你看你看！', '砰～！嚇我一跳，再來一個！'],
  '千本鳥居': ['一個、兩個、三個…數不完啦！', '紅紅的門，一直開一直有～'],
  '太鼓廣場': ['咚、咚、咚！我的心臟也在跳！', '大家都在跟我們揮手耶！'],
  '花火展望台': ['前面的路…是不是沒有了？', '煙火好近！我要摸到了！'],
  '祕密水道': ['水好清喔，看得到底下耶！', '哈囉～～！咦，水道在學我講話！'],
  '風鈴老街': ['叮鈴～叮鈴～好涼喔。', '風鈴在唱歌，噓～'],
  '薑餅村': ['房子是餅乾耶！咬一口就好！'],
  '彩虹雲霄飛車': ['彩虹是什麼味道？我舔一下！', '不要往下看，不要往下看…'],
  '花苞彈簧': ['前面那朵花在動耶？', '花花要開了！抓緊～～！'],
  '花環部落': ['花環好香喔～我可以戴一個嗎？', '這裡的人都會跟我們揮手耶！'],
  '金黃稻浪': ['稻子在跟我們點頭耶～', '聞到飯香了…肚子餓了。', '噓～牛牛在田邊睡覺。'],
  '綠色隧道': ['好涼喔～大樹幫我們撐傘。'],
  '金針花山': ['整座山都是橘色的花花！', '還要再轉幾個彎啊～～？', '慢一點慢一點，花花會被吹走！'],
  '熱氣球高台': ['熱氣球！我也想坐！', '前面的路…是不是又不見了？'],
  '太魯閣峽谷': ['哇～石頭怎麼這麼漂亮！', '山山好高，我的脖子好痠喔。', '喂～～！咦，山在學我講話！'],
  '八拱跨海橋': ['一拱、兩拱、三拱…我數到哪了？'],
  '海上溫泉': ['咕嚕咕嚕…地板在冒泡泡耶？', '溫泉要噴了！抓緊～～！'],
  '回家的路': ['快到家了！有人煮好飯在等嗎？'],
  '彩虹市集': ['好多顏色的房子！我想住藍色那間！', '那個玻璃燈好漂亮喔，可以買嗎？'],
  '棕櫚綠洲': ['有水有水！我要先喝一口！', '那隻鱷魚…是在笑嗎？'],
  '貓咪獅身像': ['哇～好大的貓貓！', '牠剛剛是不是眨眼睛了？'],
  '大金字塔': ['我們要開進去喔？真的假的！', '打擾了～有人在家嗎～？', '石頭好大塊，誰搬的呀？', '木乃伊！好大隻的木乃伊！'],
  '寶藏廳': ['天花板都是星星耶！', '牆壁上畫的…是不是我？', '只看不拿，只看不拿…', '木乃伊先生，你的繃帶鬆掉了啦～'],
  '金沙丘': ['沙子跑進我的耳朵了啦！', '好像在坐雲霄飛車～！', '軟軟的，好像黃豆粉喔。', '沙子裡有木乃伊～～！'],
  '白沙漠': ['石頭長得好像香菇！', '那是冰淇淋嗎？不能舔嗎？'],
  '尼羅河': ['要飛過去囉！抓緊～～！', '船船～讓一下～我要飛過去！'],
  '紙莎草神殿': ['柱子好高，頭要斷掉了…', '噓～講話會有回音，音…音…'],
  '廢墟大街': ['這裡…以前有人住嗎？', '窗戶裡剛剛是不是有人？', '地上寫快跑耶…誰寫的？'],
  '藤蔓天橋': ['藤蔓剛剛是不是動了一下？', '誰摸我的耳朵？！…喔，是葉子。'],
  '生鏽的鐵軌': ['最後一班車是什麼時候開走的？', '月台上有人在等車…等好久了。'],
  '斷掉的鐵軌': ['前面的鐵軌不見了啦！', '不要停不要停，飛過去～～！'],
  '歪歪大樓': ['它不會剛好現在倒下來吧？', '大樓在看我…我感覺得到。'],
  '怪獸大道': ['咚…咚…是我的心跳嗎？', '地板在抖…拜託跟我說是地震。'],
  '沒有人的公園': ['鞦韆自己在動耶…是、是風吧？', '誰在玩旋轉盤？…不要回答我。'],
  '迷路巷弄': ['這條路剛剛是不是走過了？', '後面有腳步聲…可是大家都在前面呀。'],
  '停住的鐘樓': ['時鐘停住了…停在牠出來的時間。', '噓～剛剛是誰在敲鐘？'],
  '雪人小鎮': ['雪人剛剛是不是跟我揮手？', '好香喔～有人在煮熱可可！'],
  '纜車山坡': ['纜車裡有人在睡覺耶。', '坐纜車上去比較快吧？'],
  '極光觀景台': ['天空在跳舞耶～～！', '那是誰把彩帶掛上去的呀？', '玻璃屋裡可以躺著看極光喔！'],
  '雪橇滑道': ['要溜下去囉～～抓緊！', '屁屁要結冰了啦～～！'],
  '滑雪跳台': ['我是滑雪選手～～！', '飛起來了飛起來了～～！'],
  '結冰的湖': ['地板好滑！我的車在跳舞～', '海豹在看我們比賽耶！', '慢慢轉…慢慢轉…哇啊啊～'],
  '水晶冰洞': ['好藍喔～好像在冰棒裡面！', '我舔一下…舌頭黏住了啦！', '冰冰亮亮的，好漂亮…'],
  '雪怪谷': ['雪怪！他在跟我們揮手耶！', '他的圍巾是誰織的呀？', '雪怪先生～你好大隻喔！'],
  '雪帽森林': ['樹都戴著雪帽子耶。', '噓～貓頭鷹在看我們。'],
  '故事書跳台': ['從前從前，有人飛出去了～！'],
};
// 高架開到一半沒路了，整台車往下掉
const PLUNGE = ['路呢？！路怎麼不見了啊啊啊～～', '啊啊啊啊啊～～～～！', '誰把馬路挖掉的啦啊啊啊～！', '等等等等我還沒準備好～～！', '我的肚子飛起來了啊啊啊～！'];
// 被花苞彈上天、沒飛好摔車
const BUD = ['我會飛了耶～～～！', '好高好高！我看到城堡了！', '花花把我丟出去啦～～！', '降落傘呢？！沒有降落傘嗎？！'];
// 被海上溫泉沖上天
const SPA = ['哇～！屁屁好燙好燙！', '我會飛了耶～～～！', '好高！我看到太平洋了！', '是誰把溫泉開到最大的啦～～！'];
const TUMBLE = ['哎喲喂呀～！我的屁屁！', '天旋地轉…剛剛那圈可以重來嗎？', '沒事沒事，我故意的！', '誰把地板移走了啦！'];
// 魔王的火球把車炸飛；撞到放下來的閘門
const FIRE = ['燙燙燙燙燙～～！', '我飛起來啦～～！', '魔王打輸就丟火球，好幼稚！', '我的屁屁有沒有焦掉？！', '嗚哇！天花板好近！'];
const GATE = ['叩叩叩，有人在家嗎？', '好痛…這個門不會自動開喔？', '門門，讓我過一下嘛～', '原來要看箭頭啊…'];
// 被漩渦捲進去、甩出來方向整個反了
const WHIRL = ['咕嚕咕嚕咕嚕～～～！', '我不是衣服，不要洗我啦！', '轉轉轉…我要吐了～～', '誰把浴缸的塞子拔掉了！'];
const WASHED = ['咦？終點怎麼在後面？', '大家怎麼都朝我開過來？！', '頭好暈…前面是哪一邊？'];
// 廢墟的大怪物：衝出來、自己絆倒；喪屍伸手抓
const MONSTER = {
  roar: ['牠在後面！！不要回頭！', '啊啊啊我不好吃啦～～！', '快跑快跑快跑～～！', '牠的牙齒比我整隻還大！', '影子！影子蓋過來了～！'],
  fall: ['噗…牠自己跌倒了耶。', '呼～活下來了。', '牠好像…跌得很痛？', '大怪獸，鞋帶要綁好喔。'],
  grab: ['手手不要伸過來！', '不用跟我握手，謝謝～！', '牠剛剛摸到我的車了啦！'],
};
const one = (a) => a[Math.floor(Math.random() * a.length)];

export class Chatter {
  /** say(ski, text)：要說話的時候呼叫 */
  constructor(say) {
    this.say = say;
    this.used = new Map(); // 說過幾次。跨場保留，連玩好幾場也不會一直聽到同一句
  }

  reset(sim, trial = false) {
    this.sim = sim;
    this.trial = trial;
    this.tok = 0.55; // 起跑幾秒後就有第一句
    this.quiet = 0;
    this.pend = null;
    this.side = new Map();
    this.who = null;
    this.at = null;
    this.spotLap = new Map();
    // 地圖大小不同，一圈的時間也不同
    this.lap = sim.track.length / 32;
    this.spots = (sim.map.marks ?? []).filter((m) => SPOT[m.name]).map((m) => [m.at * sim.track.length, m.name]);
  }

  /** 想講話：先排隊，急的（pr 大）蓋過不急的 */
  want(ski, kind, pr, lines = null) {
    if (!ski || ski.finished || (this.pend && this.pend.pr >= pr)) return;
    this.pend = { ski, kind, pr, lines, t: 0 };
  }

  /** 怪物追上來（roar）、絆倒（fall）、喪屍伸手（grab）：你或旁邊的動物會叫 */
  monster(what) {
    const { sim } = this;
    if (!sim?.player || sim.player.finished) return;
    const by = sim.cars.filter((o) => !o.finished && this.#near(o, 30));
    this.want(one(by), what, { roar: 4.6, fall: 4.1, grab: 2.5 }[what], MONSTER[what]);
  }

  #near(s, r) {
    const p = this.sim.player;
    return s === p || (s.p.x - p.p.x) ** 2 + (s.p.z - p.p.z) ** 2 < r * r;
  }

  event(e) {
    const { sim } = this;
    if (!sim) return;
    const me = sim.player;
    const s = e.ski;
    if (e.type === 'struck') {
      const mine = s === me || e.by === me;
      if (!mine && !this.#near(s, 60)) return;
      // 打到你的那隻，偶爾會得意一下
      if (s === me && e.by && e.by !== me && Math.random() < 0.35) this.want(e.by, 'got', 5);
      else this.want(s, 'hit', mine ? 5 : 3, BY[e.kind]);
    } else if (e.type === 'block') {
      if (s === me || e.by === me) this.want(s, 'block', 4);
    } else if (e.type === 'hit' && e.other === 'gate' && sim.castle) {
      if (e.power > 0.3 && this.#near(s, 30)) this.want(s, 'bump', s === me ? 3.5 : 2, GATE);
    } else if (e.type === 'hit') {
      if (e.other === 'ski' && e.power > 0.25 && (s === me || e.otherSki === me)) this.want(s === me ? e.otherSki : s, 'bump', 2);
    } else if (e.type === 'land') {
      if (e.air > 0.85 && this.#near(s, 30) && Math.random() < 0.3) this.want(s, 'jump', 1.5);
    } else if (e.type === 'plunge') {
      if (this.#near(s, 34) && (s === me || Math.random() < 0.4)) this.want(s, 'plunge', s === me ? 4.5 : 4.2, PLUNGE);
    } else if (e.type === 'bud') {
      if (this.#near(s, 34) && Math.random() < (s === me ? 0.7 : 0.35)) this.want(s, 'bud', 3.5, sim.map.id === 'huadong' ? SPA : BUD);
    } else if (e.type === 'tumble') {
      if (this.#near(s, 40)) this.want(s, 'tumble', 4.4, e.why === 'fire' ? FIRE : TUMBLE);
    } else if (e.type === 'whirl') {
      if (this.#near(s, 40)) this.want(s, 'whirl', 4.3, Math.random() < 0.6 ? WHIRL : WASHED);
    } else if (e.type === 'respawn') {
      if (this.#near(s, 40)) this.want(s, 'fall', 2);
    } else if (e.type === 'lap') {
      if (s === me) this.lap = e.time;
      if (e.lap === sim.laps - 1 && this.#near(s, 40)) this.want(s, this.trial ? 'solo' : 'last', 2);
    }
  }

  /** 沒有事件的時候，看現場的狀況找話聊 */
  #idle() {
    const { sim, trial } = this;
    const me = sim.player;
    if (trial) return this.want(me, 'solo', 1);
    const l = sim.cars.filter((s) => !s.finished).sort((a, b) => b.dist - a.dist);
    const i = l.indexOf(me);
    if (i < 0) return;
    const gap = (a, b) => l[a] && l[b] && l[a].dist - l[b].dist < 42;
    const pick = [];
    if (gap(i, i + 1)) pick.push([l[i + 1], 'behind'], [l[i + 1], 'behind'], [l[i + 1], 'behind']); // 後面那隻抱怨你
    if (gap(i - 1, i)) pick.push([me, 'behind'], [me, 'behind']); // 換你抱怨前面的
    if (gap(i - 2, i - 1)) pick.push([l[i - 1], 'behind']); // 前面兩隻自己在吵
    if (gap(i + 1, i + 2)) pick.push([l[i + 2], 'behind']);
    if (i === 0) pick.push([me, 'lead']);
    if (i === l.length - 1 && i) pick.push([me, 'tail'], [l[0], 'lead']);
    if (!pick.length) pick.push([l[0], 'lead'], [l.at(-1), 'tail'], [me, i < l.length / 2 ? 'lead' : 'tail']);
    // 盡量不要同一隻連著講
    const other = pick.filter(([s]) => s !== this.who);
    const [s, kind] = one(other.length ? other : pick);
    this.want(s, kind, 1);
  }

  /** 誰追過了誰（只看跟你有關的） */
  #passes() {
    const me = this.sim.player;
    for (const o of this.sim.cars) {
      if (o === me || o.finished) continue;
      const d = o.dist - me.dist;
      const was = this.side.get(o);
      const now = d > 2.5 ? 1 : d < -2.5 ? -1 : was;
      if (now === was) continue;
      this.side.set(o, now);
      if (was === undefined || this.sim.raceT < 5) continue;
      if (now > 0) this.want(o, 'pass', 4);
      else this.want(o, 'passed', 3);
    }
  }

  /** 經過地標：你或你身邊的動物會有反應 */
  #spots() {
    const me = this.sim.player;
    const L = this.sim.track.length;
    const s = ((me.s % L) + L) % L;
    const a = this.at;
    this.at = s;
    if (a === null) return;
    const lap = Math.floor(me.dist / L);
    for (const [u, n] of this.spots) {
      const x = u + 8;
      if (!(a < x && s >= x && s - a < 60) || this.spotLap.get(n) === lap) continue;
      this.spotLap.set(n, lap);
      if (Math.random() > 0.62) continue;
      const by = this.sim.cars.filter((o) => !o.finished && this.#near(o, 26));
      this.want(one(by), 'spot', 3.5, SPOT[n]);
    }
  }

  #line({ ski, kind, lines }) {
    const own = OWN[ski.char.id]?.[kind] ?? [];
    const pool = kind === 'spot' ? lines : [...own, ...own, ...(lines ?? []), ...(lines ?? []), ...(ALL[kind] ?? [])];
    if (!pool.length) return '';
    const n = (t) => this.used.get(t) ?? 0;
    const least = Math.min(...pool.map(n));
    const t = one(pool.filter((x) => n(x) === least));
    this.used.set(t, least + 1);
    return t;
  }

  tick(dt) {
    const { sim } = this;
    if (!sim?.player || sim.player.finished) return;
    this.tok = Math.min(2, this.tok + (dt * (this.trial ? SOLO_LAP : PER_LAP)) / this.lap);
    this.quiet += dt;
    this.#passes();
    this.#spots();
    if (!this.pend && this.tok >= 1.05 && this.quiet > 5) this.#idle();
    const p = this.pend;
    if (!p) return;
    // 急的話可以先借一點額度，但是上一句要先看得完
    if (this.quiet > 3.4 && this.tok >= (p.pr >= 3 ? 0.55 : 1)) {
      this.pend = null;
      const text = this.#line(p);
      if (!text) return;
      this.tok -= 1;
      this.quiet = 0;
      this.who = p.ski;
      this.say(p.ski, text);
    } else if ((p.t += dt) > (p.pr >= 4 ? 1.6 : 0.8)) this.pend = null; // 過了那個時機就不講了
  }
}

/** 給測試用：所有台詞 */
export const LINES = [...Object.values(ALL), ...Object.values(OWN).flatMap((o) => Object.values(o)), ...Object.values(BY), ...Object.values(SPOT), PLUNGE, BUD, TUMBLE, WHIRL, WASHED].flat();
