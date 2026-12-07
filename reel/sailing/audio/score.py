# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""Score for the 航進人海 promo reel, the gentle cut: felt piano, music box and a warm pad.

    MOTION_REEL_SKILL=<skill> uv run sailing/audio/score.py

84 BPM, 4/4, 31 bars (88.6 s). F major, lifting to G major for the last two chapters and the finale.
One chapter of the game = 2 bars; the royal-road progression (IV - V - iii - vi) turns once every two
chapters. Nothing slams: no crashes, no risers, no side-chain; the pulse is a shaker and a soft kick.

  bars  1-4   intro: far horn, sea air, the theme alone on piano       beats   0-16
  bars  5-12  chapters 1-4: lullaby figure, music box takes the theme   beats  16-48
  bars 13-14  chapter 5: piano chords and a high music box, no pulse   beats  48-56
  bars 15-16  chapter 6: sails out, the figure returns                 beats  56-64
  bars 17-20  chapters 7-8: a hummed line joins; ch 8 goes under water beats  64-80
  bars 21-24  chapters 9-10: key lift to G                             beats  80-96
  bars 25-28  finale: fullest, still soft                              beats  96-112
  bars 29-31  end card: three chords ring out                          beats 112-124

Writes <film>/audio/music.wav and <film>/beats.json (grid measured on a click stem that is not in the mix).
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
BPM = 84
BEAT = 60 / BPM
DUR = 124 * 60 / 84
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


def felt(note, length=2.4, soft=0.5):
    """Felt piano: a few slightly stretched partials, a muffled hammer, no bite."""
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = np.zeros(n)
    for k, (a, d) in enumerate([(1.0, 1.5), (0.46, 1.0), (0.2, 0.62), (0.09, 0.4), (0.04, 0.26)], start=1):
        fk = k * f * np.sqrt(1 + 0.0005 * k * k)
        x += a * np.sin(2 * np.pi * fk * t + rng.uniform(0, 6.28)) * np.exp(-t / (d * (220 / f) ** 0.35))
    hammer = filt(rng.standard_normal(n) * np.exp(-t / 0.007), "bandpass", [350, 1900]) * 0.06
    x = (x + hammer) * (1 - np.exp(-t / 0.007))
    x = filt(x, "lowpass", 1900 + 2200 * soft, 2)
    return x * np.clip((length - t) / 0.2, 0, 1)


def brush():
    n = int(0.16 * SR)
    t = tvec(n)
    return filt(rng.standard_normal(n), "bandpass", [2200, 7000]) * np.exp(-((t - 0.04) / 0.035) ** 2)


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
    return [up(FM), up(BB), up(FM), up(FM)][min(bar, 31) - 28]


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
    perc, bass, pno, padb, lead, fx, air, click = (Bus(DUR, BPM) for _ in range(8))
    NB = 124
    for b in range(NB):                              # the grid is measured on this; it never reaches the mix
        click.add(rim(), b, 0.6)

    # ---------------- pulse: a shaker, a brush on two and four, a heartbeat kick. Never in chapter 5 or the end.
    def pulse(b0, bars, level=1.0, kick_on=False, brush_on=True):
        for bar in range(bars):
            for q in range(4):
                b = b0 + bar * 4 + q
                perc.add(shaker(), b + 0.5, 0.055 * level, pan=-0.3)
                if q % 2 == 0:
                    perc.add(shaker(), b + 0.75, 0.03 * level, pan=0.3)
                if brush_on and q in (1, 3):
                    perc.add(brush(), b, 0.07 * level, pan=0.12)
            if kick_on:
                perc.add(kick(soft=True), b0 + bar * 4, 0.36 * level)
                perc.add(kick(soft=True), b0 + bar * 4 + 2.5, 0.22 * level)

    pulse(16, 4, 0.8, brush_on=False)                # chapters 1-2
    pulse(32, 4, 1.0, kick_on=True)                  # chapters 3-4
    pulse(56, 2, 0.8)                                # chapter 6
    pulse(64, 4, 1.0, kick_on=True)                  # chapters 7-8
    pulse(80, 4, 1.0, kick_on=True)                  # chapters 9-10
    pulse(96, 4, 1.1, kick_on=True)                  # finale

    # ---------------- piano: a lullaby figure, one chord a bar
    def figure(bar, level=1.0):
        notes, root, _ = chord_for_bar(bar)
        b0 = bar * 4
        top = notes[3] if len(notes) > 3 else tr(notes[0], 12)
        seq = [(0, tr(root, 12), .30), (0.5, notes[0], .13), (1, notes[2], .17), (1.5, notes[1], .12),
               (2, top, .19), (2.5, notes[2], .12), (3, notes[1], .15), (3.5, notes[2], .11)]
        for off, nt, g in seq:
            pno.add(felt(nt, 2.6, 0.4), b0 + off, g * level, pan=-0.2 + 0.4 * ((off * 2) % 2))

    def rolled(bar, hold, level=1.0, b0=None):
        notes, root, _ = chord_for_bar(bar)
        b0 = bar * 4 if b0 is None else b0
        for i, nt in enumerate([tr(root, 12)] + list(notes)):
            pno.add(felt(nt, T(hold), 0.5), b0 + i * 0.07, 0.2 * level, pan=-0.2 + 0.1 * i)

    for bar in (2, 3):
        rolled(bar, 4.2, 0.8)
    for bar in list(range(4, 12)) + list(range(14, 28)):
        figure(bar, 0.85 if bar < 8 else 1.0)
    for bar in (12, 13):                             # chapter 5: just the chords
        rolled(bar, 4.4)
    rolled(28, 4.4, 1.1)
    rolled(29, 4.4, 1.0)
    rolled(30, 8.0, 1.1)

    # ---------------- bass: one long soft note a bar
    for bar in range(4, 28):
        if bar in (12, 13):
            continue
        _, root, fifth = chord_for_bar(bar)
        bass.add(bass_note(root, T(3.6), 380), bar * 4, 0.34)
        if bar >= 16:
            bass.add(bass_note(fifth, T(0.9), 380), bar * 4 + 3, 0.16)
    for bar, ln in ((28, 3.9), (29, 3.9), (30, 7.0)):
        bass.add(bass_note(chord_for_bar(bar)[1], T(ln), 340), bar * 4, 0.3)

    # ---------------- pad: slow, low, always there after the first two bars
    for bar in range(2, 31):
        notes, _, _ = chord_for_bar(bar)
        hold = 8.0 if bar == 30 else 4.3
        full = bar >= 20
        padb.add(pad_chord([tr(n, -12) for n in notes[:3]] + (notes[2:] if full else []), T(hold), (300, 1000 if not full else 1300),
                           attack=0.6, release=0.9), bar * 4, 0.15 if not full else 0.17)

    # ---------------- the theme: piano alone, then the music box, then a hummed line under it
    def phrase(notes, b0, semis=0, box=0.0, pn=0.0, hum=0.0):
        for off, nt, ln in notes:
            nt2 = tr(nt, semis)
            if box:
                lead.add(glock(tr(nt2, 12), 2.0), b0 + off, box * 0.55, pan=0.22)
                lead.add(kalimba(nt2, 1.3), b0 + off, box, pan=0.1)
            if pn:
                lead.add(felt(nt2, max(1.4, T(ln) * 2.2), 0.7), b0 + off, pn, pan=-0.15)
            if hum:
                lead.add(whistle(nt2, T(ln) * 0.98, vib=4.6), b0 + off, hum, pan=-0.1)

    phrase(THEME, 0, pn=0.34)                                     # intro
    phrase(THEME, 16, box=0.20, pn=0.10)                          # ch 1-2
    phrase(ANSWER, 32, box=0.20, pn=0.12)                         # ch 3-4
    for off, nt, ln in THEME[:10]:                                # ch 5: the music box, high and slow
        lead.add(glock(tr(nt, 12), 2.6), 48 + off, 0.16, pan=0.25)
    phrase(THEME[10:], 48, box=0.20, pn=0.12)                     # ch 6
    phrase(ANSWER, 64, box=0.18, pn=0.10, hum=0.07)               # ch 7-8
    phrase(THEME, 80, semis=2, box=0.20, pn=0.12, hum=0.09)       # ch 9-10 (G)
    phrase(ANSWER, 96, semis=2, box=0.22, pn=0.14, hum=0.11)      # finale
    for off, nt in ((0, "B5"), (1, "D6"), (1.5, "E6"), (2, "G6"), (4, "E6"), (5, "D6"), (6, "B5")):   # end: the theme's first bar, answered
        lead.add(glock(nt, 2.8), 112 + off, 0.15, pan=0.2)
        lead.add(felt(tr(nt, -12), 2.6, 0.7), 112 + off, 0.16, pan=-0.15)
    for i, nt in enumerate(("G5", "B5", "D6", "F#6", "A6", "D7")):                                   # and one last sparkle
        lead.add(glock(nt, 3.4), 120 + i * 0.16, 0.13, pan=-0.4 + 0.16 * i)

    # ---------------- air
    air.add(ocean(T(18), 250, 2200), 0, 0.11)
    air.add(ocean(T(18), 300, 2400), 47, 0.10)                    # the library, then out to sea
    air.add(ocean(T(14), 250, 2200), 110.5, 0.12)
    fx.add(horn(2.2), 0, 0.26)                                    # the houseboat's horn, from far off
    fx.add(horn(1.6, ("F2", "C3")), 62, 0.16)
    fx.add(horn(2.8, ("G2", "D3")), 116, 0.2)
    fx.add(whale(T(5.5), 311.0), 72.3, 0.2)                       # chapter 8
    fx.add(whale(T(3.0), 392.0), 76.6, 0.1, pan=0.4)

    # ---------------- mix
    ir = reverb_ir(2.6, 0.5)
    wet_src = lead.x * 0.6 + pno.x * 0.4 + padb.x * 0.2 + perc.x * 0.1 + fx.x * 0.3
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[: wet_src.shape[1]] for c in range(2)])
    full = bass.x * 0.8 + pno.x * 0.95 + padb.x + lead.x * 0.9 + wet * 0.55 + perc.x * 0.8
    # chapter 8 (beats 72-80) goes under water: the bed is low-passed, then surfaces into chapter 9
    under = np.stack([filt(ch, "lowpass", 620, 4) for ch in full])
    b_all = np.arange(full.shape[1]) / SR / BEAT
    k = np.clip((b_all - 72.0) / 0.5, 0, 1) * np.clip((79.6 - b_all) / 1.6, 0, 1) * 0.86
    bed = full * (1 - k) + under * k * 1.25 + fx.x * 0.75 + air.x
    bed = np.stack([filt(ch, "highpass", 28) for ch in bed])[:, :N]
    bed = np.stack([filt(ch, "lowpass", 9500, 2) for ch in bed])     # take the edge off the top
    bed /= np.abs(bed).max() + 1e-9
    bed *= 0.5
    fin = int(0.4 * SR)
    bed[:, :fin] *= np.linspace(0, 1, fin) ** 0.7
    fade = int(2.6 * SR)
    bed[:, -fade:] *= np.linspace(1, 0, fade) ** 1.5
    sf.write(HERE / "music.wav", bed.T, SR, subtype="PCM_24")

    grid_src = click.x[:, :N].mean(axis=0)
    grid = measure_beats(grid_src, SR, BPM, n_beats=NB + 1)
    grid.update({"designed_bpm": BPM, "downbeats": grid["beats"][::4],
                 "sections": {"intro": [0, 16], "ch1": [16, 24], "ch2": [24, 32], "ch3": [32, 40], "ch4": [40, 48],
                              "ch5": [48, 56], "ch6": [56, 64], "ch7": [64, 72], "ch8": [72, 80], "ch9": [80, 88],
                              "ch10": [88, 96], "finale": [96, 112], "end": [112, 124]},
                 "source": "sailing/audio/score.py click stem (not in the mix), librosa beat_track + onsets, linear fit"})
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print(f"beats: {grid['bpm']} bpm, offset {grid['offset'] * 1000:.1f} ms, "
          f"{grid['fit_inliers']}/{len(grid['detected'])} inliers, fit rms {grid['fit_residual_ms']} ms")
    print(f"music.wav {DUR:.2f}s, peak {np.abs(bed).max():.2f}")


if __name__ == "__main__":
    main()
