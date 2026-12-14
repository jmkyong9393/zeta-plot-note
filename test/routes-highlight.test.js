import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseZetaUrl, plotProfileUrl } from '../src/routes.js';
import { splitByQuery, countMatches } from '../src/highlight.js';

const ROOM = '11111111-2222-4333-8444-555555555555';
const PLOT = 'fcd3bdeb-624d-4edf-bbb8-3f78f4313230';

test('채팅방 주소에서 채팅방 ID를 읽는다', () => {
  assert.deepEqual(parseZetaUrl(`https://zeta-ai.io/ko/rooms/${ROOM}`), { isZeta: true, roomId: ROOM, plotId: null });
});

test('플롯 상세 주소는 쿼리가 붙어도 플롯 ID를 읽는다', () => {
  assert.equal(parseZetaUrl(`https://zeta-ai.io/ko/plots/${PLOT}/profile?fromRoom=true`).plotId, PLOT);
});

test('제타가 아닌 주소와 잘못된 주소는 제타가 아니라고 본다', () => {
  assert.equal(parseZetaUrl(`https://example.com/ko/rooms/${ROOM}`).isZeta, false);
  assert.equal(parseZetaUrl('').isZeta, false);
});

test('플롯 상세 주소를 만든다', () => {
  assert.equal(plotProfileUrl(PLOT), `https://zeta-ai.io/ko/plots/${PLOT}/profile`);
});

test('검색어 위치로 글을 나누고 대소문자를 가리지 않는다', () => {
  assert.deepEqual(splitByQuery('Guest와 guest', 'GUEST'), [
    { text: 'Guest', match: true },
    { text: '와 ', match: false },
    { text: 'guest', match: true },
  ]);
});

test('정규식 특수문자도 글자 그대로 찾는다', () => {
  assert.equal(countMatches('신장 (175cm) / (175cm)', '(175cm)'), 2);
});

test('빈 검색어는 원문 그대로 둔다', () => {
  assert.deepEqual(splitByQuery('말투: 담담함', '  '), [{ text: '말투: 담담함', match: false }]);
});
