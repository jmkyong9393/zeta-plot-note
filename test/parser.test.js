import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOMParser } from 'linkedom';
import { parsePlotProfile } from '../src/parser.js';

const html = readFileSync(new URL('./fixtures/plot-profile.html', import.meta.url), 'utf8');
const parse = (src) => parsePlotProfile(new DOMParser().parseFromString(src, 'text/html'));

test('제목은 머리의 title16 h3에서 읽는다', () => {
  assert.equal(parse(html).title, '등대지기와 마지막 편지');
});

test('소개는 문단을 빈 줄로 잇고 문단 안 줄바꿈을 지킨다', () => {
  assert.equal(
    parse(html).intro,
    '바닷가 등대에 편지가 도착한다.\n\n보낸 사람은 십 년 전에 사라진 등대지기였다.\n그는 아직 살아 있을까?',
  );
});

test('캐릭터마다 이름과 설정을 따로 뽑는다', () => {
  const { characters } = parse(html);
  assert.equal(characters.length, 2);
  assert.equal(characters[0].name, '한서윤');
  assert.equal(characters[0].description, '이름: 한서윤\n나이: 27세\n\n말투: 짧고 단정하다. 존댓말을 쓴다.');
  assert.equal(characters[1].name, '등대지기');
});

test('설정집은 머리말 배지가 아닌 h3 구역에서 이름과 요약, 링크를 읽는다', () => {
  const { settings } = parse(html);
  assert.deepEqual(settings, [
    {
      name: '해안 마을',
      summary: '등대와 항구가 있는 작은 마을의 지리와 풍습',
      href: '/ko/lorebooks/00000000-0000-0000-0000-000000000001',
    },
  ]);
});

test('구조가 다 맞으면 경고가 없다', () => {
  assert.deepEqual(parse(html).warnings, []);
});

test('캐릭터 구역이 사라지면 경고로 알린다', () => {
  const broken = html.replace('<h3 class="heading1">캐릭터</h3>', '<h3 class="heading1">등장인물</h3>');
  const result = parse(broken);
  assert.deepEqual(result.characters, []);
  assert.ok(result.warnings.includes('캐릭터'));
});

test('소개를 쓰지 않은 플롯은 빈 소개이고 경고하지 않는다', () => {
  const noIntro = html.replace(/<h3 class="mb-2 pt-6 heading1">소개<\/h3>\s*<div class="mb-6 flex flex-col gap-3">[\s\S]*?<\/div>\s*<\/div>/, '');
  const result = parse(noIntro);
  assert.equal(result.intro, '');
  assert.equal(result.characters.length, 2);
  assert.deepEqual(result.warnings, []);
});

test('설정 본문이 빈 캐릭터도 이름은 남긴다', () => {
  const emptyDesc = html.replace('<p class="py-1.5">좋아함: 파도 소리, 오래된 라디오</p>', '');
  const last = parse(emptyDesc).characters.at(-1);
  assert.deepEqual(last, { name: '등대지기', description: '' });
});

test('설정집이 없는 플롯은 빈 목록이고 경고하지 않는다', () => {
  const noLore = html.replace('<h3 class="heading1 text-gray-200">설정집</h3>', '');
  const result = parse(noLore);
  assert.deepEqual(result.settings, []);
  assert.ok(!result.warnings.includes('설정집'));
});
