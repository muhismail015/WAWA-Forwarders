<p align="center">
  <img src="apps/dashboard/src/app/icon.svg" width="72" alt="Logo WAWA">
</p>

<h1 align="center">WAWA-Forwarders</h1>

<p align="center"><a href="README.md">English</a> · <b>Bahasa Indonesia</b></p>

<p align="center">Bot WhatsApp penghubung WhatsApp ke WhatsApp, plus dashboard penjadwal postingan saluran.</p>

<p align="center">
  <img src="apps/dashboard/src/app/opengraph-image.png" width="720" alt="WAWA Scheduler: tulis sekarang, tayang nanti">
</p>

## Fitur

- **Forwarder:** chat pribadi ke nomor bot diteruskan ke grup admin, dan admin membalas dari grup dengan `.rep`.
- **Penjadwal saluran:** postingan teks, foto, video, polling, dan pesan suara dijadwalkan dari dashboard.
- **Notifikasi Eduwisata:** setiap reservasi baru di Google Sheet dikirim ke grup.
- **Statistik saluran:** jumlah pengikut harian.

## Arsitektur

```mermaid
flowchart LR
  D[Dashboard<br/>Next.js di Cloudflare] -- Firebase ID token --> A[API<br/>Elysia, Bun]
  A --> F[(Firestore)]
  A --> R[(R2 media)]
  A -- kirim jadwal --> G[Gateway<br/>Baileys, Node 22]
  S[Google Sheets] -- webhook --> G
  G --> W((WhatsApp))
  G --> Q[(SQLite<br/>sesi + whitelist)]
```

| App | Isi | Deploy |
|---|---|---|
| [gateway](apps/gateway) | Socket WhatsApp, forwarder, perintah grup, eduwisata | Dokploy (Docker) |
| [api](apps/api) | Jadwal, cron kirim, upload media, statistik | Dokploy (Docker) |
| [dashboard](apps/dashboard) | UI penjadwal | Cloudflare Workers |

## Mulai

```bash
bun install            # sekali, di root
bun run dev:gateway    # atau dev:api / dev:dashboard
bun run typecheck
bun run test
```

Isi env tiap app dari `.env.example` masing-masing ke `.env.local`.

## Lingkungan

| Branch | Environment | Nomor, grup, channel |
|---|---|---|
| lokal | `development` | DEV |
| `dev` | staging | DEV |
| `main` | production | PROD |

Push ke `dev` atau `main` langsung di-deploy oleh CI. Detailnya di [docs/DEPLOY.md](docs/DEPLOY.md).

## Aturan penting

- Di luar production, gateway hanya bisa mengirim ke JID di `DEV_ALLOWED_JIDS`.
- Secret hanya lewat env. Jangan commit file kredensial.
- Gateway jalan tepat 1 instance per environment. Jangan pakai sesi staging atau prod di lokal.

Rotasi kredensial: [docs/SECURITY-ROTATION.md](docs/SECURITY-ROTATION.md).
