// Card attachments: files kept in <data dir>/attachments, one file per
// attachment, named by a random id. The boards only store each attachment's
// name, size and file id, so attachments stay on this Mac; synced copies of a
// card on other Macs show them as "on another Mac".
//
// Removing an attachment from a card leaves its file in place, so ⌘Z can bring
// it back. Files no card refers to are cleaned up after 30 days (prune).
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const MAX_SIZE = 200 * 1024 * 1024;
const KEEP_UNUSED_MS = 30 * 86400 * 1000;
const FILE_RE = /^[a-z0-9]{24}(\.[a-z0-9]{1,10})?$/;

const TYPES = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp',
  '.heic': 'image/heic', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.json': 'application/json',
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav',
  '.zip': 'application/zip',
};
// Shown inside the app; anything else (SVG, HTML…) is only offered as a download.
const INLINE = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf', '.txt', '.mp4', '.mov', '.mp3', '.m4a', '.wav']);

module.exports = function createAttachments(dataDir) {
  const dir = path.join(dataDir, 'attachments');
  fs.mkdirSync(dir, { recursive: true });

  const fileOf = name => {
    if (!FILE_RE.test(name)) return null;
    const p = path.join(dir, name);
    return fs.existsSync(p) ? p : null;
  };

  /** Save an uploaded file (streamed from `req`). Resolves to { file, size }. */
  function save(req, originalName) {
    return new Promise((resolve, reject) => {
      const ext = (path.extname(String(originalName || '')).toLowerCase().match(/^\.[a-z0-9]{1,10}$/) || [''])[0];
      const file = crypto.randomBytes(12).toString('hex') + ext;
      const tmp = path.join(dir, `.${file}.part`);
      const out = fs.createWriteStream(tmp, { mode: 0o600 });
      let size = 0, failed = false;
      const fail = err => {
        if (failed) return;
        failed = true;
        out.destroy();
        fs.rm(tmp, { force: true }, () => {});
        reject(err);
      };
      req.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_SIZE) { fail(new Error('file is larger than 200 MB')); req.destroy(); }
      });
      req.on('error', fail);
      out.on('error', fail);
      out.on('finish', () => {
        if (failed) return;
        fs.rename(tmp, path.join(dir, file), err => err ? fail(err) : resolve({ file, size }));
      });
      req.pipe(out);
    });
  }

  /** Serve a file. `download` forces a save instead of showing it. */
  function serve(res, name, { download = false, filename = '' } = {}) {
    const p = fileOf(name);
    if (!p) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"ok":false,"error":"not on this Mac"}'); }
    const ext = path.extname(name);
    const inline = !download && INLINE.has(ext);
    const safeName = String(filename || name).replace(/["\\\r\n]/g, '_');
    res.writeHead(200, {
      'Content-Type': inline ? TYPES[ext] || 'application/octet-stream' : 'application/octet-stream',
      'Content-Length': fs.statSync(p).size,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${safeName.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    });
    fs.createReadStream(p).pipe(res);
  }

  /** Open in the Mac's default app, or reveal it in Finder. Opens a copy named
   *  like the original, so the app shows a sensible title. */
  function open(name, { reveal = false, filename = '' } = {}) {
    const p = fileOf(name);
    if (!p) return false;
    if (reveal) { execFile('open', ['-R', p]); return true; }
    let target = p;
    const clean = String(filename).replace(/[/\\:\0]/g, '-').trim().slice(0, 200);
    if (clean) {
      const viewDir = path.join(dir, '.open', path.basename(name, path.extname(name)));
      fs.mkdirSync(viewDir, { recursive: true });
      target = path.join(viewDir, clean);
      fs.rmSync(target, { force: true });
      try { fs.linkSync(p, target); } catch { fs.copyFileSync(p, target); }
    }
    execFile('open', [target]);
    return true;
  }

  /** Which of these files exist on this Mac. */
  function present() {
    return fs.readdirSync(dir).filter(n => FILE_RE.test(n));
  }

  /** Delete files no card refers to that haven't been touched for 30 days. */
  function prune(state) {
    const used = new Set();
    for (const b of state?.boards || []) for (const l of b.lists || []) for (const c of l.cards || []) {
      for (const a of c.attachments || []) if (a.file) used.add(a.file);
    }
    const cutoff = Date.now() - KEEP_UNUSED_MS;
    const now = new Date();
    let removed = 0;
    for (const n of present()) {
      const p = path.join(dir, n);
      // A file's time = when a card last used it, so the 30 days count from its removal.
      if (used.has(n)) { try { fs.utimesSync(p, now, now); } catch { /* ignore */ } continue; }
      try { if (fs.statSync(p).mtimeMs < cutoff) { fs.rmSync(p); removed++; } } catch { /* gone already */ }
    }
    fs.rmSync(path.join(dir, '.open'), { recursive: true, force: true });
    return removed;
  }

  return { dir, save, serve, open, present, prune };
};
