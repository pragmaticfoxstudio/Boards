/**
 * sendReport — drop-in helper for your apps (Avid panels, Electron, Node) and
 * website to send a bug report or feature request to the Boards report inbox.
 *
 *   import { sendReport } from './send-report.js';
 *   await sendReport(INBOX_URL, {
 *     app: 'FlowAgent', version: '0.1.1',
 *     type: 'bug',                      // 'bug' | 'feature' | anything else → "Other"
 *     title: 'Crash when exporting AAF',
 *     details: 'Steps to reproduce…',
 *     email: 'user@example.com',        // optional, lets you reply
 *   });
 *
 * INBOX_URL is your Boards server's URL: the Cloudflare Worker, your own
 * server, or the Google Apps Script web app (…/exec). It is safe to ship inside
 * apps: it can only ADD reports. Reading them needs the secret key, which lives
 * only in Boards — never put that key in an app.
 *
 * The body is sent as text/plain on purpose: that avoids a CORS preflight,
 * which Apps Script web apps cannot answer.
 */
export async function sendReport(inboxUrl, report, { timeoutMs = 15000 } = {}) {
  const payload = {
    action: 'report',
    source: 'app',
    os: detectOS(),
    ...report,
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(inboxUrl, {
      method: 'POST',
      body: JSON.stringify(payload), // no Content-Type header → text/plain
      redirect: 'follow',
      signal: controller.signal,
    });
    const body = await res.json();
    if (!body.ok) throw new Error(body.error || 'The report could not be sent');
    return body.id; // e.g. "r_8535049f9142" — show it to the user as a reference
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Sending timed out — please check your connection and try again');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function detectOS() {
  try {
    if (typeof process !== 'undefined' && process.platform) {
      const os = require('os'); // Node / Electron main
      return `${process.platform} ${os.release()}`;
    }
  } catch { /* browser */ }
  if (typeof navigator !== 'undefined') {
    return navigator.userAgentData?.platform || navigator.platform || navigator.userAgent;
  }
  return '';
}
