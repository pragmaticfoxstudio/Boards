#!/usr/bin/env node
// Local stand-in for the Google Apps Script web app, for development and testing.
// Runs the real Code.gs against an in-memory fake spreadsheet, so you can point
// Boards (and your apps' report buttons) at it without touching Google.
//
//   node integrations/google-sheets/dev-mock.js [port]      (default 4790)
//
// It prints a URL and secret key to paste into Boards → Report inbox.
// GET /__rows shows the fake sheet's contents as JSON.
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const vm = require('vm');
const crypto = require('crypto');

const PORT = Number(process.argv[2] || process.env.MOCK_PORT || 4790);

// ---- fake Google services -------------------------------------------------
function makeSheet() {
  const rows = []; // 2D array of strings
  const sheet = {
    rows,
    getLastRow: () => rows.length,
    appendRow: values => { rows.push(values.map(String)); },
    setFrozenRows() {},
    hideSheet() {},
    clearContents() { rows.length = 0; },
    getRange(row, col, numRows = 1, numCols = 1) {
      return {
        setFontWeight() { return this; },
        setNumberFormat() { return this; },
        getValues() {
          const out = [];
          for (let r = 0; r < numRows; r++) {
            const src = rows[row - 1 + r] || [];
            out.push(Array.from({ length: numCols }, (_, c) => src[col - 1 + c] ?? ''));
          }
          return out;
        },
        setValues(values) {
          values.forEach((vals, r) => {
            const target = rows[row - 1 + r] || (rows[row - 1 + r] = []);
            vals.forEach((v, c) => { target[col - 1 + c] = String(v); });
          });
          return this;
        },
      };
    },
  };
  return sheet;
}

const sheets = {};
const props = {};
const cache = {};
const context = vm.createContext({
  SpreadsheetApp: {
    getActiveSpreadsheet: () => ({
      getSheetByName: name => sheets[name] || null,
      insertSheet: name => (sheets[name] = makeSheet()),
    }),
  },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: k => (k in props ? props[k] : null),
      setProperty: (k, v) => { props[k] = String(v); },
    }),
  },
  CacheService: {
    getScriptCache: () => ({
      get: k => (cache[k] && cache[k].exp > Date.now() ? cache[k].v : null),
      put: (k, v, sec) => { cache[k] = { v: String(v), exp: Date.now() + sec * 1000 }; },
    }),
  },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: { getUuid: () => crypto.randomUUID() },
  Logger: { log: () => {} },
  ContentService: {
    MimeType: { JSON: 'application/json' },
    createTextOutput: content => ({ content, setMimeType() { return this; } }),
  },
});
vm.runInContext(fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8'), context, { filename: 'Code.gs' });
const key = context.setup();

// ---- HTTP front door (mirrors the web app URL) -----------------------------
http.createServer((req, res) => {
  const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...headers, 'Access-Control-Allow-Headers': '*' }); return res.end(); }
  if (req.method === 'GET' && req.url.startsWith('/__rows')) {
    res.writeHead(200, headers);
    return res.end(JSON.stringify(sheets.Reports ? sheets.Reports.rows : [], null, 2));
  }
  if (req.method === 'GET') { res.writeHead(200, headers); return res.end(context.doGet().content); }
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => {
    const out = context.doPost({ postData: { contents: Buffer.concat(chunks).toString('utf8') } });
    res.writeHead(200, headers);
    res.end(out.content);
  });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Mock report inbox running.\n  Web app URL: http://127.0.0.1:${PORT}/exec\n  Secret key:  ${key}\n  Sheet rows:  http://127.0.0.1:${PORT}/__rows`);
});
