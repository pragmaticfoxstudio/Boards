/* Boards — Trello-style local app. Vanilla JS, no build step. */
'use strict';

// ---------------------------------------------------------------- utilities
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => new Date().toISOString();
const clone = o => JSON.parse(JSON.stringify(o));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const ICONS = {
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  more: '<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
  desc: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  checklist: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  comment: '<path d="M4 5.5h16v10H9l-5 4z"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  tag: '<path d="M3.5 12.2V4.5a1 1 0 011-1h7.7l8.3 8.3-8.7 8.7z"/><circle cx="8" cy="8" r="1.4"/>',
  cover: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 10h17"/>',
  move: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-3a1 1 0 00-1-1h-9a1 1 0 00-1 1v9a1 1 0 001 1h3"/>',
  archive: '<rect x="3.5" y="4.5" width="17" height="4" rx="1"/><path d="M5 8.5v10a1 1 0 001 1h12a1 1 0 001-1v-10M10 12.5h4"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  card: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M7 9h10M7 13h6"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  board: '<path d="M3.5 15.5V7a2 2 0 012-2H16a2 2 0 012 2v1.5"/><rect x="6.5" y="8.5" width="14" height="11" rx="2"/><path d="M10.5 14l2 2 3.5-3.5"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  restore: '<path d="M4.5 12a7.5 7.5 0 107.5-7.5A8 8 0 006.3 7L4.5 9"/><path d="M4.5 4.5V9H9"/>',
  activity: '<path d="M4 6h10M4 12h16M4 18h12"/>',
  home: '<path d="M4 11l8-6.5 8 6.5V20h-5v-5.5H9V20H4z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-9 8.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  sort: '<path d="M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0114 0"/>',
  inbox: '<path d="M3.5 13.5l2.6-8a1 1 0 011-.7h9.8a1 1 0 011 .7l2.6 8V19a1 1 0 01-1 1h-15a1 1 0 01-1-1z"/><path d="M3.5 13.5H8l1.5 2.5h5l1.5-2.5h4.5"/>',
};
function icon(name, size = 16, cls = '') {
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
}

const BG_GRADIENTS = [
  'linear-gradient(135deg, #0c66e4 0%, #37b4c3 100%)',
  'linear-gradient(135deg, #09326c 0%, #6e5dc6 100%)',
  'linear-gradient(135deg, #6e5dc6 0%, #e774bb 100%)',
  'linear-gradient(135deg, #e34935 0%, #fca700 100%)',
  'linear-gradient(135deg, #e774bb 0%, #f87462 100%)',
  'linear-gradient(135deg, #1f845a 0%, #60c6d2 100%)',
  'linear-gradient(135deg, #172b4d 0%, #5e4db2 100%)',
  'linear-gradient(135deg, #5b7f24 0%, #22a06b 100%)',
];
const BG_COLORS = ['#0079bf', '#d29034', '#519839', '#b04632', '#89609e', '#cd5a91', '#4bbf6b', '#00aecc', '#838c91', '#172b4d'];
const LABEL_COLORS = [
  '#4bce97', '#f5cd47', '#fea362', '#f87168', '#9f8fef',
  '#1f845a', '#946f00', '#c25100', '#c9372c', '#6e5dc6',
  '#579dff', '#6cc3e0', '#94c748', '#e774bb', '#8590a2',
  '#0c66e4', '#227d9b', '#5b7f24', '#ae4787', '#626f86',
  '#baf3db', '#f8e6a0', '#fedec8', '#ffd5d2', '#dfd8fd',
];
const DEFAULT_LABEL_COLORS = ['#4bce97', '#f5cd47', '#fea362', '#f87168', '#9f8fef', '#579dff'];

function textOn(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#fff';
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#172b4d' : '#fff';
}

function fmtDate(iso, withTime = false) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  let s = `${MONTHS[d.getMonth()]} ${d.getDate()}${sameYear ? '' : ', ' + d.getFullYear()}`;
  if (withTime) s += ', ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return s;
}
function timeAgo(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 45) return 'just now';
  if (s < 3600) { const m = Math.round(s / 60); return `${m} minute${m === 1 ? '' : 's'} ago`; }
  if (s < 86400) { const h = Math.round(s / 3600); return `${h} hour${h === 1 ? '' : 's'} ago`; }
  return fmtDate(iso, true);
}
const pad = n => String(n).padStart(2, '0');
const toDateInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTimeInput = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// tiny markdown: escape first, then format
function mdInline(s) {
  return s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_([^_\s][^_]*?)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
}
function md(text) {
  const lines = esc(text).split('\n');
  let out = '', list = null, para = [], code = null;
  const flushPara = () => { if (para.length) { out += `<p>${para.map(mdInline).join('<br>')}</p>`; para = []; } };
  const flushList = () => { if (list) { out += `<${list.tag}>${list.items.map(i => `<li>${mdInline(i)}</li>`).join('')}</${list.tag}>`; list = null; } };
  for (const line of lines) {
    if (code !== null) {
      if (/^```/.test(line)) { out += `<pre>${code.join('\n')}</pre>`; code = null; } else code.push(line);
      continue;
    }
    if (/^```/.test(line)) { flushPara(); flushList(); code = []; continue; }
    let m;
    if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) { flushPara(); flushList(); out += `<h${m[1].length}>${mdInline(m[2])}</h${m[1].length}>`; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) { flushPara(); flushList(); out += '<hr>'; continue; }
    if ((m = /^\s*[-*+]\s+(.*)$/.exec(line))) { flushPara(); if (!list || list.tag !== 'ul') { flushList(); list = { tag: 'ul', items: [] }; } list.items.push(m[1]); continue; }
    if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) { flushPara(); if (!list || list.tag !== 'ol') { flushList(); list = { tag: 'ol', items: [] }; } list.items.push(m[1]); continue; }
    if ((m = /^&gt;\s?(.*)$/.exec(line))) { flushPara(); flushList(); out += `<blockquote>${mdInline(m[1])}</blockquote>`; continue; }
    if (!line.trim()) { flushPara(); flushList(); continue; }
    flushList(); para.push(line);
  }
  if (code !== null) out += `<pre>${code.join('\n')}</pre>`;
  flushPara(); flushList();
  return out;
}

function autosize(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 'px';
}

// ---------------------------------------------------------------- state & persistence
let state = null;
let dataFile = '';
let stateRev = 0;        // server revision our copy of `state` is based on
let saveInFlight = false;
const ui = {
  composerListId: null, composerDraft: '',
  addingList: false, addListDraft: '',
  filter: { text: '', labels: [], due: [], starred: false },
  filterBoardId: null,
  modalCardId: null, descDraft: null, commentDraft: '', editingCommentId: null,
  addItemChecklistId: null, addItemDraft: '', editingItemId: null,
  showDetails: true,
  lastBoardId: null,
  homeTab: 'boards',
};

function newLabelSet() {
  return DEFAULT_LABEL_COLORS.map(color => ({ id: uid(), name: '', color }));
}
function newCard(title) {
  return {
    id: uid(), title, description: '', labels: [], checklists: [], due: null, dueComplete: false,
    cover: null, starred: false, archived: false, activity: [], attachments: [], createdAt: now(),
  };
}
function newBoard(title, bg) {
  return {
    id: uid(), title, bg: bg || BG_GRADIENTS[0], starred: false, description: '',
    labels: newLabelSet(), lists: [], createdAt: now(), lastViewed: null,
  };
}

function seedState() {
  const b = newBoard('Welcome to Boards', BG_GRADIENTS[0]);
  b.starred = true;
  b.labels[0].name = 'Low effort';
  b.labels[3].name = 'Urgent';
  b.labels[5].name = 'Idea';
  const mk = (title, extra = {}) => Object.assign(newCard(title), extra);
  const tomorrow = new Date(Date.now() + 86400000); tomorrow.setHours(17, 0, 0, 0);
  const lastWeek = new Date(Date.now() - 6 * 86400000); lastWeek.setHours(12, 0, 0, 0);
  b.lists = [
    { id: uid(), title: 'To Do', archived: false, cards: [
      mk('Click a card to open it', { labels: [b.labels[5].id], description: 'Cards hold **descriptions**, checklists, labels, due dates, covers and comments.\n\n- Click the title to rename\n- Use the buttons on the right to add more' }),
      mk('Drag cards between lists', { checklists: [{ id: uid(), title: 'Try it out', hideChecked: false, items: [
        { id: uid(), text: 'Drag this card to "Doing"', done: false },
        { id: uid(), text: 'Drag a list by its header to reorder', done: false },
        { id: uid(), text: 'Click and drag the empty board background to scroll', done: true },
      ] }] }),
      mk('Hover a card and click the pencil for quick edit', { labels: [b.labels[0].id] }),
    ] },
    { id: uid(), title: 'Doing', archived: false, cards: [
      mk('Plan the week', { labels: [b.labels[3].id], due: tomorrow.toISOString(), cover: '#579dff' }),
    ] },
    { id: uid(), title: 'Done', archived: false, cards: [
      mk('Star your favorite boards ★', { starred: true, due: lastWeek.toISOString(), dueComplete: true }),
    ] },
  ];
  for (const l of b.lists) for (const c of l.cards) c.activity.push({ id: uid(), type: 'event', text: `added this card to ${l.title}`, at: now() });
  return { version: 1, boards: [b], prefs: { labelsExpanded: true } };
}

function normalize(s) {
  s.version = 1;
  s.prefs = s.prefs || { labelsExpanded: true };
  s.boards = s.boards || [];
  for (const b of s.boards) {
    b.labels = b.labels || newLabelSet();
    b.lists = b.lists || [];
    b.description = b.description || '';
    for (const l of b.lists) {
      l.cards = l.cards || [];
      for (const c of l.cards) {
        c.labels = c.labels || [];
        c.checklists = c.checklists || [];
        c.activity = c.activity || [];
        c.description = c.description || '';
        c.attachments = c.attachments || [];
      }
    }
  }
  return s;
}

async function load() {
  try {
    const r = await fetch('/api/state');
    const j = await r.json();
    dataFile = j.dataFile || '';
    stateRev = j.rev || 0;
    state = normalize(j.state || seedState());
    undoBaseline();
    if (!j.state) await flush();
  } catch (err) {
    document.getElementById('app').innerHTML = `<div style="padding:40px">Could not reach the Boards server. Is it running?<br><code>${esc(err.message)}</code></div>`;
    throw err;
  }
}

let saveTimer = null;
function setSaveStatus(kind) {
  const el = $('#save-status');
  el.className = 'save-status' + (kind === 'error' ? ' error' : '');
  el.textContent = kind === 'saving' ? 'Saving…' : kind === 'saved' ? 'All changes saved' : kind === 'error' ? 'Not saved — retrying' : '';
}
function save() {
  recordUndo();
  setSaveStatus('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
}
async function flush() {
  clearTimeout(saveTimer); saveTimer = null;
  saveInFlight = true;
  try {
    // `rev` tells the server which version we edited, so changes synced from
    // another Mac in the meantime get merged instead of overwritten.
    const r = await fetch(`/api/state?rev=${stateRev}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error('save failed');
    // If the server merged in changes from another Mac, keep our old rev: the
    // merged copy is picked up as soon as we're idle (checkForRemoteChanges).
    if (j.merged) setTimeout(checkForRemoteChanges, 300); else stateRev = j.rev;
    setSaveStatus('saved');
    return true;
  } catch {
    setSaveStatus('error');
    saveTimer = setTimeout(flush, 3000);
    return false;
  } finally {
    saveInFlight = false;
  }
}
window.addEventListener('beforeunload', () => {
  if (saveTimer) navigator.sendBeacon(`/api/state?rev=${stateRev}`, new Blob([JSON.stringify(state)], { type: 'application/json' }));
});

/** True when nothing is being edited, so `state` can be swapped safely. */
function uiIdle() {
  const a = document.activeElement;
  if (a && (a.matches('input, textarea, select') || a.isContentEditable)) return false;
  return !qe && !drag && (!pop || syncPopoverOpen()) && !mouseIsDown && !saveTimer && !saveInFlight;
}

/** Pick up changes that arrived from another Mac (via sync) while we're idle. */
let remoteCheck = null;
async function checkForRemoteChanges() {
  if (remoteCheck || !uiIdle()) return;
  remoteCheck = (async () => {
    try {
      const j = await inboxApi('/api/sync/status');
      if (!j.status || j.status.rev === stateRev || saveTimer || saveInFlight) return;
      const r = await fetch('/api/state');
      const s = await r.json();
      if (!uiIdle() || !s.state) return; // an edit started meanwhile; try again later
      state = normalize(s.state);
      stateRev = s.rev;
      undoBaseline();
      render();
    } catch { /* server busy or restarting; try again next time */ } finally {
      remoteCheck = null;
    }
  })();
}

// Re-rendering between mousedown and click would swallow the click, so while the
// mouse button is held we defer the render until right after mouseup.
let mouseIsDown = false, pendingRender = false;
document.addEventListener('mousedown', () => { mouseIsDown = true; }, true);
document.addEventListener('mouseup', () => {
  mouseIsDown = false;
  if (pendingRender) setTimeout(() => { if (pendingRender) render(); }, 0);
}, true);
function renderSoon() {
  if (mouseIsDown) pendingRender = true; else render();
}

// ---------------------------------------------------------------- undo / redo
// Every save() compares each board with the last copy we know about and
// records the boards that changed (before & after). Undo puts those boards back.
// Changes that didn't come from the user here (synced from another Mac,
// imported reports, "last viewed" times) only move the baseline.
const UNDO_LIMIT = 100;
const undoStack = [], redoStack = [];
let undoBase = new Map();  // board id → JSON of the board as last seen
let undoOrder = [];        // board ids in their last-seen order
const boardKey = b => JSON.stringify({ ...b, lastViewed: undefined });
function undoBaseline() {
  undoBase = new Map(state.boards.map(b => [b.id, boardKey(b)]));
  undoOrder = state.boards.map(b => b.id);
}
function recordUndo() {
  if (!state) return;
  const changes = [];
  const seen = new Set();
  state.boards.forEach((b, i) => {
    seen.add(b.id);
    const after = boardKey(b), before = undoBase.get(b.id) ?? null;
    if (after !== before) changes.push({ id: b.id, before, after, beforeIndex: undoOrder.indexOf(b.id), afterIndex: i });
  });
  for (const [id, before] of undoBase) {
    if (!seen.has(id)) changes.push({ id, before, after: null, beforeIndex: undoOrder.indexOf(id), afterIndex: -1 });
  }
  undoBaseline();
  if (!changes.length) return;
  undoStack.push(changes);
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  redoStack.length = 0;
}
/** Put boards back to one side of a recorded change. Returns false if they changed elsewhere since. */
function applyUndo(changes, from, to, toIndex) {
  const current = id => { const b = getBoard(id); return b ? boardKey(b) : null; };
  if (changes.some(c => current(c.id) !== c[from])) return false;
  for (const c of changes) {
    const idx = state.boards.findIndex(b => b.id === c.id);
    const lastViewed = idx >= 0 ? state.boards[idx].lastViewed : null;
    if (idx >= 0) state.boards.splice(idx, 1);
    if (c[to] === null) continue;
    const board = normalize({ boards: [JSON.parse(c[to])] }).boards[0];
    board.lastViewed = lastViewed ?? board.lastViewed ?? null;
    const at = c[toIndex] < 0 ? state.boards.length : Math.min(c[toIndex], state.boards.length);
    state.boards.splice(at, 0, board);
  }
  return true;
}
/** ⌘Z / ⌘⇧Z. Returns false when a text field has focus, so its own undo runs. */
function undoRedo(kind) {
  const a = document.activeElement;
  if (a && (a.matches('input, textarea, select') || a.isContentEditable)) return false;
  if (drag) return true;
  if (pop) closePopover();
  if (qe) closeQuickEdit(false);
  recordUndo(); // capture anything not yet recorded
  const [stack, other, from, to, toIndex] = kind === 'redo'
    ? [redoStack, undoStack, 'before', 'after', 'afterIndex']
    : [undoStack, redoStack, 'after', 'before', 'beforeIndex'];
  const changes = stack.pop();
  $$('#toast-root .toast').forEach(el => el.remove()); // one message at a time while undoing
  if (!changes) { toast(kind === 'redo' ? 'Nothing to redo' : 'Nothing to undo'); return true; }
  if (!applyUndo(changes, from, to, toIndex)) {
    stack.length = 0;
    toast(`Can’t ${kind}: the board was changed on another Mac since`);
    return true;
  }
  other.push(changes);
  undoBaseline();
  save(); // records nothing: the baseline already matches
  renderSoon();
  toast(kind === 'redo' ? 'Redone' : 'Undone');
  return true;
}
window.boardsUndo = kind => undoRedo(kind === 'redo' ? 'redo' : 'undo');

/** Apply a mutation, persist and re-render. */
function commit(fn) {
  fn && fn();
  save();
  renderSoon();
  if (pop) pop.api.rerender?.();
}

// ---------------------------------------------------------------- model helpers
const getBoard = id => state.boards.find(b => b.id === id);
const getList = (board, id) => board.lists.find(l => l.id === id);
function cardLoc(board, cardId) {
  for (const list of board.lists) {
    const index = list.cards.findIndex(c => c.id === cardId);
    if (index >= 0) return { list, card: list.cards[index], index };
  }
  return null;
}
function findCardAnywhere(cardId) {
  for (const board of state.boards) {
    const loc = cardLoc(board, cardId);
    if (loc) return { board, ...loc };
  }
  return null;
}
function logActivity(card, text) {
  card.activity.unshift({ id: uid(), type: 'event', text, at: now() });
}
function dueStatus(card) {
  if (!card.due) return null;
  if (card.dueComplete) return 'complete';
  const diff = new Date(card.due) - Date.now();
  if (diff < 0) return 'overdue';
  if (diff < 86400000) return 'soon';
  return 'upcoming';
}
const DUE_TEXT = { complete: 'Complete', overdue: 'Overdue', soon: 'Due soon' };
function checklistStats(card) {
  let total = 0, done = 0;
  for (const cl of card.checklists) for (const it of cl.items) { total++; if (it.done) done++; }
  return { total, done };
}
function cardLabels(board, card) {
  return card.labels.map(id => board.labels.find(l => l.id === id)).filter(Boolean);
}
/** Map a card's labels onto another board (matching by color+name, creating if missing). */
function remapLabels(card, fromBoard, toBoard) {
  if (fromBoard === toBoard) return;
  card.labels = cardLabels(fromBoard, card).map(l => {
    let t = toBoard.labels.find(x => x.color === l.color && x.name === l.name);
    if (!t) { t = { id: uid(), name: l.name, color: l.color }; toBoard.labels.push(t); }
    return t.id;
  });
}
function copyCardData(card, { keepChecklists = true, keepLabels = true, keepComments = false, title } = {}) {
  const c = clone(card);
  c.id = uid();
  c.title = title ?? card.title;
  c.createdAt = now();
  c.archived = false;
  c.checklists = keepChecklists ? c.checklists.map(cl => ({ ...cl, id: uid(), items: cl.items.map(i => ({ ...i, id: uid() })) })) : [];
  if (!keepLabels) c.labels = [];
  const attIds = {};
  c.attachments = (c.attachments || []).map(a => { const id = uid(); attIds[a.id] = id; return { ...a, id }; });
  c.coverAttachment = attIds[c.coverAttachment] || null;
  c.activity = keepComments ? c.activity.filter(a => a.type === 'comment').map(a => ({ ...a, id: uid() })) : [];
  delete c.reportId;
  return c;
}
/** Insert card at a visible (non-archived) position within list. */
function insertAtVisible(list, card, pos) {
  const visible = list.cards.filter(c => !c.archived && c.id !== card.id);
  const before = visible[pos];
  const idx = before ? list.cards.indexOf(before) : list.cards.length;
  list.cards.splice(idx, 0, card);
}
function moveCard(card, fromBoard, toBoard, toList, pos) {
  const loc = cardLoc(fromBoard, card.id);
  const fromList = loc.list;
  fromList.cards.splice(loc.index, 1);
  remapLabels(card, fromBoard, toBoard);
  insertAtVisible(toList, card, pos);
  if (fromBoard !== toBoard) logActivity(card, `transferred this card from ${fromBoard.title} to ${toBoard.title}`);
  else if (fromList !== toList) logActivity(card, `moved this card from ${fromList.title} to ${toList.title}`);
}

// ---------------------------------------------------------------- routing
function route() {
  const h = location.hash.slice(1) || '/';
  const m = /^\/b\/([^/]+)(?:\/c\/([^/]+))?/.exec(h);
  return m ? { view: 'board', boardId: m[1], cardId: m[2] || null } : { view: 'home' };
}
const go = hash => { location.hash = hash; };
const openCard = (boardId, cardId) => go(`#/b/${boardId}/c/${cardId}`);
const closeModal = () => { const r = route(); if (r.view === 'board') go(`#/b/${r.boardId}`); };

window.addEventListener('hashchange', () => { closePopover(); closeQuickEdit(false); render(); });

// ---------------------------------------------------------------- render
function render() {
  pendingRender = false;
  const r = route();
  const board = r.view === 'board' ? getBoard(r.boardId) : null;
  if (r.view === 'board' && !board) { go('#/'); return; }

  if (board && ui.lastBoardId !== board.id) {
    ui.lastBoardId = board.id;
    board.lastViewed = now();
    ui.composerListId = null; ui.addingList = false;
    if (ui.filterBoardId !== board.id) { ui.filter = { text: '', labels: [], due: [], starred: false }; ui.filterBoardId = board.id; }
    save();
  }
  if (!board) ui.lastBoardId = null;

  const topbar = $('#topbar');
  topbar.classList.toggle('on-board', !!board);
  document.body.style.background = board ? board.bg : '';
  document.body.classList.toggle('on-home', !board);
  document.body.classList.toggle('labels-expanded', !!state.prefs.labelsExpanded);
  document.title = board ? `${board.title} | Boards` : 'Boards';

  const app = $('#app');
  if (board) {
    const canvas = $('#board-canvas');
    const scrollLeft = canvas ? canvas.scrollLeft : 0;
    const listScroll = {};
    $$('.list-cards').forEach(el => { listScroll[el.dataset.listId] = el.scrollTop; });
    app.innerHTML = boardHTML(board);
    const c2 = $('#board-canvas');
    if (c2) c2.scrollLeft = scrollLeft;
    $$('.list-cards').forEach(el => { if (listScroll[el.dataset.listId]) el.scrollTop = listScroll[el.dataset.listId]; });
    afterBoardRender();
  } else {
    const home = $('.home');
    const top = home ? home.scrollTop : 0;
    app.innerHTML = homeHTML();
    if ($('.home')) $('.home').scrollTop = top;
  }
  renderModal(r, board);
}

function afterBoardRender() {
  if (typeof applyCardSelection === 'function') applyCardSelection(); // keys.js
  const comp = $('.composer-input');
  if (comp) { comp.value = ui.composerDraft; autosize(comp); comp.focus(); comp.scrollIntoView({ block: 'nearest' }); }
  const al = $('.add-list-input');
  if (al) { al.value = ui.addListDraft; al.focus(); }
}

// ---------------- home
function tileHTML(b) {
  return `<a class="board-tile" href="#/b/${b.id}" style="background:${esc(b.bg)}">
    <span class="tile-title">${esc(b.title)}</span>
    <button class="tile-star ${b.starred ? 'starred' : ''}" data-action="toggle-star-board" data-board-id="${b.id}" title="${b.starred ? 'Unstar' : 'Star'} this board">${icon('star', 16, b.starred ? 'filled' : '')}</button>
  </a>`;
}
function homeHTML() {
  const starred = state.boards.filter(b => b.starred);
  const recent = state.boards.filter(b => b.lastViewed).sort((a, b) => b.lastViewed.localeCompare(a.lastViewed)).slice(0, 4);
  const starredCards = [];
  for (const b of state.boards) for (const l of b.lists) if (!l.archived) for (const c of l.cards) if (c.starred && !c.archived) starredCards.push({ b, l, c });
  const tab = ui.homeTab;
  const section = (title, ico, inner) => `<section class="home-section"><h3 class="home-section-title">${icon(ico, 20)} ${title}</h3>${inner}</section>`;

  let main = '';
  if (tab === 'boards') {
    if (starred.length) main += section('Starred boards', 'star', `<div class="board-grid">${starred.map(tileHTML).join('')}</div>`);
    if (recent.length) main += section('Recently viewed', 'clock', `<div class="board-grid">${recent.map(tileHTML).join('')}</div>`);
    main += section('Your boards', 'board', `<div class="board-grid">${state.boards.map(tileHTML).join('')}
      <button class="board-tile-new" data-action="create-board">Create new board<small>${state.boards.length} board${state.boards.length === 1 ? '' : 's'}</small></button></div>`);
  } else {
    main += section('Starred boards', 'star', starred.length ? `<div class="board-grid">${starred.map(tileHTML).join('')}</div>` : `<p class="empty-note">Star a board to find it here quickly.</p>`);
    main += section('Starred cards', 'card', starredCards.length ? `<div class="starred-cards">${starredCards.map(({ b, l, c }) => `
      <button class="mini-card" data-action="open-card-global" data-board-id="${b.id}" data-card-id="${c.id}">
        <span class="mini-card-strip" style="background:${esc(c.cover || b.bg)}"></span>
        <span class="mini-card-body"><span class="mini-card-title">${esc(c.title)}</span><span class="mini-card-meta">${esc(b.title)} · ${esc(l.title)}</span></span>
      </button>`).join('')}</div>` : `<p class="empty-note">Open a card and click “Star” to keep it here.</p>`);
  }

  return `<div class="home">
    <nav class="home-nav">
      <button class="home-nav-item ${tab === 'boards' ? 'active' : ''}" data-action="home-tab" data-tab="boards">${icon('board', 16)} Boards</button>
      <button class="home-nav-item ${tab === 'starred' ? 'active' : ''}" data-action="home-tab" data-tab="starred">${icon('star', 16)} Starred</button>
      <button class="home-nav-item" data-action="import-boards">${icon('restore', 16)} Import…</button>
      <button class="home-nav-item" data-action="export-all">${icon('move', 16)} Export all boards</button>
      <button class="home-nav-item" data-action="inbox-settings">${icon('inbox', 16)} Sync & inbox <span class="inbox-dot ${inboxDotClass()}" style="margin-left:auto"></span></button>
      <div class="home-nav-sep"></div>
      <div class="home-nav-meta">Data is stored locally in<br>${esc(dataFile)}</div>
    </nav>
    <div class="home-main">${main}</div>
  </div>`;
}

// ---------------- board
function filterActive() {
  const f = ui.filter;
  return !!(f.text.trim() || f.labels.length || f.due.length || f.starred);
}
function filterCount() {
  const f = ui.filter;
  return (f.text.trim() ? 1 : 0) + f.labels.length + f.due.length + (f.starred ? 1 : 0);
}
function cardMatches(card) {
  if (!filterActive()) return true;
  const f = ui.filter;
  const q = f.text.trim().toLowerCase();
  if (q && !(card.title.toLowerCase().includes(q) || card.description.toLowerCase().includes(q))) return false;
  if (f.labels.length) {
    const ok = f.labels.some(id => id === '__none' ? card.labels.length === 0 : card.labels.includes(id));
    if (!ok) return false;
  }
  if (f.due.length) {
    const s = dueStatus(card);
    const ok = f.due.some(d => (d === 'none' && !s) || (d === 'overdue' && s === 'overdue') || (d === 'soon' && s === 'soon') || (d === 'complete' && s === 'complete'));
    if (!ok) return false;
  }
  if (f.starred && !card.starred) return false;
  return true;
}

function boardHTML(board) {
  const lists = board.lists.filter(l => !l.archived);
  const fc = filterCount();
  return `<div class="board">
    <div class="board-header">
      <h1 class="board-title" data-action="rename-board" title="Rename board">${esc(board.title)}</h1>
      <button class="bh-btn ${board.starred ? 'starred' : ''}" data-action="toggle-star-board" data-board-id="${board.id}" title="${board.starred ? 'Unstar' : 'Star'} board">${icon('star', 16, board.starred ? 'filled' : '')}</button>
      <div class="bh-spacer"></div>
      <button class="bh-btn ${fc ? 'active' : ''}" data-action="board-filter">${icon('filter')} Filters ${fc ? `<span class="filter-count">${fc}</span>` : ''}</button>
      ${fc ? `<button class="bh-btn" data-action="clear-filter">Clear all</button>` : ''}
      <span class="bh-sep"></span>
      <button class="bh-btn" data-action="board-menu" title="Menu">${icon('more')}</button>
    </div>
    <div class="board-canvas" id="board-canvas">
      ${lists.map(l => listHTML(board, l)).join('')}
      <div class="add-list-wrapper">
        ${ui.addingList ? `<div class="add-list-form">
          <input class="add-list-input" placeholder="Enter list title…" maxlength="512">
          <div class="composer-controls"><button class="btn btn-primary" data-action="add-list-submit">Add list</button><button class="icon-btn" data-action="add-list-close" title="Cancel">${icon('x', 20)}</button></div>
        </div>` : `<button class="add-list-btn" data-action="add-list-open">${icon('plus')} ${lists.length ? 'Add another list' : 'Add a list'}</button>`}
      </div>
    </div>
  </div>`;
}

function listHTML(board, list) {
  const cards = list.cards.filter(c => !c.archived && cardMatches(c));
  const composing = ui.composerListId === list.id;
  return `<div class="list-wrapper" data-list-id="${list.id}">
    <div class="list">
      <div class="list-header" draggable="true">
        <h2 class="list-title" data-action="rename-list" data-list-id="${list.id}">${esc(list.title)}</h2>
        ${filterActive() ? `<span class="list-count">${cards.length}</span>` : ''}
        <button class="icon-btn" data-action="list-menu" data-list-id="${list.id}" title="List actions">${icon('more')}</button>
      </div>
      <div class="list-cards" data-list-id="${list.id}">
        ${cards.map(c => cardHTML(board, c)).join('')}
        ${composing ? `<div class="card-composer">
          <textarea class="composer-input" placeholder="Enter a title for this card…" data-list-id="${list.id}"></textarea>
          <div class="composer-controls"><button class="btn btn-primary" data-action="composer-add" data-list-id="${list.id}">Add card</button><button class="icon-btn" data-action="composer-close" title="Cancel">${icon('x', 20)}</button></div>
        </div>` : ''}
      </div>
      ${composing ? '' : `<div class="list-footer"><button class="add-card-btn" data-action="composer-open" data-list-id="${list.id}">${icon('plus')} Add a card</button></div>`}
    </div>
  </div>`;
}

function badgesHTML(card) {
  let b = '';
  if (card.starred) b += `<span class="badge star" title="Starred">${icon('star', 14, 'filled')}</span>`;
  const s = dueStatus(card);
  if (s) b += `<span class="badge due ${s}" data-action="toggle-due-complete" data-card-id="${card.id}" title="${s === 'complete' ? 'This card is complete.' : 'Click to mark complete'}">${icon(s === 'complete' ? 'checklist' : 'clock', 14)} ${fmtDate(card.due)}</span>`;
  if (card.description.trim()) b += `<span class="badge" title="This card has a description.">${icon('desc', 14)}</span>`;
  const comments = card.activity.filter(a => a.type === 'comment').length;
  if (comments) b += `<span class="badge" title="Comments">${icon('comment', 14)} ${comments}</span>`;
  b += attachmentBadgeHTML(card);
  const { total, done } = checklistStats(card);
  if (total) b += `<span class="badge checklist ${done === total ? 'complete' : ''}" title="Checklist items">${icon('checklist', 14)} ${done}/${total}</span>`;
  return b;
}

function cardHTML(board, card) {
  const labels = cardLabels(board, card);
  const img = coverImage(card);
  return `<div class="card ${card.cover || img ? 'has-cover' : ''} ${img ? 'has-image' : ''}" draggable="true" data-action="open-card" data-card-id="${card.id}">
    ${img ? `<div class="card-cover image"><img src="${img}" alt="" loading="lazy" draggable="false"></div>`
      : card.cover ? `<div class="card-cover" style="background:${esc(card.cover)}"></div>` : ''}
    <div class="card-body">
      ${labels.length ? `<div class="card-labels">${labels.map(l => `<span class="card-label" data-action="toggle-label-text" style="background:${l.color};color:${textOn(l.color)}" title="${esc(l.name || '')}">${esc(l.name)}</span>`).join('')}</div>` : ''}
      <div class="card-title">${esc(card.title)}</div>
      <div class="card-badges">${badgesHTML(card)}</div>
    </div>
    <button class="card-edit" data-action="quick-edit" data-card-id="${card.id}" title="Edit card">${icon('pencil', 14)}</button>
  </div>`;
}

// ---------------- card modal
let overlayMouseDown = false;
function renderModal(r, board) {
  const root = $('#modal-root');
  if (!board || !r.cardId) {
    root.innerHTML = '';
    ui.modalCardId = null;
    return;
  }
  const loc = cardLoc(board, r.cardId);
  if (!loc) { root.innerHTML = ''; go(`#/b/${board.id}`); return; }
  if (ui.modalCardId !== r.cardId) {
    ui.modalCardId = r.cardId;
    ui.descDraft = null; ui.commentDraft = ''; ui.editingCommentId = null;
    ui.addItemChecklistId = null; ui.addItemDraft = ''; ui.editingItemId = null;
  }
  const prev = $('.modal-overlay', root);
  const top = prev ? prev.scrollTop : 0;
  root.innerHTML = modalHTML(board, loc);
  const ov = $('.modal-overlay', root);
  ov.scrollTop = top;
  ov.addEventListener('mousedown', e => { overlayMouseDown = e.target === ov; });
  autosize($('.cm-title', root));
  const ci = $('.comment-input', root);
  if (ci) { ci.value = ui.commentDraft; autosize(ci); }
  const de = $('.desc-editor', root);
  if (de) { de.value = ui.descDraft; de.focus(); }
  const ai = $('.cl-add-input', root);
  if (ai) { ai.value = ui.addItemDraft; autosize(ai); ai.focus(); }
  const ei = $('.cl-edit textarea', root);
  if (ei) { autosize(ei); ei.focus(); ei.select(); }
  const ce = $('.comment-editor', root);
  if (ce) ce.focus();
}

function modalHTML(board, { list, card }) {
  const labels = cardLabels(board, card);
  const s = dueStatus(card);
  const chips = [];
  if (labels.length) chips.push(`<div><h3 class="cm-chip-title">Labels</h3><div class="cm-chip-row">
    ${labels.map(l => `<button class="label-chip" data-action="card-labels" style="background:${l.color};color:${textOn(l.color)}" title="${esc(l.name)}">${esc(l.name)}</button>`).join('')}
    <button class="chip-add" data-action="card-labels" title="Add label">${icon('plus')}</button></div></div>`);
  if (card.due) chips.push(`<div><h3 class="cm-chip-title">Due date</h3><div class="due-chip">
    <input type="checkbox" data-action="toggle-due-complete" data-card-id="${card.id}" ${card.dueComplete ? 'checked' : ''} title="Mark complete">
    <button class="due-btn" data-action="card-dates">${fmtDate(card.due, true)} ${DUE_TEXT[s] ? `<span class="due-tag ${s}">${DUE_TEXT[s]}</span>` : ''} ${icon('back', 14, 'chev-down')}</button>
  </div></div>`);

  const desc = ui.descDraft !== null
    ? `<textarea class="desc-editor" placeholder="Add a more detailed description…"></textarea>
       <div class="row"><button class="btn btn-primary" data-action="save-desc">Save</button><button class="btn btn-subtle" data-action="cancel-desc">Cancel</button>
       <span class="md-hint">Markdown: **bold** *italic* \`code\` - lists [link](https://…)</span></div>`
    : card.description.trim()
      ? `<div class="markdown" data-action="edit-desc">${md(card.description)}</div>`
      : `<button class="desc-placeholder" data-action="edit-desc">Add a more detailed description…</button>`;

  const checklists = card.checklists.map(cl => {
    const total = cl.items.length, done = cl.items.filter(i => i.done).length;
    const pct = total ? Math.round(done / total * 100) : 0;
    const items = cl.items.filter(i => !(cl.hideChecked && i.done));
    return `<section class="cm-section" data-checklist-id="${cl.id}">
      <div class="cm-section-head">
        <span class="cm-icon">${icon('checklist', 20)}</span>
        <h3 data-action="rename-checklist" data-checklist-id="${cl.id}" style="cursor:pointer">${esc(cl.title)}</h3>
        ${done ? `<button class="btn" data-action="toggle-hide-checked" data-checklist-id="${cl.id}">${cl.hideChecked ? `Show checked items (${done})` : 'Hide checked items'}</button>` : ''}
        <button class="btn" data-action="delete-checklist" data-checklist-id="${cl.id}">Delete</button>
      </div>
      <div class="cm-section-body">
        <div class="cl-progress"><span class="cl-pct">${pct}%</span><div class="cl-bar"><div class="cl-fill ${pct === 100 ? 'done' : ''}" style="width:${pct}%"></div></div></div>
        ${cl.hideChecked && done === total && total ? `<p class="md-hint" style="margin:0 0 8px">Everything in this checklist is complete!</p>` : ''}
        <div class="cl-items">
          ${items.map(it => ui.editingItemId === it.id ? `
            <div class="cl-item editing"><span class="cl-check"><input type="checkbox" ${it.done ? 'checked' : ''} disabled></span>
              <div class="cl-edit"><textarea data-item-id="${it.id}" data-checklist-id="${cl.id}">${esc(it.text)}</textarea>
              <div class="row"><button class="btn btn-primary" data-action="save-item" data-checklist-id="${cl.id}" data-item-id="${it.id}">Save</button><button class="btn btn-subtle" data-action="cancel-item">Cancel</button></div></div>
            </div>` : `
            <div class="cl-item ${it.done ? 'done' : ''}">
              <span class="cl-check"><input type="checkbox" data-action="toggle-item" data-checklist-id="${cl.id}" data-item-id="${it.id}" ${it.done ? 'checked' : ''}></span>
              <div class="cl-item-text" data-action="edit-item" data-item-id="${it.id}">${mdInline(esc(it.text))}</div>
              <button class="icon-btn cl-item-del" data-action="delete-item" data-checklist-id="${cl.id}" data-item-id="${it.id}" title="Delete item">${icon('trash', 14)}</button>
            </div>`).join('')}
        </div>
        ${ui.addItemChecklistId === cl.id ? `<div class="cl-add-form">
          <textarea class="cl-add-input" placeholder="Add an item" data-checklist-id="${cl.id}"></textarea>
          <div class="row"><button class="btn btn-primary" data-action="add-item-submit" data-checklist-id="${cl.id}">Add</button><button class="btn btn-subtle" data-action="add-item-cancel">Cancel</button></div>
        </div>` : `<button class="btn" data-action="add-item-open" data-checklist-id="${cl.id}">Add an item</button>`}
      </div>
    </section>`;
  }).join('');

  const acts = card.activity.filter(a => a.type === 'comment' || ui.showDetails);
  const activity = acts.map(a => {
    if (a.type === 'comment') {
      if (ui.editingCommentId === a.id) {
        return `<div class="act-item"><span class="avatar">${icon('user', 16)}</span><div class="act-body">
          <textarea class="comment-editor" data-comment-id="${a.id}">${esc(a.text)}</textarea>
          <div class="row"><button class="btn btn-primary" data-action="save-comment-edit" data-comment-id="${a.id}">Save</button><button class="btn btn-subtle" data-action="cancel-comment-edit">Discard changes</button></div>
        </div></div>`;
      }
      return `<div class="act-item"><span class="avatar">${icon('user', 16)}</span><div class="act-body">
        <div class="act-line"><span class="act-author">You</span> <span class="act-time">${timeAgo(a.at)}${a.edited ? ' (edited)' : ''}</span></div>
        <div class="act-comment markdown">${md(a.text)}</div>
        <div class="act-links"><button data-action="edit-comment" data-comment-id="${a.id}">Edit</button> • <button data-action="delete-comment" data-comment-id="${a.id}">Delete</button></div>
      </div></div>`;
    }
    return `<div class="act-item"><span class="avatar">${icon('user', 16)}</span><div class="act-body">
      <div class="act-line"><span class="act-author">You</span> ${esc(a.text)}</div><div class="act-time">${timeAgo(a.at)}</div></div></div>`;
  }).join('');

  const side = card.archived ? `
      <button class="cm-sidebar-btn" data-action="card-restore">${icon('restore')} Send to board</button>
      <button class="cm-sidebar-btn danger" data-action="card-delete">${icon('trash')} Delete</button>` : `
      <button class="cm-sidebar-btn" data-action="card-archive">${icon('archive')} Archive</button>`;

  return `<div class="modal-overlay" data-action="close-modal-bg">
    <div class="card-modal" role="dialog" aria-label="${esc(card.title)}">
      <button class="icon-btn modal-close" data-action="close-modal" title="Close">${icon('x', 20)}</button>
      ${coverImage(card) ? `<div class="cm-cover image"><img src="${coverImage(card)}" alt=""><button class="btn" data-action="card-cover">${icon('cover')} Cover</button></div>`
        : card.cover ? `<div class="cm-cover" style="background:${esc(card.cover)}"><button class="btn" data-action="card-cover">${icon('cover')} Cover</button></div>` : ''}
      ${card.archived ? `<div class="cm-archived">${icon('archive', 20)} This card is archived.</div>` : ''}
      <div class="cm-header">
        <span class="cm-icon">${icon('card', 20)}</span>
        <div class="cm-header-main">
          <textarea class="cm-title" rows="1" spellcheck="false" data-card-id="${card.id}">${esc(card.title)}</textarea>
          <div class="cm-inlist">in list <button class="link-btn" data-action="card-move">${esc(list.title)}</button>
            ${card.starred ? `<span class="star" title="Starred">${icon('star', 14, 'filled')}</span>` : ''}</div>
        </div>
      </div>
      <div class="cm-body">
        <div class="cm-main">
          ${chips.length ? `<div class="cm-chips">${chips.join('')}</div>` : ''}
          <section class="cm-section">
            <div class="cm-section-head"><span class="cm-icon">${icon('desc', 20)}</span><h3>Description</h3>
              ${ui.descDraft === null && card.description.trim() ? `<button class="btn" data-action="edit-desc">Edit</button>` : ''}</div>
            <div class="cm-section-body">${desc}</div>
          </section>
          ${attachmentsSectionHTML(card)}
          ${checklists}
          <section class="cm-section">
            <div class="cm-section-head"><span class="cm-icon">${icon('activity', 20)}</span><h3>Activity</h3>
              <button class="btn" data-action="toggle-details">${ui.showDetails ? 'Hide details' : 'Show details'}</button></div>
            <div class="cm-section-body">
              <div class="comment-box"><span class="avatar">${icon('user', 16)}</span>
                <div style="flex:1;min-width:0"><textarea class="comment-input" placeholder="Write a comment…"></textarea>
                <div class="row comment-actions ${ui.commentDraft.trim() ? '' : 'hidden'}"><button class="btn btn-primary" data-action="add-comment">Save</button></div></div>
              </div>
              ${activity}
            </div>
          </section>
        </div>
        <aside class="cm-sidebar">
          <h4 class="cm-sidebar-title">Add to card</h4>
          <button class="cm-sidebar-btn" data-action="card-labels">${icon('tag')} Labels</button>
          <button class="cm-sidebar-btn" data-action="card-checklist">${icon('checklist')} Checklist</button>
          <button class="cm-sidebar-btn" data-action="card-dates">${icon('clock')} Dates</button>
          <button class="cm-sidebar-btn" data-action="card-attach">${icon('clip')} Attachment</button>
          <button class="cm-sidebar-btn" data-action="card-cover">${icon('cover')} Cover</button>
          <button class="cm-sidebar-btn ${card.starred ? 'on' : ''}" data-action="card-star">${icon('star', 16, card.starred ? 'filled' : '')} ${card.starred ? 'Starred' : 'Star'}</button>
          <div class="cm-sidebar-gap"></div>
          <h4 class="cm-sidebar-title">Actions</h4>
          <button class="cm-sidebar-btn" data-action="card-move">${icon('move')} Move</button>
          <button class="cm-sidebar-btn" data-action="card-copy">${icon('copy')} Copy</button>
          ${side}
        </aside>
      </div>
    </div>
  </div>`;
}

// current modal context
function modalCtx() {
  const r = route();
  if (r.view !== 'board' || !r.cardId) return null;
  const board = getBoard(r.boardId);
  const loc = board && cardLoc(board, r.cardId);
  return loc ? { board, ...loc } : null;
}

// ---------------------------------------------------------------- popovers
let pop = null;
function closePopover() {
  if (!pop) return;
  pop.el.remove();
  pop.onClose?.();
  pop = null;
}
/**
 * Open an anchored popover. renderFn(body, api) fills it. api.push() adds a nested view.
 * Passing the same `key` again toggles it closed.
 */
function openPopover(anchor, title, renderFn, { key, width, onClose } = {}) {
  if (pop && key && pop.key === key) { closePopover(); return null; }
  closePopover();
  const el = document.createElement('div');
  el.className = 'popover';
  if (width) el.style.width = width + 'px';
  document.body.appendChild(el);
  const rect = anchor.getBoundingClientRect();
  const p = { el, anchor, key, rect, stack: [], onClose };
  pop = p;
  const api = {
    el,
    push(t, fn) { p.stack.push({ title: t, fn }); show(); },
    back() { p.stack.pop(); show(); },
    close: closePopover,
    rerender() { if (pop === p && p.stack.length && !el.contains(document.activeElement)) show(); },
    refresh: () => show(),
  };
  p.api = api;
  function show() {
    const v = p.stack[p.stack.length - 1];
    el.innerHTML = `<div class="pop-header">${p.stack.length > 1 ? `<button class="icon-btn pop-back" title="Back">${icon('back')}</button>` : ''}
      <span class="pop-title">${esc(v.title)}</span><button class="icon-btn pop-close" title="Close">${icon('x')}</button></div><div class="pop-body"></div>`;
    el.querySelector('.pop-close').onclick = closePopover;
    const b = el.querySelector('.pop-back');
    if (b) b.onclick = api.back;
    v.fn(el.querySelector('.pop-body'), api);
    place();
  }
  function place() {
    el.style.maxHeight = (innerHeight - 16) + 'px';
    const w = el.offsetWidth, h = el.offsetHeight;
    let left = rect.left, top = rect.bottom + 6;
    if (left + w > innerWidth - 8) left = innerWidth - 8 - w;
    if (top + h > innerHeight - 8) {
      const above = rect.top - 6 - h;
      top = above >= 8 ? above : Math.max(8, innerHeight - 8 - h);
    }
    el.style.left = Math.max(8, left) + 'px';
    el.style.top = top + 'px';
  }
  api.push(title, renderFn);
  return api;
}

function confirmPop(anchor, title, message, btnLabel, onConfirm) {
  openPopover(anchor, title, body => {
    body.innerHTML = `<p class="pop-text">${esc(message)}</p><button class="btn btn-danger btn-block" data-pop="ok">${esc(btnLabel)}</button>`;
    body.querySelector('[data-pop=ok]').onclick = () => { closePopover(); onConfirm(); };
  });
}

function toast(msg, undo, label = 'Undo') {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button>${esc(label)}</button>` : ''}`;
  if (undo) el.querySelector('button').onclick = () => { undo(); el.remove(); };
  $('#toast-root').appendChild(el);
  setTimeout(() => el.remove(), 6000);
  return el;
}

function boardRowsHTML(boards) {
  if (!boards.length) return '';
  return boards.map(b => `<button class="pop-board-row" data-pop-board="${b.id}">
    <span class="pop-board-thumb" style="background:${esc(b.bg)}"></span>
    <span class="pop-board-name">${esc(b.title)}</span>
    <span class="star-toggle ${b.starred ? 'starred' : ''}" data-pop-star="${b.id}" title="${b.starred ? 'Unstar' : 'Star'}">${icon('star', 16, b.starred ? 'filled' : '')}</span>
  </button>`).join('');
}
function wireBoardRows(body, api) {
  body.querySelectorAll('[data-pop-board]').forEach(row => {
    row.onclick = e => {
      const star = e.target.closest('[data-pop-star]');
      if (star) { const b = getBoard(star.dataset.popStar); commit(() => { b.starred = !b.starred; }); api.refresh(); return; }
      closePopover(); go(`#/b/${row.dataset.popBoard}`);
    };
  });
}

function bgPickerHTML(selected, showAll = true) {
  return `<h4 class="pop-subtitle">Gradients</h4>
    <div class="bg-grid">${BG_GRADIENTS.slice(0, showAll ? 8 : 4).map(g => `<button class="bg-swatch ${g === selected ? 'selected' : ''}" data-bg="${esc(g)}" style="background:${esc(g)}"></button>`).join('')}</div>
    <h4 class="pop-subtitle">Colors</h4>
    <div class="bg-grid colors">${BG_COLORS.slice(0, showAll ? 10 : 5).map(c => `<button class="bg-swatch ${c === selected ? 'selected' : ''}" data-bg="${c}" style="background:${c}"></button>`).join('')}</div>`;
}

function popCreateBoard(anchor) {
  let bg = BG_GRADIENTS[0], title = '';
  openPopover(anchor, 'Create board', (body) => {
    const draw = () => {
      body.innerHTML = `<div class="board-preview" style="background:${esc(bg)}">
          <svg viewBox="0 0 186 103"><rect x="10" y="10" width="50" height="70" rx="3" fill="#fff" opacity=".85"/><rect x="68" y="10" width="50" height="50" rx="3" fill="#fff" opacity=".85"/><rect x="126" y="10" width="50" height="85" rx="3" fill="#fff" opacity=".85"/></svg>
        </div>
        <h4 class="pop-subtitle">Background</h4>${bgPickerHTML(bg)}
        <label class="field" style="margin-top:12px"><span>Board title <b style="color:var(--danger)">*</b></span><input class="pop-input" data-f="title" maxlength="512" autocomplete="off"></label>
        <p class="md-hint" data-f="hint" style="margin:0 0 8px">👋 Board title is required</p>
        <button class="btn btn-primary btn-block" data-f="create" disabled>Create</button>`;
      const input = body.querySelector('[data-f=title]');
      const btn = body.querySelector('[data-f=create]');
      const hint = body.querySelector('[data-f=hint]');
      input.value = title;
      const sync = () => { title = input.value; btn.disabled = !title.trim(); hint.classList.toggle('hidden', !!title.trim()); };
      sync();
      input.oninput = sync;
      input.onkeydown = e => { if (e.key === 'Enter' && title.trim()) btn.click(); };
      body.querySelectorAll('[data-bg]').forEach(s => s.onclick = () => { bg = s.dataset.bg; draw(); });
      btn.onclick = () => {
        const b = newBoard(title.trim(), bg);
        state.boards.push(b);
        closePopover();
        save();
        go(`#/b/${b.id}`);
      };
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    };
    draw();
  }, { key: 'create-board' });
}

// ---------------- card popovers
function popLabels(anchor, board, card) {
  openPopover(anchor, 'Labels', (body, api) => {
    body.innerHTML = `<input class="pop-input" placeholder="Search labels…" data-f="q">
      <h4 class="pop-subtitle" style="margin-top:12px">Labels</h4>
      <ul class="label-list">${board.labels.map(l => `<li data-name="${esc((l.name || '').toLowerCase())}">
        <label class="label-pick"><input type="checkbox" data-label="${l.id}" ${card.labels.includes(l.id) ? 'checked' : ''}>
        <span class="label-bar" style="background:${l.color};color:${textOn(l.color)}">${esc(l.name)}</span></label>
        <button class="icon-btn" data-edit="${l.id}" title="Edit label">${icon('pencil', 14)}</button></li>`).join('')}</ul>
      <button class="btn btn-block" data-f="new">Create a new label</button>
      <div class="row"><button class="btn btn-subtle btn-block" data-f="expand">${state.prefs.labelsExpanded ? 'Hide label names on cards' : 'Show label names on cards'}</button></div>`;
    const q = body.querySelector('[data-f=q]');
    q.oninput = () => body.querySelectorAll('.label-list li').forEach(li => li.classList.toggle('hidden', !li.dataset.name.includes(q.value.toLowerCase())));
    body.querySelectorAll('[data-label]').forEach(cb => cb.onchange = () => {
      commit(() => {
        const id = cb.dataset.label;
        card.labels = cb.checked ? [...new Set([...card.labels, id])] : card.labels.filter(x => x !== id);
        card.labels.sort((a, b) => board.labels.findIndex(l => l.id === a) - board.labels.findIndex(l => l.id === b));
      });
    });
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => api.push('Edit label', labelEditor(board, board.labels.find(l => l.id === b.dataset.edit))));
    body.querySelector('[data-f=new]').onclick = () => api.push('Create label', labelEditor(board, null, card));
    body.querySelector('[data-f=expand]').onclick = () => { commit(() => { state.prefs.labelsExpanded = !state.prefs.labelsExpanded; }); api.refresh(); };
  }, { key: 'labels-' + card.id });
}

function labelEditor(board, label, attachTo) {
  return (body, api) => {
    let name = label ? label.name : '', color = label ? label.color : LABEL_COLORS[0];
    const draw = () => {
      body.innerHTML = `<div class="label-preview-wrap"><div class="label-preview" style="background:${color};color:${textOn(color)}">${esc(name)}</div></div>
        <label class="field"><span>Title</span><input class="pop-input" data-f="name" maxlength="100"></label>
        <h4 class="pop-subtitle">Select a color</h4>
        <div class="color-grid">${LABEL_COLORS.map(c => `<button class="color-swatch ${c === color ? 'selected' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
        <div class="row" style="justify-content:space-between;margin-top:12px">
          <button class="btn btn-primary" data-f="save">${label ? 'Save' : 'Create'}</button>
          ${label ? `<button class="btn btn-danger" data-f="delete">Delete</button>` : ''}
        </div>`;
      const inp = body.querySelector('[data-f=name]');
      inp.value = name;
      inp.oninput = () => { name = inp.value; body.querySelector('.label-preview').textContent = name; };
      inp.onkeydown = e => { if (e.key === 'Enter') body.querySelector('[data-f=save]').click(); };
      body.querySelectorAll('[data-c]').forEach(s => s.onclick = () => { color = s.dataset.c; draw(); });
      body.querySelector('[data-f=save]').onclick = () => {
        commit(() => {
          if (label) { label.name = name.trim(); label.color = color; }
          else {
            const l = { id: uid(), name: name.trim(), color };
            board.labels.push(l);
            if (attachTo) attachTo.labels.push(l.id);
          }
        });
        api.back();
      };
      const del = body.querySelector('[data-f=delete]');
      if (del) del.onclick = () => {
        api.push('Delete label?', b2 => {
          b2.innerHTML = `<p class="pop-text">This will remove this label from all cards. You can undo this with ⌘Z.</p><button class="btn btn-danger btn-block">Delete</button>`;
          b2.querySelector('button').onclick = () => {
            commit(() => {
              board.labels = board.labels.filter(l => l.id !== label.id);
              for (const l of board.lists) for (const c of l.cards) c.labels = c.labels.filter(id => id !== label.id);
              ui.filter.labels = ui.filter.labels.filter(id => id !== label.id);
            });
            api.back(); api.back();
          };
        });
      };
      inp.focus();
    };
    draw();
  };
}

function popChecklist(anchor, board, card) {
  openPopover(anchor, 'Add checklist', body => {
    const others = [];
    for (const l of board.lists) for (const c of l.cards) for (const cl of c.checklists) if (cl.items.length) others.push({ c, cl });
    body.innerHTML = `<label class="field"><span>Title</span><input class="pop-input" data-f="title" value="Checklist" maxlength="512"></label>
      ${others.length ? `<label class="field"><span>Copy items from…</span><select data-f="from"><option value="">(none)</option>
        ${others.map(({ c, cl }) => `<option value="${cl.id}">${esc(c.title)} — ${esc(cl.title)}</option>`).join('')}</select></label>` : ''}
      <button class="btn btn-primary" data-f="add">Add</button>`;
    const t = body.querySelector('[data-f=title]');
    t.focus(); t.select();
    const add = () => {
      const fromId = body.querySelector('[data-f=from]')?.value;
      const src = others.find(o => o.cl.id === fromId)?.cl;
      const cl = { id: uid(), title: t.value.trim() || 'Checklist', hideChecked: false, items: src ? src.items.map(i => ({ id: uid(), text: i.text, done: false })) : [] };
      closePopover();
      ui.addItemChecklistId = cl.id; ui.addItemDraft = '';
      commit(() => { card.checklists.push(cl); logActivity(card, `added ${cl.title} to this card`); });
    };
    t.onkeydown = e => { if (e.key === 'Enter') add(); };
    body.querySelector('[data-f=add]').onclick = add;
  }, { key: 'checklist-' + card.id });
}

function popDates(anchor, card) {
  openPopover(anchor, 'Dates', body => {
    const d = card.due ? new Date(card.due) : (() => { const x = new Date(Date.now() + 86400000); x.setHours(12, 0, 0, 0); return x; })();
    body.innerHTML = `<label class="field"><span>Due date</span><input type="date" data-f="date" value="${toDateInput(d)}"></label>
      <label class="field"><span>Time</span><input type="time" data-f="time" value="${toTimeInput(d)}"></label>
      <div class="row" style="margin-bottom:8px">
        <button class="btn" data-quick="0">Today</button><button class="btn" data-quick="1">Tomorrow</button><button class="btn" data-quick="7">Next week</button>
      </div>
      <button class="btn btn-primary btn-block" data-f="save">Save</button>
      <div class="row"><button class="btn btn-block" data-f="remove">Remove</button></div>`;
    const date = body.querySelector('[data-f=date]'), time = body.querySelector('[data-f=time]');
    body.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => {
      const x = new Date(Date.now() + Number(b.dataset.quick) * 86400000);
      date.value = toDateInput(x);
    });
    body.querySelector('[data-f=save]').onclick = () => {
      if (!date.value) return;
      const [y, m, dd] = date.value.split('-').map(Number);
      const [hh, mm] = (time.value || '12:00').split(':').map(Number);
      const due = new Date(y, m - 1, dd, hh, mm).toISOString();
      closePopover();
      commit(() => { const had = !!card.due; card.due = due; logActivity(card, `${had ? 'changed' : 'set'} the due date to ${fmtDate(due, true)}`); });
    };
    body.querySelector('[data-f=remove]').onclick = () => {
      closePopover();
      commit(() => { if (card.due) logActivity(card, 'removed the due date'); card.due = null; card.dueComplete = false; });
    };
  }, { key: 'dates-' + card.id });
}

function popCover(anchor, card) {
  openPopover(anchor, 'Cover', (body, api) => {
    body.innerHTML = `<h4 class="pop-subtitle">Colors</h4>
      <div class="color-grid">${LABEL_COLORS.slice(0, 20).map(c => `<button class="color-swatch ${c === card.cover ? 'selected' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div>
      <h4 class="pop-subtitle">Gradients</h4>
      <div class="bg-grid">${BG_GRADIENTS.map(g => `<button class="bg-swatch ${g === card.cover ? 'selected' : ''}" data-c="${esc(g)}" style="background:${esc(g)};height:32px"></button>`).join('')}</div>
      ${card.cover || card.coverAttachment ? `<div class="row"><button class="btn btn-block" data-f="remove">Remove cover</button></div>` : ''}
      ${card.attachments?.some(a => a.kind === 'file' && /\.(png|jpe?g|gif|webp)$/i.test(a.file)) ? '<p class="md-hint" style="margin-top:8px">To use an attached image, choose “Make cover” under Attachments.</p>' : ''}`;
    body.querySelectorAll('[data-c]').forEach(s => s.onclick = () => { commit(() => { card.cover = s.dataset.c; card.coverAttachment = null; }); api.refresh(); });
    const rm = body.querySelector('[data-f=remove]');
    if (rm) rm.onclick = () => { commit(() => { card.cover = null; card.coverAttachment = null; }); api.refresh(); };
  }, { key: 'cover-' + card.id });
}

/** Shared board/list/position destination picker used by move & copy. */
function destinationPicker(body, { boardId, listId, excludeCardId, currentPos, extraHTML = '', buttonLabel, onSubmit }) {
  let selBoard = boardId, selList = listId, selPos = null;
  const draw = () => {
    const b = getBoard(selBoard);
    const lists = b.lists.filter(l => !l.archived);
    if (!lists.find(l => l.id === selList)) { selList = lists[0]?.id; selPos = null; }
    const l = lists.find(x => x.id === selList);
    const count = l ? l.cards.filter(c => !c.archived && c.id !== excludeCardId).length : 0;
    if (selPos === null || selPos > count) selPos = (l && l.id === listId && selBoard === boardId && currentPos != null) ? Math.min(currentPos, count) : count;
    const extras = body.querySelector('[data-extra]');
    const keep = extras ? extras.innerHTML : extraHTML;
    const keepVals = extras ? [...extras.querySelectorAll('input,textarea')].map(i => i.type === 'checkbox' ? i.checked : i.value) : null;
    body.innerHTML = `<div data-extra>${keep}</div>
      <h4 class="pop-subtitle">Select destination</h4>
      <label class="field"><span>Board</span><select data-f="board">${state.boards.map(x => `<option value="${x.id}" ${x.id === selBoard ? 'selected' : ''}>${esc(x.title)}${x.id === boardId ? ' (current)' : ''}</option>`).join('')}</select></label>
      <div class="field-row">
        <label class="field grow"><span>List</span><select data-f="list" ${lists.length ? '' : 'disabled'}>${lists.length ? lists.map(x => `<option value="${x.id}" ${x.id === selList ? 'selected' : ''}>${esc(x.title)}${x.id === listId ? ' (current)' : ''}</option>`).join('') : '<option>No lists</option>'}</select></label>
        <label class="field"><span>Position</span><select data-f="pos" ${lists.length ? '' : 'disabled'}>${Array.from({ length: count + 1 }, (_, i) => `<option value="${i}" ${i === selPos ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      </div>
      <button class="btn btn-primary" data-f="go" ${lists.length ? '' : 'disabled'}>${buttonLabel}</button>`;
    if (keepVals) [...body.querySelectorAll('[data-extra] input,[data-extra] textarea')].forEach((i, n) => { if (i.type === 'checkbox') i.checked = keepVals[n]; else i.value = keepVals[n]; });
    body.querySelector('[data-f=board]').onchange = e => { selBoard = e.target.value; selList = null; selPos = null; draw(); };
    body.querySelector('[data-f=list]').onchange = e => { selList = e.target.value; selPos = null; draw(); };
    body.querySelector('[data-f=pos]').onchange = e => { selPos = Number(e.target.value); };
    body.querySelector('[data-f=go]').onclick = () => onSubmit(getBoard(selBoard), getList(getBoard(selBoard), selList), selPos, body.querySelector('[data-extra]'));
  };
  draw();
}

function popMoveCard(anchor, board, card) {
  const loc = cardLoc(board, card.id);
  const visIndex = loc.list.cards.filter(c => !c.archived).indexOf(card);
  openPopover(anchor, 'Move card', body => {
    destinationPicker(body, {
      boardId: board.id, listId: loc.list.id, excludeCardId: card.id, currentPos: visIndex, buttonLabel: 'Move',
      onSubmit: (toBoard, toList, pos) => {
        closePopover();
        closeQuickEdit(true);
        commit(() => moveCard(card, board, toBoard, toList, pos));
        if (toBoard !== board && route().cardId === card.id) openCard(toBoard.id, card.id);
      },
    });
  }, { key: 'move-' + card.id });
}

function popCopyCard(anchor, board, card) {
  const loc = cardLoc(board, card.id);
  const hasCl = card.checklists.length, hasLabels = card.labels.length, hasComments = card.activity.some(a => a.type === 'comment');
  openPopover(anchor, 'Copy card', body => {
    destinationPicker(body, {
      boardId: board.id, listId: loc.list.id, currentPos: loc.list.cards.filter(c => !c.archived).indexOf(card) + 1, buttonLabel: 'Create card',
      extraHTML: `<label class="field"><span>Title</span><textarea class="pop-textarea" style="min-height:56px">${esc(card.title)}</textarea></label>
        ${hasCl || hasLabels || hasComments ? '<h4 class="pop-subtitle">Keep…</h4>' : ''}
        ${hasCl ? `<label class="check-row"><input type="checkbox" data-keep="checklists" checked> Checklists (${card.checklists.length})</label>` : ''}
        ${hasLabels ? `<label class="check-row"><input type="checkbox" data-keep="labels" checked> Labels (${card.labels.length})</label>` : ''}
        ${hasComments ? `<label class="check-row"><input type="checkbox" data-keep="comments"> Comments</label>` : ''}`,
      onSubmit: (toBoard, toList, pos, extra) => {
        const keep = k => extra.querySelector(`[data-keep=${k}]`)?.checked ?? false;
        const c = copyCardData(card, { title: extra.querySelector('textarea').value.trim() || card.title, keepChecklists: keep('checklists'), keepLabels: keep('labels'), keepComments: keep('comments') });
        remapLabels(c, board, toBoard);
        logActivity(c, `copied this card from ${card.title} in list ${loc.list.title}`);
        closePopover();
        closeQuickEdit(true);
        commit(() => insertAtVisible(toList, c, pos));
      },
    });
  }, { key: 'copy-' + card.id });
}

// ---------------- list menu
function popListMenu(anchor, board, list) {
  openPopover(anchor, 'List actions', (body, api) => {
    const vis = list.cards.filter(c => !c.archived);
    body.innerHTML = `<ul class="pop-menu">
      <li><button data-m="add">Add card</button></li>
      <li><button data-m="copy">Copy list…</button></li>
      <li><button data-m="move">Move list…</button></li>
      <li class="sep"></li>
      <li><button data-m="sort" ${vis.length < 2 ? 'disabled' : ''}>Sort by…</button></li>
      <li class="sep"></li>
      <li><button data-m="moveall" ${vis.length ? '' : 'disabled'}>Move all cards in this list…</button></li>
      <li><button data-m="archiveall" ${vis.length ? '' : 'disabled'}>Archive all cards in this list…</button></li>
      <li class="sep"></li>
      <li><button data-m="archive">Archive this list</button></li>
      <li><button data-m="delete" class="danger">Delete this list…</button></li>
    </ul>`;
    const on = (m, fn) => { body.querySelector(`[data-m=${m}]`).onclick = fn; };
    on('add', () => { closePopover(); ui.composerListId = list.id; ui.composerDraft = ''; render(); });
    on('copy', () => api.push('Copy list', b => {
      b.innerHTML = `<label class="field"><span>Name</span><textarea class="pop-textarea" style="min-height:56px">${esc(list.title)}</textarea></label><button class="btn btn-primary">Create list</button>`;
      const ta = b.querySelector('textarea'); ta.focus(); ta.select();
      b.querySelector('button').onclick = () => {
        closePopover();
        commit(() => {
          const nl = { id: uid(), title: ta.value.trim() || list.title, archived: false, cards: list.cards.filter(c => !c.archived).map(c => copyCardData(c, { keepComments: true })) };
          board.lists.splice(board.lists.indexOf(list) + 1, 0, nl);
        });
      };
    }));
    on('move', () => api.push('Move list', b => {
      let selBoard = board.id;
      const draw = () => {
        const tb = getBoard(selBoard);
        const lists = tb.lists.filter(l => !l.archived && l !== list);
        const cur = board.lists.filter(l => !l.archived).indexOf(list);
        b.innerHTML = `<label class="field"><span>Board</span><select data-f="board">${state.boards.map(x => `<option value="${x.id}" ${x.id === selBoard ? 'selected' : ''}>${esc(x.title)}${x.id === board.id ? ' (current)' : ''}</option>`).join('')}</select></label>
          <label class="field"><span>Position</span><select data-f="pos">${Array.from({ length: lists.length + 1 }, (_, i) => `<option value="${i}" ${(selBoard === board.id ? i === cur : i === lists.length) ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
          <button class="btn btn-primary">Move</button>`;
        b.querySelector('[data-f=board]').onchange = e => { selBoard = e.target.value; draw(); };
        b.querySelector('button').onclick = () => {
          const pos = Number(b.querySelector('[data-f=pos]').value);
          closePopover();
          commit(() => {
            board.lists.splice(board.lists.indexOf(list), 1);
            const target = getBoard(selBoard);
            for (const c of list.cards) remapLabels(c, board, target);
            const visible = target.lists.filter(l => !l.archived);
            const before = visible[pos];
            target.lists.splice(before ? target.lists.indexOf(before) : target.lists.length, 0, list);
          });
        };
      };
      draw();
    }));
    on('sort', () => api.push('Sort list', b => {
      b.innerHTML = `<ul class="pop-menu"><li><button data-s="new">Date created (newest first)</button></li><li><button data-s="old">Date created (oldest first)</button></li>
        <li><button data-s="name">Card name (alphabetically)</button></li><li><button data-s="due">Due date</button></li></ul>`;
      const sorters = {
        new: (a, b2) => b2.createdAt.localeCompare(a.createdAt),
        old: (a, b2) => a.createdAt.localeCompare(b2.createdAt),
        name: (a, b2) => a.title.localeCompare(b2.title, undefined, { sensitivity: 'base', numeric: true }),
        due: (a, b2) => (a.due || '9999').localeCompare(b2.due || '9999'),
      };
      b.querySelectorAll('[data-s]').forEach(x => x.onclick = () => { closePopover(); commit(() => list.cards.sort(sorters[x.dataset.s])); });
    }));
    on('moveall', () => api.push('Move all cards in list', b => {
      b.innerHTML = `<ul class="pop-menu">${board.lists.filter(l => !l.archived).map(l => `<li><button data-l="${l.id}" ${l === list ? 'disabled' : ''}>${esc(l.title)}${l === list ? ' (current)' : ''}</button></li>`).join('')}</ul>`;
      b.querySelectorAll('[data-l]').forEach(x => x.onclick = () => {
        closePopover();
        commit(() => {
          const t = getList(board, x.dataset.l);
          const moving = list.cards.filter(c => !c.archived);
          list.cards = list.cards.filter(c => c.archived);
          moving.forEach(c => logActivity(c, `moved this card from ${list.title} to ${t.title}`));
          t.cards.push(...moving);
        });
      });
    }));
    on('archiveall', () => api.push('Archive all cards?', b => {
      b.innerHTML = `<p class="pop-text">This will remove all the cards in this list from the board. To view archived cards and bring them back, open the board menu → Archived items.</p><button class="btn btn-danger btn-block">Archive all</button>`;
      b.querySelector('button').onclick = () => {
        closePopover();
        const ids = list.cards.filter(c => !c.archived).map(c => c.id);
        commit(() => list.cards.forEach(c => { c.archived = true; }));
        toast(`${ids.length} card${ids.length === 1 ? '' : 's'} archived`, () => commit(() => list.cards.forEach(c => { if (ids.includes(c.id)) c.archived = false; })));
      };
    }));
    on('archive', () => {
      closePopover();
      commit(() => { list.archived = true; });
      toast(`List “${list.title}” archived`, () => commit(() => { list.archived = false; }));
    });
    on('delete', () => api.push('Delete list?', b => {
      b.innerHTML = `<p class="pop-text">All ${list.cards.length} card(s) in “${esc(list.title)}” will be deleted. You can undo this with ⌘Z.</p><button class="btn btn-danger btn-block">Delete list</button>`;
      b.querySelector('button').onclick = () => { closePopover(); commit(() => { board.lists = board.lists.filter(l => l !== list); }); };
    }));
  }, { key: 'list-' + list.id });
}

// ---------------- board filter & menu
function popFilter(anchor, board) {
  openPopover(anchor, 'Filter', (body, api) => {
    const f = ui.filter;
    const chk = (group, val, label, extra = '') => `<label class="check-row"><input type="checkbox" data-g="${group}" value="${val}" ${f[group].includes(val) ? 'checked' : ''}> ${extra}${label}</label>`;
    body.innerHTML = `<h4 class="pop-subtitle">Keyword</h4>
      <input class="pop-input" data-f="text" placeholder="Enter a keyword…" value="${esc(f.text)}">
      <p class="md-hint" style="margin:4px 0 0">Search cards, labels and more.</p>
      <h4 class="pop-subtitle">Card status</h4>
      <label class="check-row"><input type="checkbox" data-f="starred" ${f.starred ? 'checked' : ''}> ${icon('star', 14)} Starred cards</label>
      <h4 class="pop-subtitle">Due date</h4>
      ${chk('due', 'none', 'No dates', icon('clock', 14) + ' ')}
      ${chk('due', 'overdue', 'Overdue', '<span class="due-tag overdue" style="width:14px;height:14px;display:inline-block"></span> ')}
      ${chk('due', 'soon', 'Due in the next day', '<span class="due-tag soon" style="width:14px;height:14px;display:inline-block"></span> ')}
      ${chk('due', 'complete', 'Marked as complete', '<span class="due-tag complete" style="width:14px;height:14px;display:inline-block"></span> ')}
      <h4 class="pop-subtitle">Labels</h4>
      ${chk('labels', '__none', 'No labels', icon('tag', 14) + ' ')}
      ${board.labels.map(l => `<label class="check-row label-pick"><input type="checkbox" data-g="labels" value="${l.id}" ${f.labels.includes(l.id) ? 'checked' : ''}><span class="label-bar" style="height:24px;line-height:24px;background:${l.color};color:${textOn(l.color)}">${esc(l.name)}</span></label>`).join('')}`;
    const t = body.querySelector('[data-f=text]');
    t.oninput = () => { f.text = t.value; render(); };
    t.focus();
    body.querySelector('[data-f=starred]').onchange = e => { f.starred = e.target.checked; render(); };
    body.querySelectorAll('[data-g]').forEach(cb => cb.onchange = () => {
      const g = cb.dataset.g;
      f[g] = cb.checked ? [...f[g], cb.value] : f[g].filter(x => x !== cb.value);
      render();
    });
  }, { key: 'filter', width: 320 });
}

function popBoardMenu(anchor, board, { context = false } = {}) {
  openPopover(anchor, context ? board.title : 'Menu', (body, api) => {
    // Right-clicking a board on the home page shows a shorter menu (contextmenu.js).
    if (context) body.innerHTML = `<ul class="pop-menu">
      <li><button data-m="open">${icon('board')} Open board</button></li>
      <li><button data-m="star">${icon('star', 16, board.starred ? 'filled' : '')} ${board.starred ? 'Unstar board' : 'Star board'}</button></li>
      <li class="sep"></li>
      <li><button data-m="rename">${icon('pencil')} Rename…</button></li>
      <li><button data-m="bg"><span class="pop-board-thumb" style="width:20px;height:20px;background:${esc(board.bg)}"></span> Change background…</button></li>
      <li><button data-m="copy">${icon('copy')} Copy board…</button></li>
      <li><button data-m="export">${icon('move')} Export…</button></li>
      <li class="sep"></li>
      <li><button data-m="delete" class="danger">${icon('trash')} Delete board…</button></li>
    </ul>`;
    else body.innerHTML = `<ul class="pop-menu">
      <li><button data-m="about">${icon('info')} About this board</button></li>
      <li><button data-m="bg"><span class="pop-board-thumb" style="width:20px;height:20px;background:${esc(board.bg)}"></span> Change background</button></li>
      <li><button data-m="labels">${icon('tag')} Labels</button></li>
      <li><button data-m="archived">${icon('archive')} Archived items</button></li>
      <li><button data-m="inbox">${icon('inbox')} Sync & inbox…</button></li>
      <li class="sep"></li>
      <li><button data-m="copy">${icon('copy')} Copy board</button></li>
      <li><button data-m="export">${icon('move')} Export…</button></li>
      <li><button data-m="star">${icon('star', 16, board.starred ? 'filled' : '')} ${board.starred ? 'Unstar board' : 'Star board'}</button></li>
      <li class="sep"></li>
      <li><button data-m="delete" class="danger">${icon('trash')} Delete board…</button></li>
    </ul>`;
    const on = (m, fn) => { const el = body.querySelector(`[data-m=${m}]`); if (el) el.onclick = fn; };
    on('open', () => { closePopover(); go(`#/b/${board.id}`); });
    on('rename', () => api.push('Rename board', b => {
      b.innerHTML = `<label class="field"><span>Title</span><input class="pop-input" maxlength="512" value="${esc(board.title)}"></label>
        <div class="row"><button class="btn btn-primary">Save</button></div>`;
      const inp = b.querySelector('input'); inp.focus(); inp.select();
      const saveTitle = () => { const v = inp.value.trim(); if (v && v !== board.title) commit(() => { board.title = v; }); closePopover(); };
      b.querySelector('button').onclick = saveTitle;
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); saveTitle(); } };
    }));
    on('about', () => api.push('About this board', b => {
      const counts = board.lists.reduce((a, l) => { if (!l.archived) { a.lists++; a.cards += l.cards.filter(c => !c.archived).length; } return a; }, { lists: 0, cards: 0 });
      b.innerHTML = `<h4 class="pop-subtitle">Description</h4>
        <textarea class="pop-textarea" placeholder="Add a description to let people know what this board is used for…" style="min-height:110px">${esc(board.description)}</textarea>
        <div class="row"><button class="btn btn-primary" data-f="save">Save</button></div>
        <p class="md-hint" style="margin-top:12px">${counts.lists} lists · ${counts.cards} cards · created ${fmtDate(board.createdAt)}</p>`;
      b.querySelector('[data-f=save]').onclick = () => { commit(() => { board.description = b.querySelector('textarea').value; }); api.back(); };
    }));
    on('bg', () => api.push('Change background', b => {
      const draw = () => { b.innerHTML = bgPickerHTML(board.bg); b.querySelectorAll('[data-bg]').forEach(s => s.onclick = () => { commit(() => { board.bg = s.dataset.bg; }); draw(); }); };
      draw();
    }));
    on('labels', () => api.push('Labels', function draw(b) {
      b.innerHTML = `<ul class="label-list">${board.labels.map(l => `<li><span class="label-pick"><span class="label-bar" style="background:${l.color};color:${textOn(l.color)}">${esc(l.name)}</span></span>
        <button class="icon-btn" data-edit="${l.id}" title="Edit">${icon('pencil', 14)}</button></li>`).join('')}</ul>
        <button class="btn btn-block" data-f="new">Create a new label</button>`;
      b.querySelectorAll('[data-edit]').forEach(x => x.onclick = () => api.push('Edit label', labelEditor(board, board.labels.find(l => l.id === x.dataset.edit))));
      b.querySelector('[data-f=new]').onclick = () => api.push('Create label', labelEditor(board, null));
    }));
    on('archived', () => api.push('Archived items', archivedView(board)));
    on('inbox', () => api.push(SYNC_TITLE, inboxSettingsView));
    on('copy', () => api.push('Copy board', b => {
      b.innerHTML = `<label class="field"><span>Title</span><input class="pop-input" value="${esc(board.title)} (copy)"></label>
        <label class="check-row"><input type="checkbox" checked> Keep cards</label>
        <div class="row"><button class="btn btn-primary">Create</button></div>`;
      const inp = b.querySelector('.pop-input'); inp.focus(); inp.select();
      b.querySelector('.btn-primary').onclick = () => {
        const keep = b.querySelector('[type=checkbox]').checked;
        const nb = newBoard(inp.value.trim() || board.title, board.bg);
        const map = {};
        nb.labels = board.labels.map(l => { const id = uid(); map[l.id] = id; return { ...l, id }; });
        nb.description = board.description;
        nb.lists = board.lists.filter(l => !l.archived).map(l => ({
          id: uid(), title: l.title, archived: false,
          cards: keep ? l.cards.filter(c => !c.archived).map(c => { const cc = copyCardData(c, { keepComments: true }); cc.labels = cc.labels.map(id => map[id]).filter(Boolean); return cc; }) : [],
        }));
        state.boards.push(nb);
        closePopover(); save(); go(`#/b/${nb.id}`);
      };
    }));
    on('export', () => api.push('Export board', b => {
      b.innerHTML = `<p class="pop-text">Save “${esc(board.title)}” as a file.</p>
        <ul class="pop-menu">
          <li><button data-x="json">Boards file (.json)<small class="pop-sub">Everything, including archived items. Import it on any Mac.</small></button></li>
          <li><button data-x="csv">Spreadsheet (.csv)<small class="pop-sub">One row per card, for Numbers or Excel.</small></button></li>
          <li><button data-x="md">Markdown (.md)<small class="pop-sub">Lists, cards and checklists as readable notes.</small></button></li>
        </ul>`;
      b.querySelectorAll('[data-x]').forEach(btn => { btn.onclick = () => { closePopover(); exportBoard(board, btn.dataset.x); }; });
    }));
    on('star', () => { commit(() => { board.starred = !board.starred; }); api.refresh(); });
    on('delete', () => api.push('Delete board?', b => {
      b.innerHTML = `<p class="pop-text">All lists, cards and actions on “${esc(board.title)}” will be deleted. You can undo this with ⌘Z.</p><button class="btn btn-danger btn-block">Delete</button>`;
      b.querySelector('button').onclick = () => { closePopover(); state.boards = state.boards.filter(x => x !== board); save(); go('#/'); };
    }));
  }, { key: 'board-menu', width: 340 });
}

function archivedView(board) {
  let tab = 'cards', q = '';
  return function draw(body) {
    const cards = [];
    for (const l of board.lists) for (const c of l.cards) if (c.archived) cards.push({ l, c });
    const lists = board.lists.filter(l => l.archived);
    const fc = cards.filter(({ c }) => c.title.toLowerCase().includes(q.toLowerCase()));
    const fl = lists.filter(l => l.title.toLowerCase().includes(q.toLowerCase()));
    body.innerHTML = `<div class="arch-tabs"><input class="pop-input" placeholder="Search archive…" value="${esc(q)}" style="flex:1"><button class="btn" data-tab>${tab === 'cards' ? 'Switch to lists' : 'Switch to cards'}</button></div>
      ${tab === 'cards'
        ? (fc.length ? fc.map(({ l, c }) => `<div class="arch-item">${cardHTML(board, c).replace('class="card ', 'class="card archived-preview ').replace(/draggable="true"/, '').replace(/data-action="[^"]*"/g, '')}
            <div class="arch-actions">in ${esc(l.title)} — <button data-restore-card="${c.id}">Send to board</button> • <button data-delete-card="${c.id}">Delete</button> • <button data-open-card="${c.id}">Open</button></div></div>`).join('') : '<p class="empty-note">No archived cards</p>')
        : (fl.length ? fl.map(l => `<div class="arch-list-row"><span>${esc(l.title)}</span><span class="row" style="margin:0"><button class="btn" data-restore-list="${l.id}">${icon('restore', 14)} Restore</button><button class="btn" data-delete-list="${l.id}">${icon('trash', 14)}</button></span></div>`).join('') : '<p class="empty-note">No archived lists</p>')}`;
    const input = body.querySelector('.pop-input');
    input.oninput = () => { q = input.value; draw(body); const i2 = body.querySelector('.pop-input'); i2.focus(); i2.setSelectionRange(q.length, q.length); };
    body.querySelector('[data-tab]').onclick = () => { tab = tab === 'cards' ? 'lists' : 'cards'; draw(body); };
    body.querySelectorAll('[data-restore-card]').forEach(b => b.onclick = () => { commit(() => { const c = cardLoc(board, b.dataset.restoreCard).card; c.archived = false; logActivity(c, 'sent this card to the board'); }); draw(body); });
    body.querySelectorAll('[data-delete-card]').forEach(b => b.onclick = () => { const loc = cardLoc(board, b.dataset.deleteCard); commit(() => loc.list.cards.splice(loc.index, 1)); draw(body); });
    body.querySelectorAll('[data-open-card]').forEach(b => b.onclick = () => { closePopover(); openCard(board.id, b.dataset.openCard); });
    body.querySelectorAll('[data-restore-list]').forEach(b => b.onclick = () => { commit(() => { getList(board, b.dataset.restoreList).archived = false; }); draw(body); });
    body.querySelectorAll('[data-delete-list]').forEach(b => b.onclick = () => { commit(() => { board.lists = board.lists.filter(l => l.id !== b.dataset.deleteList); }); draw(body); });
  };
}

// ---------------- search
let searchSel = 0;
function runSearch() {
  const input = $('#global-search');
  const q = input.value.trim().toLowerCase();
  if (!q) { if (pop?.key === 'search') closePopover(); return; }
  const boards = state.boards.filter(b => b.title.toLowerCase().includes(q)).slice(0, 5);
  const cards = [];
  for (const b of state.boards) for (const l of b.lists) for (const c of l.cards) {
    if (cards.length >= 12) break;
    if (c.title.toLowerCase().includes(q) || c.description.toLowerCase().includes(q) || c.checklists.some(cl => cl.items.some(i => i.text.toLowerCase().includes(q))))
      cards.push({ b, l, c });
  }
  const hl = s => { const e = esc(s); const i = s.toLowerCase().indexOf(q); return i < 0 ? e : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>' + esc(s.slice(i + q.length)); };
  const hits = [...boards.map(b => ({ hash: `#/b/${b.id}` })), ...cards.map(({ b, c }) => ({ hash: `#/b/${b.id}/c/${c.id}` }))];
  searchSel = Math.min(searchSel, Math.max(0, hits.length - 1));
  const render = body => {
    let i = 0;
    body.innerHTML = (!hits.length ? '<p class="empty-note">No results found.</p>' : '') +
      (boards.length ? `<div class="search-group">Boards</div>${boards.map(b => `<button class="search-hit ${i === searchSel ? 'active' : ''}" data-i="${i++}">${hl(b.title)}</button>`).join('')}` : '') +
      (cards.length ? `<div class="search-group">Cards</div>${cards.map(({ b, l, c }) => `<button class="search-hit ${i === searchSel ? 'active' : ''}" data-i="${i++}">${hl(c.title)}${c.archived || l.archived ? ' <small style="display:inline">(archived)</small>' : ''}<small>${esc(b.title)} · ${esc(l.title)}</small></button>`).join('')}` : '');
    body.querySelectorAll('[data-i]').forEach(btn => btn.onmousedown = e => { e.preventDefault(); pickSearch(hits[btn.dataset.i]); });
  };
  if (pop?.key === 'search') { pop.stack[0].fn = render; pop.api.refresh(); }
  else openPopover($('#tb-search'), 'Search', render, { key: 'search', width: 360 });
  pop.hits = hits;
}
function pickSearch(hit) {
  if (!hit) return;
  const input = $('#global-search');
  input.value = ''; input.blur();
  closePopover();
  go(hit.hash);
}

// ---------------------------------------------------------------- inline editing
function inlineEdit(el, { value, multiline = false, className = '', onCommit }) {
  const input = document.createElement(multiline ? 'textarea' : 'input');
  input.className = className;
  input.value = value;
  input.spellcheck = false;
  const dragHost = el.closest('[draggable="true"]');
  if (dragHost) dragHost.setAttribute('draggable', 'false');
  if (!multiline) input.style.width = Math.max(120, el.offsetWidth + 24) + 'px';
  el.replaceWith(input);
  if (multiline) { input.rows = 1; autosize(input); input.oninput = () => autosize(input); }
  else input.oninput = () => { input.style.width = Math.max(120, input.scrollWidth + 4) + 'px'; };
  input.focus();
  input.select();
  pendingRender = false;
  let done = false;
  const finish = ok => {
    if (done) return;
    done = true;
    const v = input.value.trim();
    if (ok && v && v !== value) { onCommit(v); save(); }
    renderSoon();
  };
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true));
}

// ---------------------------------------------------------------- quick edit
let qe = null;
function openQuickEdit(cardEl, board, card) {
  closeQuickEdit(false);
  const r = cardEl.getBoundingClientRect();
  const ov = document.createElement('div');
  ov.className = 'qe-overlay';
  const spaceRight = innerWidth - r.right > 200;
  ov.innerHTML = `<div class="qe-card" style="left:${r.left}px;top:${r.top}px;width:${r.width}px">
      <textarea>${esc(card.title)}</textarea>
      <button class="btn btn-primary" data-qe="save" style="margin-top:8px">Save</button>
    </div>
    <div class="qe-actions" style="${spaceRight ? `left:${r.right + 8}px` : `right:${innerWidth - r.left + 8}px;align-items:flex-end`};top:${r.top}px">
      <button data-qe="open">${icon('card')} Open card</button>
      <button data-qe="labels">${icon('tag')} Edit labels</button>
      <button data-qe="dates">${icon('clock')} Edit dates</button>
      <button data-qe="cover">${icon('cover')} Change cover</button>
      <button data-qe="star">${icon('star', 16, card.starred ? 'filled' : '')} ${card.starred ? 'Unstar' : 'Star'}</button>
      <button data-qe="move">${icon('move')} Move</button>
      <button data-qe="copy">${icon('copy')} Copy card</button>
      <button data-qe="archive">${icon('archive')} Archive</button>
    </div>`;
  document.body.appendChild(ov);
  const ta = ov.querySelector('textarea');
  autosize(ta); ta.focus(); ta.select();
  ta.oninput = () => autosize(ta);
  ta.onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); closeQuickEdit(true); }
    if (e.key === 'Escape') { e.stopPropagation(); closeQuickEdit(false); }
  };
  qe = { ov, card, board };
  ov.addEventListener('mousedown', e => { if (e.target === ov) { closePopover(); closeQuickEdit(true); } });
  ov.querySelectorAll('[data-qe]').forEach(b => b.onclick = () => {
    const a = b.dataset.qe;
    if (a === 'save') return closeQuickEdit(true);
    if (a === 'open') { closeQuickEdit(true); return openCard(board.id, card.id); }
    if (a === 'labels') return popLabels(b, board, card);
    if (a === 'dates') return popDates(b, card);
    if (a === 'cover') return popCover(b, card);
    if (a === 'move') return popMoveCard(b, board, card);
    if (a === 'copy') return popCopyCard(b, board, card);
    if (a === 'star') { commit(() => { card.starred = !card.starred; }); b.innerHTML = `${icon('star', 16, card.starred ? 'filled' : '')} ${card.starred ? 'Unstar' : 'Star'}`; return; }
    if (a === 'archive') { closeQuickEdit(true); archiveCard(card); }
  });
}
function closeQuickEdit(saveTitle) {
  if (!qe) return;
  const { ov, card } = qe;
  const v = ov.querySelector('textarea').value.trim();
  qe = null;
  ov.remove();
  if (saveTitle && v && v !== card.title) commit(() => { card.title = v; });
}

function archiveCard(card) {
  commit(() => { card.archived = true; logActivity(card, 'archived this card'); });
  toast('Card archived', () => commit(() => { card.archived = false; logActivity(card, 'sent this card to the board'); }));
}

// ---------------------------------------------------------------- actions
function addCardFromComposer(listId) {
  const r = route();
  const board = getBoard(r.boardId);
  const list = getList(board, listId);
  const title = ui.composerDraft.trim();
  if (!title || !list) return;
  ui.composerDraft = '';
  commit(() => {
    const c = newCard(title);
    logActivity(c, `added this card to ${list.title}`);
    list.cards.push(c);
  });
  const lc = $(`.list-cards[data-list-id="${listId}"]`);
  if (lc) lc.scrollTop = lc.scrollHeight;
}
function addListFromForm() {
  const board = getBoard(route().boardId);
  const title = ui.addListDraft.trim();
  if (!title) return;
  ui.addListDraft = '';
  commit(() => board.lists.push({ id: uid(), title, archived: false, cards: [] }));
  const canvas = $('#board-canvas');
  if (canvas) canvas.scrollLeft = canvas.scrollWidth;
}
function currentBoard() { const r = route(); return r.view === 'board' ? getBoard(r.boardId) : null; }

const actions = {
  // top bar
  'menu-recent': t => {
    openPopover(t, 'Recent boards', (body, api) => {
      const rec = state.boards.filter(b => b.lastViewed).sort((a, b) => b.lastViewed.localeCompare(a.lastViewed)).slice(0, 8);
      body.innerHTML = rec.length ? boardRowsHTML(rec) : '<p class="empty-note">You haven’t viewed any boards yet.</p>';
      wireBoardRows(body, api);
    }, { key: 'recent' });
  },
  'menu-starred': t => {
    openPopover(t, 'Starred boards', (body, api) => {
      const st = state.boards.filter(b => b.starred);
      body.innerHTML = st.length ? boardRowsHTML(st) : '<p class="empty-note">Star important boards to access them quickly and easily.</p>';
      wireBoardRows(body, api);
    }, { key: 'starred' });
  },
  'create-board': t => popCreateBoard(t),
  'inbox-settings': t => openPopover(t, SYNC_TITLE, inboxSettingsView, { key: 'inbox', width: 380 }),
  'home-tab': t => { ui.homeTab = t.dataset.tab; render(); },
  'open-card-global': t => openCard(t.dataset.boardId, t.dataset.cardId),

  // boards
  'toggle-star-board': (t, e) => { e.preventDefault(); const b = getBoard(t.dataset.boardId); commit(() => { b.starred = !b.starred; }); },
  'rename-board': t => {
    const b = currentBoard();
    inlineEdit(t, { value: b.title, className: 'board-title-input', onCommit: v => { b.title = v; } });
  },
  'board-filter': t => popFilter(t, currentBoard()),
  'clear-filter': () => { ui.filter = { text: '', labels: [], due: [], starred: false }; closePopover(); render(); },
  'board-menu': t => popBoardMenu(t, currentBoard()),

  // lists
  'add-list-open': () => { ui.addingList = true; ui.addListDraft = ''; ui.composerListId = null; render(); },
  'add-list-close': () => { ui.addingList = false; render(); },
  'add-list-submit': () => addListFromForm(),
  'rename-list': t => {
    const b = currentBoard();
    const l = getList(b, t.dataset.listId);
    inlineEdit(t, { value: l.title, multiline: true, className: 'list-title-input', onCommit: v => { l.title = v; } });
  },
  'list-menu': t => popListMenu(t, currentBoard(), getList(currentBoard(), t.dataset.listId)),

  // cards on the board
  'composer-open': t => { ui.composerListId = t.dataset.listId; ui.composerDraft = ''; ui.addingList = false; render(); },
  'composer-close': () => { ui.composerListId = null; render(); },
  'composer-add': t => addCardFromComposer(t.dataset.listId),
  'open-card': t => { openCard(route().boardId, t.dataset.cardId); },
  'quick-edit': (t, e) => {
    e.stopPropagation();
    const b = currentBoard();
    openQuickEdit(t.closest('.card'), b, cardLoc(b, t.dataset.cardId).card);
  },
  'toggle-label-text': (t, e) => { e.stopPropagation(); commit(() => { state.prefs.labelsExpanded = !state.prefs.labelsExpanded; }); },
  'toggle-due-complete': (t, e) => {
    e.stopPropagation();
    const found = findCardAnywhere(t.dataset.cardId);
    if (!found) return;
    const c = found.card;
    commit(() => { c.dueComplete = !c.dueComplete; logActivity(c, c.dueComplete ? 'marked the due date complete' : 'marked the due date incomplete'); });
  },

  // modal
  'close-modal': () => closeModal(),
  'close-modal-bg': (t, e) => { if (e.target === t && overlayMouseDown) closeModal(); },
  'edit-desc': (t, e) => {
    if (e.target.closest('a')) return;
    const ctx = modalCtx();
    ui.descDraft = ctx.card.description;
    render();
  },
  'save-desc': () => {
    const ctx = modalCtx();
    const v = $('.desc-editor').value;
    ui.descDraft = null;
    commit(() => { ctx.card.description = v; });
  },
  'cancel-desc': () => { ui.descDraft = null; render(); },
  'card-labels': t => { const c = modalCtx(); popLabels(t, c.board, c.card); },
  'card-checklist': t => { const c = modalCtx(); popChecklist(t, c.board, c.card); },
  'card-dates': t => { const c = modalCtx(); popDates(t, c.card); },
  'card-cover': t => { const c = modalCtx(); popCover(t, c.card); },
  'card-star': () => { const c = modalCtx(); commit(() => { c.card.starred = !c.card.starred; }); },
  'card-move': t => { const c = modalCtx(); popMoveCard(t, c.board, c.card); },
  'card-copy': t => { const c = modalCtx(); popCopyCard(t, c.board, c.card); },
  'card-archive': () => { const c = modalCtx(); archiveCard(c.card); },
  'card-restore': () => { const c = modalCtx(); commit(() => { c.card.archived = false; logActivity(c.card, 'sent this card to the board'); }); },
  'card-delete': t => {
    const c = modalCtx();
    confirmPop(t, 'Delete card?', 'The card and its activity will be deleted. You can undo this with ⌘Z.', 'Delete', () => {
      closeModal();
      commit(() => { const loc = cardLoc(c.board, c.card.id); loc.list.cards.splice(loc.index, 1); });
    });
  },

  // checklists
  'rename-checklist': t => {
    const c = modalCtx();
    const cl = c.card.checklists.find(x => x.id === t.dataset.checklistId);
    inlineEdit(t, { value: cl.title, className: 'cl-title-input', onCommit: v => { cl.title = v; } });
  },
  'toggle-hide-checked': t => { const c = modalCtx(); const cl = c.card.checklists.find(x => x.id === t.dataset.checklistId); commit(() => { cl.hideChecked = !cl.hideChecked; }); },
  'delete-checklist': t => {
    const c = modalCtx();
    const cl = c.card.checklists.find(x => x.id === t.dataset.checklistId);
    confirmPop(t, `Delete ${cl.title}?`, 'Deleting a checklist is permanent and there is no way to get it back.', 'Delete checklist', () => {
      commit(() => { c.card.checklists = c.card.checklists.filter(x => x !== cl); logActivity(c.card, `removed ${cl.title} from this card`); });
    });
  },
  'toggle-item': t => {
    const c = modalCtx();
    const cl = c.card.checklists.find(x => x.id === t.dataset.checklistId);
    const it = cl.items.find(x => x.id === t.dataset.itemId);
    commit(() => { it.done = !it.done; if (it.done) logActivity(c.card, `completed ${it.text} on this card`); });
  },
  'edit-item': (t, e) => { if (e.target.closest('a')) return; ui.editingItemId = t.dataset.itemId; ui.addItemChecklistId = null; render(); },
  'cancel-item': () => { ui.editingItemId = null; render(); },
  'save-item': t => {
    const c = modalCtx();
    const cl = c.card.checklists.find(x => x.id === t.dataset.checklistId);
    const it = cl.items.find(x => x.id === t.dataset.itemId);
    const v = $(`.cl-edit textarea`).value.trim();
    ui.editingItemId = null;
    if (v) commit(() => { it.text = v; }); else render();
  },
  'delete-item': t => {
    const c = modalCtx();
    const cl = c.card.checklists.find(x => x.id === t.dataset.checklistId);
    commit(() => { cl.items = cl.items.filter(x => x.id !== t.dataset.itemId); });
  },
  'add-item-open': t => { ui.addItemChecklistId = t.dataset.checklistId; ui.addItemDraft = ''; ui.editingItemId = null; render(); },
  'add-item-cancel': () => { ui.addItemChecklistId = null; render(); },
  'add-item-submit': t => addChecklistItem(t.dataset.checklistId),

  // comments
  'toggle-details': () => { ui.showDetails = !ui.showDetails; render(); },
  'add-comment': () => {
    const c = modalCtx();
    const text = ui.commentDraft.trim();
    if (!text) return;
    ui.commentDraft = '';
    commit(() => c.card.activity.unshift({ id: uid(), type: 'comment', text, at: now() }));
  },
  'edit-comment': t => { ui.editingCommentId = t.dataset.commentId; render(); },
  'cancel-comment-edit': () => { ui.editingCommentId = null; render(); },
  'save-comment-edit': t => {
    const c = modalCtx();
    const a = c.card.activity.find(x => x.id === t.dataset.commentId);
    const v = $('.comment-editor').value.trim();
    ui.editingCommentId = null;
    if (v) commit(() => { a.text = v; a.edited = true; }); else render();
  },
  'delete-comment': t => {
    const c = modalCtx();
    confirmPop(t, 'Delete comment?', 'The comment will be deleted. You can undo this with ⌘Z.', 'Delete comment', () => {
      commit(() => { c.card.activity = c.card.activity.filter(x => x.id !== t.dataset.commentId); });
    });
  },
};

function addChecklistItem(checklistId) {
  const c = modalCtx();
  const cl = c.card.checklists.find(x => x.id === checklistId);
  const lines = ui.addItemDraft.split('\n').map(s => s.trim()).filter(Boolean);
  if (!lines.length) return;
  ui.addItemDraft = '';
  commit(() => lines.forEach(text => cl.items.push({ id: uid(), text, done: false })));
}

// ---------------------------------------------------------------- global events
document.addEventListener('click', e => {
  const t = e.target.closest('[data-action]');
  if (!t || (pop && pop.el.contains(t))) return;
  const fn = actions[t.dataset.action];
  if (fn) fn(t, e);
});

document.addEventListener('mousedown', e => {
  // close popover on outside click
  if (pop && !pop.el.contains(e.target) && !pop.anchor.contains(e.target)) {
    if (!(pop.key === 'search' && e.target.closest('#tb-search'))) closePopover();
  }
  // close composers on outside click (adding the card if text was typed)
  if (ui.composerListId && !e.target.closest('.card-composer')) {
    const board = currentBoard();
    const list = board && getList(board, ui.composerListId);
    const title = ui.composerDraft.trim();
    if (title && list) { const c = newCard(title); logActivity(c, `added this card to ${list.title}`); list.cards.push(c); save(); }
    ui.composerListId = null; ui.composerDraft = '';
    renderSoon();
  }
  if (ui.addingList && !e.target.closest('.add-list-wrapper')) {
    const board = currentBoard();
    const title = ui.addListDraft.trim();
    if (title && board) { board.lists.push({ id: uid(), title, archived: false, cards: [] }); save(); }
    ui.addingList = false; ui.addListDraft = '';
    renderSoon();
  }
  // drag-to-scroll on empty board background
  const canvas = e.target.closest?.('#board-canvas');
  if (canvas && e.button === 0 && (e.target === canvas || e.target.classList.contains('list-wrapper'))) {
    const startX = e.clientX, startLeft = canvas.scrollLeft;
    canvas.classList.add('panning');
    const move = ev => { canvas.scrollLeft = startLeft - (ev.clientX - startX); };
    const up = () => { canvas.classList.remove('panning'); document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
    e.preventDefault();
  }
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.classList.contains('composer-input')) { ui.composerDraft = t.value; autosize(t); }
  else if (t.classList.contains('add-list-input')) ui.addListDraft = t.value;
  else if (t.classList.contains('comment-input')) {
    ui.commentDraft = t.value; autosize(t);
    $('.comment-actions')?.classList.toggle('hidden', !t.value.trim());
  }
  else if (t.classList.contains('desc-editor')) ui.descDraft = t.value;
  else if (t.classList.contains('cl-add-input')) { ui.addItemDraft = t.value; autosize(t); }
  else if (t.matches('.cl-edit textarea')) autosize(t);
  else if (t.id === 'global-search') { searchSel = 0; runSearch(); }
});

document.addEventListener('focusin', e => { if (e.target.id === 'global-search' && e.target.value.trim()) runSearch(); });

// card title in modal: commit on blur
document.addEventListener('focusout', e => {
  const t = e.target;
  if (t.classList?.contains('cm-title')) {
    const ctx = modalCtx();
    const v = t.value.replace(/\s+/g, ' ').trim();
    if (ctx && v && v !== ctx.card.title) commit(() => { ctx.card.title = v; });
    else if (ctx && !v) t.value = ctx.card.title;
  }
  if (t.id === 'global-search') setTimeout(() => { if (pop?.key === 'search' && document.activeElement?.id !== 'global-search') closePopover(); }, 150);
});

document.addEventListener('keydown', e => {
  const t = e.target;
  const typing = t.matches?.('input, textarea, select, [contenteditable]');
  if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === 'z' || e.key === 'Z' || e.key === 'y') && !typing) {
    if (undoRedo(e.key === 'y' || e.shiftKey ? 'redo' : 'undo')) { e.preventDefault(); return; }
  }

  if (t.classList?.contains('composer-input')) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addCardFromComposer(t.dataset.listId); }
    if (e.key === 'Escape') { ui.composerListId = null; render(); }
    return;
  }
  if (t.classList?.contains('add-list-input')) {
    if (e.key === 'Enter') { e.preventDefault(); addListFromForm(); }
    if (e.key === 'Escape') { ui.addingList = false; render(); }
    return;
  }
  if (t.classList?.contains('cm-title')) {
    if (e.key === 'Enter') { e.preventDefault(); t.blur(); }
    if (e.key === 'Escape') { t.value = modalCtx()?.card.title || t.value; t.blur(); e.stopPropagation(); }
    return;
  }
  if (t.classList?.contains('cl-add-input')) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addChecklistItem(t.dataset.checklistId); }
    if (e.key === 'Escape') { ui.addItemChecklistId = null; render(); }
    return;
  }
  if (t.matches?.('.cl-edit textarea')) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('[data-action="save-item"]')?.click(); }
    if (e.key === 'Escape') { ui.editingItemId = null; render(); }
    return;
  }
  if (t.classList?.contains('desc-editor')) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); actions['save-desc'](); }
    if (e.key === 'Escape') { e.preventDefault(); actions['save-desc'](); }
    return;
  }
  if (t.classList?.contains('comment-input')) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); actions['add-comment'](); }
    if (e.key === 'Escape') { t.blur(); }
    return;
  }
  if (t.id === 'global-search') {
    const hits = pop?.hits || [];
    if (e.key === 'ArrowDown') { e.preventDefault(); searchSel = Math.min(searchSel + 1, hits.length - 1); runSearch(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); searchSel = Math.max(searchSel - 1, 0); runSearch(); }
    if (e.key === 'Enter') { e.preventDefault(); pickSearch(hits[searchSel]); }
    if (e.key === 'Escape') { t.value = ''; t.blur(); closePopover(); }
    return;
  }

  if (e.key === 'Escape') {
    if (pop) { closePopover(); return; }
    if (qe) { closeQuickEdit(false); return; }
    if (ui.descDraft !== null || ui.editingCommentId || ui.addItemChecklistId) { ui.descDraft = null; ui.editingCommentId = null; ui.addItemChecklistId = null; render(); return; }
    if (route().cardId) { closeModal(); return; }
    if (ui.composerListId || ui.addingList) { ui.composerListId = null; ui.addingList = false; render(); return; }
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '/') { e.preventDefault(); $('#global-search').focus(); }
  if (e.key === 'n' && currentBoard() && !route().cardId) {
    const first = currentBoard().lists.find(l => !l.archived);
    if (first) { e.preventDefault(); ui.composerListId = first.id; ui.composerDraft = ''; render(); }
  }
});

// ---------------------------------------------------------------- drag & drop
let drag = null;
document.addEventListener('dragstart', e => {
  mouseIsDown = false;
  const t = e.target;
  if (!(t instanceof Element)) return;
  closePopover();
  if (t.classList.contains('card') && t.closest('.list-cards')) {
    ui.composerListId = null;
    const ph = document.createElement('div');
    ph.className = 'card-placeholder';
    ph.style.height = t.offsetHeight + 'px';
    drag = { type: 'card', id: t.dataset.cardId, el: t, ph };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', t.dataset.cardId);
    requestAnimationFrame(() => { if (drag?.el === t) { t.after(ph); t.classList.add('is-dragging'); } });
  } else if (t.classList.contains('list-header')) {
    const wrap = t.closest('.list-wrapper');
    const r = wrap.getBoundingClientRect();
    const ph = document.createElement('div');
    ph.className = 'list-placeholder';
    ph.style.height = wrap.querySelector('.list').offsetHeight + 'px';
    drag = { type: 'list', id: wrap.dataset.listId, el: wrap, ph };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', wrap.dataset.listId);
    e.dataTransfer.setDragImage(wrap.querySelector('.list'), e.clientX - r.left, e.clientY - r.top);
    requestAnimationFrame(() => { if (drag?.el === wrap) { wrap.after(ph); wrap.classList.add('is-dragging'); } });
  }
});

document.addEventListener('dragover', e => {
  if (!drag) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const canvas = $('#board-canvas');
  if (canvas) {
    const r = canvas.getBoundingClientRect();
    if (e.clientX > r.right - 80) canvas.scrollLeft += 18;
    else if (e.clientX < r.left + 80) canvas.scrollLeft -= 18;
  }
  if (drag.type === 'card') {
    let listEl = e.target.closest?.('.list');
    if (!listEl) {
      // allow dropping when hovering the gap next to a list
      listEl = $$('.list').find(l => { const r = l.getBoundingClientRect(); return e.clientX >= r.left - 6 && e.clientX <= r.right + 6; });
    }
    if (!listEl) return;
    const container = listEl.querySelector('.list-cards');
    const cr = container.getBoundingClientRect();
    if (e.clientY < cr.top + 30) container.scrollTop -= 10;
    else if (e.clientY > cr.bottom - 30) container.scrollTop += 10;
    const cards = [...container.querySelectorAll('.card:not(.is-dragging)')];
    const before = cards.find(c => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
    if (before) { if (drag.ph.nextElementSibling !== before) container.insertBefore(drag.ph, before); }
    else {
      const composer = container.querySelector('.card-composer');
      if (composer) container.insertBefore(drag.ph, composer);
      else if (container.lastElementChild !== drag.ph) container.appendChild(drag.ph);
    }
  } else if (drag.type === 'list' && canvas) {
    const wraps = [...canvas.querySelectorAll('.list-wrapper:not(.is-dragging)')];
    const before = wraps.find(w => { const r = w.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; }) || canvas.querySelector('.add-list-wrapper');
    if (drag.ph.nextElementSibling !== before) canvas.insertBefore(drag.ph, before);
  }
});

document.addEventListener('drop', e => {
  if (!drag) return;
  e.preventDefault();
  mouseIsDown = false;
  const d = drag;
  drag = null;
  const board = currentBoard();
  if (!board || !d.ph.parentElement) { render(); return; }
  if (d.type === 'card') {
    const targetListId = d.ph.parentElement.dataset.listId;
    let n = d.ph.nextElementSibling;
    while (n && n.classList.contains('is-dragging')) n = n.nextElementSibling;
    const beforeId = n && n.classList.contains('card') ? n.dataset.cardId : null;
    commit(() => {
      const loc = cardLoc(board, d.id);
      const toList = getList(board, targetListId);
      if (!loc || !toList) return;
      loc.list.cards.splice(loc.index, 1);
      const idx = beforeId ? toList.cards.findIndex(c => c.id === beforeId) : -1;
      if (idx >= 0) toList.cards.splice(idx, 0, loc.card); else toList.cards.push(loc.card);
      if (loc.list !== toList) logActivity(loc.card, `moved this card from ${loc.list.title} to ${toList.title}`);
    });
  } else {
    let n = d.ph.nextElementSibling;
    while (n && n.classList.contains('is-dragging')) n = n.nextElementSibling;
    const beforeId = n && n.classList.contains('list-wrapper') ? n.dataset.listId : null;
    commit(() => {
      const list = getList(board, d.id);
      board.lists.splice(board.lists.indexOf(list), 1);
      const idx = beforeId ? board.lists.findIndex(l => l.id === beforeId) : -1;
      if (idx >= 0) board.lists.splice(idx, 0, list); else board.lists.push(list);
    });
  }
});

document.addEventListener('dragend', () => {
  if (!drag) return;
  drag.ph.remove();
  drag.el.classList.remove('is-dragging');
  drag = null;
  mouseIsDown = false;
  render();
});

window.addEventListener('resize', () => closePopover());

// refresh "due soon"/"overdue" badges and relative times periodically
setInterval(() => { if (!document.activeElement?.matches('input, textarea') && !pop && !qe && !drag) render(); }, 60000);

// ---------------------------------------------------------------- report inbox
// Reports from apps/website land on the sync server; the local server polls it.
// Here we turn new reports into cards, save, and only then acknowledge them.
const SYNC_TITLE = 'Sync & inbox';
const syncPopoverOpen = () => pop?.stack?.at(-1)?.title === SYNC_TITLE;
let inboxStatus = null;
let inboxBusy = null;
const APP_LABEL_COLORS = ['#579dff', '#4bce97', '#fea362', '#6cc3e0', '#94c748', '#e774bb', '#f5cd47', '#227d9b', '#c25100', '#5b7f24'];

async function inboxApi(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { 'Content-Type': 'application/json' } });
  const j = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status}` }));
  if (j.status) inboxStatus = j.status;
  if (!r.ok || j.ok === false) throw new Error(j.error || 'Request failed');
  return j;
}
function connError() {
  const s = inboxStatus;
  if (!s || !s.configured) return null;
  return (s.sync?.enabled && s.sync.lastError) || (s.reports?.enabled && s.reports.lastError) || null;
}
function inboxDotClass() {
  const s = inboxStatus;
  if (!s || !s.configured) return 'off';
  return connError() || s.sync?.needsChoice ? 'err' : 'ok';
}
function findInboxBoard() { return state.boards.find(b => b.inbox); }

/** Find or create the Support Inbox board and its Bugs / Feature Requests lists. */
function ensureInboxBoard() {
  let board = findInboxBoard();
  if (!board) {
    board = newBoard('Support Inbox', BG_GRADIENTS[6]);
    board.inbox = true;
    board.starred = true;
    board.description = 'Bug reports and feature requests sent from your apps and website arrive here automatically.';
    board.labels = [
      { id: uid(), name: 'Bug', color: '#f87168' },
      { id: uid(), name: 'Feature', color: '#9f8fef' },
      { id: uid(), name: 'Other', color: '#8590a2' },
    ];
    board.lists = [
      { id: uid(), title: '🐞 New Bugs', role: 'bugs', archived: false, cards: [] },
      { id: uid(), title: '💡 Feature Requests', role: 'features', archived: false, cards: [] },
      { id: uid(), title: 'In Progress', archived: false, cards: [] },
      { id: uid(), title: 'Done', archived: false, cards: [] },
    ];
    state.boards.push(board);
  }
  const list = (role, title, at) => {
    let l = board.lists.find(x => x.role === role && !x.archived);
    if (!l) { l = { id: uid(), title, role, archived: false, cards: [] }; board.lists.splice(Math.min(at, board.lists.length), 0, l); }
    return l;
  };
  return { board, bugs: list('bugs', '🐞 New Bugs', 0), features: list('features', '💡 Feature Requests', 1) };
}
/**
 * Where a report goes: the board named after its app (e.g. "BinCraft"), into
 * its "Bug Requests" / "Feature Requests" lists (created if missing). Reports
 * from apps without their own board go to the Support Inbox.
 */
const DONE_LIST = /squash|fixed|done|added|closed|shipped|released|resolved/i;
function reportDestination(r) {
  const app = String(r.app || '').trim().toLowerCase();
  const board = app && state.boards.find(b => !b.inbox && String(b.title || '').trim().toLowerCase() === app);
  if (!board) return { ...ensureInboxBoard(), appBoard: false };
  const list = (role, title, pattern, at) => {
    let l = board.lists.find(x => x.role === role && !x.archived)
      || board.lists.find(x => !x.archived && pattern.test(String(x.title || '')) && !DONE_LIST.test(String(x.title || '')));
    if (!l) { l = { id: uid(), title, archived: false, cards: [] }; board.lists.splice(Math.min(at, board.lists.length), 0, l); }
    l.role = role; // remember the list even if it is renamed later
    return l;
  };
  return {
    board, appBoard: true,
    bugs: list('bugs', 'Bug Requests', /bug/i, 0),
    features: list('features', 'Feature Requests', /feature/i, 1),
  };
}
function ensureLabel(board, name, color) {
  let l = board.labels.find(x => x.name.toLowerCase() === name.toLowerCase());
  if (!l) {
    l = { id: uid(), name, color: color || APP_LABEL_COLORS[board.labels.length % APP_LABEL_COLORS.length] };
    board.labels.push(l);
  }
  return l.id;
}
function reportToCard(r) {
  const inbox = reportDestination(r);
  const type = /feature/i.test(r.type) ? 'Feature' : /bug/i.test(r.type) ? 'Bug' : 'Other';
  const details = String(r.details || '').trim();
  const title = String(r.title || '').trim() || details.split('\n')[0].slice(0, 120) || 'Untitled report';
  const meta = [
    r.app && `**App:** ${r.app}${r.version ? ` ${r.version}` : ''}`,
    r.os && `**OS:** ${r.os}`,
    r.email && `**From:** ${r.email}`,
    r.received && `**Received:** ${fmtDate(r.received, true)}`,
    r.source && `**Source:** ${r.source}`,
    `**Report ID:** \`${r.id}\``,
  ].filter(Boolean);
  const card = newCard(title);
  card.reportId = r.id;
  card.description = `${details ? details + '\n\n' : ''}---\n${meta.map(m => '- ' + m).join('\n')}`;
  // On an app's own board the app label would be redundant; the Support Inbox needs it.
  const typeColor = { Bug: '#f87168', Feature: '#9f8fef', Other: '#8590a2' }[type];
  card.labels = [ensureLabel(inbox.board, type, typeColor), r.app && !inbox.appBoard ? ensureLabel(inbox.board, String(r.app).slice(0, 60)) : null].filter(Boolean);
  if (r.received && !isNaN(new Date(r.received))) card.createdAt = new Date(r.received).toISOString();
  logActivity(card, `received this ${type === 'Feature' ? 'feature request' : type === 'Bug' ? 'bug report' : 'report'}${r.app ? ` from ${r.app}` : ''}`);
  (type === 'Feature' ? inbox.features : inbox.bugs).cards.push(card);
  return inbox.board;
}

/** Pull pending reports, create cards, save, then acknowledge. Returns number of new cards. */
function syncInbox({ force = false } = {}) {
  if (inboxBusy) return inboxBusy;
  const dotBefore = inboxDotClass();
  let created = 0;
  inboxBusy = (async () => {
    try {
      const j = force ? await inboxApi('/api/inbox/sync', { method: 'POST' }) : await inboxApi('/api/inbox/pending');
      const reports = j.reports || [];
      if (!reports.length) return 0;
      const known = new Set();
      for (const b of state.boards) for (const l of b.lists) for (const c of l.cards) if (c.reportId) known.add(c.reportId);
      const fresh = reports.filter(r => r && r.id && !known.has(r.id));
      if (fresh.length) {
        recordUndo(); // keep any pending user change separate from the import
        const boards = [...new Set(fresh.map(r => reportToCard(r)))];
        undoBaseline();
        setSaveStatus('saving');
        if (!(await flush())) return 0; // not saved → don't acknowledge; we'll retry
        const n = created = fresh.length;
        const where = boards.length === 1 ? boards[0].title : `${boards.length} boards`;
        toast(`${n} new report${n === 1 ? '' : 's'} in ${where}`, () => go(`#/b/${boards[0].id}`), 'View');
      }
      await inboxApi('/api/inbox/ack', { method: 'POST', body: JSON.stringify({ ids: reports.map(r => r.id) }) });
      return fresh.length;
    } catch (err) {
      if (force) throw err;
      return 0;
    } finally {
      inboxBusy = null;
      if (created || inboxDotClass() !== dotBefore) renderIfIdle(!force);
    }
  })();
  return inboxBusy;
}
function renderIfIdle(refreshPopover) {
  const a = document.activeElement;
  if (a && a.matches('input, textarea, select') && !a.closest('.popover')) return;
  if (qe || drag) return;
  render();
  if (refreshPopover && syncPopoverOpen()) pop.api.rerender();
}

const SERVER_GUIDES = {
  cloudflare: {
    name: 'Cloudflare (free)',
    blurb: 'Best for most people: always on, fast, free plan is plenty.',
    steps: [
      'Click <b>Show server kit</b> below and open the <code>sync-server</code> folder.',
      'Easiest: open Terminal in that folder and run <code>npx wrangler@latest deploy</code>, then <code>npx wrangler@latest secret put BOARDS_KEY</code> and type a long random password. (No Terminal? <code>SETUP.md</code> has dashboard-only steps.)',
      'Paste the <code>https://boards-sync.…workers.dev</code> URL and that password below.',
    ],
  },
  server: {
    name: 'Your own computer / NAS / VPS',
    blurb: 'Any always-on machine with Node 22+ or Docker.',
    steps: [
      'Click <b>Show server kit</b>, copy the <code>sync-server</code> folder to that machine.',
      'Run <code>node node-server.mjs</code> (or use the Dockerfile). It prints a URL and secret key.',
      'Paste them below. Use HTTPS (Tailscale, Caddy, Cloudflare Tunnel) if it’s reachable from the internet.',
    ],
  },
  google: {
    name: 'Google Sheet',
    blurb: 'No server at all; a bit slower. Good for one person or a small team.',
    steps: [
      'Click <b>Show server kit</b> and follow <code>google-sheets/SETUP.md</code> (about 5 minutes).',
      'Paste the web app URL (ends in <code>/exec</code>) and the key that setup printed below.',
    ],
  },
};

function inboxSettingsView(body) {
  let msg = null, busy = false, mode = null, guide = null;
  const draw = () => {
    const s = inboxStatus || { configured: false };
    const inboxBoard = findInboxBoard();
    const ago = t => (t ? timeAgo(t) : 'not yet');
    let html = '';

    if (!s.configured || mode === 'edit') {
      html += `<p class="pop-text">Share boards between your Macs or with your team, and collect bug reports from your apps, through a server <b>you</b> control. Your data never goes anywhere else.</p>`;
      if (mode !== 'edit') {
        html += `<label class="field"><span>Got an invite code?</span><input class="pop-input" data-f="invite" placeholder="boards:…" spellcheck="false" autocomplete="off"></label>
          <div class="row"><button class="btn btn-primary" data-f="join" ${busy ? 'disabled' : ''}>${busy === 'join' ? 'Joining…' : 'Join'}</button></div>
          <div class="sync-sep"><span>or connect to a server</span></div>`;
      }
      html += `<label class="field"><span>Server URL</span><input class="pop-input" data-f="url" placeholder="https://boards-sync.you.workers.dev" spellcheck="false" autocomplete="off"></label>
        <label class="field"><span>Secret key</span><input class="pop-input" data-f="key" type="password" placeholder="${s.hasKey ? 'Saved — leave blank to keep it' : 'The server’s BOARDS_KEY'}" autocomplete="off"></label>
        <div class="row">
          <button class="btn ${mode === 'edit' ? 'btn-primary' : ''}" data-f="save" ${busy ? 'disabled' : ''}>${busy === 'save' ? 'Connecting…' : 'Connect'}</button>
          ${mode === 'edit' ? '<button class="btn btn-subtle" data-f="cancel">Cancel</button>' : ''}
        </div>`;
      if (msg) html += `<p class="inbox-msg ${msg.err ? 'err' : ''}">${esc(msg.text)}</p>`;
      if (mode !== 'edit') {
        html += `<div class="sync-sep"><span>don’t have a server yet?</span></div>
          <div class="sync-guides">${Object.entries(SERVER_GUIDES).map(([k, g]) => `
            <button class="sync-guide ${guide === k ? 'active' : ''}" data-guide="${k}"><b>${g.name}</b><span>${g.blurb}</span></button>
            ${guide === k ? `<ol class="sync-steps">${g.steps.map(x => `<li>${x}</li>`).join('')}</ol>` : ''}`).join('')}
          </div>
          <div class="row"><button class="btn" data-f="kit">Show server kit</button></div>`;
      }
    } else {
      const sy = s.sync || {}, rp = s.reports || {};
      const syncLine = !s.syncBoards ? 'Off'
        : sy.needsChoice ? 'Waiting for your choice'
        : sy.lastError ? sy.lastError
        : sy.lastSync ? `Up to date · ${ago(sy.lastSync)}` : 'Connecting…';
      const repLine = !s.inbox ? 'Off'
        : rp.lastError ? rp.lastError
        : rp.lastSync ? `Checked ${ago(rp.lastSync)}${rp.waiting ? ` · ${rp.waiting} waiting` : ''}` : 'Connecting…';
      const dot = (on, err) => `<span class="inbox-dot ${!on ? 'off' : err ? 'err' : 'ok'}"></span>`;
      html += `<div class="inbox-status sync-host">${dot(true, connError())}<span>${esc(s.url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</span></div>`;
      if (sy.needsChoice) {
        const n = sy.needsChoice;
        html += `<div class="sync-choice"><p>The server already has <b>${n.serverBoards}</b> board${n.serverBoards === 1 ? '' : 's'}, and this Mac has <b>${n.localBoards}</b>. What should happen?</p>
          <button class="btn btn-primary" data-choice="replace" ${busy ? 'disabled' : ''}>Use the server’s boards</button>
          <small>This Mac’s boards are backed up first, then replaced. Pick this when joining someone else.</small>
          <button class="btn" data-choice="merge" ${busy ? 'disabled' : ''}>Combine both</button>
          <small>Keeps every board from both sides.</small></div>`;
      }
      html += `<label class="sync-toggle"><input type="checkbox" data-f="syncBoards" ${s.syncBoards ? 'checked' : ''}> <span><b>Sync boards</b><small>${esc(syncLine)}</small></span>${dot(s.syncBoards, sy.lastError)}</label>
        <label class="sync-toggle"><input type="checkbox" data-f="inbox" ${s.inbox ? 'checked' : ''}> <span><b>Collect reports from apps</b><small>${esc(repLine)}</small></span>${dot(s.inbox, rp.lastError)}</label>`;
      if (msg) html += `<p class="inbox-msg ${msg.err ? 'err' : ''}">${esc(msg.text)}</p>`;
      html += `<div class="row">
          <button class="btn btn-primary" data-f="check" ${busy ? 'disabled' : ''}>${busy === 'check' ? 'Syncing…' : 'Sync now'}</button>
          <button class="btn" data-f="invite-copy" title="Lets someone else join with one paste. It contains your secret key — share it only with people who should see and edit these boards.">Copy invite code</button>
        </div>
        <div class="row" style="justify-content:space-between">
          ${inboxBoard ? `<button class="btn btn-subtle" data-f="open">${icon('inbox')} Support Inbox</button>` : '<span></span>'}
          <span><button class="btn btn-subtle" data-f="edit">Change…</button><button class="btn btn-subtle" data-f="disconnect">Disconnect</button></span>
        </div>
        <p class="pop-text" style="margin:8px 0 0;font-size:12px">Apps send reports to the same URL; see <code>send-report.js</code> in the server kit.</p>`;
    }
    body.innerHTML = html;

    const $f = n => body.querySelector(`[data-f="${n}"]`);
    const run = async (kind, fn) => {
      busy = kind; msg = null; draw();
      try { const t = await fn(); msg = t ? { text: t } : null; } catch (err) { msg = { text: err.message, err: true }; }
      busy = false; draw();
    };
    const connected = async () => {
      mode = null;
      const n = await syncInbox({ force: true }).catch(() => 0);
      await checkForRemoteChanges();
      if (inboxStatus?.sync?.needsChoice) return '';
      return `Connected.${n ? ` ${n} new report${n === 1 ? '' : 's'} added.` : ''}`;
    };
    const connect = payload => run(payload.invite ? 'join' : 'save', async () => {
      const j = await inboxApi('/api/sync/config', { method: 'PUT', body: JSON.stringify(payload) });
      if (j.server && !j.server.sync) {
        await inboxApi('/api/sync/config', { method: 'PUT', body: JSON.stringify({ syncBoards: false }) });
        await connected();
        return 'Connected for reports. This Google script is an older version without board sync; update it from the server kit to sync boards.';
      }
      return connected();
    });

    const url = $f('url'), key = $f('key'), inv = $f('invite');
    if (url) url.value = s.url || '';
    if ($f('save')) $f('save').onclick = () => connect({ url: url.value, key: key.value });
    if ($f('join')) $f('join').onclick = () => connect({ invite: inv.value });
    if (inv) inv.onkeydown = e => { if (e.key === 'Enter') $f('join').click(); };
    if (key) key.onkeydown = url.onkeydown = e => { if (e.key === 'Enter') $f('save').click(); };
    if ($f('cancel')) $f('cancel').onclick = () => { mode = null; msg = null; draw(); };
    body.querySelectorAll('[data-guide]').forEach(b => { b.onclick = () => { guide = guide === b.dataset.guide ? null : b.dataset.guide; draw(); }; });
    if ($f('kit')) $f('kit').onclick = () => run('kit', async () => {
      await inboxApi('/api/sync/kit', { method: 'POST' });
      return 'Opened the server kit in Finder. Each folder has a SETUP.md with step-by-step instructions.';
    });
    body.querySelectorAll('[data-choice]').forEach(b => { b.onclick = () => run('choice', async () => {
      await inboxApi('/api/sync/choice', { method: 'POST', body: JSON.stringify({ choice: b.dataset.choice }) });
      await checkForRemoteChanges();
      return b.dataset.choice === 'replace' ? 'Done. Your previous boards were saved in the backups folder.' : 'Done. Boards from both sides are combined.';
    }); });
    for (const name of ['syncBoards', 'inbox']) {
      const cb = $f(name);
      if (cb) cb.onchange = () => run('toggle', async () => {
        await inboxApi('/api/sync/config', { method: 'PUT', body: JSON.stringify({ [name]: cb.checked }) });
        if (name === 'inbox' && cb.checked) await syncInbox({ force: true });
        await checkForRemoteChanges();
        return '';
      });
    }
    if ($f('check')) $f('check').onclick = () => run('check', async () => {
      const n = await syncInbox({ force: true });
      await checkForRemoteChanges();
      if (connError()) throw new Error(connError());
      return n ? `${n} new report${n === 1 ? '' : 's'} added.` : 'Everything is up to date.';
    });
    if ($f('invite-copy')) $f('invite-copy').onclick = () => run('invite', async () => {
      const j = await inboxApi('/api/sync/invite');
      await navigator.clipboard.writeText(j.invite).catch(() => { throw new Error(`Copy this code: ${j.invite}`); });
      return 'Invite code copied. It includes your secret key, so send it privately.';
    });
    if ($f('open')) $f('open').onclick = () => { closePopover(); go(`#/b/${findInboxBoard().id}`); };
    if ($f('edit')) $f('edit').onclick = () => { mode = 'edit'; msg = null; draw(); };
    if ($f('disconnect')) $f('disconnect').onclick = () => run('save', async () => {
      await inboxApi('/api/sync/config', { method: 'PUT', body: JSON.stringify({ clear: true }) });
      return 'Disconnected. Your boards stay on this Mac.';
    });
  };
  draw();
  // keep the status line fresh while open
  const timer = setInterval(() => {
    if (!body.isConnected) return clearInterval(timer);
    // only the connected view refreshes; redrawing the setup form would wipe what's typed
    if (busy || mode || !inboxStatus?.configured || body.contains(document.activeElement)) return;
    inboxApi('/api/sync/status').then(() => { if (!busy && !body.contains(document.activeElement)) draw(); }).catch(() => {});
  }, 5000);
}

// ---------------------------------------------------------------- boot
load().then(() => {
  render();
  syncInbox();
  setInterval(syncInbox, 20000);
  setInterval(checkForRemoteChanges, 3000);
});
