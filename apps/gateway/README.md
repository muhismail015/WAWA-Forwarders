<h1><img src="../dashboard/src/app/icon.svg" width="32" alt="" align="top"> Gateway</h1>

**English** · [Bahasa Indonesia](README.id.md)

WhatsApp bot ([Baileys](https://github.com/WhiskeySockets/Baileys)) that holds the bot number. Every outgoing message goes through here.

## What it does

```mermaid
flowchart LR
  U[Private chat] -- forwarded --> GA[Admin group]
  GA -- .rep --> U
  API[API] -- schedule --> CH[Channel]
  SH[Google Sheet] -- new reservation --> GE[Eduwisata group]
```

## Admin group commands

Case does not matter. Send `.cmd` in the group for the full list with examples.

| Command | Purpose |
|---|---|
| `.rep <message> &<name>&` | Reply to a forwarded message to answer the sender. ⏳ then ✅ or ❌ |
| `.wladd`, `.wldel`, `.wllist` | Manage admins allowed to `.rep` |
| `.dbinfo`, `.dbgetall`, `.dbdel`, `.dbclear` | Inspect and clean message history |
| `.cmd`, `.help` | List commands |

## HTTP API

Every `/api/*` route needs `Authorization: Bearer <GATEWAY_API_TOKEN>`.

| Endpoint | Purpose |
|---|---|
| `POST /api/messages/send` | Send a scheduled post (called by the API) |
| `GET /api/newsletter/:jid/stats` | Channel stats |
| `/api/session` | WhatsApp session status, pairing, restart, logout |
| `POST /api/webhook/sheets` | Eduwisata trigger from Apps Script |
| `GET /health` | Liveness check |

## Running

```bash
bun run dev        # local, reads .env.local
bun run test
bun run build && bun run start
```

Runtime is Node 22. Session and history are stored in SQLite under `DATA_DIR` (the `/data` volume in Docker).

## Env

The full list with notes is in [.env.example](.env.example). The ones that matter most:

- `APP_ENV`: anything other than `production` can only send to `DEV_ALLOWED_JIDS`.
- `GROUP_JID`, `CHANNEL_JID`, `EDUWISATA_JID`: message targets.
- `WA_EXPECTED_NUMBER`: the gateway rejects a session from any other number.
- `EDUWISATA_SPREADSHEET_ID`: empty in production means the real sheet. Outside production, empty means eduwisata is off.

Detailed code guide (Indonesian): [AGENTS.md](AGENTS.md).
