"""八張地圖的配樂：譜寫在這裡，用取樣樂器演奏，輸出無縫循環的 MP3。

用法：python tools/music/compose.py [歌名…]　　加 --check 只檢查譜，不演奏
需要 numpy、scipy、soundfile、pyloudnorm、mido、ffmpeg、fluidsynth，
以及 MuseScore General 音色庫（Ubuntu 套件 musescore-general-soundfont，MIT／CC0）。像素大冒險那首是自己合成的波形。

譜的寫法：一小節用 | 隔開，音名:長度，長度以八分音符為單位，省略就是 1，R 是休止。
"""
import json
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import mido
import numpy as np
import pyloudnorm
import soundfile as sf
from scipy.signal import butter, sosfiltfilt

SF = "/usr/share/sounds/sf3/MuseScore_General_Full.sf3"
OUT = Path(__file__).resolve().parents[2] / "src/assets/music"
SR = 48000
PRE = 0.12
POST = 0.2
TARGET = -17.0  # 比標題曲（-14）輕，留得出起伏
PLAY = -12.4

# 樂器：GM 編號
CELESTA, GLOCK, BOX, VIBES, MARIMBA, EPIANO, NYLON, UPRIGHT, FINGER = 8, 9, 10, 11, 12, 4, 24, 32, 33
PIZZ, HARP, STRINGS, CLARINET, FLUTE, RECORDER, WHISTLE, OCARINA, STEEL, KALIMBA = 45, 46, 48, 71, 73, 74, 78, 79, 114, 108
STEELGTR, HARMONICA, CELLO = 25, 22, 42
DULCIMER, PANPIPE, OBOE = 15, 75, 68
BASSOON, OOHS, TUBULAR = 70, 53, 14
SHAMISEN, KOTO, TAIKO = 106, 107, 116
THIN, ROUND, TRI = 201, 202, 203  # 像素大冒險自己合成的波形：細的方波、胖的方波、三角波
OCTAVE = {BASSOON: -24}  # 低音樂器吹同一段旋律時往下移

SONGS = {
    # 小蘑菇散步：搖擺八分音符，一蹦一蹦的
    "forest": dict(
        bpm=118, bar=8, swing=0.63, up=0,
        A=("F|Bb C|F|C|Gm|C7|F Dm|C7 F",
           "C5 F5 F5 A5 G5 F5 C5:2|D5 F5 F5 A5 G5:2 R:2|C5 F5 F5 A5 C6:2 A5:2|G5:2 A5 G5 C5:2 R:2|"
           "D5 G5 G5 Bb5 A5 G5 D5:2|E5 G5 G5 C6 Bb5 G5 E5:2|F5 A5 C6 A5 D6:2 A5:2|G5 A5 G5 E5 F5:2 R:2"),
        A2=("F|Bb C|F|C|Gm|C7|F Bb|C7 F",
            "C5 F5 F5 A5 G5 F5 C5:2|D5 F5 F5 A5 G5:2 R:2|C5 F5 F5 A5 C6:2 A5:2|G5:2 A5 G5 C5:2 R:2|"
            "D5 G5 G5 Bb5 A5 G5 D5:2|E5 G5 G5 C6 Bb5 G5 E5:2|F5 A5 C6 A5 F6:2 D6:2|C6 Bb5 G5 E5 F5:2 R:2"),
        B=("Bb|F|Gm|C|Bb|F|Gm C7|C7",
           "D6:3 C6 Bb5:2 F5:2|C6:3 Bb5 A5:2 F5:2|Bb5:3 A5 G5:2 D5:2|G5:2 E5:2 C5:2 R:2|"
           "D6:3 C6 Bb5:2 D6:2|C6:3 A5 F5:2 A5:2|G5 A5 Bb5 D6 C6:2 Bb5:2|G5:2 A5 Bb5 G5:2 R:2"),
        C=("Dm|A7|Dm|F|Bb|F|Gm|C7",  # 躡手躡腳
           "D5:.7 R:1.3 A5:.7 R:1.3 F5:.7 R:1.3 A5:.7 R:1.3|C#5:.7 R:1.3 A5:.7 R:1.3 E5:.7 R:1.3 A5:.7 R:1.3|"
           "D5:.7 R:1.3 A5:.7 R:1.3 F5:.7 R:1.3 D6:.7 R:1.3|C6:2 A5 G5 F5:2 R:2|"
           "Bb4:.7 R:1.3 F5:.7 R:1.3 D5:.7 R:1.3 F5:.7 R:1.3|C5:.7 R:1.3 A5:.7 R:1.3 F5:.7 R:1.3 A5:.7 R:1.3|"
           "G5 F5 G5 A5 Bb5 A5 Bb5 C6|D6 C6 Bb5 G5 E5 G5 C5:2"),
        form=[("A", [MARIMBA], 0), ("A2", [MARIMBA, RECORDER], 1), ("B", [RECORDER], 1), ("A2", [KALIMBA, RECORDER], 2), ("C", [CLARINET], 0), ("B", [OCARINA, MARIMBA], 2)],
        harmony=CLARINET, comp=PIZZ, bass=UPRIGHT, spark=GLOCK,
    ),
    # 小動物的夏日祭典：笛子和三味線，太鼓咚咚咚、噹噹的小鉦，五聲音階一蹦一蹦。旋律是原創的
    "city": dict(
        bpm=126, bar=8, swing=0.62, up=0,
        A=("D|D|G|D|Bm|G|Em A|D",
           "A5 B5 D6:2 B5 A5 F#5:2|E5 F#5 A5:2 F#5 E5 D5:2|B5:1.5 D6:.5 B5 A5 B5:2 D6:2|A5:3 F#5 A5:2 R:2|"
           "D6 D6 B5 D6 F#6:2 D6:2|B5 A5 B5 D6 B5:2 G5:2|E5 G5 B5:2 A5 E5 C#5 E5|D5 D5 F#5 E5 D5:2 R:2"),
        A2=("D|D|G|D|Bm|G|Em A|D",
            "A5 B5 D6:2 B5 A5 F#5:2|E5 F#5 A5:2 F#5 E5 D5:2|B5:1.5 D6:.5 B5 A5 B5:2 D6:2|A5:3 F#5 A5:2 R:2|"
            "D6 D6 B5 D6 F#6:2 D6:2|B5 A5 B5 D6 B5:2 G5:2|G5 A5 B5 G5 C#6:2 E6:2|D6 B5 A5 F#5 D6:2 R:2"),
        B=("Bm|F#m|G|D|Em|Bm|G|A7",  # 煙火升空
           "F#6:3 E6 D6:2 B5:2|C#6:2 A5 B5 C#6:2 F#5:2|B5:3 D6 G5:2 B5:2|A5:2 B5 A5 F#5:2 R:2|"
           "G5 B5 E6:3 D6 B5:2|D6:2 B5 A5 F#5:2 B5:2|D6 E6 D6 B5 G5:2 B5:2|A5 B5 C#6 E6 A5:2 R:2"),
        C=("D|D|G|G|Bm|Bm|Em|A7",  # 嘿咻、嘿咻，扛著神轎
           "D6:.6 R:1.4 D6:.6 R:.4 B5:.6 R:.4 A5:2 R:2|F#5:.6 R:1.4 A5:.6 R:.4 B5:.6 R:.4 D6:2 R:2|"
           "B5:.6 R:1.4 D6:.6 R:.4 B5:.6 R:.4 G5:2 R:2|A5 B5 D6 B5 G5:2 R:2|"
           "F#6:.6 R:1.4 D6:.6 R:.4 B5:.6 R:.4 F#5:2 R:2|D6 B5 A5 F#5 B5:2 R:2|"
           "E5 G5 B5 G5 E6:2 B5:2|C#6 B5 A5 G5 E5 G5 A5:2"),
        form=[("A", [SHAMISEN], 0), ("A2", [FLUTE, SHAMISEN], 1), ("B", [FLUTE], 1), ("C", [KOTO], 0), ("A2", [FLUTE, KOTO], 2), ("B", [FLUTE, SHAMISEN], 2)],
        harmony=RECORDER, comp=KOTO, bass=UPRIGHT, spark=GLOCK,
    ),
    # 糖果時鐘：三拍子，滴答滴答的音樂盒
    "tale": dict(
        bpm=158, bar=6, swing=0.5, up=-2,
        A=("C|C|G/B|G/B|Am|Em|F|G|C|C/E|F|D7|C/G|G7|C|C",
           "C6 C6 E6:2 G5:2|C6 C6 E6:2 R:2|B5 B5 D6:2 G5:2|B5 B5 D6:2 R:2|A5 A5 C6:2 E5:2|G5 G5 B5:2 E5:2|A5 B5 C6:2 A5:2|D6:4 R:2|"
           "C6 C6 E6:2 G5:2|C6 D6 E6:2 C6:2|F6:2 E6:2 D6:2|C6:4 A5:2|G5 C6 E6:2 C6:2|D6 C6 B5:2 G5:2|C6:2 G5:2 E5:2|C5:2 R:4"),
        B=("F|F|Em|Em|Dm|G|C|C|F|G|Em|Am|Dm|D7|G|G7",
           "A5:4 C6:2|F6:4 E6:2|D6:2 E6:2 B5:2|G5:6|F5:4 A5:2|D6:4 C6:2|B5:2 C6:2 G5:2|E5:6|"
           "A5:4 C6:2|F6:2 D6:4|E6:2 D6:2 B5:2|C6:4 A5:2|D6:2 C6:2 A5:2|F#5:2 A5:2 C6:2|B5:2 A5:2 B5:2|D6:4 R:2"),
        C=("Am|Am|Em|Em|F|C/E|Dm|G|Am|Am|Em|Em|F|Fm|C/G|G7",  # 旋轉木馬
           "E6 C6 A5 E6 C6 A5|E6:2 A5:4|D6 B5 G5 D6 B5 G5|D6:2 G5:4|C6 A5 F5 C6 A5 F5|C6:2 G5:4|D6 C6 A5 F5 A5 D6|B5:2 G5:4|"
           "E6 C6 A5 E6 C6 A5|E6:2 A5:4|D6 B5 G5 D6 B5 G5|D6:2 G5:4|A5 C6 F6 E6 D6 C6|Ab5 C6 F6:2 D6:2|E6:2 C6:2 G5:2|D6 E6 D6 B5 G5:2"),
        form=[("A", [BOX], 0), ("A", [CELESTA, FLUTE], 1), ("B", [FLUTE], 1), ("C", [BOX, HARP], 2), ("B", [CLARINET, CELESTA], 2)],
        harmony=CLARINET, comp=HARP, bass=UPRIGHT, spark=GLOCK,
    ),
    # 椰子衝浪：卡利普索，鋼鼓敲同一個音再往下溜
    "sea": dict(
        bpm=114, bar=8, swing=0.5, up=0,
        A=("G|C|D7|G|G|C|D7|G",
           "B5 B5:.5 B5:1.5 A5 G5:1.5 D5:1.5 R|C6 C6:.5 C6:1.5 B5 G5:1.5 E5:1.5 R|A5 A5:.5 A5:1.5 B5 C6:1.5 D6:1.5 R|B5:3 G5 R:4|"
           "B5 B5:.5 B5:1.5 A5 G5:1.5 D5:1.5 R|C6 C6:.5 C6:1.5 D6 E6:1.5 C6:1.5 R|D6 C6:.5 A5:1.5 F#5 A5:1.5 F#5:1.5 R|G5:3 R:5"),
        B=("C|G|D7|G|C|G|A7|D7",
           "E6:3 D6 C6 B5 C6:2|D6:3 B5 G5:4|A5:1.5 B5:1.5 C6 A5:1.5 F#5:1.5 D5|B5:3 A5 G5:2 R:2|"
           "E6:3 D6 C6 D6 E6:2|D6:3 B5 D6:4|C#6:1.5 E6:1.5 C#6 A5:1.5 B5:1.5 C#6|D6:3 C6 A5:2 R:2"),
        C=("Em|Bm|C|G|Am|Em|C|D7",  # 躺在浮板上
           "R G5 E5 G5 B5:2 A5 G5|R F#5 D5 F#5 A5:2 F#5:2|R E5 G5 C6 B5:2 A5 G5|A5:1.5 B5:1.5 G5 D5:4|"
           "R C6 A5 C6 E6:2 D6 C6|R B5 G5 B5 E6:2 B5:2|C6 B5 A5 G5 E5 G5 C6:2|D6:1.5 C6:1.5 A5 F#5 A5 D5:2"),
        form=[("A", [STEEL], 0), ("A", [STEEL, OCARINA], 1), ("B", [OCARINA], 1), ("A", [MARIMBA, STEEL], 2), ("C", [MARIMBA], 0), ("B", [FLUTE, STEEL], 2)],
        harmony=MARIMBA, comp=NYLON, bass=UPRIGHT, spark=KALIMBA,
    ),
    # 一格一格往前跳：自己合成的方波、三角波和雜訊，像老遊戲機的小喇叭。草原蹦蹦跳 → 火山 → 魔王躡手躡腳 → 破關。旋律是原創的
    "pixel": dict(
        bpm=138, bar=8, swing=0.5, up=-2, chip=True,
        A=("C|F|G|C|Am|F|Dm G|C",
           "G5 E5 G5 C6 B5:.5 C6:.5 G5 E5:2|A5 F5 A5 D6 C6:2 A5:2|B5 G5 B5 D6 E6:.5 D6:.5 B5 G5:2|E6:1.5 D6:.5 C6 G5 C6:2 R:2|"
           "E6 C6 A5 C6 E6:.5 F6:.5 E6 C6:2|F6 C6 A5 C6 F6:2 A5:2|D6 F6 D6 A5 B5 D6 G6:2|E6 D6 C6 D6 C6:2 R:2"),
        A2=("C|F|G|C|Am|F|F G|C",
            "G5 E5 G5 C6 B5:.5 C6:.5 G5 E5:2|A5 F5 A5 D6 C6:2 A5:2|B5 G5 B5 D6 E6:.5 D6:.5 B5 G5:2|E6:1.5 D6:.5 C6 G5 C6:2 R:2|"
            "E6 C6 A5 C6 E6:.5 F6:.5 E6 C6:2|F6 C6 A5 C6 F6:2 A5:2|C6 A5 F5 A5 B5 D6 F6 D6|E6 G6 E6 D6 C6:2 R:2"),
        B=("Am|Am|F|G|Am|Em|F|E7",  # 火山迷宮：一直轉彎
           "A5:1.5 C6:1.5 E6 D6:.5 C6:.5 B5 C6:2|E6:1.5 C6:1.5 A5 B5:.5 C6:.5 B5 A5:2|A5:1.5 C6:1.5 F6 E6:.5 D6:.5 C6 A5:2|D6:1.5 B5:1.5 G5 A5:.5 B5:.5 A5 G5:2|"
           "E6:1.5 A6:1.5 E6 D6:.5 C6:.5 B5 C6:2|B5:1.5 E6:1.5 G6 F#6:.5 E6:.5 D6 B5:2|C6:1.5 F6:1.5 A6 G6:.5 F6:.5 E6 C6:2|E6 D6 B5 G#5 B5 D6 E6:2"),
        C=("Dm|Dm|Am|E7|Bb|F|G|G7",  # 躡手躡腳走過魔王面前
           "D6:.6 R:.4 F6:.6 R:.4 E6:.6 R:.4 D6:.6 R:.4 A5:2 R:2|D6:.6 R:.4 F6:.6 R:.4 G6:.6 R:.4 F6:.6 R:.4 D6:2 R:2|"
           "C6:.6 R:.4 E6:.6 R:.4 D6:.6 R:.4 C6:.6 R:.4 A5:2 R:2|B5:.6 R:.4 D6:.6 R:.4 C6:.6 R:.4 B5:.6 R:.4 G#5:2 R:2|"
           "Bb5 D6 F6 D6 Bb5:2 F5:2|A5 C6 F6 C6 A5:2 C6:2|B5 D6 G6 F6 E6 D6 B5:2|G5 A5 B5 C6 D6 E6 F6 D6"),
        B2=("F|G|Em|Am|F|G|C|C",  # 破關！
            "C6:2 A5 C6 F6:3 E6|D6:2 B5 D6 G6:3 F6|E6:2 B5 E6 G6:2 E6:2|C6 D6 E6 C6 A5:2 R:2|"
            "C6:2 A5 C6 F6:3 A6|G6:2 F6 D6 B5:2 D6:2|E6 F6 E6 D6 C6:2 G5:2|C6:.6 R:.4 G5:.6 R:.4 C6:2 R:4"),
        form=[("A", [THIN], 0), ("A2", [THIN, ROUND], 1), ("B", [ROUND], 1), ("C", [THIN], 0), ("B2", [ROUND, THIN], 2), ("A2", [ROUND, THIN], 2)],
        harmony=ROUND, comp=THIN, bass=TRI, spark=ROUND,
    ),
    # 小駱駝逛市集：第二個音降半音的異國調式，揚琴一顛一顛地走，排笛順著河飄。旋律是原創的
    "egypt": dict(
        bpm=124, bar=8, swing=0.54, up=-2,
        A=("D|D|Eb|D|Gm|Cm|Eb D|D",
           "D5 F#5 A5:1.5 Bb5:.5 A5 F#5 A5:2|G5:.5 A5:.5 G5 F#5 Eb5 D5:2 R:2|Eb5 G5 Bb5:1.5 C6:.5 Bb5 G5 Bb5:2|A5:.5 Bb5:.5 A5 G5 F#5 D5:2 R:2|"
           "G5 Bb5 D6:1.5 Eb6:.5 D6 Bb5 D6:2|C6:.5 D6:.5 C6 Bb5 A5 G5:2 Eb5:2|G5 Bb5 A5 G5 F#5 A5 G5 F#5|F#5 Eb5 F#5 Eb5 D5:2 R:2"),
        A2=("D|D|Eb|D|Gm|Cm|Eb D|Gm",
            "D5 F#5 A5:1.5 Bb5:.5 A5 F#5 A5:2|G5:.5 A5:.5 G5 F#5 Eb5 D5:2 R:2|Eb5 G5 Bb5:1.5 C6:.5 Bb5 G5 Bb5:2|A5:.5 Bb5:.5 A5 G5 F#5 D5:2 R:2|"
            "D6 Bb5 G5:1.5 A5:.5 Bb5 D6 G6:2|F6:.5 G6:.5 F6 Eb6 D6 C6:2 G5:2|Bb5 G5 Bb5 C6 A5 F#5 G5 A5|Bb5 A5 F#5 A5 G5:2 R:2"),
        B=("Bb|F|Gm|D|Eb|Bb|Cm|D7",  # 坐上三角帆船
           "F5 Bb5 D6:2 F6:2 D6:2|Eb6 D6 C6:2 A5:3 R|G5 Bb5 D6:2 G6:2 D6:2|Eb6 D6 C6 Bb5 A5:3 R|"
           "G5 Bb5 Eb6:2 G6:2 Eb6:2|F6 Eb6 D6 C6 D6:2 Bb5:2|C6:1.5 D6:.5 Eb6 D6 C6:2 G5:2|F#5 A5 C6 Eb6 D6:2 R:2"),
        C=("Gm|Gm|Cm|D|Gm|Eb|Cm|D",  # 在金字塔裡踮著腳尖走
           "G5:.7 R:1.3 D5:.7 R:.3 G5:.7 R:.3 Bb5:.7 R:1.3 D6:.7 R:1.3|Bb5:.7 R:1.3 G5:.7 R:.3 Bb5:.7 R:.3 D6:2 R:2|"
           "C6:.7 R:1.3 G5:.7 R:.3 C6:.7 R:.3 Eb6:.7 R:1.3 C6:.7 R:1.3|C6 Bb5 A5 G5 F#5:2 R:2|"
           "Bb5:.7 R:1.3 G5:.7 R:.3 Bb5:.7 R:.3 D6:.7 R:1.3 G6:.7 R:1.3|G6:.7 R:1.3 Eb6:.7 R:.3 G6:.7 R:.3 Bb5:2 R:2|"
           "D6 C6 Bb5 C6 Eb6 D6 C6 Bb5|A5 Bb5 A5 F#5 D5:2 R:2"),
        form=[("A", [DULCIMER], 0), ("A2", [DULCIMER, PANPIPE], 1), ("B", [PANPIPE], 1), ("A2", [OBOE, DULCIMER], 2), ("C", [MARIMBA], 0), ("B", [PANPIPE, DULCIMER], 2)],
        harmony=CLARINET, comp=NYLON, bass=UPRIGHT, spark=GLOCK,
    ),
    # 沒人上發條的音樂盒：小調搖籃曲，音準慢慢飄，低音是心跳，中間有人踮著腳尖跟在後面。旋律是原創的
    "ruins": dict(
        bpm=104, bar=8, swing=0.5, up=-2, drift=34,
        A=("Am|Am|F|E|Am|Dm|E7|Am",
           "A5 C6 E6:2 D#6 E6 C6:2|B5 C6 A5:2 E5:2 R:2|F5 A5 C6:2 B5 C6 A5:2|G#5 A5 B5:2 E5:2 R:2|"
           "A5 C6 E6:2 D#6 E6 A6:2|F6 E6 D6:2 A5:2 R:2|G#5 B5 D6 F6 E6:2 B5:2|C6 B5 G#5 B5 A5:2 R:2"),
        A2=("Am|Am|F|E|Am|Bb|E7|Am",
            "A5 C6 E6:2 D#6 E6 C6:2|B5 C6 A5:2 E5:2 R:2|F5 A5 C6:2 B5 C6 A5:2|G#5 A5 B5:2 E5:2 R:2|"
            "A5 C6 E6:2 D#6 E6 A6:2|F6 D6 Bb5:2 D6:2 R:2|E6 D#6 E6 B5 D6:2 G#5:2|A5 G#5 A5 E5 A5:2 R:2"),
        B=("Dm|Am|Bb|E7|Dm|Am|F|E7",  # 遠遠有人在哼歌
           "D6:3 E6 F6:2 A5:2|E6:3 D#6 E6:2 C6:2|D6:3 C#6 D6:2 F6:2|E6:2 D6:2 G#5:3 R|"
           "F6:3 E6 D6:2 A5:2|C6:3 B5 C6:2 E6:2|A5 C6 F6:2 E6 D6 C6:2|B5:2 G#5 B5 E5:2 R:2"),
        C=("Am|Am|Dm|E|Am|F|Dm|E",  # 踮著腳尖，跟在後面
           "A5:.7 R:.3 G#5:.7 R:.3 A5:.7 R:1.3 E5:.7 R:1.3 C6:.7 R:1.3|C6:.7 R:.3 B5:.7 R:.3 C6:.7 R:1.3 A5:2 R:2|"
           "D6:.7 R:.3 C#6:.7 R:.3 D6:.7 R:1.3 A5:.7 R:1.3 F6:.7 R:1.3|E6 D#6 E6 B5 G#5:2 R:2|"
           "E6:.7 R:.3 D#6:.7 R:.3 E6:.7 R:1.3 C6:.7 R:1.3 A6:.7 R:1.3|F6:.7 R:.3 E6:.7 R:.3 F6:.7 R:1.3 C6:2 R:2|"
           "D6 C#6 D6 F6 A5 G#5 A5 D6|B5 C6 B5 G#5 E5:2 R:2"),
        form=[("A", [BOX], 0), ("A2", [BOX, CELESTA], 1), ("B", [WHISTLE], 1), ("C", [BASSOON], 0), ("A2", [BOX, CLARINET], 2), ("B", [WHISTLE, BOX], 2)],
        harmony=CLARINET, comp=PIZZ, bass=UPRIGHT, spark=CELESTA,
    ),
    # 雪橇鈴鐺：鐵片琴在雪地上小跑步，跳上坡再一路溜下來；極光出來的時候長笛慢慢拉長。旋律是原創的
    "snow": dict(
        bpm=134, bar=8, swing=0.6, up=0,
        A=("D|Bm|G|A|D|F#m|G A|D",
           "D5 A5:2 F#5 A5:1.5 B5:.5 A5:2|F#5 B5:2 A5 B5:1.5 C#6:.5 B5:2|D6 C#6 B5 A5 G5:2 B5:2|A5:3 E5 C#5:2 R:2|"
           "D5 A5:2 F#5 A5:1.5 B5:.5 A5:2|F#5 C#6:2 A5 C#6:1.5 D6:.5 C#6:2|D6 C#6 B5 G5 A5 G5 F#5 E5|F#5 E5 D5:4 R:2"),
        A2=("D|Bm|G|A|D|F#m|G A|D",
            "D5 A5:2 F#5 A5:1.5 B5:.5 A5:2|F#5 B5:2 A5 B5:1.5 C#6:.5 B5:2|D6 C#6 B5 A5 G5:2 B5:2|A5:3 E5 C#5:2 R:2|"
            "D5 A5:2 F#5 A5:1.5 B5:.5 A5:2|F#5 C#6:2 A5 C#6:1.5 D6:.5 C#6:2|B5 D6 G6 F#6 E6 D6 C#6 E6|D6:3 A5 D6:2 R:2"),
        B=("G|A|F#m|Bm|Em|A|D|A7",  # 極光慢慢飄過去
           "D6:3 E6 D6:2 B5:2|C#6:3 D6 C#6:2 A5:2|A5:2 C#6:2 F#6:3 E6|D6:4 B5:2 R:2|"
           "E6:3 F#6 E6:2 B5:2|C#6:1.5 B5:1.5 A5 E6:2 C#6:2|F#6:3 E6 D6:2 A5:2|G5:2 A5 B5 C#6:2 R:2"),
        C=("Bm|F#m|G|D|Em|Bm|G|A7",  # 冰洞裡的水滴
           "F#6:.7 R:.3 D6:.7 R:.3 B5:.7 R:1.3 F#5:.7 R:.3 B5:.7 R:.3 D6:2|C#6:.7 R:.3 A5:.7 R:.3 F#5:.7 R:1.3 C#5:.7 R:.3 F#5:.7 R:.3 A5:2|"
           "B5 D6 G6:2 F#6 D6 B5:2|A5:2 F#5:2 D5:2 R:2|"
           "G6:.7 R:.3 E6:.7 R:.3 B5:.7 R:1.3 G5:.7 R:.3 B5:.7 R:.3 E6:2|F#6:.7 R:.3 D6:.7 R:.3 B5:.7 R:1.3 F#5:.7 R:.3 B5:.7 R:.3 D6:2|"
           "B5 A5 G5 B5 D6 C#6 B5 D6|C#6 E6 C#6 A5 G5 E5 A5:2"),
        form=[("A", [CELESTA], 0), ("A2", [CELESTA, CLARINET], 1), ("B", [FLUTE], 1), ("C", [VIBES], 0), ("A2", [OCARINA, CELESTA], 2), ("B", [FLUTE, CELESTA], 2)],
        harmony=CLARINET, comp=HARP, bass=UPRIGHT, spark=GLOCK,
    ),
}

PC = {n: i for i, n in enumerate("C . D . E F . G . A . B".split()) if n != "."}
KIND = {"": (0, 4, 7), "m": (0, 3, 7), "7": (0, 4, 7, 10), "m7": (0, 3, 7, 10), "maj7": (0, 4, 7, 11)}


def pc(s):
    return (PC[s[0]] + s.count("#") - s[1:].count("b")) % 12


def chord(s):
    a, _, b = s.partition("/")
    root, kind = re.match(r"([A-G][#b]?)(.*)", a).groups()
    return dict(root=pc(root), tones=[(pc(root) + k) % 12 for k in KIND[kind]], bass=pc(b or root), third=(pc(root) + KIND[kind][1]) % 12, fifth=(pc(root) + 7) % 12)


def section(song, name):
    """回傳 [(起點, 長度, 音高)…] 與每半小節（三拍子是每小節）的和弦"""
    ch, tune = song[name]
    ch, tune = ch.split("|"), tune.split("|")
    n = song["bar"]
    assert len(ch) == len(tune), (name, len(ch), len(tune))
    notes, chords = [], []
    for i, (c, bar) in enumerate(zip(ch, tune)):
        c = c.split()
        chords.append([chord(c[0]), chord(c[-1])])
        t = 0.0
        for tok in bar.split():
            k, _, d = tok.partition(":")
            d = float(d or 1)
            if k != "R":
                m = re.match(r"([A-G][#b]?)(\d)", k)
                notes.append((i * n + t, d, pc(m[1]) + 12 * (int(m[2]) + 1)))
            t += d
        assert abs(t - n) < 1e-6, f"{name} 第 {i + 1} 小節長度是 {t}"
    return notes, chords


def near(p, tones, lo=1, hi=9):
    """旋律下方最近的和弦音（至少差三度），當二部合唱"""
    for d in range(3, hi + 1):
        if (p - d) % 12 in tones:
            return p - d
    return p - 12


def voicing(tones, prev):
    """和弦擺在中音區，每次換和弦手指移動最少"""
    best = None
    for base in range(53, 66):
        v = [base + (t - base) % 12 for t in tones]
        v = sorted(v)
        if v[-1] > 72:
            continue
        cost = sum(abs(a - b) for a, b in zip(v, prev)) if prev else abs(sum(v) / len(v) - 62) * 3
        if best is None or cost < best[0]:
            best = (cost, v)
    return best[1]


def arrange(name):
    """把譜配器：回傳 {聲部: [(起點, 長度, 音高, 力度)…]} 與總長（八分音符）"""
    s = SONGS[name]
    n = s["bar"]
    P = {}
    add = lambda part, t, d, p, v: P.setdefault(part, []).append((t, d, p, v))
    prev = None
    at = 0.0
    for k, (sec, leads, rich) in enumerate(s["form"]):
        notes, chords = section(s, sec)
        up = s["up"]
        for j, (t, d, p) in enumerate(notes):
            # 樂句的呼吸：每小節第一拍重一點，句尾輕一點
            beat = t % n
            v = 84 + (8 if beat == 0 else 3 if beat == n / 2 else 0) + min(8, (p - 72) * 0.6) - (6 if (t // n) % 8 == 7 else 0)
            for q, prog in enumerate(leads):
                add(("lead", prog, q), at + t, d * 0.94, p + up + OCTAVE.get(prog, 0), v - 6 * q)
            c = chords[int(t // n)][int(beat >= n / 2)]
            if rich == 2 and d >= 1:
                add(("harmony", s["harmony"], 0), at + t, d * 0.9, near(p, c["tones"]) + up, v - 20)
        # 休止的地方用小鈴鐺回一句，像有人在應聲
        if rich:
            busy = np.zeros(len(chords) * n * 2 + 2, bool)
            for t, d, _ in notes:
                busy[int(t * 2) : int(np.ceil((t + d) * 2))] = True
            for i, c in enumerate(chords):
                a = int((i * n + n - 2) * 2)
                if not busy[a : a + 4].any() and i % 2 == 1:
                    ts = sorted(72 + (x - 72) % 12 for x in c[1]["tones"][:3])
                    for q in range(3):
                        add(("spark", s["spark"], 0), at + i * n + n - 2 + q * 0.5, 1.5, ts[q] + 12 * (name != "tale") + up, 62 + q * 5)
        for i, (c0, c1) in enumerate(chords):
            b = at + i * n
            nxt = chords[(i + 1) % len(chords)][0]
            low = lambda x: 36 + (x + up - 36) % 12 + (12 if (x + up - 36) % 12 < 4 else 0)
            v0 = voicing(c0["tones"], prev)
            v1 = voicing(c1["tones"], v0) if c1 is not c0 else v0
            prev = v1
            co, ba, pr = ("comp", s["comp"], 0), ("bass", s["bass"], 0), ("perc", -1, 0)
            last = i % 8 == 7
            if name == "forest":
                add(ba, b, 1.6, low(c0["bass"]), 82)
                add(ba, b + 4, 1.6, low(c1["bass"] if c1["root"] != c0["root"] else c0["fifth"]), 74)
                if last:
                    add(ba, b + 6, 1.2, low(nxt["bass"]) + (2 if low(nxt["bass"]) < 46 else -2), 66)
                for t, v in ((2, v0), (6, v1)):
                    for x in v[:3]:
                        add(co, b + t, 0.8, x + up, 66)
                add(pr, b + 2, 0.5, 76, 58)
                add(pr, b + 6, 0.5, 77, 58)
                if rich:
                    for t in range(8):
                        add(pr, b + t, 0.4, 70, 46 if t % 2 else 34)
                    if i % 4 == 3:
                        add(pr, b + 7, 0.4, 76, 48)
            elif name == "city":
                add(ba, b, 1.7, low(c0["bass"]), 78)
                add(ba, b + 4, 1.7, low(c1["bass"] if c1["root"] != c0["root"] else c0["fifth"]), 70)
                if last:
                    add(ba, b + 6, 1.2, low(nxt["fifth"]), 62)
                for t, v in ((2, v0), (6, v1)):  # 琴的反拍
                    for q, x in enumerate(v[:3]):
                        add(co, b + t + q * 0.04, 1.0, x + up, 60)
                # 太鼓：咚 咚咚 卡啦卡，咚　咚咚 卡卡；副歌停下來留給笛子
                big = ("taiko", TAIKO, 0)
                pat = ((0, 92), (2, 84), (3, 70)) if i % 2 == 0 else ((0, 92), (3, 72), (4, 86))
                for t, e in pat:
                    add(big, b + t, 1.4, 45 if t == 0 else 50, e - (0 if rich else 6))
                if last:
                    for t, e in ((5, 66), (5.5, 70), (6, 78), (6.5, 82), (7, 90)):
                        add(big, b + t, 0.6, 52 if t < 6.5 else 48, e)
                for t, e in (((4, 52), (5, 40), (6, 52)) if i % 2 == 0 else ((6, 52), (7, 46))):  # 敲鼓邊
                    if not last:
                        add(pr, b + t, 0.4, 76, e)
                for t, e in ((0, 34), (2, 30), (3, 22), (4, 34), (6, 30), (7, 22)) if rich else ((2, 24), (6, 24)):  # 噹噹的小鉦
                    add(pr, b + t, 0.5, 81 if t % 4 == 0 else 80, e)
            elif name == "tale":
                add(ba, b, 3.5, low(c0["bass"]), 76)
                if sec == "A":  # 滴答
                    for t in (2, 4):
                        for x in v0[:3]:
                            add(co, b + t, 1.6, x + up, 58)
                else:
                    a = [v0[0], v0[1], v0[2], v0[0] + 12, v0[2], v0[1]]
                    for t, x in enumerate(a):
                        add(co, b + t, 2.5, x + up, 60 if t == 0 else 52)
                if rich:
                    add(pr, b + 2, 0.5, 80, 40)
                    add(pr, b + 4, 0.5, 80, 34)
                if rich == 2 and i % 2 == 0:
                    add(pr, b, 0.5, 83, 40)
                if rich:
                    for x in v0[:3]:
                        add(("pad", STRINGS, 0), b, n * 0.98, x + up, 50)
            elif name == "pixel":
                # 低音一上一下跳八度，和弦拆成一顆一顆輪流響（老遊戲機只有幾個聲道，都是這樣騙耳朵的）
                for t, c, e in ((0, c0, 82), (2, c0, 70), (4, c1, 78), (6, c1, 68)):
                    add(ba, b + t, 0.8, low(c["bass"]), e)
                    if rich and sec != "C":
                        add(ba, b + t + 1, 0.7, low(c["bass"]) + 12, e - 20)
                for t in range(16 if rich else 8):
                    k, v = (t * 0.5, v0 if t < 8 else v1) if rich else (t, v0 if t < 4 else v1)
                    if sec == "C" and t % 2 == 0:
                        continue
                    add(co, b + k, 0.45 if rich else 0.8, v[(0, 1, 2, 1)[t % 4]] + 12 + up, 56 if t % 4 == 0 else 46)
                for t in (0, 4):
                    add(pr, b + t, 0.5, 36, 62)
                if sec != "C":
                    for t in (2, 6):
                        add(pr, b + t, 0.5, 38, 44 if rich else 34)
                for t in ((1, 3, 5, 7) if rich else (2, 6)):
                    add(pr, b + t, 0.3, 42, 30)
                if last:
                    for t in (6.5, 7, 7.5):
                        add(pr, b + t, 0.3, 38, 34 + int((t - 6) * 8))
            elif name == "egypt":
                add(ba, b, 1.5, low(c0["bass"]), 80)
                add(ba, b + 3, 0.8, low(c0["bass"]), 58)
                add(ba, b + 4, 1.7, low(c1["bass"] if c1["root"] != c0["root"] else c0["fifth"]), 72)
                if last:
                    add(ba, b + 7, 0.8, low(nxt["bass"]) + 1, 58)  # 從上面半音滑下去，調式的味道就在這裡
                # 撥弦：一前一後兩聲一組，像駱駝的腳步
                for t, v, e in ((1, v0, 48), (2, v0, 58), (3, v0, 46), (5, v1, 48), (6, v1, 58), (7, v1, 44)):
                    for x in (v[:1] if t % 2 else v[1:3]):
                        add(co, b + t, 0.9, x + up, e)
                # 手鼓：咚 噠・噠 咚・噠・
                add(pr, b, 0.5, 64, 50)
                add(pr, b + 4, 0.5, 64, 44)
                for t, e in ((1, 30), (3, 38), (6, 40)) if sec != "C" else ((6, 30),):
                    add(pr, b + t, 0.5, 60, e)
                if rich:
                    for t in (2, 6):
                        add(pr, b + t, 0.4, 54, 24)
                if rich == 2 and i % 4 == 0:
                    add(pr, b, 0.5, 81, 30)
            elif name == "ruins":
                # 心跳：噗通、噗通
                for t, c, e in ((0, c0, 84), (4, c1, 76)):
                    add(ba, b + t, 0.6, low(c["bass"]), e)
                    add(ba, b + t + 0.75, 0.9, low(c["bass"]), e - 18)
                    add(pr, b + t, 0.5, 36, e - 24)
                    add(pr, b + t + 0.75, 0.5, 36, e - 40)
                if last:
                    add(ba, b + 7, 0.8, low(nxt["bass"]) - 1, 54)
                # 撥弦躲在後半拍；停住的鐘還在滴答
                for t, v in ((2, v0), (3, v0), (6, v1), (7, v1)):
                    for x in (v[:1] if t % 2 == 0 else v[1:3]):
                        add(co, b + t, 0.6, x + up, 54 if t % 2 == 0 else 46)
                for t in (1, 3, 5, 7):
                    add(pr, b + t, 0.4, 76 if t % 4 == 1 else 77, 26)
                if rich:
                    for x in v0[:3]:
                        add(("pad", OOHS, 0), b, n * 0.98 if c1 is c0 else n / 2, x + up, 50)
                if i % 8 == 0:
                    add(("toll", TUBULAR, 0), b, 7, 57 + up, 58)
            elif name == "snow":
                add(ba, b, 1.7, low(c0["bass"]), 80)
                add(ba, b + 4, 1.7, low(c1["bass"] if c1["root"] != c0["root"] else c0["fifth"]), 72)
                if last:
                    add(ba, b + 6, 1.0, low(nxt["fifth"]), 62)
                    add(ba, b + 7, 0.8, low(nxt["bass"]) - 1, 56)
                if sec == "B":  # 豎琴往上撥，像光幕掀開
                    for t, x in enumerate([v0[0], v0[1], v0[2], v0[0] + 12, v1[0], v1[1], v1[2], v1[0] + 12]):
                        add(co, b + t, 2.6, x + up, 58 if t % 4 == 0 else 48)
                else:
                    for t, v in ((2, v0), (6, v1)):
                        for q, x in enumerate(v[:3]):
                            add(co, b + t + q * 0.05, 1.2, x + up, 62)
                # 雪橇鈴鐺與馬蹄聲
                for t in (0, 2, 4, 6):
                    add(pr, b + t, 0.5, 83, (40 if t % 4 == 0 else 32) if rich else 26)
                if sec != "B":
                    for t, e in ((1, 24), (3, 30), (5, 24), (7, 30)):
                        add(pr, b + t, 0.4, 76 if t % 4 == 1 else 77, e)
                if rich:
                    for x in v0[:3]:
                        add(("pad", STRINGS, 0), b, n * 0.98 if c1 is c0 else n / 2, x + up, 46)
            else:
                add(ba, b, 2.6, low(c0["bass"]), 82)
                add(ba, b + 3, 2.6, low(c0["fifth"]), 72)
                add(ba, b + 6, 1.6, low(c1["third"] if not last else nxt["fifth"]), 70)
                for t, e in ((1, 50), (3, 64), (5, 50), (7, 60)):
                    for q, x in enumerate(v0 if t < 4 else v1):
                        add(co, b + t + q * 0.06, 0.8, x + up, e - q * 2)
                for t in range(8):
                    add(pr, b + t, 0.4, 70, 46 if t % 2 else 34)
                add(pr, b + 3, 0.5, 63, 50)
                add(pr, b + 6, 0.5, 64, 52)
                if rich:
                    add(pr, b + 7, 0.5, 64, 44)
                    for t in ((0, 3, 6) if i % 2 == 0 else (2, 4)):
                        add(pr, b + t, 0.5, 75, 34)
        at += len(chords) * n
    return P, at


# 各聲部比主旋律小聲多少（響度單位）
LEVEL = dict(lead=0, harmony=-12, comp=-9, bass=-6, perc=-13, spark=-11, pad=-14, toll=-17, taiko=-6)
PAN = dict(lead=0, harmony=-0.35, comp=0.3, bass=0, perc=-0.15, spark=0.45, pad=0, toll=-0.5, taiko=0)


def chip(role, prog, notes, n, step):
    """老遊戲機的小喇叭：方波、三角波、雜訊。只疊到 7 kHz，頭尾收圓，久聽不刺。n：總長（取樣數），step：一個八分音符幾個取樣"""
    out = np.zeros(n)
    rng = np.random.default_rng(11)
    for t, l, p, v in notes:
        a = int(t * step)
        m = int(l * step) + int(0.05 * SR)
        x = np.arange(m) / SR
        if role == "perc":
            if p == 36:  # 咚
                y = np.sin(2 * np.pi * np.cumsum(52 + 120 * np.exp(-x * 42)) / SR) * np.exp(-x * 17) * 1.5
            else:  # 沙、答：雜訊一格一格的
                hold = 3 if p == 42 else 9
                y = np.repeat(rng.uniform(-1, 1, m // hold + 1), hold)[:m] * np.exp(-x * (70 if p == 42 else 26)) * 0.6
        else:
            f = 440 * 2 ** ((p - 69) / 12)
            wob = 1 + 0.006 * np.sin(2 * np.pi * 5.6 * x) * np.clip((x - 0.16) / 0.12, 0, 1) * (role == "lead")
            ph = np.cumsum(f * wob) / SR
            y = np.zeros(m)
            duty = 0.25 if prog == THIN else 0.5
            for k in range(1, max(2, int(7000 / f)) + 1):
                if prog == TRI:
                    w = (8 / np.pi**2) / k**2 * (1 if k % 4 == 1 else -1) if k % 2 else 0
                else:
                    w = 2 / (k * np.pi) * np.sin(np.pi * k * duty) / (1 + (k * f / 3600) ** 2)
                if w:
                    y += w * np.cos(2 * np.pi * k * (ph - duty / 2)) if prog != TRI else w * np.sin(2 * np.pi * k * ph)
            y *= 0.62 + 0.38 * np.exp(-x * 9)
        end = int(l * step)
        env = np.minimum(1, x / 0.004) * np.where(np.arange(m) < end, 1, np.exp(-(np.arange(m) - end) / SR * 90))
        y = y * env * (v / 100) ** 1.6
        out[a : a + m] += y[: max(0, n - a)]
    return out


def play(name, d):
    s = SONGS[name]
    parts, total = arrange(name)
    beats = total / 2
    length = round(beats * 60 / s["bpm"] * SR / 480) * 480  # 循環長度取 10 毫秒的倍數
    spq = length / SR / beats
    rng = np.random.default_rng(7)
    PPQ = 960

    def tick(e, lap):
        q, f = divmod(e / 2, 1)
        w = s["swing"]
        f = f * 2 * w if f <= 0.5 else w + (f - 0.5) * 2 * (1 - w)
        return (q + f + lap * beats) * PPQ

    def one(item):
        (role, prog, idx), notes = item
        if s.get("chip"):
            step = length / total
            y = chip(role, prog, [(t + lap * total, l, p, v) for lap in range(3) for t, l, p, v in notes], 3 * length, step)
            echo = np.zeros_like(y)
            if role in ("lead", "spark"):  # 隔三個八分音符小聲地回一次
                k = int(step * 1.5)
                echo[k:] = y[:-k] * 0.26
            lv = pyloudnorm.Meter(SR).integrated_loudness(np.column_stack([y, y])[length : 2 * length])
            g = 10 ** ((LEVEL[role] - {"comp": 5, "perc": 2}.get(role, 0) - (7 if role == "lead" and idx else 0) - lv) / 20)
            pan = PAN[role] + (0.25 if role == "lead" and idx else 0)
            lr = [np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414]
            return np.column_stack([(y + echo * 0.5) * lr[0], (y + echo * 1.3) * lr[1]]) * g
        f = Path(d) / f"{name}_{role}_{prog}_{idx}"
        mf = mido.MidiFile(ticks_per_beat=PPQ)
        tr = mido.MidiTrack()
        mf.tracks.append(tr)
        ch = 9 if role == "perc" else 0
        ev = [(0, 0, mido.MetaMessage("set_tempo", tempo=round(spq * 1e6)))]
        ev.append((0, 1, mido.Message("program_change", channel=ch, program=0 if role == "perc" else prog)))
        ev.append((0, 1, mido.Message("control_change", channel=ch, control=91, value={"bass": 8, "perc": 25, "comp": 40}.get(role, 58))))
        if prog == STEEL:  # 音色庫裡的鋼鼓低了 10 音分，調回來
            ev.append((0, 1, mido.Message("pitchwheel", channel=ch, pitch=410)))
        if s.get("drift") and role == "lead":  # 走音的音樂盒：音準慢慢飄，句尾發條鬆一下；週期剛好是整首，循環才接得起來
            bars = total / s["bar"]
            for k in range(round(total * 3 * 4)):
                e = k / 4
                u = e / total
                sag = max(0.0, ((e / s["bar"]) % 8) - 7.2) / 0.8 if prog == BOX else 0
                cents = s["drift"] * (0.55 * np.sin(2 * np.pi * u * round(bars / 2)) + 0.45 * np.sin(2 * np.pi * u * round(bars * 0.9) + 1)) * (1 if prog in (BOX, CELESTA) else 0.4) - 46 * sag + (12 if idx else 0)
                ev.append((tick(e, 0), 2, mido.Message("pitchwheel", channel=ch, pitch=int(cents / 200 * 8191))))
        for lap in range(3):  # 連彈三遍，取中間那遍，殘響才會自然接到開頭
            for t, l, p, v in notes:
                a = tick(t, lap)
                v = int(np.clip(v, 1, 120))
                ev.append((a, 3, mido.Message("note_on", channel=ch, note=int(p), velocity=v)))
                ev.append((max(a + 20, tick(t + l, lap)), 2, mido.Message("note_off", channel=ch, note=int(p))))
        now = 0
        for t, _, m in sorted(ev, key=lambda e: (round(e[0]), e[1])):
            m.time = round(t) - now
            now = round(t)
            tr.append(m)
        mf.save(f"{f}.mid")
        subprocess.run(["fluidsynth", "-ni", "-q", "-g", "0.5", "-r", str(SR), "-o", "synth.chorus.active=0", "-o", "synth.reverb.room-size=0.55", "-o", "synth.reverb.damp=0.35", "-o", "synth.reverb.level=0.7", "-o", "synth.dynamic-sample-loading=1", "-T", "wav", "-O", "float", "-F", f"{f}.wav", SF, f"{f}.mid"], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        x, _ = sf.read(f"{f}.wav", always_2d=True)
        x = np.vstack([x, np.zeros((max(0, 3 * length - len(x)), 2))])[: 3 * length]
        lv = pyloudnorm.Meter(SR).integrated_loudness(x[length : 2 * length]) + (4 if role == "comp" and prog == EPIANO else 0)  # 電鋼琴太厚，會蓋住旋律
        x = x * 10 ** ((LEVEL[role] - (5 if role == "lead" and idx else 0) - lv) / 20)
        pan = PAN[role] + (0.25 if role == "lead" and idx else 0)
        return x * [np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414]

    with ThreadPoolExecutor(4) as ex:
        mix = sum(ex.map(one, parts.items()))
    mix = sosfiltfilt(butter(2, 45, "highpass", fs=SR, output="sos"), mix, axis=0)
    air = sosfiltfilt(butter(1, 7000, "highpass", fs=SR, output="sos"), mix, axis=0)
    return mix - 0.45 * air, length, s["bpm"], len(parts)  # 高音收一點，久聽不刺


def main():
    want = [a for a in sys.argv[1:] if not a.startswith("-")] or list(SONGS)
    if "--check" in sys.argv:
        return check()
    f = OUT / "cues.json"
    cues = json.loads(f.read_text())
    for name in want:
        with tempfile.TemporaryDirectory() as d:
            x, L, bpm, n = play(name, d)
            lv = pyloudnorm.Meter(SR).integrated_loudness(x[L : 2 * L])
            sf.write(f"{d}/a.wav", x * 10 ** ((TARGET - lv) / 20), SR, subtype="FLOAT")
            ff = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i"]
            subprocess.run([*ff, f"{d}/a.wav", "-af", "alimiter=limit=0.9:level=0", "-c:a", "pcm_f32le", f"{d}/b.wav"], check=True)
            z, _ = sf.read(f"{d}/b.wav", always_2d=True)
            k = int(0.02 * SR)  # 兩遍的取樣相位差不到一格，用 20 毫秒接起來
            w = np.linspace(0, 1, k)[:, None]
            z[2 * L - k : 2 * L] = z[2 * L - k : 2 * L] * (1 - w) + z[L - k : L] * w
            z[2 * L : 2 * L + int(POST * SR)] = z[L : L + int(POST * SR)]
            z[L - int(PRE * SR) : L] = z[2 * L - int(PRE * SR) : 2 * L]
            sf.write(f"{d}/c.wav", z[L - int(PRE * SR) : 2 * L + int(POST * SR)], SR, subtype="FLOAT")
            subprocess.run([*ff, f"{d}/c.wav", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "72k" if name in ("ruins", "snow") else "96k", "-map_metadata", "-1", str(OUT / f"{name}.mp3")], check=True)
        cues[name] = {"start": PRE, "end": round(PRE + L / SR, 5), "go": PRE, "bpm": bpm, "gain": round(10 ** ((PLAY - TARGET) / 20), 2), "final": 1.06}
        print(f"{name}：{L / SR:.2f} 秒、{n} 個聲部　{(OUT / f'{name}.mp3').stat().st_size / 1e6:.2f} MB")
    f.write_text(json.dumps(cues, indent=1) + "\n")


def check():
    """譜面檢查：長音有沒有撞和弦、音域、幾首的旋律有沒有重複"""
    grams = {}
    for name, s in SONGS.items():
        clash, long, lo, hi = [], 0, 127, 0
        g = set()
        for sec in [k for k in s if k[0] in "ABC" and isinstance(s[k], tuple)]:
            notes, chords = section(s, sec)
            n = s["bar"]
            for t, d, p in notes:
                lo, hi = min(lo, p), max(hi, p)
                c = chords[int(t // n)][int(t % n >= n / 2)]
                if d >= 2 or (t % 2 == 0 and d >= 1.5):
                    long += 1
                    if p % 12 not in c["tones"]:
                        clash.append(f"{sec}{int(t // n) + 1}小節{t % n:g}")
            iv = [(b[2] - a[2], round((b[0] - a[0]) * 2)) for a, b in zip(notes, notes[1:])]
            g |= {tuple(iv[i : i + 4]) for i in range(len(iv) - 3)}
        grams[name] = g
        _, total = arrange(name)
        print(f"{name}：{total / 2 * 60 / s['bpm']:.1f} 秒　音域 {lo + s['up']}～{hi + s['up']}　長音 {long} 個，不在和弦裡的 {len(clash)} 個 {' '.join(clash)}")
    ks = list(grams)
    print("每兩首之間相同的五音片段：", {f"{a}・{b}": len(grams[a] & grams[b]) for i, a in enumerate(ks) for b in ks[i + 1 :]})


if __name__ == "__main__":
    main()
