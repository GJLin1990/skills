// 介面骨架。文字集中在這裡，方便抽字做子集字型。
export const MARKUP = `
<div class="shade"></div><div class="visor"></div>
<section class="screen title" data-screen="title">
  <div class="brand">
    <h1>浪尖時速</h1>
    <b>CREST RUSH</b>
    <p>玄武岩峽谷、跨海大橋、雙心石滬。繞澎湖內海三圈，第一個衝回漁港的人贏。</p>
  </div>
  <nav class="menu">
    <button class="btn main" data-act="race">對手賽</button>
    <button class="btn" data-act="trial">計時賽</button>
    <button class="btn" data-act="board">排行榜</button>
    <button class="btn" data-act="settings">設定與操作</button>
  </nav>
</section>

<section class="screen select" data-screen="select" hidden>
  <div class="panel">
    <header><h2 data-id="selTitle">選擇車手</h2><button class="btn small" data-act="home">返回</button></header>
    <div class="riders" data-id="riders" role="radiogroup" aria-label="車手"></div>
    <div class="who"><b data-id="whoName"></b><span data-id="whoNote"></span></div>
    <div class="bars" data-id="bars"></div>
    <div class="row" data-id="levelRow"><span class="lab">對手</span><div class="seg" data-seg="level" role="radiogroup" aria-label="對手強度">
      <button data-v="easy">輕鬆</button><button data-v="normal">標準</button><button data-v="hard">硬派</button></div></div>
    <div class="row"><span class="lab">視角</span><div class="seg" data-seg="view" role="radiogroup" aria-label="視角">
      <button data-v="0">第三人稱</button><button data-v="1">第一人稱</button></div></div>
    <div class="row"><span class="lab">時段</span><div class="seg" data-seg="time" role="radiogroup" aria-label="時段">
      <button data-v="day">晴午</button><button data-v="dusk">夕照</button><button data-v="night">花火夜</button></div></div>
    <button class="btn main wide" data-act="go">出發</button>
  </div>
</section>

<section class="screen modal" data-screen="board" hidden>
  <div class="panel">
    <header><h2>排行榜</h2><button class="btn small" data-act="back">返回</button></header>
    <div class="seg" data-seg="boardTab" role="tablist" aria-label="排行榜分類">
      <button data-v="easy">輕鬆</button><button data-v="normal">標準</button><button data-v="hard">硬派</button><button data-v="trial">計時賽</button></div>
    <ol class="table" data-id="boardList"></ol>
    <p class="note" data-id="boardNote"></p>
  </div>
</section>

<section class="screen modal" data-screen="settings" hidden>
  <div class="panel">
    <header><h2>設定與操作</h2><button class="btn small" data-act="back">返回</button></header>
    <div class="cols">
      <div>
        <label class="row"><span class="lab">音效</span><input type="range" min="0" max="100" data-opt="sfx"></label>
        <label class="row"><span class="lab">音樂</span><input type="range" min="0" max="100" data-opt="music"></label>
        <div class="row"><span class="lab">畫質</span><div class="seg" data-seg="quality"><button data-v="auto">自動</button><button data-v="0">流暢</button><button data-v="1">均衡</button><button data-v="2">精緻</button></div></div>
        <div class="row"><span class="lab">視角</span><div class="seg" data-seg="view"><button data-v="0">第三人稱</button><button data-v="1">第一人稱</button></div></div>
        <div class="row"><span class="lab">跟車距離</span><div class="seg" data-seg="far"><button data-v="off">貼近</button><button data-v="on">拉遠</button></div></div>
        <div class="row"><span class="lab">轉向輔助</span><div class="seg" data-seg="assist"><button data-v="on">開</button><button data-v="off">關</button></div></div>
        <div class="row"><span class="lab">觸控轉向</span><div class="seg" data-seg="steerMode"><button data-v="drag">左右滑</button><button data-v="arrows">方向鍵</button></div></div>
        <div class="row"><span class="lab">自動油門</span><div class="seg" data-seg="auto"><button data-v="on">觸控時開</button><button data-v="off">關</button></div></div>
      </div>
      <dl class="keys">
        <div><dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向鍵</dt><dd>油門、轉向、煞車</dd></div>
        <div><dt><kbd>空白鍵</kbd></dt><dd>按住甩尾，火花變色再放開就會加速</dd></div>
        <div><dt><kbd>Shift</kbd></dt><dd>氮氣，靠甩尾、騰空與玻璃浮球補充</dd></div>
        <div><dt><kbd>C</kbd> <kbd>V</kbd></dt><dd>切換第一與第三人稱、往後看</dd></div>
        <div><dt><kbd>R</kbd> <kbd>Esc</kbd></dt><dd>回到航道、暫停</dd></div>
        <div><dt>手把</dt><dd>RT 油門、LT 煞車、A 甩尾、X 氮氣、Y 視角</dd></div>
      </dl>
    </div>
  </div>
</section>

<section class="screen modal" data-screen="pause" hidden>
  <div class="panel slim">
    <h2>暫停</h2>
    <button class="btn main wide" data-act="resume">繼續比賽</button>
    <button class="btn wide" data-act="restart">重新開始</button>
    <button class="btn wide" data-act="settings">設定與操作</button>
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
      <button class="btn main" data-act="restart">再賽一次</button>
      <button class="btn" data-act="reselect">換車手</button>
      <button class="btn" data-act="board">排行榜</button>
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
  <div class="tl"><div class="rank"><b data-id="rank">1</b><i data-id="rankOf"></i></div><div class="gap" data-id="gap"></div><ol class="tower" data-id="tower" aria-hidden="true"></ol></div>
  <canvas class="map" data-id="map" width="260" height="260" aria-hidden="true"></canvas>
  <div class="tr"><div class="time" data-id="time">0:00.0</div><div class="lap" data-id="lap"></div><div class="best" data-id="best"></div></div>
  <div class="tools"><button data-act="view" aria-label="切換第一人稱與第三人稱"><svg viewBox="0 0 24 24"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/></svg></button><button data-act="pause" aria-label="暫停"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg></button></div>
  <canvas class="gauge" data-id="gauge" width="600" height="420" aria-hidden="true"></canvas>
  <canvas class="strip" data-id="strip" width="620" height="150" aria-hidden="true"></canvas>
  <div class="lights" data-id="lights" hidden><i></i><i></i><i></i></div>
  <div class="land" data-id="land"></div>
  <div class="msg" data-id="msg" role="status"></div>
  <div class="toast" data-id="toast"></div>
  <div class="wrong" data-id="wrong" hidden>方向反了</div>
</div>

<div class="touch" hidden>
  <div class="t-steer"><div class="t-stick"><div class="t-knob"></div></div>
    <div class="t-arrows"><button data-hold="left" aria-label="左轉"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button data-hold="right" aria-label="右轉"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div></div>
  <div class="t-right">
    <button class="t-brake" data-hold="brake">煞車</button>
    <button class="t-nitro" data-hold="nitro">氮氣</button>
    <button class="t-drift" data-hold="drift">甩尾</button>
  </div>
</div>`;
