// Connection to a Boards sync server: the user's own Cloudflare Worker,
// self-hosted server, or Google Apps Script (see integrations/). All three
// speak the same tiny protocol: POST a JSON body with an `action` to one URL.
//
// Settings live in connection.json in the data folder (readable only by this
// user). Older versions kept them in inbox.json; that file is picked up once.
'use strict';

const fs = require('fs');
const path = require('path');

const TIMEOUT_MS = 30 * 1000;
const DEFAULTS = { url: '', key: '', syncBoards: true, inbox: true };

module.exports = function createRemote(dataDir) {
  const file = path.join(dataDir, 'connection.json');
  const legacy = path.join(dataDir, 'inbox.json');
  let config = load();

  function load() {
    try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* none yet */ }
    // Set up before board sync existed: keep it a report inbox until sync is switched on.
    try { return { ...DEFAULTS, syncBoards: false, ...JSON.parse(fs.readFileSync(legacy, 'utf8')) }; } catch { /* none */ }
    return { ...DEFAULTS };
  }
  function save() {
    fs.writeFileSync(file, JSON.stringify(config, null, 2), { mode: 0o600 });
  }

  /** Parse an invite code (from "Copy invite code") into { url, key }. */
  function parseInvite(code) {
    const raw = String(code || '').trim().replace(/^boards:/i, '');
    try {
      const j = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
      if (j && j.u && j.k) return { url: j.u, key: j.k };
    } catch { /* not an invite */ }
    return null;
  }

  async function call(action, extra = {}, { allowConflict = false } = {}) {
    if (!config.url || !config.key) throw new Error('Not connected to a sync server');
    let res;
    try {
      res = await fetch(config.url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, key: config.key, ...extra }),
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw new Error(err.name === 'TimeoutError' ? 'The sync server did not respond in time' : `Could not reach the sync server (${err.cause?.code || err.message})`);
    }
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); }
    catch { throw new Error(`Unexpected response from the server (HTTP ${res.status}). Check the URL${/script\.google/.test(config.url) ? ', and that the deployment\'s access is set to "Anyone"' : ''}.`); }
    if (body.ok) return body;
    if (allowConflict && body.conflict) return body;
    if (/unknown action/i.test(body.error || '') && (action === 'pull' || action === 'push')) {
      throw new Error('This server is too old to sync boards. Update it with the latest server kit (or turn off "Sync boards").');
    }
    throw new Error(body.error || 'Request failed');
  }

  return {
    get config() { return config; },
    configured: () => !!(config.url && config.key),
    parseInvite,
    invite: () => (config.url && config.key
      ? 'boards:' + Buffer.from(JSON.stringify({ u: config.url, k: config.key })).toString('base64url')
      : ''),
    call,

    /** Update settings. Returns true if the server (URL or key) changed. */
    set({ url, key, invite, syncBoards, inbox, clear }) {
      if (clear) { config = { ...DEFAULTS }; save(); return true; }
      const before = config.url + '\n' + config.key;
      if (invite && String(invite).trim()) {
        const inv = parseInvite(invite);
        if (!inv) throw new Error('That invite code is not valid. Copy it again from the Mac that set up sync.');
        ({ url, key } = inv);
      }
      if (url !== undefined) {
        url = String(url || '').trim();
        if (!/^https?:\/\/\S+$/.test(url)) throw new Error('Enter the server URL (it starts with https://)');
        config.url = url;
      }
      if (key && String(key).trim()) config.key = String(key).trim();
      if (typeof syncBoards === 'boolean') config.syncBoards = syncBoards;
      if (typeof inbox === 'boolean') config.inbox = inbox;
      save();
      return before !== config.url + '\n' + config.key;
    },
  };
};
