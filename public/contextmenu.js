// Boards — right-click menus.
//
// The window is a web view, so by default right-clicking shows a browser menu
// ("Open Link in New Window", "Download Linked File"…). Instead, Boards shows
// its own menu for boards, cards, lists, attachments and links, and no menu
// anywhere else. Text fields, and selected text, keep the normal Mac menu
// (Cut, Copy, Paste, spelling).
//
// Loaded after app.js and uses its helpers (state, popovers, actions, …).
'use strict';

/** Something openPopover can anchor to: the point that was clicked. */
const pointAnchor = (x, y) => ({
  getBoundingClientRect: () => ({ left: x, right: x, top: y, bottom: y, width: 0, height: 0 }),
  contains: () => false,
});

function menuHTML(items) {
  return `<ul class="pop-menu">${items.map(it => it === '-' ? '<li class="sep"></li>'
    : `<li><button data-i="${it.id}" class="${it.danger ? 'danger' : ''}" ${it.disabled ? 'disabled' : ''}>${it.icon || ''} ${esc(it.label)}</button></li>`).join('')}</ul>`;
}
/** A simple menu at the pointer. Each item: { id, label, icon?, danger?, run(anchor) }. */
function contextPopover(x, y, title, items) {
  const anchor = pointAnchor(x, y);
  openPopover(anchor, title, body => {
    body.innerHTML = menuHTML(items);
    for (const it of items) {
      if (it === '-') continue;
      const btn = body.querySelector(`[data-i="${it.id}"]`);
      if (btn) btn.onclick = () => { closePopover(); it.run(anchor); };
    }
  }, { key: 'context', width: 260 });
}

function cardContextMenu(x, y, board, card, cardEl) {
  const at = () => cardEl.isConnected ? cardEl : pointAnchor(x, y);
  contextPopover(x, y, card.title, [
    { id: 'open', label: 'Open card', icon: icon('card'), run: () => openCard(board.id, card.id) },
    { id: 'edit', label: 'Edit title', icon: icon('pencil'), run: () => openQuickEdit(at(), board, card) },
    '-',
    { id: 'labels', label: 'Labels…', icon: icon('tag'), run: () => popLabels(at(), board, card) },
    { id: 'dates', label: 'Dates…', icon: icon('clock'), run: () => popDates(at(), card) },
    ...(card.due ? [{ id: 'done', label: card.dueComplete ? 'Mark not complete' : 'Mark complete', icon: icon('check'),
      run: () => commit(() => { card.dueComplete = !card.dueComplete; logActivity(card, card.dueComplete ? 'marked the due date complete' : 'marked the due date incomplete'); }) }] : []),
    { id: 'attach', label: 'Attach files…', icon: icon('clip'), run: () => chooseFiles(card.id) },
    { id: 'star', label: card.starred ? 'Unstar' : 'Star', icon: icon('star', 16, card.starred ? 'filled' : ''), run: () => commit(() => { card.starred = !card.starred; }) },
    '-',
    { id: 'move', label: 'Move…', icon: icon('move'), run: () => popMoveCard(at(), board, card) },
    { id: 'copy', label: 'Copy…', icon: icon('copy'), run: () => popCopyCard(at(), board, card) },
    { id: 'archive', label: 'Archive', icon: icon('archive'), run: () => archiveCard(card) },
  ]);
}

function linkContextMenu(x, y, href) {
  contextPopover(x, y, 'Link', [
    { id: 'open', label: 'Open link', icon: icon('external'), run: () => window.open(href, '_blank', 'noopener') },
    { id: 'copy', label: 'Copy link', icon: icon('copy'), run: () => navigator.clipboard.writeText(href).then(() => toast('Link copied'), () => toast(href)) },
  ]);
}

function attachmentContextMenu(x, y, row) {
  const click = sel => row.querySelector(sel)?.click();
  const items = [];
  if (row.querySelector('[data-action="att-open"]')) items.push({ id: 'open', label: 'Open', icon: icon('external'), run: () => click('[data-action="att-open"]') });
  if (row.querySelector('a.att-name')) items.push({ id: 'open', label: 'Open link', icon: icon('external'), run: () => click('a.att-name') });
  if (row.querySelector('[download]')) items.push({ id: 'download', label: 'Download…', icon: icon('move'), run: () => click('[download]') });
  if (row.querySelector('[data-action="att-reveal"]')) items.push({ id: 'reveal', label: 'Show in Finder', icon: icon('board'), run: () => click('[data-action="att-reveal"]') });
  const cover = row.querySelector('[data-action="att-cover"]');
  if (cover) items.push({ id: 'cover', label: cover.textContent.trim(), icon: icon('cover'), run: () => cover.click() });
  items.push('-', { id: 'remove', label: 'Remove…', icon: icon('trash'), danger: true, run: () => {
    const btn = row.querySelector('[data-action="att-delete"]');
    if (btn?.isConnected) btn.click();
  } });
  contextPopover(x, y, row.querySelector('.att-name')?.textContent.trim() || 'Attachment', items);
}

document.addEventListener('contextmenu', e => {
  const t = e.target;
  // Keep the Mac's own menu where it's useful: text fields, and selected text.
  if (t.closest?.('input, textarea, [contenteditable="true"]')) return;
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed && sel.toString().trim() && sel.containsNode(t, true)) return;

  e.preventDefault(); // no browser menu anywhere else
  if (qe || drag) return;
  const x = e.clientX, y = e.clientY;

  const att = t.closest('.att-row');
  if (att) return attachmentContextMenu(x, y, att);

  const link = t.closest('a[href]');
  if (link && /^(https?|mailto):/i.test(link.getAttribute('href')) && !link.closest('.att-row')) return linkContextMenu(x, y, link.href);

  const tile = t.closest('.board-tile');
  if (tile) {
    const board = getBoard((tile.getAttribute('href') || '').replace('#/b/', ''));
    if (board) popBoardMenu(pointAnchor(x, y), board, { context: true });
    return;
  }

  const row = t.closest('[data-pop-board]');
  if (row) { const board = getBoard(row.dataset.popBoard); if (board) popBoardMenu(pointAnchor(x, y), board, { context: true }); return; }

  const mini = t.closest('.mini-card[data-card-id]');
  if (mini) {
    const board = getBoard(mini.dataset.boardId);
    const loc = board && cardLoc(board, mini.dataset.cardId);
    if (loc) contextPopover(x, y, loc.card.title, [
      { id: 'open', label: 'Open card', icon: icon('card'), run: () => openCard(board.id, loc.card.id) },
      { id: 'board', label: 'Open board', icon: icon('board'), run: () => go(`#/b/${board.id}`) },
      { id: 'star', label: 'Unstar', icon: icon('star', 16, 'filled'), run: () => commit(() => { loc.card.starred = false; }) },
    ]);
    return;
  }

  const board = currentBoard();
  if (!board || route().cardId) return; // inside an open card: nothing else gets a menu

  const cardEl = t.closest('.list-cards .card');
  if (cardEl) {
    const loc = cardLoc(board, cardEl.dataset.cardId);
    if (loc) cardContextMenu(x, y, board, loc.card, cardEl);
    return;
  }

  const listEl = t.closest('.list-wrapper[data-list-id]');
  if (listEl && t.closest('.list-header')) {
    const list = getList(board, listEl.dataset.listId);
    if (list) popListMenu(pointAnchor(x, y), board, list);
    return;
  }

  // Empty board background or the board's header: the board menu.
  if (t.closest('#board-canvas, .board-header') && !t.closest('.list')) popBoardMenu(pointAnchor(x, y), board);
});
