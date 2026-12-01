/**
 * Boards Sync Server — one small file you host yourself.
 *
 * Runs as a Cloudflare Worker (with a D1 database bound as DB), or on any
 * computer with Node 22+ via node-server.js (which gives it a SQLite file).
 * See SETUP.md.
 *
 * It does two jobs:
 *   1. Board sync — stores one shared copy of your boards. Every Mac running
 *      Boards with your key pulls and pushes it; Boards merges changes itself.
 *   2. Report inbox — your apps and website POST bug reports / feature
 *      requests here (no key needed: they can only ADD reports). Boards
 *      collects them with the key and turns each into a card.
 *
 * Secret: BOARDS_KEY (wrangler secret put BOARDS_KEY, or the dashboard's
 * Variables and Secrets). Anyone with it can read and change your boards.
 *
 * Protocol — POST, JSON body (send it as text/plain so browsers skip the CORS
 * preflight). Same protocol as the Google Sheets script, so apps don't care
 * which server you use:
 *   { action: "report", app, type, title, details, email?, version?, os?, source?, ref? } → { ok, id }   public
 *   { action: "ping",    key }                       → { ok, service, sync, waiting, version }
 *   { action: "pending", key }                       → { ok, reports: [...] }        status "new"
 *   { action: "ack",     key, ids }                  → { ok, acked }                 marks "synced"
 *   { action: "pull",    key, sinceVersion? }        → { ok, version, state }   (state omitted if unchanged)
 *   { action: "push",    key, baseVersion, state }   → { ok, version }
 *                                                     | { ok: false, conflict: true, version, state }
 */

const SERVICE = 'boards-sync';
const LIMITS = { app: 80, title: 200, details: 10000, email: 200, version: 50, os: 100, source: 50, ref: 64 };
const MAX_REPORTS_PER_MINUTE = 30;
const MAX_PENDING_PER_REQUEST = 100;
const MAX_STATE_BYTES = 40 * 1024 * 1024;
const CHUNK = 500 * 1024; // D1 rows are limited to 2 MB; store big states in pieces

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

let schemaReady = null;
function ensureSchema(db) {
  if (!schemaReady) {
    schemaReady = (async () => {
      const statements = [
        `CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL, blob TEXT, parts INTEGER NOT NULL DEFAULT 0, updated_at TEXT)`,
        `INSERT OR IGNORE INTO meta (id, version, blob, parts, updated_at) VALUES (1, 0, NULL, 0, NULL)`,
        `CREATE TABLE IF NOT EXISTS state_parts (blob TEXT NOT NULL, idx INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (blob, idx))`,
        `CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, received TEXT NOT NULL, app TEXT, type TEXT, title TEXT, details TEXT, email TEXT, version TEXT, os TEXT, source TEXT, status TEXT NOT NULL DEFAULT 'new', synced_at TEXT, ref TEXT)`,
        `CREATE INDEX IF NOT EXISTS reports_status ON reports (status, received)`,
        `CREATE INDEX IF NOT EXISTS reports_ref ON reports (ref)`,
      ];
      for (const sql of statements) await db.prepare(sql).run();
    })().catch(err => { schemaReady = null; throw err; });
  }
  return schemaReady;
}

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...CORS } });

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (request.method === 'GET') return json({ ok: true, service: SERVICE });
    if (request.method !== 'POST') return json({ ok: false, error: 'Use POST' }, 405);
    if (!env.DB) return json({ ok: false, error: 'Server setup incomplete: bind a D1 database as "DB"' }, 500);

    let body;
    try {
      const text = await request.text();
      if (text.length > MAX_STATE_BYTES + 1024) return json({ ok: false, error: 'Request too large' }, 413);
      body = JSON.parse(text || '{}');
    } catch {
      return json({ ok: false, error: 'Invalid JSON' }, 400);
    }

    try {
      await ensureSchema(env.DB);
      const action = body.action || 'report';
      if (action === 'report') return json(await addReport(env.DB, body));

      if (!env.BOARDS_KEY) return json({ ok: false, error: 'Server setup incomplete: set the BOARDS_KEY secret' }, 500);
      if (!(await sameKey(body.key, env.BOARDS_KEY))) return json({ ok: false, error: 'Unauthorized: the secret key does not match' }, 401);

      switch (action) {
        case 'ping': {
          const m = await getMeta(env.DB);
          const w = await env.DB.prepare(`SELECT COUNT(*) AS n FROM reports WHERE status = 'new'`).first();
          return json({ ok: true, service: SERVICE, sync: true, waiting: w.n, version: m.version });
        }
        case 'pending': return json({ ok: true, reports: await listNew(env.DB) });
        case 'ack': return json({ ok: true, acked: await ack(env.DB, body.ids) });
        case 'pull': return await pull(env.DB, body);
        case 'push': return await push(env.DB, body);
        default: return json({ ok: false, error: 'Unknown action' }, 400);
      }
    } catch (err) {
      return json({ ok: false, error: String((err && err.message) || err) }, 500);
    }
  },
};

// ------------------------------------------------------------------ auth

async function sameKey(given, expected) {
  if (typeof given !== 'string' || !given) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(given)),
    crypto.subtle.digest('SHA-256', enc.encode(String(expected))),
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// ------------------------------------------------------------------ board sync

const getMeta = db => db.prepare(`SELECT version, blob, parts, updated_at FROM meta WHERE id = 1`).first();

async function readState(db, m) {
  if (!m.blob) return null;
  const { results } = await db.prepare(`SELECT data FROM state_parts WHERE blob = ? ORDER BY idx`).bind(m.blob).all();
  if (results.length !== m.parts) throw new Error('Stored boards are incomplete; try again');
  return results.map(r => r.data).join('');
}

/** Response with the state embedded as-is (it's already JSON). */
function stateResponse(m, data, extra = '') {
  const head = `{"ok":${extra ? 'false' : 'true'}${extra},"version":${m.version},"updatedAt":${JSON.stringify(m.updated_at)}`;
  return new Response(`${head},"state":${data || 'null'}}`, { headers: { 'Content-Type': 'application/json', ...CORS } });
}

async function pull(db, body) {
  const m = await getMeta(db);
  if (body.sinceVersion != null && Number(body.sinceVersion) === m.version) {
    return json({ ok: true, version: m.version, unchanged: true });
  }
  return stateResponse(m, await readState(db, m));
}

async function push(db, body) {
  const baseVersion = Number(body.baseVersion);
  if (!Number.isInteger(baseVersion) || baseVersion < 0) return json({ ok: false, error: 'baseVersion is required' }, 400);
  const s = body.state;
  if (!s || typeof s !== 'object' || !Array.isArray(s.boards)) return json({ ok: false, error: 'state must be a Boards state' }, 400);
  const data = JSON.stringify(s);
  if (data.length > MAX_STATE_BYTES) return json({ ok: false, error: 'Boards data is too large to sync' }, 413);

  const current = await getMeta(db);
  if (current.version !== baseVersion) return stateResponse(current, await readState(db, current), ',"conflict":true');

  // Write the new copy under a fresh id, then switch to it only if nobody else
  // pushed in the meantime (compare-and-swap on version).
  const blob = crypto.randomUUID();
  const parts = [];
  for (let i = 0; i < data.length; i += CHUNK) parts.push(data.slice(i, i + CHUNK));
  if (!parts.length) parts.push('');
  for (let i = 0; i < parts.length; i++) {
    await db.prepare(`INSERT INTO state_parts (blob, idx, data) VALUES (?, ?, ?)`).bind(blob, i, parts[i]).run();
  }
  const now = new Date().toISOString();
  const r = await db.prepare(`UPDATE meta SET version = version + 1, blob = ?, parts = ?, updated_at = ? WHERE id = 1 AND version = ?`)
    .bind(blob, parts.length, now, baseVersion).run();
  if (!r.meta || r.meta.changes !== 1) {
    await db.prepare(`DELETE FROM state_parts WHERE blob = ?`).bind(blob).run();
    const latest = await getMeta(db);
    return stateResponse(latest, await readState(db, latest), ',"conflict":true');
  }
  if (current.blob) await db.prepare(`DELETE FROM state_parts WHERE blob = ?`).bind(current.blob).run();
  return json({ ok: true, version: baseVersion + 1, updatedAt: now });
}

// ------------------------------------------------------------------ report inbox

const clean = (v, max) => (v == null ? '' : String(v)).replace(/\u0000/g, '').trim().slice(0, max);

function normalizeType(type) {
  const t = String(type || '').toLowerCase();
  if (/feat|request|idea|suggest|enhance/.test(t)) return 'Feature';
  if (/bug|crash|error|issue|broken|problem/.test(t)) return 'Bug';
  return 'Other';
}

async function addReport(db, b) {
  if (b.website) return { ok: true, id: 'ignored' }; // honeypot: bots fill it, people don't
  const r = {
    app: clean(b.app, LIMITS.app),
    type: normalizeType(b.type),
    title: clean(b.title, LIMITS.title),
    details: clean(b.details, LIMITS.details),
    email: clean(b.email, LIMITS.email),
    version: clean(b.version, LIMITS.version),
    os: clean(b.os, LIMITS.os),
    source: clean(b.source || 'app', LIMITS.source),
    ref: clean(b.ref, LIMITS.ref),
  };
  if (!r.app) return { ok: false, error: 'Missing "app"' };
  if (!r.title && !r.details) return { ok: false, error: 'Please include a title or some details' };
  if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) return { ok: false, error: 'That email address does not look right' };

  if (r.ref) {
    const existing = await db.prepare(`SELECT id FROM reports WHERE ref = ? LIMIT 1`).bind(r.ref).first();
    if (existing) return { ok: true, id: existing.id, duplicate: true };
  }
  const minuteAgo = new Date(Date.now() - 60000).toISOString();
  const recent = await db.prepare(`SELECT COUNT(*) AS n FROM reports WHERE received > ?`).bind(minuteAgo).first();
  if (recent.n >= MAX_REPORTS_PER_MINUTE) return { ok: false, error: 'Too many reports right now — please try again in a minute.' };

  const id = 'r_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  await db.prepare(`INSERT INTO reports (id, received, app, type, title, details, email, version, os, source, status, ref) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)`)
    .bind(id, new Date().toISOString(), r.app, r.type, r.title, r.details, r.email, r.version, r.os, r.source, r.ref).run();
  return { ok: true, id };
}

async function listNew(db) {
  const { results } = await db.prepare(
    `SELECT id, received, app, type, title, details, email, version, os, source FROM reports WHERE status = 'new' ORDER BY received LIMIT ?`
  ).bind(MAX_PENDING_PER_REQUEST).all();
  return results;
}

async function ack(db, ids) {
  if (!Array.isArray(ids) || !ids.length) return 0;
  const now = new Date().toISOString();
  let n = 0;
  for (const id of ids.slice(0, 500)) {
    const r = await db.prepare(`UPDATE reports SET status = 'synced', synced_at = ? WHERE id = ? AND status = 'new'`).bind(now, String(id)).run();
    n += (r.meta && r.meta.changes) || 0;
  }
  return n;
}
