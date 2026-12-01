/**
 * Boards — Report Inbox (Google Apps Script)
 *
 * Turns a Google Sheet into a free, always-on Boards server:
 *   - Report inbox: your apps and website POST bug reports / feature requests
 *     here; Boards collects them with a secret key and turns each into a card.
 *   - Board sync: every Mac connected with the key shares the same boards. The
 *     shared copy lives in a hidden "BoardsSync" tab (don't edit it by hand).
 *
 * Prefer Cloudflare or your own server for heavy use: Google answers slowly
 * (a second or two per request), which is fine for a few people.
 *
 * Setup (see SETUP.md for screenshots-level detail):
 *   1. Create a Google Sheet → Extensions → Apps Script → paste this file.
 *   2. Run `setup` once (authorize when asked). Copy the secret key it logs.
 *   3. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.
 *   4. Paste the web app URL and the secret key into Boards → Report inbox.
 *
 * Protocol — every request is a POST with a JSON body (sent as text/plain so
 * browsers don't need a CORS preflight):
 *   { action: "report", app, type, title, details, email?, version?, os?, source?, ref? }  → { ok, id }   (public)
 *     `ref` is the sender's own reference for the report. Sending the same ref again
 *     returns the existing row's id instead of adding a duplicate, so senders can retry safely.
 *   { action: "ping",    key }               → { ok, waiting }                                     (Boards)
 *   { action: "pending", key }               → { ok, reports: [...] }  rows with Status "new"     (Boards)
 *   { action: "ack",     key, ids: [...] }   → { ok, acked }           marks rows "synced"        (Boards)
 *   { action: "pull",    key, sinceVersion? }      → { ok, version, state }  (state omitted if unchanged)
 *   { action: "push",    key, baseVersion, state } → { ok, version } | { ok: false, conflict: true, version, state }
 */

const SHEET_NAME = 'Reports';
const HEADERS = ['ID', 'Received', 'App', 'Type', 'Title', 'Details', 'Email', 'Version', 'OS', 'Source', 'Status', 'Synced At', 'Ref'];
const COL = HEADERS.reduce(function (o, h, i) { o[h] = i; return o; }, {}); // 0-based
const LIMITS = { app: 80, title: 200, details: 10000, email: 200, version: 50, os: 100, source: 50, ref: 64 };
const MAX_REPORTS_PER_MINUTE = 30;
const MAX_PENDING_PER_REQUEST = 100;
const SYNC_SHEET = 'BoardsSync';
const SYNC_CHUNK = 45000; // a cell holds up to 50,000 characters

// ------------------------------------------------------------------ setup

/** Run once from the Apps Script editor. Creates the sheet and a secret key. */
function setup() {
  getSheet_();
  syncSheet_();
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('BOARDS_KEY');
  if (!key) {
    key = newKey_();
    props.setProperty('BOARDS_KEY', key);
  }
  Logger.log('Setup complete.\n\nYour Boards secret key (paste into Boards → Report inbox):\n\n' + key);
  return key;
}

/** Run if the key ever leaks. Boards must then be given the new key. */
function rotateKey() {
  const key = newKey_();
  PropertiesService.getScriptProperties().setProperty('BOARDS_KEY', key);
  Logger.log('New Boards secret key:\n\n' + key);
  return key;
}

function newKey_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  } else {
    // Sheets made by an older version of this script lack newer columns (e.g. Ref): add their headers.
    const header = sh.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    if (header.some(function (h) { return !String(h); })) {
      const fixed = HEADERS.map(function (h, i) { return String(header[i]) || h; });
      sh.getRange(1, 1, 1, HEADERS.length).setValues([fixed]).setFontWeight('bold');
    }
  }
  return sh;
}

// ------------------------------------------------------------------ web app

function doGet() {
  return json_({ ok: true, service: 'boards-report-inbox' });
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Invalid JSON' });
  }
  const action = body.action || 'report';
  try {
    if (action === 'report') return json_(addReport_(body));
    if (!validKey_(body.key)) return json_({ ok: false, error: 'Unauthorized: the secret key does not match' });
    if (action === 'ping') return json_({ ok: true, service: 'boards-google-sheet', sync: true, waiting: listNew_().length, version: syncVersion_() });
    if (action === 'pull') return pull_(body);
    if (action === 'push') return push_(body);
    if (action === 'pending') return json_({ ok: true, reports: listNew_() });
    if (action === 'ack') return json_({ ok: true, acked: ack_(body.ids) });
    return json_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function validKey_(key) {
  const expected = PropertiesService.getScriptProperties().getProperty('BOARDS_KEY');
  return !!expected && typeof key === 'string' && key === expected;
}

// ------------------------------------------------------------------ board sync
// Hidden tab layout: A1 = version, B1 = last update, A2… = the boards JSON in
// pieces. Each piece starts with "~" so Sheets never treats it as a formula,
// number or quote-prefixed text.

function syncSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SYNC_SHEET);
  if (!sh) {
    sh = ss.insertSheet(SYNC_SHEET);
    sh.hideSheet();
  }
  return sh;
}

function syncVersion_() {
  const sh = syncSheet_();
  return sh.getLastRow() ? Number(cellText_(sh.getRange(1, 1).getValues()[0][0])) || 0 : 0;
}

function readSync_() {
  const sh = syncSheet_();
  const last = sh.getLastRow();
  if (!last) return { version: 0, updatedAt: null, data: null };
  const vals = sh.getRange(1, 1, last, 2).getValues();
  const pieces = vals.slice(1).map(function (r) { return cellText_(r[0]).slice(1); });
  return { version: Number(cellText_(vals[0][0])) || 0, updatedAt: cellText_(vals[0][1]) || null, data: pieces.length ? pieces.join('') : null };
}

function stateOut_(cur, conflict) {
  const head = '{"ok":' + (conflict ? 'false,"conflict":true' : 'true') + ',"version":' + cur.version + ',"updatedAt":' + JSON.stringify(cur.updatedAt);
  return ContentService.createTextOutput(head + ',"state":' + (cur.data || 'null') + '}').setMimeType(ContentService.MimeType.JSON);
}

function pull_(b) {
  if (b.sinceVersion != null && Number(b.sinceVersion) === syncVersion_()) {
    return json_({ ok: true, version: Number(b.sinceVersion), unchanged: true });
  }
  return stateOut_(readSync_(), false);
}

function push_(b) {
  const baseVersion = Number(b.baseVersion);
  if (!(baseVersion >= 0)) return json_({ ok: false, error: 'baseVersion is required' });
  if (!b.state || !Array.isArray(b.state.boards)) return json_({ ok: false, error: 'state must be a Boards state' });
  const data = JSON.stringify(b.state);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const cur = readSync_();
    if (cur.version !== baseVersion) return stateOut_(cur, true);
    const rows = [[String(baseVersion + 1), new Date().toISOString()]];
    for (let i = 0; i < data.length; i += SYNC_CHUNK) rows.push(['~' + data.slice(i, i + SYNC_CHUNK), '']);
    const sh = syncSheet_();
    sh.clearContents();
    const range = sh.getRange(1, 1, rows.length, 2);
    range.setNumberFormat('@');
    range.setValues(rows);
    return json_({ ok: true, version: baseVersion + 1, updatedAt: rows[0][1] });
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ actions

function clean_(value, max) {
  return (value == null ? '' : String(value)).replace(/\u0000/g, '').trim().slice(0, max);
}

function normalizeType_(type) {
  const t = String(type || '').toLowerCase();
  if (/feat|request|idea|suggest|enhance/.test(t)) return 'Feature';
  if (/bug|crash|error|issue|broken|problem/.test(t)) return 'Bug';
  return 'Other';
}

function addReport_(b) {
  if (b.website) return { ok: true, id: 'ignored' }; // honeypot field for website forms: bots fill it, people don't

  const r = {
    app: clean_(b.app, LIMITS.app),
    type: normalizeType_(b.type),
    title: clean_(b.title, LIMITS.title),
    details: clean_(b.details, LIMITS.details),
    email: clean_(b.email, LIMITS.email),
    version: clean_(b.version, LIMITS.version),
    os: clean_(b.os, LIMITS.os),
    source: clean_(b.source || 'app', LIMITS.source),
    ref: clean_(b.ref, LIMITS.ref),
  };
  if (!r.app) return { ok: false, error: 'Missing "app"' };
  if (!r.title && !r.details) return { ok: false, error: 'Please include a title or some details' };
  if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) return { ok: false, error: 'That email address does not look right' };

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = getSheet_();
    if (r.ref) {
      const existing = findByRef_(sh, r.ref);
      if (existing) return { ok: true, id: existing, duplicate: true };
    }

    // simple global rate limit so a script can't flood the sheet
    const cache = CacheService.getScriptCache();
    const bucket = 'rate_' + Math.floor(Date.now() / 60000);
    const count = Number(cache.get(bucket) || 0);
    if (count >= MAX_REPORTS_PER_MINUTE) return { ok: false, error: 'Too many reports right now — please try again in a minute.' };
    cache.put(bucket, String(count + 1), 120);

    const id = 'r_' + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
    const row = [id, new Date().toISOString(), r.app, r.type, r.title, r.details, r.email, r.version, r.os, r.source, 'new', '', r.ref];
    const range = sh.getRange(sh.getLastRow() + 1, 1, 1, row.length);
    range.setNumberFormat('@'); // plain text: user input starting with "=" is never run as a formula
    range.setValues([row]);
    return { ok: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

function findByRef_(sh, ref) {
  const last = sh.getLastRow();
  if (last < 2) return '';
  const ids = sh.getRange(2, COL.ID + 1, last - 1, 1).getValues();
  const refs = sh.getRange(2, COL.Ref + 1, last - 1, 1).getValues();
  for (let i = refs.length - 1; i >= 0; i--) {
    if (cellText_(refs[i][0]) === ref) return cellText_(ids[i][0]);
  }
  return '';
}

function cellText_(v) {
  return v instanceof Date ? v.toISOString() : String(v == null ? '' : v);
}

function listNew_() {
  const sh = getSheet_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  const values = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  const out = [];
  for (let i = 0; i < values.length && out.length < MAX_PENDING_PER_REQUEST; i++) {
    const v = values[i];
    if (cellText_(v[COL.Status]).trim().toLowerCase() !== 'new') continue;
    out.push({
      id: cellText_(v[COL.ID]),
      received: cellText_(v[COL.Received]),
      app: cellText_(v[COL.App]),
      type: cellText_(v[COL.Type]),
      title: cellText_(v[COL.Title]),
      details: cellText_(v[COL.Details]),
      email: cellText_(v[COL.Email]),
      version: cellText_(v[COL.Version]),
      os: cellText_(v[COL.OS]),
      source: cellText_(v[COL.Source]),
    });
  }
  return out;
}

function ack_(ids) {
  if (!Array.isArray(ids) || !ids.length) return 0;
  const want = {};
  ids.forEach(function (id) { want[String(id)] = true; });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = getSheet_();
    const last = sh.getLastRow();
    if (last < 2) return 0;
    const idVals = sh.getRange(2, COL.ID + 1, last - 1, 1).getValues();
    const statusRange = sh.getRange(2, COL.Status + 1, last - 1, 2); // Status + Synced At
    const status = statusRange.getValues();
    const now = new Date().toISOString();
    let n = 0;
    for (let i = 0; i < idVals.length; i++) {
      if (want[cellText_(idVals[i][0])] && cellText_(status[i][0]).trim().toLowerCase() === 'new') {
        status[i][0] = 'synced';
        status[i][1] = now;
        n++;
      }
    }
    if (n) {
      statusRange.setNumberFormat('@');
      statusRange.setValues(status);
    }
    return n;
  } finally {
    lock.releaseLock();
  }
}
