# 用 VoxCPM2（Apache-2.0）錄每一句台詞：照 ref/ 裡那個角色的聲音唸。一輪一輪來：先整批唸，再聽寫檢查，唸錯、漏字、音高跑掉的下一輪重唸，最後每句留最好的一次。
# 用法：python make.py gen   清單.json 暫存資料夾 模型資料夾 VoxCPM的src資料夾 第幾輪 [只錄誰,誰]
#       python make.py check 清單.json 暫存資料夾 Whisper資料夾 i/n
#       python make.py pick  清單.json 暫存資料夾
import sys, json, os, hashlib, time, glob, numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from say import say, cc
SR = 24000; OKAY = 0.13
def key(v, s, how): return hashlib.sha1(json.dumps([v, say(s), how, 1], sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]
def load(p): return json.load(open(p, encoding='utf8'))
han = lambda s: ''.join(c for c in s if '\u4e00' <= c <= '\u9fff')
def jobs(D, only=None):  # 同一個聲音唸同一句只錄一次
    seen = {}
    for i in D['lines']:
        if only and i not in only: continue
        for s, h in D['lines'][i].items(): seen.setdefault(key(D['voices'][i], s, h), (i, s, h))
    return seen
def takes(OUT, k): return sorted(((load(p)['bad'], p[:-5]) for p in glob.glob(f'{OUT}/{k}_*.json')), key=lambda a: a[0])
def gen(D, OUT, MD, SRC, rd, only=None):
    sys.path.insert(0, SRC); import torch; torch.set_num_threads(4); torch.manual_seed(1000 + rd); from voxcpm import VoxCPM; import fast
    J = {k: v for k, v in jobs(D, only).items() if not os.path.exists(f'{OUT}/{k}_{rd}.wav') and not (takes(OUT, k) or [(1,)])[0][0] <= (OKAY if rd < 5 else 0.27)}; print('第', rd, '輪', len(J), '句', flush=True)
    if not J: return
    M = VoxCPM(MD, enable_denoiser=False, optimize=False, device='cpu').tts_model; sr = M.sample_rate; refs = {}; t0 = time.time(); st = [0, 0.0]
    for r in {D['voices'][i]['ref'] for i, _, _ in J.values()}: refs[r] = M.build_prompt_cache(reference_wav_path=f'{HERE}/ref/{r}.flac')
    def done(k, w, cut):
        sf.write(f'{OUT}/{k}_{rd}.tmp.wav', w, sr); os.replace(f'{OUT}/{k}_{rd}.tmp.wav', f'{OUT}/{k}_{rd}.wav'); st[0] += 1; st[1] += len(w) / sr
        if st[0] % 20 == 0: print(st[0], '/', len(J), round(time.time() - t0), '秒，聲音', round(st[1]), '秒', flush=True)
    # 第五輪起只補真的有問題的，改用平一點的標點，專治唸出一片安靜的短句
    # 單數輪不加語氣說明，只照著聲音唸：短句加了說明反而容易亂加字
    def job(k, i, s, h): v = D['voices'][i]; return k, refs[v['ref']], (f"({v['soft']})" if h == 'soft' else '' if rd % 2 else f"({v['how']})") + (say(s) if rd < 5 else say(s).replace('！', '。').replace('⋯⋯', '，').rstrip('，') + '。'), int(len(han(s)) * 3.2 + 14)
    fast.Batch(M, 8).go([job(k, *v) for k, v in J.items()], done); print('唸完', round(time.time() - t0), '秒', flush=True)
def check(D, OUT, WH, I, N):
    import parselmouth as pm; from faster_whisper import WhisperModel; from pypinyin import lazy_pinyin; from scipy.signal import resample_poly, butter, sosfilt, sosfiltfilt
    HP = butter(2, 80, 'high', fs=SR, output='sos'); LP = butter(2, 5200, 'low', fs=SR, output='sos'); W = WhisperModel(WH, device='cpu', compute_type='int8', cpu_threads=1); NUM = dict(zip('1234567890', '一二三四五六七八九零'))
    norm = lambda p: p.replace('zh', 'z').replace('ch', 'c').replace('sh', 's').replace('ng', 'n'); py = lambda s: [norm(x) for x in lazy_pinyin(cc(han(s)))]; filler = set('ei a o en m hu ha hai xi he ya e wa ai pu ou la'.split())
    def dist(a, b):
        d = list(range(len(b) + 1))
        for i, x in enumerate(a):
            p = d[0]; d[0] = i + 1
            for j, y in enumerate(b): p, d[j + 1] = d[j + 1], min(d[j + 1] + 1, d[j] + 1, p + (x != y))
        return d[-1]
    def hear(s, a):
        b = resample_poly(a, 2, 3).astype(np.float32); b = np.concatenate([np.zeros(4000, np.float32), b, np.zeros(6000, np.float32)])
        g, _ = W.transcribe(b, language='zh', beam_size=2, initial_prompt='以下是台灣繁體中文的對話。', condition_on_previous_text=False, without_timestamps=True); t = ''.join(NUM.get(c, c) for c in ''.join(q.text for q in g)); f = lambda l: [x for x in l if x not in filler]; A, B = f(py(say(s))), f(py(t)); return (max(0, 1 - dist(A, B) / len(A)) if A else 1.0), t
    def pitch(a): q = pm.Sound(a.astype(np.float64), SR).to_pitch_ac(time_step=0.01, pitch_floor=70, pitch_ceiling=700).selected_array['frequency']; q = q[q > 0]; return float(np.median(q)) if len(q) > 8 else 0
    def clean(w, sr, how):  # 頭尾剪乾淨、音量統一、夢話悶一點
        a = resample_poly(w.astype(np.float64), 1, sr // SR); a = sosfiltfilt(HP, a); a = sosfilt(LP, a) if how == 'soft' else a
        e = np.sqrt(np.convolve(a * a, np.ones(480) / 480, 'same')); on = np.where(e > max(0.004, e.max() * 0.03))[0]
        if not len(on): return None
        a = a[max(0, on[0] - 600):on[-1] + 1800]; e = np.sqrt(np.convolve(a * a, np.ones(2400) / 2400, 'same')); g = (0.085 if how == 'soft' else 0.13) / np.sqrt(np.mean(e[e > e.max() * 0.25] ** 2)); a = a * g; a = np.tanh(a * 1.05) / np.tanh(1.05) * 0.97 if abs(a).max() > 0.9 else a
        a[:240] *= np.linspace(0, 1, 240); a[-1200:] *= np.linspace(1, 0, 1200) ** 1.5; return a.astype(np.float32)
    J = jobs(D); F = [p for p in sorted(glob.glob(f'{OUT}/*_*.wav')) if '.tmp' not in p and not p.endswith('.c.wav') and not os.path.exists(p[:-4] + '.json') and os.path.basename(p).split('_')[0] in J][I::N]; print(len(F), '個要檢查', flush=True)
    for p in F:
        i, s, h = J[os.path.basename(p).split('_')[0]]; v = D['voices'][i]; w, sr = sf.read(p); a = clean(w, sr, h); r = dict(who=i, s=s, how=h, bad=9)
        if a is not None:
            sf.write(p[:-4] + '.c.wav', a, SR); d = len(a) / SR; q, t = hear(s, a); f = pitch(a); ch = max(1, len(han(s))); c = d / ch
            bad = (1 - q) * (0.5 if ch <= 3 else 1) + (0.25 if f and not v['lo'] * (0.7 if h == 'soft' else 0.8) <= f <= v['hi'] * 1.3 else 0) + (0.3 if c > (1.1 if ch < 4 else 0.65 if h == 'soft' else 0.45) or c < 0.085 else 0); r = dict(who=i, s=s, how=h, bad=round(bad, 3), q=round(q, 2), t=t, p=round(f), d=round(d, 2))
        json.dump(r, open(p[:-4] + '.tmp', 'w'), ensure_ascii=False); os.replace(p[:-4] + '.tmp', p[:-4] + '.json')
def pick(D, OUT):
    J = jobs(D); B = {}; miss = 0
    for k in J:
        T = takes(OUT, k)
        if not T: miss += 1; continue
        b = T[0][1]; os.replace(b + '.c.wav', f'{OUT}/{k}.wav') if os.path.exists(b + '.c.wav') else None; B[k] = load(b + '.json')
    L = sorted(B.values(), key=lambda r: -r['bad']); print(len(J), '句，還沒錄', miss, '，過關', sum(r['bad'] <= OKAY for r in L), '，平均像', round(float(np.mean([r.get('q', 0) for r in L])), 3), '，總長', round(sum(r.get('d', 0) for r in L) / 60, 1), '分')
    for r in L[:40]: print(r['bad'], r['who'], r.get('q'), r.get('p'), r.get('d'), r['s'], '→', r.get('t'))
if __name__ == '__main__':
    A = sys.argv; D = load(A[2]); OUT = A[3]; os.makedirs(OUT, exist_ok=True)
    if A[1] == 'gen': gen(D, OUT, A[4], A[5], int(A[6]), A[7].split(',') if len(A) > 7 and A[7] != 'all' else None)
    elif A[1] == 'check': check(D, OUT, A[4], *map(int, A[5].split('/')))
    else: pick(D, OUT)
