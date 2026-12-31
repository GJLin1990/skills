# 浪尖時速 CREST RUSH

澎湖內海的水上摩托競速遊戲。六位車手、三圈、真實碰撞，電腦與手機都能玩。
**直接玩**：用瀏覽器打開 [`release/浪尖時速.html`](release/浪尖時速.html)，單一檔案、不需要伺服器。

## 玩法

| 動作 | 鍵盤 | 觸控 | 手把 |
| --- | --- | --- | --- |
| 油門／煞車 | W、S 或方向鍵 | 左手圓形搖桿前推／後拉（到底會倒車），「煞車」 | RT／LT |
| 轉向 | A、D 或方向鍵 | 搖桿左右推（可改方向鍵） | 左搖桿 |
| 甩尾 | 按住空白鍵 | 轉彎時按住「煞車」 | A |
| 氮氣 | Shift | 「氮氣」 | X |
| 第一／第三人稱 | C | 相機鈕 | Y |
| 往後看、回航道、暫停 | V、R、Esc | 暫停鈕 | |

- 畫面鎖定橫版：手機直拿時會自動轉成橫的，把手機轉過來玩就好，開著直向鎖定也有效。
- 全程兩側有紅白浮欄（隨浪起伏，夜裡發光），彎道外側有箭頭牌。撞上會順著滑回來，不會出界，也不會被送回；只有翻船或卡住才救援，救援後帶速度起步。
- 甩尾的火花會變色三段，放開時依段數加速；甩尾、騰空和海上的玻璃浮球都能補氮氣。
- 第三顆紅燈亮起後再催油門，起步會衝。
- 對手賽有輕鬆、標準、硬派三種強度；計時賽會和自己最快的幻影一起跑。排行榜存在這台裝置的瀏覽器裡。

## 開發

```bash
npm install
npm run dev        # 開發伺服器
npm run build      # 打包並產出 release/浪尖時速.html
npm run playtest   # 用 Playwright 測打包檔（桌機、手機橫拿直拿、窄視窗）
npm run sim        # 無畫面跑完整場 AI 比賽
node tools/collide.mjs rock|quay|props|ski   # 碰撞壓力測試
node tools/rookie.mjs easy 1 3               # 新手模型，檢查難度
node tools/feel.mjs [drift]                  # 手感量測：打方向、放開、反打、甩尾時車頭與行進方向的反應
node tools/fight.mjs swipe normal 3          # 抓「往左打卻往右跑」：swipe|keys、難度、亂數種子
node tools/trap.mjs 0 4                        # 沿整條賽道衝牆，找會把車困住的地方（分 4 份，跑 0～3）
node tools/rail.mjs [drift|wild 3]            # 浮欄測試：貼欄、正面衝、甩尾撞、亂開，檢查不出界也不停住
node tools/sound.mjs                         # 聲音測試：48k／44.1k／24k 取樣率的裝置都要真的有輸出
node tools/fonts.mjs                         # 改了中文文案後要重跑，重新產生字型子集
```

- `src/sim/`：海浪、物理、AI、賽道，不碰 DOM，可以在 Node 裡測。
- `src/view/`：Three.js 場景、水面、水花、後製、第一人稱座艙。
  - 水面：`waves.js` 的大浪（物理同源）＋`spectrum.js` 每幀即時算的風浪頻譜（短波依真實頻散前進）＋`mirror.js` 的真倒影，在 `ocean.js` 合成。
  - `life.js`：海蝕柱、棕櫚、刀旗、熱氣球、燕鷗、海豚、風帆、箱網漁場、摩天輪、渡輪、直升機、夜晚的水燈與煙火。
- `src/audio/`：`audio.js` 音效；`music.js` 電音配樂引擎，鼓組與合成器都由程式即時算出，沒有音檔。
- `src/ui/`：介面、輸入、儀表繪製。
- 網址加 `?qa` 會開放 `window.__game` 供測試使用。

## 使用的開源元件

Three.js（MIT）、Rapier（Apache-2.0）、postprocessing（Zlib）、ZzFX（MIT）、00GameDevs VFX 的煙火特效（MIT）、NumberFlow（MIT）、Noto Sans TC 與 Barlow Condensed（OFL）。授權全文見 [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt)，也內嵌在打包檔裡。
