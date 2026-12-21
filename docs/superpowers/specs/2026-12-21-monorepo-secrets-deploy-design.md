# Desain: Kredensial, Docker, CI/CD, dan CLAUDE.md untuk monorepo WAWA-Forwarders

Tanggal: 2026-12-21 · Branch kerja: `dev`

## Tujuan & alasan

Monorepo hasil gabungan 3 repo (gateway, api, dashboard) harus: (a) bebas secret di git karena repo akan dibuat **public**, (b) ter-deploy otomatis dari GitHub — `dev` → staging, `main` → production, (c) aman dari salah kirim: lingkungan non-production tidak boleh bisa mengirim ke grup/channel/nomor prod.

**Non-goal:** migrasi gateway ke Firebase Admin SDK, ganti runtime gateway ke Bun, refactor fitur.
**Anti-goal:** dua proses gateway memakai sesi WA yang sama bersamaan (konflik sesi/ban); secret muncul di log CI, image Docker, atau chat.

## Kondisi sekarang (hasil audit)

| Item | Status | Tindakan |
|---|---|---|
| `apps/gateway/src/config/saung-kampung-sawah-gsheet.json` (service account Google) | **Ter-commit & ter-push** (`c7fb2f3`, ada di `origin/dev`) | rotasi + env base64 + untrack + hapus dari history |
| `apps/gateway/.mcp.json` (URL server MCP) | **Ter-commit & ter-push** (`49b52e8`) | rotasi URL/token + ganti ke `${MCP_SERVER_URL}` + hapus dari history |
| `apps/gateway/src/config/firebase.ts` (config Firebase web, hardcoded) | ter-commit | pindah ke env; batasi API key di GCP (key web memang publik di bundle, tapi gateway memakai SDK client tanpa login → akses dijaga Firestore rules) |
| `.env.prod`, `.env.local`, `apps/dashboard/.env`, `data/session.db` | tidak pernah ter-commit | tetap di-ignore |
| Firebase Admin key & R2 key (api) | sudah lewat env, tidak pernah ter-commit | tidak perlu rotasi |
| Env `FIREBASE_*`/`R2_*` di `.env` gateway | tidak dipakai kode gateway | dibuang dari `.env.example` gateway |

Temuan lain: gateway berjalan di **Node** (better-sqlite3 + tsx); `session.db` juga berisi whitelist & riwayat pesan; script root `--filter @wawa/*` tidak cocok dengan nama paket saat ini.

## Keputusan (dari user)

1. Sesi WA: **SQLite di volume persisten** (bukan Redis). Path via env `DATA_DIR`.
2. History: repo akan public → **rotasi + tulis ulang history** dengan `git filter-repo`. Claude menyiapkan perintah; user yang menjalankan & force push.
3. Dashboard: **GitHub Actions + wrangler** (cek dulu, baru deploy).
4. Dua lingkungan: `dev` → staging (nyala saat push), `main` → production. Staging dimatikan manual setelah merge.

## Pendekatan CI/CD yang dipertimbangkan

- **Auto-deploy Dokploy + watch paths:** paling sedikit setup, tapi Dokploy membangun & deploy tanpa menunggu cek CI — build rusak tetap ter-deploy. Ditolak.
- **GitHub Actions memicu Dokploy (dipilih):** Actions mendeteksi app yang berubah (`dorny/paths-filter`), menjalankan typecheck/build, lalu memanggil API Dokploy `application.deploy` hanya untuk app yang berubah dan lolos. Auto-deploy Dokploy dimatikan.
- Dashboard sama: Actions → `opennextjs-cloudflare build` → `deploy` (Workers Builds ditolak karena tidak bisa ditahan oleh cek CI).

## Desain

### 0. Fondasi workspace (commit terpisah, sebelum tugas 1)
- Ganti nama paket: `@wawa/gateway`, `@wawa/api`, `@wawa/dashboard` (script root jadi jalan).
- Commit `bun.lock` root, hapus lockfile per-app (sudah terhapus di working tree), `package-lock.json` gateway.
- Tambah script root `typecheck`.

### 1. Kredensial
- **Gateway gsheet:** env `GOOGLE_SA_CREDENTIALS_B64` (JSON service account → base64). `gsheetService` memakai `credentials` hasil decode, bukan `keyFile`. Jika env kosong: log peringatan sekali, fitur eduwisata non-aktif (return `[]`), app tetap jalan.
- **Gateway Firebase web:** env `FIREBASE_WEB_API_KEY`, `FIREBASE_WEB_AUTH_DOMAIN`, `FIREBASE_WEB_PROJECT_ID`, `FIREBASE_WEB_STORAGE_BUCKET`, `FIREBASE_WEB_MESSAGING_SENDER_ID`, `FIREBASE_WEB_APP_ID`.
- **API Firebase Admin:** tambah dukungan `FIREBASE_SERVICE_ACCOUNT_B64`; jika tidak ada, fallback ke 3 env lama (kompatibel).
- **`.mcp.json`:** tetap ter-track tapi isinya `"url": "${MCP_SERVER_URL}"` (ekspansi env Claude Code). File asli lokal disimpan dulu sebelum diubah — tidak ada file kredensial yang dihapus tanpa izin.
- **File JSON gsheet:** `git rm --cached` (file lokal tetap ada), pola `*-gsheet.json` / `*service-account*.json` di-ignore.
- **`.env.example`** per app: nama key saja, dengan komentar singkat.
- **`.gitignore` root:** `.env*` (kecuali example), `*.db`, `*.db-*`, `apps/gateway/data/`, service account JSON, `*.pem`, `.next/`, `.open-next/`, `.wrangler/`, `.dev.vars*`, `dist/`.
- **Dokumen `docs/SECURITY-ROTATION.md`:** daftar kunci yang harus dirotasi + langkah `git filter-repo` (dijalankan di clone baru, lalu force push oleh user, lalu semua clone lama di-reclone).

### 2. Dockerfile (build context = root repo)
- **Gateway** `apps/gateway/Dockerfile`: stage build berbasis `node:22-bookworm-slim` + binary Bun (disalin dari `oven/bun:1`) + toolchain native; `bun install --frozen-lockfile` dengan root `package.json`, `bun.lock`, dan semua `apps/*/package.json`; better-sqlite3 di-rebuild dengan Node agar ABI cocok; `bun build` → `dist/main.js`. Stage runtime `node:22-bookworm-slim`, user non-root, `DATA_DIR=/data`, `CMD node dist/main.js` (tanpa `--env-file`; env dari Dokploy).
- **API** `apps/api/Dockerfile`: `oven/bun:1-slim`, install produksi dengan filter workspace, `CMD bun src/index.ts`.
- Root `.dockerignore`: `node_modules`, `.env*` (kecuali example), `data/`, `*.db`, `.git`, `.next`, `.open-next`, service account JSON, `docs`.
- `sqlite.ts` membaca `DATA_DIR` (default `data`, perilaku lokal tidak berubah).
- **Catatan Dokploy gateway:** volume bernama `wawa-gateway-prod-data` / `wawa-gateway-staging-data` di-mount ke `/data`; replicas = 1; Swarm update order **stop-first** (supaya tidak ada dua instance sesaat saat redeploy).

### 3. CI/CD (`.github/workflows/`)
- `ci.yml` — trigger: push & PR ke `dev`/`main`. Job `changes` (paths-filter; perubahan `bun.lock`/`package.json` root dianggap mengubah semua app). Per app yang berubah: `bun install --frozen-lockfile` → typecheck (`tsc --noEmit`) → build (gateway `bun build`, api `bun build`, dashboard `opennextjs-cloudflare build`).
- Deploy (hanya pada push, `needs` cek lolos): GitHub Environment `staging` (branch dev) / `production` (branch main).
  - gateway/api: `curl -X POST $DOKPLOY_URL/api/application.deploy` dengan header `x-api-key` dan `applicationId` dari secret environment.
  - dashboard: `opennextjs-cloudflare deploy` (staging memakai `--env staging` → worker terpisah `wawa-scheduler-dashboard-staging`). `NEXT_PUBLIC_*` dari GitHub Environment variables saat build.
- `stop-staging.yml` — `workflow_dispatch` manual: `application.stop` untuk gateway & api staging.
- Script dashboard tidak lagi wajib `.env.production` (CI menyuntik env; lokal tetap bisa pakai file).
- `docs/DEPLOY.md`: checklist manual Dokploy (4 app, source GitHub, Dockerfile path, context `.`, auto-deploy OFF, env, volume, stop-first, API key) & Cloudflare (API token scope Workers, account ID) & GitHub (Environments, secrets, variables, branch protection opsional).

### 4. CLAUDE.md + penjaga JID
- `CLAUDE.md` root: arsitektur 3 app & alur data (dashboard → api → gateway → WA), cara run, lingkungan, aturan wajib (hanya nomor/grup/channel DEV; jangan pernah memakai kredensial/JID prod; jangan commit secret; jangan push).
- `apps/gateway/CLAUDE.md` & `apps/dashboard/CLAUDE.md`: `@AGENTS.md` + aturan spesifik. `apps/api/CLAUDE.md`: aturan spesifik (tidak ada AGENTS.md).
- **Penjaga:** fungsi murni `isSendAllowed(jid, env)` di `apps/gateway/src/whatsapp/sendGuard.ts`, dipasang dengan membungkus `sock.sendMessage` di `createClient` (satu titik untuk semua pengiriman). Aturan: `APP_ENV === "production"` → semua boleh; selain itu (termasuk `APP_ENV` kosong — fail-closed) → JID harus ada di `DEV_ALLOWED_JIDS` (koma), jika tidak: lempar error dan log. Saat startup non-prod, peringatan jika `GROUP_JID`/`CHANNEL_JID`/`EDUWISATA_JID` tidak ada di daftar. Konsekuensi: nomor tester dev wajib ada di `DEV_ALLOWED_JIDS` agar bisa menerima balasan bot. Diuji dengan `node --test` (test-first).

## Commit
Claude **tidak** menjalankan `git commit`/`git push`. Di akhir tiap bagian (0 fondasi, 1 kredensial, 2 docker, 3 CI/CD, 4 CLAUDE.md + penjaga) Claude menyarankan file yang di-commit dan pesannya dengan format `type(scope): ringkasan`. Satu-satunya perintah git yang mengubah index adalah `git rm --cached` untuk file kredensial (izin sudah diberikan lewat desain ini).

## Diserahkan ke builder
Versi persis action GitHub, detail flag `bun install --filter`, isi komentar `.env.example`, format log penjaga.

## Revisi setelah review (2026-12-21)
- `.mcp.json` ternyata URL MCP dokumentasi publik (tanpa token): dikembalikan apa adanya, dikeluarkan dari rotasi & filter-repo.
- Pointer eduwisata di luar production memakai `bot_settings/eduwisata_state_dev` agar staging tidak memajukan pointer production.
