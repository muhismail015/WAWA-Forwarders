<p align="center">
  <img src="apps/dashboard/src/app/icon.svg" width="72" alt="WAWA logo">
</p>

<h1 align="center">WAWA-Forwarders</h1>

<p align="center"><b>English</b> · <a href="README.id.md">Bahasa Indonesia</a></p>

<p align="center">A WhatsApp-to-WhatsApp bot, plus a dashboard for scheduling WhatsApp channel posts.</p>

<p align="center">
  <img src="apps/dashboard/src/app/opengraph-image.png" width="720" alt="WAWA Scheduler: write now, publish later">
</p>

## Features

- **Forwarder:** private chats to the bot number are forwarded to an admin group, and admins reply from the group with `.rep`.
- **Channel scheduler:** text, photo, video, poll and voice-note posts are scheduled from the dashboard.
- **Eduwisata notifications:** each new reservation in a Google Sheet is sent to a group.
- **Channel stats:** daily follower counts.

## Architecture

```mermaid
flowchart LR
  D[Dashboard<br/>Next.js on Cloudflare] -- Firebase ID token --> A[API<br/>Elysia, Bun]
  A --> F[(Firestore)]
  A --> R[(R2 media)]
  A -- send schedule --> G[Gateway<br/>Baileys, Node 22]
  S[Google Sheets] -- webhook --> G
  G --> W((WhatsApp))
  G --> Q[(SQLite<br/>session + whitelist)]
```

| App | What it does | Deploy |
|---|---|---|
| [gateway](apps/gateway) | WhatsApp socket, forwarder, group commands, eduwisata | Dokploy (Docker) |
| [api](apps/api) | Schedules, send cron, media upload, stats | Dokploy (Docker) |
| [dashboard](apps/dashboard) | Scheduler UI | Cloudflare Workers |

## Getting started

```bash
bun install            # once, at the root
bun run dev:gateway    # or dev:api / dev:dashboard
bun run typecheck
bun run test
```

Copy each app's `.env.example` to `.env.local` and fill it in.

## Environments

| Branch | Environment | Number, groups, channels |
|---|---|---|
| local | `development` | DEV |
| `dev` | staging | DEV |
| `main` | production | PROD |

Pushing to `dev` or `main` deploys through CI. Details in [docs/DEPLOY.md](docs/DEPLOY.md).

## Ground rules

- Outside production, the gateway can only send to JIDs listed in `DEV_ALLOWED_JIDS`.
- Secrets live in env only. Never commit credential files.
- Exactly one gateway instance per environment. Never use the staging or production session locally.

Credential rotation: [docs/SECURITY-ROTATION.md](docs/SECURITY-ROTATION.md).
