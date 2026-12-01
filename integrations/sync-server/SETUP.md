# Boards Sync Server — setup

One small server that you own. It lets:

- **several Macs share the same boards**: yours, or your team's. Everyone connected with the key sees the same boards, and changes show up within about 30 seconds.
- **your apps and website send bug reports and feature requests**, which turn into cards (see [`../send-report.js`](../send-report.js)).

Pick **one** way to run it. They all speak the same protocol, so you can switch later.

| Option | Cost | Needs | Best for |
|---|---|---|---|
| [A. Cloudflare, with Terminal](#a-cloudflare-with-terminal-5-minutes) | Free plan | Free Cloudflare account, Node | Most people |
| [B. Cloudflare, dashboard only](#b-cloudflare-dashboard-only-no-terminal) | Free plan | Free Cloudflare account | No Terminal |
| [C. Your own computer, NAS or VPS](#c-your-own-computer-nas-or-vps) | — | Node 22.13+ or Docker | Full control, home network |
| [Google Sheet](../google-sheets/SETUP.md) | Free | Google account | No server at all (slower) |

**The secret key** is the password for your boards. Anyone who has it can read and change them. Make it long and random (for example from a password manager), and share it only through Boards' **Copy invite code**, sent privately.

---

## A. Cloudflare, with Terminal (5 minutes)

You need [Node.js](https://nodejs.org) on the computer you deploy from (only for this step; Boards itself doesn't need it).

1. Open Terminal in this `sync-server` folder. In Finder: right-click the folder → **New Terminal at Folder**.
2. Deploy:
   ```bash
   npx wrangler@latest deploy
   ```
   The first time, a browser window asks you to log in to Cloudflare (or sign up, free) and allow Wrangler. It creates the server and its database, then prints a URL like `https://boards-sync.your-name.workers.dev`.
3. Set the secret key:
   ```bash
   npx wrangler@latest secret put BOARDS_KEY
   ```
   Paste a long random password and press Return.
4. In Boards: **Sync & inbox** → paste the URL and key → **Connect**.

To update the server later, run `npx wrangler@latest deploy` again in this folder. The URL, key and data stay.

## B. Cloudflare, dashboard only (no Terminal)

1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com) (sign up free if needed).
2. **Create the database:** **Storage & Databases → D1 SQL Database → Create**. Name it `boards-sync`.
3. **Create the server:** **Compute (Workers) → Workers & Pages → Create → Start with Hello World** (any template is fine). Name it `boards-sync`, click **Deploy**.
4. Click **Edit code**. Delete everything in `worker.js`, paste in the whole of [`worker.js`](worker.js) from this folder, and click **Deploy**.
5. Back on the worker's page, open **Settings → Bindings → Add → D1 database**. Variable name: `DB` (exactly). Database: `boards-sync`. Save.
6. **Settings → Variables and Secrets → Add**. Type: **Secret**. Name: `BOARDS_KEY`. Value: a long random password. Save (it redeploys).
7. Copy the worker's URL (under **Domains & Routes**, like `https://boards-sync.your-name.workers.dev`).
8. In Boards: **Sync & inbox** → paste the URL and key → **Connect**.

To update later: **Edit code**, paste the new `worker.js`, **Deploy**.

## C. Your own computer, NAS or VPS

Any machine that stays on: a Mac mini, a Raspberry Pi, a Synology NAS, a cheap VPS. No `npm install` is needed.

**With Node 22.13 or newer:**

```bash
node node-server.mjs
```

The first run creates a `data` folder holding the database and a generated secret key, then prints the key and the URLs to use. Settings, through environment variables:

| Variable | Default | |
|---|---|---|
| `PORT` | `8787` | |
| `HOST` | `0.0.0.0` | all network interfaces |
| `BOARDS_DATA` | `./data` | database (`boards-sync.sqlite`) and `key.txt` |
| `BOARDS_KEY` | generated | set your own key instead |

Keep it running with whatever you like: `pm2`, a `launchd` agent, `systemd`, or Docker.

**With Docker:**

```bash
docker build -t boards-sync .
docker run -d --name boards-sync -p 8787:8787 -v boards-sync-data:/data --restart unless-stopped boards-sync
docker logs boards-sync
```

`docker logs` shows the secret key.

**Reaching it from other places.** On your home network, use the machine's address (for example `http://192.168.1.20:8787/`). To use it away from home, don't open the port directly; the key would travel unencrypted. Use one of these instead:

- [Tailscale](https://tailscale.com) (easiest): every device on your tailnet can reach `http://<machine-name>:8787/`, encrypted.
- [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) or a reverse proxy with HTTPS (Caddy, nginx).

**Backups:** copy `data/boards-sync.sqlite`. Each Mac also keeps its own full copy and daily backups, so the server is never the only copy.

---

## Inviting people

On a Mac that's connected: **Sync & inbox → Copy invite code**, and send it privately. The other person installs Boards, opens **Sync & inbox**, pastes the code and clicks **Join**. If they already had boards, Boards asks whether to **use the server's boards** (theirs are backed up first) or **combine both**.

## How syncing works

- Each Mac keeps a full copy and works offline. Changes are sent a moment after you make them, and other Macs' changes arrive within about 30 seconds.
- When two people change things at the same time, Boards merges the changes card by card and field by field. When both changed the very same field, the most recent save wins.
- Display preferences, such as whether label names are shown, stay per Mac.
- The server keeps one current copy. Each Mac keeps 30 days of daily backups in `~/Library/Application Support/Boards/backups`.

## Protocol

For people writing their own server. Every request is a `POST` with a JSON body, sent as `text/plain` so browsers skip the CORS preflight:

| Action | Body | Reply |
|---|---|---|
| `report` | `app, type, title, details, email?, version?, os?, source?, ref?` | `{ ok, id }` (no key needed) |
| `ping` | `key` | `{ ok, service, sync: true, waiting, version }` |
| `pending` | `key` | `{ ok, reports: [...] }` |
| `ack` | `key, ids` | `{ ok, acked }` |
| `pull` | `key, sinceVersion?` | `{ ok, version, state }`, without `state` if unchanged |
| `push` | `key, baseVersion, state` | `{ ok, version }` or `{ ok: false, conflict: true, version, state }` |

`push` must be compare-and-swap: accept only if `baseVersion` equals the current version, then increment the version. Boards does all the merging itself.
