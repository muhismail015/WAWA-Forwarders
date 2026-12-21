@AGENTS.md

## Tambahan (monorepo)

Aturan wajib dari [../../CLAUDE.md](../../CLAUDE.md) berlaku. Ringkasnya: hanya lingkungan DEV, jangan sentuh kredensial prod, jangan commit/push.

- `NEXT_PUBLIC_*` dibaca **saat build** dan tertanam di bundle. Di CI nilainya diambil dari GitHub Environment variables (`staging` / `production`). Lokal: `.env.local`.
- Deploy hanya lewat CI ([../../.github/workflows/ci.yml](../../.github/workflows/ci.yml)). Jangan menjalankan `bun run deploy` ke worker production dari lokal. Satu worker `wawa-scheduler-dashboard-new`: `main` → `deploy` (production), `dev` → `upload --preview-alias staging` (URL `staging-wawa-scheduler-dashboard-new.<subdomain>.workers.dev`). Worker lama `wawa-scheduler-dashboard` jangan disentuh.
- Perintah: `bun run dev`, `bun run typecheck`, `bun run lint`, `bun run build:cf` (build OpenNext).
- Lokal pakai API dev/staging (`NEXT_PUBLIC_API_URL`), bukan API production.
