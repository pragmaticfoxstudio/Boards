// Boards — export & import.
//
// Export a board as a Boards file (JSON, can be imported again), a CSV table
// (one row per card, for spreadsheets) or Markdown (readable notes).
// Import a Boards file or a Trello board export (Trello: board menu → Print,
// export and share → Export as JSON).
//
// Loaded after app.js and uses its helpers (state, commit, uid, toast, …).
'use strict';

// ---------------------------------------------------------------- files
function slug(s) {
  return String(s || 'board').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').slice(0, 80) || 'board';
}
/** Hand the browser (or the Mac app's save panel) a file. */
function downloadFile(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
/** Ask for a file and return its text (null if cancelled). */
function pickFile(accept) {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept; input.style.display = 'none';
    input.onchange = () => {
      const f = input.files[0];
      input.remove();
      if (!f) return resolve(null);
      f.text().then(text => resolve({ name: f.name, text }), () => resolve(null));
    };
    input.addEventListener('cancel', () => { input.remove(); resolve(null); });
    document.body.appendChild(input);
    input.click();
  });
}

// ---------------------------------------------------------------- export
const EXPORT_FORMAT = 'boards-export';

function exportJSON(boards) {
  return JSON.stringify({ format: EXPORT_FORMAT, version: 1, exportedAt: now(), boards }, null, 2) + '\n';
}

function csvCell(v) {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function exportCSV(board) {
  const head = ['List', 'Card', 'Description', 'Labels', 'Due', 'Complete', 'Checklist', 'Starred', 'Archived', 'Created'];
  const rows = [head];
  for (const l of board.lists) {
    for (const c of l.cards) {
      const { done, total } = checklistStats(c);
      rows.push([
        l.title + (l.archived ? ' (archived)' : ''), c.title, c.description,
        cardLabels(board, c).map(x => x.name || x.color).join(', '),
        c.due ? c.due.slice(0, 16).replace('T', ' ') : '', c.due ? (c.dueComplete ? 'yes' : 'no') : '',
        total ? `${done}/${total}` : '', c.starred ? 'yes' : '', c.archived ? 'yes' : '', (c.createdAt || '').slice(0, 10),
      ]);
    }
  }
  // BOM so Excel and Numbers read the file as UTF-8
  return '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

function exportMarkdown(board) {
  const out = [`# ${board.title}`, ''];
  if (board.description) out.push(board.description, '');
  for (const l of board.lists.filter(x => !x.archived)) {
    out.push(`## ${l.title}`, '');
    const cards = l.cards.filter(c => !c.archived);
    if (!cards.length) out.push('_No cards_', '');
    for (const c of cards) {
      const extra = [];
      const labels = cardLabels(board, c).map(x => x.name).filter(Boolean);
      if (labels.length) extra.push(labels.map(n => `\`${n}\``).join(' '));
      if (c.due) extra.push(`due ${fmtDate(c.due, true)}${c.dueComplete ? ' ✓' : ''}`);
      out.push(`- [${c.dueComplete ? 'x' : ' '}] **${c.title}**${extra.length ? ' — ' + extra.join(' · ') : ''}`);
      if (c.description) out.push(...c.description.split('\n').map(line => `  ${line}`.trimEnd()));
      for (const a of c.attachments || []) {
        out.push(a.kind === 'link' ? `  - 🔗 [${a.name || a.url}](${a.url})` : `  - 📎 ${a.name}`);
      }
      for (const cl of c.checklists) {
        out.push(`  - ${cl.title}`);
        for (const it of cl.items) out.push(`    - [${it.done ? 'x' : ' '}] ${it.text}`);
      }
    }
    out.push('');
  }
  return out.join('\n');
}

function exportBoard(board, kind) {
  const base = slug(board.title);
  if (kind === 'json') downloadFile(`${base}.boards.json`, exportJSON([board]), 'application/json');
  if (kind === 'csv') downloadFile(`${base}.csv`, exportCSV(board), 'text/csv');
  if (kind === 'md') downloadFile(`${base}.md`, exportMarkdown(board), 'text/markdown');
}
function exportAllBoards() {
  const d = new Date();
  downloadFile(`Boards ${toDateInput(d)}.boards.json`, exportJSON(state.boards), 'application/json');
}

// ---------------------------------------------------------------- import: Boards files
/** A copy of a board with new ids everywhere, so it never clashes with existing boards. */
function freshBoard(src) {
  const b = clone(src);
  const labelMap = {};
  b.id = uid();
  b.starred = !!b.starred;
  b.lastViewed = null;
  delete b.inbox;
  b.labels = (b.labels || []).map(l => { const id = uid(); labelMap[l.id] = id; return { ...l, id }; });
  b.lists = (b.lists || []).map(l => {
    delete l.role;
    return {
      ...l, id: uid(),
      cards: (l.cards || []).map(c => ({
        ...c, id: uid(),
        labels: (c.labels || []).map(id => labelMap[id]).filter(Boolean),
        checklists: (c.checklists || []).map(cl => ({ ...cl, id: uid(), items: (cl.items || []).map(it => ({ ...it, id: uid() })) })),
        activity: (c.activity || []).map(a => ({ ...a, id: uid() })),
      })),
    };
  });
  return normalize({ boards: [b] }).boards[0];
}
function boardsFromBoardsFile(j) {
  const list = j.format === EXPORT_FORMAT ? j.boards : Array.isArray(j.boards) ? j.boards : null; // also a raw boards.json
  if (!Array.isArray(list) || !list.every(b => b && Array.isArray(b.lists))) return null;
  return list.map(freshBoard);
}

// ---------------------------------------------------------------- import: Trello
const TRELLO_COLORS = {
  green: '#4bce97', yellow: '#f5cd47', orange: '#fea362', red: '#f87168', purple: '#9f8fef',
  blue: '#579dff', sky: '#6cc3e0', lime: '#94c748', pink: '#e774bb', black: '#8590a2',
  green_dark: '#1f845a', yellow_dark: '#946f00', orange_dark: '#c25100', red_dark: '#c9372c', purple_dark: '#6e5dc6',
  blue_dark: '#0c66e4', sky_dark: '#227d9b', lime_dark: '#5b7f24', pink_dark: '#ae4787', black_dark: '#626f86',
  green_light: '#baf3db', yellow_light: '#f8e6a0', orange_light: '#fedec8', red_light: '#ffd5d2', purple_light: '#dfd8fd',
  blue_light: '#cce0ff', sky_light: '#c6edfb', lime_light: '#d3f1a7', pink_light: '#fdd0ec', black_light: '#dcdfe4',
};
const TRELLO_BG = { blue: '#0079bf', orange: '#d29034', green: '#519839', red: '#b04632', purple: '#89609e', pink: '#cd5a91', lime: '#4bbf6b', sky: '#00aecc', grey: '#838c91' };

const isTrello = j => j && typeof j.name === 'string' && Array.isArray(j.lists) && Array.isArray(j.cards);

function boardFromTrello(j) {
  const byPos = (a, b) => (a.pos ?? 0) - (b.pos ?? 0);
  const prefs = j.prefs || {};
  const bg = prefs.backgroundTopColor && /^#[0-9a-f]{6}$/i.test(prefs.backgroundTopColor) && !prefs.backgroundImage
    ? prefs.backgroundTopColor : TRELLO_BG[prefs.background] || BG_GRADIENTS[0];
  const board = newBoard(j.name.trim() || 'Imported board', bg);
  board.description = j.desc || '';
  board.starred = !!j.starred;

  const labelMap = {};
  board.labels = (j.labels || []).map(l => {
    const id = uid(); labelMap[l.id] = id;
    return { id, name: l.name || '', color: TRELLO_COLORS[l.color] || '#8590a2' };
  });
  if (!board.labels.length) board.labels = newLabelSet();

  const listMap = {};
  board.lists = [...j.lists].sort(byPos).map(l => {
    const list = { id: uid(), title: l.name || 'Untitled', archived: !!l.closed, cards: [] };
    listMap[l.id] = list;
    return list;
  });

  const checklistsByCard = {};
  for (const cl of j.checklists || []) (checklistsByCard[cl.idCard] ||= []).push(cl);
  const commentsByCard = {};
  for (const a of j.actions || []) {
    if (a.type === 'commentCard' && a.data?.card?.id && a.data.text) (commentsByCard[a.data.card.id] ||= []).push(a);
  }

  let skipped = 0;
  for (const c of [...j.cards].sort(byPos)) {
    const list = listMap[c.idList];
    if (!list) { skipped++; continue; }
    const card = newCard(c.name || 'Untitled');
    card.description = c.desc || '';
    card.labels = (c.idLabels || []).map(id => labelMap[id]).filter(Boolean);
    card.due = c.due || null;
    card.dueComplete = !!c.dueComplete;
    card.archived = !!c.closed;
    card.cover = c.cover?.color ? TRELLO_COLORS[c.cover.color] || null : null;
    // a Trello id starts with its creation time (seconds, hex)
    const created = parseInt(String(c.id).slice(0, 8), 16);
    if (created > 1e9) card.createdAt = new Date(created * 1000).toISOString();
    card.checklists = (checklistsByCard[c.id] || []).sort(byPos).map(cl => ({
      id: uid(), title: cl.name || 'Checklist', hideChecked: false,
      items: [...(cl.checkItems || [])].sort(byPos).map(it => ({ id: uid(), text: it.name || '', done: it.state === 'complete' })),
    }));
    // Trello lists actions newest first, as Boards does
    card.activity = (commentsByCard[c.id] || []).map(a => {
      const who = a.memberCreator?.fullName;
      return { id: uid(), type: 'comment', text: who ? `**${who}:** ${a.data.text}` : a.data.text, at: a.date || now() };
    });
    // Trello attachments come in as links (Trello-hosted files need a Trello login)
    card.attachments = (c.attachments || []).filter(a => /^https?:/i.test(a.url || '')).map(a => ({
      id: uid(), kind: 'link', name: a.name || a.url, url: a.url, size: a.bytes || 0, file: '', addedAt: a.date || now(),
    }));
    card.activity.push({ id: uid(), type: 'event', text: 'imported this card from Trello', at: now() });
    list.cards.push(card);
  }
  return { board, skipped };
}

// ---------------------------------------------------------------- import UI
async function importBoards() {
  const file = await pickFile('.json,application/json');
  if (!file) return;
  let j;
  try { j = JSON.parse(file.text); } catch { return toast(`“${file.name}” isn’t a JSON file`); }

  let boards, note = '';
  if (isTrello(j)) {
    const { board, skipped } = boardFromTrello(j);
    boards = [board];
    if (skipped) note = ` (${skipped} card${skipped === 1 ? '' : 's'} without a list skipped)`;
  } else {
    boards = boardsFromBoardsFile(j);
  }
  if (!boards || !boards.length) return toast(`“${file.name}” isn’t a Boards or Trello export`);

  // Keep titles unique so the copy is easy to tell apart.
  const titles = new Set(state.boards.map(b => b.title));
  for (const b of boards) {
    if (titles.has(b.title)) b.title += ' (imported)';
    titles.add(b.title);
  }
  commit(() => { state.boards.push(...boards); });
  const what = boards.length === 1 ? `“${boards[0].title}”` : `${boards.length} boards`;
  toast(`Imported ${what}${note}`, () => go(`#/b/${boards[0].id}`), 'Open');
}

actions['import-boards'] = () => importBoards();
actions['export-all'] = () => exportAllBoards();
