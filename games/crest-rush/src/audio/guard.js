// zzfx 一載入就會建立 AudioContext。沒有聲音功能的瀏覽器要讓它建得起來，之後 GameAudio 失敗再改成無聲，不然整個遊戲打不開
globalThis.AudioContext ??= globalThis.webkitAudioContext ?? class {};
