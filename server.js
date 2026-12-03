#!/usr/bin/env node
// Boards — local Trello-style app server. Zero dependencies.
// Serves ./public and persists all data to a single JSON file.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const createRemote = require('./lib/remote');
const createInbox = require('./lib/inbox');
const createStore = require('./lib/store');
const createSync = require('./lib/sync');
const createAttachments = require('./lib/attachments');
const { execFile } = require('child_process');

const PORT = Number(process.env.BOARDS_PORT || 4747);
const HOST = '127.0.0.1';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = process.env.BOARDS_DATA_DIR ||
  path.join(os.homedir(), 'Library', 'Application Support', 'Boards');
const MAX_BODY = 50 * 1024 * 1024;
// The sync server kit (integrations/) ships inside the app; "Show server kit"
// copies it somewhere writable so people can deploy it from there.
const KIT_SRC = path.join(__dirname, 'integrations');
const KIT_DEST = path.join(DATA_DIR, 'Sync Server Kit');

fs.mkdirSync(DATA_DIR, { recursive: true });
const store = createStore(DATA_DIR);
const remote = createRemote(DATA_DIR);
const inbox = createInbox(remote);
const sync = createSync({ dataDir: DATA_DIR, remote, store });
const attachments = createAttachments(DATA_DIR);
try { attachments.prune(store.get().state); } catch (err) { console.error('attachment cleanup:', err.message); }

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readJson(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new Error('invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function connectionStatus() {
  const c = remote.config;
  return {
    configured: remote.configured(), url: c.url, hasKey: !!c.key,
    syncBoards: c.syncBoards !== false, inbox: c.inbox !== false,
    rev: store.get().rev,
    sync: sync.status(),
    reports: inbox.status(),
  };
}

function copyKit() {
  fs.rmSync(KIT_DEST, { recursive: true, force: true });
  fs.cpSync(KIT_SRC, KIT_DEST, { recursive: true });
  return KIT_DEST;
}

// Sync + report inbox routes. Errors come back as { ok: false, error }.
async function handleRemote(req, res, pathname) {
  try {
    const route = `${req.method} ${pathname}`;
    switch (route) {
      case 'GET /api/inbox/pending':
        return send(res, 200, { ok: true, reports: inbox.pending(), status: connectionStatus() });
      case 'GET /api/sync/status':
      case 'GET /api/inbox/status':
        return send(res, 200, { ok: true, status: connectionStatus() });
      case 'PUT /api/sync/config':
      case 'PUT /api/inbox/config': {
        const body = await readJson(req);
        const changed = remote.set(body);
        if (changed) { sync.reset(); inbox.reset(); }
        if (remote.configured()) {
          const t = await inbox.test(); // fails fast on a wrong URL or key
          await Promise.all([sync.run(), inbox.poll()]);
          return send(res, 200, { ok: true, server: t, status: connectionStatus() });
        }
        return send(res, 200, { ok: true, status: connectionStatus() });
      }
      case 'POST /api/sync/now':
      case 'POST /api/inbox/sync':
        await Promise.all([sync.run(), inbox.poll()]);
        return send(res, 200, { ok: true, reports: inbox.pending(), status: connectionStatus() });
      case 'POST /api/sync/choice':
        await sync.choose((await readJson(req)).choice);
        return send(res, 200, { ok: true, status: connectionStatus() });
      case 'GET /api/sync/invite':
        return send(res, 200, { ok: true, invite: remote.invite() });
      case 'POST /api/sync/kit':
        execFile('open', [copyKit()]);
        return send(res, 200, { ok: true, path: KIT_DEST });
      case 'POST /api/inbox/test':
        return send(res, 200, { ok: true, ...(await inbox.test()), status: connectionStatus() });
      case 'POST /api/inbox/ack': {
        const { ids } = await readJson(req);
        return send(res, 200, { ok: true, acked: await inbox.ack(ids), status: connectionStatus() });
      }
    }
    send(res, 404, { ok: false, error: 'not found' });
  } catch (err) {
    send(res, 400, { ok: false, error: err.message, status: connectionStatus() });
  }
}

// Attachments: upload (POST /api/attachments?name=…, raw body), list the files
// on this Mac, view or download one, and open it in its app or in Finder.
async function handleAttachments(req, res, pathname) {
  const q = new URL(req.url, 'http://x').searchParams;
  const name = decodeURIComponent(pathname.slice('/api/attachments/'.length));
  try {
    if (pathname === '/api/attachments' && req.method === 'POST') {
      const saved = await attachments.save(req, q.get('name'));
      return send(res, 200, { ok: true, ...saved });
    }
    if (pathname === '/api/attachments' && req.method === 'GET') {
      return send(res, 200, { ok: true, files: attachments.present() });
    }
    if (req.method === 'GET') {
      return attachments.serve(res, name, { download: q.has('download'), filename: q.get('filename') || '' });
    }
    if (req.method === 'POST' && (q.get('do') === 'open' || q.get('do') === 'reveal')) {
      const ok = attachments.open(name, { reveal: q.get('do') === 'reveal', filename: q.get('filename') || '' });
      return send(res, ok ? 200 : 404, ok ? { ok: true } : { ok: false, error: 'not on this Mac' });
    }
    send(res, 404, { ok: false, error: 'not found' });
  } catch (err) {
    if (!res.headersSent) send(res, 400, { ok: false, error: err.message });
  }
}

function serveStatic(req, res) {
  let urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (urlPath === '/' || !path.extname(urlPath)) urlPath = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, urlPath));
  if (!file.startsWith(PUBLIC_DIR)) return send(res, 403, { error: 'forbidden' });
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, { error: 'not found' });
    send(res, 200, data, MIME[path.extname(file)] || 'application/octet-stream');
  });
}

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');

  // Only this app may talk to the API: reject other hostnames (DNS rebinding)
  // and cross-site writes from other pages open in the browser.
  const allowedHosts = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
  if (!allowedHosts.includes(req.headers.host)) return send(res, 403, { ok: false, error: 'forbidden host' });
  const origin = req.headers.origin;
  if (req.method !== 'GET' && origin && !allowedHosts.some(h => origin === `http://${h}`)) {
    return send(res, 403, { ok: false, error: 'forbidden origin' });
  }

  if (pathname === '/api/health') return send(res, 200, { ok: true, app: 'boards' });
  if (pathname.startsWith('/api/inbox/') || pathname.startsWith('/api/sync/')) return void handleRemote(req, res, pathname);

  if (pathname.startsWith('/api/attachments')) return void handleAttachments(req, res, pathname);

  if (pathname === '/api/state' && req.method === 'GET') {
    const { state, rev } = store.get();
    return send(res, 200, { state, rev, dataFile: store.file });
  }

  // PUT for normal saves, POST for navigator.sendBeacon on window close
  if (pathname === '/api/state' && (req.method === 'PUT' || req.method === 'POST')) {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) { req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const state = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const baseRev = new URL(req.url, 'http://x').searchParams.get('rev');
        const out = store.putFromUI(state, baseRev);
        send(res, 200, { ok: true, savedAt: new Date().toISOString(), ...out });
      } catch (err) {
        send(res, 400, { error: err.message });
      }
    });
    return;
  }

  if (req.method === 'GET') return serveStatic(req, res);
  send(res, 405, { error: 'method not allowed' });
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use — Boards may already be running at http://${HOST}:${PORT}`);
    process.exit(2);
  }
  throw err;
});

server.listen(PORT, HOST, () => {
  console.log(`Boards running at http://${HOST}:${PORT}`);
  console.log(`Data file: ${store.file}`);
});
