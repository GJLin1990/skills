# 用 Kokoro（Apache-2.0）唸出每一句台詞。用法：python make.py 清單.json 語音資料夾 暫存資料夾 [i/n]
import sys, json, os, hashlib, subprocess, numpy as np, onnxruntime as ort, soundfile as sf
from scipy.signal import resample_poly, butter, sosfilt, sosfiltfilt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import zh
D = json.load(open(sys.argv[1])); K = sys.argv[2]; OUT = sys.argv[3]; I, N = map(int, (sys.argv[4] if len(sys.argv) > 4 else '0/1').split('/')); os.makedirs(OUT, exist_ok=True)
VOC = json.load(open(K + '/config.json'))['vocab']; o = ort.SessionOptions(); o.intra_op_num_threads = 1; S = ort.InferenceSession(K + '/kokoro.onnx', o, providers=['CPUExecutionProvider'])
load = lambda n: np.fromfile(f'{K}/voices/{n}.bin', np.float32).reshape(-1, 256); HP = butter(2, 85, 'high', fs=24000, output='sos'); LP = butter(2, 4600, 'low', fs=24000, output='sos')
def key(v, s, how): return hashlib.sha1(json.dumps([v, zh.phon(s), how, 3], sort_keys=True).encode()).hexdigest()[:16]
def one(v, s, how, seed=0):
    st = sum(load(n) * w for n, w in v['mix'].items()); k = v.get('k', 1); sp = v.get('sp', 1) * (0.84 if how == 'soft' else 1) / (1 if 'st' in v else k) * (1 + 0.05 * seed)
    ids = [VOC[c] for c in zh.phon(s) if c in VOC]; a = S.run(None, {'input_ids': np.array([[0] + ids + [0]], np.int64), 'style': st[len(ids)][None].astype(np.float32), 'speed': np.array([sp], np.float32)})[0].reshape(-1)
    if abs(k - 1) > 0.005: a = resample_poly(a, 100, round(100 * k))
    if 'st' in v: a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', '24000', '-ac', '1', '-i', '-', '-af', f"atempo={v['st']}", '-f', 'f32le', '-'], input=a.astype(np.float32).tobytes(), capture_output=True, check=True).stdout, np.float32).astype(np.float64)
    a = sosfiltfilt(HP, a); a = sosfilt(LP, a) if how == 'soft' else a
    e = np.sqrt(np.convolve(a * a, np.ones(480) / 480, 'same')); on = np.where(e > max(0.006, e.max() * 0.03))[0]; a = a[max(0, on[0] - 480):on[-1] + 1400]
    e = np.sqrt(np.convolve(a * a, np.ones(2400) / 2400, 'same')); g = (0.085 if how == 'soft' else 0.13) / np.sqrt(np.mean(e[e > e.max() * 0.25] ** 2)); a = a * g; a = np.tanh(a * 1.05) / np.tanh(1.05) * 0.97 if abs(a).max() > 0.9 else a
    n = 240; a[:n] *= np.linspace(0, 1, n); a[-900:] *= np.linspace(1, 0, 900) ** 1.5; return a.astype(np.float32)
if __name__ == '__main__':
    J = [(i, s, h) for i in D['lines'] for s, h in D['lines'][i].items()][I::N]; t = 0
    for i, s, h in J:
        f = f"{OUT}/{key(D['voices'][i], s, h)}.wav"
        if not os.path.exists(f): sf.write(f, one(D['voices'][i], s, h), 24000)
        t += sf.info(f).duration
    print(I, len(J), '句', round(t), '秒')
