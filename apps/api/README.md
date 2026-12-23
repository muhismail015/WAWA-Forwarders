<h1><img src="../dashboard/src/app/icon.svg" width="32" alt="" align="top"> API</h1>

**English** · [Bahasa Indonesia](README.id.md)

Dashboard backend (Elysia on Bun). Stores schedules in Firestore, sends them through the gateway, and keeps media in R2.

## Schedule flow

```mermaid
flowchart LR
  D[Dashboard] -- POST /api/schedule --> A[API]
  A -- pending --> F[(Firestore)]
  C{{Cron every minute}} --> A
  A -- POST /api/messages/send --> G[Gateway]
  G -- success / failure --> A
  A -- SSE --> D
```

Status: `pending` → `processing` → `posted` or `failed` (`cancelled` when cancelled). `posted` schedules are deleted automatically after 24 hours.

## Endpoints

All need a Firebase ID token, except `GET /api/info`.

| Endpoint | Purpose |
|---|---|
| `/api/schedule` | Schedule CRUD, cancel, and SSE stream |
| `/api/upload` | Upload media to R2 (images, video up to 50 MB, audio up to 16 MB) |
| `/api/stats/:jid` | Channel stats |
| `/api/whitelist` | Emails allowed to sign in |
| `/api/wa` | WhatsApp status and session (proxied to the gateway) |
| `GET /api/info` | Version and environment |

## Running

```bash
bun run dev
bun run test
```

## Env

See [.env.example](.env.example). Easy to miss:

- `GATEWAY_API_TOKEN` must match the gateway's token in the same environment.
- `SCHEDULE_COLLECTION=schedules_dev` locally, so the cron never picks up production schedules.
- `STATS_CHANNEL_JIDS` lists the same channel JIDs as the dashboard's `NEXT_PUBLIC_CHANNELS`.
- `APP_VERSION` is set by CI from the release tag.
