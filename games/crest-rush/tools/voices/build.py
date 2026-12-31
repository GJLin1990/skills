"""把挑好的 CC0 動物錄音剪成一條「叫聲帶」，並產生每一聲的位置表。

用法：python3 -I tools/voices/build.py <放 FSD50K 音檔的資料夾>
資料夾裡的檔名是「任意字-<編號>.wav」。編號對應的作者列在 THIRD_PARTY_NOTICES.txt。
"""
import glob, json, os, subprocess, sys, tempfile

SR = 24000
GAP = 0.09
# 編號, 起點, 長度, 速度（小於 1 會變低沉、變慢）
PICK = {
    'shiba': [('270586', .25, .27, 1.06), ('270586', .90, .27, 1.06), ('270586', 1.94, .29, 1.06), ('155309', .08, .78, 1.12)],
    'sparrow': [('47604', .03, .40, 1.14), ('47606', .05, .40, 1.14), ('47605', .02, .38, 1.14), ('47608', .04, .36, 1.14)],
    'cavy': [('47602', .01, .36, .72), ('47602', .42, .38, .72), ('47598', .03, .35, .72), ('47600', .04, .37, .72)],
    'elephant': [('350421', .06, 1.12, 1.0), ('350419', .05, 1.05, 1.0), ('350415', 5.54, .37, 1.0), ('350415', 4.56, .70, 1.0)],
    'bear': [('13789', .02, .62, .56), ('351876', .02, .62, .5), ('169143', 1.78, .62, .56)],
    'cat': [('262312', .01, .52, 1.0), ('262313', .0, .49, 1.04), ('220019', .02, .64, 1.0), ('138044', .06, 1.0, 1.0)],
}

def run(*a):
    return subprocess.run(a, check=True, capture_output=True)

src, here = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, '../../src/assets/voices.mp3')
table, t = {}, GAP
with tempfile.TemporaryDirectory() as tmp:
    parts = []
    for who, cuts in PICK.items():
        table[who] = []
        for i, (num, at, dur, rate) in enumerate(cuts):
            f = glob.glob(os.path.join(src, f'*-{num}.wav'))[0]
            wav = os.path.join(tmp, f'{who}{i}.wav')
            n = dur / rate
            hp = 70 if who == 'bear' else 180
            chain = (f'aformat=channel_layouts=mono,aresample=48000,asetrate={int(48000 * rate)},aresample={SR},'
                     f'highpass=f={hp},afade=t=in:d=0.012,afade=t=out:st={max(0, n - .09):.3f}:d=0.09')
            run('ffmpeg', '-v', 'error', '-y', '-ss', str(at), '-t', str(dur), '-i', f, '-af', chain, wav)
            # 每一聲的平均響度拉到一樣，峰值再壓住，才不會有的動物特別吵
            log = subprocess.run(['ffmpeg', '-i', wav, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
            mean = float(log.split('mean_volume:')[1].split('dB')[0])
            lev = os.path.join(tmp, f'{who}{i}l.wav')
            run('ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', f'volume={-17 - mean:.2f}dB,alimiter=limit=0.89:level=0:attack=2:release=40,apad=pad_dur={GAP}', '-ar', str(SR), lev)
            length = float(run('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', lev).stdout)
            table[who].append([round(t, 3), round(length - GAP, 3)])
            t += length
            parts.append(lev)
    lst = os.path.join(tmp, 'l.txt')
    with open(lst, 'w') as f:
        f.writelines(f"file '{p}'\n" for p in parts)
    run('ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-af', f'adelay={int(GAP * 1000)}', '-c:a', 'libmp3lame', '-b:a', '40k', '-ac', '1', '-map_metadata', '-1', out)
print(json.dumps(table), f'{t:.1f}s', os.path.getsize(out) // 1024, 'KB')
