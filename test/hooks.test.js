import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addHook, toggleHook, removeHook, isStale, splitHooks, progress, ageLabel } from '../src/hooks.js';

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 14, 5, 0, 0);

test('떡밥을 추가하면 앞뒤 공백을 지우고 미회수로 둔다', () => {
  const items = addHook([], '  레온이 숨긴 편지  ', T0);
  assert.equal(items.length, 1);
  assert.equal(items[0].text, '레온이 숨긴 편지');
  assert.equal(items[0].createdAt, T0);
  assert.equal(items[0].resolvedAt, null);
});

test('빈 글은 추가하지 않고 원래 목록을 돌려준다', () => {
  const items = [];
  assert.equal(addHook(items, '   ', T0), items);
});

test('회수 체크는 한 번 누르면 회수, 다시 누르면 되돌린다', () => {
  const [h] = addHook([], '붉은 목도리의 주인', T0);
  const once = toggleHook([h], h.id, T0 + 1000);
  assert.equal(once[0].resolvedAt, T0 + 1000);
  const twice = toggleHook(once, h.id, T0 + 2000);
  assert.equal(twice[0].resolvedAt, null);
});

test('삭제는 해당 떡밥만 뺀다', () => {
  let items = addHook([], 'A', T0);
  items = addHook(items, 'B', T0 + 1);
  const left = removeHook(items, items[0].id);
  assert.deepEqual(left.map((h) => h.text), ['B']);
});

test('3일 넘게 회수하지 않은 떡밥만 오래 묵은 것으로 본다', () => {
  const [h] = addHook([], '마을 외곽의 시체', T0);
  assert.equal(isStale(h, T0 + 3 * DAY - 1), false);
  assert.equal(isStale(h, T0 + 3 * DAY), true);
  assert.equal(isStale({ ...h, resolvedAt: T0 + DAY }, T0 + 10 * DAY), false);
});

test('열린 떡밥은 오래된 순, 회수한 떡밥은 최근 회수 순으로 나눈다', () => {
  const items = [
    { id: 'a', text: 'A', createdAt: 3, resolvedAt: null },
    { id: 'b', text: 'B', createdAt: 1, resolvedAt: null },
    { id: 'c', text: 'C', createdAt: 2, resolvedAt: 10 },
    { id: 'd', text: 'D', createdAt: 4, resolvedAt: 20 },
  ];
  const { open, done } = splitHooks(items);
  assert.deepEqual(open.map((h) => h.id), ['b', 'a']);
  assert.deepEqual(done.map((h) => h.id), ['d', 'c']);
});

test('진행도는 회수 수, 전체 수, 백분율, 오래 묵은 수를 센다', () => {
  const items = [
    { id: 'a', text: 'A', createdAt: T0, resolvedAt: T0 + 1 },
    { id: 'b', text: 'B', createdAt: T0, resolvedAt: null },
    { id: 'c', text: 'C', createdAt: T0 + 5 * DAY, resolvedAt: null },
  ];
  assert.deepEqual(progress(items, T0 + 5 * DAY), { total: 3, resolved: 1, stale: 1, percent: 33 });
  assert.deepEqual(progress([], T0), { total: 0, resolved: 0, stale: 0, percent: 0 });
});

test('경과 시간을 분, 시간, 일 단위로 적는다', () => {
  assert.equal(ageLabel(10 * 1000), '방금');
  assert.equal(ageLabel(5 * 60 * 1000), '5분 전');
  assert.equal(ageLabel(3 * 60 * 60 * 1000), '3시간 전');
  assert.equal(ageLabel(4 * DAY), '4일 전');
});
