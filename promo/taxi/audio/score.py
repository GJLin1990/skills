# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""Score for the 計程留聲車 promo film.

    MOTION_REEL_SKILL=<skill> uv run taxi/audio/score.py

160 BPM, 4/4, 66 bars = 264 beats = 99.0 s (+1 s ring-out). C major on the "royal road"
(F G Em Am | F G C C7), a funk vamp for the driving mechanics, four-on-the-floor for the mod
shop, a half-time A-minor storm for the typhoon arc, then a lift to D major for the last ride.

The click that opens the film and waits at the red light is the game's own turn-signal:
1500 Hz / 1150 Hz square blips, one toggle every 0.37 s, which is one beat at 160 BPM.

Writes taxi/audio/music.wav and taxi/beats.json (grid measured on the drum stem).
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
    user = Path.home() / ".claude/skills/motion-reel"
    if (user / "scripts/dsp.py").exists():
        return user
    found = sorted((Path.home() / ".claude/plugins").glob("**/skills/motion-reel/scripts/dsp.py"))
    if found:
        return found[-1].parent.parent
    sys.exit("can't find the motion-reel skill: set MOTION_REEL_SKILL to the folder that holds its SKILL.md")


sys.path.insert(0, str(_skill_dir() / "scripts"))
from dsp import *  # noqa: E402,F403

HERE = Path(__file__).resolve().parent
FILM = HERE.parent
BPM = 160
BEAT = 60 / BPM
BARS = 66
NB = BARS * 4
DUR = 100.0
N = int(SR * DUR)
seed(20261207)

SECTIONS = {"intro": [0, 16], "title": [16, 32], "ch01_04": [32, 64], "drive": [64, 96], "ch05_08": [96, 128],
            "mod": [128, 152], "ch09_11": [152, 176], "typhoon": [176, 224], "finale": [224, 248], "end": [248, 264]}


def T(beats):
    return beats * BEAT


# ---------------------------------------------------------------- instruments written for this film

def snare(tight=False):
    n = int(0.3 * SR)
    t = tvec(n)
    body = np.sin(2 * np.pi * (185 + 60 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.07)
    wires = filt(rng.standard_normal(n), "bandpass", [1400, 8000]) * np.exp(-t / (0.06 if tight else 0.11))
    return np.tanh(1.5 * (body * 0.7 + wires * 0.8)) * (1 - np.exp(-t / 0.0008))


def tom(f0=110):
    n = int(0.4 * SR)
    t = tvec(n)
    f = f0 * (1 + 0.5 * np.exp(-t / 0.03))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.16) * (1 - np.exp(-t / 0.001))


def shaker():
    n = int(0.06 * SR)
    t = tvec(n)
    return filt(rng.standard_normal(n), "bandpass", [5000, 11000]) * np.exp(-((t - 0.018) / 0.012) ** 2)


def tick(f=1500.0, length=0.016):
    """The taxi's turn-signal relay: a short square blip (1500 Hz on, 1150 Hz off)."""
    n = int(0.05 * SR)
    t = tvec(n)
    x = np.sign(np.sin(2 * np.pi * f * t)) * np.exp(-t / length) * (1 - np.exp(-t / 0.0004))
    return filt(x, "lowpass", 6500)


def bell(note, length=1.4):
    """Meter chime: a few inharmonic sine partials."""
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (d * length))
            for r, a, d in ((1, 1.0, 0.32), (2.0, 0.35, 0.2), (2.76, 0.4, 0.14), (5.4, 0.18, 0.07)))
    return x * (1 - np.exp(-t / 0.001)) * 0.6


def lead(note, length):
    """Soft whistle-flute lead with a late vibrato."""
    n = int((length + 0.12) * SR)
    t = tvec(n)
    f = hz(note)
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.14) / 0.15, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    x = np.sin(ph) + 0.28 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph + 0.4)
    breath = filt(rng.standard_normal(n), "bandpass", [f * 1.8, f * 3.2]) * 0.05
    env = np.minimum(1 - np.exp(-t / 0.012), 1) * np.clip((length + 0.1 - t) / 0.1, 0, 1) * (0.75 + 0.25 * np.exp(-t / 0.25))
    return (x + breath) * env * 0.55


def brass(notes, length, cutoff=2600):
    """Bright chord stab."""
    n = int(length * SR)
    t = tvec(n)
    x = sum(saw(hz(nt), n, phase0=rng.uniform()) + saw(hz(nt) * 1.006, n, phase0=rng.uniform()) for nt in notes)
    x = sweep_filter(x, 500 + cutoff * (0.35 + 0.65 * np.exp(-t / 0.12)), "lowpass", 1.1)
    return x * adsr(n, 0.008, 0.16, 0.55, 0.05) / len(notes) * 0.7


def shutter():
    """Camera shutter: two mechanical clicks."""
    n = int(0.16 * SR)
    t = tvec(n)
    x = np.zeros(n)
    for d, g in ((0.0, 1.0), (0.055, 0.75)):
        m = t >= d
        x[m] += g * rng.standard_normal(m.sum()) * np.exp(-(t[m] - d) / 0.006)
    return filt(x, "bandpass", [1800, 9000])


def clang():
    """Lamp-post impact: detuned metal partials over a thud."""
    n = int(1.1 * SR)
    t = tvec(n)
    x = sum(a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t / d)
            for f, a, d in ((212, 1.0, 0.28), (497, 0.6, 0.22), (733, 0.5, 0.35), (1180, 0.35, 0.18), (1671, 0.22, 0.12)))
    return x * (1 - np.exp(-t / 0.0006)) * 0.5


def thunder(length=3.2):
    n = int(length * SR)
    t = tvec(n)
    x = filt(rng.standard_normal(n), "lowpass", 180, 4) * 6
    roll = 0.55 + 0.45 * np.sin(2 * np.pi * 3.1 * t + 1.0) * np.exp(-t / 1.2)
    return np.tanh(x * np.exp(-t / (length * 0.33)) * roll * (1 - np.exp(-t / 0.01)))


def wind(length, lo=300, hi=1400):
    n = int(length * SR)
    p = np.linspace(0, 1, n)
    fc = lo + (hi - lo) * (0.5 + 0.5 * np.sin(2 * np.pi * (p * 2.3 + 0.2)) * np.sin(2 * np.pi * p * 0.9 + 1))
    x = sweep_filter(rng.standard_normal(n), fc, "bandpass", 2.2)
    return x * np.sin(np.pi * p) ** 0.6


def brake(length):
    """A falling tone for the stop at the red light."""
    n = int(length * SR)
    p = np.linspace(0, 1, n)
    f = 392 * (0.25 ** p)
    x = saw(f, n) * 0.5 + np.sin(2 * np.pi * np.cumsum(f * 0.5) / SR) * 0.6
    return sweep_filter(x, 1800 * (0.2 ** p), "lowpass", 0.9) * (1 - p) ** 0.5 * np.minimum(1, p * 40)


def tr(note, semis):
    return note_name(midi(note) + semis)


# ---------------------------------------------------------------- harmony (one chord per bar)

CH = {
    "F": (["F3", "A3", "C4", "E4"], "F1"), "G": (["G3", "B3", "D4", "E4"], "G1"), "Em": (["E3", "G3", "B3", "D4"], "E1"),
    "Am": (["A3", "C4", "E4", "G4"], "A1"), "C": (["G3", "C4", "E4", "G4"], "C2"), "C7": (["G3", "Bb3", "C4", "E4"], "C2"),
    "Dm": (["F3", "A3", "C4", "D4"], "D2"), "G7": (["F3", "G3", "B3", "D4"], "G1"), "D7": (["F#3", "A3", "C4", "E4"], "D2"),
    "E7": (["E3", "G#3", "B3", "D4"], "E1"), "A7": (["G3", "A3", "C#4", "E4"], "A1"),
}


def up2(c):
    notes, root = CH[c]
    return [tr(n, 2) for n in notes], tr(root, 2)


ROAD = ["F", "G", "Em", "Am", "F", "G", "C", "C7"]
BAR = {}
for i, c in enumerate(["F", "G", "Em", "Am", "F", "G", "C", "C"]):
    BAR[i] = CH[c]                                   # intro + title
for i, c in enumerate(ROAD):
    BAR[8 + i] = CH[c]                               # chapters 01-04
    BAR[24 + i] = CH[c]                              # chapters 05-08
for i, c in enumerate(["Dm", "G7", "Dm", "G7", "Dm", "Dm", "G7", "G7"]):
    BAR[16 + i] = CH[c]                              # driving mechanics
for i, c in enumerate(["Am", "D7", "F", "G", "Am", "G"]):
    BAR[32 + i] = CH[c]                              # mod shop
for i, c in enumerate(["F", "G", "Em", "Am", "Dm", "G"]):
    BAR[38 + i] = CH[c]                              # chapters 09-11
for i, c in enumerate(["Am", "Am", "F", "E7", "Am", "F", "Dm", "E7", "F", "G", "Am", "A7"]):
    BAR[44 + i] = CH[c]                              # typhoon arc
for i, c in enumerate(["F", "G", "Em", "Am", "F", "G", "C", "C", "C", "C"]):
    BAR[56 + i] = up2(c)                             # last ride + end card, a whole step up

MEL_A = [(0, "C5", 1), (1, "A4", .5), (1.5, "C5", .5), (2, "F5", 1.5), (3.5, "E5", .5),
         (4, "D5", 1), (5, "B4", .5), (5.5, "D5", .5), (6, "G5", 1.5), (7.5, "E5", .5),
         (8, "E5", 1), (9, "B4", .5), (9.5, "E5", .5), (10, "G5", 1), (11, "E5", .5), (11.5, "D5", .5),
         (12, "C5", 1.5), (13.5, "B4", .5), (14, "A4", 1.5),
         (16, "A4", .5), (16.5, "C5", .5), (17, "F5", 1), (18, "A5", 1), (19, "G5", .5), (19.5, "F5", .5),
         (20, "G5", 1), (21, "D5", .5), (21.5, "G5", .5), (22, "B5", 1.5), (23.5, "A5", .5),
         (24, "G5", 1), (25, "E5", .5), (25.5, "G5", .5), (26, "C6", 2),
         (28, "E5", .5), (28.5, "G5", .5), (29, "Bb5", 1), (30, "A5", .5), (30.5, "G5", .5), (31, "E5", .75)]
MEL_C = [(0, "A5", 1.5), (1.5, "G5", .5), (2, "F5", 1), (3, "C5", 1),
         (4, "B4", .5), (4.5, "D5", .5), (5, "G5", 1.5), (6.5, "F5", .5), (7, "D5", 1),
         (8, "E5", 1.5), (9.5, "D5", .5), (10, "B4", 1), (11, "G4", 1),
         (12, "A4", .5), (12.5, "C5", .5), (13, "E5", 1.5), (14.5, "D5", .5), (15, "C5", 1),
         (16, "D5", 1), (17, "F5", 1), (18, "A5", 1.5), (19.5, "G5", .5),
         (20, "G5", 1), (21, "B5", 1), (22, "D6", 2)]
MEL_STORM = [(0, "E5", 2), (2, "C5", 1), (3, "D5", 1), (4, "E5", 3), (7, "G5", 1),
             (8, "A5", 2), (10, "G5", 1), (11, "F5", 1), (12, "E5", 2), (14, "G#5", 2)]
MEL_AFTER = [(0, "C5", 1), (1, "F5", 1), (2, "A5", 2), (4, "B4", 1), (5, "D5", 1), (6, "G5", 2),
             (8, "A5", 1), (9, "B5", 1), (10, "C#6", 1), (11, "D6", .5), (11.5, "E6", .5), (12, "E6", 3.5)]
MEL_END = [(0, "A5", 1), (1, "F#5", .5), (1.5, "A5", .5), (2, "D6", 2), (4, "F#5", .5), (4.5, "A5", .5), (5, "D6", 1),
           (6, "F#6", 2), (8, "E6", .5), (8.5, "D6", .5), (9, "A5", 1), (10, "B5", 1), (11, "C#6", 1), (12, "D6", 4)]


def main():
    drums, perc, bass, chords, mel, fx = (Bus(DUR, BPM) for _ in range(6))

    def bar_kind(b):
        if b < 2: return "ticks"
        if b < 4: return "build"
        if b < 16: return "full"
        if b < 19: return "funk"
        if b < 24: return "scene"          # red light / camera / lamp post: hand-placed below
        if b < 32: return "full"
        if b < 38: return "disco"
        if b < 44: return "full"
        if b < 48: return "half"
        if b < 52: return "storm"
        if b < 54: return "calm"
        if b < 56: return "lift"
        if b < 62: return "full"
        return "end"

    kicks = []

    def K(beat, g=0.95):
        drums.add(kick(), beat, g)
        kicks.append(T(beat))

    for b in range(BARS):
        kind, o = bar_kind(b), b * 4
        notes, root = BAR[b]
        last_of_phrase = b in (7, 15, 31, 37, 43, 61)
        # ---- drums
        if kind == "ticks":
            for q in range(4):
                perc.add(tick(1500 if q % 2 == 0 else 1150), o + q, 0.5, pan=0.2 if q % 2 else -0.2)
            if b == 0:
                K(o, 1.0)
        elif kind == "build":
            for q in range(4):
                K(o + q, 0.6 + 0.08 * q + 0.1 * (b - 2))
                perc.add(tick(1500 if q % 2 == 0 else 1150), o + q, 0.4, pan=0.2 if q % 2 else -0.2)
                drums.add(hat(), o + q + 0.5, 0.16, pan=0.25)
            if b == 3:
                for i in range(16):
                    drums.add(snare(True), o + i * 0.25, 0.12 + 0.045 * i, pan=-0.05)
        elif kind == "full":
            for q in (0, 1.5, 2) + ((2.75,) if b % 2 else ()):
                K(o + q, 0.95 if q in (0, 2) else 0.7)
            for q in (1, 3):
                drums.add(snare(), o + q, 0.62, pan=0.03)
                drums.add(clap(True), o + q, 0.2, pan=-0.06)
            for i in range(8):
                drums.add(hat(i == 7 and b % 2 == 1), o + i * 0.5, 0.22 if i % 2 == 0 else 0.13, pan=0.28)
            if b >= 56:
                for i in range(16):
                    drums.add(shaker(), o + i * 0.25, 0.1 if i % 4 else 0.16, pan=-0.3)
            if last_of_phrase:
                for i, f in enumerate((196, 196, 165, 165, 131, 131, 98, 98)):
                    drums.add(tom(f), o + 2 + i * 0.25, 0.35 + 0.04 * i, pan=-0.4 + 0.1 * i)
        elif kind == "funk":
            for q in (0, 0.75, 2, 2.5):
                K(o + q, 0.95 if q in (0, 2) else 0.72)
            for q in (1, 3):
                drums.add(snare(True), o + q, 0.6)
            for i in range(16):
                drums.add(hat(i == 14), o + i * 0.25, (0.2, 0.07, 0.14, 0.07)[i % 4], pan=0.3)
        elif kind == "disco":
            for q in range(4):
                K(o + q, 0.95)
                drums.add(hat(True), o + q + 0.5, 0.17, pan=0.3)
            for q in (1, 3):
                drums.add(clap(), o + q, 0.5, pan=-0.05)
                drums.add(snare(True), o + q, 0.3)
            for i in range(16):
                drums.add(shaker(), o + i * 0.25, 0.1 if i % 4 else 0.17, pan=-0.3)
            if last_of_phrase:
                for i in range(8):
                    drums.add(snare(True), o + 2 + i * 0.25, 0.2 + 0.05 * i)
        elif kind == "half":
            K(o, 1.0)
            K(o + 2.5, 0.6)
            drums.add(snare(), o + 2, 0.75)
            for i in range(4):
                drums.add(hat(), o + i + 0.5, 0.1, pan=0.3)
        elif kind == "storm":
            K(o, 1.0)
            K(o + 1.5, 0.7)
            K(o + 2.5, 0.75)
            drums.add(snare(), o + 2, 0.8)
            for i in range(8):
                drums.add(tom((98, 98, 131, 98, 110, 98, 147, 131)[i]), o + i * 0.5, 0.3 + (0.12 if i % 2 == 0 else 0), pan=-0.35 + 0.1 * i)
        elif kind == "lift":
            if b == 54:
                for q in range(4):
                    K(o + q, 0.5 + 0.1 * q)
                for i in range(8):
                    drums.add(snare(True), o + i * 0.5, 0.14 + 0.03 * i)
            else:
                for q in range(4):
                    K(o + q, 0.9)
                for i in range(16):
                    drums.add(snare(True), o + i * 0.25, 0.2 + 0.04 * i, pan=-0.05)
        elif kind == "end":
            if b == 62:
                K(o, 1.0)
                for q in (1, 3):
                    drums.add(snare(), o + q, 0.5)
                for q in (1.5, 2):
                    K(o + q, 0.75)
                for i in range(8):
                    drums.add(hat(), o + i * 0.5, 0.16, pan=0.28)
            elif b == 63:
                K(o, 0.95)
                K(o + 1.5, 0.7)
                drums.add(snare(), o + 1, 0.5)
                for i, f in enumerate((196, 196, 165, 165, 131, 131, 98, 98)):
                    drums.add(tom(f), o + 2 + i * 0.25, 0.35 + 0.04 * i, pan=-0.4 + 0.1 * i)
            elif b == 64:
                K(o, 1.0)
                drums.add(snare(), o + 1.5, 0.45)
                K(o + 2.5, 0.7)
                drums.add(snare(), o + 3, 0.55)
                drums.add(snare(True), o + 3.5, 0.45)
            else:
                K(o, 1.0)
        # ---- crashes on section starts, softer ride on every chapter (two bars)
        if b in (4, 8, 16, 24, 32, 38, 56, 62, 65):
            drums.add(crash(2.0), o, 0.36, pan=-0.1)
        elif kind == "full" and b % 2 == 0:
            drums.add(crash(1.0), o, 0.16, pan=0.2)

        # ---- bass
        if kind in ("full", "build"):
            pat = ((0, 0), (0.5, 0), (1, 12), (1.5, 0), (2, 0), (2.5, 12), (3, 0), (3.5, 7)) if kind == "full" else ((0, 0), (1, 0), (2, 0), (3, 0))
            for q, semi in pat:
                bass.add(bass_note(tr(root, semi + (12 if root[-1] == "1" else 0)), BEAT * 0.42, 1100), o + q, 0.6 if semi == 0 else 0.46)
        elif kind == "funk":
            for q, semi, ln in ((0, 0, .4), (0.75, 0, .2), (1.5, 12, .2), (1.75, 10, .2), (2, 0, .4), (2.75, 7, .2), (3.25, 10, .2), (3.5, 12, .25)):
                bass.add(bass_note(tr(root, semi + (12 if root[-1] == "1" else 0)), BEAT * ln * 2, 1500), o + q, 0.62)
        elif kind == "disco":
            for i in range(8):
                bass.add(bass_note(tr(root, (12 if i % 2 else 0) + (12 if root[-1] == "1" else 0)), BEAT * 0.4, 1300), o + i * 0.5, 0.6 if i % 2 == 0 else 0.48)
        elif kind in ("half", "storm"):
            bass.add(bass_note(root if root[-1] == "1" else tr(root, -12), BEAT * 2.4, 500), o, 0.8)
            bass.add(bass_note(root if root[-1] == "1" else tr(root, -12), BEAT * 1.2, 600), o + 2.5, 0.6)
            if kind == "storm":
                for i in range(8):
                    bass.add(bass_note(tr(root, 12 if root[-1] == "1" else 0), BEAT * 0.3, 800), o + i * 0.5, 0.3)
        elif kind == "calm":
            bass.add(bass_note(tr(root, 12), BEAT * 3.6, 500), o, 0.5)
        elif kind == "lift":
            for i in range(8):
                bass.add(bass_note(tr(root, 12), BEAT * 0.4, 700 + 120 * i), o + i * 0.5, 0.45 + 0.02 * i)
        elif kind == "end":
            if b < 65:
                for q, semi in ((0, 0), (1.5, 0), (2, 12), (3, 7)):
                    bass.add(bass_note(tr(root, semi), BEAT * 0.5, 1000), o + q, 0.58)
            else:
                bass.add(bass_note(root, T(4.0), 700), o, 0.7)

        # ---- chords
        if kind == "ticks":
            chords.add(pad_chord(notes, T(4.1), (500 + 250 * b, 800 + 300 * b), attack=0.2), o, 0.34)
        elif kind == "build":
            chords.add(pad_chord(notes, T(4.1), (1000 + 500 * (b - 2), 1900 + 900 * (b - 2)), attack=0.1), o, 0.36)
        elif kind == "full":
            chords.add(keys(notes, T(3.6)), o, 0.3, pan=-0.15)
            for q in (0, 1.5, 3):
                chords.add(brass(notes[1:], BEAT * 0.5, 2400 if b < 56 else 3000), o + q, 0.2 if q else 0.26, pan=0.2)
        elif kind == "funk":
            for q in (0.5, 1.75, 2.5, 3.75):
                chords.add(pluck(notes, 0.16, 3600), o + q, 0.3, pan=0.25 if q < 2 else -0.25)
            chords.add(keys(notes, T(1.6)), o + 2.5, 0.16, pan=-0.2)
        elif kind == "disco":
            for i in range(4):
                chords.add(brass(notes, BEAT * 0.3, 3200), o + i + 0.5, 0.22, pan=0.22 * (1 if i % 2 else -1))
            chords.add(pad_chord([tr(n, 12) for n in notes[1:]], T(4.1), 2200, attack=0.05), o, 0.14)
        elif kind in ("half", "storm"):
            chords.add(pad_chord(notes, T(4.2), (700, 1500) if kind == "half" else (1200, 2600), attack=0.25, release=0.5), o, 0.4)
            if kind == "storm":
                for i in range(16):
                    chords.add(pluck([tr(notes[i % len(notes)], 12)], 0.12, 2600), o + i * 0.25, 0.12, pan=0.5 * np.sin(i))
        elif kind == "calm":
            chords.add(pad_chord(notes, T(4.2), (900, 1700), attack=0.3, release=0.6), o, 0.34)
            for i in range(8):
                chords.add(keys([tr(notes[(i * 2) % len(notes)], 12)], T(1.2)), o + i * 0.5, 0.16, pan=0.4 * np.sin(i * 1.3))
        elif kind == "lift":
            chords.add(pad_chord(notes, T(4.1), (900 + 900 * (b - 54), 2400 + 2400 * (b - 54)), attack=0.1), o, 0.4)
        elif kind == "end":
            if b < 65:
                chords.add(keys(notes, T(3.6)), o, 0.3, pan=-0.15)
                for q in (0, 1.5, 3):
                    chords.add(brass(notes[1:], BEAT * 0.5, 3000), o + q, 0.22, pan=0.2)
            else:
                chords.add(brass(notes + [tr(notes[-1], 5)], T(3.2), 3400), o, 0.34)
                chords.add(pad_chord(notes, T(6.0), 2600, attack=0.02, release=1.6), o, 0.3)
                chords.add(keys([tr(n, 12) for n in notes], T(6.0)), o, 0.3)

    # ---- the hook: one chord hit under the first frame
    chords.add(brass(CH["F"][0] + ["A4", "C5"], T(1.6), 3400), 0, 0.3)
    fx.add(sub_drop(1.2, 80, 34), 0, 0.5)
    fx.add(riser(T(7.5)), 8.5, 0.24)
    fx.add(sub_drop(1.2, 76, 32), 16, 0.5)

    # ---- red light / camera / lamp post (bars 19-24, beats 76-96)
    o = 76
    for q in (0, 1.5, 2):
        K(o + q, 0.9 if q != 1.5 else 0.6)
    drums.add(snare(True), o + 1, 0.55)
    drums.add(snare(True), o + 3, 0.5)
    for i in range(8):
        drums.add(hat(), o + i * 0.5, 0.16, pan=0.3)
    for q, nt in ((0, "D3"), (1, "C3"), (2, "B2"), (3, "A2")):
        bass.add(bass_note(nt, BEAT * 0.8, 900), o + q, 0.6)
    fx.add(brake(T(3.6)), o + 0.4, 0.22)
    # stopped at the line (beats 80-84): only the turn-signal and a held chord
    for q in range(6):
        perc.add(tick(1500 if q % 2 == 0 else 1150), 80 + q, 0.5, pan=0.2 if q % 2 else -0.2)
    K(80, 0.9)
    chords.add(pad_chord(CH["Dm"][0], T(5.6), (500, 900), attack=0.3, release=0.4), 80, 0.3)
    # the answer (beat 84): meter chime, band answers
    fx.add(bell("A5"), 84, 0.5, pan=0.1)
    fx.add(bell("D6"), 84.5, 0.4, pan=-0.1)
    K(84, 0.9)
    K(85.5, 0.7)
    drums.add(snare(True), 85, 0.55)
    chords.add(brass(CH["G7"][0], BEAT * 0.9, 2800), 84, 0.26)
    bass.add(bass_note("G2", BEAT * 1.6, 1100), 84, 0.6)
    # the red-light camera (beats 86-90): shutter on 87, tumbling toms out
    drums.add(snare(), 86, 0.6)
    K(86, 0.8)
    for i in range(4):
        drums.add(hat(), 86 + i * 0.25, 0.15, pan=0.3)
    fx.add(shutter(), 87, 0.9, pan=0.05)
    fx.add(bell("E7", 0.5), 87, 0.16)
    K(88, 0.9)
    drums.add(snare(True), 89, 0.55)
    for q, nt in ((88, "G2"), (88.75, "G2"), (89.5, "A2")):
        bass.add(bass_note(nt, BEAT * 0.4, 1300), q, 0.6)
    for i in range(4):
        drums.add(hat(i == 3), 88 + i * 0.5, 0.16, pan=0.3)
    # the lamp post (beats 90-96): run-up, hit on 92, a beat of nothing, fill back in
    for i in range(8):
        K(90 + i * 0.25, 0.45 + 0.06 * i)
        drums.add(snare(True), 90 + i * 0.25, 0.1 + 0.05 * i)
    fx.add(whoosh(T(1.9), 300, 2400, peak=0.92), 90.05, 0.4)
    K(92, 1.0)
    drums.add(tom(73), 92, 0.9)
    fx.add(clang(), 92, 0.75, pan=0.15)
    fx.add(sub_drop(1.0, 90, 30), 92, 0.6)
    for q in range(2):
        perc.add(tick(1500 if q % 2 == 0 else 1150), 93 + q, 0.4, pan=0.2 if q % 2 else -0.2)
    for i, f in enumerate((196, 196, 165, 165, 131, 131, 98, 98)):
        drums.add(tom(f), 94 + i * 0.25, 0.35 + 0.05 * i, pan=-0.4 + 0.1 * i)
    drums.add(snare(), 95.5, 0.55)

    # ---- the storm's weather (bars 43-54)
    fx.add(wind(T(10)), 170, 0.3, pan=-0.2)
    fx.add(riser(T(3.5)), 172.5, 0.2)
    fx.add(sub_drop(1.6, 70, 28), 176, 0.7)
    fx.add(wind(T(34), 250, 1800), 176, 0.3, pan=0.2)
    fx.add(wind(T(20), 500, 2600), 190, 0.24, pan=-0.3)
    for bt, g in ((176, 0.5), (192, 0.75), (200, 0.6), (207.5, 0.5)):
        fx.add(thunder(), bt, g, pan=0.1)
    fx.add(riser(T(7.5)), 216.4, 0.3)
    fx.add(sub_drop(1.3, 84, 34), 224, 0.55)
    fx.add(riser(T(3.5)), 148.4, 0.2)
    fx.add(riser(T(3.5)), 124.4, 0.16)

    # ---- chapter chimes: the meter starts on every chapter's first beat
    for cb in list(range(32, 64, 8)) + list(range(96, 128, 8)) + list(range(152, 176, 8)) + [176, 184, 208, 224, 232]:
        fx.add(bell("C6" if cb < 224 else "D6", 1.0), cb, 0.2, pan=0.3)

    # ---- melody
    def play(mel_notes, start, semis=0, gain=0.5, octave_double=False):
        for b, nt, ln in mel_notes:
            mel.add(lead(tr(nt, semis), T(ln) * 0.92), start + b, gain, pan=0.08)
            if octave_double:
                mel.add(pluck([tr(nt, semis - 12)], 0.2, 3000), start + b, gain * 0.55, pan=-0.2)

    for b, nt, ln in ((16, "A4", .5), (16.5, "C5", .5), (17, "F5", 1), (18, "A5", 1), (19, "G5", .5), (19.5, "F5", .5),
                      (20, "G5", 1), (21, "D5", .5), (21.5, "G5", .5), (22, "B5", 1.5), (23.5, "A5", .5),
                      (24, "G5", 1), (25, "E5", .5), (25.5, "G5", .5), (26, "C6", 2), (28, "G5", .5), (28.5, "C6", .5), (29, "E6", 2.5)):
        mel.add(lead(nt, T(ln) * 0.92), b, 0.5, pan=0.08)                      # title: the theme's second half
    play(MEL_A, 32)
    play(MEL_A, 96, octave_double=True)
    play(MEL_C, 152, gain=0.46)
    play(MEL_STORM, 176, gain=0.4)
    play(MEL_AFTER, 208, gain=0.42)
    play(MEL_A[:28], 224, semis=2, gain=0.54, octave_double=True)
    play(MEL_END, 248, gain=0.54, octave_double=True)
    # mod shop: a two-note riff answering the stabs
    for b in range(32, 38):
        for q, nt in ((0, "E5"), (0.75, "G5"), (1.5, "A5"), (2.5, "G5"), (3.25, "E5")):
            mel.add(pluck([nt, tr(nt, 12)], 0.18, 4200), b * 4 + q, 0.3, pan=-0.25 if q < 2 else 0.25)
    # driving: a clavinet-like answer on the funk bars
    for b in range(16, 19):
        for q, nt in ((1.25, "D5"), (1.5, "F5"), (2.25, "A5"), (3, "G5"), (3.5, "F5")):
            mel.add(ks_pluck(hz(nt), 0.3, 0.8, 0.2), b * 4 + q, 0.34, pan=0.3)

    # ---- mix
    n_all = drums.x.shape[1]
    pump = sidechain(kicks, n_all, 0.32, 0.09)
    # tape echo on the lead: dotted-eighth repeats, darker each time (the "留聲")
    d = int(T(0.75) * SR)
    echo = np.zeros_like(mel.x)
    src = mel.x.copy()
    for k in range(1, 4):
        src = np.stack([filt(ch, "lowpass", 3800 - 700 * k) for ch in src])
        echo[:, d * k:] += (0.38 ** k) * src[::(1 if k % 2 == 0 else -1), : n_all - d * k]
    ir = reverb_ir(1.7, 0.42)
    wet_src = mel.x * 0.5 + chords.x * 0.28 + fx.x * 0.3 + drums.x * 0.05 + perc.x * 0.2
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[:n_all] for c in range(2)])
    bed = (drums.x * 0.9 + perc.x * 0.8 + bass.x * pump * 0.82 + chords.x * pump * 0.8 + (mel.x + echo) * 0.9
           + fx.x * 0.75 + wet * 0.4)
    bed = np.stack([filt(ch, "highpass", 28) for ch in bed])[:, :N]
    bed = np.tanh(bed * 0.9) / 0.9
    bed /= np.abs(bed).max() + 1e-9
    bed = limit(bed * 1.6, -1.5)
    fade = int(0.9 * SR)
    bed[:, -fade:] *= np.linspace(1, 0, fade) ** 2
    sf.write(HERE / "music.wav", bed.T, SR, subtype="PCM_24")

    grid_src = (drums.x + perc.x * 0.8)[:, :N].mean(axis=0)
    grid = measure_beats(grid_src, SR, BPM, n_beats=NB + 3)
    grid.update({"designed_bpm": BPM, "downbeats": grid["beats"][::4], "sections": SECTIONS,
                 "source": "taxi/audio/score.py drum + turn-signal stems, librosa beat_track + onsets, linear fit"})
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print(f"beats: {grid['bpm']} bpm, offset {grid['offset'] * 1000:.1f} ms, "
          f"{grid['fit_inliers']}/{len(grid['detected'])} inliers, fit rms {grid['fit_residual_ms']} ms")
    print("loudness", ebur128(HERE / "music.wav"))


if __name__ == "__main__":
    main()
