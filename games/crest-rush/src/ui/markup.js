// 介面骨架。文字集中在這裡，方便抽字做子集字型。
import { LOGO } from './logo.js';
import { BYLINE } from './byline.js';
import { HAND, HOW, STICK, QUAD, arrow } from './controls.js';
import { PIN_BTN, PIN_PAGE } from './install.js';

export const MARKUP = `
<div class="shade"></div>
<section class="screen title" data-screen="title">
  <div class="brand">
    <h1>${LOGO}</h1>
    ${BYLINE}
  </div>
  <nav class="menu">
    <button class="btn main" data-act="race">競速賽</button>
    <button class="btn main alt" data-act="item">道具賽</button>
    <button class="btn main net" data-act="online">多人連線</button>
    <button class="btn" data-act="trial">計時賽</button>
    <button class="btn" data-act="board">排行榜</button>
    <button class="btn" data-act="settings">操作與設定</button>
  </nav>
  ${PIN_BTN}
</section>
${PIN_PAGE}

<section class="screen modal" data-screen="maps" hidden>
  <div class="panel wide">
    <header><h2 data-id="mapsTitle"></h2><p class="note" data-id="mapsNote"></p><button class="btn small" data-act="home">返回</button></header>
    <div class="maps" data-id="maps"></div>
  </div>
</section>

<section class="screen modal" data-screen="online" hidden>
  <div class="panel door">
    <header><h2>多人連線</h2><button class="btn small" data-act="home">返回</button></header>
    <label class="row"><span class="lab">名字</span><input data-id="netName" maxlength="8" autocomplete="off" placeholder="最多 8 字"></label>
    <div class="ways">
      <div><h3>開新房間</h3><p>會拿到四位數房號，唸給朋友聽。兩到六個人一起玩，也可以不要電腦。</p><button class="btn main wide" data-act="host">開房間</button></div>
      <form data-id="joinForm"><h3>加入朋友</h3><input data-id="netCode" class="code" maxlength="4" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="0000" aria-label="四位數房號"><button class="btn main alt wide" type="submit">加入</button></form>
    </div>
    <div class="open" data-id="netOpen" hidden></div>
    <p class="note" data-id="netNote" role="status"></p>
  </div>
</section>

<section class="screen modal" data-screen="lobby" hidden>
  <div class="panel wide lobby" data-id="lobby" data-view="main">
    <header>
      <h2 class="v-main">房號 <b class="code" data-id="netRoom"></b></h2><h2 class="v-rider">挑小動物</h2><h2 class="v-map">挑地圖</h2><h2 class="v-rule">比賽規則</h2>
      <p class="note v-main" data-id="lobbyNote" role="status"></p>
      <button class="btn small v-main" data-act="leave">離開房間</button><button class="btn small v-sub" data-act="hall">返回</button>
    </header>
    <div class="hall v-main">
      <ol class="seats" data-id="seats"></ol>
      <div class="pick">
        <button class="photo" data-act="pickmap" data-id="netMap"><img alt=""><b></b><i>換地圖</i></button>
        <button class="rule" data-act="pickrule" data-id="netRule"><span></span><i>更改</i></button>
        <button class="btn main wide" data-act="begin" data-id="begin">開始比賽</button>
      </div>
    </div>
    <div class="riders v-rider" data-id="netRiders" role="radiogroup" aria-label="小動物"></div>
    <div class="minis v-map" data-id="minis" role="radiogroup" aria-label="地圖"></div>
    <div class="sets v-rule">
      <div class="row"><span class="lab">玩法</span><div class="seg" data-seg="netMode" role="radiogroup" aria-label="玩法"><button data-v="race">競速</button><button data-v="item">道具</button></div></div>
      <div class="row"><span class="lab">時段</span><div class="seg" data-seg="netTime" role="radiogroup" aria-label="時段"><button data-v="day">白天</button><button data-v="dusk">黃昏</button><button data-v="night">夜晚</button></div></div>
      <div class="row"><span class="lab">賽場</span><div class="seg" data-seg="netBots" role="radiogroup" aria-label="賽場上有誰"><button data-v="on">電腦補滿</button><button data-v="off">只有玩家</button></div></div>
      <div class="row"><span class="lab">電腦</span><div class="seg" data-seg="netLevel" role="radiogroup" aria-label="電腦強度"><button data-v="easy">輕鬆</button><button data-v="normal">標準</button><button data-v="hard">硬派</button></div></div>
    </div>
  </div>
</section>

<section class="screen select" data-screen="select" hidden>
  <div class="panel">
    <header><h2 data-id="selTitle"></h2><button class="btn small" data-act="maps">換地圖</button></header>
    <div class="riders" data-id="riders" role="radiogroup" aria-label="小動物"></div>
    <div class="who"><b data-id="whoName"></b><em data-id="whoCar"></em><p data-id="whoNote"></p></div>
    <p class="fair">六隻的數值完全一樣，比的是技術，挑最喜歡的就好。</p>
    <div class="row" data-id="levelRow"><span class="lab">對手</span><div class="seg" data-seg="level" role="radiogroup" aria-label="對手強度">
      <button data-v="easy">輕鬆</button><button data-v="normal">標準</button><button data-v="hard">硬派</button></div></div>
    <div class="row"><span class="lab">時段</span><div class="seg" data-seg="time" role="radiogroup" aria-label="時段">
      <button data-v="day">白天</button><button data-v="dusk">黃昏</button><button data-v="night">夜晚</button></div></div>
    <button class="btn main wide" data-act="go">出發</button>
  </div>
</section>

<section class="screen modal" data-screen="board" hidden>
  <div class="panel">
    <header><h2>排行榜</h2><div class="seg tabs" data-seg="boardMap" role="tablist" aria-label="地圖"><button data-v="forest">森林</button><button data-v="city">神社</button><button data-v="tale">童話</button><button data-v="pixel">像素</button><button data-v="egypt">埃及</button><button data-v="ruins">廢墟</button><button data-v="snow">雪國</button><button data-v="sea">海上</button></div><button class="btn small" data-act="back">返回</button></header>
    <div class="seg" data-seg="boardTab" role="tablist" aria-label="排行榜分類">
      <button data-v="easy">輕鬆</button><button data-v="normal">標準</button><button data-v="hard">硬派</button><button data-v="item">道具賽</button><button data-v="trial">計時賽</button></div>
    <ol class="table" data-id="boardList"></ol>
    <p class="note" data-id="boardNote"></p>
  </div>
</section>

<section class="screen modal" data-screen="settings" hidden>
  <div class="panel deck">
    <header><h2>操作與設定</h2><div class="seg tabs" data-seg="deckTab" role="tablist" aria-label="分頁"><button data-v="how">操作</button><button data-v="opts">設定</button></div><button class="btn small" data-act="back">返回</button></header>
    <div data-tab="how">${HOW}</div>
    <div class="opts" data-tab="opts" hidden>
        <label class="row"><span class="lab">音效</span><input type="range" min="0" max="100" data-opt="sfx"></label>
        <label class="row"><span class="lab">音樂</span><input type="range" min="0" max="100" data-opt="music"></label>
        <div class="row"><span class="lab">畫質</span><div class="seg" data-seg="quality"><button data-v="auto">自動</button><button data-v="0">流暢</button><button data-v="1">均衡</button><button data-v="2">精緻</button></div></div>
        <div class="row"><span class="lab">跟車距離</span><div class="seg" data-seg="far"><button data-v="off">貼近</button><button data-v="on">拉遠</button></div></div>
        <div class="row"><span class="lab">轉向輔助</span><div class="seg" data-seg="assist"><button data-v="on">開</button><button data-v="off">關</button></div></div>
        <div class="row"><span class="lab">慣用手</span>${HAND}</div>
        <div class="row"><span class="lab">觸控轉向</span><div class="seg" data-seg="steerMode"><button data-v="stick">圓形搖桿</button><button data-v="arrows">方向鍵</button></div></div>
        <div class="row r-auto"><span class="lab">自動油門</span><div class="seg" data-seg="autoGas"><button data-v="on">開</button><button data-v="off">關</button></div></div>
    </div>
  </div>
</section>

<section class="screen modal" data-screen="pause" hidden>
  <div class="panel slim">
    <h2 data-id="pauseTitle">暫停</h2>
    <button class="btn main wide" data-act="resume">繼續比賽</button>
    <button class="btn wide solo" data-act="restart">重新開始</button>
    <button class="btn wide duo" data-act="room">回房間</button>
    <button class="btn wide" data-act="settings">操作與設定</button>
    <button class="btn wide" data-act="home">回主選單</button>
  </div>
</section>

<section class="screen result" data-screen="result" hidden>
  <div class="panel">
    <div class="place"><b data-id="resPlace"></b><span data-id="resTime"></span></div>
    <p class="note" data-id="resNote"></p>
    <form class="entry" data-id="entry" hidden>
      <label for="pname" data-id="entryLab"></label>
      <div><input id="pname" maxlength="8" autocomplete="off" placeholder="名字，最多 8 字"><button class="btn main" type="submit">登錄成績</button></div>
    </form>
    <div class="cols">
      <ol class="table" data-id="resList"></ol>
      <dl class="stats" data-id="resStats"></dl>
    </div>
    <div class="acts">
      <button class="btn main duo" data-act="room">回房間</button>
      <button class="btn main solo" data-act="restart">再賽一次</button>
      <button class="btn solo" data-act="reselect">換小動物</button>
      <button class="btn solo" data-act="board">排行榜</button>
      <button class="btn" data-act="share">分享成績</button>
      <button class="btn" data-act="home">主選單</button>
    </div>
  </div>
</section>

<section class="screen modal" data-screen="lost" hidden>
  <div class="panel slim">
    <h2>畫面中斷了</h2>
    <p class="note">裝置暫時收回了繪圖資源。改用較低畫質重新載入場景就能繼續。</p>
    <button class="btn main wide" data-act="rebuild">重新載入場景</button>
  </div>
</section>

<div class="hud" hidden>
  <div class="gloom" data-id="gloom"></div>
  <div class="hurt" data-id="hurt" hidden></div>
  <div class="tl"><div class="top"><div class="rank"><b class="no"><number-flow data-id="rank">1</number-flow></b><i data-id="rankOf"></i></div><canvas class="map" data-id="map" width="260" height="260" aria-hidden="true"></canvas></div><ol class="tower" data-id="tower" aria-hidden="true"></ol><div class="chat" data-id="chat" aria-hidden="true" hidden><img alt=""><b></b></div></div>
  <div class="tr"><div class="time" data-id="time">0:00.0</div><div class="lap" data-id="lap"></div><div class="best" data-id="best"></div></div>
  <div class="tools"><button data-act="pause" aria-label="暫停"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg></button></div>
  <canvas class="strip" data-id="strip" width="1024" height="290" aria-hidden="true"></canvas>
  <div class="alert" data-id="alert" hidden><p><img alt=""><img alt=""></p><b></b></div>
  <div class="fxs" data-id="fxs" aria-hidden="true"></div>
  <ol class="feed" data-id="feed" aria-hidden="true"></ol>
  <div class="pip" data-id="pip" hidden><div><img alt=""><b></b></div></div>
  <div class="ouch" data-id="ouch" hidden><img alt=""><img alt=""><b></b></div>
  <div class="land" data-id="land"></div>
  <div class="msg" data-id="msg" role="status"></div>
  <div class="toast" data-id="toast"></div>
  <div class="orbs" data-id="orbs" aria-hidden="true"></div>
  <div class="wrong" data-id="wrong" hidden>方向反了</div>
</div>

${QUAD}
<div class="talk" data-id="talk" hidden><div class="bub"><b></b><p><span></span><i></i></p></div><button class="skip" data-act="skip">跳過</button></div>
<div class="touch" hidden>
  <div class="t-steer"><div class="t-stick">${STICK}</div><div class="t-arrows">${arrow('left', '左轉')}${arrow('right', '右轉')}</div></div>
</div>
<div class="wait" data-id="wait" role="status" hidden></div>
<div class="load" data-id="load" hidden role="status"><img alt=""><div><b></b><p></p><i hidden><u></u></i></div></div>`;
