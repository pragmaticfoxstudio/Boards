# Boards

A Trello-style kanban app for the Mac. Everything runs locally, with no accounts, no outside cloud and no dependencies. You can also sync boards between Macs and people through a server **you** own: a free Cloudflare Worker, your own computer, NAS or VPS, or a Google Sheet.

## Download

Get **Boards-…-mac-universal.zip** from the [latest release](https://github.com/pragmaticfoxstudio/Boards/releases/latest) (under **Assets**). Unzip it and drag **Boards** to Applications. It's signed and notarized, runs on both Apple silicon and Intel Macs with macOS 12 or later, and nothing else needs to be installed.

## Sync & report inbox

Open **Sync & inbox** from the home sidebar, **Board menu**, or **Boards → Sync & Inbox…** (⌘,).

- **Sync boards:** every Mac connected to the same server shares the same boards. Each Mac keeps a full local copy and works offline. Changes go out a moment after you make them, and other Macs' changes arrive within about 30 seconds. If two people edit at the same time, Boards merges the changes card by card and field by field.
- **Collect reports:** bug reports and feature requests that your apps and website send to the server become cards on each app's own board (the board named after the app, in its Bug Requests / Feature Requests lists). Reports from apps without a board go to a **Support Inbox** board.

Setting up a server: **Sync & inbox → Show server kit** opens the kit in Finder. Its guides are [integrations/sync-server/SETUP.md](integrations/sync-server/SETUP.md) (Cloudflare, self-hosted, Docker) and [integrations/google-sheets/SETUP.md](integrations/google-sheets/SETUP.md). The kit runs on its own: copy the `sync-server` folder anywhere, then deploy it or run it.

## Data

Everything lives in `~/Library/Application Support/Boards/`:

| File | |
|---|---|
| `boards.json` | your boards, saved a moment after each change |
| `attachments/` | files attached to cards on this Mac. A file no card uses is deleted 30 days after it was removed |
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
- **Undo**: ⌘Z undoes the last 100 changes on this Mac, including deleted cards, lists and boards; ⌘⇧Z redoes. A change that another Mac has since edited on the same board can't be undone.
- **Dark mode**: follows the Mac's appearance, or pick one under **View → Appearance**.
- **Attachments**: add files to a card with **Attachment**, by dropping them on a card (open or on the board), or by pasting an image into an open card. Attach links too. Open a file in its Mac app, download it or show it in Finder, and make an image the card's cover. Files stay on the Mac that added them (up to 200 MB each). Synced copies of the card on other Macs list them as "on another Mac". A Trello import brings attachments in as links.
- **Due-date reminders**: Boards shows a Mac notification when a card is due. Pick the timing (off, at the due time, or 5 minutes to 1 day before) under **Boards → Due Date Reminders**. Click a reminder to open its card. Completed and archived cards don't remind, and macOS asks once for permission.
- **Export & import**: export a board from its **Board menu → Export…** as a Boards file (.json), a spreadsheet (.csv) or Markdown, or save every board at once with **Export all boards** on the home page. **Import…** on the home page reads a Boards file or a Trello board export (in Trello: board menu → Print, export and share → Export as JSON), with lists, cards, labels, checklists, due dates, covers and comments. Imports always become new boards, and ⌘Z undoes them.
- **Right-click menus**: right-click a board on the home page to open, star, rename, recolor, copy, export or delete it. Cards, list headers, the board background, attachments and links have their own menus. Text fields keep the usual Cut/Copy/Paste menu.
- **Board tools**: filters (keyword, labels, due status, starred), label manager, archived items (cards & lists), global search across all boards.

## Keyboard

Press `?` (or **Help → Keyboard Shortcuts**, ⌘/) to see these in the app. Card shortcuts act on the card under the pointer or the one picked with the arrow keys; with a card open, they act on that card.

| Key | Action |
| --- | --- |
| `↑` `↓` `←` `→` (`j` `k`) | Select a card |
| `Enter` | Open the selected card |
| `e` | Quick edit |
| `l` / `d` / `m` | Labels / due date / move |
| `Space` | Mark the due date complete or not |
| `s` | Star or unstar |
| `⇧↑` `⇧↓` | Move the card up or down in its list |
| `,` `.` | Move the card to the previous / next list |
| `c` | Archive |
| `n` | New card (in the selected card's list, else the first list) |
| `f` | Filters |
| `/` | Search |
| `Esc` | Close popover / quick edit / card, or clear the selection |
| `Enter` | Save title, add card/list/item |
| `⌘ Enter` | Save description or comment |
| `⌘ Z` / `⌘ ⇧ Z` | Undo / redo board changes (including deletes) |
| `⌘ ,` | Sync & inbox (in the app) |

## Files

- `server.js`: tiny HTTP server (static files, `/api/state`, `/api/sync/*`). It only accepts requests from Boards itself.
- `lib/store.js`: boards.json with revisions, so UI saves and synced changes merge instead of overwriting each other
- `lib/sync.js`: board sync with the server; `lib/merge.js`: the three-way merge
- `lib/attachments.js`: attachment files (upload, view, open, cleanup)
- `lib/remote.js`: connection settings and the server protocol; `lib/inbox.js`: the report inbox
- `integrations/`: the server kit (`sync-server/` for Cloudflare and self-hosting, `google-sheets/`, `send-report.js` for apps)
- `public/`: the app (`index.html`, `styles.css`, `app.js`, `transfer.js` for export & import, `keys.js` for keyboard shortcuts, `reminders.js` for due-date reminders, `attachments.js` for attachments, `contextmenu.js` for right-click menus, `icon.svg`)
- `mac/main.swift`: the native Mac shell; `scripts/make-app.sh` builds `Boards.app`
- `test/sync.test.mjs`: end-to-end sync test
