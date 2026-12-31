# 主角的聲音：用 BreezyVoice（聯發科創新基地，Apache-2.0）的 ONNX 版唸，台灣腔最自然。唸好的放進同一個暫存資料夾，接著用 make.py check / pick 挑最好的一次。
# 用法：python breezy.py 清單.json 暫存資料夾 模型資料夾 第幾輪 i/n
import sys, os, json, base64, numpy as np, onnxruntime as ort, tiktoken, soundfile as sf
from scipy.signal import resample_poly
import make
D, EOS, SR = 1024, 4096, 22050
MAP = [('歹勢', '拍謝'), ('⋯⋯', '，'), ('一、二、三', '一，二，三')]
class BZ:
    def __init__(s, M, th=4):
        o = ort.SessionOptions(); o.intra_op_num_threads = th; f = lambda n: ort.InferenceSession(f'{M}/{n}.onnx', o, providers=['CPUExecutionProvider']); s.f = f; s.M = M
        s.te, s.llm, s.fe, s.es, s.hi = [f(n) for n in ('text_encoder', 'llm_step', 'flow_encoder', 'flow_estimator', 'hift')]
        s.emb = np.fromfile(f'{M}/speech_embedding.f16', np.float16).reshape(-1, D); s.sos = np.fromfile(f'{M}/sos_task.f32', np.float32).reshape(2, D)
        R = {}
        for l in open(f'{M}/tokenizer/multilingual.tiktoken'):
            if l.strip(): a, b = l.split(); R[base64.b64decode(a.rstrip('=') + '=' * (-len(a.rstrip('=')) % 4)) if a != '=' else b''] = int(b)
        sp = json.load(open(f'{M}/tokenizer/special_tokens.json')); s.tk = tiktoken.Encoding('bz', pat_str=r"""'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+""", mergeable_ranks=R, special_tokens={k: 50257 + i for i, k in enumerate(sp)}); s.sp = sp
        s.past = [n for i in range(14) for n in (f'past_key_{i}', f'past_value_{i}')]; s.out = [o.name for o in s.llm.get_outputs()]
    enc = lambda s, t: s.tk.encode(t, allowed_special='all')
    def voice(s, n):
        d = json.load(open(f'{s.M}/voices/{n}.json')); d['feat'] = np.fromfile(f'{s.M}/voices/{n}.feat.f16', np.float16).astype(np.float32).reshape(80, -1); return d
    def tokens(s, t, v, rng, temp=1.0, k=25):
        tg = s.enc(t); tx = np.array([[*v['prompt_text'], *tg]], np.int64); e = s.te.run(None, {'text': tx})[0][0]; pr = v['prompt_speech_token']
        x = np.concatenate([s.sos[:1], np.array(v['llm_spk'], np.float32)[None], e, s.sos[1:], s.emb[pr].astype(np.float32)]).astype(np.float16)[None]; P = {n: np.zeros((1, 16, 0, 64), np.float16) for n in s.past}; out = []; mn, mx = len(tg) * 3, len(tg) * 30
        for i in range(mx):
            r = dict(zip(s.out, s.llm.run(None, {'xs': x, **P}))); lp = r['logp'].reshape(-1).astype(np.float64) / temp
            if i < mn: lp[EOS] = -1e9
            o = np.argpartition(-lp, k)[:k]; p = np.exp(lp[o] - lp[o].max()); t_ = int(rng.choice(o, p=p / p.sum())); 
            if t_ == EOS: break
            out.append(t_); P = {n: r[n.replace('past', 'present')] for n in s.past}; x = s.emb[t_][None, None]
        return out
    def flow(s, tok, v, rng, steps=10, cfg=0.7):
        al = np.array([[*v['prompt_speech_token'], *tok]], np.int64); P = v['prompt_frames']; F = int(len(tok) / 50 * SR / 256); T = P + F
        e = dict(zip([o.name for o in s.fe.get_outputs()], s.fe.run(None, {'token': al, 'embedding': np.array([v['embedding']], np.float32), 'frame_ref': np.zeros(T, np.float32)})))
        mu = np.zeros((2, 80, T), np.float32); mu[0] = e['mu'].reshape(80, T); sp = np.zeros((2, 80), np.float32); sp[0] = e['spks'].reshape(80); c = np.zeros((2, 80, T), np.float32); c[0, :, :P] = v['feat'][:, :P]; m = np.ones((2, 1, T), np.float32); x = rng.standard_normal((80, T)).astype(np.float32); ts = 1 - np.cos(np.arange(steps + 1) / steps * 0.5 * np.pi)
        for i in range(steps):
            d = s.es.run(None, {'x': np.stack([x, x]), 'mask': m, 'mu': mu, 't': np.array([ts[i]] * 2, np.float32), 'spks': sp, 'cond': c})[0]; x = x + np.float32(ts[i + 1] - ts[i]) * ((1 + cfg) * d[0] - cfg * d[1])
        return x[:, P:].astype(np.float32)
    def wav(s, mel, rng): F = mel.shape[1]; return s.hi.run(None, {'mel': mel[None], 'phase': (rng.uniform(-np.pi, np.pi, (1, 9, 1))).astype(np.float32), 'noise': rng.standard_normal((1, 1, 256 * F)).astype(np.float32)})[0].reshape(-1)
    def say(s, t, v, seed=0, temp=1.0, steps=10): rng = np.random.default_rng(seed); k = s.tokens(t, v, rng, temp); return s.wav(s.flow(k, v, rng, steps), rng) if k else np.zeros(100, np.float32)
if __name__ == '__main__':
    A = sys.argv; J = make.jobs(make.load(A[1]), ['hero']); OUT, rd = A[2], int(A[4]); I, N = map(int, A[5].split('/')); B = BZ(A[3], 2); v = B.voice('male_zh')
    todo = [(k, s) for k, (_, s, _) in J.items() if not os.path.exists(f'{OUT}/{k}_{rd}.wav') and (rd < 3 or (make.takes(OUT, k) or [(1,)])[0][0] > make.OKAY)][I::N]; print(len(todo), '句', flush=True)
    for n, (k, s) in enumerate(todo):
        t = s
        for a, b in MAP: t = t.replace(a, b)
        w = B.say(t, v, rd * 1000 + n); w = resample_poly(w.astype(np.float64), 320, 147); sf.write(f'{OUT}/{k}_{rd}.tmp.wav', w, 48000); os.replace(f'{OUT}/{k}_{rd}.tmp.wav', f'{OUT}/{k}_{rd}.wav'); print(n, s, round(len(w) / 48000, 2), flush=True)
