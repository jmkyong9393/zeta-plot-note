// 떡밥 보드: 대화 중 깔아 둔 복선을 기록하고 회수 여부를 관리한다. 목록은 바꾸지 않고 새 배열을 돌려준다.
export const STALE_DAYS = 3;
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function addHook(items, text, now = Date.now()) {
  const t = text.trim();
  if (!t) return items;
  const id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  return [...items, { id, text: t, createdAt: now, resolvedAt: null }];
}

export function toggleHook(items, id, now = Date.now()) {
  return items.map((h) => (h.id === id ? { ...h, resolvedAt: h.resolvedAt ? null : now } : h));
}

export function removeHook(items, id) {
  return items.filter((h) => h.id !== id);
}

export function isStale(hook, now = Date.now(), days = STALE_DAYS) {
  return !hook.resolvedAt && now - hook.createdAt >= days * DAY;
}

// 열린 떡밥은 오래된 것부터, 회수한 떡밥은 최근 회수한 것부터.
export function splitHooks(items) {
  const open = items.filter((h) => !h.resolvedAt).sort((a, b) => a.createdAt - b.createdAt);
  const done = items.filter((h) => h.resolvedAt).sort((a, b) => b.resolvedAt - a.resolvedAt);
  return { open, done };
}

export function progress(items, now = Date.now()) {
  const total = items.length;
  const resolved = items.filter((h) => h.resolvedAt).length;
  const stale = items.filter((h) => isStale(h, now)).length;
  return { total, resolved, stale, percent: total ? Math.round((resolved / total) * 100) : 0 };
}

export function ageLabel(ms) {
  if (ms < MINUTE) return '방금';
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)}분 전`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)}시간 전`;
  return `${Math.floor(ms / DAY)}일 전`;
}
