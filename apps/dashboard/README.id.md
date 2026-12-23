<h1><img src="src/app/icon.svg" width="32" alt="" align="top"> Dashboard (WAWA Scheduler)</h1>

[English](README.md) · **Bahasa Indonesia**

<img src="src/app/opengraph-image.png" width="640" alt="WAWA Scheduler: tulis sekarang, tayang nanti">

Penjadwal postingan saluran WhatsApp. Next.js 16, jalan di Cloudflare Workers lewat OpenNext. Login dengan Google, hanya email di whitelist.

## Halaman

| Halaman | Isi |
|---|---|
| Ringkasan | Status jadwal, antrean kirim, aktivitas terbaru |
| Jadwal Postingan | Buat dan edit jadwal: teks, foto, video, polling, pesan suara |
| Statistik | Pengikut saluran per hari |
| Whitelist | Email yang boleh login |
| Koneksi WhatsApp | Status dan sambung ulang nomor bot (Super Admin) |

## Menjalankan

```bash
bun run dev
bun run typecheck
bun run lint
bun run build:cf   # build OpenNext
```

Pakai API dev atau staging di `.env.local`, bukan API production.

## Env

Semua `NEXT_PUBLIC_*` dibaca saat build. Di CI nilainya dari GitHub Environment `staging` atau `production`. Lihat [.env.example](.env.example).

- `NEXT_PUBLIC_API_URL`: alamat API.
- `NEXT_PUBLIC_CHANNELS`: daftar saluran tujuan, JSON `[{"channel_jid":"...@newsletter","name":"..."}]`.
- `NEXT_PUBLIC_FIREBASE_*`: config Firebase Auth.

## Deploy

Hanya lewat CI ke worker `wawa-scheduler-dashboard-new`: `dev` jadi preview `staging`, `main` jadi production. Jangan `bun run deploy` dari lokal.

Panduan kode: [AGENTS.md](AGENTS.md). Usulan perubahan UI dicatat di [design.md](design.md).
