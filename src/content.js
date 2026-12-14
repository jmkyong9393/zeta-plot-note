// 제타는 SPA라 페이지가 새로 뜨지 않는다. 주소 변화를 지켜보며 채팅방과 플롯을 잇는다.
// 플롯 상세 ↔ 채팅방으로 바로 이동했고, 채팅방 머리의 플롯 제목과 플롯 상세 제목이 같을 때만 잇는다.
// content script는 ES 모듈을 import할 수 없어 routes.js의 정규식을 여기 다시 둔다.
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ROOM_RE = new RegExp(`/rooms/(${UUID})`);
const PLOT_RE = new RegExp(`/plots/(${UUID})`);
const PENDING_MS = 15000;

let prevPath = location.pathname;
let lastTitle = null; // 직전 페이지(플롯 상세 또는 채팅방)에서 읽은 플롯 제목
let pending = null; // 새 페이지 제목이 뜨길 기다리는 연결 후보 { room, plot, path, title, until }

function ids(path) {
  return { room: path.match(ROOM_RE)?.[1] ?? null, plot: path.match(PLOT_RE)?.[1] ?? null };
}

// 지금 페이지에 보이는 플롯 제목 (채팅방이면 머리 버튼, 플롯 상세면 머리 h3)
function pageTitle(now) {
  const el = now.room
    ? document.querySelector('button[aria-label="Open plot profile"]')
    : now.plot ? document.querySelector('h3[class*="title16"]') : null;
  return el?.textContent.trim() || null;
}

async function update(key, id, value) {
  const { [key]: map = {} } = await chrome.storage.local.get(key);
  if (map[id] === value) return;
  map[id] = value;
  await chrome.storage.local.set({ [key]: map });
}

function check() {
  const cur = location.pathname;
  const now = ids(cur);
  const title = pageTitle(now);

  if (now.room && title) update('roomTitle', now.room, title).catch(() => {});

  if (pending) {
    if (cur !== pending.path || Date.now() > pending.until) pending = null;
    else if (title) {
      if (title === pending.title) update('roomPlot', pending.room, pending.plot).catch(() => {});
      pending = null;
    }
  }

  if (cur !== prevPath) {
    const before = ids(prevPath);
    const pair =
      before.plot && now.room ? { room: now.room, plot: before.plot }
      : before.room && now.plot ? { room: before.room, plot: now.plot }
      : null;
    if (pair && lastTitle) pending = { ...pair, path: cur, title: lastTitle, until: Date.now() + PENDING_MS };
    prevPath = cur;
    lastTitle = null; // 새 페이지 제목은 화면이 바뀐 뒤에 다시 읽는다
    return;
  }
  if (title) lastTitle = title;
}

setInterval(check, 500);
addEventListener('popstate', check);
check();
