// 플롯 상세 페이지 HTML(Document)에서 제목, 소개, 캐릭터, 설정집을 뽑는다.
// 제타 화면 구조가 바뀌면 빠진 구역을 warnings에 담아 패널이 알릴 수 있게 한다.

function findHeading(doc, name) {
  return [...doc.querySelectorAll('h3')].find((h) => h.textContent.trim() === name) ?? null;
}

// <p> 문단은 빈 줄로, 문단 안 줄바꿈은 그대로 살린다.
function blockText(el) {
  if (!el) return '';
  const paragraphs = [...el.querySelectorAll('p')];
  const parts = paragraphs.length ? paragraphs.map((p) => p.textContent) : [el.textContent];
  return parts.map((s) => s.trim()).filter(Boolean).join('\n\n');
}

function parseTitle(doc) {
  const h = [...doc.querySelectorAll('h3')].find((x) => x.className.includes('title16'));
  return (h ?? doc.querySelector('h3'))?.textContent.trim() ?? '';
}

function parseIntro(doc) {
  return blockText(findHeading(doc, '소개')?.nextElementSibling);
}

function parseCharacters(doc) {
  const heading = findHeading(doc, '캐릭터');
  if (!heading) return null;
  const cards = [...heading.parentElement.children].filter((c) => c !== heading);
  return cards
    .map((card) => {
      const name = (card.querySelector('.heading2') ?? card.children[1])?.textContent.trim() ?? '';
      const desc = blockText(card.querySelector('.whitespace-pre-wrap') ?? card.children[2]);
      return { name, description: desc };
    })
    .filter((c) => c.name || c.description);
}

function parseSettings(doc) {
  const heading = findHeading(doc, '설정집');
  if (!heading) return null;
  const list = heading.parentElement?.nextElementSibling;
  if (!list) return [];
  return [...list.children]
    .map((entry) => {
      const lines = [...entry.querySelectorAll('p')].map((p) => p.textContent.trim()).filter(Boolean);
      const link = entry.closest('a') ?? entry.querySelector('a');
      return {
        name: lines[0] ?? '',
        summary: lines[1] ?? '',
        href: link?.getAttribute('href') ?? null,
      };
    })
    .filter((s) => s.name);
}

export function parsePlotProfile(doc) {
  const warnings = [];
  const title = parseTitle(doc);
  const intro = parseIntro(doc);
  const characters = parseCharacters(doc);
  const settings = parseSettings(doc);

  // 소개·설정집·캐릭터 설정 본문은 크리에이터가 비워 둘 수 있어 경고하지 않는다.
  if (!title) warnings.push('제목');
  if (characters === null) warnings.push('캐릭터');

  return {
    title,
    intro,
    characters: characters ?? [],
    settings: settings ?? [],
    warnings,
  };
}
