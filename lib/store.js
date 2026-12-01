// The local boards.json, with a revision number.
//
// The UI and the sync engine both change the state. Each write bumps `rev`.
// The UI says which rev its copy came from; if something else (a sync from
// another Mac) wrote in the meantime, the two are merged instead of the UI
// overwriting what just arrived.
'use strict';

const fs = require('fs');
const path = require('path');
const { mergeStates } = require('./merge');

const KEEP_SNAPSHOTS = 30;

module.exports = function createStore(dataDir) {
  const file = path.join(dataDir, 'boards.json');
  const backupDir = path.join(dataDir, 'backups');
  fs.mkdirSync(backupDir, { recursive: true });

  let state = read();
  let rev = 1;
  const snapshots = new Map([[rev, JSON.stringify(state)]]);
  const listeners = [];

  function read() {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (err) {
      if (err.code !== 'ENOENT') console.error('Could not read data file:', err.message);
      return null;
    }
  }

  let lastBackupDay = null;
  function backupOncePerDay() {
    const day = new Date().toISOString().slice(0, 10);
    if (day === lastBackupDay || !fs.existsSync(file)) return;
    lastBackupDay = day;
    const target = path.join(backupDir, `boards-${day}.json`);
    if (!fs.existsSync(target)) fs.copyFileSync(file, target);
    const files = fs.readdirSync(backupDir).filter(f => /^boards-\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
    for (const f of files.slice(0, Math.max(0, files.length - 30))) fs.unlinkSync(path.join(backupDir, f));
  }

  function write(next, source) {
    backupOncePerDay();
    const json = JSON.stringify(next, null, 2);
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, json);
    fs.renameSync(tmp, file);
    state = next;
    rev++;
    snapshots.set(rev, JSON.stringify(next));
    for (const k of snapshots.keys()) { if (snapshots.size <= KEEP_SNAPSHOTS) break; snapshots.delete(k); }
    for (const fn of listeners) fn(source);
    return rev;
  }

  return {
    file,
    get: () => ({ state, rev }),
    onChange: fn => listeners.push(fn),

    /** A save from the UI, whose copy was based on `baseRev`. */
    putFromUI(incoming, baseRev) {
      if (!incoming || !Array.isArray(incoming.boards)) throw new Error('invalid state');
      const base = Number(baseRev);
      if (!base || base === rev || !state) return { rev: write(incoming, 'ui'), merged: false };
      // Something else wrote since the UI loaded: merge instead of overwriting.
      // (If the UI's snapshot is too old to know, its copy wins, as before sync existed.)
      const snap = snapshots.get(base);
      if (!snap) return { rev: write(incoming, 'ui'), merged: false };
      const merged = mergeStates(JSON.parse(snap), incoming, state);
      return { rev: write(merged, 'ui'), merged: true, state: merged };
    },

    /** A write from the sync engine. */
    putFromSync(next) { return write(next, 'sync'); },

    backup(label) {
      if (!fs.existsSync(file)) return null;
      const target = path.join(backupDir, `boards-${label}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
      fs.copyFileSync(file, target);
      return target;
    },
  };
};
