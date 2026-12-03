// Boards — card attachments.
//
// Files are kept on this Mac (lib/attachments.js); a card stores each one's
// name, size and file id, plus links. Synced copies of a card on other Macs
// list the files as "on another Mac". Add files with the Attachment button,
// by dropping them on a card (open or on the board), or by pasting an image
// into an open card. An image can be the card's cover.
//
// Loaded after app.js and uses its helpers (state, commit, popovers, …).
'use strict';

ICONS.clip = '<path d="M20 11.5l-7.8 7.8a5 5 0 01-7.1-7.1l8.5-8.5a3.3 3.3 0 014.7 4.7l-8.5 8.5a1.7 1.7 0 01-2.4-2.4l7.8-7.8"/>';
ICONS.link = '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>';
ICONS.external = '<path d="M14 4.5h5.5V10M19.5 4.5L11 13M17 14v5a1 1 0 01-1 1H6a1 1 0 01-1-1V9a1 1 0 011-1h5"/>';

const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i;
let localFiles = new Set();   // attachment files that exist on this Mac

const attUrl = (a, extra = '') => `/api/attachments/${encodeURIComponent(a.file)}${extra}`;
const isHere = a => a.kind === 'file' && localFiles.has(a.file);
const isImage = a => a.kind === 'file' && IMAGE_EXT.test(a.file);
function fmtSize(n) {
  if (!(n >= 0)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}
function extOf(name) { const m = /\.([a-z0-9]{1,5})$/i.exec(name || ''); return m ? m[1].toUpperCase() : 'FILE'; }

async function refreshLocalFiles() {
  try {
    const j = await (await fetch('/api/attachments')).json();
    localFiles = new Set(j.files || []);
  } catch { /* server restarting; keep what we know */ }
}

// ---------------------------------------------------------------- rendering (called from app.js)
/** The image cover for a card, if it has one that is on this Mac. */
function coverImage(card) {
  const a = card.coverAttachment && card.attachments.find(x => x.id === card.coverAttachment);
  return a && isHere(a) ? attUrl(a) : null;
}
function attachmentBadgeHTML(card) {
  const n = card.attachments.length;
  return n ? `<span class="badge" title="Attachments">${icon('clip', 14)} ${n}</span>` : '';
}
function attachmentsSectionHTML(card) {
  if (!card.attachments.length) return '';
  const rows = card.attachments.map(a => {
    if (a.kind === 'link') {
      let host = '';
      try { host = new URL(a.url).host; } catch { /* keep blank */ }
      return `<div class="att-row">
        <a class="att-thumb link" href="${esc(a.url)}" target="_blank" rel="noopener">${icon('link', 20)}</a>
        <div class="att-info">
          <a class="att-name" href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.name || a.url)} ${icon('external', 12)}</a>
          <div class="att-meta">${esc(host)} · added ${timeAgo(a.addedAt)}</div>
          <div class="att-links"><button data-action="att-delete" data-att-id="${a.id}">Remove</button></div>
        </div>
      </div>`;
    }
    const here = isHere(a);
    const thumb = here && isImage(a)
      ? `<img src="${attUrl(a)}" alt="" loading="lazy">`
      : `<span class="att-ext">${esc(extOf(a.name))}</span>`;
    const isCover = card.coverAttachment === a.id;
    return `<div class="att-row ${here ? '' : 'elsewhere'}">
      <button class="att-thumb" ${here ? `data-action="att-open" data-att-id="${a.id}" title="Open"` : 'disabled'}>${thumb}</button>
      <div class="att-info">
        ${here ? `<button class="att-name" data-action="att-open" data-att-id="${a.id}" title="Open in its app">${esc(a.name)}</button>` : `<span class="att-name">${esc(a.name)}</span>`}
        <div class="att-meta">${fmtSize(a.size)} · added ${timeAgo(a.addedAt)}${here ? '' : ' · <b>on another Mac</b>'}${isCover ? ' · Cover' : ''}</div>
        <div class="att-links">
          ${here ? `<a href="${attUrl(a, `?download&filename=${encodeURIComponent(a.name)}`)}" download="${esc(a.name)}">Download</a> •
            <button data-action="att-reveal" data-att-id="${a.id}">Show in Finder</button> •` : ''}
          ${here && isImage(a) ? `<button data-action="att-cover" data-att-id="${a.id}">${isCover ? 'Remove cover' : 'Make cover'}</button> •` : ''}
          <button data-action="att-delete" data-att-id="${a.id}">Remove</button>
        </div>
      </div>
    </div>`;
  }).join('');
  return `<section class="cm-section">
    <div class="cm-section-head"><span class="cm-icon">${icon('clip', 20)}</span><h3>Attachments</h3>
      <button class="btn" data-action="card-attach">Add</button></div>
    <div class="cm-section-body att-list">${rows}</div>
  </section>`;
}

// ---------------------------------------------------------------- adding
function newAttachment(fields) {
  return { id: uid(), kind: 'file', name: '', size: 0, file: '', url: '', addedAt: now(), ...fields };
}

/** Upload files and attach them to a card (by id, so a sync in between is fine). */
async function attachFiles(cardId, files) {
  files = [...files].filter(f => f && f.size >= 0);
  if (!files.length) return;
  const big = files.filter(f => f.size > 200 * 1024 * 1024);
  if (big.length) toast(`${big[0].name} is larger than 200 MB and wasn’t attached`);
  files = files.filter(f => f.size <= 200 * 1024 * 1024);
  if (!files.length) return;
  const progress = toast(files.length === 1 ? `Attaching ${files[0].name || 'image'}…` : `Attaching ${files.length} files…`);
  const added = [];
  for (const f of files) {
    const name = f.name || `Pasted image ${toDateInput(new Date())}.png`;
    try {
      const r = await fetch(`/api/attachments?name=${encodeURIComponent(name)}`, { method: 'POST', body: f });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || 'upload failed');
      localFiles.add(j.file);
      added.push(newAttachment({ name, size: j.size, file: j.file }));
    } catch (err) {
      toast(`Couldn’t attach ${name}: ${err.message}`);
    }
  }
  progress.remove();
  const loc = findCardAnywhere(cardId);
  if (!added.length || !loc) return;
  commit(() => {
    const card = loc.card;
    card.attachments.push(...added);
    const img = added.find(isImage);
    if (img && !card.coverAttachment && !card.cover) card.coverAttachment = img.id; // like Trello: first image becomes the cover
    for (const a of added) logActivity(card, `attached ${a.name}`);
  });
  toast(added.length === 1 ? `Attached ${added[0].name}` : `Attached ${added.length} files`);
}

function attachLink(card, url, name) {
  commit(() => {
    card.attachments.push(newAttachment({ kind: 'link', name: name || url, url }));
    logActivity(card, `attached ${name || url}`);
  });
}

function chooseFiles(cardId) {
  const input = document.createElement('input');
  input.type = 'file'; input.multiple = true; input.style.display = 'none';
  input.onchange = () => { const files = [...input.files]; input.remove(); attachFiles(cardId, files); };
  input.addEventListener('cancel', () => input.remove());
  document.body.appendChild(input);
  input.click();
}

function popAttach(anchor, card) {
  openPopover(anchor, 'Attach', body => {
    body.innerHTML = `<button class="btn btn-primary btn-block" data-f="files">${icon('clip')} Choose files…</button>
      <p class="md-hint" style="margin:6px 0 0">You can also drop files on a card, or paste an image into an open card. Files stay on this Mac.</p>
      <h4 class="pop-subtitle">Attach a link</h4>
      <label class="field"><span>Link</span><input class="pop-input" data-f="url" placeholder="https://…" autocomplete="off" spellcheck="false"></label>
      <label class="field"><span>Name (optional)</span><input class="pop-input" data-f="name" autocomplete="off"></label>
      <button class="btn btn-block" data-f="add-link">Attach link</button>`;
    body.querySelector('[data-f=files]').onclick = () => { closePopover(); chooseFiles(card.id); };
    const url = body.querySelector('[data-f=url]'), name = body.querySelector('[data-f=name]');
    const add = () => {
      let v = url.value.trim();
      if (!v) return url.focus();
      if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v;
      let ok = false;
      try { ok = ['http:', 'https:', 'mailto:'].includes(new URL(v).protocol); } catch { /* invalid */ }
      if (!ok) { url.setCustomValidity('Enter a web link'); url.reportValidity(); return; }
      closePopover();
      attachLink(card, v, name.value.trim());
    };
    body.querySelector('[data-f=add-link]').onclick = add;
    [url, name].forEach(i => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    url.oninput = () => url.setCustomValidity('');
  }, { key: 'attach-' + card.id });
}

// ---------------------------------------------------------------- actions
function attCtx(t) {
  const c = modalCtx();
  const a = c && c.card.attachments.find(x => x.id === t.dataset.attId);
  return a ? { ...c, a } : null;
}
async function attPost(a, what) {
  const r = await fetch(attUrl(a, `?do=${what}&filename=${encodeURIComponent(a.name)}`), { method: 'POST' }).catch(() => null);
  if (!r || !r.ok) toast('That file isn’t on this Mac anymore');
}
Object.assign(actions, {
  'card-attach': t => { const c = modalCtx(); popAttach(t, c.card); },
  'att-open': t => { const x = attCtx(t); if (x) attPost(x.a, 'open'); },
  'att-reveal': t => { const x = attCtx(t); if (x) attPost(x.a, 'reveal'); },
  'att-cover': t => {
    const x = attCtx(t);
    if (x) commit(() => { x.card.coverAttachment = x.card.coverAttachment === x.a.id ? null : x.a.id; });
  },
  'att-delete': t => {
    const x = attCtx(t);
    if (!x) return;
    confirmPop(t, 'Remove attachment?', `“${x.a.name || x.a.url}” will be removed from this card. You can undo this with ⌘Z.`, 'Remove', () => {
      commit(() => {
        x.card.attachments = x.card.attachments.filter(a => a.id !== x.a.id);
        if (x.card.coverAttachment === x.a.id) x.card.coverAttachment = null;
        logActivity(x.card, `removed ${x.a.name || x.a.url}`);
      });
    });
  },
});

// ---------------------------------------------------------------- drop & paste
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
function dropTargetCardId(e) {
  if (route().cardId && e.target.closest?.('.card-modal')) return route().cardId;
  return e.target.closest?.('.list-cards .card')?.dataset.cardId || null;
}
let dropHighlight = null;
function setDropHighlight(el) {
  if (dropHighlight === el) return;
  dropHighlight?.classList.remove('file-drop');
  dropHighlight = el;
  el?.classList.add('file-drop');
}
document.addEventListener('dragover', e => {
  if (drag || !hasFiles(e)) return;
  e.preventDefault(); // never let the window navigate to a dropped file
  const id = dropTargetCardId(e);
  e.dataTransfer.dropEffect = id ? 'copy' : 'none';
  setDropHighlight(id ? (e.target.closest('.card-modal') || e.target.closest('.list-cards .card')) : null);
});
document.addEventListener('dragleave', e => { if (!e.relatedTarget) setDropHighlight(null); });
document.addEventListener('drop', e => {
  if (drag || !hasFiles(e)) return;
  e.preventDefault();
  setDropHighlight(null);
  const id = dropTargetCardId(e);
  if (id) attachFiles(id, e.dataTransfer.files);
  else toast('Drop files on a card to attach them');
});
// Pasting files (e.g. a screenshot) into an open card attaches them.
document.addEventListener('paste', e => {
  const id = route().cardId;
  const files = [...(e.clipboardData?.files || [])];
  if (!id || !files.length || pop) return;
  e.preventDefault();
  attachFiles(id, files);
});

refreshLocalFiles().then(() => { if (state) render(); });
