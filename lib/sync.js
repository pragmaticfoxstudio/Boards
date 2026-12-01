// Board sync: keeps boards.json in step with the sync server, so several Macs
// (yours, or a team's) share the same boards.
//
// The server only stores { version, state } and refuses a push whose
// baseVersion is out of date. This Mac remembers the last state it and the
// server agreed on (sync-base.json). On a conflict it pulls, merges three ways
// (lib/merge.js) and pushes again. Display preferences (`prefs`) stay per Mac.
'use strict';

const fs = require('fs');
const path = require('path');
const { mergeStates, eq } = require('./merge');

const PULL_MS = 30 * 1000;
const PUSH_DELAY_MS = 1500;
const MAX_PUSH_TRIES = 5;

module.exports = function createSync({ dataDir, remote, store }) {
  const metaFile = path.join(dataDir, 'sync.json');
  const baseFile = path.join(dataDir, 'sync-base.json');
  let meta = readJson(metaFile) || { url: '', remoteVersion: null };
  let base = readJson(baseFile);
  const status = { lastSync: null, lastError: null, needsChoice: null };
  let choice = null; // 'merge' | 'replace' — answer to needsChoice
  let running = null, again = false, pushTimer = null;

  function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
  function saveMeta() { fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2)); }
  function setBase(state, version) {
    base = state;
    meta.remoteVersion = version;
    meta.url = remote.config.url;
    fs.writeFileSync(baseFile, JSON.stringify(state));
    saveMeta();
  }

  const enabled = () => remote.configured() && remote.config.syncBoards !== false;
  const strip = s => { if (!s) return s; const { prefs, ...rest } = s; return rest; };
  const local = () => strip(store.get().state);
  const hasBoards = s => !!(s && Array.isArray(s.boards) && s.boards.length);
  /** Write a synced state locally, keeping this Mac's display preferences. */
  function writeLocal(synced) {
    const prefs = store.get().state?.prefs;
    store.putFromSync(prefs ? { ...synced, prefs } : synced);
  }

  function reset() {
    meta = { url: '', remoteVersion: null };
    base = null;
    choice = null;
    Object.assign(status, { lastSync: null, lastError: null, needsChoice: null });
    try { fs.unlinkSync(baseFile); } catch { /* none */ }
    saveMeta();
  }

  async function push() {
    for (let tries = 0; tries < MAX_PUSH_TRIES; tries++) {
      const mine = local();
      if (!mine || eq(mine, base)) return;
      const res = await remote.call('push', { baseVersion: meta.remoteVersion || 0, state: mine }, { allowConflict: true });
      if (res.ok) { setBase(mine, res.version); continue; } // loop: maybe more edits arrived meanwhile
      // Someone else pushed first: merge their state with ours and try again.
      const merged = mergeStates(base, local(), res.state);
      setBase(res.state, res.version);
      if (!eq(merged, local())) writeLocal(merged);
    }
    throw new Error('Too many people are saving at once — will try again shortly');
  }

  async function firstSync() {
    const res = await remote.call('pull', {});
    const mine = local();
    if (!res.state || !hasBoards(res.state)) {
      // Empty server: this Mac's boards become the shared boards.
      setBase(res.state || { boards: [] }, res.version || 0);
      return;
    }
    if (!hasBoards(mine)) {
      writeLocal(res.state);
      setBase(res.state, res.version);
      return;
    }
    if (eq(mine, res.state)) { setBase(res.state, res.version); return; }
    if (!choice) {
      const count = s => s.boards.filter(b => !b.archived).length;
      status.needsChoice = { serverBoards: count(res.state), localBoards: count(mine) };
      return 'wait';
    }
    if (choice === 'replace') {
      store.backup('before-sync');
      writeLocal(res.state);
    } else {
      writeLocal(mergeStates(null, mine, res.state));
    }
    setBase(res.state, res.version);
    choice = null;
    status.needsChoice = null;
  }

  async function cycle() {
    if (meta.url !== remote.config.url) { reset(); meta.url = remote.config.url; saveMeta(); }
    if (meta.remoteVersion == null) {
      if ((await firstSync()) === 'wait') return;
    } else {
      const res = await remote.call('pull', { sinceVersion: meta.remoteVersion });
      if (res.state && res.version !== meta.remoteVersion) {
        const mine = local();
        const next = eq(mine, base) ? res.state : mergeStates(base, mine, res.state);
        setBase(res.state, res.version);
        if (!eq(next, local())) writeLocal(next);
      } else if (res.version < meta.remoteVersion) {
        // The server was reset or replaced: start over (asks before mixing boards).
        reset();
        if ((await firstSync()) === 'wait') return;
      }
    }
    await push();
  }

  function run() {
    if (!enabled()) return Promise.resolve();
    if (running) { again = true; return running; }
    running = (async () => {
      try {
        do {
          again = false;
          await cycle();
          status.lastSync = new Date().toISOString();
          status.lastError = null;
        } while (again);
      } catch (err) {
        status.lastError = err.message;
      } finally {
        running = null;
      }
    })();
    return running;
  }

  // Push soon after each change made in the UI.
  store.onChange(source => {
    if (source !== 'ui' || !enabled()) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(run, PUSH_DELAY_MS);
  });
  setInterval(run, PULL_MS).unref();
  run();

  return {
    run,
    reset,
    status: () => ({ enabled: enabled(), remoteVersion: meta.remoteVersion, ...status }),
    async choose(answer) {
      if (answer !== 'merge' && answer !== 'replace') throw new Error('Choose "merge" or "replace"');
      choice = answer;
      await run();
    },
  };
};
