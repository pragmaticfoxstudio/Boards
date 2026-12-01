# Boards server kit

Boards works fine on its own. To **share boards between Macs or people**, or to **collect bug reports from your apps**, connect it to a server you control. Pick one:

- **[sync-server/](sync-server/SETUP.md)**: recommended. Deploy it free to Cloudflare, or run it on your own computer, NAS, VPS or Docker.
- **[google-sheets/](google-sheets/SETUP.md)**: use a Google Sheet as the server. Nothing to host, but slower.

Then open Boards → **Sync & inbox**, paste the server's URL and secret key, and click **Connect**. To bring in other people, use **Copy invite code**.

To send reports from your apps or website, use **[send-report.js](send-report.js)**, pointed at the same URL. It never needs the secret key.
