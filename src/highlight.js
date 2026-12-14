// 검색어로 글을 나눈다. 대소문자를 가리지 않고, 정규식 특수문자는 글자 그대로 찾는다.
export function splitByQuery(text, query) {
  const q = query.trim();
  if (!q) return [{ text, match: false }];
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(escaped, 'gi');
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), match: false });
    parts.push({ text: m[0], match: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), match: false });
  return parts.length ? parts : [{ text, match: false }];
}

export function countMatches(text, query) {
  return splitByQuery(text, query).filter((p) => p.match).length;
}
