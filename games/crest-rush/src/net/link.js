// 兩種連法，介面相同：
//   在 Claude 的頁面裡：用平台的房間（要登入、而且作者有分享給你）
//   單獨打開的網頁檔：用 Trystero（MIT），瀏覽器直接點對點連線，只有「互相找到對方」那一步借用公開中繼站
const wait = (p, ms, why) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(why)), ms))]);

export const inClaude = () => typeof globalThis.claude?.use === 'function';

let lobby = null;
async function claudeRoom() {
  lobby ??= globalThis.claude.use('room');
  const room = await wait(lobby, 20000, 'none');
  if (!room) throw new Error('none');
  return room;
}

async function viaClaude(code) {
  const room = await claudeRoom();
  let r;
  try {
    r = await room.join(`zoom-${code}`);
  } catch (e) {
    throw new Error(['not_granted', 'not_permitted', 'revoked'].includes(e?.code) ? 'none' : 'fail');
  }
  for (let i = 0; i < 80 && !r.peers().some((p) => p.sameTab); i++) await new Promise((ok) => setTimeout(ok, 100));
  const me = r.peers().find((p) => p.sameTab);
  if (!me) throw new Error('fail');
  return {
    id: me.peer,
    set: (patch) => void r.presence(patch).catch(() => {}),
    peers: () => r.peers().filter((p) => p.kind !== 'agent').map((p) => ({ id: p.peer, s: p.presence })),
    leave: () => void r.leave().catch(() => {}),
  };
}

async function viaPeers(code) {
  const { joinRoom } = await import('trystero');
  const o = globalThis.__relay; // 測試時換成自己的中繼站
  const room = joinRoom({ appId: 'cavis-zoom-kart', identity: 'none', password: `zoom-${code}`, ...(o ? { relayConfig: { urls: [o] } } : {}) }, `room-${code}`);
  const { peerId: id } = await wait(room.getSelf(), 10000, 'fail');
  const mine = {};
  const all = new Map();
  const act = room.makeAction('st');
  act.onMessage((d, { peerId }) => {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return;
    const s = { ...all.get(peerId) };
    for (const [k, v] of Object.entries(d)) if (v === null) delete s[k];
      else s[k] = v;
    all.set(peerId, s);
  });
  room.onPeerJoin(({ peerId }) => void act.send(mine, { target: peerId }).catch(() => {}));
  room.onPeerLeave(({ peerId }) => all.delete(peerId));
  return {
    id,
    set: (patch) => {
      for (const [k, v] of Object.entries(patch)) if (v === null) delete mine[k];
        else mine[k] = v;
      void act.send(patch).catch(() => {});
    },
    peers: () => [{ id, s: mine }, ...[...all].map(([k, s]) => ({ id: k, s }))],
    leave: () => void room.leave().catch(() => {}),
  };
}

export const connect = (code) => (inClaude() ? viaClaude(code) : viaPeers(code));

/** 大門口的佈告欄：房主把自己的房間貼出來，別人點一下就進去。只有 Claude 的頁面有 */
export async function board() {
  if (!inClaude()) return null;
  const room = await claudeRoom();
  return {
    post: (d) => void room.presence({ zoom: d }).catch(() => {}),
    rooms: () => room.peers().filter((p) => !p.sameTab && /^\d{4}$/.test(p.presence?.zoom?.code ?? '')).map((p) => p.presence.zoom),
  };
}
