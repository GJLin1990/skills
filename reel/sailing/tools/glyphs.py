import sys,re
from fontTools.ttLib import TTFont
root=sys.argv[1]
src=open(root+'/film.js',encoding='utf8').read()+open(root+'/kit.js',encoding='utf8').read()
# only characters inside string literals / template strings
strs=re.findall(r"'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`",src)
chars=set()
for a,b in strs:
    for ch in (a or b):
        if ord(ch)>0x7f: chars.add(ch)
print(len(chars),'non-ASCII chars in string literals')
for name in ['display.ttf','display-regular.ttf','ui.ttf','mark.ttf']:
    cm=TTFont(root+'/fonts/'+name,lazy=True).getBestCmap()
    miss=sorted(c for c in chars if ord(c) not in cm)
    print(name,'missing',len(miss),''.join(miss))
