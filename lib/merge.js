// Three-way merge for Boards state.
//
// Sync servers are dumb version-checked stores; all conflict handling happens
// here, on each Mac. Given the last state both sides agreed on (base), this
// Mac's state (local) and the server's state (remote), produce one state that
// keeps both sides' changes:
//
//   - objects merge key by key, recursively
//   - arrays of objects with an `id` (boards, lists, cards, labels, checklist
//     items, comments…) merge item by item, so two people adding cards to the
//     same list both keep their cards
//   - a delete wins over "unchanged", an edit wins over a delete
//   - when both sides changed the very same value, this Mac's change wins
//
// fixBoards() then cleans up what a generic merge can't know about: a card
// moved on one Mac while edited on another, two Macs importing the same
// report, or two Support Inbox boards created at once.
'use strict';

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasId = v => isObj(v) && (typeof v.id === 'string' || typeof v.id === 'number');
const isIdArray = v => Array.isArray(v) && v.every(hasId);

function eq(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!eq(a[i], b[i])) return false;
    return true;
  }
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!Object.prototype.hasOwnProperty.call(b, k) || !eq(a[k], b[k])) return false;
  return true;
}

function merge3(base, local, remote) {
  if (eq(local, remote)) return local;
  if (base !== undefined && eq(base, local)) return remote;
  if (base !== undefined && eq(base, remote)) return local;

  if (isObj(local) && isObj(remote)) {
    const b = isObj(base) ? base : {};
    const out = {};
    const keys = [...Object.keys(local), ...Object.keys(remote).filter(k => !(k in local))];
    for (const k of keys) {
      const inL = k in local, inR = k in remote, inB = k in b;
      if (inL && inR) out[k] = merge3(inB ? b[k] : undefined, local[k], remote[k]);
      else if (inL) { if (!(inB && eq(b[k], local[k]))) out[k] = local[k]; } // remote deleted it
      else if (!(inB && eq(b[k], remote[k]))) out[k] = remote[k];            // local deleted it
    }
    return out;
  }

  if (isIdArray(local) && isIdArray(remote) && (base === undefined || isIdArray(base))) {
    return mergeIdArray(base || [], local, remote);
  }
  return local; // true conflict on a plain value: this Mac wins
}

function mergeIdArray(base, local, remote) {
  const B = new Map(base.map(x => [x.id, x]));
  const L = new Map(local.map(x => [x.id, x]));
  const R = new Map(remote.map(x => [x.id, x]));
  const kept = new Map();
  for (const id of new Set([...L.keys(), ...R.keys()])) {
    const inB = B.has(id), inL = L.has(id), inR = R.has(id);
    if (inL && inR) kept.set(id, merge3(inB ? B.get(id) : undefined, L.get(id), R.get(id)));
    else if (inL) { if (!(inB && eq(B.get(id), L.get(id)))) kept.set(id, L.get(id)); }
    else if (!(inB && eq(B.get(id), R.get(id)))) kept.set(id, R.get(id));
  }

  // Order: if this Mac reordered the items, its order wins; otherwise the server's.
  const ids = arr => arr.map(x => x.id);
  const relOrder = (a, b) => { const s = new Set(b); return a.filter(id => s.has(id)); };
  const lIds = ids(local), rIds = ids(remote), bIds = ids(base);
  const localReordered = !eq(relOrder(bIds, lIds), relOrder(lIds, bIds));
  const [first, second] = localReordered ? [lIds, rIds] : [rIds, lIds];
  const order = first.filter(id => kept.has(id));
  const placed = new Set(order);
  second.forEach((id, i) => {
    if (!kept.has(id) || placed.has(id)) return;
    let at = 0; // insert after the nearest earlier neighbour from its own side
    for (let j = i - 1; j >= 0; j--) {
      const p = order.indexOf(second[j]);
      if (p >= 0) { at = p + 1; break; }
    }
    order.splice(at, 0, id);
    placed.add(id);
  });
  return order.map(id => kept.get(id));
}

/** Clean up duplicates a generic merge can produce. `local` is this Mac's pre-merge state. */
function fixBoards(state, local) {
  if (!state || !Array.isArray(state.boards)) return state;
  const where = new Map(); // id → "boardId/listId" in local, to decide which copy of a moved item to keep
  for (const b of (local && local.boards) || []) {
    where.set(b.id, '');
    for (const l of b.lists || []) {
      where.set(l.id, b.id);
      for (const c of l.cards || []) where.set(c.id, `${b.id}/${l.id}`);
    }
  }

  // Two Support Inbox boards (created on two Macs at once): fold the extras into the first.
  const inboxes = state.boards.filter(b => b && b.inbox);
  if (inboxes.length > 1) {
    const [keep, ...extra] = inboxes;
    for (const x of extra) {
      for (const l of x.lists || []) {
        const target = (keep.lists || []).find(k => l.role && k.role === l.role && !k.archived)
          || (keep.lists || []).find(k => k.title === l.title);
        if (target) target.cards = [...(target.cards || []), ...(l.cards || [])];
        else (keep.lists = keep.lists || []).push(l);
      }
      for (const lab of x.labels || []) {
        if (!(keep.labels || []).some(k => k.id === lab.id)) (keep.labels = keep.labels || []).push(lab);
      }
    }
    state.boards = state.boards.filter(b => !extra.includes(b));
  }

  // A list or card that exists twice (moved here, edited there): keep one copy.
  const pick = (occurrences, place) => {
    const want = where.get(occurrences[0].item.id);
    return occurrences.find(o => o.place === want) || occurrences[0];
  };
  const lists = new Map();
  for (const b of state.boards) for (const l of b.lists || []) {
    if (!lists.has(l.id)) lists.set(l.id, []);
    lists.get(l.id).push({ item: l, owner: b, place: b.id });
  }
  for (const occ of lists.values()) if (occ.length > 1) {
    const keep = pick(occ);
    for (const o of occ) if (o !== keep) o.owner.lists = o.owner.lists.filter(x => x !== o.item);
  }
  const cards = new Map();
  const reports = new Map();
  for (const b of state.boards) for (const l of b.lists || []) for (const c of l.cards || []) {
    if (!cards.has(c.id)) cards.set(c.id, []);
    cards.get(c.id).push({ item: c, owner: l, place: `${b.id}/${l.id}` });
  }
  for (const occ of cards.values()) {
    const keep = occ.length > 1 ? pick(occ) : occ[0];
    for (const o of occ) if (o !== keep) o.owner.cards = o.owner.cards.filter(x => x !== o.item);
    // The same report imported on two Macs gets two different card ids: keep the first.
    const rid = keep.item.reportId;
    if (rid) {
      if (reports.has(rid)) keep.owner.cards = keep.owner.cards.filter(x => x !== keep.item);
      else reports.set(rid, keep);
    }
  }
  return state;
}

/** Merge and clean up in one step. Never mutates its inputs. */
function mergeStates(base, local, remote) {
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const merged = clone(merge3(base === null ? undefined : base, local, remote));
  return fixBoards(merged, local);
}

module.exports = { merge3, mergeStates, fixBoards, eq };
