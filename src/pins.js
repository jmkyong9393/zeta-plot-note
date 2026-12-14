// 설정 고정: 캐릭터 설정에서 자주 보는 줄을 골라 맨 위에 모아 둔다. 줄은 원문 글자 그대로 기억한다.
export function isPinned(pins, character, line) {
  return pins.some((p) => p.character === character && p.line === line);
}

export function togglePin(pins, character, line) {
  const text = line.trim();
  if (!text) return pins;
  return isPinned(pins, character, text)
    ? pins.filter((p) => !(p.character === character && p.line === text))
    : [...pins, { character, line: text }];
}

// 설명을 줄 단위로 나눈다. 빈 줄은 문단 구분으로 남긴다.
export function descriptionLines(description) {
  return description.split('\n').map((line) => line.trim());
}
