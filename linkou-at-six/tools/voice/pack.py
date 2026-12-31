# 把錄好的每一句壓成 mp3，一個角色接成一個檔，再寫一張「哪一句在哪裡」的表。用法：python pack.py 清單.json 暫存資料夾
import sys, json, os, subprocess, soundfile as sf
from concurrent.futures import ThreadPoolExecutor
import make
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets'); OUT = sys.argv[2]; D = make.load(sys.argv[1])
def enc(a):
    i, s, h = a; f = f"{OUT}/{make.key(D['voices'][i], s, h)}.wav"
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '40k', '-map_metadata', '-1', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], capture_output=True, check=True); return r.stdout, sf.info(f).duration
T = {}; tot = 0; n = 0
for i in D['lines']:
    L = list(D['lines'][i].items())
    with ThreadPoolExecutor(3) as ex: R = list(ex.map(enc, [(i, s, h) for s, h in L]))
    t = {}; at = 0
    with open(f'{ROOT}/voice/{i}.mp3', 'wb') as f:
        for (s, _), (b, d) in zip(L, R): f.write(b); t[s] = [at, len(b), round(d, 2)]; at += len(b); n += 1
    T[i] = t; tot += at
json.dump(T, open(f'{ROOT}/voice.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(n, '句', round(tot / 1e6, 2), 'MB')
