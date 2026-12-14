// 관계 기록: 캐릭터마다 호감도(-5~+5) 변화와 그때 있었던 일을 쌓는다. 목록은 바꾸지 않고 새 객체를 돌려준다.
export const MIN = -5;
export const MAX = 5;

const clamp = (v) => Math.max(MIN, Math.min(MAX, v));

export function currentValue(history) {
  return history?.length ? history[history.length - 1].value : 0;
}

export const MERGE_MS = 60 * 1000;

// 값이 그대로이고 메모도 없으면 기록하지 않는다.
// 1분 안에 같은 방향으로 메모 없이 연달아 누르면 직전 기록에 합친다 (−를 두 번 누르면 −2 한 줄).
export function addEntry(map, name, delta, note = '', now = Date.now()) {
  const history = map[name] ?? [];
  const before = currentValue(history);
  const value = clamp(before + delta);
  const text = note.trim();
  if (value === before && !text) return map;

  const last = history[history.length - 1];
  const sameDirection = last && last.delta !== 0 && Math.sign(last.delta) === Math.sign(value - before);
  if (sameDirection && !text && now - last.at < MERGE_MS) {
    const merged = { ...last, value, delta: last.delta + (value - before), at: now };
    return { ...map, [name]: [...history.slice(0, -1), merged] };
  }
  return { ...map, [name]: [...history, { value, delta: value - before, note: text, at: now }] };
}

export function undoLast(map, name) {
  const history = map[name] ?? [];
  if (!history.length) return map;
  return { ...map, [name]: history.slice(0, -1) };
}

export function relationLabel(value) {
  if (value <= -3) return '적대';
  if (value < 0) return '냉담';
  if (value === 0) return '보통';
  if (value <= 2) return '호감';
  return '각별함';
}

// 작은 꺾은선 그래프용 좌표. 시작점(0)부터 최근 limit개 기록까지 잇는다.
export function sparkPoints(history, width, height, limit = 20) {
  const values = [0, ...(history ?? []).map((h) => h.value)].slice(-(limit + 1));
  const pad = 2;
  const mid = height / 2;
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  return values
    .map((v, i) => {
      const x = values.length > 1 ? pad + i * step : width / 2;
      const y = mid - (v / MAX) * (mid - pad);
      return `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
    })
    .join(' ');
}
