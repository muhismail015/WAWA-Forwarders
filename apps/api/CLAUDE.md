# api (Elysia, Bun)

Aturan wajib dari [../../CLAUDE.md](../../CLAUDE.md) berlaku. Ringkasnya: hanya lingkungan DEV, jangan sentuh kredensial prod, jangan commit/push.

Penghubung dashboard ↔ gateway: auth Firebase (ID token dari dashboard), jadwal di Firestore, media di R2, kirim pesan lewat `POST {BAILEYS_API_URL}/api/messages/send`.

- Lokal/staging: `BAILEYS_API_URL` menunjuk gateway **dev/staging** dan `SCHEDULE_COLLECTION=schedules_dev`, karena project Firebase dipakai bersama dengan production.
- Firebase Admin: `FIREBASE_SERVICE_ACCOUNT_B64` (diutamakan) atau `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY`, dibaca di [src/config/firebase/serviceAccount.ts](src/config/firebase/serviceAccount.ts). Daftar env lengkap: [.env.example](.env.example).
- Perintah: `bun run dev`, `bun run typecheck`, `bun run test` (`bun:test`, file `*.test.ts`), `bun run build`.
- Struktur: `src/routes/*` → `src/controllers/*`, storage R2 di `src/storage/`, config di `src/config/`.
