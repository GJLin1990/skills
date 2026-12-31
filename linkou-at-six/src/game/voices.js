// 每個角色的聲線：用 Kokoro 的中文聲音調出來。mix 是混合比例，k 是整體變高變尖（小孩、傘寶寶）或變低（長輩），sp 是快慢；st 是調高以後再放慢多少（先用自然的速度唸，咬字才清楚）
export const VOICES = {
  hero: { mix: { zm_yunxi: 1 }, sp: 0.98 }, a1: { mix: { zf_xiaoxiao: 0.5, zf_xiaoyi: 0.5 }, sp: 1.04 }, a2: { mix: { zm_yunxi: 0.72, zm_yunxia: 0.28 }, sp: 1.05 }, a3: { mix: { zm_yunyang: 0.7, zm_yunxi: 0.3 } }, a4: { mix: { zf_xiaobei: 1 }, sp: 1.02 }, a5: { mix: { zf_xiaoxiao: 1 }, sp: 0.95 }, a6: { mix: { zm_yunjian: 1 }, sp: 1.03 }, a7: { mix: { zf_xiaobei: 0.6, zf_xiaoxiao: 0.4 }, k: 0.90, sp: 0.84 }, a8: { mix: { zm_yunjian: 0.5, zm_yunyang: 0.5 }, k: 0.94, sp: 0.82 }, a9: { mix: { zf_xiaoyi: 1 }, sp: 1.05 }, b1: { mix: { zm_yunxi: 0.5, zm_yunyang: 0.5 }, k: 1.03 }, k1: { mix: { zf_xiaoyi: 1 }, k: 1.17, sp: 0.95 }, k2: { mix: { zm_yunxia: 1 }, k: 1.10, sp: 0.97 },
  s1: { mix: { zf_xiaobei: 0.5, zf_xiaoyi: 0.5 } }, s2: { mix: { zm_yunyang: 1 }, k: 0.95, sp: 0.86 }, s3: { mix: { zf_xiaobei: 0.75, zf_xiaoxiao: 0.25 }, k: 0.96, sp: 1.0 }, s4: { mix: { zf_xiaoxiao: 0.6, zf_xiaobei: 0.4 }, k: 1.04, sp: 1.02 },
  ba: { mix: { zf_xiaoyi: 1 }, k: 1.31, sp: 0.98, st: 0.82 }, bb: { mix: { zm_yunxia: 1 }, k: 1.29, sp: 0.98, st: 0.82 }, bc: { mix: { zf_xiaoxiao: 0.5, zf_xiaoyi: 0.5 }, k: 1.38, sp: 0.96, st: 0.80 },
};
// 九隻傘寶寶：用哪一種聲線、再高一點或低一點
export const BABY = [['ba', 1.0], ['bb', 1.02], ['ba', 1.07], ['bb', 0.92], ['bc', 0.95], ['bb', 1.08], ['bc', 1.05], ['bc', 1.0], ['ba', 0.93]];
BABY.forEach(([b], i) => { VOICES['b' + (i + 1) + 'x'] = VOICES[b]; });
