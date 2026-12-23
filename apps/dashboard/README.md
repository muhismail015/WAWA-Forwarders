<h1><img src="src/app/icon.svg" width="32" alt="" align="top"> Dashboard (WAWA Scheduler)</h1>

**English** · [Bahasa Indonesia](README.id.md)

<img src="src/app/opengraph-image.png" width="640" alt="WAWA Scheduler: write now, publish later">

Scheduler for WhatsApp channel posts. Next.js 16 on Cloudflare Workers via OpenNext. Google sign-in, whitelisted emails only.

## Pages

| Page | Contents |
|---|---|
| Ringkasan (Overview) | Schedule status, send queue, recent activity |
| Jadwal Postingan (Schedules) | Create and edit posts: text, photo, video, poll, voice note |
| Statistik (Stats) | Channel followers per day |
| Whitelist | Emails allowed to sign in |
| Koneksi WhatsApp (WhatsApp connection) | Bot number status and reconnect (Super Admin) |

The UI is in Indonesian.

## Running

```bash
bun run dev
bun run typecheck
bun run lint
bun run build:cf   # OpenNext build
```

Point `.env.local` at the dev or staging API, never the production API.

## Env

Every `NEXT_PUBLIC_*` value is read at build time. In CI it comes from the GitHub Environment `staging` or `production`. See [.env.example](.env.example).

- `NEXT_PUBLIC_API_URL`: API base URL.
- `NEXT_PUBLIC_CHANNELS`: target channels, JSON `[{"channel_jid":"...@newsletter","name":"..."}]`.
- `NEXT_PUBLIC_FIREBASE_*`: Firebase Auth config.

## Deploy

CI only, to the `wawa-scheduler-dashboard-new` worker: `dev` becomes the `staging` preview, `main` goes to production. Never run `bun run deploy` locally.

Code guide (Indonesian): [AGENTS.md](AGENTS.md). UI change proposals go in [design.md](design.md).
