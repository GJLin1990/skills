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
