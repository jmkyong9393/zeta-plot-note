import { parseZetaUrl, plotProfileUrl } from './routes.js';
import { parsePlotProfile } from './parser.js';
import { splitByQuery, countMatches } from './highlight.js';
import { addHook, toggleHook, removeHook, isStale, splitHooks, progress, ageLabel, STALE_DAYS } from './hooks.js';
import { addEntry, undoLast, currentValue, relationLabel, sparkPoints, MAX } from './relations.js';
import { togglePin, isPinned, descriptionLines } from './pins.js';

const CACHE_MS = 6 * 60 * 60 * 1000;
const SEARCH_TABS = new Set(['characters', 'settings', 'intro']);
const $ = (id) => document.getElementById(id);

const state = {
  tabId: null,
  route: { isZeta: false, roomId: null, plotId: null },
  plotId: null,
  plot: null,
  tab: 'characters',
  query: '',
  scope: null, // 기록을 묶는 단위: 'room:<id>' 또는 'plot:<id>'
  hooks: [],
  relations: {},
  pins: [],
};

// ---- 저장소 ----
async function getLocal(key, fallback) {
  const v = await chrome.storage.local.get(key);
  return v[key] ?? fallback;
}

const keyOf = (kind) => (state.scope ? `${kind}:${state.scope}` : null);
const pinsKey = () => (state.plotId ? `pins:plot:${state.plotId}` : null);

async function saveKey(key, value) {
  if (key) await chrome.storage.local.set({ [key]: value });
}

async function loadPlot(plotId, force = false) {
  const key = `plot:${plotId}`;
  const cached = await getLocal(key, null);
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_MS) return cached.data;

  const res = await fetch(plotProfileUrl(plotId));
  if (!res.ok) throw new Error(`플롯 정보를 불러오지 못했습니다 (HTTP ${res.status})`);
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  const data = parsePlotProfile(doc);
  await chrome.storage.local.set({ [key]: { data, fetchedAt: Date.now() } });
  return data;
}

// ---- 공통 그리기 도구 ----
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function highlighted(text) {
  const frag = document.createDocumentFragment();
  for (const part of splitByQuery(text, state.query)) {
    frag.append(part.match ? el('mark', '', part.text) : document.createTextNode(part.text));
  }
  return frag;
}

const emptyMessage = (text) => el('p', 'empty', text);

function noPlotMessage() {
  if (!state.route.isZeta) return '제타(zeta-ai.io) 탭에서 열어 주세요.';
  if (state.route.roomId) {
    return '이 채팅방이 어떤 플롯인지 아직 모릅니다. 채팅방 위 플롯 제목을 한 번 누르면 연결되고, 다음부터는 바로 뜹니다.';
  }
  return '플롯 상세를 열거나 채팅방에 들어가면 설정이 여기에 뜹니다.';
}

// ---- 캐릭터 (설정 고정 포함) ----
function renderPinned(pane) {
  if (!state.pins.length || state.query) return;
  const box = el('div', 'pinned');
  box.append(el('h2', '', `📌 고정한 설정 ${state.pins.length}`));
  for (const p of state.pins) {
    const row = el('div', 'pin-row');
    const unpin = el('button', 'unpin', '×');
    unpin.title = '고정 풀기';
    unpin.dataset.action = 'pin';
    unpin.dataset.character = p.character;
    unpin.dataset.line = p.line;
    row.append(el('span', 'who', p.character), el('span', 'pin-text', p.line), unpin);
    box.append(row);
  }
  pane.append(box);
}

function renderDescription(character, description) {
  const body = el('div', 'body');
  for (const line of descriptionLines(description)) {
    if (!line) {
      body.append(el('div', 'line blank'));
      continue;
    }
    const pinned = isPinned(state.pins, character, line);
    const row = el('div', pinned ? 'line is-pinned' : 'line');
    row.append(highlighted(line));
    const btn = el('button', 'pin-btn', '📌');
    btn.title = pinned ? '고정 풀기' : '맨 위에 고정';
    btn.dataset.action = 'pin';
    btn.dataset.character = character;
    btn.dataset.line = line;
    row.append(btn);
    body.append(row);
  }
  return body;
}

function renderCharacters() {
  const pane = $('pane-characters');
  pane.replaceChildren();
  if (!state.plot) return pane.append(emptyMessage(noPlotMessage()));
  const list = state.plot.characters;
  if (!list.length) return pane.append(emptyMessage('이 플롯에는 캐릭터 설정이 없습니다.'));
  renderPinned(pane);
  let shown = 0;
  for (const c of list) {
    if (state.query && !countMatches(`${c.name}\n${c.description}`, state.query)) continue;
    const name = c.name || '(이름 없음)';
    const card = el('details', 'card');
    card.open = list.length === 1 || Boolean(state.query);
    const summary = el('summary');
    summary.append(highlighted(name));
    card.append(summary, renderDescription(name, c.description));
    pane.append(card);
    shown++;
  }
  if (!shown) pane.append(emptyMessage('검색어가 들어간 캐릭터가 없습니다.'));
}

// ---- 설정집, 소개 ----
function renderSettings() {
  const pane = $('pane-settings');
  pane.replaceChildren();
  if (!state.plot) return pane.append(emptyMessage(noPlotMessage()));
  const list = state.plot.settings;
  if (!list.length) return pane.append(emptyMessage('이 플롯에 연결된 설정집이 없습니다.'));
  for (const s of list) {
    if (state.query && !countMatches(`${s.name}\n${s.summary}`, state.query)) continue;
    const card = el('details', 'card');
    card.open = true;
    const summary = el('summary');
    summary.append(highlighted(s.name));
    const sub = el('div', 'sub');
    sub.append(highlighted(s.summary || '요약 없음'));
    card.append(summary, sub);
    pane.append(card);
  }
  if (!pane.children.length) pane.append(emptyMessage('검색어가 들어간 설정집이 없습니다.'));
}

function renderIntro() {
  const pane = $('pane-intro');
  pane.replaceChildren();
  if (!state.plot) return pane.append(emptyMessage(noPlotMessage()));
  if (!state.plot.intro) return pane.append(emptyMessage('소개 글이 없습니다.'));
  const div = el('div', 'prose');
  div.append(highlighted(state.plot.intro));
  pane.append(div);
}

function renderSearchCount() {
  if (!state.query || !state.plot) return ($('search-count').textContent = '');
  const all = [
    ...state.plot.characters.map((c) => `${c.name}\n${c.description}`),
    ...state.plot.settings.map((s) => `${s.name}\n${s.summary}`),
    state.plot.intro,
  ].join('\n');
  $('search-count').textContent = `${countMatches(all, state.query)}건`;
}

// ---- 관계 기록 ----
function signed(n) {
  return n > 0 ? `+${n}` : String(n);
}

function renderRelationCard(name) {
  const history = state.relations[name] ?? [];
  const value = currentValue(history);
  const card = el('div', 'rel-card');

  const head = el('div', 'rel-head');
  const v = el('span', `rel-value ${value > 0 ? 'pos' : value < 0 ? 'neg' : ''}`, signed(value));
  head.append(el('span', 'rel-name', name), el('span', 'rel-label', relationLabel(value)), v);

  // 가운데를 0으로 두고 양수는 오른쪽, 음수는 왼쪽으로 채운다.
  const meter = el('div', 'meter');
  const fill = el('div', 'fill');
  const half = (Math.abs(value) / MAX) * 50;
  fill.style.left = value >= 0 ? '50%' : `${50 - half}%`;
  fill.style.width = `${half}%`;
  fill.style.background = value >= 0 ? 'var(--accent)' : '#f87171';
  meter.append(el('div', 'mid'), fill);

  card.append(head, meter);

  if (history.length) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'spark');
    svg.setAttribute('viewBox', '0 0 100 40');
    svg.setAttribute('preserveAspectRatio', 'none');
    const base = document.createElementNS(svg.namespaceURI, 'line');
    for (const [k, val] of Object.entries({ x1: 0, y1: 20, x2: 100, y2: 20 })) base.setAttribute(k, val);
    const line = document.createElementNS(svg.namespaceURI, 'polyline');
    line.setAttribute('points', sparkPoints(history, 100, 40));
    line.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.append(base, line);
    card.append(svg);
  }

  const controls = el('div', 'rel-controls');
  const minus = el('button', 'step-btn', '−');
  minus.title = '호감도 내리기';
  minus.dataset.action = 'rel';
  minus.dataset.delta = '-1';
  const plus = el('button', 'step-btn', '+');
  plus.title = '호감도 올리기';
  plus.dataset.action = 'rel';
  plus.dataset.delta = '1';
  const note = el('input');
  note.placeholder = '무슨 일이 있었나요? (Enter로 기록)';
  note.maxLength = 120;
  note.dataset.role = 'rel-note';
  for (const b of [minus, plus]) b.dataset.name = name;
  note.dataset.name = name;
  controls.append(minus, note, plus);
  card.append(controls);

  if (history.length) {
    const log = el('ul', 'rel-log');
    const now = Date.now();
    for (const h of history.slice(-3).reverse()) {
      const li = el('li');
      const d = el('span', `d ${h.delta > 0 ? 'pos' : h.delta < 0 ? 'neg' : ''}`, h.delta ? signed(h.delta) : '메모');
      li.append(d, el('span', 'n', h.note || `${signed(h.value)}로 바뀜`), el('span', '', ageLabel(now - h.at)));
      log.append(li);
    }
    if (history.length > 1) {
      const undoLi = el('li');
      const undo = el('button', 'text-btn', '마지막 기록 되돌리기');
      undo.dataset.action = 'rel-undo';
      undo.dataset.name = name;
      undoLi.append(undo);
      log.append(undoLi);
    }
    card.append(log);
  }
  return card;
}

function renderRelations() {
  const list = $('relation-list');
  list.replaceChildren();
  if (!state.scope) return list.append(emptyMessage('제타의 플롯이나 채팅방에서 관계를 기록할 수 있습니다.'));
  if (!state.plot) return list.append(emptyMessage(noPlotMessage()));
  const names = state.plot.characters.map((c) => c.name).filter(Boolean);
  if (!names.length) return list.append(emptyMessage('이 플롯에는 캐릭터가 없습니다.'));
  for (const name of names) list.append(renderRelationCard(name));
}

async function recordRelation(name, delta, note) {
  const next = addEntry(state.relations, name, delta, note);
  if (next === state.relations) return false;
  state.relations = next;
  await saveKey(keyOf('rel'), state.relations);
  renderRelations();
  return true;
}

// ---- 떡밥 보드 ----
function renderHookItem(h, now) {
  const stale = isStale(h, now);
  const li = el('li', `hook${h.resolvedAt ? ' done' : ''}${stale ? ' stale' : ''}`);
  const check = el('input');
  check.type = 'checkbox';
  check.checked = Boolean(h.resolvedAt);
  check.title = h.resolvedAt ? '회수 취소' : '회수했어요';
  check.dataset.action = 'hook-toggle';
  check.dataset.id = h.id;

  const body = el('div', 'hook-body');
  body.append(el('div', 'hook-text', h.text));
  const meta = el('div', 'hook-meta', h.resolvedAt
    ? `${ageLabel(now - h.createdAt)} 깔고 ${ageLabel(now - h.resolvedAt)} 회수`
    : `${ageLabel(now - h.createdAt)} 깔아 둠`);
  if (stale) meta.append(el('span', 'stale-tag', '오래 묵음'));
  body.append(meta);

  const del = el('button', 'unpin', '×');
  del.title = '지우기';
  del.dataset.action = 'hook-remove';
  del.dataset.id = h.id;
  li.append(check, body, del);
  return li;
}

function renderHooks() {
  const now = Date.now();
  const p = progress(state.hooks, now);
  const { open, done } = splitHooks(state.hooks);

  $('hook-form').hidden = !state.scope;
  $('hook-bar').style.width = `${p.percent}%`;
  $('hook-progress').textContent = p.total ? `회수 ${p.resolved}/${p.total}` : '';
  $('hook-stale').hidden = !p.stale;
  $('hook-stale').textContent = `${STALE_DAYS}일 넘게 묵은 떡밥이 ${p.stale}개 있어요. 다음 대화에서 꺼내 볼까요?`;
  $('hook-badge').hidden = !open.length;
  $('hook-badge').textContent = open.length;

  const openList = $('hook-open');
  openList.replaceChildren(...open.map((h) => renderHookItem(h, now)));
  if (!state.scope) openList.append(emptyMessage('제타의 플롯이나 채팅방에서 떡밥을 기록할 수 있습니다.'));
  else if (!state.hooks.length) openList.append(emptyMessage('대화 중 깔아 둔 복선을 적어 두면, 회수할 때 체크할 수 있어요.'));

  $('hook-done-box').hidden = !done.length;
  $('hook-done-count').textContent = done.length;
  $('hook-done').replaceChildren(...done.map((h) => renderHookItem(h, now)));
}

async function updateHooks(next) {
  if (next === state.hooks) return;
  state.hooks = next;
  await saveKey(keyOf('hooks'), state.hooks);
  renderHooks();
}

// ---- 메모 ----
let memoTimer = null;

async function flushMemo() {
  if (!memoTimer) return;
  clearTimeout(memoTimer);
  memoTimer = null;
  await saveMemo();
}

async function saveMemo() {
  const key = keyOf('memo');
  if (!key) return;
  await saveKey(key, { text: $('memo').value, updatedAt: Date.now() });
  $('memo-saved').textContent = `저장됨 ${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`;
}

// 메모, 떡밥, 관계는 채팅방(없으면 플롯) 단위로, 설정 고정은 플롯 단위로 불러온다.
async function loadRecords() {
  const r = state.route;
  state.scope = r.roomId ? `room:${r.roomId}` : state.plotId ? `plot:${state.plotId}` : null;
  const scopeText = r.roomId
    ? '이 채팅방 전용 기록입니다.'
    : state.plotId ? '이 플롯 전용 기록입니다. 채팅방에 들어가면 방마다 따로 기록합니다.' : '제타의 플롯이나 채팅방에서 기록할 수 있습니다.';
  for (const p of document.querySelectorAll('.scope-hint')) p.textContent = scopeText;

  const [memo, hooks, relations, pins] = await Promise.all([
    state.scope ? getLocal(keyOf('memo'), null) : null,
    state.scope ? getLocal(keyOf('hooks'), []) : [],
    state.scope ? getLocal(keyOf('rel'), {}) : {},
    pinsKey() ? getLocal(pinsKey(), []) : [],
  ]);
  state.hooks = hooks;
  state.relations = relations;
  state.pins = pins;

  $('memo').disabled = !state.scope;
  $('memo').value = memo?.text ?? '';
  $('memo-saved').textContent = memo
    ? `저장됨 ${new Date(memo.updatedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
    : '';
}

function exportRecords() {
  const memo = $('memo').value.trim();
  const names = Object.keys(state.relations).filter((n) => state.relations[n].length);
  if (!memo && !state.hooks.length && !names.length) {
    $('memo-saved').textContent = '내보낼 기록이 아직 없습니다.';
    return;
  }
  const title = state.plot?.title || '제타';
  const lines = [`# ${title}`, `내보낸 시각: ${new Date().toLocaleString('ko-KR')}`];
  if (names.length) {
    lines.push('', '## 관계');
    for (const n of names) {
      const h = state.relations[n];
      lines.push(`- ${n}: ${signed(currentValue(h))} (${relationLabel(currentValue(h))})`);
      for (const e of h.filter((x) => x.note)) lines.push(`  - ${e.delta ? signed(e.delta) : '메모'} ${e.note}`);
    }
  }
  if (state.hooks.length) {
    const { open, done } = splitHooks(state.hooks);
    lines.push('', `## 떡밥 (회수 ${done.length}/${state.hooks.length})`);
    for (const h of open) lines.push(`- [ ] ${h.text}`);
    for (const h of done) lines.push(`- [x] ${h.text}`);
  }
  if (memo) lines.push('', '## 메모', memo);

  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `플롯노트_${title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40)}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---- 머리말과 전체 다시 그리기 ----
function renderHeader(roomTitle) {
  $('plot-title').textContent = state.plot?.title || '플롯 노트';
  const r = state.route;
  $('status').textContent = !r.isZeta
    ? '제타 탭이 아닙니다'
    : r.roomId
      ? state.plot ? '지금 보는 채팅방의 플롯' : '채팅방 (플롯 연결 전)'
      : r.plotId ? '플롯 상세 페이지' : '제타';

  const warn = [];
  if (state.plot?.warnings.length) {
    warn.push(`제타 화면 구조가 바뀌어 ${state.plot.warnings.join(', ')}을(를) 읽지 못했습니다.`);
  }
  if (roomTitle && state.plot?.title && roomTitle !== state.plot.title) {
    warn.push(`채팅방 제목(${roomTitle})과 연결된 플롯이 다릅니다. 채팅방 위 제목을 눌러 다시 연결해 주세요.`);
  }
  $('warning').hidden = !warn.length;
  $('warning').textContent = warn.join(' ');
}

function renderAll(roomTitle) {
  renderHeader(roomTitle);
  renderCharacters();
  renderSettings();
  renderIntro();
  renderSearchCount();
  renderRelations();
  renderHooks();
}

// ---- 현재 탭에 맞춰 다시 불러오기 ----
let refreshSeq = 0;

async function refresh({ force = false } = {}) {
  const seq = ++refreshSeq;
  await flushMemo();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state.tabId = tab?.id ?? null;
  state.route = parseZetaUrl(tab?.url ?? '');

  const r = state.route;
  const roomPlot = await getLocal('roomPlot', {});
  const roomTitles = await getLocal('roomTitle', {});
  state.plotId = r.plotId ?? (r.roomId ? roomPlot[r.roomId] ?? null : null);
  state.plot = null;
  await loadRecords();
  if (seq !== refreshSeq) return;
  renderAll();

  if (!state.plotId) return;
  $('status').textContent = '설정을 불러오는 중…';
  try {
    const plot = await loadPlot(state.plotId, force);
    if (seq !== refreshSeq) return; // 그사이 탭이 바뀌었으면 버린다
    state.plot = plot;
    renderAll(r.roomId ? roomTitles[r.roomId] : null);
  } catch (e) {
    if (seq !== refreshSeq) return;
    $('status').textContent = e.message;
  }
}

// ---- 이벤트 ----
for (const btn of document.querySelectorAll('.tabs button')) {
  btn.addEventListener('click', () => {
    state.tab = btn.dataset.tab;
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b === btn));
    for (const p of document.querySelectorAll('.pane')) p.hidden = p.id !== `pane-${state.tab}`;
    $('search-box').hidden = !SEARCH_TABS.has(state.tab);
  });
}

$('search').addEventListener('input', (e) => {
  state.query = e.target.value;
  renderCharacters();
  renderSettings();
  renderIntro();
  renderSearchCount();
});

// 설정 고정
$('pane-characters').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action="pin"]');
  if (!btn || !pinsKey()) return;
  e.preventDefault();
  state.pins = togglePin(state.pins, btn.dataset.character, btn.dataset.line);
  await saveKey(pinsKey(), state.pins);
  const openNames = [...$('pane-characters').querySelectorAll('details[open] summary')].map((s) => s.textContent);
  renderCharacters();
  // 다시 그려도 펼쳐 둔 카드는 그대로 둔다.
  for (const d of $('pane-characters').querySelectorAll('details')) {
    if (openNames.includes(d.querySelector('summary').textContent)) d.open = true;
  }
});

// 관계 기록
$('relation-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const name = btn.dataset.name;
  if (btn.dataset.action === 'rel-undo') {
    state.relations = undoLast(state.relations, name);
    await saveKey(keyOf('rel'), state.relations);
    return renderRelations();
  }
  const note = btn.parentElement.querySelector('[data-role="rel-note"]');
  await recordRelation(name, Number(btn.dataset.delta), note?.value ?? '');
});
$('relation-list').addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter' || e.isComposing || e.target.dataset.role !== 'rel-note') return;
  e.preventDefault();
  await recordRelation(e.target.dataset.name, 0, e.target.value);
});

// 떡밥 보드
$('hook-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('hook-input');
  await updateHooks(addHook(state.hooks, input.value));
  input.value = '';
  input.focus();
});
$('pane-hooks').addEventListener('click', async (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  if (target.dataset.action === 'hook-toggle') await updateHooks(toggleHook(state.hooks, target.dataset.id));
  if (target.dataset.action === 'hook-remove') await updateHooks(removeHook(state.hooks, target.dataset.id));
});

// 메모
$('memo').addEventListener('input', () => {
  clearTimeout(memoTimer);
  memoTimer = setTimeout(() => {
    memoTimer = null;
    saveMemo();
  }, 400);
});
$('memo-export').addEventListener('click', exportRecords);
$('reload').addEventListener('click', () => refresh({ force: true }));

chrome.tabs.onActivated.addListener(() => refresh());
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (tabId === state.tabId && info.url) refresh();
});
chrome.storage.onChanged.addListener((changes) => {
  // 아직 연결 안 된 채팅방이 방금 연결됐거나, 채팅방 제목이 새로 기록되면 다시 그린다.
  const r = state.route;
  if (!r.roomId) return;
  const linked = changes.roomPlot?.newValue?.[r.roomId];
  const titled = changes.roomTitle?.newValue?.[r.roomId];
  if ((linked && linked !== state.plotId) || (titled && state.plot && changes.roomTitle.oldValue?.[r.roomId] !== titled)) refresh();
});
window.addEventListener('pagehide', () => { flushMemo(); });

refresh();
