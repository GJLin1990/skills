const PI=Math.PI;
const V=(id,s,frames,k0,k1,extra)=>Object.assign({id,scene:'boat',ch:6,stage:'c6_books',rel:true,frames,pre:`voyBuild('island',{rob:true});mode='ride';VOY.s=${s};VOY.v=7.4;`,k0,k1},extra||{});
module.exports=[
 V('v4_top',130,150,{t:[13,0,-3],yaw:-1.57,pitch:1.12,dist:40},{t:[1,0,-2],yaw:-1.42,pitch:1.0,dist:33}),
 V('v5_harbor',60,130,{t:[3,2.0,0],yaw:-0.5,pitch:0.06,dist:15},{t:[3,2.0,0],yaw:-0.3,pitch:0.1,dist:12}),
 V('v3_island',222,130,{t:[4,1.6,0],yaw:2.75,pitch:0.34,dist:24},{t:[4,1.6,0],yaw:2.9,pitch:0.28,dist:19}),
];
