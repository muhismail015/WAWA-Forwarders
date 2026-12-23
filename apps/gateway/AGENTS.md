# AGENTS.md

Panduan untuk coding agent (dan manusia) yang bekerja di repo **WAWA-Forwarder**.

## Gambaran proyek

Bot WhatsApp berbasis [Baileys](https://github.com/WhiskeySockets/Baileys) resmi (`baileys` ^7.2.4) yang:

1. **Meneruskan chat pribadi ke grup admin.** Setiap pesan masuk dari chat pribadi diteruskan ke grup `GROUP_JID` dengan header (nama, nomor, tanggal).
2. **Membalas balik dari grup.** Admin yang ada di whitelist me-reply pesan terusan di grup dengan `.rep <pesan> &<nama admin>&`, lalu bot mengirim balasan itu ke pengirim asli.
3. **Mengotomasi notifikasi Eduwisata.** Saat webhook dari Google Sheets masuk, bot membaca baris baru di spreadsheet reservasi (form Tally) dan mengirim ringkasannya ke `EDUWISATA_JID`. Posisi baris terakhir disimpan di Firestore.
4. **Menyediakan HTTP API** (Express) untuk mengirim pesan dari layanan lain.

Bahasa UI/log/komentar di kode: **Bahasa Indonesia**. Pertahankan gaya ini.

## Stack

- Node.js, TypeScript (ESM, `"type": "module"`, `module: nodenext`)
- `baileys` untuk WhatsApp, `better-sqlite3` untuk session dan data lokal
- `express` v5 untuk API
- `firebase` (Firestore client SDK) untuk state automation
- `googleapis` (Sheets v4, service account) untuk membaca spreadsheet
- `moment-timezone`, default `Asia/Jakarta`, locale `id`

## Perintah

```bash
bun run dev        # development: tsx + --watch, membaca .env.local (runtime Node)
bun run build      # bundle ke dist/ dengan bun (packages external)
bun run build-tsc  # alternatif build pakai tsc
bun run preview    # jalankan dist/ dengan .env.local
bun run start      # jalankan dist/ (env dari environment, mis. Dokploy)
bun run migrate    # jalankan dist/database/migrate.js (hanya ada kalau build pakai tsc)
bun run typecheck  # tsc --noEmit
bun run test       # node --test src/**/*.test.ts
```

Bagian dari monorepo Bun: hanya ada satu `bun.lock` di root. Menambah dependency → `bun install` di root.

## Environment variable

Dibaca di [src/config/index.ts](src/config/index.ts) lewat `dotenv` dan juga `--env-file`:

| Variabel | Kegunaan |
|---|---|
| `GROUP_JID` | Grup admin, tujuan forward dan sumber perintah `.rep` / `.db*` / `.wl*` |
| `CHANNEL_JID` | Channel (newsletter); saat ini tidak dipakai di logika utama |
| `EDUWISATA_JID` | Tujuan notifikasi reservasi Eduwisata. Di luar production wajib ada di `DEV_ALLOWED_JIDS`, kalau tidak eduwisata non-aktif (sheet tidak dibaca) |
| `PORT` | Port Express API |
| `SUPER_ADMIN_NUM` | Nomor super admin (format `628xx`, pisahkan dengan koma). Selalu lolos whitelist, tidak disimpan di DB, tidak bisa dihapus lewat `.wldel` |
| `WHITELISTED_NUM` | Hanya dipakai oleh kode migrasi yang sedang dikomentari |
| `APP_ENV` / `DEV_ALLOWED_JIDS` | Selain `production`, kirim hanya ke JID di allowlist ([src/whatsapp/sendGuard.ts](src/whatsapp/sendGuard.ts)) |
| `DATA_DIR` | Folder `session.db` (default `data`, Docker `/data`) |
| `GOOGLE_SA_CREDENTIALS_B64` | JSON service account Google Sheets, base64 |
| `EDUWISATA_SPREADSHEET_ID` | ID sheet reservasi. Kosong: production memakai sheet production, selain production eduwisata mati ([src/config/eduwisataSheet.ts](src/config/eduwisataSheet.ts)) |
| `FIREBASE_WEB_*` | Config Firebase web (Firestore) |

Daftar lengkap ada di [.env.example](.env.example). File `.env*` di-gitignore. Jangan pernah commit isinya.

## Struktur

```
src/
  main.ts                 # entry: buat client, daftarkan event, restart handler, cleanup DB harian
  auth.ts                 # auth state Baileys disimpan di SQLite (wa_creds, wa_keys)
  config/
    index.ts              # CONFIG dari env
    env.ts                # decodeBase64Json, requireEnv (error hanya menyebut nama env)
    firebase.ts           # init Firestore dari FIREBASE_WEB_*
    r2.ts                 # kosong (placeholder)
  database/
    sqlite.ts             # buka <DATA_DIR>/session.db (DB_PATH) + CREATE TABLE IF NOT EXISTS
    messages.ts           # CRUD wa_messages (mapping pesan terusan -> pengirim asli)
    whitelist.ts          # CRUD wa_whitelist
    migrate.ts            # skrip migrasi manual (isinya dikomentari)
  whatsapp/
    client.ts             # makeWASocket + simpan creds
    event.ts              # handler messages.upsert, connection.update, call (auto-reject)
    commands/
      index.ts            # commandsMap: ".perintah" -> fungsi
      forwarder.ts        # forward private->grup dan balas .rep grup->private
      db*.ts              # .dbinfo .dbgetall .dbdel .dbclear
      whitelist.ts        # .wladd .wldel .wllist
      help.ts             # .cmd / .help: daftar perintah (perintah baru wajib ditambahkan di sini)
    automations/
      eduwisata.ts        # baca GSheet, kirim baris baru, update Firestore
    types.ts              # kosong
  api/
    index.ts              # Express app: GET /health, /api/messages, /api/webhook
    routes/, controllers/ # POST /api/messages/send, POST /api/webhook/sheets
  queue/messageQueue.ts   # antrean global, jeda acak 3–6 detik per job (anti-spam)
  services/
    gsheetService.ts      # getSheetRows (read-only)
    firebaseService.ts    # get/setLastProcessedRow di bot_settings/eduwisata_state
    r2Service.ts, scheduleService.ts  # kosong (placeholder)
  utils/                  # checkGroup, downloadMedia, getContextInfo, parseRep
data/session.db           # SQLite runtime (gitignored)
```

## Alur penting

**Pesan masuk** ([src/whatsapp/event.ts](src/whatsapp/event.ts)):
1. Ambil teks dari `conversation`, `extendedTextMessage`, atau caption media.
2. `forwarder()` selalu dijalankan lebih dulu untuk semua pesan.
3. Kalau kata pertama ada di `commandsMap`, cek whitelist pengirim (`participantAlt`), lalu jalankan command.

**Forward dan reply** ([src/whatsapp/commands/forwarder.ts](src/whatsapp/commands/forwarder.ts)):
- Private → grup: per tipe pesan (text, image, video, audio, document, contact, location) dikirim lewat `addToQueue`, lalu ID pesan terkirim disimpan ke `wa_messages` bersama `user_jid` dan `raw_msg` asli.
- Grup → private: admin me-reply pesan terusan, `stanzaId` dicari di `wa_messages`, lalu balasan dikirim ke `user_jid` dengan mengutip `raw_msg`. Bot memberi react ✅/❌/🚫 di grup.
- Format perintah di-parse oleh [src/utils/parseRep.ts](src/utils/parseRep.ts): `.rep <pesan>` dengan suffix opsional `&Nama&` (default `admin`). Huruf besar/kecil bebas untuk semua perintah (`.REP`, `.DbInfo`): `commandGate` menormalkan kata perintah, `.rep` dikenali lewat `isRepCommand`. Status `.rep`: ⏳ saat diproses, lalu ✅/❌.

**Eduwisata** ([src/whatsapp/automations/eduwisata.ts](src/whatsapp/automations/eduwisata.ts)):
- Dipicu oleh `POST /api/webhook/sheets` dan sekali setiap koneksi `open`.
- Run pertama (Firestore kosong) hanya menyimpan jumlah baris saat itu tanpa mengirim apa pun.
- Kolom `Sheet1!A:P` di-destructure berdasarkan posisi. Kalau urutan kolom di form/sheet berubah, mapping ini harus ikut diubah.
- Flag `isProcessing` mencegah eksekusi paralel.

**Retensi data** (`main.ts`): setiap 24 jam, `wa_messages` yang lebih tua dari 30 hari dihapus dan `raw_msg` yang lebih tua dari 1 hari dikosongkan. Setelah itu, reply ke pesan lama masih jalan tetapi tanpa quote.

## Konvensi kode

- Import relatif **wajib berakhiran `.js`** (ESM nodenext), contoh `import { x } from "./foo.js"`.
- Import yang hanya berisi type pakai `import type` (`verbatimModuleSyntax` aktif).
- `tsconfig` strict, plus `noUncheckedIndexedAccess` dan `exactOptionalPropertyTypes`. Objek Baileys umumnya bertipe `any` (`sock: any, msg: any`). Ikuti pola itu daripada memaksakan tipe parsial.
- Signature command: `async (sock, msg, text) => void`. Daftarkan di `commandsMap` di [src/whatsapp/commands/index.ts](src/whatsapp/commands/index.ts). Kalau command tidak boleh diteruskan dari chat pribadi, tambahkan juga ke `ignoredCommands` di `forwarder.ts`.
- Command yang khusus untuk grup admin diawali `if (!isGroupMessage(msg)) return;`.
- Setiap pengiriman pesan keluar ke user/grup sebaiknya lewat antrean agar ada jeda anti-spam: `addToQueue` (tanpa menunggu hasil) atau `runInQueue` (Promise yang resolve/reject setelah job selesai, dipakai saat hasil kirim perlu diketahui). React boleh dikirim langsung.
- Balasan `.rep` memakai `runInQueue`, lalu [commands/replyStatus.ts](src/whatsapp/commands/replyStatus.ts) memberi ✅ hanya kalau terkirim, ❌ + keterangan kalau gagal (termasuk diblokir sendGuard).
- Query SQLite memakai `db.prepare(...).run/get/all` secara sinkron. Skema tabel baru ditambahkan di `sqlite.ts` dengan `CREATE TABLE IF NOT EXISTS`. Perubahan kolom pada tabel yang sudah ada ditaruh di `migrate.ts`.
- Log console memakai emoji dan bahasa Indonesia, mengikuti gaya yang sudah ada.

## Hal yang perlu diwaspadai

- **Kredensial hanya lewat env.** Service account Google dibaca dari `GOOGLE_SA_CREDENTIALS_B64` (kosong = eduwisata non-aktif), config Firebase dari `FIREBASE_WEB_*`. Jangan menambah file secret ke repo. Lihat [../../docs/SECURITY-ROTATION.md](../../docs/SECURITY-ROTATION.md).
- **Penjaga kirim.** Di luar `APP_ENV=production`, kiriman ke JID di luar `DEV_ALLOWED_JIDS` ditolak dengan `BlockedJidError`. Jangan dilonggarkan. Tambahkan JID dev ke env.
- **Versi WA Web.** [src/whatsapp/client.ts](src/whatsapp/client.ts) mengambil versi terbaru lewat `fetchLatestWaWebVersion()`. Jangan dihapus: versi bawaan Baileys cepat usang dan server menolaknya dengan error `405 Connection Failure` sebelum QR muncul.
- **Socket vs API server.** Express hanya `listen` sekali. Setiap reconnect cukup mengganti socket aktif lewat `startApiServer(sock)`, lalu controller mengambilnya via `getSock()`. Jangan menyimpan referensi `sock` lama di router/controller.
- **Format whitelist = nomor saja** (`62812345678`, tanpa `@s.whatsapp.net`), dicocokkan dengan `msg.key.participantAlt`. Mention berupa LID di-resolve via `sock.signalRepository.lidMapping.getPNForLID`. Data lama berformat JID dinormalisasi otomatis di `sqlite.ts`.
- **Logged out.** Kalau koneksi tertutup dengan `loggedOut` (401), gateway menghapus tabel `wa_creds`/`wa_keys` saja ([src/auth.ts](src/auth.ts) `clearAuthState`) lalu restart ke mode QR. Login ulang lewat dashboard (Koneksi WhatsApp) atau QR/kode pairing di log. Whitelist dan `wa_messages` tetap. Jangan menghapus `session.db` kecuali memang ingin mengosongkan whitelist juga.
- `event.ts` me-log seluruh payload pesan masuk (`JSON.stringify(msg)`), jadi log berisi data pribadi.
- Semua `/api/*` butuh `Authorization: Bearer <GATEWAY_API_TOKEN>` kalau token diisi (kosong = tanpa autentikasi, hanya untuk transisi). `/api/session*` selalu ditolak (503) kalau token kosong.

## Git

- Branch kerja: `dev` (staging). Branch produksi / target PR: `main`.
- Jangan commit `data/`, `dist/`, `node_modules/`, atau `.env*`.
