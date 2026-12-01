# Boards

A Trello-style kanban app for the Mac. Everything runs locally, with no accounts, no outside cloud and no dependencies. You can also sync boards between Macs and people through a server **you** own: a free Cloudflare Worker, your own computer, NAS or VPS, or a Google Sheet.

## Download

Get **Boards-…-mac-arm64.zip** from the [latest release](https://github.com/pragmaticfoxstudio/Boards/releases/latest) (under **Assets**). Unzip it and drag **Boards** to Applications. It's signed and notarized, needs macOS 12 or later on Apple silicon, and nothing else needs to be installed.

## Giving Boards to someone

```bash
npm run release
```

This builds a self-contained `Boards.app`, signs it with your Developer ID, notarizes it with Apple and staples the ticket. The result is `dist/Boards-<version>-mac-arm64.zip` (about 37 MB). Inside the app are the server, the UI, the sync server kit and a copy of Node. The other person needs nothing installed and sees no security warning. No paths or details from your Mac are included.

- Signing uses the first "Developer ID Application" certificate in your keychain. Set `BOARDS_SIGN_ID` to use a different one.
- Notarizing uses the notarytool keychain profile `ACNOTARY`. Set `BOARDS_NOTARY_PROFILE` to use another, or create one with `xcrun notarytool store-credentials`.
- The bundled Node is re-signed with the JIT entitlements in [mac/node.entitlements](mac/node.entitlements). V8 needs them under the hardened runtime.
- `npm run dist` makes an unsigned zip instead. People who open it must approve it once: right-click → Open, or **Privacy & Security → Open Anyway**.

What to tell them:

1. Unzip it and drag **Boards** to Applications.
2. To share boards with you, send them an invite code (**Sync & inbox → Copy invite code**). They paste it into **Sync & inbox → Join**.

The build bundles the Node on your PATH, which is arm64 (Apple silicon). For Intel Macs too, make a universal Node and bundle it: `lipo -create node-arm64 node-x64 -output node-universal`, then `bash scripts/make-app.sh --sign --node ./node-universal`.

## Sync & report inbox

Open **Sync & inbox** from the home sidebar, **Board menu**, or **Boards → Sync & Inbox…** (⌘,).

- **Sync boards:** every Mac connected to the same server shares the same boards. Each Mac keeps a full local copy and works offline. Changes go out a moment after you make them, and other Macs' changes arrive within about 30 seconds. If two people edit at the same time, Boards merges the changes card by card and field by field.
- **Collect reports:** bug reports and feature requests that your apps and website send to the server become cards on each app's own board (the board named after the app, in its Bug Requests / Feature Requests lists). Reports from apps without a board go to a **Support Inbox** board.

Setting up a server: **Sync & inbox → Show server kit** opens the kit in Finder. Its guides are [integrations/sync-server/SETUP.md](integrations/sync-server/SETUP.md) (Cloudflare, self-hosted, Docker) and [integrations/google-sheets/SETUP.md](integrations/google-sheets/SETUP.md). The kit runs on its own: copy the `sync-server` folder anywhere, then deploy it or run it.

## Developing

- `npm start`: run in a browser at http://127.0.0.1:4747. Stop it with `npm run stop`.
- `npm run make-app:dev`: build and install a **dev** app that runs this folder with your own Node. Code changes show up with ⌘R; the server only needs restarting after server-side changes (quit and reopen).
- `npm run make-app -- --install`: build and install the self-contained app (ad-hoc signed). Rebuild after each change. Add `--sign` for a notarized build.
- `npm test`: end-to-end sync test. It starts a sync server and two Boards servers ("two Macs") and checks that concurrent edits merge.
- `npm run sync-server`: run the sync server locally (port 8787) for testing. `node integrations/google-sheets/dev-mock.js` runs the Google script against a fake sheet.
- **View → Reload** (⌘R) reloads the UI. Right-click → **Inspect Element** opens Safari's developer tools.

Building the app needs Xcode or the Command Line Tools (`xcode-select --install`).

## Data

Everything lives in `~/Library/Application Support/Boards/`:

| File | |
|---|---|
| `boards.json` | your boards, saved a moment after each change |
| `backups/` | a daily copy (last 30 days), plus a copy taken before a sync ever replaces this Mac's boards |
| `connection.json` | sync server URL and secret key (readable only by you) |
| `sync.json`, `sync-base.json` | sync bookkeeping: the last version agreed with the server |
| `server.log` | server log |

Environment overrides: `BOARDS_PORT` (default 4747), `BOARDS_DATA_DIR`.

## Features

- **Boards**: create with gradient or color backgrounds, rename (click the title), star, copy, delete, an "About" description, recent & starred menus. The home page shows starred boards, recently viewed boards and starred cards.
- **Lists**: add, rename (click the title), drag to reorder, copy, move to another board, sort, move or archive all cards, archive, delete.
- **Cards**: add (Enter keeps the composer open), drag between lists, quick edit (hover → pencil), cover colors, star, due dates with a complete toggle and overdue/due-soon badges, labels (click a label on a card to show or hide names), move or copy across boards, archive & restore, delete.
- **Card detail**: rename, Markdown description, multiple checklists with a progress bar, hide checked items, edit or delete items, comments (edit/delete) and an activity log.
- **Board tools**: filters (keyword, labels, due status, starred), label manager, archived items (cards & lists), global search across all boards.

## Keyboard

| Key | Action |
| --- | --- |
| `/` | Search |
| `n` | New card in the first list |
| `Esc` | Close popover / quick edit / card |
| `Enter` | Save title, add card/list/item |
| `⌘ Enter` | Save description or comment |
| `⌘ ,` | Sync & inbox (in the app) |

## Files

- `server.js`: tiny HTTP server (static files, `/api/state`, `/api/sync/*`). It only accepts requests from Boards itself.
- `lib/store.js`: boards.json with revisions, so UI saves and synced changes merge instead of overwriting each other
- `lib/sync.js`: board sync with the server; `lib/merge.js`: the three-way merge
- `lib/remote.js`: connection settings and the server protocol; `lib/inbox.js`: the report inbox
- `integrations/`: the server kit (`sync-server/` for Cloudflare and self-hosting, `google-sheets/`, `send-report.js` for apps)
- `public/`: the app (`index.html`, `styles.css`, `app.js`, `icon.svg`)
- `mac/main.swift`: the native Mac shell; `scripts/make-app.sh` builds `Boards.app`
- `test/sync.test.mjs`: end-to-end sync test
