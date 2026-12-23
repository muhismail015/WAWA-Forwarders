# Deploy WAWA-Forwarders

| Branch | Lingkungan | Versi | Image GHCR | Dokploy (project `wawa-forwarders`) | Dashboard (Cloudflare) |
|---|---|---|---|---|---|
| `dev` | staging | `vX.Y.Z-dev.N` (pre-release) | `:staging` | `wa-gateway-staging`, `wa-api-staging` | Worker `wawa-scheduler-dashboard-new`, preview alias `staging` |
| `main` | production | `vX.Y.Z` | `:latest` | `wa-gateway-prod`, `wa-api-prod` | Worker `wawa-scheduler-dashboard-new`, versi aktif |

Dashboard memakai **satu worker**. Push ke `dev` hanya meng-upload versi baru dengan preview alias `staging` (`https://staging-wawa-scheduler-dashboard-new.<subdomain>.workers.dev`); versi production tidak berubah. Push ke `main` men-deploy versi aktif. Preview URL tidak bisa diberi custom domain. Worker lama `wawa-scheduler-dashboard` (`scheduler.mismail.my.id`) tidak disentuh CI. Saat production pindah, pindahkan custom domain-nya ke worker baru.

Image: `ghcr.io/muhismail015/wawa-forwarders-gateway` dan `ghcr.io/muhismail015/wawa-forwarders-api`. Setiap build diberi dua tag: versi (tetap, untuk rollback) dan `:staging`/`:latest` (yang ditarik Dokploy).

Alur push di [ci.yml](../.github/workflows/ci.yml):

1. `changes`: deteksi app yang berubah.
2. `check-*`: typecheck, test, build, `docker build` (tanpa push).
3. `versioning`: hitung versi dari conventional commit ([Indah-Berbagi-Foundation/ci-workflows](https://github.com/Indah-Berbagi-Foundation/ci-workflows) `versioning.yml`). `feat` = minor, `!` = major, lainnya = patch.
4. `build-*`: build dan push image ke GHCR (`docker-build-push.yml`).
5. `deploy-*`: panggil API Dokploy `application.deploy` ([dokploy.sh](../.github/scripts/dokploy.sh)). Dokploy menarik ulang image `:staging`/`:latest`. Dashboard: `opennextjs-cloudflare deploy`.
6. `release`: tag git + GitHub Release berisi changelog.

PR hanya menjalankan cek. Kalau Application ID untuk branch itu belum diisi di secrets, deploy **dilewati dengan warning** (job tidak gagal), jadi push ke `main` aman walaupun prod belum disiapkan. Karena Dokploy menarik image yang sudah dibangun CI, yang di-deploy selalu commit yang sudah lolos cek.

Setelah `dev` di-merge ke `main`, matikan staging dengan **Actions → Stop staging → Run workflow** ([stop-staging.yml](../.github/workflows/stop-staging.yml)). Push berikutnya ke `dev` hanya menyalakan app yang **berubah**. App lain dinyalakan dengan tombol **Deploy** di Dokploy.

Rollback: di Dokploy, ganti image ke tag versi lama (mis. `...-gateway:v1.2.0-dev.3`), Deploy. Kembalikan ke `:staging`/`:latest` setelahnya, supaya deploy dari CI kembali berlaku.

---

## Staging (kerjakan ini dulu)

### 1. Dokploy: persiapan sekali

1. **API key:** Settings → Profile → **API/CLI** → Generate. Nilainya → repository secret `DOKPLOY_API_KEY`.
2. **URL panel** (mis. `https://dokploy.domainmu.com`, tanpa `/` di akhir) → repository secret `DOKPLOY_URL`.
3. **Token baca GHCR** (repo private → image private): GitHub → Settings → Developer settings → Personal access tokens → **Tokens (classic)** → scope **`read:packages`** saja. Token ini dipakai Dokploy untuk menarik image, bukan disimpan di GitHub.
4. Project **`wawa-forwarders`**. Disarankan buat environment `staging` di project ini untuk service staging, supaya terpisah dari `production`.
5. GitHub App Dokploy **tidak** diperlukan. Dokploy tidak mengambil kode dari GitHub, hanya menarik image.

Image baru ada di GHCR setelah CI pertama kali sukses push ke `dev`. Sebelum itu, deploy di Dokploy akan gagal "image not found". Itu normal.

### 2. Dokploy: service `wa-gateway-staging`

Create Service → Application → nama `wa-gateway-staging`.

| Bagian | Isi |
|---|---|
| Provider | **Docker** |
| Docker Image | `ghcr.io/muhismail015/wawa-forwarders-gateway:staging` |
| Registry URL | `ghcr.io` |
| Username / Password | username GitHub / token classic `read:packages` (langkah 1.3) |
| Build Type | diabaikan (tidak ada build di Dokploy) |
| Autodeploy | **OFF** (deploy dipicu GitHub Actions setelah image di-push) |
| Environment | template siap-tempel dari Claude (`wa-gateway-staging.env`), lihat juga [apps/gateway/.env.example](../apps/gateway/.env.example) |
| Advanced → Volumes | **Volume Mount**: name `wa-gateway-staging-data`, mount path **`/data`** |
| Advanced → Swarm → Mode | `{"Replicated": {"Replicas": 1}}` |
| Advanced → Swarm → Update Config | `{"Parallelism": 1, "Order": "stop-first", "FailureAction": "rollback"}` |
| Domains | **jangan dipasang** di staging. Tidak ada pemanggil dari luar; api memanggil gateway lewat jaringan internal Dokploy. Gateway sebaiknya tidak terbuka ke internet kecuali untuk webhook eduwisata di production (lihat bagian Production). |

Salin **Application ID** dari URL halaman service (`.../services/application/<ID>`) → repository secret `DOKPLOY_GATEWAY_STAGING_APP_ID`.
Salin juga **App Name** internal, yaitu teks kecil di bawah judul service (mis. `wawaforwarders-wagatewaystaging-xxxxxx`). Ini hostname gateway di jaringan internal Dokploy, dipakai api sebagai `BAILEYS_API_URL`.

Env penting untuk staging:

- `APP_ENV=staging`: penjaga kirim aktif. Hanya JID di `DEV_ALLOWED_JIDS` yang boleh dikirimi.
- `WA_PAIRING_NUMBER=6289675534789`: nomor WA staging, untuk login lewat kode pairing (lihat langkah 4).
- `WA_EXPECTED_NUMBER=6289675534789`: hanya nomor ini yang boleh tertaut ke gateway staging. Nomor lain yang tertaut (lewat QR atau kode pairing dari dashboard) langsung dikeluarkan. Di production isi dengan nomor bot prod.
- Koneksi juga bisa dikelola dari dashboard: **Pengaturan > Koneksi WhatsApp** (Super Admin), untuk scan QR, minta kode pairing, sambung ulang, atau keluarkan bot. Butuh `GATEWAY_API_TOKEN` terisi; tanpa token, fitur ini ditolak gateway.
- `DEV_ALLOWED_JIDS`: grup dev, channel "Testing (Dev Only)", dan nomor tester (`62xxx@s.whatsapp.net`, juga `xxx@lid` kalau log blokir menunjukkan LID).
- Eduwisata di staging mati secara default (`EDUWISATA_SPREADSHEET_ID` kosong = gateway tidak membaca sheet apa pun). Sheet production berisi data pelanggan asli, jadi **jangan** pakai sheet itu atau key Google production di staging. Untuk menguji: buat salinan sheet berisi data contoh (kolom A:P sama), service account dev yang di-share Viewer ke salinan itu, lalu isi `EDUWISATA_SPREADSHEET_ID` (ID salinan), `GOOGLE_SA_CREDENTIALS_B64` (key dev), `FIREBASE_WEB_*`, dan `EDUWISATA_JID` = grup testing yang ada di `DEV_ALLOWED_JIDS`. Uji: tambah baris di salinan, lalu **Sambungkan ulang** di halaman Koneksi WhatsApp dashboard staging (gateway memeriksa sheet setiap tersambung). Staging tidak butuh domain atau Apps Script. Run pertama hanya mencatat jumlah baris (`eduwisata_state_dev`), jadi baris baru ditambah setelahnya.

### 3. Dokploy: service `wa-api-staging`

Sama seperti gateway, dengan perbedaan:

| Bagian | Isi |
|---|---|
| Docker Image | `ghcr.io/muhismail015/wawa-forwarders-api:staging` (provider Docker, registry sama, Autodeploy OFF) |
| Environment | template `wa-api-staging.env`. Nilai secret (Firebase Admin, R2) disalin dari `apps/api/.env.local` |
| `BAILEYS_API_URL` | `http://<App Name wa-gateway-staging>:3000` (jaringan internal Dokploy) |
| `SCHEDULE_COLLECTION` | `schedules_dev` (Firebase dipakai bersama production) |
| `STATS_CHANNEL_JIDS` | JID channel DEV yang statistiknya dicatat tiap hari (dipisah koma). Kosong = statistik mati. Koleksi `channel_posts_dev`/`channel_stats_dev` dipilih otomatis dari `APP_ENV` |
| `FRONTEND_URL` | JSON array origin dashboard staging, mis. `["https://staging.dashboard.domainmu.com","http://localhost:3000"]` |
| Domains | pasang domain (mis. `api-staging.domainmu.com` → port 3000). Domain ini dipakai dashboard sebagai `NEXT_PUBLIC_API_URL` |
| Volume / Swarm | tidak perlu volume. Replicas 1 disarankan (cron jadwal berjalan di setiap instance) |

Application ID → repository secret `DOKPLOY_API_STAGING_APP_ID`.

### 4. Login WhatsApp nomor staging (kode pairing)

1. Pastikan **tidak ada gateway lain** (termasuk `bun run dev` di laptop) yang sedang memakai nomor 0896-7553-4789. Satu nomor hanya boleh dipakai satu instance.
2. Setelah CI pertama di `dev` sukses (image `:staging` ada di GHCR), buka `wa-gateway-staging` di Dokploy → tab **Logs** (atau klik **Deploy** kalau belum jalan).
3. Tunggu blok berikut di log:
   ```
   🔑 KODE PAIRING untuk 6289675534789: ABCD-EFGH
   ```
4. Di HP dengan nomor 0896-7553-4789: **WhatsApp → Setelan → Perangkat tertaut → Tautkan perangkat → "Tautkan dengan nomor telepon saja"** → ketik kodenya.
5. Log akan menampilkan reconnect (kode 515 itu normal), lalu `✅ CONNECTED sebagai 6289675534789...`. Sesi tersimpan di volume `wa-gateway-staging-data`. Deploy berikutnya tidak perlu login lagi.
6. Setelah terhubung, log `🧭 [dev] Grup yang diikuti nomor ini` menampilkan JID semua grup. Pastikan bot sudah dimasukkan ke grup dev, dan jadikan admin di channel "Testing (Dev Only)" supaya bisa posting.

Kode pairing kedaluwarsa dalam beberapa menit. Kalau terlewat, **Restart** service untuk mendapat kode baru. Kalau ingin memakai QR, kosongkan `WA_PAIRING_NUMBER`. QR teks di log Dokploy sering rusak tampilannya, jadi pairing lebih disarankan.

### 5. GitHub: repository secrets

Settings → Secrets and variables → **Actions** → tab **Secrets** → *New repository secret*:

| Secret | Dari |
|---|---|
| `DOKPLOY_URL` | URL panel Dokploy |
| `DOKPLOY_API_KEY` | Dokploy → Profile → API/CLI |
| `DOKPLOY_GATEWAY_STAGING_APP_ID` | Application ID `wa-gateway-staging` |
| `DOKPLOY_API_STAGING_APP_ID` | Application ID `wa-api-staging` |
| `DOKPLOY_GATEWAY_PROD_APP_ID`, `DOKPLOY_API_PROD_APP_ID` | nanti, saat production disiapkan |

Push image ke GHCR memakai `GITHUB_TOKEN` bawaan, jadi tidak perlu secret tambahan. Kalau job `build-*` atau `release` gagal dengan "permission denied", buka Settings → Actions → General → **Workflow permissions** → pilih **Read and write permissions**.

### 6. Uji staging

1. Push ke `dev` → tab Actions: `check-*` → `versioning` → `build-*` (image muncul di tab Packages profil GitHub) → `deploy-*` memanggil Dokploy → `release` (pre-release `vX.Y.Z-dev.N`).
2. Login nomor staging (langkah 4). Kalau gateway sudah di-deploy manual sebelum image ada, klik **Deploy** lagi setelah CI pertama sukses.
3. Kirim pesan dari HP tester ke 0896-7553-4789 → harus diteruskan ke grup dev.
4. Dari HP yang **tidak** ada di `DEV_ALLOWED_JIDS` → balasan bot diblokir, log menampilkan `🚫 [sendGuard] Kirim ke <JID> diblokir`. JID ini bisa disalin ke allowlist kalau memang nomor tester.
5. Dari dashboard staging, buat jadwal ke channel "Testing (Dev Only)" → api-staging mengirim lewat gateway-staging.

---

## Production (nanti)

- Service `wa-gateway-prod` dan `wa-api-prod` dibuat seperti staging, dengan image **`:latest`**, `APP_ENV=production`, JID prod, tanpa `DEV_ALLOWED_JIDS`, `SCHEDULE_COLLECTION=schedules`, volume `wa-gateway-prod-data`. Application ID → `DOKPLOY_GATEWAY_PROD_APP_ID` / `DOKPLOY_API_PROD_APP_ID`.
- Gateway prod butuh domain hanya untuk webhook Google Sheets (`POST /api/webhook/sheets`, eduwisata), yang dipanggil Apps Script dari luar. Buka **path itu saja**: Domains di `wa-gateway-prod` → Host `wawa-wa-bot.mismail.my.id`, **Path `/api/webhook`**, Strip Path OFF, port 3000, HTTPS mengikuti pengaturan domain `wa-api-staging` (lewat Cloudflare Tunnel: HTTPS di Dokploy OFF, TLS ditangani Cloudflare). Path lain (`/api/messages`, `/api/session`, dst.) tidak di-route ke internet. Endpoint webhook tetap butuh `Authorization: Bearer <GATEWAY_API_TOKEN>`; Apps Script menyimpan token di Properti Skrip `GATEWAY_TOKEN` dan mengirimnya sebagai header. Jangan pakai quick tunnel `trycloudflare.com`: alamatnya berganti setiap restart.
- **Checklist sebelum production / sebelum repo public** (ditunda, jangan lupa):
  - Rotasi key service account Google Sheets lalu hapus file JSON lama dari riwayat git (lihat [SECURITY-ROTATION.md](SECURITY-ROTATION.md)).
  - `GATEWAY_API_TOKEN` prod berbeda dari staging, diisi di `wa-gateway-prod` dan `wa-api-prod`.
  - Pindahkan custom domain `scheduler.mismail.my.id` dari worker lama ke `wawa-scheduler-dashboard-new`.
- **Memindahkan sesi production yang sudah ada** (tidak perlu login ulang, whitelist tetap). Lakukan di server Dokploy **sebelum** deploy pertama `wa-gateway-prod`:
  ```bash
  # Matikan gateway lama dulu (1 nomor = 1 instance). Salin session.db (+ -wal/-shm kalau ada).
  docker volume create wa-gateway-prod-data
  docker run --rm -v wa-gateway-prod-data:/data -v /path/ke/folder-db-lama:/src:ro alpine \
    sh -c 'cp /src/session.db* /data/ && chown -R 1000:1000 /data && ls -lnd /data && ls -ln /data'
  ```
  Baileys sekarang versi resmi 7.2.4 (sebelumnya fork `@itsliaaa/baileys`). Sesi lama seharusnya tetap terbaca. Folder `/data` juga harus milik uid 1000 (`chown -R`), bukan hanya filenya: SQLite membuat file journal di folder itu, dan folder milik root membuat gateway crash dengan `SQLITE_READONLY_DIRECTORY`. Kalau muncul `loggedOut` / `badSession`, gateway otomatis menghapus sesi dan kembali ke mode QR; login ulang lewat dashboard (Koneksi WhatsApp). Whitelist tetap ada.
- Kalau log menampilkan `🛑 Sesi WA dibuka instance lain (440)`, gateway sengaja tidak reconnect. Matikan instance lain yang memakai nomor yang sama, lalu Restart.

## Dashboard (Cloudflare)

Dashboard masih memakai **GitHub Environments** (`staging` untuk branch `dev`, `production` untuk `main`), karena variabel `NEXT_PUBLIC_*` berbeda per lingkungan:

1. Cloudflare → My Profile → API Tokens → template **Edit Cloudflare Workers** → secret `CLOUDFLARE_API_TOKEN`. Account ID → secret `CLOUDFLARE_ACCOUNT_ID`. Isi di kedua environment, atau sebagai repository secret.
2. Variables per environment: `NEXT_PUBLIC_API_URL` (domain api env tsb), `NEXT_PUBLIC_FIREBASE_*` (6 key), `NEXT_PUBLIC_CHANNELS` (JSON satu baris: staging = channel DEV saja), `NEXT_PUBLIC_SITE_URL` (URL publik dashboard tanpa garis miring akhir, untuk og:image, canonical, dan sitemap). `NEXT_PUBLIC_ALLOW_INDEXING` tidak perlu diisi: CI mengisinya `true` hanya di `main`.
3. Kalau worker pernah terhubung ke Workers Builds (Git integration), putuskan integrasinya supaya tidak ada dua jalur deploy.
4. Tambahkan domain dashboard ke Firebase Auth → Authorized domains.

## Operasional

- Backup sesi: salin `/data/session.db` dari volume sebelum operasi berisiko.
- Ganti nomor WA: stop service, hapus/rename volume, deploy ulang, login dengan nomor baru.
