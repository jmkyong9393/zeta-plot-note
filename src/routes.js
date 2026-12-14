// 제타 주소에서 채팅방 ID와 플롯 ID를 꺼낸다.
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ROOM_RE = new RegExp(`/rooms/(${UUID})`);
const PLOT_RE = new RegExp(`/plots/(${UUID})`);

export function parseZetaUrl(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return { isZeta: false, roomId: null, plotId: null };
  }
  if (u.hostname !== 'zeta-ai.io') return { isZeta: false, roomId: null, plotId: null };
  return {
    isZeta: true,
    roomId: u.pathname.match(ROOM_RE)?.[1] ?? null,
    plotId: u.pathname.match(PLOT_RE)?.[1] ?? null,
  };
}

export function plotProfileUrl(plotId) {
  return `https://zeta-ai.io/ko/plots/${plotId}/profile`;
}
