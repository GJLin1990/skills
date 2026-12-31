# 台詞 → 給 VoxCPM 唸的字：換成簡體（模型唸得比較準），台語詞和台灣唸法換成唸起來一樣的字
from opencc import OpenCC
cc = OpenCC('tw2s').convert
MAP = [('⋯⋯', '……'), ('歹勢', '拍謝'), ('少年欸', '少年誒'), ('有夠', '有夠'), ('齁', '吼'), ('讚', '贊'), ('一百多個', '一百多個'), ('撐', '撐'), ('噗滋', '噗呲'), ('呣', '嗯')]
def say(s):
    for a, b in MAP: s = s.replace(a, b)
    return cc(s)
