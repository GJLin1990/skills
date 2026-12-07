const L=.35,R=-.35;
const F=(id,look,face,ry,extra)=>Object.assign({id,look,face,ry},extra||{});
module.exports=[
 F('me','me','grin',L),F('me_base','me','base',L),F('me_r','me','joy',R),
 F('me_wave','me','laugh',L,{arms:[[-0.2,-2.7,-0.45],null]}),
 F('me_walk','me','base',0.95,{walk:1.6,pt:1.2}),F('me_walk2','me','joy',-0.95,{walk:1.6,pt:4.3}),
 F('me_wow','me','wow',0.2),F('me_think','me','calm',L,{arms:[null,[-1.25,0.25,-1.95]],head:[0.05,0.08,0]}),
 F('robin','robin','joy',R),F('robin_l','robin','joy',L),F('robin_wave','robin','laugh',R,{arms:[null,[-0.2,2.7,-0.45]]}),
 F('robin_shy','robin','shy',-0.2),F('robin_snug','robin','snug',-0.25),F('robin_walk','robin','joy',-0.95,{walk:1.5,pt:1.2}),
 F('robin_grin','robin','grin',0.15),F('robin_wow','robin','wow',-0.2),
 {id:'cat',look:'cat',cy:0.22,d:4.6,ry:-0.7},
 F('zhang','zhang','worry',R),F('kai','kai','nervous',L),F('lin','lin','base',R),F('wang','wang','grin',L),
 F('fang','fang','worry',R),F('zhe','zhe','nervous',L),F('kui','kui','joy',R),F('de','de','base',L),
 F('yixiu','yixiu','hurt',R),F('yixiu_joy','yixiu','joy',L),F('liu','liu','pout',L),F('an','an','nervous',R),F('chen','chen','calm',L),
 F('huang','huang','angry',L,{arms:[[-1.2,-0.5,-1.0],[-1.2,0.5,-1.0]]}),
 F('qing','qing','gloom',R),F('qing_joy','qing','grin',L),F('zihao','zihao','cold',L),F('peishan','peishan','awk',R),F('zhou','zhou','calm',L),F('qmom','qmom','worry',R),
 F('librarian','librarian','base',L),F('uncle','uncle','laugh',R),F('anC','anC','shy',L),
 F('xie7','xie7','pout',R),F('lan7','lan7','gloom',L),F('john7','john7','base',R),F('hai7','hai7','cold',L),F('qin7','qin7','joy',R),F('adi7','adi7','grin',L),F('zhu7','zhu7','joy',R),
 F('xu8','xu8','worry',R),F('adi8','adi8','awk',L),F('boss8','boss8','calm',R),F('zhao8','zhao8','pout',L),F('cai8','cai8','grin',R),F('li8','li8','base',L),F('lin8','lin8','worry',R),
 F('zhou9','zhou9','calm',R),F('xiang9','xiang9','grin',L),F('wen9','wen9','joy',R),F('bear9','bear9','laugh',L),F('yu9','yu9','base',R),F('qi9','qi9','joy',L),
];
