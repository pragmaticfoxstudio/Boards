// Boards — due-date reminders.
//
// The Mac app schedules a notification for each upcoming due date
// (mac/main.swift; timing under Boards → Due Date Reminders). This page tells
// it which cards have upcoming due dates whenever that set changes. In a plain
// browser there is no app to tell, and this does nothing.
//
// Loaded after app.js and uses its state.
'use strict';

let reminderSig = null;

function upcomingDueCards() {
  const soonest = Date.now() - 60 * 1000;          // the app drops anything already past
  const latest = Date.now() + 90 * 86400 * 1000;   // and only looks 90 days ahead
  const out = [];
  for (const b of state.boards) {
    for (const l of b.lists) {
      if (l.archived) continue;
      for (const c of l.cards) {
        if (!c.due || c.dueComplete || c.archived) continue;
        const t = Date.parse(c.due);
        if (!(t >= soonest && t <= latest)) continue;
        out.push({ boardId: b.id, cardId: c.id, title: c.title, board: b.title, list: l.title, due: new Date(t).toISOString() });
      }
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due)).slice(0, 200);
}

function syncReminders() {
  const handler = window.webkit?.messageHandlers?.reminders;
  if (!handler || !state) return;
  const items = upcomingDueCards();
  const sig = JSON.stringify(items);
  if (sig === reminderSig) return;
  reminderSig = sig;
  handler.postMessage(items);
}

// Cheap enough to check every few seconds; this also catches changes synced
// from another Mac. Only an actual change is sent to the app.
setInterval(syncReminders, 3000);
window.addEventListener('load', () => setTimeout(syncReminders, 500));
/** The app calls this after the reminder timing changes, to get a fresh list. */
window.resendReminders = () => { reminderSig = null; syncReminders(); };
