# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""Score for the 航進人海 promo reel: a bright harbour-pop bed, synthesized in code.

    MOTION_REEL_SKILL=<skill> uv run sailing/audio/score.py

124 BPM, 4/4, 32 bars + ring-out (63 s). F major, lifting to G major for the last two chapters and
the finale. One chapter of the game = 2 bars; the royal-road progression (IV - V - iii - vi) turns
once every two chapters.

  bars  1-4   intro: ship horn, kalimba theme, groove builds          beats   0-16
  bars  5-12  chapters 1-4: full groove + theme                        beats  16-48
  bars 13-14  chapter 5: breakdown (keys + glock, no drums)            beats  48-56
  bars 15-16  chapter 6: sails out, groove returns                     beats  56-64
  bars 17-20  chapters 7-8: busier groove; ch 8 goes under water       beats  64-80
  bars 21-24  chapters 9-10: key lift to G                             beats  80-96
  bars 25-28  finale chorus                                            beats  96-112
  bars 29-32  end card: final chords ring out                          beats 112-128

Writes <film>/audio/music.wav and <film>/beats.json (grid measured on the drum stem).
"""
import json
import os
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal


def _skill_dir():
    if os.environ.get("MOTION_REEL_SKILL"):
        return Path(os.environ["MOTION_REEL_SKILL"])
    found = sorted((Path.home() / ".claude/plugins").glob("**/skills/motion-reel/scripts/dsp.py"))
    if found:
        return found[-1].parent.parent
    sys.exit("set MOTION_REEL_SKILL to the folder that holds the motion-reel SKILL.md")


sys.path.insert(0, str(_skill_dir() / "scripts"))
from dsp import *  # noqa: E402,F403

HERE = Path(__file__).resolve().parent
FILM = HERE.parent
BPM = 124
BEAT = 60 / BPM
DUR = 63.0
N = int(SR * DUR)
seed(20261207)


def T(b):
    return b * BEAT


def tr(note, semis):
    """Transpose a note name by semitones."""
    return note_name(midi(note) + semis)


# ---------------------------------------------------------------- instruments
def kalimba(note, length=0.9):
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.32)
    x += 0.35 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t / 0.12)
    x += 0.22 * np.sin(2 * np.pi * f * 5.43 * t) * np.exp(-t / 0.035)
    x += filt(rng.standard_normal(n) * np.exp(-t / 0.004), "bandpass", [1800, 6000]) * 0.12
    return x * (1 - np.exp(-t / 0.0008))


def glock(note, length=1.6):
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.55)
    x += 0.4 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.2)
    x += 0.2 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t / 0.06)
    return x * (1 - np.exp(-t / 0.0005))


def whistle(note, length, vib=5.5):
    """Soft sine lead with a late vibrato: the hummable top line."""
    n = int(length * SR)
    t = tvec(n)
    f = hz(note) * (1 + 0.006 * np.sin(2 * np.pi * vib * t) * np.clip((t - 0.12) / 0.15, 0, 1))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)
    breath = filt(rng.standard_normal(n), "bandpass", [hz(note) * 1.5, hz(note) * 4]) * 0.05
    return (x + breath) * adsr(n, 0.018, 0.2, 0.8, 0.07)


def shaker():
    n = int(0.07 * SR)
    t = tvec(n)
    return filt(rng.standard_normal(n), "bandpass", [5000, 11000]) * np.exp(-((t - 0.016) / 0.014) ** 2)


def snare():
    n = int(0.22 * SR)
    t = tvec(n)
    body = np.sin(2 * np.pi * (185 + 60 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.06)
    noise = filt(rng.standard_normal(n), "bandpass", [1200, 8000]) * np.exp(-t / 0.07)
    return np.tanh(1.5 * (body * 0.7 + noise * 0.8))


def rim():
    n = int(0.06 * SR)
    t = tvec(n)
    return (np.sin(2 * np.pi * 1720 * t) + 0.6 * np.sin(2 * np.pi * 2480 * t)) * np.exp(-t / 0.008) * 0.8


def horn(length=1.8, notes=("F2", "C3")):
    """The houseboat's horn: two low reeds, a slow swell."""
    n = int(length * SR)
    t = tvec(n)
    x = sum(saw(hz(nt) * (1 + 0.002 * np.sin(2 * np.pi * 4 * t)), n, phase0=rng.uniform()) for nt in notes)
    x = filt(x, "lowpass", 620, 4)
    env = np.clip(t / 0.18, 0, 1) * np.clip((length - t) / 0.35, 0, 1)
    return np.tanh(1.2 * x) * env * 0.6


def ocean(length, lo=300, hi=2600):
    n = int(length * SR)
    t = tvec(n)
    x = filt(rng.standard_normal(n), "bandpass", [lo, hi])
    lfo = 0.55 + 0.45 * np.sin(2 * np.pi * t / 3.6 - 1.2)
    return x * lfo * np.clip(t / 0.5, 0, 1) * np.clip((length - t) / 0.8, 0, 1)


def whale(length=3.2, f0=310.0):
    """A lone call: a slow glide up and back, for the chapter nobody is listening in."""
    n = int(length * SR)
    t = tvec(n)
    p = t / length
    f = f0 * (1 + 0.55 * np.sin(np.pi * p) ** 2) * (1 + 0.01 * np.sin(2 * np.pi * 5 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.3 * np.sin(2 * ph) + 0.1 * np.sin(3 * ph)
    return x * np.sin(np.pi * p) ** 1.5


def stab(notes, length=0.2):
    """Short bright key stab for the off-beats."""
    n = int(length * SR)
    t = tvec(n)
    x = sum(np.sin(2 * np.pi * hz(nt) * t + 1.6 * np.exp(-t / 0.08) * np.sin(2 * np.pi * hz(nt) * 2 * t)) for nt in notes)
    return x / len(notes) * np.exp(-t / 0.11) * (1 - np.exp(-t / 0.002))


# ---------------------------------------------------------------- harmony
# Royal road in F: IV - V - iii - vi, one chord a bar. (voicing, bass, bass fifth)
BB = (["D4", "F4", "A4", "C5"], "Bb1", "F2")
C7 = (["E4", "G4", "Bb4", "D5"], "C2", "G2")
AM = (["E4", "G4", "B4", "C5"], "A1", "E2")
DM = (["F4", "A4", "C5", "E5"], "D2", "A2")
GM = (["F4", "Bb4", "D5"], "G1", "D2")
FM = (["E4", "A4", "C5", "G5"], "F1", "C2")
ROAD = [BB, C7, AM, DM]


def up(ch, s=2):
    return ([tr(n, s) for n in ch[0]], tr(ch[1], s), tr(ch[2], s))


def chord_for_bar(bar):
    """bar is 0-based."""
    if bar < 20:
        return ROAD[bar % 4]
    if bar < 28:                                   # G major from chapter 9
        ch = up(ROAD[bar % 4])
        if bar == 27:
            ch = up(C7)                            # V of G under the last bar of the finale
        return ch
    return [up(FM), up(BB), up(FM), up(FM)][bar - 28]


# the theme, on a 16-beat phrase: (beat, note, length in beats)
THEME = [(0, "A4", .9), (1, "C5", .45), (1.5, "D5", .45), (2, "F5", .9), (3, "D5", .45), (3.5, "C5", .45),
         (4, "E5", .9), (5, "D5", .45), (5.5, "C5", .45), (6, "G4", 1.6),
         (8, "A4", .9), (9, "C5", .45), (9.5, "E5", .45), (10, "G5", .9), (11, "E5", .45), (11.5, "C5", .45),
         (12, "D5", .9), (13, "F5", .45), (13.5, "A5", .9), (14.5, "G5", .45), (15, "F5", .9)]
# its answer, for the second turn
ANSWER = [(0, "F5", .45), (0.5, "D5", .45), (1, "C5", .45), (1.5, "A4", .9), (2.5, "C5", .45), (3, "D5", .9),
          (4, "G5", .45), (4.5, "E5", .45), (5, "D5", .45), (5.5, "C5", .9), (6.5, "D5", .45), (7, "E5", .9),
          (8, "C5", .45), (8.5, "E5", .45), (9, "G5", .9), (10, "B5", .45), (10.5, "G5", .45), (11, "E5", .9),
          (12, "A5", .9), (13, "G5", .45), (13.5, "F5", .45), (14, "E5", .45), (14.5, "D5", .45), (15, "C5", .9)]


def main():
    drums, perc, bass, keysb, lead, fx, air = (Bus(DUR, BPM) for _ in range(7))

    # ---------------- drums
    def groove(b0, bars, level=1.0, busy=False, kick_on=True, clap_on=True):
        for bar in range(bars):
            for q in range(4):
                b = b0 + bar * 4 + q
                if kick_on:
                    drums.add(kick(), b, 0.95 * level)
                if clap_on and q in (1, 3):
                    drums.add(clap(tight=True), b, 0.42 * level, pan=0.05)
                drums.add(hat(), b + 0.5, 0.26 * level, pan=0.25)
                if busy:
                    drums.add(hat(), b + 0.25, 0.10 * level, pan=-0.2)
                    drums.add(hat(), b + 0.75, 0.13 * level, pan=-0.2)
                perc.add(shaker(), b + 0.25, 0.10 * level, pan=-0.35)
                perc.add(shaker(), b + 0.75, 0.14 * level, pan=-0.35)
            if bar % 2 == 1:
                drums.add(hat(open_=True), b0 + bar * 4 + 3.5, 0.2 * level, pan=0.25)
                perc.add(rim(), b0 + bar * 4 + 2.75, 0.3 * level, pan=0.4)

    def fill(b_end, n=8, span=2.0, g0=0.12, g1=0.5):
        for i in range(n):
            drums.add(snare(), b_end - span + span * i / n, g0 + (g1 - g0) * (i / (n - 1)) ** 1.5, pan=0.1 - 0.2 * (i % 2))

    # intro: shaker + rim from frame 0, kick enters bar 3
    for b in np.arange(0, 8, 0.5):
        perc.add(shaker(), b + 0.25, 0.13, pan=-0.3)
    for b in (1, 3, 5, 7):
        perc.add(rim(), b, 0.3, pan=0.35)
    groove(8, 2, level=0.8, clap_on=False)
    fill(16, n=10, span=2.0)
    groove(16, 8)                                   # chapters 1-4
    groove(56, 2, level=0.85, clap_on=False)        # chapter 6: back in
    fill(64, n=12, span=2.0)
    groove(64, 4, busy=True)                        # chapters 7-8
    groove(80, 4, busy=True)                        # chapters 9-10 (G)
    fill(96, n=12, span=2.0, g1=0.6)
    groove(96, 4, busy=True, level=1.05)            # finale
    fill(112, n=8, span=1.0, g1=0.6)
    # a crash on every chapter's downbeat; the bigger ones on phrase starts
    for i, b in enumerate(range(16, 97, 8)):
        drums.add(crash(1.4 if i % 2 == 0 else 0.9), b, 0.20 if i % 2 == 0 else 0.11, pan=0.15 if i % 2 else -0.15)
    for b, g in ((0, 0.16), (64, 0.24), (80, 0.26), (96, 0.3), (112, 0.34), (120, 0.2)):
        drums.add(crash(2.2), b, g)
    # end card: kick + sub on the two last hits
    for b in (112, 120):
        drums.add(kick(), b, 1.0)
        fx.add(sub_drop(1.4, 68, 34), b, 0.5)
    for b in (48,):
        fx.add(sub_drop(1.6, 60, 30), b, 0.42)

    # ---------------- bass
    def bassline(b0, bar, level=1.0, busy=False):
        _, root, fifth = chord_for_bar(bar)
        octv = tr(root, 12)
        pat = [(0, root, .45), (0.75, root, .2), (1.5, octv, .22), (2, root, .4), (2.75, root, .2), (3, fifth, .24), (3.5, octv, .22)]
        if busy:
            pat += [(1.0, octv, .18), (2.5, octv, .18)]
        for off, nt, ln in pat:
            bass.add(bass_note(nt, T(ln), 1100), b0 + off, 0.5 * level)

    for bar in range(2, 4):
        bassline(bar * 4, bar, 0.85)
    for bar in range(4, 12):
        bassline(bar * 4, bar)
    for bar in (12, 13):                             # chapter 5: one long note a bar
        bass.add(bass_note(chord_for_bar(bar)[1], T(3.6), 500), bar * 4, 0.36)
    for bar in range(14, 16):
        bassline(bar * 4, bar, 0.9)
    for bar in range(16, 28):
        bassline(bar * 4, bar, busy=True)
    for bar, ln in ((28, 3.8), (29, 3.8), (30, 7.5)):
        bass.add(bass_note(chord_for_bar(bar)[1], T(ln), 700), bar * 4, 0.5)

    # ---------------- keys: a soft pad a bar, FM stabs on the off-beats
    for bar in range(0, 32):
        notes, _, _ = chord_for_bar(bar)
        b0 = bar * 4
        if bar >= 31:
            continue
        hold = 7.6 if bar == 30 else 3.9
        soft = bar in (12, 13)
        if bar < 28 or bar in (28, 29, 30):
            keysb.add(pad_chord([tr(n, -12) for n in notes[:3]] + notes[2:], T(hold), (500, 1500) if not soft else (400, 900),
                                attack=0.05, release=0.3), b0, 0.16 if not soft else 0.2)
        if soft:
            keysb.add(keys(notes, T(4.2)), b0, 0.3)
            keysb.add(keys([notes[0], notes[2]], T(2.2)), b0 + 2, 0.14)
        elif 2 <= bar < 28:
            for off in (0.5, 1.5, 2.5, 3.5):
                keysb.add(stab(notes, 0.2), b0 + off, 0.16, pan=-0.2)
            if bar >= 16:
                keysb.add(stab(notes, 0.16), b0 + 3.25, 0.1, pan=-0.2)
        elif bar < 2:
            keysb.add(keys(notes, T(4.0)), b0, 0.24)
        else:
            keysb.add(keys(notes, T(hold + 0.5)), b0, 0.34)

    # pluck arpeggios: the sparkle on top, from chapter 3 on
    def arp(b0, bar, level=1.0):
        notes, _, _ = chord_for_bar(bar)
        seq = [notes[0], notes[2], notes[3] if len(notes) > 3 else notes[1], tr(notes[0], 12), notes[2], notes[1], notes[2], tr(notes[1], 12)]
        for i, nt in enumerate(seq):
            keysb.add(pluck([nt], 0.2, 2600), b0 + i * 0.5 + 0.0, 0.085 * level, pan=0.45 - 0.9 * (i % 2))

    for bar in list(range(8, 12)) + list(range(14, 28)):
        arp(bar * 4, bar, 0.8 if bar < 16 else 1.0)

    # ---------------- lead: kalimba states the theme, whistle doubles it once the groove is in
    def phrase(notes, b0, semis=0, kal=0.34, whi=0.0, glk=0.0):
        for off, nt, ln in notes:
            nt2 = tr(nt, semis)
            if kal:
                lead.add(kalimba(nt2, 0.9), b0 + off, kal, pan=0.18)
            if whi:
                lead.add(whistle(tr(nt2, 12), T(ln) * 0.95), b0 + off, whi, pan=-0.12)
            if glk:
                lead.add(glock(tr(nt2, 12), 1.4), b0 + off, glk, pan=0.3)

    phrase(THEME, 0, kal=0.38)                                   # intro: the theme, alone
    phrase(THEME, 16, kal=0.30, whi=0.15)                        # ch 1-2
    phrase(ANSWER, 32, kal=0.30, whi=0.15)                       # ch 3-4
    # ch 5: half-time, glock only, first half of the theme
    for off, nt, ln in THEME[:10]:
        lead.add(glock(tr(nt, 12), 2.0), 48 + off, 0.2, pan=0.25)
        lead.add(kalimba(nt, 1.2), 48 + off, 0.16, pan=-0.2)
    phrase(THEME[10:], 48, kal=0.30, whi=0.13)                   # ch 6: second half picks up
    phrase(ANSWER, 64, kal=0.28, whi=0.16, glk=0.05)             # ch 7-8
    phrase(THEME, 80, semis=2, kal=0.30, whi=0.18, glk=0.07)     # ch 9-10 (G)
    phrase(ANSWER, 96, semis=2, kal=0.32, whi=0.20, glk=0.09)    # finale
    # end card: the theme's first bar as a slow answer, then the last ding
    for off, nt in ((0, "B5"), (1, "D6"), (1.5, "E6"), (2, "G6"), (4, "E6"), (5, "D6"), (6, "B5")):
        lead.add(glock(nt, 2.4), 112 + off, 0.2, pan=0.2)
        lead.add(kalimba(tr(nt, -12), 1.4), 112 + off, 0.2, pan=-0.2)
    for i, nt in enumerate(("G5", "B5", "D6", "F#6", "A6", "D7")):
        lead.add(glock(nt, 3.0), 120 + i * 0.125, 0.16, pan=-0.4 + 0.16 * i)

    # ---------------- air + transitions
    air.add(ocean(T(18), 250, 2200), 0, 0.10)
    air.add(ocean(T(10), 300, 2600), 47, 0.11)                   # the library, then out to sea
    air.add(ocean(T(20), 250, 2400), 111, 0.12)
    fx.add(horn(1.5), 0, 0.5)                                    # the houseboat's horn opens the film
    fx.add(horn(1.1, ("F2", "C3")), 62, 0.3)                     # and sounds as they sail out
    fx.add(horn(2.4, ("G2", "D3")), 120, 0.42)                   # and home
    fx.add(riser(T(4)), 12, 0.2)
    fx.add(riser(T(4)), 60, 0.2)
    fx.add(riser(T(4)), 92, 0.24)
    fx.add(riser(T(2)), 110, 0.2)
    fx.add(whale(T(5.5), 311.0), 72.3, 0.2)                      # chapter 8
    fx.add(whale(T(3.0), 392.0), 76.6, 0.1, pan=0.4)

    # ---------------- mix
    kick_beats = [b for b in range(8, 112) if not (48 <= b < 56)] + [112, 120]
    pump = sidechain([T(b) for b in kick_beats], bass.x.shape[1], 0.42, 0.11)
    ir = reverb_ir(1.8, 0.42)
    wet_src = lead.x * 0.5 + keysb.x * 0.3 + perc.x * 0.08 + fx.x * 0.25
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[: wet_src.shape[1]] for c in range(2)])
    tonal = bass.x * pump * 0.85 + keysb.x * pump * 0.9 + lead.x * 0.95 + wet * 0.5
    rhythm = drums.x * 0.8 + perc.x * 0.8
    # chapter 8 (beats 72-80) goes under water: the bed is low-passed, then surfaces into chapter 9
    full = tonal + rhythm
    under = np.stack([filt(ch, "lowpass", 620, 4) for ch in full])
    t_all = np.arange(full.shape[1]) / SR
    b_all = t_all / BEAT
    k = np.clip((b_all - 72.0) / 0.5, 0, 1) * np.clip((79.6 - b_all) / 1.6, 0, 1)
    k = k * 0.86
    bed = full * (1 - k) + under * k * 1.25 + fx.x * 0.75 + air.x
    bed = np.stack([filt(ch, "highpass", 28) for ch in bed])[:, :N]
    bed /= np.abs(bed).max() + 1e-9
    bed *= 0.5
    fade = int(1.2 * SR)
    bed[:, -fade:] *= np.linspace(1, 0, fade) ** 1.5
    sf.write(HERE / "music.wav", bed.T, SR, subtype="PCM_24")

    grid_src = (drums.x + perc.x * 0.6)[:, :N].mean(axis=0)
    grid = measure_beats(grid_src, SR, BPM, n_beats=int(DUR / BEAT) + 1)
    grid.update({"designed_bpm": BPM, "downbeats": grid["beats"][::4],
                 "sections": {"intro": [0, 16], "ch1": [16, 24], "ch2": [24, 32], "ch3": [32, 40], "ch4": [40, 48],
                              "ch5": [48, 56], "ch6": [56, 64], "ch7": [64, 72], "ch8": [72, 80], "ch9": [80, 88],
                              "ch10": [88, 96], "finale": [96, 112], "end": [112, 130]},
                 "source": "sailing/audio/score.py drum + perc stems, librosa beat_track + onsets, linear fit"})
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print(f"beats: {grid['bpm']} bpm, offset {grid['offset'] * 1000:.1f} ms, "
          f"{grid['fit_inliers']}/{len(grid['detected'])} inliers, fit rms {grid['fit_residual_ms']} ms")
    print(f"music.wav {DUR}s, peak {np.abs(bed).max():.2f}")


if __name__ == "__main__":
    main()
