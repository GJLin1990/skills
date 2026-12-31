# 國字 → 台灣唸法 → 音標。少用輕聲、照台灣的讀音（垃圾、突然、擊掌⋯⋯）
import re, json, jieba, opencc
from pypinyin import lazy_pinyin, Style
from misaki.zh import ZHG2P
cc = opencc.OpenCC('t2s'); jieba.setLogLevel(60)
KEEP = set('子们的了着得地么吗呢吧啊啦喔耶嘛呀啰哦头个欸宝妈爸哥姐弟妹奶爷')
WORD = json.load(open(__file__.replace('zh.py', 'tw.json')))
for w in WORD: jieba.add_word(cc.convert(w), 10 ** 6)
CH = {'擊': 'ji2', '著': 'zhe5', '教': 'jiao1', '數': 'shu3', '誰': 'shei2', '突': 'tu2', '隻': 'zhi1', '乾': 'gan1', '髮': 'fa3', '喔': 'o5', '耶': 'ye5', '欸': 'ei5', '囉': 'luo5', '啦': 'la5', '嘛': 'ma5', '呀': 'ya5', '啊': 'a5', '哇': 'wa1', '嗯': 'en5', '呣': 'mu5', '唉': 'ai1', '唷': 'you1', '嘿': 'hei1', '嘻': 'xi1', '嗝': 'ge2', '微': 'wei2', '危': 'wei2', '企': 'qi4', '期': 'qi2', '息': 'xi2', '夕': 'xi4', '究': 'jiu4', '識': 'shi4', '質': 'zhi2', '暫': 'zhan4', '擁': 'yong3', '叔': 'shu2', '跌': 'die2', '檔': 'dang3'}
P = {'，': ', ', '。': '. ', '！': '! ', '？': '? ', '、': ', ', '：': ': ', '—': '—', '⋯': '… ', ' ': ' ', '「': '', '」': ''}
def pinyin(seg):
    s = cc.convert(seg); assert len(s) == len(seg), seg; out = []; i = 0
    for w in jieba.lcut(s):
        t = seg[i:i + len(w)]; i += len(w); p = WORD.get(t) or lazy_pinyin(w, style=Style.TONE3, neutral_tone_with_five=True); p = list(p); assert len(p) == len(w), (w, p)
        if t not in WORD:
            for k, (c, a) in enumerate(zip(t, w)):
                if c in CH and (len(w) == 1 or c not in '喔耶欸囉啦嘛呀啊著教數誰'): p[k] = CH[c]
                elif c == '著' and p[k] == 'zhu4': p[k] = 'zhe5'
                elif c == '得' and p[k] == 'de2': p[k] = 'de5'
                elif p[k].endswith('5') and k and a not in KEEP and a != w[k - 1]: p[k] = lazy_pinyin(a, style=Style.TONE3, neutral_tone_with_five=True)[0]
        out.append((t, p))
    F = [(o, k) for o, (_, p) in enumerate(out) for k in range(len(p))] # 一、不 的變調
    for a, (o, k) in enumerate(F):
        c = out[o][0][k]; nx = out[F[a + 1][0]][1][F[a + 1][1]][-1] if a + 1 < len(F) else ''
        if c == '不': out[o][1][k] = 'bu2' if nx == '4' else 'bu4'
        elif c == '一' and out[o][0] not in WORD: pv = out[F[a - 1][0]][0][F[a - 1][1]] if a else ''; out[o][1][k] = 'yi1' if not nx or pv and pv in '第二三四五六七八九十零' else 'yi2' if nx in '45' else 'yi4'
    return out
def phon(text):
    t = re.sub('⋯+', '⋯', text); t = re.sub('—+', '—', t); t = re.sub(r'\d', lambda m: '零一二三四五六七八九'[int(m[0])], t); t = t.replace(' ', ''); out = ''
    for g in re.findall('[\u4e00-\u9fff]+|[^\u4e00-\u9fff]+', t):
        if '\u4e00' <= g[0] <= '\u9fff': out += ' '.join(''.join(ZHG2P.py2ipa(q) for q in p) for _, p in pinyin(g))
        else: out += ''.join(P.get(c, '') for c in g)
    return out.replace(chr(815), '').strip()
