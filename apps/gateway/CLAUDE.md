@AGENTS.md

## Tambahan (monorepo)

Aturan wajib dari [../../CLAUDE.md](../../CLAUDE.md) berlaku. Ringkasnya: hanya JID DEV, jangan sentuh kredensial/JID prod, jangan commit/push.

- `APP_ENV`: `production` | `staging` | `development`. Selain `production` (termasuk kosong), [src/whatsapp/sendGuard.ts](src/whatsapp/sendGuard.ts) menolak kirim ke JID di luar `DEV_ALLOWED_JIDS` (dengan `BlockedJidError`). Penjaga dipasang di `createClient` ([src/whatsapp/client.ts](src/whatsapp/client.ts)), jadi semua `sock.sendMessage` lewat sana. Jangan mem-bypass dengan memanggil socket lain atau `relayMessage`.
- **Klien hanya boleh menerima balasan admin (`.rep`).** Error, react, peringatan whitelist, dan status kirim hanya ke grup admin (`GROUP_JID`). Perintah titik di luar grup admin diabaikan tanpa balasan ([src/whatsapp/commandGate.ts](src/whatsapp/commandGate.ts)); status `.rep` lewat [src/whatsapp/commands/replyStatus.ts](src/whatsapp/commands/replyStatus.ts).
- `DATA_DIR`: folder `session.db` (default `data`, Docker `/data`).
- `WA_PAIRING_NUMBER`: diisi = login dengan kode pairing (dicetak di log), kosong = QR. Lihat [src/whatsapp/pairing.ts](src/whatsapp/pairing.ts).
- Jangan menjalankan gateway lokal dengan nomor yang sedang dipakai staging (0896-7553-4789): satu nomor hanya untuk satu instance (kode 440).
- Secret: `GOOGLE_SA_CREDENTIALS_B64` (service account Sheets, base64) dan `FIREBASE_WEB_*`. Dibaca lewat [src/config/env.ts](src/config/env.ts). Daftar lengkap ada di [.env.example](.env.example).
- Runtime **Node 22** (better-sqlite3). Perintah: `bun run dev` (membaca `.env.local`), `bun run typecheck`, `bun run test`, `bun run build`.
- Test: `src/**/*.test.ts` dengan `node:test`.
