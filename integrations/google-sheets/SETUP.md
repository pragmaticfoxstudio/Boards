# Google Sheets setup

A Google Sheet can act as your Boards server, with no server to run. It does both jobs: **board sync** between Macs, and the **report inbox**. Each request takes Google a second or two, so it suits one person or a small team. For anything bigger, use the [sync server](../sync-server/SETUP.md) on Cloudflare or your own machine.

**Board sync:** the shared copy of your boards is kept in a hidden **BoardsSync** tab. Don't edit or delete it.

**Report inbox:** bug reports and feature requests from your apps and website go into a Google Sheet. Boards on your Mac collects them every minute and turns each one into a card on the board named after the report's `app` (e.g. a report from `BinCraft` goes to the **BinCraft** board, in **Bug Requests** or **Feature Requests**, created if missing). Reports from apps without their own board go to the **Support Inbox** board.

```
App / website ──POST──▶ Google Apps Script web app ──▶ "Reports" sheet (Status: new)
                                    ▲
Boards (your Mac) ── every minute, with secret key ──┘ → cards on the app's board → row marked "synced"
```

Reports wait safely in the sheet while your Mac is off. A row is only marked `synced` after its card has been saved, and Boards never creates the same report twice.

## One-time setup (about 5 minutes)

1. **Create the sheet.** Go to [sheets.new](https://sheets.new) and name it something like "Boards Report Inbox".
2. **Add the script.** Choose **Extensions → Apps Script**. Delete the starter code, paste in all of [`Code.gs`](Code.gs), and save (⌘S).
3. **Run setup.** Pick `setup` from the function menu at the top and click **Run**. Google asks you to authorize the script: choose your account, then **Advanced → Go to … (unsafe) → Allow**. The warning appears because the script is yours and unverified. When it finishes, open **Execution log** and copy the **secret key** it printed. This creates a **Reports** tab in the sheet.
4. **Deploy it as a web app.** Choose **Deploy → New deployment** → gear icon → **Web app**:
   - *Execute as:* **Me**
   - *Who has access:* **Anyone** (required so apps can send reports without signing in; anyone can only *add* reports)
   - Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
5. **Connect Boards.** In Boards, click **Sync & inbox** in the home sidebar (or **Board menu → Sync & inbox…**). Paste the URL and secret key, then click **Connect**. You should see "Connected".

The secret key is stored only on your Mac, in `~/Library/Application Support/Boards/connection.json`. Never put it in an app or on the website. To add other Macs or people, use **Sync & inbox → Copy invite code**.

### Updating the script later
After pasting in a new `Code.gs` (for example to get board sync, if your sheet was set up with an older version), choose **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. This keeps the same URL. Choosing "New deployment" instead would create a new URL.

### If the key leaks
Run `rotateKey` in the Apps Script editor, then paste the new key into Boards. Apps don't need to change.

## Sending reports

The web app URL is the only thing your apps and website need.

**From an app (Avid panel, Electron, Node):** use [`send-report.js`](../send-report.js):

```js
import { sendReport } from './send-report.js';
const id = await sendReport(INBOX_URL, {
  app: 'FlowAgent', version: '0.1.1', type: 'bug',
  title: 'Crash when exporting AAF', details: 'Steps…', email: 'user@example.com',
});
```

**From a website form:** send a POST with the JSON as plain text. Don't set a `Content-Type` header; that way the browser skips a preflight check that Apps Script can't answer. Add a hidden `website` field as a spam trap: bots fill it in and those reports are silently dropped.

```html
<form id="report">
  <select name="type"><option value="bug">Bug</option><option value="feature">Feature request</option></select>
  <input name="title" required> <textarea name="details"></textarea> <input name="email" type="email">
  <input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px">
  <button>Send</button>
</form>
<script>
document.getElementById('report').onsubmit = async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  const res = await fetch(INBOX_URL, { method: 'POST', body: JSON.stringify({ action: 'report', app: 'FlowAgent', source: 'website', ...data }) });
  const out = await res.json();
  alert(out.ok ? 'Thanks — we got it!' : out.error);
};
</script>
```

### Report fields

| Field | Required | Notes |
|---|---|---|
| `app` | yes | Picks the board: the board with the same name as the app. With no such board the card goes to Support Inbox with an app label |
| `type` | no | `bug` → Bug Requests (Support Inbox: 🐞 New Bugs), `feature` → Feature Requests (Support Inbox: 💡 Feature Requests), anything else → the bugs list with an "Other" label |
| `title` | title or details | Up to 200 characters |
| `details` | title or details | Up to 10,000 characters, Markdown supported |
| `email` | no | Lets you reply to the person |
| `version`, `os`, `source` | no | Shown on the card |
| `ref` | no | Your own reference for the report (up to 64 characters). Sending the same `ref` again returns the existing report's id instead of adding a duplicate, so it's safe to retry |

Limits: 30 reports per minute in total, to stop floods. Text is stored as plain text, so input like `=FORMULA()` is never run as a formula in the sheet.

## Testing without Google

`node integrations/google-sheets/dev-mock.js` runs the real `Code.gs` against a fake in-memory sheet at `http://127.0.0.1:4790/exec`, and prints a test key. Point Boards or an app's report button at it to try things out. `http://127.0.0.1:4790/__rows` shows what's in the fake sheet.
