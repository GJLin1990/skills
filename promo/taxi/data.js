// The sixteen rides, in boarding order. Every string is the game's own: nick / title (the journal's "sub") /
// need / stops come from its story table, and each one-line summary condenses that passenger's journal entry.
// plate: a location captured from the game; faces: the sticker before and after beat 4.
export const CHAPTERS = [
  { id: 'm01', no: '01', day: 1, nick: '月珠阿姨', title: ['一下下就好'], line: ['賣了三十年早餐，', '第一次一個人去旅行'], need: '等她拜拜', from: '東港市場', to: '新生公園', plate: 'fude_day', fx: 0.2, faces: ['calm', 'laugh_wave'] },
  { id: 'm02', no: '02', day: 2, nick: '以辰', title: ['拜託', '這個紅燈過去就到了'], line: ['背著吉他趕船，', '去看好友的第一場演出'], need: '趕時間', from: '濱海大學', to: '東琉線碼頭', plate: 'ferry_day', fx: 0.75, faces: ['worry', 'joy_wave'] },
  { id: 'm05', no: '03', day: 3, nick: '映彤', title: ['可以繞過', '那一排店嗎'], line: ['幫家裡四十年的五金行，', '畫第五版新招牌'], need: '慢慢開過老店街', from: '市立圖書館', to: '潮汐小館', plate: 'zz_day', fx: 0.5, faces: ['shy', 'joy'] },
  { id: 'm06', no: '04', day: 4, nick: '鄭叔叔', title: ['你先別開走'], line: ['在車行遇見', '三十年沒見的老同事'], need: '等他約阿成', from: '阿成車行', to: '東港市場', plate: 'acheng_day', fx: 0.55, faces: ['wow', 'laugh_wave'] },
  { id: 'm17', no: '05', day: 5, nick: '優惠', title: ['先從三十五開始'], line: ['去遊樂園，', '她永遠是顧包包的那一個'], need: '開到 35 km/h', from: '濱海大學', to: '燈塔堤防口', plate: 'light_day', fx: 0.2, faces: ['worry', 'laugh'] },
  { id: 'm08', no: '06', day: 6, nick: '高阿伯', title: ['我要買', '那一家的滷蛋'], line: ['下棋輸給老林，', '要買滷蛋回去研究對手'], need: '改停滷味攤那一側', from: '安養中心', to: '東港市場', plate: 'market_day', fx: 0.6, faces: ['sad', 'laugh_wave'] },
  { id: 'm09', no: '07', day: 7, nick: '書妍', title: ['不要走最快的路'], line: ['行程排得滿滿的，', '卻想沿著海邊慢慢開'], need: '沿著海邊開', from: '東港客運站', to: '燈塔堤防口', plate: 'port_dusk', fx: 0.25, faces: ['calm', 'joy_wave'] },
  { id: 'm18', no: '08', day: 8, nick: '盧姐', title: ['魚還沒買', '晚餐先吵完了'], line: ['每天幫大家訂便當，', '家族群組先吵起來'], need: '改停魚攤入口', from: '濱海大學', to: '東港市場', plate: 'univ_day', fx: 0.6, faces: ['worry', 'laugh'] },
  { id: 'm10', no: '09', day: 9, nick: '承恩', title: ['可以幫我', '聽一句話嗎'], line: ['從蕨類聊到苔蘚，', '有一句話想先練習'], need: '停下來聽他練習', from: '濱海大學', to: '市立圖書館', plate: 'lib_day', fx: 0.3, faces: ['shy', 'joy_wave'] },
  { id: 'm12', no: '10', day: 10, nick: '子晴', title: ['幫我拍一張就好'], line: ['拍了一整個下午，', '只有她自己沒入鏡'], need: '幫她拍一張', from: '光明公園入口', to: '東港客運站', plate: 'park_dusk', fx: 0.7, faces: ['calm', 'laugh_wave'] },
  { id: 'm14', no: '11', day: 11, nick: '阿蕙姐', title: ['如果電話響了', '先別出聲'], line: ['二十幾人的羽球團，', '大小事都找她'], need: '電話響了先別出聲', from: '新生公園', to: '東港體育館', plate: 'gym_dusk', fx: 0.3, faces: ['worry', 'joy'] },
  { id: 'm03', no: '12', day: 12, nick: '美滿阿姨', title: ['先別讓她', '看到便當'], line: ['女兒說別再帶了，', '她還是滷了排骨'], need: '改停臨停區', from: '潮汐小館', to: '東港客運站', plate: 'chaoxi_dusk', fx: 0.65, faces: ['worry', 'moved'], storm: '颱風前夕' },
  { id: 'm13', no: '13', day: 13, nick: '振宇大哥', title: ['可以開一下', '廣播嗎'], line: ['第一次自己住，', '下班回家先找聲音'], need: '開廣播', from: '東港加油站', to: '好日便利商店', plate: 'haori_night', fx: 0.4, faces: ['sad', 'calm'], storm: '颱風天' },
  { id: 'm16', no: '14', day: 14, nick: '乳選姐', title: ['這一箱', '今天一定要到'], line: ['貨車拋錨，', '一箱手打蝦丸等著送到'], need: '幫她搬保冷箱', from: '東港市場', to: '安養中心', plate: 'care_day', fx: 0.6, faces: ['worry', 'laugh_wave'] },
  { id: 'm15', no: '15', day: 15, nick: '景和', title: ['可以當我的', '第一位客人嗎'], line: ['菜單改到第七版的', '行動咖啡攤'], need: '到了試喝一小杯', from: '阿成車行', to: '小船屋碼頭', plate: 'boat_dusk', fx: 0.3, faces: ['shy', 'joy_wave'] },
];
// the sixteenth ride: the client himself
export const LAST = {
  id: 'm19', no: '16', day: 15, nick: '阿祥哥', need: '繞濱海路看海', from: '安養中心', to: '新生公園',
  quote: ['開了十幾年計程車，', '我好像從來沒坐在後座看過海。'],
};
// 東港 in eight photographs (the game's own locations)
export const TOWN = [
  ['market_day', '東港市場'], ['lib_day', '市立圖書館'], ['port_day', '東港漁港'], ['light_day', '燈塔堤防'],
  ['gym_day', '東港體育館'], ['park_day', '光明公園'], ['chaoxi_day', '潮汐小館'], ['boat_day', '小船屋'],
];
// Sol 改裝坊: the shop's own names for what it sells (v0.89: the dog, heart, robin and logo roof ornaments are now
// a glowing ghost, a bowl of ramen, a large bubble tea and a big burger; their item codes did not change)
export const MODS = [
  ['yellow_none_taxi', '黃色'], ['cream_wave_boat', '奶油白・海浪・小船屋'], ['red_flame_heart', '紅色・火焰・日式拉麵'], ['black_star_cavis', '黑色・小星星・大份可愛漢堡'],
  ['navy_wave_robin', '海軍藍・海浪・大杯珍珠奶茶'], ['yellow_none_dog', '黃色・可愛幽靈'], ['black_totem_taxi', '黑色・荊棘'], ['cream_star_heart', '奶油白・小星星・日式拉麵'],
];
// the typhoon-night rescue's five legs (the game's own mission list, shortened)
export const RESCUE = ['領救援物資', '送到安養中心', '到漁港接阿海伯', '送到體育館收容所', '回派出所報到'];
