#!/usr/bin/env node
// Runs the Boards Sync Server (worker.js) on your own computer, NAS, VPS or
// Docker — no Cloudflare needed. Needs Node 22.13 or newer; no npm install.
//
//   node node-server.mjs                 (listens on 0.0.0.0:8787)
//
// Settings (environment variables):
//   PORT            default 8787
//   HOST            default 0.0.0.0 (all interfaces)
//   BOARDS_DATA     folder for the database and key, default ./data
//   BOARDS_KEY      secret key; if unset one is generated once and kept in BOARDS_DATA/key.txt
//
// Data lives in BOARDS_DATA/boards-sync.sqlite. Back that file up.
// Put it behind HTTPS (Caddy, Cloudflare Tunnel, Tailscale…) if it's reachable
// from the internet: the key travels in each request.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { networkInterfaces } from 'node:os';
import worker from './worker.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const DATA = path.resolve(process.env.BOARDS_DATA || path.join(here, 'data'));
fs.mkdirSync(DATA, { recursive: true });

// ---- secret key
let key = process.env.BOARDS_KEY;
const keyFile = path.join(DATA, 'key.txt');
if (!key) {
  try { key = fs.readFileSync(keyFile, 'utf8').trim(); } catch { /* first run */ }
  if (!key) {
    key = crypto.randomBytes(24).toString('base64url');
    fs.writeFileSync(keyFile, key + '\n', { mode: 0o600 });
  }
}

// ---- a minimal D1-compatible wrapper around SQLite (just what worker.js uses)
const sqlite = new DatabaseSync(path.join(DATA, 'boards-sync.sqlite'));
sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
const DB = {
  prepare(sql) {
    let args = [];
    const stmt = {
      bind(...a) { args = a; return stmt; },
      async first() { return sqlite.prepare(sql).get(...args) ?? null; },
      async all() { return { results: sqlite.prepare(sql).all(...args), success: true }; },
      async run() { const r = sqlite.prepare(sql).run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
    };
    return stmt;
  },
};
const env = { DB, BOARDS_KEY: key };

// ---- Node http ⇄ fetch-style worker
http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks);
    const request = new Request(`http://${req.headers.host || 'localhost'}${req.url}`, { method: req.method, headers: req.headers, body });
    const response = await worker.fetch(request, env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: err.message }));
  }
}).listen(PORT, HOST, () => {
  console.log(`Boards Sync Server running on port ${PORT}`);
  console.log(`  Data:       ${DATA}`);
  console.log(`  Secret key: ${process.env.BOARDS_KEY ? '(from BOARDS_KEY)' : key}`);
  console.log('  Server URL to paste into Boards (use whichever address the other Macs can reach):');
  for (const ip of ['127.0.0.1', ...lanAddresses()]) console.log(`    http://${ip}:${PORT}/`);
});

function lanAddresses() {
  return Object.values(networkInterfaces()).flat()
    .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
}
