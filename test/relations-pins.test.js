import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, undoLast, currentValue, relationLabel, sparkPoints, MAX } from '../src/relations.js';
import { togglePin, isPinned, descriptionLines } from '../src/pins.js';

const T0 = Date.UTC(2026, 11, 14, 5, 0, 0);

test('관계 기록은 0에서 시작해 변화량과 메모를 쌓는다', () => {
  let map = addEntry({}, '리자', +1, '교회에서 등을 맡김', T0);
  map = addEntry(map, '리자', -1, '말다툼', T0 + 1);
  assert.equal(currentValue(map['리자']), 0);
  assert.deepEqual(map['리자'][0], { value: 1, delta: 1, note: '교회에서 등을 맡김', at: T0 });
  assert.equal(map['리자'].length, 2);
});

test('1분 안에 같은 방향으로 연달아 누르면 한 기록으로 합친다', () => {
  let map = addEntry({}, '에이라', -1, '소문을 믿고 경계함', T0);
  map = addEntry(map, '에이라', -1, '', T0 + 2000);
  assert.equal(map['에이라'].length, 1);
  assert.deepEqual(map['에이라'][0], { value: -2, delta: -2, note: '소문을 믿고 경계함', at: T0 + 2000 });
});

test('방향이 바뀌거나, 1분이 지나거나, 새 메모가 있으면 따로 기록한다', () => {
  let map = addEntry({}, '에이라', -1, '', T0);
  map = addEntry(map, '에이라', +1, '', T0 + 1000);
  assert.equal(map['에이라'].length, 2);
  map = addEntry(map, '에이라', +1, '', T0 + 1000 + 61 * 1000);
  assert.equal(map['에이라'].length, 3);
  map = addEntry(map, '에이라', +1, '판단을 보류함', T0 + 63 * 1000);
  assert.equal(map['에이라'].length, 4);
});

test('호감도는 -5에서 +5 사이로 묶는다', () => {
  let map = {};
  for (let i = 0; i < 8; i++) map = addEntry(map, '레온', -1, '', T0 + i);
  assert.equal(currentValue(map['레온']), -5);
  assert.equal(map['레온'].length, 1); // 연달아 누른 것은 한 줄, 바닥에 닿은 뒤로는 바뀌지 않는다
  assert.equal(map['레온'][0].delta, -5);
});

test('값 변화 없이 메모만 남길 수도 있다', () => {
  const map = addEntry({}, '리자', 0, '목도리 이야기를 꺼냄', T0);
  assert.equal(map['리자'].length, 1);
  assert.equal(map['리자'][0].delta, 0);
});

test('값도 메모도 없으면 원래 객체를 돌려준다', () => {
  const map = {};
  assert.equal(addEntry(map, '리자', 0, '  ', T0), map);
});

test('마지막 기록을 되돌린다', () => {
  let map = addEntry({}, '리자', +2, '', T0);
  map = addEntry(map, '리자', -1, '', T0 + 1);
  assert.equal(currentValue(undoLast(map, '리자')['리자']), 2);
  assert.equal(undoLast({}, '리자')['리자'], undefined);
});

test('호감도 구간마다 이름을 붙인다', () => {
  assert.deepEqual([-5, -3, -1, 0, 1, 2, 3, 5].map(relationLabel), ['적대', '적대', '냉담', '보통', '호감', '호감', '각별함', '각별함']);
});

test('그래프 좌표는 0에서 시작하고 최댓값은 위쪽 끝에 닿는다', () => {
  const history = [{ value: MAX }];
  assert.equal(sparkPoints(history, 100, 20), '2,10 98,2');
  assert.equal(sparkPoints([], 100, 20), '50,10');
});

test('설정 줄을 고정하고 다시 누르면 푼다', () => {
  let pins = togglePin([], '리자', '  2인칭: 스승님 ');
  assert.ok(isPinned(pins, '리자', '2인칭: 스승님'));
  assert.ok(!isPinned(pins, '레온', '2인칭: 스승님'));
  pins = togglePin(pins, '리자', '2인칭: 스승님');
  assert.deepEqual(pins, []);
});

test('빈 줄은 고정하지 않는다', () => {
  const pins = [];
  assert.equal(togglePin(pins, '리자', '   '), pins);
});

test('설명을 줄 단위로 나누고 빈 줄을 남긴다', () => {
  assert.deepEqual(descriptionLines('이름: 리자\n나이: 21세\n\n말투: 담담함'), ['이름: 리자', '나이: 21세', '', '말투: 담담함']);
});
