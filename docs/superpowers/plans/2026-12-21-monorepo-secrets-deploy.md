# Kredensial, Docker, CI/CD & CLAUDE.md — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Monorepo WAWA-Forwarders bebas secret di git, punya Dockerfile gateway/api, CI/CD GitHub Actions (dev→staging, main→production) ke Dokploy & Cloudflare, CLAUDE.md, dan penjaga kirim JID di gateway.

**Architecture:** Bun workspaces di root (satu `bun.lock`). Secret hanya lewat env (JSON → base64). Gateway (Node runtime, SQLite di volume `/data`) & api (Bun) dibangun Dokploy dari Dockerfile dengan context root; deploy dipicu GitHub Actions setelah cek lolos. Dashboard dibangun OpenNext dan di-deploy wrangler dari Actions.

**Tech Stack:** Bun 1.3, Node 22, TypeScript, Baileys, better-sqlite3, Elysia, firebase-admin, Next 16 + @opennextjs/cloudflare, Docker, GitHub Actions, Dokploy API.

**Spec:** `docs/superpowers/specs/2026-12-21-monorepo-secrets-deploy-design.md`

## Global Constraints

- **Claude tidak menjalankan `git commit` / `git push` / force push.** Langkah "Commit" = tulis saran file + pesan format `type(scope): ringkasan` ke user. Pengecualian: `git rm --cached` untuk file kredensial (Task 2).
- Jangan menghapus file kredensial lokal; jangan pernah mencetak nilai secret (pakai masking `sed -E 's/=.*/=***/'` bila perlu melihat file env).
- Jangan mengubah `.env.local` / `.env.prod` / `apps/dashboard/.env` milik user; kalau butuh key baru, sebutkan di laporan.
- Nama paket: `@wawa/gateway`, `@wawa/api`, `@wawa/dashboard`.
- Env baru: `APP_ENV` (`production` | `staging` | `development`), `DEV_ALLOWED_JIDS`, `DATA_DIR`, `GOOGLE_SA_CREDENTIALS_B64`, `FIREBASE_WEB_API_KEY`, `FIREBASE_WEB_AUTH_DOMAIN`, `FIREBASE_WEB_PROJECT_ID`, `FIREBASE_WEB_STORAGE_BUCKET`, `FIREBASE_WEB_MESSAGING_SENDER_ID`, `FIREBASE_WEB_APP_ID`, `FIREBASE_SERVICE_ACCOUNT_B64`, `MCP_SERVER_URL`.
- Gateway runtime tetap **Node 22**; Bun hanya untuk install/build.
- Worker dashboard: prod `wawa-scheduler-dashboard`, staging `wawa-scheduler-dashboard-staging`.
- Volume Dokploy gateway: `wawa-gateway-prod-data` / `wawa-gateway-staging-data` → mount `/data`.
- GitHub Environments: `staging` (branch `dev`), `production` (branch `main`).

## Review Focus

1. JID dengan sufiks device (`628111:5@s.whatsapp.net`) harus dicocokkan dengan bentuk normal (`628111@s.whatsapp.net`) di allowlist — test di Task 5.
2. `APP_ENV` dengan huruf besar/spasi (`" Production "`) diperlakukan sebagai production; nilai kosong/lain = non-production (fail-closed) — test di Task 5.
3. `GOOGLE_SA_CREDENTIALS_B64` tidak diisi → gateway tetap start, eduwisata non-aktif — test di Task 2.
4. Base64/JSON rusak → error menyebut **nama** env, tidak pernah nilainya — test di Task 2 (gateway) & Task 2 (api).
5. `private_key` dengan `\n` literal (fallback env lama) → api tetap menghasilkan PEM multi-baris — test di Task 2.

---

### Task 1: Fondasi workspace

**Files:**
- Modify: `package.json` (root), `apps/gateway/package.json`, `apps/api/package.json`, `apps/dashboard/package.json`
- Generated: `bun.lock` (root)
- Remove (sudah `D` di working tree): `apps/*/bun.lock`, `apps/gateway/package-lock.json`

**Interfaces:**
- Produces: script `typecheck` di tiap app; root `bun run typecheck`; gateway `test` (`node --import tsx --test "src/**/*.test.ts"`).

- [ ] **Step 1:** Ganti `name` ketiga paket ke `@wawa/gateway`, `@wawa/api`, `@wawa/dashboard`.
- [ ] **Step 2:** Script gateway: `dev` → `node --watch --env-file-if-exists=.env.local --import tsx src/main.ts`; `start` → `node dist/main.js` (tanpa `.env.prod`); `preview` → `node --env-file=.env.local dist/main.js`; tambah `typecheck: tsc --noEmit`, `test` seperti di atas. Hapus devDeps tak terpakai `nodemon`, `ts-node`, dan dep `fs`.
- [ ] **Step 3:** Script api: tambah `typecheck: tsc --noEmit`, `test: bun test`. Dashboard: `build` → `next build --webpack` (Next memuat `.env.production` sendiri), tambah `typecheck: tsc --noEmit`, `build:cf: opennextjs-cloudflare build`; `preview`/`deploy` tanpa `bun --env-file=...`.
- [ ] **Step 4:** Root `package.json`: tambah `"typecheck": "bun --filter '*' typecheck"`, `"test": "bun --filter '*' test"`.
- [ ] **Step 5:** Run `bun install` di root. Expected: `bun.lock` root ter-update, tanpa error.
- [ ] **Step 6:** Run `bun run typecheck`. Catat hasil sebagai **baseline**. Error yang sudah ada sebelum rencana ini dilaporkan ke user, tidak diperbaiki di luar scope (kecuali error akibat rename).
- [ ] **Step 7 (saran commit):** `package.json bun.lock apps/*/package.json` + penghapusan lockfile per-app → `chore(monorepo): rename packages to @wawa scope and unify bun.lock`.

---

### Task 2: Kredensial ke env

**Files:**
- Create: `apps/gateway/src/config/env.ts`, `apps/gateway/src/config/env.test.ts`
- Modify: `apps/gateway/src/services/gsheetService.ts`, `apps/gateway/src/config/firebase.ts`, `apps/gateway/.mcp.json`, `apps/gateway/.gitignore`
- Create: `apps/api/src/config/firebase/serviceAccount.ts`, `apps/api/src/config/firebase/serviceAccount.test.ts`
- Modify: `apps/api/src/config/firebase/admin.ts`
- Create: `apps/gateway/.env.example`; Modify: `apps/api/.env.example`, `apps/dashboard/.env.example`, `.gitignore` (root)
- Create: `docs/SECURITY-ROTATION.md`
- Untrack: `apps/gateway/src/config/saung-kampung-sawah-gsheet.json`

**Interfaces:**
- Produces (gateway `env.ts`): `decodeBase64Json<T>(value: string | undefined, name: string): T | null` — `null` bila kosong; lempar `Error` berisi `name` bila base64/JSON tidak valid. `requireEnv(names: readonly string[]): Record<string, string>` — lempar satu `Error` yang mendaftar semua nama yang kosong.
- Produces (api): `resolveServiceAccount(env: Record<string, string | undefined>): { projectId: string; clientEmail: string; privateKey: string }` — prioritas `FIREBASE_SERVICE_ACCOUNT_B64` (field `project_id`, `client_email`, `private_key`), fallback 3 env lama dengan `\\n` → `\n`; lempar error berisi nama env bila tidak lengkap.

- [ ] **Step 1: Test gateway env (gagal dulu)** — `env.test.ts` dengan `node:test` + `node:assert/strict`:
  - `decodeBase64Json(undefined, "X")` → `null`; `decodeBase64Json("", "X")` → `null`
  - `decodeBase64Json(Buffer.from('{"a":1}').toString("base64"), "X")` → `{ a: 1 }`
  - `decodeBase64Json("bm90LWpzb24=", "GOOGLE_SA_CREDENTIALS_B64")` melempar error yang `message` mengandung `"GOOGLE_SA_CREDENTIALS_B64"` dan **tidak** mengandung `"bm90LWpzb24="` maupun `"not-json"`
  - `requireEnv(["A","B"])` dengan `process.env.A="1"`, `B` kosong → melempar error mengandung `"B"`, tidak mengandung `"A"`
- [ ] **Step 2:** Run `bun --filter @wawa/gateway test` → FAIL (modul belum ada).
- [ ] **Step 3:** Implementasi `env.ts`.
- [ ] **Step 4:** Run lagi → PASS.
- [ ] **Step 5:** `gsheetService.ts`: auth dibuat lazy dari `decodeBase64Json(process.env.GOOGLE_SA_CREDENTIALS_B64, "GOOGLE_SA_CREDENTIALS_B64")` lewat `new google.auth.GoogleAuth({ credentials, scopes })`. Bila `null`: `console.warn` sekali ("eduwisata non-aktif") dan `getSheetRows` return `[]`.
- [ ] **Step 6:** `firebase.ts` gateway: config dari `requireEnv([...6 nama FIREBASE_WEB_*])`. Tidak ada literal config tersisa.
- [ ] **Step 7: Test api (gagal dulu)** — `serviceAccount.test.ts` dengan `bun:test`:
  - B64 berisi `{project_id:"p",client_email:"e@x",private_key:"-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n"}` → `{projectId:"p",clientEmail:"e@x",privateKey: <sama>}`
  - Tanpa B64, env lama dengan `FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n"` → `privateKey` mengandung newline asli, tidak mengandung `\\n`
  - B64 ada tapi isinya bukan JSON → error mengandung `"FIREBASE_SERVICE_ACCOUNT_B64"`
  - Semua kosong → error mengandung `"FIREBASE_PROJECT_ID"`
- [ ] **Step 8:** Run `bun --filter @wawa/api test` → FAIL; implementasi `serviceAccount.ts`; `admin.ts` memakai `resolveServiceAccount(process.env)`; run → PASS.
- [ ] **Step 9: `.mcp.json`** — salin dulu ke `apps/gateway/.mcp.local.json` (cadangan lokal, di-ignore), lalu ganti nilai `url` menjadi `"${MCP_SERVER_URL}"`. Pastikan `cmp` cadangan ≠ versi baru dan cadangan masih ada.
- [ ] **Step 10: Untrack gsheet JSON** — `git rm --cached apps/gateway/src/config/saung-kampung-sawah-gsheet.json`; cek file lokal masih ada (`test -f`).
- [ ] **Step 11: `.gitignore` root** — tambahkan (pertahankan yang ada): `.env*` + `!.env.example`, `*.db`, `*.db-shm`, `*.db-wal`, `**/data/`, `*-gsheet.json`, `*service-account*.json`, `*.pem`, `.mcp.local.json`, `.next/`, `.open-next/`, `.wrangler/`, `.dev.vars*`, `dist/`, `.vercel/`. Perbaiki `apps/gateway/.gitignore` (baris terakhir menempel tanpa newline).
- [ ] **Step 12: `.env.example`** — gateway: `APP_ENV`, `PORT`, `DATA_DIR`, `GROUP_JID`, `CHANNEL_JID`, `EDUWISATA_JID`, `SUPER_ADMIN_NUM`, `DEV_ALLOWED_JIDS`, `GOOGLE_SA_CREDENTIALS_B64`, 6× `FIREBASE_WEB_*` (komentar singkat; JID prod/dev tidak ditulis). api: tambah `FIREBASE_SERVICE_ACCOUNT_B64` (komentar: alternatif 3 key lama) dan catatan `SCHEDULE_COLLECTION=schedules_dev` untuk staging. dashboard: tetap, tambah komentar bahwa nilai dibaca saat build.
- [ ] **Step 13: `docs/SECURITY-ROTATION.md`** — (a) daftar rotasi: service account Google Sheets (hapus key lama di GCP IAM, buat baru, isi `GOOGLE_SA_CREDENTIALS_B64`), URL/token MCP, pembatasan API key Firebase web (HTTP referrer/API restriction); Firebase Admin & R2 tidak perlu. (b) cara membuat base64 tanpa menampilkannya: `base64 -w0 file.json | clip` (Git Bash) / PowerShell `[Convert]::ToBase64String([IO.File]::ReadAllBytes("file.json")) | Set-Clipboard`. (c) langkah `git filter-repo` di **clone mirror baru**: `git filter-repo --invert-paths --path apps/gateway/src/config/saung-kampung-sawah-gsheet.json --path apps/gateway/.mcp.json`, lalu `git push --force --all` & `--tags` (oleh user), reclone semua salinan lokal, hapus/arsipkan 3 repo lama. Catat bahwa rewrite menghapus juga riwayat `.mcp.json` versi aman — commit versi `${MCP_SERVER_URL}` setelah rewrite.
- [ ] **Step 14: Verifikasi** — `git grep -nE "BEGIN PRIVATE KEY|AIza[0-9A-Za-z_-]{20,}|\"private_key\"|r2\.cloudflarestorage\.com/.+[A-Za-z0-9]{32}"` → tidak ada hasil (hanya `-c` / nama file yang ditampilkan, bukan isi). `bun run typecheck` tidak lebih buruk dari baseline. `bun run test` PASS.
- [ ] **Step 15: Laporan ke user** — key baru yang harus ditambahkan ke `.env.local` gateway (`FIREBASE_WEB_*`, `GOOGLE_SA_CREDENTIALS_B64`, `APP_ENV`, `DEV_ALLOWED_JIDS`) dan env `MCP_SERVER_URL`.
- [ ] **Step 16 (saran commit):** `fix(security): move credentials to env vars and untrack secret files`.

---

### Task 3: Dockerfile gateway & api

**Files:**
- Modify: `apps/gateway/src/database/sqlite.ts`
- Create: `apps/gateway/Dockerfile`, `apps/api/Dockerfile`, `.dockerignore` (root)
- Create: `docs/DEPLOY.md` (bagian "Dokploy — gateway volume"; diperluas di Task 4)

**Interfaces:**
- Produces: image gateway membaca `DATA_DIR` (default `data`), `CMD ["node","dist/main.js"]`, `EXPOSE` = `PORT` default 3000; image api `CMD ["bun","src/index.ts"]` di `/app/apps/api`.

- [ ] **Step 1:** `sqlite.ts`: `const DATA_DIR = process.env.DATA_DIR ?? "data"`; `mkdirSync(DATA_DIR, {recursive:true})`; DB di `path.join(DATA_DIR, "session.db")`.
- [ ] **Step 2: `.dockerignore` root:** `**/node_modules`, `**/.env*`, `!**/.env.example`, `**/data`, `**/*.db*`, `.git`, `**/.next`, `**/.open-next`, `**/.wrangler`, `**/dist`, `**/*-gsheet.json`, `**/*service-account*.json`, `**/.mcp*.json`, `docs`, `.claude`, `.agents`.
- [ ] **Step 3: `apps/gateway/Dockerfile`** (context root). Struktur yang diputuskan:
  ```dockerfile
  FROM node:22-bookworm-slim AS build
  RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
  COPY --from=oven/bun:1.3 /usr/local/bin/bun /usr/local/bin/bun
  WORKDIR /app
  COPY package.json bun.lock ./
  COPY apps/gateway/package.json apps/gateway/
  COPY apps/api/package.json apps/api/
  COPY apps/dashboard/package.json apps/dashboard/
  RUN bun install --frozen-lockfile --filter @wawa/gateway
  # better-sqlite3 harus terkompilasi untuk ABI Node 22 (bukan Bun)
  RUN <rebuild better-sqlite3 dengan node — builder pilih: npm rebuild / node-gyp>
  COPY apps/gateway apps/gateway
  RUN cd apps/gateway && bun run build

  FROM node:22-bookworm-slim
  ENV NODE_ENV=production DATA_DIR=/data
  WORKDIR /app
  COPY --from=build /app /app
  RUN mkdir -p /data && chown node:node /data
  USER node
  WORKDIR /app/apps/gateway
  VOLUME ["/data"]
  CMD ["node", "dist/main.js"]
  ```
  Header komentar berisi catatan Dokploy: mount volume ke `/data`, replicas 1, update order stop-first.
- [ ] **Step 4: `apps/api/Dockerfile`:** `oven/bun:1.3-slim`; copy root `package.json`, `bun.lock`, ketiga `apps/*/package.json`; `bun install --frozen-lockfile --production --filter @wawa/api`; copy `apps/api`; `USER bun`; `WORKDIR /app/apps/api`; `CMD ["bun","src/index.ts"]`.
- [ ] **Step 5: Verifikasi** (jika Docker daemon tidak jalan: laporkan, lanjut):
  - `docker build -f apps/gateway/Dockerfile -t wawa-gateway:test .` → sukses
  - `docker run --rm wawa-gateway:test node -e "const D=require('better-sqlite3');new D(':memory:').exec('select 1');console.log('ok')"` → `ok`
  - `docker run --rm wawa-gateway:test sh -c 'test ! -e src/config/saung-kampung-sawah-gsheet.json && ls /app/apps/gateway/dist/main.js'` → path tercetak
  - `docker build -f apps/api/Dockerfile -t wawa-api:test .` → sukses; `docker run --rm wawa-api:test bun -e "await import('elysia');console.log('ok')"` → `ok`
  - `docker run --rm wawa-api:test sh -c 'ls -a /app/apps/api | grep -c "^.env" '` → `0` atau hanya `.env.example`
- [ ] **Step 6:** `docs/DEPLOY.md` bagian gateway volume (nama volume per env, mount `/data`, backup: salin `session.db` dari volume; ganti nomor = hapus volume).
- [ ] **Step 7 (saran commit):** `feat(docker): add workspace-aware Dockerfiles for gateway and api`.

---

### Task 4: CI/CD GitHub Actions

**Files:**
- Create: `.github/workflows/ci.yml`, `.github/workflows/stop-staging.yml`
- Modify: `apps/dashboard/wrangler.json`, `docs/DEPLOY.md`

**Interfaces:**
- Consumes: script `typecheck`/`test`/`build`/`build:cf` dari Task 1; Dockerfile Task 3.
- Secrets per GitHub Environment: `DOKPLOY_URL`, `DOKPLOY_API_KEY`, `DOKPLOY_GATEWAY_APP_ID`, `DOKPLOY_API_APP_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`. Variables: 6× `NEXT_PUBLIC_*` dari `.env.example` dashboard.

- [ ] **Step 1: `wrangler.json`:** hapus `pages_build_output_dir` (field Pages); tambah `"env": { "staging": { "name": "wawa-scheduler-dashboard-staging" } }`.
- [ ] **Step 2: `ci.yml`** — `on: push (dev, main) + pull_request (dev, main)`; `concurrency: deploy-${{ github.ref }}`, `cancel-in-progress: false`.
  - `changes`: `dorny/paths-filter@v3`, filter `gateway: apps/gateway/**`, `api: apps/api/**`, `dashboard: apps/dashboard/**`; masing-masing juga cocok dengan `package.json`, `bun.lock`, `.github/workflows/ci.yml`.
  - `check-gateway` / `check-api` (if changed): `oven-sh/setup-bun@v2` (bun 1.3), `actions/setup-node@v4` (22) untuk gateway, `bun install --frozen-lockfile`, `bun --filter <pkg> typecheck`, `test`, `build`.
  - `check-dashboard` (if changed): install, `typecheck`, `lint`.
  - `deploy-gateway` / `deploy-api`: `if: github.event_name == 'push' && needs.changes.outputs.<app> == 'true'`, `needs: [changes, check-<app>]`, `environment: ${{ github.ref_name == 'main' && 'production' || 'staging' }}`; satu step:
    `curl --fail-with-body -sS -X POST "$DOKPLOY_URL/api/application.deploy" -H "x-api-key: $DOKPLOY_API_KEY" -H "Content-Type: application/json" -d "{\"applicationId\":\"$APP_ID\"}"` (secret lewat `env:`, bukan diinterpolasi di skrip).
  - `deploy-dashboard`: kondisi & environment sama, `needs: [changes, check-dashboard]`; env `NEXT_PUBLIC_*` dari `vars`; `bun --filter @wawa/dashboard build:cf`; lalu di `apps/dashboard`: `bunx opennextjs-cloudflare deploy` (production) atau `bunx opennextjs-cloudflare deploy --env staging` (staging), dengan `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID`.
- [ ] **Step 3: `stop-staging.yml`** — `workflow_dispatch`, `environment: staging`, panggil `POST $DOKPLOY_URL/api/application.stop` untuk `DOKPLOY_GATEWAY_APP_ID` dan `DOKPLOY_API_APP_ID`. (Dashboard staging dibiarkan; worker tidak berbiaya saat idle.)
- [ ] **Step 4: Verifikasi workflow** — `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest` → tanpa error.
- [ ] **Step 5: Verifikasi dashboard build lokal** — dengan env dummy `NEXT_PUBLIC_*` (nilai `dummy`): `bun --filter @wawa/dashboard build:cf` sukses; lalu di `apps/dashboard`: `bunx wrangler deploy --dry-run --env staging` → menyebut nama `wawa-scheduler-dashboard-staging`.
- [ ] **Step 6: `docs/DEPLOY.md` checklist manual:**
  - **Dokploy** (×4: gateway-prod, gateway-staging, api-prod, api-staging): provider GitHub, repo, branch `main`/`dev`, Build Type Dockerfile, Dockerfile path `apps/<app>/Dockerfile`, Docker context `.`, **Autodeploy OFF**, env sesuai `.env.example` (`APP_ENV=production|staging`, staging `DEV_ALLOWED_JIDS` + JID dev, api staging `SCHEDULE_COLLECTION=schedules_dev`, `BAILEYS_API_URL` menunjuk gateway env yang sama), gateway: volume + replicas 1 + Swarm Update Config `Order: stop-first`, domain/port; buat API key (Profile → API/CLI) & salin `applicationId`; scan QR pertama kali dari log gateway (nomor dev untuk staging).
  - **Cloudflare:** API token template "Edit Cloudflare Workers", account ID, matikan/putus Workers Builds bila pernah terhubung, custom domain per worker.
  - **GitHub:** Environments `staging` (deployment branch `dev`) & `production` (`main`, opsional required reviewer), isi secrets & variables, branch protection `main` mewajibkan check.
- [ ] **Step 7 (saran commit):** `ci(deploy): add GitHub Actions checks and deploys to Dokploy and Cloudflare`.

---

### Task 5: Penjaga JID gateway

**Files:**
- Create: `apps/gateway/src/whatsapp/sendGuard.ts`, `apps/gateway/src/whatsapp/sendGuard.test.ts`
- Modify: `apps/gateway/src/whatsapp/client.ts`

**Interfaces:**
- Produces:
  - `isProduction(appEnv: string | undefined): boolean` — `appEnv?.trim().toLowerCase() === "production"`
  - `parseAllowedJids(raw: string | undefined): Set<string>` — split koma, trim, buang kosong, normalisasi
  - `normalizeJid(jid: string): string` — buang sufiks device `:N` sebelum `@`
  - `isSendAllowed(jid: string, appEnv: string | undefined, allowed: Set<string>): boolean`
  - `class BlockedJidError extends Error` (`jid` publik)
  - `guardSendMessage<T extends { sendMessage: (jid: string, ...args: any[]) => Promise<any> }>(sock: T, appEnv: string | undefined, allowed: Set<string>): T` — membungkus `sock.sendMessage` di tempat; JID terlarang → `console.error` + reject `BlockedJidError`, fungsi asli tidak dipanggil.

- [ ] **Step 1: Test (gagal dulu)** `sendGuard.test.ts`:
  - `isSendAllowed("x@g.us", "production", new Set())` → `true`; `" Production "` → `true`
  - `isSendAllowed("x@g.us", undefined, new Set())` → `false`; `"staging"` → `false`; `"development"` → `false`
  - `parseAllowedJids(" a@g.us, ,b@newsletter ")` → Set `{"a@g.us","b@newsletter"}`
  - `isSendAllowed("628111:5@s.whatsapp.net", "staging", parseAllowedJids("628111@s.whatsapp.net"))` → `true`
  - `guardSendMessage` dengan fake sock (`sendMessage` mencatat panggilan): JID tak diizinkan → `await assert.rejects(..., BlockedJidError)` dan catatan panggilan kosong; JID diizinkan → resolve dengan nilai fake & dipanggil sekali dengan argumen yang sama.
- [ ] **Step 2:** `bun --filter @wawa/gateway test` → FAIL.
- [ ] **Step 3:** Implementasi `sendGuard.ts`.
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5:** `client.ts`: setelah `makeWASocket`, `guardSendMessage(sock, process.env.APP_ENV, parseAllowedJids(process.env.DEV_ALLOWED_JIDS))`. Saat startup log `APP_ENV` dan, bila non-production, `console.warn` untuk tiap `CONFIG.TARGET_*_JID` yang tidak ada di allowlist; bila allowlist kosong di non-production, warn bahwa semua pengiriman akan diblokir.
- [ ] **Step 6:** `bun run typecheck` (tidak lebih buruk dari baseline), `bun run test` PASS.
- [ ] **Step 7 (saran commit):** `feat(gateway): block sends outside DEV_ALLOWED_JIDS in non-production`.

---

### Task 6: CLAUDE.md

**Files:**
- Create: `CLAUDE.md`, `apps/gateway/CLAUDE.md`, `apps/api/CLAUDE.md`, `apps/dashboard/CLAUDE.md`

- [ ] **Step 1: `CLAUDE.md` root** — arsitektur (dashboard → api → gateway → WhatsApp; Firestore & R2), lingkungan (`dev`→staging, `main`→production; nomor WA dev vs prod), cara run (`bun install`, `bun run dev:<app>`, `bun run typecheck`, `bun run test`), letak docs (`docs/DEPLOY.md`, `docs/SECURITY-ROTATION.md`), **aturan wajib**: hanya nomor/grup/channel DEV; jangan pernah membaca/menyalin/memakai kredensial atau JID prod (`.env.prod`, env Dokploy production); jangan menonaktifkan/melonggarkan `sendGuard`; secret hanya lewat env, jangan dicetak; jangan commit/push (user yang melakukan; sarankan pesan `type(scope): ringkasan`); gateway tepat 1 instance per environment.
- [ ] **Step 2:** `apps/gateway/CLAUDE.md` dan `apps/dashboard/CLAUDE.md` diawali `@AGENTS.md`, lalu aturan khusus (gateway: `APP_ENV`/`DEV_ALLOWED_JIDS`, `DATA_DIR`, Node runtime; dashboard: `NEXT_PUBLIC_*` dibaca saat build, deploy hanya via CI). `apps/api/CLAUDE.md`: ringkas tanpa import (tidak ada AGENTS.md), `SCHEDULE_COLLECTION=schedules_dev` untuk dev/staging.
- [ ] **Step 3:** Periksa `AGENTS.md` gateway bagian "Environment variable" & "Git" — bila bertentangan dengan aturan baru (mis. menyebut `.env.prod`), perbarui seperlunya.
- [ ] **Step 4 (saran commit):** `docs(claude): add CLAUDE.md for monorepo and each app`.

---

### Penutup

- [ ] Jalankan `bun run typecheck` & `bun run test`; `git status` untuk daftar perubahan.
- [ ] Laporan akhir: hasil verifikasi apa adanya, daftar kunci yang harus dirotasi, key env baru, saran commit per task (urutan Task 1→6, plus spec/plan: `docs(plan): add monorepo secrets and deploy design`).
