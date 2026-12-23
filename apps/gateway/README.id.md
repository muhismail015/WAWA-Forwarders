<h1><img src="../dashboard/src/app/icon.svg" width="32" alt="" align="top"> Gateway</h1>

[English](README.md) · **Bahasa Indonesia**

Bot WhatsApp ([Baileys](https://github.com/WhiskeySockets/Baileys)) yang memegang nomor bot. Semua pesan keluar lewat sini.

## Yang dikerjakan

```mermaid
flowchart LR
  U[Chat pribadi] -- diteruskan --> GA[Grup admin]
  GA -- .rep --> U
  API[API] -- jadwal --> CH[Saluran]
  SH[Google Sheet] -- reservasi baru --> GE[Grup eduwisata]
```

## Perintah di grup admin

Huruf besar atau kecil sama saja. Ketik `.cmd` di grup untuk daftar lengkap dengan contoh.

| Perintah | Fungsi |
|---|---|
| `.rep <pesan> &<nama>&` | Reply pesan terusan untuk membalas pengirim. ⏳ lalu ✅ atau ❌ |
| `.wladd`, `.wldel`, `.wllist` | Kelola admin yang boleh `.rep` |
| `.dbinfo`, `.dbgetall`, `.dbdel`, `.dbclear` | Cek dan bersihkan riwayat pesan |
| `.cmd`, `.help` | Daftar perintah |

## HTTP API

Semua `/api/*` butuh `Authorization: Bearer <GATEWAY_API_TOKEN>`.

| Endpoint | Fungsi |
|---|---|
| `POST /api/messages/send` | Kirim postingan terjadwal (dipanggil API) |
| `GET /api/newsletter/:jid/stats` | Statistik saluran |
| `/api/session` | Status, pairing, restart, logout sesi WA |
| `POST /api/webhook/sheets` | Pemicu eduwisata dari Apps Script |
| `GET /health` | Cek hidup |

## Menjalankan

```bash
bun run dev        # lokal, membaca .env.local
bun run test
bun run build && bun run start
```

Runtime Node 22. Data sesi dan riwayat disimpan di SQLite dalam `DATA_DIR` (di Docker: volume `/data`).

## Env

Daftar lengkap dan penjelasannya ada di [.env.example](.env.example). Yang wajib diperhatikan:

- `APP_ENV`: selain `production`, kiriman hanya boleh ke `DEV_ALLOWED_JIDS`.
- `GROUP_JID`, `CHANNEL_JID`, `EDUWISATA_JID`: tujuan pesan.
- `WA_EXPECTED_NUMBER`: gateway menolak sesi dari nomor lain.
- `EDUWISATA_SPREADSHEET_ID`: kosong di production berarti sheet asli. Di luar production, kosong berarti eduwisata mati.

Panduan kode lebih rinci: [AGENTS.md](AGENTS.md).
