# 《航進人海》宣傳動畫

88.6 秒、1920×1080、60 fps 的動態圖像宣傳片（84 BPM；目前是第三版「平視版」，第二版是柔和版，第一版是 124 BPM、63 秒）。整部片是一個時間的純函式：`sailing/film.js` 的每一格都由 `window.seek(t)` 畫出來，
畫面素材全部取自遊戲本體（實機場景鏡頭、角色去背、證物圖卡、委託單介面），配樂與音效都是程式合成。

成片在 `sailing/release/`：`航進人海_宣傳動畫_平視版.mp4` 是目前的版本，`航進人海_宣傳動畫_柔和版.mp4` 是第二版，`航進人海_宣傳動畫.mp4` 是第一版（舊版對應的 `film.js` 在版控歷史裡）。

平視版相對柔和版的差別：節奏與配樂不動；場景鏡頭全部改用平視機位重拍（鏡頭高 1.2–1.75 公尺）；第九章改拍羅賓在會議室裡站在「迴響」投影片旁；章名的橘色字一律是動物；第十章只留懸念（章名以「？？？」代替，委託單內容塗黑，紀念品第十格是問號）。

## 結構

| 路徑 | 內容 |
|---|---|
| `sailing/film.js` | 全片：開場、十章、紀念品、人海、片尾，以及音效點列表 `HITS` |
| `sailing/kit.js` | 貼紙字、紙質道具（相片、委託單、字幕條、標籤）、場景鏡頭載入、十二種轉場 |
| `sailing/lib/motion.js` | 繪圖骨架：彈簧、緩動、逐字排版、子格動態模糊 |
| `sailing/audio/score.py` | 84 BPM 配樂合成（鋼琴、音樂盒、鋪底），同時輸出 `beats.json` 拍點格 |
| `sailing/docs/` | 鏡頭表 `shotlist.md`、各輪檢討 `critique.md` |
| `sailing/assets/` | 去背角色、證物圖卡、委託單介面、Cavis 標誌、文案出處 |
| `sailing/tools/` | 從遊戲擷取素材的腳本（場景鏡頭、差分去背、介面截圖） |

## 重新算圖

需要 Node、Playwright（Chromium）、ffmpeg、uv，以及 motion-reel 技能的腳本（以下以 `$SK` 表示其路徑）。

場景鏡頭（`sailing/assets/plates/`，約 1.4 GB）與 WAV 檔不進版控，要先重建：

```bash
# 1. 場景鏡頭：用 tools/ 內的腳本對遊戲單檔 HTML 逐格擷取，再整理進 assets/
node sailing/tools/cap.cjs sailing/tools/shots_eye.js --out plates_eye   # 平視版的 20 顆場景鏡頭（機位寫法見 tools/eyelib.js）
node sailing/tools/cap.cjs sailing/tools/shots_slow.js                   # 沿用的片名俯瞰海面、港口、片尾駕駛艙；voycut.cjs 同理
python3 sailing/tools/assets.py <擷取輸出資料夾> sailing/assets
python3 sailing/tools/swap_eye.py plates_eye sailing/assets/plates <鏡頭名:格數>...   # 把拍完的平視鏡頭換進去

# 2. 配樂與拍點
MOTION_REEL_SKILL=$SK uv run sailing/audio/score.py

# 3. 畫面、音效、混音
node $SK/scripts/render.mjs --film sailing --format 16x9 --video-only
node $SK/scripts/sfx.mjs sailing
node $SK/scripts/mix.mjs sailing            # -> out/sailing/final.mp4
```

字型：LXGW WenKai TC（SIL OFL）、Huninn 粉圓（SIL OFL）、Fraunces（SIL OFL）。`sailing/fonts/` 內是只含片中用字的子集。
