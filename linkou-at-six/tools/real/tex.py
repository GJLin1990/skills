# 貼圖：膚色、眼睛、頭髮、衣服重新上色，合成每個人一張彩色圖、一張法線＋粗糙度、一張半透明（頭髮片、睫毛）
# 用法：python3 -I tools/real/tex.py <貼圖 png 資料夾> <髮束圖資料夾> <輸出資料夾> [id…]
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC, HAIR, OUT = sys.argv[1:4]; only = sys.argv[4:]
N = 2048
def load(n, k, mode='RGB'):
    p = f'{SRC}/{n}/{k}.png'
    m = Image.open(p).convert(mode)
    if m.size != (N, N): m = m.resize((N, N), Image.LANCZOS)
    return np.asarray(m).astype(np.float32) / 255
def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], np.float32) / 255
lin = lambda c: c ** 2.2
srgb = lambda c: np.clip(c, 0, 1) ** (1 / 2.2)
def blur(a, r):
    if a.ndim == 2: return np.asarray(Image.fromarray(a.astype(np.float32), 'F').filter(ImageFilter.BoxBlur(r)).filter(ImageFilter.BoxBlur(r))) if False else box(box(a, r), r)
    return np.stack([blur(a[..., i], r) for i in range(a.shape[2])], 2)
def box(a, r):
    for ax in (0, 1):
        p = np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in (0, 1)], 'edge'); c = np.cumsum(p, ax, dtype=np.float64); n = a.shape[ax]
        a = ((np.take(c, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, range(0, n), ax)) / (2 * r + 1)).astype(np.float32)
    return a
def hsv(c):
    mx = c.max(2); mn = c.min(2); d = mx - mn + 1e-6; r, g, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) / 6; return h, np.where(mx > 0, d / (mx + 1e-6), 0), mx
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N
def rect(l): m = np.zeros((N, N), np.float32); [m.__setitem__((slice(int(b * N), int(d * N)), slice(int(a * N), int(c * N))), 1) for a, b, c, d in l]; return m
lum = lambda c: c @ np.array([0.3, 0.59, 0.11], np.float32)
def tint(c, m, col, k=1.0, contrast=1.0, flat=0.0):  # 換顏色，保留布料的明暗
    m = np.clip(m, 0, 1); L = lum(c); s = m.sum() + 1e-6; mean = (L * m).sum() / s; r = np.clip(L / (mean + 1e-4), 0, 3.2) ** contrast
    if flat: r = r * (1 - flat) + flat * np.clip(L / (blur(L, 40) + 1e-3), 0.3, 2)
    n = np.clip(hexc(col)[None, None] * r[..., None] * k, 0, 1); return c * (1 - m[..., None]) + n * m[..., None]
def skin_mask(c):
    h, s, v = hsv(c); return ((h < 0.125) | (h > 0.97)) & (s > 0.16) & (s < 0.80) & (v > 0.30)
def fix_skin(c, m, tone, keep=0.85):  # 膚色：平均值移到指定的顏色，留下紅潤的變化，黑眼圈和雜點淡一點
    mm = m > 0.5; mean = c[mm].mean(0); t = hexc(tone); d = (c - mean) * keep; n = t[None, None] + d; k = np.clip(m, 0, 1)[..., None]; return np.clip(c * (1 - k) + n * k, 0, 1)
def fill(c, r):  # 把某一塊圖案蓋掉：用左右兩邊的顏色補
    a, b, cc, d = [int(q * N) for q in r]; L = c[b:d, max(0, a - 12):a].mean(1, keepdims=True); R = c[b:d, cc:cc + 12].mean(1, keepdims=True); t = np.linspace(0, 1, cc - a)[None, :, None]; pat = L * (1 - t) + R * t; g = np.random.default_rng(1).normal(0, 0.012, pat.shape[:2])[..., None]; c = c.copy(); c[b:d, a:cc] = np.clip(blur(pat, 3) + g, 0, 1); return c
def noise(seed, n):
    g = np.random.default_rng(seed).random((n, n)).astype(np.float32); return np.asarray(Image.fromarray(g).resize((N, N), Image.BICUBIC))
def ridges(seed, n): return sum((1 - np.abs(noise(seed + i, n * 2 ** i) * 2 - 1)) ** (9 + 5 * i) * 0.6 ** i for i in range(3))
EYE = (0.262, 0.931)
def eyes(c, col='#3a2115'):
    d = np.hypot(X - EYE[0], Y - EYE[1]); m = np.clip((0.0215 - d) / 0.003, 0, 1); L = lum(c); n = hexc(col)[None, None] * np.clip(L / 0.36, 0.12, 2.3)[..., None]; c = c * (1 - m[..., None]) + n * m[..., None]; w = np.clip((0.062 - d) / 0.02, 0, 1) * (1 - np.clip((0.024 - d) / 0.003, 0, 1)) * (hsv(c)[1] < 0.28); return np.clip(c * (1 + w[..., None] * 0.10), 0, 1)
def head(cfg, src):
    c = load(src, 'head_color'); sk = skin_mask(c).astype(np.float32); hr = cfg.get('hairbox'); up = Y < 0.88; tooth = ((X < 0.24) & (Y > 0.70)) | ((X < 0.35) & (Y > 0.80)); s = np.clip(blur(sk, 5) * 1.3 - 0.12, 0, 1) * up * (1 - tooth)
    if cfg.get('hair'):
        L = lum(c); dark = np.clip(1 - s * 1.15, 0, 1) * ((Y < cfg.get('hy', 0.55)) & ~((np.abs(X - 0.5) < 0.17) & (Y > cfg.get('fy', 0.235))) | rect(cfg.get('hr', [])).astype(bool)); c = tint(c, blur(dark, 2), cfg['hair'], 1.0, cfg.get('hc', 0.9))
    if cfg.get('blond'):  # 金髮和膚色太像，用手畫的髮際線分開
        im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im); P = lambda l: [(x * N, y * N) for x, y in l]; d.polygon(P([(0, 0), (1, 0), (1, 0.45), (0.86, 0.45), (0.80, 0.40), (0.79, 0.33), (0.715, 0.318), (0.676, 0.272), (0.640, 0.222), (0.588, 0.186), (0.560, 0.150), (0.515, 0.148), (0.44, 0.185), (0.40, 0.225), (0.365, 0.29), (0.30, 0.295), (0.22, 0.32), (0.20, 0.40), (0.14, 0.45), (0, 0.45)]), fill=255); d.polygon(P([(0.55, 0.92), (0.55, 0.80), (0.78, 0.62), (1, 0.60), (1, 1), (0.86, 0.90), (0.74, 0.92)]), fill=255); hm = blur(np.asarray(im).astype(np.float32) / 255, 10); hh = hsv(c)[0]; hm = hm * np.where(Y > 0.6, (hh > 0.075) & (hsv(c)[1] > 0.2), ~(((X < 0.06) | (X > 0.94)) & (Y > 0.16) & (Y < 0.26) & (hh < 0.06))); hm = blur(hm.astype(np.float32), 2); c = tint(c, hm, cfg['blond'], 1.0, 0.95); s = s * (1 - np.clip(hm * 1.2, 0, 1))
    if cfg.get('hp'):  # 棕髮和膚色也很像：照著髮際線描一圈，圈裡都算頭髮
        im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im); [d.polygon([(x * N, y * N) for x, y in p], fill=255) for p in cfg['hp']]; hm = np.asarray(im).astype(np.float32) / 255
        if cfg.get('crown'):  # 頭頂補一點頭髮：從兩側借髮絲過來
            x0, x1, y1 = cfg['crown']; e = y1 - 0.030 * ((X - 0.5) / (x1 - 0.5)) ** 2 + 0.010 * (noise(9, 60) - 0.5); q = blur(((X > x0) & (X < x1) & (Y < e)).astype(np.float32), 9); src2 = np.where((X < 0.5)[..., None], np.roll(c, int(0.27 * N), 1), np.roll(c, -int(0.27 * N), 1)); src2 = np.roll(src2, -int(0.10 * N), 0); c = c * (1 - q[..., None]) + src2 * q[..., None]; hm = np.maximum(hm, q)
        hm = blur(hm, cfg.get('hs', 7)); c = tint(c, hm, cfg['hc2'], 1.0, 0.95); s = s * (1 - np.clip(hm * 1.25, 0, 1))
    c = fix_skin(c, s, cfg['skin'], cfg.get('sk', 0.85)); 
    if cfg.get('brow'):
        for sx in (-1, 1): b = np.exp(-(((np.abs(X - 0.5) - 0.066) / 0.050) ** 2) ** 2 - ((Y - 0.246 - 0.10 * (np.abs(X - 0.5) - 0.066)) / 0.014) ** 2) * (np.sign(X - 0.5) == sx) * np.clip((blur(lum(c), 14) - lum(c)) * 9, 0, 1) * cfg['brow']; c = c * (1 - b[..., None] * 0.75)
    if cfg.get('blush'):
        for x in (0.5 - 0.092, 0.5 + 0.092): b = np.exp(-(((X - x) / 0.045) ** 2 + ((Y - 0.335) / 0.032) ** 2)) * cfg['blush']; c = c * (1 - b[..., None] * np.array([0.0, 0.20, 0.16]))
    if cfg.get('beard'): b = np.exp(-(((X - 0.5) / 0.115) ** 2 + ((Y - 0.445) / 0.060) ** 2) ** 2) * cfg['beard'] * (0.75 + 0.5 * noise(3, 700)); c = c * (1 - b[..., None] * np.array([0.34, 0.30, 0.26]))
    if cfg.get('lip'): h_, s_, v_ = hsv(c); b = np.exp(-(((X - 0.5) / 0.05) ** 2 + ((Y - cfg.get('ly', 0.405)) / 0.020) ** 2) ** 2) * cfg['lip'] * np.clip((c[..., 0] - c[..., 1] - 0.16) * 6, 0, 1); c = c * (1 - b[..., None]) + hexc(cfg.get('lipc', '#b0605a')) * b[..., None] * (lum(c)[..., None] / 0.5)
    return eyes(np.clip(c, 0, 1), cfg.get('eye', '#3a2115'))
def outfit_hero(c, nrm, rough):
    h, s, v = hsv(c); cx = (X > 0.285) & (X < 0.715); jean = ((X < 0.295) | (X > 0.705)) & (Y < 0.432); xe = np.minimum(X, 1 - X); hand = (Y > 0.825) & (xe < np.where(Y < 0.865, 0.262, 0.246 - (Y - 0.865) * 0.27)) & (s > 0.2) & (v > 0.3); shoe = (Y > 0.70) & (xe > 0.20) & (xe < 0.322 + (Y - 0.862) * 0.85) & (Y > 0.862) & ~hand; sole = (Y > 0.695) & (Y <= 0.862) & (((X > 0.24) & (X < 0.312)) | ((X > 0.688) & (X < 0.76)))
    red = (((h < 0.065) | (h > 0.96)) & (s > 0.24)).astype(np.float32); shirt = np.clip(blur(red, 3) * 1.6 - 0.3, 0, 1) * ~jean * ~hand * ~shoe * ~sole; jack = np.clip(1 - shirt, 0, 1) * ~jean * ~hand * ~shoe * ~sole * (v > 0.02)
    # 外套：深咖啡蠟布，刮痕透出紅棕色
    rg = np.clip(ridges(11, 9) * 0.55 + ridges(40, 18) * 0.35, 0, 1); big = noise(5, 14); grain = noise(77, 900) - 0.5; L = lum(c); det = np.clip(L / (blur(L, 26) + 1e-3), 0.35, 1.8) ** 0.8; shade = np.clip(blur(L, 18) / 0.24, 0.35, 1.35) ** 0.55
    jc = hexc('#432e23')[None, None] * (0.80 + 0.36 * big)[..., None] * (det * shade * (1 + grain * 0.10))[..., None]; jc = jc * (1 - (rg * 0.42)[..., None]) + hexc('#7a4a2c')[None, None] * (rg * 0.42 * shade)[..., None]
    c = c * (1 - jack[..., None]) + np.clip(jc, 0, 1) * jack[..., None]; c = tint(c, shirt, '#c4561c', 0.95, 0.75); c = tint(c, jean.astype(np.float32), '#262f42', 0.92, 0.7); c = tint(c, sole.astype(np.float32), '#46301f'); sm = shoe.astype(np.float32) * (v > 0.02); red2 = np.clip(blur(((h < 0.09) & (s > 0.3) & (v > 0.22)).astype(np.float32), 3) * 1.5, 0, 1); c = tint(c, sm * red2, '#a06c30', 0.90, 0.6); c = tint(c, sm * (1 - red2), '#4a3022', 1.0, 0.6)
    im = Image.fromarray((c * 255).astype(np.uint8)); d = ImageDraw.Draw(im, 'RGBA'); bump = Image.new('L', (N, N), 128); bd = ImageDraw.Draw(bump); st = (176, 104, 56, 210); dk = (22, 13, 9, 235)
    def stitch(p, col=st, w=3, dash=9, gap=6):
        for (x0, y0), (x1, y1) in zip(p, p[1:]):
            l = max(1, np.hypot(x1 - x0, y1 - y0)); n = int(l / (dash + gap))
            for i in range(n + 1): a = i * (dash + gap) / l; b = min(1, a + dash / l); a < 1 and d.line([(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a), (x0 + (x1 - x0) * b, y0 + (y1 - y0) * b)], fill=col, width=w)
    def snap(x, y, r=11): d.ellipse([x - r - 2, y - r, x + r + 2, y + r + 4], fill=(10, 6, 4, 150)); d.ellipse([x - r, y - r, x + r, y + r], fill=(142, 104, 56, 255)); d.ellipse([x - r * .72, y - r * .72, x + r * .72, y + r * .72], outline=(92, 62, 30, 255), width=2); d.ellipse([x - r * .5, y - r * .6, x + r * .1, y - r * .05], fill=(226, 192, 128, 230)); bd.ellipse([x - r, y - r, x + r, y + r], fill=190)
    # 口袋蓋、縫線
    for x0, x1 in ((664, 842), (1206, 1384)):
        d.polygon([(x0 - 4, 1346), (x1 + 4, 1346), (x1 + 4, 1410), (x1 - 14, 1424), (x0 + 14, 1424), (x0 - 4, 1410)], fill=(52, 33, 24, 255)); d.line([(x0 - 4, 1410), (x0 + 14, 1424), (x1 - 14, 1424), (x1 + 4, 1410)], fill=dk, width=6); d.line([(x0 - 4, 1346), (x1 + 4, 1346)], fill=dk, width=4); bd.polygon([(x0 - 4, 1346), (x1 + 4, 1346), (x1 + 4, 1410), (x1 - 14, 1424), (x0 + 14, 1424), (x0 - 4, 1410)], fill=170)
        stitch([(x0 + 4, 1356), (x1 - 4, 1356)]); stitch([(x0 + 4, 1402), (x0 + 18, 1414), (x1 - 18, 1414), (x1 - 4, 1402)]); snap((x0 + x1) // 2, 1392); stitch([(x0 + 6, 1430), (x0 + 6, 1524), (x1 - 6, 1524), (x1 - 6, 1430)])
    # 胸前那顆口袋收掉、扣眼收掉，拉鍊和銅釦
    arr = np.asarray(im).astype(np.float32) / 255; m = blur(rect([(0.574, 0.516, 0.645, 0.608)]), 8); arr = arr * (1 - m[..., None]) + arr[:, ::-1] * m[..., None]; nf = nrm[:, ::-1].copy(); nf[..., 0] = 1 - nf[..., 0]; nrm = nrm * (1 - m[..., None]) + nf * m[..., None]; m2 = blur(rect([(0.545, 0.598, 0.568, 0.612), (0.548, 0.653, 0.572, 0.667), (0.432, 0.590, 0.456, 0.612), (0.428, 0.650, 0.452, 0.670)]), 4); arr = arr * (1 - m2[..., None]) + np.roll(arr, -int(0.030 * N), 0) * m2[..., None]
    im = Image.fromarray((arr * 255).astype(np.uint8)); d = ImageDraw.Draw(im, 'RGBA'); sh = shirt > 0.5; edge = []
    for y in range(1186, 1580, 9):
        row = np.where(sh[y, 880:1040])[0]; r2 = np.where(sh[y, 1010:1180])[0]
        if len(row) and len(r2):
            xl = 880 + row[0]; xr = 1010 + r2[-1]; d.rectangle([xl - 13, y - 5, xl + 3, y + 5], fill=(34, 22, 16, 255)); d.rectangle([xl - 8, y - 3, xl + 1, y + 2], fill=(196, 152, 84, 255)); d.rectangle([xr - 3, y - 5, xr + 13, y + 5], fill=(34, 22, 16, 255)); d.rectangle([xr - 1, y - 3, xr + 8, y + 2], fill=(196, 152, 84, 255)); edge.append((xl, xr, y))
    for i in range(4, len(edge), 8): snap(edge[i][0] - 40, edge[i][2], 6); snap(edge[i][1] + 40, edge[i][2])
    if edge: stitch([(a - 62, y) for a, _, y in edge[::4]]); stitch([(b + 62, y) for _, b, y in edge[::4]])
    c = np.asarray(im).astype(np.float32) / 255; hb = blur(np.asarray(bump).astype(np.float32) / 255, 2); gx = np.gradient(hb, axis=1) * 5; gy = np.gradient(hb, axis=0) * 5; nrm[..., 0] = np.clip(nrm[..., 0] - gx, 0, 1); nrm[..., 1] = np.clip(nrm[..., 1] + gy, 0, 1)
    rough = np.where(jack > 0.5, 0.66 - rg * 0.10 + (big - 0.5) * 0.10, rough); rough = np.where(shoe, 0.80, rough); rough = np.where(shirt > 0.5, 0.86, rough); rough = np.where(jean, 0.92, rough); return c, nrm, rough
def body(cfg, src):
    c = load(src, 'body_color'); n = load(src, 'body_normal')[..., :3]; sp = lum(load(src, 'body_specular')); r = np.clip(0.95 - 0.75 * sp, 0.35, 0.95)
    if cfg.get('hero'): c, n, r = outfit_hero(c, n, r)
    for q in cfg.get('chest', []): m = rect([q]) * skin_mask(c); c = fix_skin(c, np.clip(blur(m.astype(np.float32), 2), 0, 1), cfg['skin'], 0.6)
    for q in cfg.get('fill', []): c = fill(c, q)
    for o in cfg.get('tint', []):
        h, s, v = hsv(c); m = rect(o['r']) if 'r' in o else np.ones((N, N), np.float32)
        if 'not' in o: m = m * (1 - rect(o['not']))
        if 'h' in o: a, b = o['h']; m = m * (((h >= a) & (h <= b)) if a <= b else ((h >= a) | (h <= b)))
        if 's' in o: m = m * ((s >= o['s'][0]) & (s <= o['s'][1]))
        if 'v' in o: m = m * ((v >= o['v'][0]) & (v <= o['v'][1]))
        if o.get('noskin'): m = m * (1 - np.clip(blur(skin_mask(c).astype(np.float32), 3) * 1.4, 0, 1))
        c = tint(c, blur(m.astype(np.float32), 1) if o.get('soft', 1) else m, o['c'], o.get('k', 1), o.get('g', 0.9))
    hp = (np.minimum(X, 1 - X) < np.where(Y < 0.865, 0.262, 0.246 - (Y - 0.865) * 0.27)) if cfg.get('handpoly') else 1
    if cfg.get('hands'): m = hp * rect(cfg['hands']) * skin_mask(c) if not cfg.get('dark') else rect(cfg['hands']) * (hsv(c)[2] > 0.08); c = fix_skin(c, np.clip(blur(m.astype(np.float32), 2), 0, 1), cfg['skin'], cfg.get('hk', 0.8))
    return c, n, r
def make(id, cfg):
    bc, bn, br = body(cfg, cfg['body']); hc = head(cfg, cfg['head']); hn = load(cfg['head'], 'head_normal')[..., :3]; hs = lum(load(cfg['head'], 'head_specular')); hr = np.clip(0.74 - 0.42 * hs, 0.36, 0.9); hr = np.where(np.hypot(X - EYE[0], Y - EYE[1]) < 0.07, 0.12, hr); hn = 0.5 + (hn - 0.5) * np.array([cfg.get('wr', 0.75), cfg.get('wr', 0.75), 1.0])
    pil = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)); sz = 1024
    # 藍色通道：皮膚 0–0.42、衣服和頭髮 0.51–1
    enc = lambda r, m: np.where(m, np.clip((r - 0.26) / 1.05, 0, 0.42), np.clip((r - 0.08) / 1.9 + 0.5, 0.51, 1)); smooth = lambda m: blur(m.astype(np.float32), 5) > 0.5; bs = smooth(skin_mask(bc) & (rect(cfg.get('hands', []) + cfg.get('bare', [])) > 0)); hsk = smooth(skin_mask(hc) & (Y < 0.88) & ~(((X < 0.24) & (Y > 0.70)) | ((X < 0.35) & (Y > 0.80)))); br = enc(br, bs); hr = enc(np.where(hsk, np.clip(hr, 0.40, 0.62), hr), hsk)
    for o in cfg.get('pads', []): d = [int(q * N) for q in o['r']]; hc[d[1]:d[3], d[0]:d[2]] = hexc(o['c'])
    im = Image.new('RGB', (sz * 2, sz)); im.paste(pil(bc).resize((sz, sz), Image.LANCZOS), (0, 0)); im.paste(pil(hc).resize((sz, sz), Image.LANCZOS), (sz, 0)); im.save(f'{OUT}/{id}.c.webp', quality=86, method=6)
    nn = lambda n, r: np.stack([n[..., 0], n[..., 1], r], 2); im = Image.new('RGB', (sz, sz // 2)); im.paste(pil(nn(bn, br)).resize((sz // 2, sz // 2), Image.LANCZOS), (0, 0)); im.paste(pil(nn(hn, hr)).resize((sz // 2, sz // 2), Image.LANCZOS), (sz // 2, 0)); im.save(f'{OUT}/{id}.n.webp', quality=88, method=6)
    # 半透明：左邊原本的睫毛、髮片；右邊新做的髮束
    o = Image.new('RGBA', (1024, 512), (0, 0, 0, 0)); p = f"{SRC}/{cfg['head']}/opacity_color.png"
    if os.path.exists(p):
        a = np.asarray(Image.open(p).convert('RGBA').resize((1024, 1024), Image.LANCZOS)).astype(np.float32) / 255; rgb = a[..., :3]
        if cfg.get('hair'): L = lum(rgb); m = a[..., 3] > 0.1; rgb = np.clip(hexc(cfg['hair'])[None, None] * np.clip(L / (L[m].mean() + 1e-3), 0.25, 2.4)[..., None], 0, 1)
        ok = a[..., 3] * np.clip((lum(rgb) - 0.022) * 40, 0, 1); ok = blur((ok > 0.5).astype(np.float32), 1) > 0.6; rgb = np.where(((a[..., 3] > 0.35) & ok)[..., None], rgb, bleed(rgb, ok * 1.0))  # 髮片中間全黑的地方填成頭髮的顏色
        a = np.dstack([bleed(rgb, a[..., 3]), np.clip(a[..., 3] * 1.15, 0, 1)]); o.paste(Image.fromarray((a * 255).astype(np.uint8), 'RGBA').resize((512, 512), Image.LANCZOS), (0, 0))
    if not cfg.get('strand') and os.path.exists(p):  # 髮片比頭上的頭髮黑，亮度對齊
        a = np.asarray(o).astype(np.float32) / 255; w = a[:, :512, 3] > 0.5; L = lum(hc); hm = (L < 0.30) & (L > 0.03) & (Y < 0.32); g = np.clip(L[hm].mean() / (lum(a[:, :512, :3])[w].mean() + 1e-3), 0.9, 2.2) if w.any() and hm.any() else 1; a[:, :512, :3] = np.clip(a[:, :512, :3] * g, 0, 1); o = Image.fromarray((a * 255).astype(np.uint8), 'RGBA')
    if cfg.get('strand'): k, lo, hi = cfg['strand']; a = np.asarray(Image.open(f'{HAIR}/{k}.png').convert('RGBA')).astype(np.float32) / 255; g = a[..., 0:1]; rgb = hexc(lo) * (1 - g) + hexc(hi) * g; t = np.linspace(0, 1, 1024)[:, None, None]; rgb = rgb * (0.50 + 0.62 * np.clip(t * 2.2, 0, 1)); a = np.dstack([bleed(np.clip(rgb, 0, 1), a[..., 3]), np.clip(a[..., 3] * 1.1, 0, 1)]); o.paste(Image.fromarray((a * 255).astype(np.uint8), 'RGBA').resize((512, 512), Image.LANCZOS), (512, 0))
    o.save(f'{OUT}/{id}.o.webp', quality=84, method=6, exact=True); print(id, *[f"{os.path.getsize(f'{OUT}/{id}.{k}.webp') // 1024}KB" for k in 'cno'])
def bleed(rgb, a):  # 透明的地方填滿旁邊的髮色，縮小時才不會有黑邊
    w = (a > 0.35).astype(np.float32); acc = rgb * w[..., None]; ww = w.copy(); out = rgb.copy(); done = w > 0
    for r in (2, 6, 18, 60): A = blur(acc, r); W = blur(ww, r); m = (~done) & (W > 1e-3); out[m] = A[m] / W[m][:, None]; done |= m
    out[~done] = acc.sum((0, 1)) / max(1, ww.sum()); return out
HB = [(0, 0.82, 0.27, 1), (0.73, 0.82, 1, 1)]; HT = [(0, 0, 0.17, 0.30), (0.83, 0, 1, 0.30)]
CFG = {
 'hero': dict(head='Male_Adult_10', body='Male_Adult_07', hero=1, skin='#d9a07c', sk=0.72, hair='#24170f', hc=0.8, hands=HB, strand=('hair-wavy', '#16100c', '#5b4131'), blush=0.35, brow=0.55, lip=0.35, wr=0.6, handpoly=1),
}
if __name__ == '__main__':
    exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'looks.py')).read()) if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'looks.py')) else None; os.makedirs(OUT, exist_ok=True); [make(k, v) for k, v in CFG.items() if not only or k in only]
