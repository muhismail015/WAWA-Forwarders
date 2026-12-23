# WAWA-Forwarders (monorepo)

Bun workspaces dengan 3 app. Bahasa UI, log, dan komentar: **Bahasa Indonesia**.

## Arsitektur

```
dashboard (Next.js + OpenNext, Cloudflare Workers)
   │  fetch + Firebase ID token
   ▼
api (Elysia, Bun) ──► Firestore (firebase-admin), R2 (media)
   │  POST {BAILEYS_API_URL}/api/messages/send
   ▼
gateway (Baileys, Node 22) ──► WhatsApp (grup, channel, chat pribadi)
   └─ SQLite di DATA_DIR: sesi WA + whitelist + riwayat pesan
```

| App | Path | Runtime | Deploy |
|---|---|---|---|
| gateway | `apps/gateway` | Node 22 (install/build pakai Bun) | Dokploy `wa-gateway-staging` / `wa-gateway-prod`, volume `/data` |
| api | `apps/api` | Bun | Dokploy `wa-api-staging` / `wa-api-prod` |
| dashboard | `apps/dashboard` | Next 16 → Cloudflare Workers | GitHub Actions + wrangler |

## Lingkungan

| Branch | Environment | Nomor WA / grup / channel |
|---|---|---|
| `dev` | staging (`APP_ENV=staging`) | **DEV** |
| `main` | production (`APP_ENV=production`) | PROD |
| lokal | `APP_ENV=development` | **DEV** |

Detail deploy & checklist manual: [docs/DEPLOY.md](docs/DEPLOY.md). Rotasi kredensial: [docs/SECURITY-ROTATION.md](docs/SECURITY-ROTATION.md).

## Perintah

```bash
bun install                 # di root (satu bun.lock, linker hoisted via bunfig.toml)
bun run dev:gateway         # / dev:api / dev:dashboard
bun run typecheck           # semua app
bun run test                # gateway: node --test, api: bun test
bun --filter @wawa/<app> <script>
```

## Aturan wajib

- **Hanya pakai nomor, grup, dan channel DEV.** Jangan pernah membaca, menyalin, atau memakai kredensial atau JID production (`.env.prod`, env Dokploy production, nilai di GitHub Environment `production`).
- **Jangan menonaktifkan atau melonggarkan penjaga kirim** (`apps/gateway/src/whatsapp/sendGuard.ts`). Di luar `APP_ENV=production`, gateway hanya boleh mengirim ke `DEV_ALLOWED_JIDS`. Untuk mengizinkan JID baru, tambahkan JID **dev** ke env, jangan ubah kodenya.
- **Secret hanya lewat env** (JSON service account → base64). Jangan commit file kredensial, jangan cetak nilai secret ke log/chat, dan jangan hardcode config.
- **Gateway hanya boleh jalan tepat 1 instance per environment.** Jangan menjalankan gateway lokal dengan sesi milik staging/prod.
- **Jangan `git commit`, `git push`, atau force push.** Pemilik repo yang commit. Kalau diminta, sarankan file dan pesan commit dengan format `type(scope): ringkasan` (contoh `feat(gateway): ...`, `fix(api): ...`).
- Menambah dependency: jalankan `bun install` di root agar `bun.lock` root ikut ter-update. Jangan membuat lockfile per app.
- **README dua bahasa:** `README.md` (Inggris, default) dan `README.id.md` (Indonesia), di root dan tiap app. Mengubah salah satunya berarti mengubah pasangannya juga di perubahan yang sama, supaya isinya tetap setara.
