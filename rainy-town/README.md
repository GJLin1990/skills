# 雨日知更街

第三人稱 3D 探索遊戲的第一階段：場景美術與攝影機構圖。
白天、下雨、台灣小鎮的老街——騎樓、招牌、棉花糖與冰糖葫蘆攤、機車、燈籠、一團團開著紅花的樹，以及像鏡子一樣映著街景、不斷泛起雨圈的濕路面。

美術方向：冷藍的陰天光線，配上飽和明亮的攤位色塊；樹冠與攤車採圓潤厚實的模型玩具質感，人物維持真實比例。

世界觀：霧雨鎮一年有兩百多天在下雨。鎮上有個老習俗，下雨的日子家家戶戶點起燈籠，為回家的人照路。
街尾是供奉雨師的「雨師宮」，街名來自常在騎樓簷下躲雨的知更鳥。

![主畫面](docs/01-hero.jpg)

| | | |
| --- | --- | --- |
| ![水灘倒影](docs/02-puddles.jpg) | ![牌樓](docs/03-gate.jpg) | ![棉花糖攤](docs/06-candy.jpg) |

## 執行

```bash
npm install
node tools/build.mjs            # 產生 dist/index.html + dist/game.js（加 --minify 為發佈版）
node tools/serve.mjs 5173       # http://localhost:5173/
```

操作：WASD／方向鍵移動、拖曳畫面轉動視角、Shift 快走、滾輪調整鏡頭距離；觸控裝置左下角為搖桿。

網址參數：`?q=high|medium|low` 畫質、`?view=classic` 為先前的側邊構圖、`exp`（曝光）`key`／`hemi`／`env`（天光）`fog`（霧濃度）`pl`（燈籠與店面暖光）可即時調整陰暗程度、`?view=hero|wide|low|arcade|stall|plaza|gate|back|aerial` 固定鏡位（搭配 `shot`）。

## 截圖檢查

```bash
node tools/shot.mjs --out=shots/hero.png --q="view=hero&t=12"      # 固定鏡位
node tools/shot.mjs --out=shots/play.png --q="play" --eval="window.__game.setPlayer(-6,-1.5,3.14)"   # 遊玩鏡頭
node tools/flow.mjs                                                 # 開場動畫 → 標題 → 開始 → 行走
```

## 結構

| 路徑 | 內容 |
| --- | --- |
| `src/main.js` | 啟動、渲染迴圈、光源池、第三人稱鏡頭與操作、標題流程 |
| `src/materials.js` | 以 canvas 手繪的材質庫（磁磚、紅磚、水泥、鐵皮、磨石子…） |
| `src/atlas.js` | 招牌圖集與招牌繪製（Noto Sans/Serif TC、霞鶩文楷） |
| `src/fx/atmosphere.js` | 陰雨天空、層疊山嵐、全域高度霧 |
| `src/fx/wet.js` | 平面即時反射、水灘遮罩、雨滴漣漪、遮雨地圖 |
| `src/fx/rain.js` | 雨絲、濺水、簷滴、霧氣、燈籠光暈 |
| `src/fx/post.js` | N8AO 環境遮蔽、Bloom、電影色調分級、SMAA |
| `src/world/buildings.js` | 透天厝與騎樓生成器 |
| `src/world/street.js` | 街道配置、標線、燈籠串、牌樓、雨師宮廟埕 |
| `src/world/dressing.js` | 攤車、桌椅、機車、盆栽、人物站位 |
| `src/world/people.js` | 程序化蒙皮人物（18 種鎮民＋主角）與行走動畫 |
| `src/world/vehicles.js`・`furniture.js`・`stalls.js`・`flora.js` | 載具、街道設施、攤販、樹木盆栽 |
| `src/world/critters.js` | 街上的知更鳥與書店門口的小狗 |
| `vendor/cavis-splash.html` | Cavis Indie Studio 開場動畫（原樣嵌入，不要修改） |

所有模型與貼圖皆為程式生成，沒有外部美術素材檔。店名、地名均為原創。
