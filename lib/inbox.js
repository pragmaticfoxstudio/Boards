// Report inbox: pulls bug reports / feature requests from the sync server
// (Cloudflare Worker, self-hosted server or Google Sheet) and hands them to
// the Boards UI.
//
// Flow: server polls for reports with status "new" → UI fetches them from
// /api/inbox/pending, creates cards and saves → UI calls /api/inbox/ack →
// server marks those reports "synced". Nothing is marked synced until the
// cards are safely saved, so a crash or network drop never loses a report (at
// worst Boards sees it again and skips it because the card exists).
'use strict';

const POLL_MS = 60 * 1000;

module.exports = function createInbox(remote) {
  let pending = [];
  const status = { lastSync: null, lastError: null, waiting: 0 };
  let polling = null;

  const enabled = () => remote.configured() && remote.config.inbox !== false;

  function poll() {
    if (!enabled()) return Promise.resolve();
    if (polling) return polling;
    polling = (async () => {
      try {
        const body = await remote.call('pending');
        pending = Array.isArray(body.reports) ? body.reports : [];
        status.waiting = pending.length;
        status.lastSync = new Date().toISOString();
        status.lastError = null;
      } catch (err) {
        status.lastError = err.message;
      } finally {
        polling = null;
      }
    })();
    return polling;
  }

  setInterval(poll, POLL_MS).unref();
  poll();

  return {
    status: () => ({ enabled: enabled(), ...status }),
    pending: () => (enabled() ? pending : []),
    poll,
    reset() {
      pending = [];
      Object.assign(status, { lastSync: null, lastError: null, waiting: 0 });
    },
    async test() {
      const body = await remote.call('ping');
      return { waiting: body.waiting, server: body.service || '', sync: body.sync !== false && body.service !== 'boards-report-inbox' };
    },
    async ack(ids) {
      if (!Array.isArray(ids) || !ids.length) return 0;
      const body = await remote.call('ack', { ids: ids.map(String) });
      const done = new Set(ids.map(String));
      pending = pending.filter(r => !done.has(String(r.id)));
      status.waiting = pending.length;
      return body.acked;
    },
  };
};
