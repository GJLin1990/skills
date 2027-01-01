"""宣傳片混音：主題曲整支放到底，疊一點遊戲自己的音效和動物叫聲，最後調到 -14 LUFS、-1 dBTP。
用法：python mix.py <主題曲.mp3> <音效資料夾> <動物叫聲.mp3> <提示表.json> <總秒數> <輸出.wav> [開場動畫.wav 秒數]
提示表：[[第幾拍, 名稱, 音量, 左右 -1～1], ...]；名稱是音效檔名，或 v:動物:第幾聲"""
import json, subprocess, sys
import numpy as np
from scipy.signal import fftconvolve

SR = 48000
BEAT = 60 / 128
song, sfxd, voices, hits, total, out = sys.argv[1:7]
splash, T0 = (sys.argv[7], float(sys.argv[8])) if len(sys.argv) > 8 else (None, 0)  # 最前面的工作室開場動畫：聲音檔、幾秒
total = float(total)
N = int(total * SR)


def load(p):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).astype(np.float64)


# ---- 主題曲：前 16 小節照原本的，再從第 9 小節接回去唱 8 小節（同一個拍點、同一句旋律，接起來是順的）
s = load(song)
off, loop = 0.12, 30.0
at = lambda t: int(round(t * SR))
x = int(0.012 * SR)
a = s[at(off): at(off + loop) + x].copy()
b = s[at(off + 15):].copy()
up = np.sin(np.linspace(0, np.pi / 2, x))[:, None]
a[-x:] *= up[::-1]  # 接點 12 毫秒互相淡入淡出
b[:x] *= up
mus = np.zeros((N + SR * 3, 2))
j0 = at(T0)
mus[j0: j0 + len(a)] += a
j = at(T0 + loop)
mus[j: j + len(b)] += b
# 結尾：最後那聲 Hey! 之後留一點殘響，不要突然斷掉
end = j + at(15)
tail = mus[end - at(0.5): end + at(0.3)].copy()
rng = np.random.default_rng(5)
t = np.arange(int(1.6 * SR)) / SR
ir = rng.standard_normal((len(t), 2)) * np.exp(-t * 4.6)[:, None]
ir /= np.sqrt((ir ** 2).sum(0))
wet = np.stack([fftconvolve(tail[:, c], ir[:, c]) for c in (0, 1)], 1) * 0.5
p = end - at(0.5)
w = min(len(wet), len(mus) - p)
mus[p: p + w] += wet[:w] * np.minimum(1, np.arange(w) / at(0.45))[:, None]

# ---- 音效
bank = {}
V = {'shiba': [[0.09, 0.255], [0.435, 0.255], [0.779, 0.274], [1.143, 0.696]], 'sparrow': [[1.93, 0.351], [2.37, 0.351], [2.811, 0.333], [3.235, 0.316]], 'cavy': [[3.64, 0.5], [4.23, 0.528], [4.848, 0.486], [5.424, 0.514]], 'elephant': [[6.028, 1.12], [7.238, 1.05], [8.378, 0.37], [8.838, 0.7]], 'bear': [[9.628, 1.107], [10.825, 1.24], [12.155, 1.107]], 'cat': [[13.353, 0.52], [13.963, 0.471], [14.524, 0.64], [15.254, 1.0]]}
vo = load(voices)


def clip(n):
    if n not in bank:
        if n.startswith('v:'):
            _, who, k = n.split(':')
            o, d = V[who][int(k)]
            c = vo[at(o): at(o + d)].copy()
        else:
            c = load(f'{sfxd}/{n}.wav').copy()
        f = min(200, len(c) // 4)
        c[-f:] *= np.linspace(1, 0, f)[:, None]
        bank[n] = c / max(1e-6, np.abs(c).max())
    return bank[n]


fx = np.zeros_like(mus)
duck = np.ones(len(mus))
for h in json.load(open(hits)):
    beat, n, g = h[:3]
    pan = h[3] if len(h) > 3 else 0
    c = clip(n) * g * np.array([np.sqrt((1 - pan) / 2), np.sqrt((1 + pan) / 2)]) * 1.3
    i = at(T0 + beat * BEAT)
    e = min(len(fx), i + len(c))
    fx[i:e] += c[: e - i]
    if n.startswith('v:') or g >= 0.5:  # 動物開口、大聲響的時候音樂讓一點點
        L = e - i + at(0.12)
        k = np.ones(L) * 0.78
        r = at(0.06)
        k[:r] = np.linspace(1, 0.78, r)
        k[-at(0.12):] = np.linspace(0.78, 1, at(0.12))
        m = min(L, len(duck) - i)
        duck[i: i + m] = np.minimum(duck[i: i + m], k[:m])
mus *= 0.8 / np.abs(mus).max()
y = (mus * duck[:, None] + fx * 0.8)[:N]
if splash:  # 開場動畫的鈴聲比歌小聲一點，尾音繼續留在第一個鏡頭底下
    c = load(splash) * 1.35
    y[: len(c)] += c
fo = at(0.35)
y[-fo:] *= (np.cos(np.linspace(0, np.pi, fo)) / 2 + 0.5)[:, None]


def write(p, y):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-c:a', 'pcm_s24le', p], input=y.astype(np.float32).tobytes(), check=True)


write(out + '.raw.wav', y)
m = subprocess.run(['ffmpeg', '-hide_banner', '-i', out + '.raw.wav', '-af', 'loudnorm=I=-14:TP=-1.2:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
d = json.loads(m[m.rindex('{'):])
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', out + '.raw.wav', '-af', f"loudnorm=I=-14:TP=-1.2:LRA=11:measured_I={d['input_i']}:measured_TP={d['input_tp']}:measured_LRA={d['input_lra']}:measured_thresh={d['input_thresh']}:offset={d['target_offset']}:linear=true", '-ar', str(SR), '-c:a', 'pcm_s24le', out], check=True)
r = subprocess.run(['ffmpeg', '-hide_banner', '-i', out, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
print('\n'.join(l.strip() for l in r[r.rindex('Summary'):].splitlines() if 'I:' in l or 'Peak' in l or 'LRA:' in l))
# 接點順不順：拍點前後的波形跳動，跟整首歌平常的跳動比
q = np.abs(np.diff(y[:, 0]))
print('接點最大跳動', round(float(q[j - 400: j + 400].max()), 4), '　整首 99.9%', round(float(np.quantile(q, 0.999)), 4))
