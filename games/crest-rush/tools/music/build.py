"""把做好的歌剪成可以無縫循環的 MP3，並寫出 src/assets/music/cues.json。

標題曲走這裡：用 ACE-Step 生成，描述、歌詞與種子記在 recipe.json。四張地圖的歌是寫譜演奏的，看 compose.py。

用法：python tools/music/build.py 來源資料夾
來源資料夾裡放 picks.json：{"city": {"file": "city_1.wav", "bpm": 116, "bars": [24, 32], "from": 4, "to": 80}, ...}
需要 numpy、scipy、librosa、soundfile、pyloudnorm 與 ffmpeg。

循環點的找法：把每一拍的音色與和弦畫成指紋，找「相隔整數個 4 小節、前後兩小節聽起來最像」的兩點；
再用波形對齊到毫秒，最後一小段交叉淡化回起點之前的聲音，所以跳回去時波形是連續的。
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import librosa
import numpy as np
import pyloudnorm
import soundfile as sf
from scipy.signal import butter, sosfiltfilt

SR = 48000
PRE = 0.12  # 檔案開頭多留的一段：解碼器多吐或少吐幾毫秒都還在音樂裡
POST = 0.2
XF = 0.3  # 交叉淡化秒數
OUT = Path(__file__).resolve().parents[2] / "src/assets/music"
TARGET = -14.0  # 每首歌壓成一樣的響度
PLAY = -6.8  # 遊戲裡的音量基準


def grid(m, bpm):
    """量出真正的拍長與第一拍的位置（模型給的速度會差一點點）"""
    hop = 256
    env = librosa.onset.onset_strength(y=librosa.resample(m, orig_sr=SR, target_sr=24000), sr=24000, hop_length=hop // 2 * 2 // 2)
    fps = 24000 / (hop // 2 * 2 // 2)
    env = env - env.mean()
    best = (-1e9, 0, 0)
    t = np.arange(len(env)) / fps
    for b in np.arange(bpm * 0.97, bpm * 1.03, 0.02):
        z = np.sum(env * np.exp(-2j * np.pi * t * b / 60))
        if abs(z) > best[0]:
            best = (abs(z), b, (-np.angle(z) / (2 * np.pi)) % 1 * 60 / b)
    return best[1], best[2]


def loop(x, bpm, bars, lo, hi):
    m = x.mean(1)
    real, off = grid(m, bpm)
    beat = 60 / real
    y = librosa.resample(m, orig_sr=SR, target_sr=22050)
    hop = 512
    mel = librosa.power_to_db(librosa.feature.melspectrogram(y=y, sr=22050, hop_length=hop, n_mels=48))
    mel = (mel - mel.mean(1, keepdims=True)) / (mel.std(1, keepdims=True) + 1e-6)
    chroma = librosa.feature.chroma_cqt(y=y, sr=22050, hop_length=hop)
    chroma = (chroma - chroma.mean(0)) / (chroma.std(0) + 1e-6)
    low = np.sqrt((np.abs(librosa.stft(y, hop_length=hop))[1:9] ** 2).mean(0))
    F = np.vstack([mel, chroma * 1.4])
    n = int(round(beat * 8 * 22050 / hop))  # 前後各兩小節
    best = None
    dur = len(m) / SR
    for nb in bars:
        L = nb * 4 * beat
        k = 0
        while True:
            t0 = off + k * beat
            k += 1
            if t0 < lo or t0 - 0.35 < 0:
                continue
            if t0 + L > min(hi, dur - 0.5):
                break
            a = int(round(t0 * 22050 / hop))
            b = int(round((t0 + L) * 22050 / hop))
            w0, w1 = min(n, a), min(n, F.shape[1] - b)
            A = F[:, a - w0 : a + w1]
            B = F[:, b - w0 : b + w1]
            s = float((A * B).mean() / np.sqrt((A**2).mean() * (B**2).mean()))
            down = low[a : a + 4].max() / (np.median(low) * 2 + 1e-6)  # 起點最好踩在大鼓上
            s += 0.05 * min(1.0, float(down)) + 0.014 * L  # 越長越不膩
            if best is None or s > best[0]:
                best = (s, t0, L, nb)
    s, t0, L, nb = best
    # 波形對齊：在前後 25 毫秒內找最合的位置
    a = int(t0 * SR)
    W = int(0.5 * SR)
    ref = m[a : a + W]
    r = int(0.025 * SR)
    b = int((t0 + L) * SR)
    e = [(float(np.dot(ref[: len(m) - b - d], m[b + d : b + d + W])), d) for d in range(-r, r, 6) if b + d + W <= len(m)]
    d = max(e)[1] if e else 0
    return a, b + d, real, nb, s


def cut(x, a, b):
    n = int(XF * SR)
    body = x[a:b].copy()
    if a >= n:
        k = np.linspace(0, 1, n)[:, None]
        body[-n:] = body[-n:] * np.cos(k * np.pi / 2) ** 2 + x[a - n : a] * np.sin(k * np.pi / 2) ** 2
    else:  # 從頭唱到尾的歌：最後 0.12 秒收掉，再從頭來
        t = int(0.12 * SR)
        body[-t:] *= np.linspace(1, 0, t)[:, None]
    return body


def main():
    src = Path(sys.argv[1])
    picks = json.loads((src / "picks.json").read_text())
    f = OUT / "cues.json"
    cues = json.loads(f.read_text()) if f.exists() else {}
    OUT.mkdir(parents=True, exist_ok=True)
    for name, q in picks.items():
        x, sr = sf.read(src / q["file"], always_2d=True)
        assert sr == SR
        x = sosfiltfilt(butter(2, 28, "highpass", fs=SR, output="sos"), x, axis=0)  # 濾掉直流偏移與聽不到的超低頻
        if q.get("whole"):  # 整首照唱，結尾自然收掉再從頭來
            a, b, real, nb, s = int(q["from"] * SR), int(q["to"] * SR), q["bpm"], 0, 1
        else:
            a, b, real, nb, s = loop(x, q["bpm"], q["bars"], q.get("from", 0.4), q.get("to", 1e9))
        b = a + round((b - a) / 480) * 480  # 長度取 10 毫秒的倍數：換成 44.1k 或 32k 取樣率時，接點仍落在整數格上
        y = cut(x, a, b)
        y = y * 10 ** ((TARGET - pyloudnorm.Meter(SR).integrated_loudness(y)) / 20)
        with tempfile.TemporaryDirectory() as d:
            # 連放三遍再壓峰值，只取中間那一遍：壓限器的狀態前後一致，跳回去才不會忽大忽小
            sf.write(f"{d}/a.wav", np.vstack([y, y, y]), SR, subtype="FLOAT")
            ff = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i"]
            subprocess.run([*ff, f"{d}/a.wav", "-af", "alimiter=limit=0.9:level=0", "-c:a", "pcm_f32le", f"{d}/b.wav"], check=True)
            z, _ = sf.read(f"{d}/b.wav", always_2d=True)
            sf.write(f"{d}/c.wav", z[len(y) - int(PRE * SR) : 2 * len(y) + int(POST * SR)], SR, subtype="FLOAT")
            subprocess.run([*ff, f"{d}/c.wav", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", q.get("rate", "112k"), "-map_metadata", "-1", str(OUT / f"{name}.mp3")], check=True)
        # 起跑點：GO 的那一刻從最有力的四小節切進去（夠接近最大聲的裡面挑最早的）
        go = 0.0
        if nb:
            four = (b - a) / SR / (nb / 4)
            m = y.mean(1)
            e = [np.sqrt((m[int(k * four * SR) : int((k + 1) * four * SR)] ** 2).mean()) for k in range(nb // 4)]
            head = [np.sqrt((m[int(k * four * SR) : int((k * four + 1.2) * SR)] ** 2).mean()) for k in range(nb // 4)]
            v = np.minimum(e, head)
            go = four * next(k for k in range(len(v)) if v[k] > 0.9 * v.max())
        cues[name] = {"start": PRE, "end": round(PRE + (b - a) / SR, 5), "go": round(PRE + go, 3), "bpm": round(float(real), 2), "gain": round(10 ** ((PLAY - TARGET) / 20), 2), "final": 1.06}
        print(f"{name}：{q['file']} 從 {a / SR:.2f} 秒剪 {(b - a) / SR:.2f} 秒（{nb} 小節、每分鐘 {real:.2f} 拍）　接縫相似 {s:.2f}　起跑點 {go:.1f} 秒　{(OUT / f'{name}.mp3').stat().st_size / 1e6:.2f} MB")
    f.write_text(json.dumps(cues, indent=1) + "\n")


main()
