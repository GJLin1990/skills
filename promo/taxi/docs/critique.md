# 計程留聲車: critique log

Each round looks at the full contact sheet (`out/taxi/contact_p1..4.png`, every 2 beats), the phone pages,
motion-blurred strips across the transitions, and the `sync.py` printout.

## Round 1
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    6    |   6   |  8   |  6  |

- Hook: beat 0 is the low tracking shot of the taxi with 「委託」 already slamming; by beat 4 the cut to the high street shot and the meter counting to 15 天.
- Read: the journal pages read on the phone sheet (one-liners 56 px, request pill 48 px); the smallest type left is the 46 px second line of the gameplay labels.
- Motion: glyph drops, meter rolls and whip pans hold up in the strips; the downbeat frame at 216 is an almost empty page.
- Variety: beats 32-64 are twelve seconds of one framing (full-body sticker one side, page the other), and the same again at 96-128.
- Brand: four gameplay shots still show the game's guidance, which the brief asks to be off.
- Sync: 144 of 175 hits within 20 ms; the rest are whooshes, the swell and type-ons, which have no sharp onset.

Worst three (most damaging first):
1. [beats 64-76, 86-90, 148-152, 200-208] The gameplay takes carry the game's guidance: the magenta navigation line on the
   road and the minimap route (200-208), the yellow arrow and the key-hint bar (148-152), a coaching toast (86-90) ->
   the client asked for it to be off, and it pulls the eye off the car -> FIX: record every take with `GP.guides(false)`
   (hides `.farechip`, the hint bars, the road line, the minimap route and the coaching toasts), wire the new takes in
   and re-measure the loupe rectangles against the new HUD (fuel and lamps now sit alone at bottom centre).
2. [beats 32-64, 96-128, 152-192] Fifteen ride cards share one shot size -> the eye stops reading them as new by the third ->
   FIX: `chapter()` takes a `CLOSE` set (rides 02, 03, 06, 07, 10, 11, 13, 14): sticker at 1270 px from the waist up,
   plate at 1.2x under a 7 px blur. With the sides alternating that is four layouts in rotation, wide / close / close / wide.
3. [beat 216] The cut into the passenger grid lands on a page with one head on it -> a blank downbeat ->
   FIX: `everyone()` becomes a sticker album: sixteen numbered dashed slots are on the page from the first frame,
   the badges fill them four to the beat, and a meter at top right counts 01-16 under a 「我們載過的每一位」 tape.

Checks failed: matches the approved shot list (guidance still on in four shots).
Verdict: ANOTHER ROUND

## Round 2
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   7   |  8   |  7  |

- Hook: unchanged; frame 0 is the taxi with the headline tape already on it.
- Read: journal pages and labels read on the phone sheet; the title's two premise lines and the end credits were the smallest type left.
- Motion: the strips across 39.7-40.3 (wide to close-up) and 215.6-216.4 (into the album) are pans with both shots on screen; the album's downbeat frame is now a full page of slots.
- Variety: wide / close / close / wide across the rides; four layouts in rotation, the typhoon pair on navy.
- Brand: red light, camera, collision, typhoon day, shop and the driving views are guide-free; 148-152 and 200-208 are still waiting for their retakes.
- Sync: picture hits unchanged since the last `sync.py` run (144 of 175 within 20 ms; the rest have no sharp onset).

Worst three (most damaging first):
1. [beats 148-152, 200-208] The last two takes (the modded car on the road, the typhoon-night rescue) are not in yet ->
   two holes in the cut -> FIX: finish the guide-free recordings, wire them in, re-measure the mission-bar loupe
   rectangle in `stormNight()` against the new take.
2. [beats 104-120] Two close-ups run out of frame: 高阿伯's glasses at the left edge, 書妍's hair at the right ->
   reads as a cropping mistake -> FIX: close-ups sit 40 px further in (`sxp` 430 / 1490).
3. [beats 20-32, 260-264, phone] The premise lines under the title (52 / 60 px) and the credits (40 / 34 px) fall under
   6 px on the phone sheet -> the game's one-sentence pitch and who made it are the lines people should leave with ->
   FIX: premise 56 / 68 px; credits 52 / 42 px with the end-card block moved up 30 px (road 900) to keep the bottom margin.

Checks failed: none new; shot list updated for the album and the close-ups.
Verdict: ANOTHER ROUND

## Round 3
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   8   |  8   |  8  |

- Hook: unchanged; the taxi is moving and 「委託」 is on it from frame 0.
- Read: premise lines and credits now hold on the phone sheet; the montage labels are the shortest-lived type (half a beat each) and are on screen in full from the first frame of each car.
- Motion: the roof stage of the shop pushes up to the ornament instead of sitting under the game's dialogue line; the last two takes are in and cut on the beat.
- Variety: gameplay / journal / gameplay / shop / journal / typhoon / album / ending; no two neighbouring sections share a layout.
- Brand: every take is guide-free; the shop, the eight cars and the car on the road are the v0.89 build (ghost, ramen, burger, bubble tea).
- Sync: 143 of 176 hits within 20 ms, median offset 3.5 ms; the misses are whooshes, the swell and type-ons.

Worst three (most damaging first):
1. [beats 136-144] The roof ornaments sat under the game's own dialogue line at the top of the shop shot -> the thing being
   bought was the least readable thing in frame -> FIXED: the roof stage zooms 1.32x about (700, 0), so the ornament sits
   clear below the line and the shelf tape still fits.
2. [beats 144-148] Montage labels were still springing in when the next car replaced them -> half the names never read ->
   FIXED: the tape reveals on `outQuint` inside the first tenth of a beat.
3. [beats 64-96, 192-208] The driving takes are the v0.86 build, the shop is v0.89 -> the only visible difference is the small
   count badge on the 路線 button, present in 148-152 only -> ACCEPTED: nothing a viewer reads at this size; re-recording
   700 frames for it is not worth the risk to takes that already cut on the beat.

Checks failed: none.
Verdict: READY
