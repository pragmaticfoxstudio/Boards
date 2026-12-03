// Boards — keyboard shortcuts for cards.
//
// A card is "selected" by hovering it or with the arrow keys (or j/k);
// single-letter shortcuts then act on it. With a card open, the same letters
// act on that card. Press ? for the list.
//
// Loaded after app.js and uses its helpers (state, commit, route, popovers, …).
'use strict';

const SHORTCUTS = [
  ['Cards', [
    ['↑ ↓ ← →', 'Select a card (↑ ↓ also j k)'],
    ['Enter', 'Open the selected card'],
    ['e', 'Quick edit'],
    ['l', 'Labels'],
    ['d', 'Due date'],
    ['Space', 'Mark the due date complete / not complete'],
    ['s', 'Star / unstar'],
    ['m', 'Move to another list or board'],
    ['⇧ ↑  ⇧ ↓', 'Move the card up or down in its list'],
    [', .', 'Move the card to the previous / next list'],
    ['c', 'Archive'],
  ]],
  ['Board', [
    ['n', 'New card (in the selected card’s list)'],
    ['f', 'Filters'],
    ['/', 'Search'],
    ['Esc', 'Close, or clear the selection'],
  ]],
  ['Everywhere', [
    ['⌘ Z  ⌘ ⇧ Z', 'Undo / redo'],
    ['⌘ ,', 'Sync & inbox (in the app)'],
    ['?', 'Show these shortcuts'],
  ]],
];

// ---------------------------------------------------------------- selection
ui.selCardId = null;

function applyCardSelection() {
  let found = false;
  $$('.list-cards .card').forEach(el => {
    const on = el.dataset.cardId === ui.selCardId;
    el.classList.toggle('kb-selected', on);
    found ||= on;
  });
  if (!found) ui.selCardId = null;
}
function selectCard(id, { scroll = false } = {}) {
  ui.selCardId = id;
  applyCardSelection();
  if (scroll && id) $(`.list-cards .card[data-card-id="${id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
/** Visible cards, column by column (empty lists included so ←/→ can skip them). */
function cardColumns() {
  return $$('.list-cards').map(col => $$('.card', col).map(el => el.dataset.cardId));
}
function stepSelection(dx, dy) {
  const cols = cardColumns();
  if (!cols.some(c => c.length)) return;
  let ci = cols.findIndex(c => c.includes(ui.selCardId));
  if (ci < 0) { ci = cols.findIndex(c => c.length); return selectCard(cols[ci][0], { scroll: true }); }
  const ri = cols[ci].indexOf(ui.selCardId);
  if (dy) return selectCard(cols[ci][Math.max(0, Math.min(cols[ci].length - 1, ri + dy))], { scroll: true });
  for (let c = ci + dx; c >= 0 && c < cols.length; c += dx) {
    if (cols[c].length) return selectCard(cols[c][Math.min(ri, cols[c].length - 1)], { scroll: true });
  }
}

// Hovering a card selects it, as in Trello. Mouse movement only — a render
// under a still pointer must not steal the selection from the keyboard.
document.addEventListener('mousemove', e => {
  const el = e.target.closest?.('.list-cards .card');
  if (el && el.dataset.cardId !== ui.selCardId) selectCard(el.dataset.cardId);
});

// ---------------------------------------------------------------- card actions
function selectedCardCtx() {
  const board = currentBoard();
  if (!board || !ui.selCardId) return null;
  const loc = cardLoc(board, ui.selCardId);
  const el = $(`.list-cards .card[data-card-id="${ui.selCardId}"]`);
  return loc && el ? { board, ...loc, el } : null;
}
function toggleDueComplete(card) {
  if (!card.due) { toast('This card has no due date. Press d to add one.'); return; }
  commit(() => { card.dueComplete = !card.dueComplete; logActivity(card, card.dueComplete ? 'marked the due date complete' : 'marked the due date incomplete'); });
}
function toggleStar(card) { commit(() => { card.starred = !card.starred; }); }

/** Move the selected card within its list (dy) or to the next open list (dx). */
function shiftCard(ctx, dx, dy) {
  const { board, list, card } = ctx;
  const visible = list.cards.filter(c => !c.archived);
  const pos = visible.indexOf(card);
  if (dy) {
    const to = pos + dy;
    if (to < 0 || to >= visible.length) return;
    commit(() => moveCard(card, board, board, list, to));
  } else {
    const open = board.lists.filter(l => !l.archived);
    const target = open[open.indexOf(list) + dx];
    if (!target) return;
    commit(() => moveCard(card, board, board, target, Math.min(pos, target.cards.filter(c => !c.archived).length)));
  }
  selectCard(card.id, { scroll: true });
}

// ---------------------------------------------------------------- help
function showShortcuts() {
  if ($('.kb-help')) return;
  const ov = document.createElement('div');
  ov.className = 'kb-help-overlay';
  ov.innerHTML = `<div class="kb-help" role="dialog" aria-label="Keyboard shortcuts">
    <div class="kb-help-head"><h2>Keyboard shortcuts</h2><button class="icon-btn" data-kb="close" title="Close">${icon('x', 20)}</button></div>
    <div class="kb-help-cols">${SHORTCUTS.map(([title, rows]) => `<section><h3>${esc(title)}</h3><dl>${rows.map(([k, what]) =>
      `<dt>${k.split('  ').map(part => part.split(' ').map(x => `<kbd>${esc(x)}</kbd>`).join('')).join('<span class="kb-or"></span>')}</dt><dd>${esc(what)}</dd>`).join('')}</dl></section>`).join('')}</div>
  </div>`;
  const close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = e => { if (e.key === 'Escape' || e.key === '?') { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  ov.onclick = e => { if (e.target === ov || e.target.closest('[data-kb=close]')) close(); };
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(ov);
}
window.showShortcuts = showShortcuts;

// ---------------------------------------------------------------- keys
// Capture phase, so these run before app.js's own key handling and can claim a key.
document.addEventListener('keydown', e => {
  const t = e.target;
  if (t.matches?.('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
  if ($('.kb-help')) return;
  if (qe || drag) return;
  const k = e.key;
  const claim = () => { e.preventDefault(); e.stopImmediatePropagation(); };

  if (k === '?') { claim(); closePopover(); return showShortcuts(); }
  if (pop) return; // popovers handle their own keys

  const r = route();
  if (r.view !== 'board') return;

  // A card is open: the letters act on it.
  if (r.cardId) {
    const c = modalCtx();
    if (!c) return;
    const btn = name => $(`#modal-root [data-action="${name}"]`);
    const map = { l: 'card-labels', d: 'card-dates', m: 'card-move', c: 'card-archive' };
    if (map[k] && btn(map[k])) { claim(); btn(map[k]).click(); return; }
    if (k === 's') { claim(); toggleStar(c.card); return; }
    if (k === ' ') { claim(); toggleDueComplete(c.card); return; }
    return;
  }

  const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], k: [0, -1], j: [0, 1] };
  if (arrows[k] && !(e.shiftKey && (k === 'ArrowUp' || k === 'ArrowDown'))) { claim(); stepSelection(...arrows[k]); return; }
  if (k === 'f') { claim(); $('[data-action="board-filter"]')?.click(); return; }
  if (k === 'Escape' && ui.selCardId && !ui.composerListId && !ui.addingList) { claim(); selectCard(null); return; }

  const ctx = selectedCardCtx();
  if (k === 'n' && ctx) { claim(); ui.composerListId = ctx.list.id; ui.composerDraft = ''; render(); return; }
  if (!ctx) return;
  const { board, card, el } = ctx;
  switch (k) {
    case 'Enter': claim(); openCard(board.id, card.id); break;
    case 'e': claim(); openQuickEdit(el, board, card); break;
    case 'l': claim(); popLabels(el, board, card); break;
    case 'd': claim(); popDates(el, card); break;
    case 'm': claim(); popMoveCard(el, board, card); break;
    case 's': claim(); toggleStar(card); break;
    case ' ': claim(); toggleDueComplete(card); break;
    case ',': claim(); shiftCard(ctx, -1, 0); break;
    case '.': claim(); shiftCard(ctx, 1, 0); break;
    case 'ArrowUp': claim(); shiftCard(ctx, 0, -1); break;
    case 'ArrowDown': claim(); shiftCard(ctx, 0, 1); break;
    case 'c': {
      claim();
      const col = cardColumns().find(ids => ids.includes(card.id));
      const i = col.indexOf(card.id);
      const next = col[i + 1] || col[i - 1]; // stay in the same list
      archiveCard(card);
      selectCard(next || null);
      break;
    }
  }
}, true);
