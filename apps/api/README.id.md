<h1><img src="../dashboard/src/app/icon.svg" width="32" alt="" align="top"> API</h1>

[English](README.md) · **Bahasa Indonesia**

Backend dashboard (Elysia di Bun). Menyimpan jadwal di Firestore, mengirimnya lewat gateway, dan menyimpan media di R2.

## Alur jadwal

```mermaid
flowchart LR
  D[Dashboard] -- POST /api/schedule --> A[API]
  A -- pending --> F[(Firestore)]
  C{{Cron tiap menit}} --> A
  A -- POST /api/messages/send --> G[Gateway]
  G -- sukses / gagal --> A
  A -- SSE --> D
```

Status: `pending` → `processing` → `posted` atau `failed` (`cancelled` bila dibatalkan). Jadwal `posted` dihapus otomatis setelah 24 jam.

## Endpoint

Semua butuh Firebase ID token, kecuali `GET /api/info`.

| Endpoint | Fungsi |
|---|---|
| `/api/schedule` | CRUD jadwal, batal, dan stream SSE |
| `/api/upload` | Upload media ke R2 (gambar, video maks 50 MB, audio maks 16 MB) |
| `/api/stats/:jid` | Statistik saluran |
| `/api/whitelist` | Email yang boleh login |
| `/api/wa` | Status dan sesi WhatsApp (diteruskan ke gateway) |
| `GET /api/info` | Versi dan environment |

## Menjalankan

```bash
bun run dev
bun run test
```

## Env

Lihat [.env.example](.env.example). Yang sering terlewat:

- `GATEWAY_API_TOKEN` harus sama dengan milik gateway di environment yang sama.
- `SCHEDULE_COLLECTION=schedules_dev` di lokal, supaya cron tidak berebut jadwal production.
- `STATS_CHANNEL_JIDS` berisi JID saluran yang sama dengan `NEXT_PUBLIC_CHANNELS` di dashboard.
- `APP_VERSION` diisi otomatis oleh CI dari tag rilis.
