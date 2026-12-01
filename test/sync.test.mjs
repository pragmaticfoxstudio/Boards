// End-to-end sync test: a sync server and two Boards servers ("two Macs").
//   npm test
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'boards-test-'));
const port = 20000 + Math.floor(Math.random() * 20000);
const A = `http://127.0.0.1:${port}`, B = `http://127.0.0.1:${port + 1}`, SRV = `http://127.0.0.1:${port + 2}/`;
const procs = [
  spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'integrations/sync-server/node-server.mjs'], { cwd: root, env: { ...process.env, BOARDS_DATA: path.join(tmp, 'srv'), BOARDS_KEY: 'k1', PORT: port + 2, HOST: '127.0.0.1' } }),
  spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, BOARDS_PORT: port, BOARDS_DATA_DIR: path.join(tmp, 'A') } }),
  spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, BOARDS_PORT: port + 1, BOARDS_DATA_DIR: path.join(tmp, 'B') } }),
];
const cleanup = () => { procs.forEach(p => p.kill()); fs.rmSync(tmp, { recursive: true, force: true }); };
process.on('exit', cleanup);
await new Promise(r => setTimeout(r, 1200));

const j = async (base, path, opts={}) => { const r = await fetch(base+path, {...opts, headers:{'Content-Type':'application/json', Origin: base}}); return r.json(); };
const get = b => j(b,'/api/state');
const put = (b, st, rev) => j(b, `/api/state?rev=${rev}`, {method:'PUT', body: JSON.stringify(st)});
const cfg = (b, body) => j(b, '/api/sync/config', {method:'PUT', body: JSON.stringify(body)});
const now = b => j(b, '/api/sync/now', {method:'POST'});
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const assert = (c,m) => { if(!c) { console.log('FAIL', m); process.exitCode=1 } else console.log('ok  ', m); };
const mk = (id, title, cards=[]) => ({id, title, lists:[{id:id+'L', title:'To Do', cards: cards.map(c=>({id:c, title:c}))}]});

// A has boards, B has its own seed board
let a = await put(A, {version:1, boards:[mk('a1','Alpha',['c1','c2'])], prefs:{labelsExpanded:true}}, 0);
let b = await put(B, {version:1, boards:[mk('w','Welcome',['x'])], prefs:{labelsExpanded:false}}, 0);
let r = await cfg(A, {url:SRV, key:'k1'});
assert(r.ok && r.status.sync.lastError==null, 'A connects ' + (r.error||r.status.sync.lastError||''));
const inv = (await j(A,'/api/sync/invite')).invite;
assert(inv.startsWith('boards:'), 'invite code');
r = await cfg(B, {invite: inv});
assert(r.status.sync.needsChoice && r.status.sync.needsChoice.serverBoards===1, 'B asked to choose');
r = await j(B,'/api/sync/choice',{method:'POST', body: JSON.stringify({choice:'replace'})});
let sb = await get(B);
assert(sb.state.boards.length===1 && sb.state.boards[0].id==='a1', 'B replaced with server boards');
assert(sb.state.prefs.labelsExpanded===false, 'B keeps its own prefs');

// concurrent edits: A renames card c1 + adds c3, B moves c2 to a new list and adds board
let sa = await get(A); sb = await get(B);
const ea = structuredClone(sa.state); ea.boards[0].lists[0].cards[0].title='C1 renamed'; ea.boards[0].lists[0].cards.push({id:'c3',title:'c3'});
const eb = structuredClone(sb.state); const c2 = eb.boards[0].lists[0].cards.splice(1,1)[0]; eb.boards[0].lists.push({id:'L2',title:'Doing',cards:[c2]}); eb.boards.push(mk('b2','Beta'));
await put(A, ea, sa.rev); await put(B, eb, sb.rev);
await now(A); await now(B); await now(A);
sa = await get(A); sb = await get(B);
const strip = s => { const {prefs, ...x} = s; return JSON.stringify(x); };
assert(strip(sa.state)===strip(sb.state), 'A and B converge');
const board = sa.state.boards.find(x=>x.id==='a1');
assert(board.lists[0].cards.map(c=>c.id).join()==='c1,c3' && board.lists[0].cards[0].title==='C1 renamed', 'A edits kept');
assert(board.lists[1] && board.lists[1].cards[0].id==='c2', 'B move kept');
assert(sa.state.boards.some(x=>x.id==='b2'), 'B new board kept');

// moved on A while edited on B -> single card
sa = await get(A); sb = await get(B);
const ma = structuredClone(sa.state); const bA=ma.boards.find(x=>x.id==='a1'); const cc=bA.lists[0].cards.shift(); bA.lists[1].cards.push(cc);
const mb = structuredClone(sb.state); mb.boards.find(x=>x.id==='a1').lists[0].cards[0].description='edited on B';
await put(A, ma, sa.rev); await put(B, mb, sb.rev);
await now(A); await now(B); await now(A);
sa = await get(A); sb = await get(B);
const all = sa.state.boards.flatMap(b=>b.lists.flatMap(l=>l.cards)).filter(c=>c.id==='c1');
assert(all.length===1, 'moved+edited card not duplicated (count '+all.length+')');
assert(strip(sa.state)===strip(sb.state), 'converge again');

// UI stale write: UI on A with old rev while sync wrote -> merge, no loss
sa = await get(A);
const staleRev = sa.rev; const staleState = structuredClone(sa.state);
sb = await get(B); const nb = structuredClone(sb.state); nb.boards.push(mk('b3','Gamma')); await put(B, nb, sb.rev); await now(B); await now(A);
staleState.boards[0].title='Alpha!';
r = await put(A, staleState, staleRev);
assert(r.merged === true, 'stale UI save merged');
sa = await get(A);
assert(sa.state.boards.some(x=>x.id==='b3') && sa.state.boards.find(x=>x.id==='a1').title==='Alpha!', 'both changes present after stale save');
// delete
await now(A); await now(B);
sb = await get(B); const db_ = structuredClone(sb.state); db_.boards = db_.boards.filter(x=>x.id!=='b3'); await put(B, db_, sb.rev); await now(B); await now(A);
sa = await get(A);
assert(!sa.state.boards.some(x=>x.id==='b3'), 'delete syncs');
// reports
await fetch(SRV, {method:'POST', body: JSON.stringify({action:'report', app:'Alpha', type:'bug', title:'Crash'})});
await now(A);
const p = await j(A,'/api/inbox/pending');
assert(p.reports.length===1, 'report visible to A');
console.log(process.exitCode ? 'Some checks failed' : 'All sync checks passed');
process.exit();
