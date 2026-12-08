# 計程留聲車: shot list
100 s · 160 bpm · 264 beats (66 bars, 1 bar = 1.5 s) · format: 16x9
Music: bespoke synth score (`audio/score.py`), C major "royal road", funk for the driving mechanics,
four-on-the-floor for the mod shop, half-time A minor for the typhoon, lift to D major for the last ride · VO: none

Everything on screen is rendered live from the game's own build (v0.86, artifact of 2026-12-07; the Sol 改裝坊 shots,
the modded cars and the car on the road are from v0.89 of 2026-12-08, whose roof ornaments are now a glowing ghost,
a bowl of ramen, a large bubble tea and a big burger):
location plates, character cut-outs (the game's own figure builder), and frame-by-frame gameplay recordings
with the real HUD as a separate layer. The game's guidance is switched off in every take (the flowing navigation line
on the road, the minimap route, the destination capsule, the key-hint bars and the coaching toasts); the mission bar,
lamps, fuel, speed, dialogue and event toasts stay. Type: Huninn (the game's UI face) + Fraunces 600 (its numerals). Accent: robin orange `#e2683a`.

| # | beats | time | shot | on screen (asset) | motion | out (transition) | sound (hits) |
|---|-------|------|------|-------------------|--------|------------------|--------------|
| 1 | 0-4 | 0.0-1.5 | Hook: the blue taxi on 中正路 | `seq/hook_a` (clean low tracking shot, no HUD) + tapes 「委託」「#0011」「委託人：手腕受傷的計程車司機」 | footage already moving on frame 0; 「委託」 slams from 1.5x | cut on the downbeat | thud @0, pop @0.5, tick @2 |
| 2 | 4-8 | 1.5-3.0 | The job | `seq/hook_b` (the game's own high shot down the street) + 「代開計程車」, meter counting 01-15 天 | tape slams, numerals count up and wobble on 6 | whip left | thud @4, bell @6 |
| 3 | 8-12 | 3.0-4.5 | The crew | stickers `xun_*`, `robin_*` on paper, name tapes 代班司機 尋介 / 副駕駛 羅賓, 羅賓's opening line in a bubble | two stickers pop with squash, face swap + burst on 10 | whip up | pop @8, @9, tok @10 |
| 4 | 12-16 | 4.5-6.0 | 東港 in eight photographs | `plates/*_day` as polaroids, header 「東港」 in the lane between the rows | one photo per half-beat, each lands from 1.5x | photos scatter outward to reveal the title | click x8, whoosh |
| 5 | 16-32 | 6.0-12.0 | Title | 計程留聲車 in Huninn, 「15 天・16 段故事・1 本留聲手札」, the game's premise in two lines, `car/navy_none_taxi_d` (side view, facing right), the crew at the kerb | glyph-by-glyph drop with squash; the taxi crosses left to right and lays the double road line | whip left | pops @16.., bells @20-21, whoosh @22.5 |
| 6 | 32-64 | 12.0-24.0 | Rides 01-04 (8 beats each) | plate + passenger sticker + journal page: DAY meter, nick tape, what they said, route, one line, what they ask. Two wide, two close in rotation: rides 02, 03, 06, 07, 10, 11, 13, 14 are waist-up close-ups with the place out of focus | meter rolls from yesterday, title types on, route dot travels, face swap + burst on beat 4, request pill + check on 5-6 | whip pan, alternating sides | whoosh, click, type, pop, blip per ride |
| 7 | 64-70 | 24.0-26.25 | 車外視角 | `seq/drive` up to the V-key toggle at 150 + real HUD | HUD assembles from the edges; loupe on the speed read-out | cut on the game's own V-key toggle | thud @64, pop @66.5 |
| 8 | 70-76 | 26.25-28.5 | 車內視角 | `seq/drive` from 150 | loupe on the dashboard's own speed display | cut | click @70, pop @72 |
| 9 | 76-86 | 28.5-32.25 | 紅燈 | `seq/red` (brake to the line, 以辰's plea, the game's choice card, the answer), `m02_worry` → `m02_joy` | time-remapped so stop / card / answer land on 78 / 80 / 84; push in on the card; 「安全第一」 stamp | cut | thud @76, boing @78, pop @80, thud @84 |
| 10 | 86-90 | 32.25-33.75 | 闖紅燈 → 被拍到了 | `seq/redcam` (the game's own camera flash and toast) | flash on 87, loupe on the report lamps | cut | tick @86, blip @87.3 |
| 11 | 90-96 | 33.75-36.0 | 碰撞 | `seq/crash` + HUD lamps | run-up at 1.25x, impact on 92 with frame shake and 「咚！」, loupe on the six bump lamps | whip left | tick @90, pop @92.6 |
| 12 | 96-128 | 36.0-48.0 | Rides 05-08 | as shot 6 | same system, new plates | cut into the shop | per ride |
| 13 | 128-144 | 48.0-54.0 | Sol 改裝坊 | `seq/mod`: the real shop panel, colour → pattern → roof ornament (可愛幽靈, 日式拉麵, 大份可愛漢堡 tried on, then 大杯珍珠奶茶 bought) | every click of the panel lands on a beat; slow push on the car, then up to the roof; shelf tapes light in turn; loupe on the 信任 counter | cut | click per pick, coins per purchase |
| 14 | 144-148 | 54.0-55.5 | Eight cars | `car/*_a` cut-outs, orange and cream paper alternating | one car, eight outfits: it changes on every half-beat, landing squashed; the meter counts 01-08 | cut | pop x8 rising |
| 15 | 148-152 | 55.5-57.0 | 改裝好，上路！ | `seq/modrun` (the car just bought, on the road) | HUD assembles | whip left | thud @148 |
| 16 | 152-176 | 57.0-66.0 | Rides 09-11 | as shot 6 | | whip (last one up) | per ride |
| 17 | 176-192 | 66.0-72.0 | Rides 12-13: 颱風前夕, 颱風天 | navy journal pages, dusk / night plates, drawn rain | half-time | cut | per ride |
| 18 | 192-200 | 72.0-75.0 | 颱風天 | `seq/storm` (chase, then the game's view toggle to the cockpit on 196) | label swaps on the toggle | cut | sub @192, click @196 |
| 19 | 200-208 | 75.0-78.0 | 颱風夜救援 | `seq/night` at 2x + mission HUD | the mission's five legs tick down the right side, one per beat | whip up | sub @200, blip per leg |
| 20 | 208-216 | 78.0-81.0 | Ride 14 | as shot 6, back on paper | | whip up | per ride |
| 21 | 216-224 | 81.0-84.0 | Everyone we drove | a sticker album: sixteen numbered slots on the page from the first frame, head badges fill them four per beat while the meter counts 01-16; 羅賓's line from the ending | badges pop on sixteenths, then the line types on | whip left | pop x16 rising, type |
| 22 | 224-232 | 84.0-87.0 | Ride 15 | as shot 6, `plates/boat_dusk` | | cut | per ride |
| 23 | 232-247 | 87.0-92.7 | Ride 16: the last ride | `seq/fin_sea`, `fin_win`, `fin_two`, `fin_sun` (the game's own ending cameras, the client and his wife in the back seat) | DAY 15 meter, 阿祥哥's line types on over the window shot, then 尋介 and 羅賓's closing lines | the closing shot opens to paper through its own sun | bell @232, type @236.3, tick @242 |
| 24 | 247-264 | 92.7-100.0 | End card | title, 「這一次，換他們坐進我們的車裡。」, 「15 天・16 段故事・1 本留聲手札」, `car/navy_none_taxi_b` (facing left: it comes home the other way), the crew, `Cavis Indie Studio` / 林君潔 × 知更鳥 製作 | the closing shot opens to paper through its own sun, title lands on 248, taxi crosses right to left 253.6-257.4, crew pops on 259.6, holds 1.5 s | none | swell, impact @248, bell @260 |

Formats: 16x9 only (the game's own aspect; the gameplay recordings are 1920x1080).

Longest gap without a new event: beats 238-242 (1.5 s), 阿祥哥's line held over the window shot, on purpose.
