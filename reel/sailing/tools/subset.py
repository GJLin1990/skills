# Subset the film's faces to the characters it actually sets. usage: subset.py <film dir> <out dir>
import sys, re, string
from fontTools import subset
root, out = sys.argv[1], sys.argv[2]
src = ''.join(open(f'{root}/{f}', encoding='utf8').read() for f in ('film.js', 'kit.js'))
chars = set(string.printable) | {c for c in src if ord(c) > 0x7f}
text = ''.join(sorted(c for c in chars if c.isprintable()))
for name, t in (('display', text), ('display-regular', text), ('ui', text), ('mark', string.ascii_letters + string.digits + ' .,&')):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']; o.name_IDs = ['*']; o.notdef_outline = True
    f = subset.load_font(f'{root}/fonts/{name}.ttf', o)
    s = subset.Subsetter(o); s.populate(text=t); s.subset(f)
    subset.save_font(f, f'{out}/{name}.woff2', o)
    print(name, len(t), 'chars')
