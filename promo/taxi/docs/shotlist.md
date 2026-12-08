# 計程留聲車: shot list
100 s · 160 bpm · 264 beats (66 bars, 1 bar = 1.5 s) · format: 16x9
Music: bespoke synth score (`audio/score.py`), C major "royal road", funk for the driving mechanics,
four-on-the-floor for the mod shop, half-time A minor for the typhoon, lift to D major for the last ride · VO: none

Everything on screen is rendered live from the latest build of the game (v0.86, artifact updated 2026-12-07):
location plates, character cut-outs (the game's own figure builder), and frame-by-frame gameplay recordings
with the real HUD as a separate layer. Type: Huninn (the game's UI face) + Fraunces 600 (its numerals). Accent: robin orange `#e2683a`.

| # | beats | time | shot | on screen (asset) | motion | out (transition) | sound (hits) |
|---|-------|------|------|-------------------|--------|------------------|--------------|
| 1 | 0-4 | 0.0-1.5 | Hook: the blue taxi on the coast road | `seq/hook` (clean dusk tracking shot) + 「委託 #0011」 stamp | footage already moving on frame 0; stamp slams, glyphs settle | type block wipes left | impact @0, turn-signal ticks |
| 2 | 4-8 | 1.5-3.0 | The job | same footage, slower; 「代開計程車　半個月」 | line slides up behind a mask, numerals count | push in on the roof sign | pop @4, tick @6 |
| 3 | 8-12 | 3.0-4.5 | The crew | `figs/xun_*`, `figs/robin_*` on paper, name tags 代班司機 尋介 / 副駕駛 羅賓 | two stickers spring up, face swap joy on 10 | paper tears right | pop @8, pop @9 |
| 4 | 12-16 | 4.5-6.0 | 東港 in eight cuts | `plates/*_day` strips (market, lib, port, light, gym, park, chaoxi, boat) | vertical strips whip in two per beat | strips close into the title | whoosh x4, riser |
| 5 | 16-32 | 6.0-12.0 | Title | 計程留聲車 set in Huninn, `car/navy_*` cut-out, 「15 天・16 段故事・1 本留聲手札」 | glyph-by-glyph drop with squash, taxi drives across and leaves the yellow centre line | yellow line carries into chapter 1 | impact @16, bell @20, pops |
| 6 | 32-64 | 12.0-24.0 | Chapters 01-04 (8 beats each) | plate + sticker cut-out + DAY numeral + nick + quote + one line + request | panel springs from the side, numeral flips, quote types on, face swap on beat 4 | whip pan, alternating sides | chime @0, pop @2, tick @4 per chapter |
| 7 | 64-70 | 24.0-26.25 | 車外視角 | `seq/drive` frames 0-150 + HUD layer | speed ramp into the beat, HUD assembles from the edges, label 「車外視角」 | V key press punches to cockpit | whoosh @64, thud @64 |
| 8 | 70-76 | 26.25-28.5 | 車內視角 | `seq/drive` frames 150-285 | cut on the game's own view toggle; label 「車內視角」, call-out on the dashboard | hard cut on downbeat | tick @70 |
| 9 | 76-86 | 28.5-32.25 | 紅燈: 以辰's request | `seq/red` (stop at the line, choice card), `figs/m02_worry` | footage decelerates with the music; card zooms forward; answer 「安全第一，等綠燈」 stamps | card flips away | brake @76, ticks 80-84, bell @84 |
| 10 | 86-90 | 32.25-33.75 | 闖紅燈 → 被拍 | `seq/redcam` + toast 「闖紅燈被拍到了（檢舉 1/3）」 | one white camera flash (the game's own), lamp row 🚦 call-out | whip right | shutter @87 |
| 11 | 90-96 | 33.75-36.0 | 碰撞 | `seq/crash` + HUD lamps, 「咚！撞到路燈了」 | run-up, impact on 92 with frame shake, bump lamp 1/6 enlarges, 「六格全亮 → 回阿成車行修車」 | lamp row slides out as panel of ch05 slides in | whoosh @90, impact @92 |
| 12 | 96-128 | 36.0-48.0 | Chapters 05-08 | as shot 6, mirrored order | same system, new plates and palettes | taxi cut-out drives across as a wipe | chime per chapter |
| 13 | 128-136 | 48.0-51.0 | Sol 改裝坊 | `seq/mod` (real shop panel: colour → pattern) | panel clicks land on beats (time-remapped), label 「用乘客的信任 ♥ 換改裝」 | cut on beat | pop per click |
| 14 | 136-144 | 51.0-54.0 | Roof ornaments | `seq/mod` (roof: heart → robin), buy | same, counter ♥30 → 20 | car pushes forward | pop per click, bell on buy |
| 15 | 144-152 | 54.0-57.0 | Modded cars montage + on the road | `car/*` combos (18) on colour fields, then `seq/modrun` | one combo per half-beat, last one drives off as footage | whip into ch09 | ticks, whoosh @148 |
| 16 | 152-176 | 57.0-66.0 | Chapters 09-11 | as shot 6 | softer melody; wind starts under 11 | sky darkens across the cut | chime per chapter |
| 17 | 176-192 | 66.0-72.0 | Chapters 12-13: typhoon eve, typhoon day | dark navy cards, `plates/chaoxi_dusk`, `plates/haori_night` | half-time; rain streaks drawn as lines across the plate | lightning-free hard cut on thunder | sub drop @176, thunder @192 |
| 18 | 192-200 | 72.0-75.0 | 颱風天 | `seq/storm` (chase, then cockpit with wipers) | label 「颱風天」, toast 「陣風！方向盤抓穩」 call-out | cut on beat 200 | thunder @192, @200 |
| 19 | 200-208 | 75.0-78.0 | 颱風夜救援 | `seq/night` + mission HUD | five legs tick down the side ①-⑤, fallen tree swerve | wipe by the rain | toms, tick per leg |
| 20 | 208-216 | 78.0-81.0 | Chapter 14: after the storm | `plates/care_day`, `figs/m16_*` | light returns; card back to paper | hold, then lift | bell @208 |
| 21 | 216-224 | 81.0-84.0 | Everyone we drove | 15 faces fill a grid two per beat, 「這半個月，好像把整個東港都載過一遍了。」 | grid populates on the snare roll | grid compresses to one line | pops, riser |
| 22 | 224-232 | 84.0-87.0 | Chapter 15 | as shot 6, `plates/boat_dusk` | full band, key lift | whip | chime, impact @224 |
| 23 | 232-248 | 87.0-93.0 | Chapter 16: the last ride | `seq/finale` (阿祥 and 阿祥嫂 in the back seat, sunset coast) + quote | quote types on across two bars, footage in slow motion | push to white paper | bell @232, pops |
| 24 | 248-264 | 93.0-100.0 | End card | title, tagline 「這一次，換他們坐進我們的車裡。」, credit `Cavis Indie Studio｜林君潔 × 知更鳥 製作`, face row | title lands on 248, taxi drives off on 256, holds 3 s | none | impact @248, bell @260 |

Formats: 16x9 only (the game's own aspect; the gameplay recordings are 1920x1080).

Longest gap without a new event: beats 236-244 (3.0 s), the quote over the last ride, on purpose.
