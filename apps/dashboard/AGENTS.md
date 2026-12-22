<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# AGENTS.md

Panduan untuk coding agent (dan manusia) yang bekerja di repo **wawa-dashboard**.

## Aturan kerja (wajib)

- **Jangan langsung mengubah kode untuk perbaikan atau fitur.** Tulis dulu usulannya di [design.md](design.md): masalah, penyebab, perubahan yang diusulkan (dengan potongan kode), dan dampaknya. Pemilik repo yang memutuskan mana yang di-acc. Kode baru diubah setelah usulan disetujui.
- Analisis tetap dikerjakan sampai tuntas, termasuk membaca dua repo lain di bawah. Yang ditunda hanya penerapan perubahannya.
- Bahasa UI, log, dan komentar: **Bahasa Indonesia**. Pertahankan gaya ini.

## Gambaran sistem

Dashboard untuk menjadwalkan postingan ke **saluran (channel/newsletter) WhatsApp**. Sistemnya terdiri dari tiga service yang berjalan terpisah:

| Service | Lokasi | Stack | Peran |
|---|---|---|---|
| **Dashboard** (repo ini) | `C:\Coding\wawa-dashboard` | Next.js 16, React 19, Tailwind 4, Firebase Auth, deploy ke Cloudflare via OpenNext | UI untuk login, membuat/mengedit jadwal, upload media, kelola whitelist email |
| **API** | `C:\Coding\WAWA-Forwarder-API` | Bun + Elysia, firebase-admin (Firestore), Cloudflare R2 | Simpan jadwal di Firestore, cron tiap menit yang memanggil Baileys, SSE ke dashboard, upload media ke R2 |
| **Bot Baileys** | `C:\Coding\WAWA-Forwarder` (bagian WhatsApp di `src/whatsapp`, endpoint di `src/api`) | Node + Express, `baileys` resmi ^7.2.4, SQLite | Socket WhatsApp yang benar-benar mengirim pesan ke saluran. Repo ini juga menjalankan fitur lain (forwarder chat ke grup admin, notifikasi Eduwisata) dan punya `AGENTS.md` sendiri |

### Alur kirim jadwal

```
Dashboard ──POST /api/schedule──▶ API ──simpan──▶ Firestore `schedules` (status: pending)
                                   │
                cron "* * * * *"   ▼
          ambil pending & scheduledAt <= now, klaim via transaksi (status: processing)
                                   │
                POST {BAILEYS_API_URL}/api/messages/send
                                   ▼
                     Baileys: fetch mediaUrl (kalau ada) ──▶ sock.sendMessage(channelJid, ...)
                                   │
      respons {status:"success"} ──▶ API set status posted, hapus media di R2
      respons lain / error       ──▶ API set status failed + errorMessage
                                   │
                   API emit SSE "REFRESH_SCHEDULES" ──▶ Dashboard fetch ulang daftar
```

Status jadwal: `pending` → `processing` → `posted` | `failed`. Ada juga `cancelled`. Jadwal `posted` dihapus otomatis oleh cron cleanup pukul 02:00 setelah 24 jam.

## Repo ini (dashboard)

### Perintah

```bash
bun dev            # next dev, membaca .env.local
bun run build      # next build --webpack dengan .env.production
bun run preview    # build OpenNext + preview Cloudflare lokal
bun run deploy     # build OpenNext + deploy ke Cloudflare (worker: wawa-scheduler-dashboard-new; normalnya lewat CI)
bun run lint       # eslint
```

Tidak ada test. Validasi perubahan dengan `bun run lint` dan `npx tsc --noEmit`.

### Struktur

```
src/
  app/
    page.tsx, login/page.tsx     # landing & login Google (Firebase Auth popup)
    dashboard/
      layout.tsx                 # sidebar, cek versi API lewat GET /api/info
      page.tsx                   # ringkasan jadwal
      schedule/page.tsx          # form + tabel jadwal, upload media, SSE realtime
      whitelist/page.tsx         # kelola email yang boleh login
      account/page.tsx
  context/AuthContext.tsx        # state user Firebase + cek GET /api/whitelist/check
  lib/firebase.ts                # init Firebase client
  utils/constants/channels.ts    # daftar saluran tujuan dari env NEXT_PUBLIC_CHANNELS (JSON)
```

### Environment

| Variabel | Kegunaan |
|---|---|
| `NEXT_PUBLIC_API_URL` | Base URL API Elysia. Fallback di kode: `http://localhost:6100` |
| `NEXT_PUBLIC_FIREBASE_*` | Config Firebase client (Auth) |

`.env.local` (dev) dan `.env.production` (build/deploy) tidak di-commit. `.env.example` belum mencantumkan `NEXT_PUBLIC_API_URL`.

### Konvensi

- Semua halaman dashboard adalah client component (`"use client"`). Data diambil langsung dari API dengan `fetch` + header `Authorization: Bearer <Firebase ID token>`.
- `API_BASE_URL` didefinisikan ulang di tiap file. Ikuti pola yang ada kalau menambah halaman.
- Saluran tujuan diatur lewat env `NEXT_PUBLIC_CHANNELS` (JSON `[{"channel_jid":"...@newsletter","name":"..."}]`, dibaca saat build), diparse di [src/utils/constants/channels.ts](src/utils/constants/channels.ts). Lokal/staging: hanya channel DEV. Akun WhatsApp bot harus berstatus **admin/owner** di saluran tersebut.
- SSE memakai `event-source-polyfill` karena perlu header Authorization. Token juga dikirim lewat query `?token=`.

## Kontrak antar service

**Dashboard → API** (semua butuh Bearer token, kecuali yang ditandai):

| Endpoint | Keterangan |
|---|---|
| `GET /api/info` | Publik, versi API |
| `GET /api/schedule/stream?token=` | SSE, token diverifikasi manual |
| `GET/POST /api/schedule`, `GET/PUT/DELETE /api/schedule/:id`, `POST /api/schedule/:id/cancel` | CRUD jadwal. `PUT` hanya untuk status `pending`/`failed` |
| `POST /api/upload` (multipart `file`), `POST /api/upload/url` | Upload ke R2. MIME yang diizinkan: jpeg, png, webp, mp4 (maks 50 MB), audio mp3/m4a/aac/ogg/opus (maks 16 MB, gateway mengubahnya jadi pesan suara Ogg Opus lewat ffmpeg) |
| `GET /api/stats/:jid?days=`, `POST /api/stats/:jid/snapshot` | Statistik saluran (snapshot harian). Snapshot manual khusus Super Admin |
| `GET /api/whitelist/check` | Cek apakah email user boleh masuk |
| `GET /api/wa/status` | Keadaan koneksi WhatsApp bot (badge sidebar, semua user) |
| `GET /api/wa/session`, `POST /api/wa/session/{pairing,restart,logout}` | Halaman Koneksi WhatsApp, khusus Super Admin. Diteruskan ke gateway `/api/session` |
| `GET/POST /api/whitelist`, `DELETE /api/whitelist/:id` | Kelola whitelist |

**API → Baileys**: `POST {BAILEYS_API_URL}/api/messages/send` dengan body `{ scheduleId, channelJid, text, mediaUrl, mediaType, poll }` (`mediaType`: image, video, audio = pesan suara, poll; `poll`: `{ question, options[], multiple }`). Baileys membalas `{ status: "success", data }` atau `{ error }` dengan HTTP 4xx/5xx. Endpoint ini tanpa autentikasi dan baru `listen` setelah socket WhatsApp `open` pertama kali.

## Hal yang perlu diwaspadai

- Untuk tujuan `@newsletter`, `sock.sendMessage` di Baileys **tidak menunggu ack server**. Pesan yang ditolak WhatsApp tetap dilaporkan sukses, jadi status `posted` di dashboard belum tentu berarti pesan muncul di saluran. Lihat [design.md](design.md).
- Versi dependency dikunci oleh `bun.lock` di root monorepo (`baileys` resmi ^7.2.4).
- Mode "Direct URL" di form jadwal menyimpan URL apa adanya. Media diunduh oleh Baileys saat jadwal jalan, tidak lewat R2.
- Jadwal yang tertahan di `processing` (misalnya API restart saat sedang mengirim) tidak bisa diedit atau dikirim ulang dari dashboard.
- **API lokal dan production memakai project Firebase yang sama.** Kalau keduanya memakai koleksi `schedules`, cron keduanya berebut jadwal. Set `SCHEDULE_COLLECTION=schedules_dev` di `.env.local` API. Field `processedBy` di dokumen jadwal menunjukkan instance mana yang memprosesnya.
- Debug masalah kirim: klik teks error di tabel jadwal (detail + `processedBy`), log `[Cron Scheduler]` di API, log `[Baileys API][<scheduleId>]` di bot, dan `GET {BAILEYS_API_URL}/health`.
