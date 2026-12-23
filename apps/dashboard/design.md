# design.md

Catatan analisis dan usulan perubahan untuk sistem WA Scheduler (dashboard, API, bot Baileys).

**Status (2026-10-25): P1–P8 sudah diterapkan di working copy ketiga repo, belum di-commit dan belum diuji di WhatsApp sungguhan.** Lihat bagian 3 untuk perbedaan dari rancangan awal.

Tanggal analisis: 2026-10-25. Versi yang dibaca: dashboard `cd3558e` (branch `prod`), API `58d0680`, bot `99216f2`, fork Baileys `@itsliaaa/baileys` 0.3.18-final.

---

## 1. Masalah: kadang pesan tidak terkirim ke saluran

### Kesimpulan singkat

- **Penyebab utama ada di bot Baileys**, lalu sebagian di **API**. Frontend bukan penyebab, kecuali jadwal yang memakai mode "Direct URL" untuk media.
- Ada **dua gejala berbeda** dan penyebabnya juga berbeda. Cek dulu gejala mana yang terjadi:

| Gejala di dashboard | Arti | Penyebab yang paling mungkin |
|---|---|---|
| Status **`failed`** dengan error `Gagal mengirim pesan via Baileys` | Baileys melempar error saat kirim | Socket sedang terputus atau reconnect (B2), atau unduhan media gagal (B3). Pesan error asli dibuang oleh Baileys (B4) |
| Status **`failed`** dengan error `Unable to connect` / `fetch failed` / `ECONNREFUSED` / `JSON Parse error` | API tidak bisa menghubungi Baileys | Proses bot mati, bot belum pernah `open` sejak start sehingga Express belum listen (B5), atau `BAILEYS_API_URL` salah |
| Status **`posted`** tapi pesan **tidak muncul** di saluran | Baileys mengira sukses, server WhatsApp menolak | Newsletter dikirim tanpa menunggu ack server (B1) |
| Status **tertahan di `processing`** | Proses terhenti di tengah | API restart/crash saat mengirim, atau `sendMessage`/unduhan media menggantung tanpa timeout (A2, A3) |

### Alur yang dianalisis

```
Dashboard ─▶ API (Firestore + cron/menit) ─▶ POST /api/messages/send ─▶ Baileys sock.sendMessage(@newsletter)
```

### Temuan di bot Baileys (`C:\Coding\WAWA-Forwarder`)

**B1. Kirim ke newsletter tidak menunggu ack server (tingkat: tinggi).**
Di fork Baileys, `node_modules/baileys/lib/Socket/messages-send.js` baris 481–506: untuk JID `@newsletter`, `relayMessage` hanya memanggil `sendNode(stanza)` lalu `return`. Penolakan dari server datang belakangan sebagai node `ack` dengan atribut `error` (ditangani `handleBadAck` di `messages-recv.js` baris 1494 dan 1624), lalu dipancarkan sebagai `messages.update` dengan `status: ERROR`. Bot tidak mendengarkan event itu, jadi `src/api/controllers/message.controller.ts:47-50` selalu membalas `success`. Contoh penolakan: akun bot bukan admin saluran, media ditolak, rate limit.

**B2. Socket basi saat reconnect (tingkat: tinggi).**
Saat koneksi `close`, `src/whatsapp/event.ts:100-110` menunggu 5 detik lalu membuat socket baru. `currentSock` di `src/api/index.ts:11-17` baru diganti ketika socket baru sudah `open`. Selama jeda itu (dan selamanya kalau reconnect terus gagal atau `loggedOut`), `getSock()` mengembalikan socket lama yang sudah tertutup. `sendMessage` melempar `Connection Closed` (dari `lib/Socket/socket.js:60`), dan jadwal yang jatuh di menit itu langsung `failed`. Cocok dengan pola "kadang-kadang".

**B3. Unduhan media tanpa pengecekan (tingkat: sedang).**
`message.controller.ts:29-42` memanggil `fetch(mediaUrl)` tanpa cek `response.ok`, tanpa cek `content-type`, dan tanpa timeout. Kalau URL 404/403 atau mengembalikan HTML (umum di mode Direct URL), buffer berisi halaman error lalu dikirim sebagai gambar/video, sehingga ditolak atau rusak. Kalau server lambat, request menggantung.

**B4. Pesan error asli dibuang (tingkat: sedang, menyulitkan debug).**
`message.controller.ts:51-55` selalu membalas `"Gagal mengirim pesan via Baileys"`. Penyebab sebenarnya (`Connection Closed`, `Timed Out`, error unduhan) hanya ada di log bot.

**B5. Endpoint baru hidup setelah koneksi WA pertama `open` (tingkat: rendah).**
`startApiServer` dipanggil di `event.ts:84`. Kalau bot start tapi belum pernah tersambung (misalnya perlu scan QR), API mendapat `ECONNREFUSED`, bukan 503 yang jelas.

**B6. Versi dependency tidak di-pin (tingkat: rendah).**
`"baileys": "npm:@itsliaaa/baileys@latest"` di `package.json`. Fork ini sering berubah (komentar `Lia@Changes` bertanggal 2026). Install ulang bisa mengubah perilaku kirim newsletter tanpa disadari.

### Temuan di API (`C:\Coding\WAWA-Forwarder-API`)

**A1. Tidak ada timeout ke Baileys (tingkat: sedang).**
`src/controllers/schedule.controller.ts:135` memanggil `fetch(BAILEYS_URL)` tanpa `AbortSignal.timeout`. Kalau Baileys menggantung, loop cron untuk jadwal berikutnya ikut tertahan dan jadwal tetap `processing`.

**A2. Jadwal bisa tertahan di `processing` selamanya (tingkat: sedang).**
Cron hanya mengambil `status == "pending"` (`schedule.controller.ts:96-99`). Kalau API restart setelah klaim, dokumen tidak pernah diproses lagi. `updateSchedule` (`:315`) juga menolak status `processing`, jadi dashboard tidak bisa memperbaikinya.

**A3. `response.json()` gagal kalau Baileys tidak membalas JSON (tingkat: rendah).**
`schedule.controller.ts:147`. Errornya jadi `JSON Parse error`, bukan status HTTP yang informatif.

**A4. Webhook `baileys-callback` tidak terpakai.**
`schedule.routes.ts:31` berada di belakang `authPlugin` (butuh Firebase token), dan bot tidak pernah memanggilnya. Tidak berbahaya, hanya kode mati. Bisa dipakai kalau B1 diterapkan dengan pola asinkron, tapi usulan di bawah memakai pola sinkron.

### Temuan di frontend (repo ini)

**F1. Mode "Direct URL" tidak lewat R2 (tingkat: sedang).**
`src/app/dashboard/schedule/page.tsx:180-196` menyimpan URL yang diketik user langsung sebagai `mediaUrl`. Endpoint `POST /api/upload/url` sudah ada di API (memvalidasi MIME dan menyalin ke R2), tapi tidak dipakai. Akibatnya URL halaman web, link Google Drive, atau link yang kedaluwarsa baru ketahuan gagal saat jadwal jalan.

**F2. Tidak ada aksi untuk jadwal `processing` (tingkat: rendah).**
Tombol "Kirim Ulang" hanya muncul untuk `failed` (`page.tsx:547`). Tombol "Edit" muncul untuk `processing`, tapi API menolaknya dengan 400.

**F3. `handleRetry` mengirim seluruh objek item (tingkat: rendah).**
`page.tsx:262-266` mengirim `...item`, termasuk `id`, `status`, `errorMessage`. API meneruskannya ke Firestore apa adanya (`ref.update({...updates})`), sehingga field `id` ikut tersimpan di dokumen. Tidak menyebabkan gagal kirim. Respons non-OK juga tidak ditampilkan ke user.

**F4. Kecil:** tipe `status` tidak memuat `"cancelled"`, `colSpan={6}` padahal tabel punya 7 kolom, `.env.example` belum mencantumkan `NEXT_PUBLIC_API_URL`.

---

## 2. Usulan perubahan

Urutan disarankan: B4 + B2 + B1 dulu (paling berdampak pada masalah utama), lalu A1/A2, lalu sisanya.

### [x] P1 — Baileys: teruskan pesan error asli (B4)

`WAWA-Forwarder/src/api/controllers/message.controller.ts`

```ts
} catch (error: any) {
  console.error("[Baileys API] Gagal mengirim pesan:", error);
  return res.status(500).json({
    error: `Gagal mengirim pesan via Baileys: ${error?.message || "unknown"}`,
  });
}
```

Dampak: `errorMessage` di dashboard langsung menunjukkan penyebab. Risiko: tidak ada.

### [x] P2 — Baileys: tolak kirim kalau socket belum `open` (B2, B5)

`WAWA-Forwarder/src/api/index.ts`: simpan status koneksi, set `false` saat `close`.

```ts
let isConnected = false;
export const setConnected = (v: boolean) => { isConnected = v; };
export const getSock = () => (isConnected ? currentSock : null);
```

`WAWA-Forwarder/src/whatsapp/event.ts`: panggil `setConnected(true)` di `connection === "open"` dan `setConnected(false)` di `connection === "close"`.

Dampak: selama reconnect, endpoint membalas 503 `Client WhatsApp belum terhubung` (sudah ada di controller), bukan `Connection Closed`. Jadwal tetap `failed`, tapi alasannya jelas. Dikombinasikan dengan P5 (retry otomatis), jadwal akan terkirim di menit berikutnya setelah tersambung lagi.

Opsional: pindahkan `startApiServer` ke `main.ts` supaya Express selalu listen sejak start, lalu `/health` ikut melaporkan `connected: isConnected`.

### [x] P3 — Baileys: tunggu ack server untuk newsletter (B1)

ID pesan tidak bisa ditentukan sendiri: di fork ini `sendMessage` menimpa opsi `messageId` (`messages-send.js` baris 1240–1241). ID baru diketahui dari `result.key.id` setelah `sendMessage` selesai, sedangkan ack bisa datang lebih dulu. Karena itu ack ditampung sejak sebelum kirim, lalu dicocokkan.

Helper di `WAWA-Forwarder/src/api/controllers/message.controller.ts` (atau `src/utils/`):

```ts
// Newsletter dikirim tanpa menunggu ack, jadi tampung node ack dari server lalu cocokkan ID-nya.
function collectAcks(sock: any) {
  const acks = new Map<string, any>();
  const waiters = new Map<string, (node: any) => void>();
  const onAck = (node: any) => {
    const id = node.attrs?.id;
    if (!id) return;
    const waiter = waiters.get(id);
    if (waiter) waiter(node);
    else acks.set(id, node);
  };
  sock.ws.on("CB:ack,class:message", onAck);

  return {
    wait(msgId: string, timeoutMs = 15000) {
      return new Promise<void>((resolve, reject) => {
        const settle = (node: any) => {
          clearTimeout(timer);
          waiters.delete(msgId);
          if (node.attrs.error) reject(new Error(`Ditolak server WhatsApp (ack error ${node.attrs.error})`));
          else resolve();
        };
        const timer = setTimeout(() => {
          waiters.delete(msgId);
          reject(new Error("Tidak ada ack dari server WhatsApp"));
        }, timeoutMs);
        const early = acks.get(msgId);
        if (early) settle(early);
        else waiters.set(msgId, settle);
      });
    },
    stop() {
      sock.ws.off("CB:ack,class:message", onAck);
    },
  };
}
```

Pemakaian di `handleSendMessage`:

```ts
const isNewsletter = channelJid.endsWith("@newsletter");
const acks = isNewsletter ? collectAcks(sock) : null;
try {
  const result = await sock.sendMessage(channelJid, payload);
  if (acks && result?.key?.id) await acks.wait(result.key.id);
  return res.json({ status: "success", data: result });
} finally {
  acks?.stop();
}
```

Dampak: status `posted` benar-benar berarti diterima server. Penolakan muncul sebagai `failed` dengan kode error.
Sudah dicek: `sock.ws` adalah turunan `EventEmitter` (`lib/Socket/Client/types.js`), jadi `on`/`off` tersedia. Perlu diverifikasi saat penerapan: server memang mengirim `ack` untuk pesan newsletter yang **sukses**. Kalau ternyata tidak, aturan timeout diubah menjadi "anggap sukses kalau tidak ada ack error dalam N detik".

### [x] P4 — Baileys: validasi unduhan media (B3)

```ts
const response = await fetch(mediaUrl, { signal: AbortSignal.timeout(30000) });
if (!response.ok) throw new Error(`Gagal unduh media (HTTP ${response.status})`);
const contentType = response.headers.get("content-type") || "";
if (!contentType.startsWith(mediaType === "image" ? "image/" : "video/")) {
  throw new Error(`URL media bukan ${mediaType} (content-type: ${contentType})`);
}
```

Dampak: media rusak tidak terkirim diam-diam, dan errornya jelas.

### [x] P5 — API: timeout, recovery `processing`, dan retry otomatis (A1, A2, A3)

`WAWA-Forwarder-API/src/controllers/schedule.controller.ts`

1. Tambah `signal: AbortSignal.timeout(90_000)` pada `fetch(BAILEYS_URL)`.
2. Baca respons sebagai teks dulu, lalu `JSON.parse` dalam `try`. Kalau gagal, pakai `HTTP <status>: <potongan teks>` sebagai error.
3. Di awal `runScheduleRunner`, kembalikan jadwal `processing` yang `updatedAt`-nya lebih dari 10 menit ke `pending`. Catatan: ada sedikit risiko terkirim dua kali kalau pesan sebenarnya sudah sampai.
4. Retry otomatis untuk error sementara (503 / timeout / connection refused): kembalikan ke `pending` dengan `scheduledAt = now + 1 menit` selama `retryCount < 3`, baru `failed` setelahnya. Field `retryCount` sudah ada tapi belum dipakai.

Perlu keputusan: batas retry (usulan 3x) dan apakah poin 3 (risiko dobel kirim) diterima.

### [x] P6 — Frontend: mode Direct URL lewat `/api/upload/url` (F1)

`src/app/dashboard/schedule/page.tsx`, di `handleSubmit`: kalau `uploadSource === "url"` dan URL bukan URL R2 yang sudah ada (bukan hasil edit), panggil `POST /api/upload/url` lalu pakai `mediaUrl`/`mediaKey` hasilnya. Dampak: URL yang tidak valid langsung ditolak saat menyimpan, dan media aman di R2 saat jadwal jalan.

### [x] P7 — Frontend: rapikan retry dan status (F2, F3, F4)

- `handleRetry`: kirim hanya `{ scheduledAt: Date.now() }` (API sudah memaksa `status: "pending"`), dan tampilkan error kalau respons tidak OK.
- Sembunyikan tombol "Edit" untuk status `processing`. Setelah P5 poin 3, jadwal `processing` pulih sendiri.
- Tambah `"cancelled"` ke tipe status, perbaiki `colSpan={7}`, tambah `NEXT_PUBLIC_API_URL=` ke `.env.example`.

### [x] P8 — Pin versi dependency (B6)

Ganti `@latest` dengan versi yang sekarang terpasang: `npm:@itsliaaa/baileys@0.3.18-final` di bot, dan versi `elysia` yang ada di `bun.lock` di API.

---

## 3. Catatan penerapan

Perbedaan dari rancangan di bagian 2:

- **P3:** `sock.ws` di-cast ke `any` karena typing `WebSocketClient` di fork ini tidak mewarisi `EventEmitter` (runtime-nya iya). Listener ack baru dipasang setelah media selesai diunduh, tepat sebelum `sendMessage`.
- **P5 poin 3:** jadwal yang tertahan di `processing` > 10 menit dijadikan **`failed`**, bukan `pending`, dengan pesan "cek saluran sebelum kirim ulang". Tujuannya menghindari dobel posting. User kirim ulang manual.
- **P5 poin 4:** retry otomatis (maks 3x, jeda 1 menit) hanya untuk error yang **pasti belum terkirim**: HTTP 503 dari bot (socket reconnect) dan kegagalan koneksi ke bot. Error 500 dari bot, timeout 90 detik, dan error setelah pesan sukses terkirim langsung `failed`. Query `processing` difilter `updatedAt` di kode supaya tidak butuh composite index Firestore.
- **P5 tambahan:** edit/kirim ulang manual (`PUT /api/schedule/:id`) me-reset `retryCount` ke 0.
- **P6:** URL dianggap baru (lalu disalin ke R2) kalau `mediaKey` kosong. Mengetik di input URL mengosongkan `mediaKey`. Edit jadwal tanpa mengubah URL R2 tidak meng-upload ulang.
- **P7:** tombol Edit hanya untuk `pending`/`failed`.

Validasi yang sudah dijalankan: `tsc --noEmit` bersih di API dan dashboard, `eslint` bersih di halaman schedule. Di bot, `tsc` hanya menyisakan 6 error lama di `src/auth.ts`, sama dengan sebelum perubahan.

Yang perlu dites manual:

1. Kirim jadwal teks dan gambar ke saluran "Testing (Dev Only)", pastikan muncul dan status `posted`. Kalau semua jadwal jadi `failed` dengan "Tidak ada ack dari server WhatsApp", berarti server tidak mengirim ack untuk pesan sukses, dan P3 perlu diubah ke mode "anggap sukses kalau tidak ada ack error".
2. Matikan koneksi bot (putus internet sebentar) saat ada jadwal jatuh tempo. Status harus jadi `pending` dengan catatan retry, lalu `posted` setelah tersambung lagi.
3. Buat jadwal dengan Direct URL yang bukan gambar (misalnya halaman web). Harus ditolak saat simpan.

## 4. Temuan keamanan (di luar masalah kirim)

Belum diusulkan perbaikan detailnya. Dicatat supaya tidak terlupa:

- **API `GET/POST /api/whitelist` dan `DELETE /api/whitelist/:id` tanpa autentikasi** (`WAWA-Forwarder-API/src/routes/whitelist.routes.ts`, tidak memakai `authPlugin`). Siapa pun yang tahu URL API bisa menambahkan emailnya ke whitelist lalu login ke dashboard. **Prioritas tinggi.**
- `POST /api/messages/send` di bot tanpa autentikasi. Kalau port bot terbuka ke internet, siapa pun bisa mengirim pesan atas nama akun WA. Usulan: shared secret di header, atau pastikan port hanya bisa diakses dari API.
- SSE mengirim Firebase ID token lewat query string (`?token=`), sehingga token bisa tercatat di log proxy/server.
- CORS SSE di API memakai `Access-Control-Allow-Origin: *` yang ditulis manual (`schedule.controller.ts:82`), berbeda dari konfigurasi `FRONTEND_URL`.
- Bot: kredensial service account Google (`src/config/saung-kampung-sawah-gsheet.json`) ter-commit di git (sudah dicatat di `WAWA-Forwarder/AGENTS.md`).

---

## 5. Insiden 2026-10-25: jadwal `test213` gagal dengan "Unable to connect"

### Arti pesan error

`Unable to connect. Is the computer able to access the url?` adalah error bawaan `fetch` di Bun. Artinya API tidak bisa membuka koneksi ke bot Baileys di `BAILEYS_API_URL` (port tertutup, bot mati, atau alamat salah). Pesan ini tidak menyebut URL tujuannya, jadi sulit dilacak.

### Penyebab sebenarnya: dua API berebut jadwal yang sama

- Dokumen di Firestore: `status: failed`, `retryCount: 1`, tanpa catatan "retry otomatis", dan `scheduledAt` tidak bergeser. Itu pola **kode API lama**. Padahal API lokal sudah menjalankan kode baru (file berubah pukul 11:16–11:17, proses start 11:21), dan kode baru pasti mengembalikan error koneksi ke `pending` dengan catatan retry.
- API production `https://scheduler-api.mismail.my.id` online dan memakai project Firebase yang sama (`wawa-forwarder`) serta koleksi yang sama (`schedules`).
- Kesimpulan: cron **API production** (kode lama) mengklaim jadwal lebih dulu, lalu gagal menghubungi bot-nya sendiri. API lokal tidak pernah memprosesnya, makanya console API lokal kosong.
- Ini juga kemungkinan besar penyebab "kadang gagal" selama ini: setiap kali API lokal dan production jalan bersamaan, jadwal dikirim lewat instance mana pun yang lebih cepat mengklaim, termasuk instance yang bot-nya tidak bisa dihubungi.

### Perubahan yang diterapkan

### [x] P9 — API: koleksi jadwal per environment + penanda instance

- Env baru `SCHEDULE_COLLECTION` (default `schedules`). Lokal disarankan `schedules_dev`.
- Env baru `INSTANCE_NAME` (default `hostname:PORT`). Instance yang mengklaim jadwal dicatat di field `processedBy`.
- Webhook `baileys-callback` ikut memakai koleksi dari env (sebelumnya hardcode `schedules`).
- Didokumentasikan di `.env.example` API.

### [x] P10 — Log yang jelas di API dan bot

API (`schedule.controller.ts`, `index.ts`):
- Saat start: menampilkan instance, koleksi, `BAILEYS_API_URL`, lalu langsung cek `GET {BAILEYS_API_URL}/health`.
- Per jadwal: `📤 Mengirim` (tujuan, media, percobaan ke-N, URL bot), `✅ Sukses` (durasi, msgId), `❌ Gagal` (durasi, HTTP status, pesan), lalu `🔁 retry` atau `⛔ failed`. Jadwal yang sudah diklaim instance lain dicatat `⏭️`.
- Error koneksi sekarang berbunyi `Tidak bisa terhubung ke Baileys di <URL> [kode]: ...`.

Bot (`api/index.ts`, `message.controller.ts`, `event.ts`, `main.ts`):
- Express **langsung listen saat bot start**, tidak menunggu WhatsApp `open`. Selama connect/reconnect, API mendapat 503 (di-retry otomatis), bukan connection refused.
- Log setiap request: method, path, status, durasi.
- Log per langkah kirim dengan ID jadwal: permintaan masuk, media terunduh (ukuran), terkirim ke socket (msgId), ack server diterima, berhasil/gagal beserta langkah yang gagal. Respons error menyebut langkahnya, mis. `Gagal menunggu ack server WhatsApp: ...`.
- Log disconnect menyebut kode dan nama alasan (`DisconnectReason`).
- `/health` menampilkan `connected`, `waUser`, `lastConnectedAt`, `lastDisconnect`, `uptimeSec`.

### [x] P11 — Dashboard: detail error bisa diklik

Klik teks error di tabel jadwal untuk melihat pesan lengkap, jumlah percobaan, `processedBy`, waktu update, dan ID jadwal.

### Yang perlu kamu lakukan

1. **Restart bot** (`npm run dev` di `WAWA-Forwarder`). Bot sempat crash saat reload karena file setengah jadi, dan `node --watch` menunggu perubahan file berikutnya.
2. ~~Tambahkan `SCHEDULE_COLLECTION=schedules_dev` ke `WAWA-Forwarder-API/.env.local`~~ Sudah ditambahkan (beserta `INSTANCE_NAME=lokal-sunmali`). API perlu di-restart manual karena `bun --watch` tidak memuat ulang `.env`. Tes berikutnya (jadwal `tests`) kembali gagal dengan `processedBy` kosong, yang mengonfirmasi jadwal diambil API production. Catatan: dashboard lokal akan menampilkan daftar kosong karena koleksinya baru.
3. **Production:** API production masih menjalankan kode lama dan saat ini tidak bisa menghubungi bot-nya. Perlu dicek di mana bot production berjalan dan apakah `BAILEYS_API_URL` di server production benar. Ingat juga: satu sesi WhatsApp tidak bisa dipakai bersamaan oleh bot lokal dan bot production.

### [x] P12 — Query tanpa composite index + penanda environment di dashboard

Masalah: setelah memakai `schedules_dev`, daftar jadwal di dashboard lokal kosong. Index komposit Firestore dibuat **per nama koleksi**, dan `schedules_dev` belum punya index `uid + scheduledAt` (daftar) maupun `status + postedAt` (cleanup). Query gagal dengan `FAILED_PRECONDITION`, sedangkan dashboard mengabaikan respons error tanpa pesan. Pengiriman sendiri sudah berjalan: 3 jadwal di `schedules_dev` berstatus `posted` oleh `lokal-sunmali`.

Perubahan:
- API `getAllSchedules`: hanya filter sama-dengan (`uid`, opsional `status`), lalu diurutkan `scheduledAt` desc di kode.
- API `runScheduleCleanup`: query `status == posted`, filter `postedAt` di kode.
- Sekarang koleksi apa pun (`schedules`, `schedules_dev`, dll.) jalan tanpa perlu membuat index. Satu-satunya query dengan range (`status == pending` + `scheduledAt <=`) terbukti jalan tanpa index tambahan.
- `GET /api/info` menambahkan `instance` dan `scheduleCollection`. Footer dashboard menampilkan `Data: <koleksi>` (warna amber kalau bukan `schedules`), jadi langsung kelihatan sedang memakai data lokal atau production.
- Halaman jadwal menampilkan banner merah kalau daftar gagal dimuat.

Pemisahan environment: dashboard lokal (`.env.local` → `localhost:6100`) memakai API lokal → `schedules_dev`. Dashboard production (`.env.production` → `scheduler-api.mismail.my.id`) memakai API production → `schedules` (default kalau `SCHEDULE_COLLECTION` tidak diset).

### [x] P13 — Dashboard: perbaikan warning React dan UX form jadwal

Bug:
- **Warning "uncontrolled input to be controlled"**: input file dan input URL berada di posisi yang sama dalam ternary, sehingga React memakai ulang elemen `<input>` yang sama dan `value` berpindah antara `undefined` dan string. Sekarang keduanya elemen berbeda dengan `key` masing-masing.
- `setListError is not defined` di console hanya terjadi sesaat waktu hot reload di tengah pengeditan file. Kodenya sudah benar.

UX (`src/app/dashboard/schedule/page.tsx`):
- Tipe pesan berupa tombol pilihan Teks / Gambar / Video. Ganti tipe akan mengosongkan media.
- Area drag & drop untuk upload, validasi format (JPG/PNG/WEBP, MP4) dan ukuran (maks 50 MB, sama dengan API) sebelum upload.
- Preview gambar/video beserta nama dan ukuran file, plus tombol ✕ untuk menghapus media. Saat edit, media yang sudah tersimpan ikut tampil sebagai preview, dan ✕ untuk menggantinya.
- Tab "Dari URL" punya tombol ✕ dan keterangan bahwa link harus langsung ke file.
- Tombol waktu cepat (+5 menit, +1 jam, Besok 05:00), keterangan "dikirim X menit lagi", dan peringatan kalau waktunya sudah lewat.
- Penghitung karakter. Saat ada media, batasnya 1024 (batas caption WhatsApp) dan tombol simpan dinonaktifkan kalau lewat batas.
- Notifikasi sukses/gagal tidak lagi memakai `alert()`, tapi notifikasi kecil di pojok kanan bawah yang hilang sendiri. `confirm()` untuk hapus/kirim ulang tetap dipakai.
- Detail error (percobaan, diproses oleh, waktu update, ID) tampil langsung di baris tabel saat teks error diklik.
- Status dalam Bahasa Indonesia (Menunggu, Mengirim, Terkirim, Gagal, Dibatalkan), kolom media berlabel Teks/Gambar/Video.
- Klik Edit menggulir halaman ke form dan menandai baris yang sedang diedit. Empty state membedakan "memuat", "gagal dimuat", dan "belum ada jadwal". Banner error daftar punya tombol "Coba lagi".

Catatan: menghapus media saat edit lalu menyimpan tidak menghapus file lama di R2 (API hanya menghapus kalau `mediaKey` diganti dengan key baru). Dampaknya hanya file yatim di R2.

### [x] P14 — Halaman login/welcome: UI, UX, copywriting, dan alur penolakan akses

Bug di alur login (`src/context/AuthContext.tsx`):
- **Penolakan memunculkan `alert` dua kali.** Login via popup memicu `loginWithGoogle` dan `onAuthStateChanged`, dan keduanya memeriksa domain/whitelist. Sekarang validasi hanya di `onAuthStateChanged`.
- **API mati/restart mengeluarkan semua user.** Cek whitelist berkala menganggap error jaringan sebagai "tidak terdaftar". Sekarang status dibedakan `allowed` / `denied` / `error`, dan hanya `denied` yang mengeluarkan user. Saat login, `error` ditampilkan sebagai "Akses belum bisa diperiksa", bukan "belum terdaftar".
- Semua `alert` diganti `authError` di context, ditampilkan di halaman login (domain salah, belum terdaftar, server tidak merespons, akses dicabut, popup diblokir). Menutup popup Google tidak dianggap error.
- Popup Google memakai `hd=indahberbagi.org` dan `prompt=select_account`, jadi akun yayasan muncul lebih dulu dan user selalu bisa memilih akun.
- Tombol login menampilkan "Memproses login..." dan nonaktif selama proses, bukan mengganti seluruh halaman dengan "Loading...".

UI dan copy (`src/app/login/page.tsx`, `src/app/page.tsx`, `src/app/layout.tsx`):
- Hero: gambar stok Unsplash, overlay blur, dan teks lorem ipsum diganti latar gradasi hijau (emerald → teal) dengan lingkaran dekoratif dan headline besar "Kabar baik, terkirim tepat waktu." (revisi atas permintaan: tanpa daftar poin, lebih sekilas). Responsif: di mobile tampil sebagai header di atas form, di desktop setengah layar kiri.
- Form: judul "Masuk", petunjuk akun `@indahberbagi.org`, tombol Google gaya standar (ikon G berwarna, latar putih), pesan error inline yang bisa ditutup, dan info cara mendapat akses.
- Nama produk diseragamkan menjadi "WAWA Scheduler" di login dan judul tab browser (sebelumnya campur: "WAWA-Scheduler", "WAWA Forwarder - Dashboard"). Sidebar dashboard masih bertuliskan "WAWA API".
- Layar loading putih dengan teks "Memeriksa sesi login..." (sebelumnya latar gelap yang berkedip sebelum halaman putih). Redirect memakai `router.replace` supaya tombol Back tidak kembali ke halaman perantara.

### [x] P15 — Dashboard: UI/UX profesional dan responsif di semua halaman

Fondasi bersama (baru):
- `src/lib/schedules.ts`: tipe `ScheduleItem`, label status/media dalam Bahasa Indonesia, `channelName`, format tanggal, `API_BASE_URL`.
- `src/hooks/useSchedules.ts`: fetch + SSE realtime jadwal. Sebelumnya kode yang sama ditulis dua kali di Ringkasan dan Jadwal.
- `src/components/icons.tsx`: ikon SVG garis, menggantikan emoji di navigasi.
- `src/components/ui.tsx`: `PageHeader`, `Card`, `StatusBadge`, `Toast` + `useNotice`, `ErrorBanner`, kelas input/tombol standar.

Layout (`dashboard/layout.tsx`):
- Nama "WAWA Scheduler", menu berbahasa Indonesia (Ringkasan, Jadwal Postingan, Akun, Whitelist Email), ikon SVG, state aktif yang tenang (tanpa glow).
- Status server dipindah ke bawah sidebar: indikator terhubung/tidak terhubung (dicek ulang tiap menit), versi API, dan label "data uji" kalau koleksi bukan `schedules`.
- Header: tombol menu + nama aplikasi di mobile, dropdown profil (nama, email, peran, Akun, Keluar). Tombol logout ganda di sidebar dihapus. Escape menutup dropdown dan drawer.
- Konten dibatasi `max-w-7xl` dengan padding responsif. Footer cukup "© Yayasan Indah Berbagi".

Ringkasan (`dashboard/page.tsx`): disusun dari pertanyaan "adakah yang gagal?" dan "apa yang terkirim berikutnya?". Isinya: peringatan jadwal gagal dengan tautan ke filter Gagal, kartu postingan berikutnya (waktu + hitung mundur), jumlah per status, dan aktivitas 24 jam berupa daftar responsif (sebelumnya memaksa lebar minimum 700px dan scroll horizontal).

Jadwal (`dashboard/schedule/page.tsx`): memakai komponen bersama, tabel 7 kolom diganti daftar responsif (status dan aksi turun ke bawah di HP), filter status dengan jumlah (Semua / Menunggu / Gagal / Terkirim), `?status=failed` dari halaman Ringkasan, dan tombol simpan/batal di bagian bawah form.

Akun: baris info yang menumpuk rapi di HP, penjelasan peran, tombol salin ID pengguna, dan bagian "Keluar" terpisah.

Whitelist: input dengan akhiran `@indahberbagi.org` (cukup ketik nama, email lengkap juga diterima), validasi inline (domain, duplikat), notifikasi menggantikan `alert`, daftar responsif urut terbaru, label "Super Admin" untuk akun pemilik, dan konfirmasi hapus yang menyebut efeknya (user langsung keluar).

Validasi: `tsc --noEmit`, `eslint src`, dan `next build --webpack` berhasil.

### [x] P16 — Antrean kirim, preset waktu, auth whitelist, dan persiapan production

- **Ringkasan:** kartu "Postingan berikutnya" diganti "Antrean kirim". Jadwal terdekat tampil besar (jam, label hari, hitung mundur, isi pesan), 4 jadwal berikutnya tampil sebagai daftar ringkas, lalu tautan "+N jadwal lainnya" ke `?status=pending`. Kartu status mendapat bar proporsi.
- **Jadwal:** preset waktu ditambah "+1 menit" dan "+2 menit".
- **API, keamanan:** `GET/POST/DELETE /api/whitelist` sebelumnya tanpa autentikasi, jadi siapa pun bisa menambahkan emailnya sendiri lalu masuk dashboard. Sekarang wajib token Firebase yang valid dan email Super Admin (`authPlugin` kini juga mengembalikan `email`). `/check` tidak berubah. Sudah dites: tanpa token dan token palsu → 401.
- **Lockfile:** spesifikasi `baileys` (bot: `package-lock.json`, `bun.lock`) dan `elysia` (API: `bun.lock`) disamakan dengan versi yang dipin. Versi yang ter-resolve tidak berubah. `bun install --frozen-lockfile` lolos di keduanya.

## 6. Checklist production (2026-10-25)

Sudah diverifikasi:
- Dashboard: `tsc`, `eslint src`, `next build --webpack` berhasil.
- API: `tsc` bersih, `bun build` berhasil.
- Bot: `bun build` berhasil. `tsc` hanya menyisakan 6 error lama di `src/auth.ts` yang sudah ada sebelumnya dan tidak memengaruhi build (bun tidak melakukan type-check).
- Jalur kirim sukses sudah teruji lokal: jadwal di `schedules_dev` berstatus `posted` lewat `lokal-sunmali` dengan kode ack-wait (P3) aktif.

Belum bisa diverifikasi dari sini:
- Halaman Whitelist dengan akun Super Admin (butuh token login asli).
- Tampilan di browser untuk semua halaman yang dirombak.
- Kirim media (gambar/video) ke saluran dengan kode baru.

Catatan yang sudah ada sebelumnya:
- `npm ci` di bot gagal dengan ERESOLVE (`baileys` meminta `better-sqlite3@^11`, project memakai `^12`). Lockfile versi HEAD juga gagal dengan error yang sama. Pakai `bun install` atau `npm install --legacy-peer-deps`.
- Endpoint bot `POST /api/messages/send` masih tanpa autentikasi. Pastikan port bot (6101) tidak terbuka ke internet, hanya bisa diakses API.

Langkah deploy:
1. Matikan bot lokal sebelum menyalakan bot di server. Satu sesi WhatsApp tidak bisa jalan di dua tempat.
2. API production: jangan set `SCHEDULE_COLLECTION` (default `schedules`). Opsional `INSTANCE_NAME=production`. Saat start, log harus menampilkan `Koleksi jadwal : schedules` dan `✅ Baileys bisa dihubungi`.
3. Urutan: bot → API → dashboard (`bun run deploy`).
4. Setelah naik: buka `/api/info`, cek footer sidebar dashboard ("Server terhubung", tanpa label "data uji"), lalu kirim satu jadwal "+1 menit" ke saluran Testing.

---

## 7. Usulan P17 — Logo baru, mode terang/gelap, dan sidebar yang bisa diciutkan (2026-12-21)

**Status (2026-12-21): disetujui dan diterapkan di working copy, belum dicek di browser.** typecheck, lint, `bun test` (13 tes) dan `build:cf` lolos. Rencana: `docs/superpowers/plans/2026-12-21-dashboard-logo-theme-sidebar.md`.

### Tujuan

1. Ganti logo sementara (kotak hijau berhuruf "W") dengan logo final: dua gelembung chat yang saling menyambung, dari ide "WA to WA". Contoh semua varian: [Logo WAWA Scheduler](https://claude.ai/artifact/8yLvm7MoiJicQGecZ7qiBj).
2. Dashboard punya mode **Terang / Gelap / Ikuti sistem**.
3. Sidebar desktop bisa **diciutkan dan dibuka** dengan animasi.

Bukan tujuan: mengubah tata letak halaman, alur kerja jadwal, atau warna aksen hijau. Tidak ada perubahan di API atau gateway.

Gagal kalau: teks jadi sulit dibaca di salah satu mode (kontras di bawah 4.5:1), layar berkedip putih saat dibuka dalam mode gelap, atau sidebar di HP ikut berubah.

### A. Logo (campuran)

| Tempat | Varian |
|---|---|
| Ikon tab browser (`src/app/icon.svg`, menggantikan `favicon.ico`) | tanda **dalam kotak** |
| Sidebar terbuka | landscape **dalam kotak**: tanda 32 px + "**WAWA** Scheduler" + baris kecil "Part of WAWA-Forwarder" |
| Sidebar diciutkan | tanda **dalam kotak** saja (bentuknya sama, jadi transisinya mulus) |
| Header versi HP | landscape dalam kotak, tanpa baris kecil (ruang sempit) |
| Halaman login | portrait **tanpa kotak**: tanda besar, "WAWA", "SCHEDULER", "Part of WAWA-Forwarder" |

- Satu komponen baru `src/components/logo.tsx`: `LogoMark` (prop `variant: "tile" | "bare"`, `size`) dan `LogoLockup` (prop `layout: "landscape" | "portrait"`, `variant`, `showTagline`). SVG inline, sehingga warnanya ikut mode lewat CSS dan tidak perlu file gambar per mode.
- Geometri tanda (viewBox 48): gelembung belakang mint `M25 19h8a7 7 0 0 1 7 7v3a7 7 0 0 1-4 6.3V41l-6-5h-5a7 7 0 0 1-7-7v-3a7 7 0 0 1 7-7z`, gelembung depan `M15 10h8a7 7 0 0 1 7 7v3a7 7 0 0 1-7 7h-5l-6 5.5v-5.9A7 7 0 0 1 8 20v-3a7 7 0 0 1 7-7z` dengan garis pemisah 3 px berwarna latar, keduanya digeser -1.5 pada sumbu Y.
- Warna: kotak `#059669`, depan putih, belakang `#a7f3d0` (sama di kedua mode). Tanpa kotak: terang = depan `#059669`, belakang `#6ee7b7`, pemisah `#ffffff`; gelap = depan `#34d399`, belakang `#a7f3d0`, pemisah warna latar gelap.
- Tidak memakai ikon telepon-dalam-gelembung milik WhatsApp (merek dagang Meta).

### B. Mode terang/gelap

**Pendekatan yang dipertimbangkan:**

| | Cara | Kelebihan | Kekurangan |
|---|---|---|---|
| B1 | Tambah `dark:` di setiap kelas warna | Pola Tailwind standar | ±250 kelas di 10 file harus disentuh satu per satu; mudah ada yang terlewat; kode makin panjang |
| **B2 (usulan)** | **Token warna semantik**: variabel CSS di `globals.css` (`--color-page`, `--color-surface`, `--color-fg`, `--color-muted`, `--color-line`, …) yang nilainya berganti di bawah kelas `.dark`, lalu kelas `bg-white`/`text-slate-*` diganti `bg-surface`/`text-muted` | Satu tempat untuk semua warna; mode gelap tinggal mengganti nilai; komponen baru otomatis ikut | Sekali refactor kelas warna di semua halaman |
| B3 | Timpa skala `slate` Tailwind di mode gelap | Hampir tanpa ubah kelas | Membingungkan (`bg-white` tidak lagi putih); warna non-slate tetap salah |

Usulan: **B2**. Tailwind 4: `@custom-variant dark (&:where(.dark, .dark *));` plus `@theme inline` yang memetakan token ke variabel.

**Token (nilai terang → gelap, semua lolos kontras 4.5:1 untuk teks):**

| Token | Dipakai untuk | Terang | Gelap |
|---|---|---|---|
| `page` | latar halaman | `#f8fafc` | `#0b1120` |
| `surface` | kartu, header, menu | `#ffffff` | `#111827` |
| `surface-muted` | hover, baris, input nonaktif | `#f1f5f9` | `#1e293b` |
| `fg` | teks utama | `#0f172a` | `#f1f5f9` |
| `fg-soft` | teks sekunder | `#334155` | `#cbd5e1` |
| `muted` | keterangan kecil | `#5b6676` | `#94a3b8` |
| `line` | garis, border | `#e2e8f0` | `#1e293b` |
| `line-strong` | border input | `#cbd5e1` | `#334155` |
| `accent` / `on-accent` | tombol utama (latar / teks) | `emerald-700` / putih | `emerald-400` / `#022c22` |

Dua temuan kontras dari tampilan sekarang ikut diperbaiki: teks putih di tombol `emerald-600` hanya 3.77:1 (gagal untuk teks kecil) → latar `emerald-700` (5.48:1); abu-abu `slate-500` di atas `slate-100` hanya 4.34:1 → token `muted` `#5b6676` (5.31:1). Di mode gelap tombol hijau terang memakai teks hijau sangat gelap (7.88:1), karena putih di atas hijau terang tidak terbaca.

Sidebar tetap gelap di kedua mode (sudah `slate-900`); di mode gelap sedikit lebih gelap dari `surface` supaya tetap terpisah. Badge status (Menunggu/Gagal/Terkirim) mendapat pasangan warna gelap masing-masing.

**Perilaku:**
- Pilihan di menu profil: **Terang / Gelap / Ikuti sistem** (radio, ikon matahari/bulan/monitor). Bawaan: Ikuti sistem.
- Disimpan di `localStorage` (`wawa-theme`). "Ikuti sistem" ikut berubah kalau setelan OS berubah saat halaman terbuka.
- **Tanpa kedipan:** skrip kecil sebaris di `<head>` (`src/app/layout.tsx`) membaca `localStorage` dan memasang kelas `dark` di `<html>` sebelum halaman dilukis. `<html suppressHydrationWarning>`.
- Logika murni (membaca nilai tersimpan, menentukan mode efektif dari pilihan + setelan sistem) di `src/lib/theme.ts`, dites dengan `bun test`.
- Halaman login ikut mode juga (latar hijau tua tetap, panel kanan mengikuti token).

### C. Sidebar bisa diciutkan (desktop, `md` ke atas)

- Tombol di bawah sidebar, di atas status server: ikon panah ganda `«` / `»`, `aria-label` "Ciutkan sidebar" / "Buka sidebar", `aria-expanded`.
- Lebar **256 px ↔ 72 px**, animasi `transition-[width] duration-200 ease-out`. Label menu, judul grup, dan teks status memudar (`opacity`, 150 ms) lalu disembunyikan; ikon tetap di tempat.
- Saat diciutkan: logo jadi tanda dalam kotak; tiap menu menampilkan **tooltip** nama menu saat diarahkan mouse **dan** saat difokuskan keyboard; status server jadi titik warna saja dengan tooltip.
- Disimpan di `localStorage` (`wawa-sidebar`). Dipasang lewat skrip `<head>` yang sama supaya tidak "meloncat" saat halaman dibuka.
- `prefers-reduced-motion: reduce` → tanpa animasi (`motion-reduce:transition-none`).
- **HP tidak berubah:** tetap laci geser dengan latar gelap seperti sekarang; tombol ciutkan tidak tampil.

### File yang disentuh

- Baru: `src/components/logo.tsx`, `src/lib/theme.ts` (+ `theme.test.ts`), `src/components/ThemeMenu.tsx`, `src/app/icon.svg`.
- Diubah: `src/app/globals.css` (token + varian `dark`), `src/app/layout.tsx` (skrip `<head>`, metadata ikon), `src/app/dashboard/layout.tsx` (logo, tombol ciutkan, menu tema), `src/app/login/page.tsx` (logo portrait), `src/components/ui.tsx`, `src/components/icons.tsx` (ikon baru), lalu kelas warna di halaman `dashboard/*` ke token.
- Dihapus: `src/app/favicon.ico` (diganti `icon.svg`).

### Pengujian

- `bun test`: logika `theme.ts` (pilihan tersimpan tidak valid → "Ikuti sistem"; sistem gelap + "Ikuti sistem" → gelap; dst.).
- `bun run typecheck`, `bun run lint`, `bun run build:cf`.
- Manual di preview staging, kedua mode: semua halaman (login, ringkasan, jadwal, whitelist, akun), toast, badge status, input fokus; sidebar buka/ciut + muat ulang (tidak meloncat); keyboard Tab ke menu saat diciutkan (tooltip muncul); HP: laci tetap normal; reduce motion aktif → tanpa animasi.

### Diserahkan ke pelaksana

- Ikon matahari/bulan/monitor dan panah ganda: SVG garis sederhana, gaya sama dengan `icons.tsx`.
- Nilai warna badge status di mode gelap: turunan dari warna yang ada, asal lolos kontras.

### Catatan penerapan

- Celah antar gelembung di `LogoMark` dibuat dengan `<mask>` SVG (transparan), bukan garis berwarna latar, jadi satu komponen cocok di latar putih, gelap, sidebar, dan panel hijau login.
- Login di HP memakai lockup mendatar (bertile); lockup tegak (tanpa kotak, tagline 10 px) hanya di desktop, karena hero di HP setinggi header.
- Pilihan tema ada di menu profil (grup "Tampilan"). Mode "Sistem" mengikuti perubahan mode OS tanpa reload (`useSystemThemeSync` di layout dashboard).
- Status ciut sidebar dibaca React lewat `useSyncExternalStore` dari `<html data-sidebar>`; lebar tetap diatur CSS sehingga tidak meloncat saat hidrasi.
- Ikut diperbaiki demi kontras: judul grup menu sidebar dan versi API `slate-500` → `slate-400`; tombol utama, avatar, dan filter aktif memakai token `accent`/`fg`; tombol "Keluar" `rose-600` → `rose-700`.
- Warna badge/toast/error di mode gelap: `-950/40` untuk latar, `-800` untuk garis, `-300` untuk teks.

## 8. Usulan P18: Skeleton saat memuat, tombol dengan status loading, dan sisa temuan review P17 (2026-12-21)

**Status: diminta langsung oleh pemilik repo, diterapkan di working copy, belum dicek di browser.**

### Masalah

- Saat data pertama dimuat, kartu hanya menampilkan teks "Memuat ...". Tata letak meloncat ketika data datang, dan pengguna tidak melihat bentuk isi yang sedang ditunggu.
- Tombol yang menjalankan permintaan ke API (Simpan jadwal, Tambah email, Kirim ulang, Hapus, Coba lagi) hanya dinonaktifkan atau berganti teks. Kirim ulang dan Hapus di daftar tidak punya tanda apa pun, jadi bisa diklik berkali-kali.
- Saat API gagal dan belum ada data, Ringkasan tetap menampilkan keadaan kosong ("Tidak ada jadwal yang menunggu"), seolah datanya memang kosong.

### Perubahan

- `ui.tsx`: `Skeleton` (blok `bg-surface-muted` dengan `animate-pulse`, mati di `prefers-reduced-motion`) dan `Spinner` (lingkaran berputar 16 px, `aria-hidden`). Setiap grup skeleton dibungkus `role="status"` dengan teks khusus pembaca layar.
- Skeleton mengikuti bentuk isi aslinya: antrean (blok jadwal terdekat + baris), angka status, baris aktivitas, baris daftar jadwal, baris email whitelist, dan kerangka dashboard (sidebar + header) saat sesi login diperiksa.
- Tombol async: spinner di kiri label + label berganti ("Menyimpan...", "Mengirim ulang...", "Menghapus..."), `aria-busy`, dan tombol lain di baris yang sama ikut nonaktif selama proses.
- Ringkasan: kalau gagal dimuat dan belum ada data, kartu menulis "Belum bisa dimuat." dan angka status "-", bukan keadaan kosong.
- Teks merah `rose-600` di atas latar `rose-50` saat hover (4.4:1) jadi `rose-700`.
- Sisa temuan review P17: ikon sidebar diciutkan di tengah, nav tetap bisa di-scroll saat diciutkan (tooltip dipindah ke `position: fixed`), pilihan tema bertahan walau localStorage diblokir, tombol ciutkan tidak mengumumkan status dua kali, status server saat diciutkan bisa dibaca keyboard, media query HP memakai `width < 48rem`.

### Alasan animasi (MOTION 1)

Pulse pada skeleton dan putaran spinner hanya menandakan proses yang sedang berjalan. Tidak ada animasi dekoratif lain.

### Tambahan P18 (permintaan pemilik repo, 2026-12-21)

- **Sidebar diciutkan:** klik di area kosong sidebar (desktop) langsung membukanya; link dan tombol tetap menjalankan aksinya. Menutup tetap lewat tombol "Ciutkan sidebar". Kursor pointer di sidebar saat diciutkan.
- **Hero login, teks baru (versi pendek):** judul "Tulis sekarang, tayang nanti." dan subjudul "Penjadwal postingan saluran WhatsApp." Slogan menyebut inti masalahnya (posting tanpa harus standby di jam tayang), subjudul menjelaskan produknya.
- **Footer:** hanya kredit "by Muh. Ismail with <ikon kopi>" (nama tertaut ke https://github.com/muhismail015, tab baru), tanpa baris hak cipta dan tahun.
- **Hero login, logo:** lockup portrait diganti lockup mendatar bertile (sama dengan sidebar), versi besar (tanda 44 px) di desktop. Bagian 7.A ("login: portrait") tidak berlaku lagi.
- **Hero login, latar bergerak:** lingkaran dekoratif diganti 6 gelembung chat dari bentuk logo (3 di HP), putih 8–16 %, melayang pelan 17–34 detik bolak-balik. Hanya `transform` yang dianimasikan; berhenti di `prefers-reduced-motion`; ada tombol jeda (`aria-pressed`) karena geraknya lebih dari 5 detik. Alasan (MOTION 2, khusus login): menegaskan motif "pesan yang berangkat" dari logo, tanpa mengganggu form.
- **Kontras hero:** gradien jadi `emerald-950 → emerald-800 → teal-700` (sebelumnya berakhir di `teal-500`, putih di atasnya hanya 2.5:1); teks kecil `emerald-50/80–90`.

## 9. Usulan P19: Jadwal tim, semua staf melihat semua jadwal beserta pembuatnya (2026-12-21)

**Status: disetujui pemilik repo (hak ubah: pemilik + Super Admin), diterapkan di working copy, belum dicek di browser.**

### Masalah

Setiap staf hanya melihat jadwal buatannya sendiri (`GET /api/schedule` memfilter `uid`). Di production, staf tidak tahu apa yang sudah dijadwalkan orang lain, sehingga postingan bisa bertabrakan jam atau isinya dobel.

### Perubahan

**API**
- `GET /api/schedule` dan `GET /api/schedule/:id`: semua jadwal di koleksi, tanpa filter `uid`.
- `PUT`, `POST /:id/cancel`, `DELETE`: hanya pembuat (`uid` sama) atau Super Admin. Selain itu `403` "Hanya pembuat jadwal atau Super Admin yang bisa mengubahnya." Aturan di `src/lib/permissions.ts` (`canModifySchedule`), dites.
- Jadwal baru menyimpan `createdBy` (email), `createdByName`, dan `createdByPhoto` dari **ID token** (klaim `email`, `name`, `picture`), bukan dari body request, supaya tidak bisa dipalsukan. `createdBy` di body jadi opsional dan diabaikan.
- Jadwal lama tanpa nama/foto tetap tampil: nama diambil dari bagian depan email, avatar memakai inisial.

**Dashboard**
- Komponen `UserAvatar` (foto Google atau inisial) dipindah ke `ui.tsx` dan dipakai di header, daftar jadwal, dan ringkasan.
- Halaman Jadwal: tiap baris menampilkan avatar + nama pembuat ("Anda" untuk milik sendiri). Filter baru "Semua staf / Punya saya" di samping filter status. Tombol Edit, Kirim ulang, Hapus hanya muncul untuk jadwal yang boleh diubah.
- Ringkasan: angka dan antrean mencakup seluruh tim; jadwal terdekat dan baris aktivitas menampilkan pembuatnya.

### Dampak

- Sebelum deploy api baru, dashboard baru tetap jalan (api lama hanya mengirim jadwal milik sendiri).
- Staf bisa membaca isi semua jadwal tim. Ini memang tujuannya; hak ubah tetap dibatasi.

## 10. Usulan P20: Jenis postingan polling & audio, halaman Jadwal dua kolom, statistik channel (2026-12-21)

**Status: A, B, D, E disetujui dan diterapkan (2026-12-21). C menunggu hasil uji coba endpoint statistik di staging.**

### A. Jenis postingan baru

Hasil cek Baileys 7.2.4:

| Jenis | Dukungan | Catatan |
|---|---|---|
| Polling | Ya (`poll: { name, values, selectableCount }`) | 2–12 opsi, satu atau banyak pilihan |
| Audio/musik | Ya (`audio`, mp3/m4a/ogg) | WhatsApp tidak punya caption untuk audio; teks opsional dikirim sebagai pesan terpisah sebelum audio |
| Kuis | Tidak | Tidak ada di proto Baileys |
| Pertanyaan channel | Tidak | Tidak ada di proto Baileys |

Perubahan lintas service:
- Dashboard: `mediaType` bertambah `poll` dan `audio`; field `poll: { question, options[], multiple }`.
- API: validasi body baru; upload R2 menerima `audio/mpeg`, `audio/mp4`, `audio/ogg` (maks 16 MB).
- Gateway `POST /api/messages/send`: cabang `poll` → `sendMessage(jid, { poll })` (`selectableCount` 1 = satu pilihan, 0 = bebas), `audio` → berkas diunduh dulu (content-type harus `audio/*`) lalu `sendMessage(jid, { audio: buffer, mimetype, ptt: false })`. Teks pengantar audio dikirim lebih dulu sebagai pesan terpisah; tiap pesan menunggu ack server. Tetap lewat sendGuard. Logika isi pesan di `apps/gateway/src/api/controllers/buildPayloads.ts` (ada test).
- API: validasi isi di `apps/api/src/lib/postContent.ts` (ada test). Polling: pertanyaan maks 255 karakter, opsi maks 100 karakter, 2–12 opsi, tidak boleh kosong/dobel. Foto/video/audio wajib file, keterangan opsional. `audio/x-m4a` disamakan dengan `audio/mp4`.

### B. Halaman Jadwal dua kolom (desktop ≥ `lg`)

```
┌ Jadwal baru (5/12, sticky) ─┐ ┌ Daftar jadwal (7/12, scroll sendiri) ┐
│ Jenis postingan              │ │ [Semua staf | Punya saya]            │
│ ┌──────┐┌──────┐┌──────┐     │ │ Semua 12  Menunggu 3  Gagal 1 ...    │
│ │  Aa  ││  ▣   ││  ▶   │     │ │ (B) Budi · 21 Des 09.00   Menunggu   │
│ │ Teks ││ Foto ││Video │     │ │     Isi postingan...                 │
│ └──────┘└──────┘└──────┘     │ │ (A) Anda · 20 Des 15.00   Terkirim   │
│ ┌──────┐┌──────┐             │ │     ...                              │
│ │  ☰   ││  ♪   │             │ │                                      │
│ │Polling││Audio│             │ │                                      │
│ └──────┘└──────┘             │ │                                      │
│ Saluran · Waktu · isi sesuai │ │                                      │
│ jenis · [Simpan jadwal]      │ │                                      │
└──────────────────────────────┘ └──────────────────────────────────────┘
```
- HP/tablet: satu kolom, form di atas seperti sekarang.
- Pilihan jenis: kartu ikon + nama + petunjuk satu baris ("Foto dengan caption", "Pilihan untuk pengikut", "Lagu atau voice note"), `role="radiogroup"`, terpilih = garis `accent` + tanda centang. Menggantikan tombol teks yang sekarang.
- Field berubah per jenis: Polling = pertanyaan + daftar opsi (tambah/hapus, min 2, maks 12) + sakelar "Boleh pilih lebih dari satu". Audio = unggah berkas + teks pengantar opsional.

### C. Statistik channel di Ringkasan (setelah uji coba berhasil)

- Cron api 03.00 WIB memanggil `GET {gateway}/api/newsletters/:jid/stats` untuk tiap saluran di `NEXT_PUBLIC_CHANNELS`, menyimpan snapshot harian per pesan (view, reaction per emoji) dan jumlah pengikut ke Firestore (`channel_stats_dev` di staging).
- Ringkasan: kartu "Statistik saluran" berisi grafik garis pengikut & total view per hari, grafik batang reaction per hari, dan daftar 5 postingan dengan kenaikan view terbesar (klik → riwayat harian postingan itu).
- Grafik digambar dengan SVG sendiri (tanpa dependency baru), mengikuti token warna dan mode gelap.
- Bergantung pada hasil uji coba: bentuk data mentah, dan apakah pesan channel bisa dicocokkan ke jadwal (ID pengirim vs `server_id`).

Hasil uji coba di staging (2026-12-22, channel Testing, 10 pesan terakhir):
- `message_updates` bawaan Baileys (dengan atau tanpa `since`): tidak dijawab WhatsApp dalam 20 detik.
- Query `messages` (`type=jid`, dikirim ke `s.whatsapp.net`): berhasil dalam 185 ms. Tiap pesan berisi `server_id`, `id` pesan, waktu, jenis (`text`/`media`/`poll`), jumlah view, dan reaction.
- `id` pesan sama dengan `msgId` yang dicatat gateway saat kirim (contoh polling `3EB00550627CE22D44C2D4`), jadi statistik bisa dicocokkan ke jadwal bila `msgId` disimpan di dokumen jadwal.
- View `null` untuk sebagian pesan (termasuk pesan dari HP admin dan audio yang tidak tampil); diperlakukan sebagai "belum ada data", bukan 0.
- Jumlah pengikut: `newsletterSubscribers` gagal (bentuk balasan berubah), tetapi `newsletterMetadata` mengembalikan `thread_metadata.subscribers_count`.
- Kesimpulan: C bisa dikerjakan memakai query `messages` + metadata. Usulan rinci menyusul.

### D. Antrean kirim kosong (Ringkasan)

Disetujui opsi 1: ilustrasi dua gelembung logo versi "belum terisi" (gelembung belakang garis putus-putus, gelembung depan hijau muda dengan tiga titik), judul "Antrean sedang kosong", satu kalimat, tombol "Buat jadwal", lalu satu baris kecil "Terakhir terkirim “…” · waktu · pembuat" bila ada jadwal terkirim. Ilustrasi diam (tanpa animasi) dan `aria-hidden`.

### E. Halaman 404

`src/app/not-found.tsx`: latar gradien hijau + `HeroBubbles` yang sama dengan hero login (tombol jeda tetap ada, diam saat reduced motion), panel tengah `bg-surface/90` + `backdrop-blur-sm` (satu-satunya elemen blur), logo, angka 404, judul, penjelasan, tombol "Kembali ke dashboard" (`/`, diarahkan ke Ringkasan atau login sesuai sesi) dan tautan "Buka Jadwal Postingan".

## 11. Usulan P21: Form Jadwal lebih lebar, daftar ringkas, tombol 404, halaman error (2026-12-21)

Status: A, B, C disetujui dan diterapkan (2026-12-21). Catatan penerapan:
- Kelas tombol dipindah ke `src/components/buttonStyles.ts` (tanpa `"use client"`). Sebelumnya 404 (server component) mengimpor `primaryButton` dari `ui.tsx` yang bertanda `"use client"`; impor non-komponen dari modul client ke server tidak menghasilkan string, jadi tombolnya berisiko tampil tanpa gaya.
- 401 tidak diberi tombol "Masuk lagi" terpisah; pesannya "Sesi Anda berakhir. Keluar lalu masuk lagi." Token Firebase diperbarui otomatis, jadi 401 jarang muncul.
- Error halaman memakai `unstable_retry()` (API Next 16), bukan `reset()`.
- Browser yang memaksa tema gelap (Chrome/Edge Auto Dark Mode, Samsung Internet, Opera) dulu menggelapkan mode terang karena `:root` hanya menyatakan `color-scheme: light`. Sekarang `color-scheme: only light` (mode gelap tetap `dark`), ditambah `<meta name="darkreader-lock">` untuk ekstensi Dark Reader. Diuji dengan Chrome headless `--enable-features=WebContentsForceDark`: mode terang tetap terang, mode gelap memakai palet sendiri.

### A. Halaman Jadwal: form besar, daftar kecil

```
┌ Jadwal baru (8/12) ──────────────────────┐ ┌ Daftar (4/12, sticky) ┐
│ Jenis postingan                          │ │ [Semua staf|Punya saya]│
│ [Teks] [Foto] [Video] [Polling] [Audio]  │ │ Semua 14 · Menunggu 0 │
│ Saluran tujuan      │ Waktu kirim        │ │ (M) muhismail  Terkirim│
│ Isi pesan ...                            │ │     tes                │
│                                          │ │     21 Des 13.29 · Foto│
│ [Simpan jadwal]                          │ │ ... (7 baris)          │
└──────────────────────────────────────────┘ │ [Tampilkan 7 lagi (7)] │
                                             └────────────────────────┘
```
- Lebar: `lg` form 8/12 (67%), daftar 4/12 (33%). Layar `2xl` (≥ 1536 px) form 9/12, daftar 3/12 (25%). Di bawah 33% pada layar 1366 px kolom daftar tinggal sekitar 280 px, terlalu sempit untuk nama + status + tombol.
- Form tidak lagi sticky dan tidak punya scrollbar sendiri (scrollbar ganda di tangkapan layar hilang). Saluran dan Waktu kembali berdampingan, kartu jenis postingan jadi 5 sejajar.
- Daftar: sticky di `top-20`, tinggi maks `100dvh - 6rem`, isinya scroll di dalam kartu. Baris dipadatkan untuk kolom sempit: nama + status di baris 1, ringkasan isi maks 2 baris, waktu · saluran · jenis, lalu tombol aksi.
- Tampil 7 jadwal dulu, di bawahnya tombol "Tampilkan 7 lagi (sisa N)". Ganti tab/filter mengembalikan ke 7. Angka di filter tetap total sebenarnya.
- Alasan "tampilkan lagi" dan bukan nomor halaman: daftar diurutkan dari yang terbaru dan yang dicari hampir selalu di atas; nomor halaman makan tempat di kolom sempit; semua data sudah dimuat sekali, jadi tidak perlu ubah API.
- HP: satu kolom seperti sekarang (form di atas), daftar juga 7 + "Tampilkan 7 lagi".

### B. Tombol di halaman 404

- "Kembali ke dashboard" tetap tombol hijau penuh, ditambah ikon rumah.
- "Buka Jadwal Postingan" dari tautan teks jadi tombol garis (border + teks hijau), tinggi 44 px. Desktop berdampingan, HP bertumpuk.

### C. Halaman error

Komponen bersama `StatusScreen` (latar hijau + gelembung + panel 90%, sama dengan 404) dipakai oleh:
- `app/error.tsx`: error di halaman mana pun. Kode "500", "Terjadi kesalahan", tombol "Coba lagi" (memanggil `reset()`) dan "Kembali ke dashboard". Bila ada `error.digest`, tampil kecil "Kode error: …" supaya bisa dicocokkan dengan log Cloudflare. Bila `navigator.onLine` false, teksnya jadi "Koneksi internet terputus".
- `app/dashboard/error.tsx`: error di dalam dashboard tampil di area konten saja, sidebar tetap ada, jadi pengguna bisa pindah halaman.
- `app/global-error.tsx`: cadangan bila layout utama sendiri rusak. HTML minimal dengan gaya sendiri, tanpa bergantung pada font atau tema.

Pesan error API (sekarang masih "HTTP 500" mentah) diseragamkan lewat `src/lib/httpError.ts` (ada test):

| Status | Pesan |
|---|---|
| 400, 422 | pesan dari server (sudah bahasa Indonesia) |
| 401 | Sesi berakhir. Silakan masuk lagi. (+ tombol "Masuk lagi") |
| 403 | Anda tidak punya izin untuk tindakan ini. |
| 404 | Data tidak ditemukan, mungkin sudah dihapus. |
| 413 | Berkas terlalu besar. |
| 429 | Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi. |
| 500 | Server sedang bermasalah. Coba lagi beberapa saat. |
| 502, 503, 504 | Server API sedang tidak bisa dihubungi atau sedang dimulai ulang. Coba lagi sebentar. |
| timeout / jaringan | Tidak ada koneksi ke server. Periksa internet Anda. |

Di luar jangkauan: error yang terjadi di Cloudflare sebelum sampai ke worker (mis. 1101, 522) memakai halaman Cloudflare sendiri; halaman kustomnya butuh paket Cloudflare berbayar. Halaman `unauthorized`/`forbidden` bawaan Next masih eksperimental, jadi 401/403 tetap ditangani lewat pengalihan ke login dan pesan di atas.

## 12. Usulan P22: Jenis "Lagu" lewat link YouTube/Spotify, audio jadi "Pesan suara" (2026-12-22)

Status (2026-12-22):
- B1 diterapkan dan terbukti: voice note `.ogg` tampil di channel Testing. Upload API menolak audio selain `audio/ogg`/`audio/opus` ("Untuk sementara pesan suara hanya menerima rekaman suara WhatsApp (.ogg)"); gateway juga menolak berkas non-ogg untuk jadwal audio lama.
- A diterapkan lalu **dihapus lagi** atas keputusan pemilik repo: di channel, jenis "Lagu" tampil persis sama dengan jenis Teks yang berisi link (WhatsApp membuat pratinjau untuk link apa pun). Link lagu cukup ditempel di jenis Teks; placeholder isi pesan menyebutkan hal itu.
- B2 diterapkan (2026-12-22, belum dicoba di staging). Upload kembali menerima MP3, M4A, AAC, OGG, dan OPUS (maks 16 MB). Gateway mengubah audio non-Opus jadi Ogg Opus mono 48 kHz 48 kbps lewat `ffmpeg` (`src/whatsapp/voiceNote.ts`) sebelum dikirim sebagai pesan suara. Berkas yang sudah Ogg Opus dikirim apa adanya. Image gateway ditambah paket `ffmpeg`. Test: 8 kasus di `voiceNote.test.ts`; dua di antaranya memakai ffmpeg sungguhan dan dilewati bila ffmpeg tidak terpasang. Di dalam image Docker gateway, 8/8 lulus, dan uji manual MP3 → Ogg Opus selesai dalam ±0,4 detik.

### Masalah

1. Jadwal audio (`.ogg` hasil rekaman WhatsApp, 5 KB) berstatus Terkirim dan log gateway mencatat `audioMessage` + "Ack server diterima", tetapi pesannya tidak muncul di channel Testing. WhatsApp menerima pesan, lalu aplikasi tidak menampilkannya.
2. Fitur "Musik" di aplikasi WhatsApp (pilih lagu dari katalog, tampil dengan sampul dan piringan) tidak bisa ditiru.

### Penyebab

1. Gateway mengirim audio sebagai berkas audio biasa (`ptt: false`). Dugaan: channel hanya menampilkan pesan suara (`ptt: true`, ogg/opus). **Belum terbukti**, langkah B1 di bawah adalah uji cobanya.
2. Katalog musik adalah fitur berlisensi di dalam aplikasi. Proto Baileys 7.2.4 tidak punya field musik dari katalog (dicek di `node_modules/baileys/WAProto/index.d.ts`), dan pencarian lagunya tidak terbuka untuk klien lain.

### A. Jenis "Lagu" (link YouTube/Spotify dengan pratinjau)

```
Jenis postingan
[Teks] [Foto] [Video] [Polling] [Pesan suara] [Lagu]

Link lagu
[ https://open.spotify.com/track/...                  ]
YouTube, YouTube Music, atau Spotify.

Teks pengantar (opsional)
[ Lagu pagi ini ...                                  ]
```

- Data: `mediaType: "link"`, `mediaUrl` = link lagu, `text` = pengantar. Tidak ada unggah R2 dan `mediaKey` kosong, jadi pembersihan media tidak tersentuh.
- Host yang diterima (dashboard + API): `youtube.com`, `www.youtube.com`, `m.youtube.com`, `music.youtube.com`, `youtu.be`, `open.spotify.com`, `spotify.link`, wajib `https`. Daftar tertutup supaya gateway tidak mengambil pratinjau dari alamat sembarang.
- Teks pengantar tidak boleh berisi link lain, karena WhatsApp membuat pratinjau dari link pertama di pesan.
- Gateway (`buildPayloads.ts`): satu pesan teks `pengantar + "\n\n" + link`. Baileys membuat pratinjau otomatis lewat `link-preview-js` (sudah terpasang):

```ts
if (input.mediaType === "link" && input.linkUrl) {
  const intro = text.trim();
  return [{ text: intro ? `${intro}\n\n${input.linkUrl}` : input.linkUrl }];
}
```

- API (`postContent.ts`): `validateScheduleContent` menolak `link` tanpa URL, host di luar daftar, atau pengantar yang berisi `http`. Ada test.
- Risiko: YouTube kadang memblokir pengambilan pratinjau dari IP server. Jika gagal, pesan tetap terkirim sebagai teks dengan link yang bisa diklik, hanya tanpa kartu pratinjau. Sampul di pratinjau butuh pustaka gambar (`sharp`/`jimp`) di image gateway; kalau tidak ada, pratinjau tampil tanpa gambar. Dicek saat uji coba.

### B. "Audio" jadi "Pesan suara"

- B1 (uji coba dulu, perubahan satu baris di `buildPayloads.ts`): kirim sebagai pesan suara.

```ts
const audio = { audio: input.media.buffer, mimetype: "audio/ogg; codecs=opus", ptt: true };
```

  Selama B1, unggahan dibatasi `.ogg`/`.opus` (format rekaman WhatsApp). Dashboard menolak mp3/m4a dengan pesan "Untuk sementara hanya rekaman suara WhatsApp (.ogg)".
- B2 (hanya jika B1 terbukti tampil di channel): terima mp3/m4a dengan mengubahnya ke ogg/opus di gateway memakai `ffmpeg`. Image gateway bertambah paket `ffmpeg` (sekitar 80 MB). Tanpa konversi, mp3 yang dikirim sebagai pesan suara tidak bisa diputar.
- Label: kartu "Audio" jadi "Pesan suara" (petunjuk "Rekaman suara, kajian"), ikon mikrofon. Nilai `mediaType` tetap `audio`, jadi jadwal lama tidak perlu dimigrasi.
- Bila B1 gagal (tetap tidak tampil), jenis "Pesan suara" disembunyikan dari pilihan dan hanya "Lagu" yang tersisa.

### Dampak

- Pilihan jenis jadi 6 kartu: grid `grid-cols-2 sm:grid-cols-3` (2 baris × 3 di desktop).
- Lintas service: gateway (payload), api (validasi + skema `mediaType`), dashboard (kartu, field link, ringkasan "Lagu: …"). Urutan deploy tetap gateway → api → dashboard.
- Tidak menyentuh sendGuard.

## 13. Usulan P23: Statistik saluran (pengikut, view, reaction) di Ringkasan (2026-12-22)

Status: disetujui dan diterapkan di working copy (2026-12-22). Belum dicoba di staging, dan belum diklik di browser dalam keadaan login. Lanjutan §10 C, berdasarkan hasil uji coba di bagian itu.

Catatan penerapan (berbeda dari, atau menambah, usulan di bawah):
- Nama koleksi diturunkan dari `APP_ENV`: `channel_posts`/`channel_stats` di production, `channel_posts_dev`/`channel_stats_dev` di lingkungan lain. Tidak ada env terpisah untuk nama koleksi.
- Channel yang dipantau diatur lewat env API `STATS_CHANNEL_JIDS` (dipisah koma). Kalau kosong, snapshot tidak berjalan dan kartu menampilkan petunjuk.
- Snapshot harian lewat cron API pukul 03.00 WIB (`timezone: "Asia/Jakarta"`). Di luar usulan, ditambah `POST /api/stats/:jid/snapshot` (khusus Super Admin) beserta tombol "Ambil data sekarang", supaya data bisa diisi tanpa menunggu cron.
- Gateway: `GET /api/newsletters/:jid/stats?count=100` (tetap dijaga sendGuard), dan `POST /api/messages/send` kini juga membalas `messageIds` (semua pesan, termasuk pengantar pesan suara).
- Warna grafik memakai token `--chart-series` (terang `#047857`, gelap `#10b981`), yang lolos validator palet di kedua permukaan. Grafik garis untuk pengikut dan batang untuk view baru. Keduanya punya tooltip, navigasi panah kiri/kanan, dan tampilan tabel.
- Test: 11 di API (`channelStats.test.ts`) dan 5 di dashboard (`channelStats.test.ts`).

### Masalah

Belum ada cara melihat apakah postingan dibaca. Uji coba membuktikan datanya bisa diambil: query `messages` (`type=jid`) memberi view dan reaction per pesan dalam ±200 ms, dan `newsletterMetadata` memberi jumlah pengikut.

Dua hal yang harus diatasi:
- Jadwal berstatus `posted` dihapus cron pukul 02.00 setelah 24 jam, jadi statistik tidak bisa menempel di dokumen jadwal.
- Pesan suara dengan teks pengantar menjadi 2 pesan, sedangkan gateway sekarang hanya mengembalikan ID pesan terakhir.

### Alur

```
kirim jadwal ──▶ gateway balas messageIds[] ──▶ API simpan ke channel_posts
                                                (ringkasan isi, jenis, pembuat, waktu)

cron 03.00 WIB ──▶ API ──GET /api/newsletters/:jid/stats?count=100──▶ gateway
                    │      (pengikut + view/reaction 100 pesan terakhir)
                    ▼
            channel_stats: satu dokumen per saluran per hari

Ringkasan ──GET /api/stats/:jid?days=30──▶ API ──▶ grafik + daftar postingan teratas
```

### Perubahan

**Gateway**
- `POST /api/messages/send` menambah `messageIds: string[]` di balasan (semua pesan yang terkirim untuk jadwal itu). Field `data` lama tetap ada.
- Endpoint uji coba `GET /api/newsletters/:jid/stats` dirapikan menjadi versi tetap: hanya query `messages` + metadata, tanpa varian A/B dan tanpa `raw`. Balasan `{ jid, fetchedAt, subscribers, messages: [{ serverId, messageId, timestamp, type, views, reactions }] }`. `count` 1 sampai 100. Pembatasan DEV_ALLOWED_JIDS di luar production tetap.

**API**
- Saat jadwal terkirim: tulis `channel_posts/{messageId}` = `{ channelJid, scheduleId, mediaType, summary, createdByName, postedAt }`. Koleksi ini tidak ikut dihapus cron 24 jam, jadi postingan lama tetap punya nama di statistik.
- Cron `0 3 * * *` zona `Asia/Jakarta`: untuk tiap saluran, ambil statistik lalu simpan `channel_stats/{jid}_{YYYY-MM-DD}` = `{ channelJid, date, subscribers, messages[], fetchedAt }`. Gagal ambil = dicatat di log dan dicoba lagi keesokan harinya, tanpa retry beruntun.
- Daftar saluran dibaca dari env baru `STATS_CHANNEL_JIDS` (koma), karena `NEXT_PUBLIC_CHANNELS` hanya ada di dashboard. Staging: channel Testing saja.
- Staging memakai koleksi `channel_posts_dev` dan `channel_stats_dev` (sama seperti `schedules_dev`).
- `GET /api/stats/:jid?days=30` (butuh login): snapshot harian + data `channel_posts` untuk pesan yang muncul.

**Dashboard (Ringkasan)**

```
┌ Statistik saluran ─────────────── [Testing ▾] [30 hari ▾] ┐
│ Pengikut 3 (+1 minggu ini)    View 7 hari 124             │
│ ┌ grafik garis: pengikut per hari ──────────────────────┐ │
│ └───────────────────────────────────────────────────────┘ │
│ ┌ grafik batang: view baru per hari ────────────────────┐ │
│ └───────────────────────────────────────────────────────┘ │
│ Postingan paling banyak dilihat (30 hari)                 │
│  1. Polling: Hadir kajian Ahad?   Polling · 21 Des   58 👁 │
│  2. tes 123                       Teks · 20 Des      41 👁 │
└────────────────────────────────────────────────────────────┘
```

- "View baru per hari" = selisih total view hari ini dengan kemarin, untuk pesan yang ada di kedua hari.
- View `null` dari WhatsApp ditampilkan "belum ada data", tidak dihitung sebagai 0.
- Postingan yang tidak dikirim lewat dashboard (dari HP admin) tetap terhitung di grafik, dan di daftar diberi label "Dikirim dari aplikasi".
- Grafik SVG sendiri tanpa dependency baru, warna mengikuti token tema terang dan gelap. Saat data kurang dari 2 hari, kartu menampilkan "Statistik mulai terkumpul. Grafik muncul setelah 2 hari data."

### Dampak

- Lintas service, urutan deploy gateway → api → dashboard. Env baru `STATS_CHANNEL_JIDS` di wa-api-staging (dan production saat ke `main`).
- Grafik baru berisi setelah cron berjalan beberapa hari. Pesan yang terkirim sebelum P23 tidak punya nama jadwal (tampil sebagai "Dikirim dari aplikasi" atau ringkasan kosong).
- Beban: satu query ke WhatsApp per saluran per hari. Tidak menyentuh sendGuard.
- Belum termasuk: statistik per jam, ekspor CSV, dan reaction per emoji di grafik (data reaction disimpan, tampilan menyusul bila dibutuhkan).

## 14. Usulan P24: Halaman Statistik (Recharts), isi postingan tanpa catatan, error saat deploy (2026-12-22)

Status: A sampai D disetujui pemilik repo dan diterapkan di working copy (2026-12-22). Belum dicoba di staging.

Catatan penerapan:
- A: grafik pengikut memakai garis lurus antar hari (bukan lengkung), karena datanya satu angka per hari. Grafik dicek dengan data contoh di Chrome headless untuk tema terang dan gelap. Ukuran worker setelah Recharts masuk: 1,23 MiB gzip. Daftar postingan memakai daftar bertombol "Tampilkan 10 lagi" (bukan tabel), supaya tetap rapi di layar HP.
- B: dekode `<plaintext>` dipasang langsung dengan pengaman, tanpa menunggu uji coba terpisah. Kalau WhatsApp tidak menyertakannya, hasilnya `null`, dan dashboard memakai label cadangan (jenis + waktu kirim). Hasil dekode hanya tersimpan di snapshot yang diambil setelah deploy.
- C: juga memperbaiki tombol "Coba lagi" yang tidak berfungsi. `unstable_retry()` merender ulang dengan file JS yang sama, jadi saat online tombol itu sekarang memuat ulang penuh. Muat ulang otomatis dibatasi sekali per menit. Tombol "Ke Ringkasan" kini memakai navigasi penuh.
- D: `mediaLabel()` dipakai di semua tempat yang menampilkan jenis jadwal.

### Hasil cek P23 di staging (2026-12-22)

- Snapshot manual berhasil: 3 pengikut, 5 postingan teratas dengan 5 sampai 8 view, data terakhir 22 Des 04.00.
- Kelima postingan teratas bertuliskan "Tanpa catatan jadwal". Semuanya terkirim sebelum P23 aktif, dan catatan `channel_posts_dev` hanya ditulis untuk jadwal yang terkirim setelah deploy. Akibatnya daftar berisi lima baris yang sama dan tidak bisa dibedakan.
- "View baru" masih "-". Ini normal, karena angkanya butuh snapshot hari sebelumnya. Grafik muncul setelah cron 23 Des 03.00.
- Halaman "gagal dimuat" muncul saat deploy sedang berjalan dan hilang setelah deploy selesai. Polanya sama dengan error 500 sebelumnya: tab yang masih terbuka memakai HTML lama yang meminta potongan JS yang sudah diganti.
- Jadwal jenis "Lagu" yang dibuat sebelum jenis itu dihapus tampil sebagai "(tanpa isi)", dengan label jenis kosong di Aktivitas terbaru.

### A. Halaman Statistik `/dashboard/statistik`

Menu sidebar baru "Statistik", tepat di bawah "Jadwal Postingan".

```
Statistik saluran                    [Saluran v] [7] [30] [90 hari]  [Ambil data sekarang]
Data terakhir 22 Des, 04.00

[Pengikut 3, +1]  [View baru 120]  [Reaksi 14]  [Rata-rata view per postingan 6]

+ Pengikut per hari (area) -------+  + View baru per hari (batang) -----+
+---------------------------------+  +----------------------------------+
+ Rata-rata view per jenis -------+  + Reaksi per emoji ----------------+
| Teks / Foto / Video / Suara /   |  | (batang horizontal)              |
| Polling (batang horizontal)     |  |                                  |
+---------------------------------+  +----------------------------------+

Semua postingan                              Urutkan: [View v] [Reaksi] [Terbaru]
Tanggal | Isi | Jenis | Pembuat | View | Reaksi
```

- Library: **Recharts 3.11**.
  - Mendukung React 19 (peer `^19`).
  - Berbasis SVG, jadi warna bisa memakai `var(--chart-series)` dan otomatis ikut tema terang/gelap.
  - Prop `accessibilityLayer` memberi navigasi keyboard bawaan.
  - Hanya dimuat di halaman Statistik, karena Next memecah bundle per route.
- Library yang dipertimbangkan:
  - Chart.js berbasis canvas: warnanya harus dibaca ulang lewat JS setiap tema berganti, dan isinya tidak terbaca pembaca layar.
  - Nivo lebih berat.
  - Tremor dibangun di atas Recharts, tetapi membawa gaya sendiri yang bertabrakan dengan token yang ada.
- Semua grafik hanya punya satu seri, jadi cukup satu warna (`--chart-series`, sudah lolos validator di §13). Kategori seperti emoji dan jenis postingan dibedakan lewat label sumbu, bukan warna. Tidak ada grafik dua sumbu. Setiap grafik punya tooltip dan tampilan tabel.
- Ringkasan: kartu statistik dibuat ringkas, berisi angka pengikut dan view baru, 3 postingan teratas, dan tautan "Lihat statistik lengkap". Grafik SVG buatan sendiri (`DailyChart.tsx`) dihapus supaya hanya ada satu sistem grafik.
- API: `GET /api/stats/:jid` ditambah field `posts` (semua postingan dalam rentang, dari snapshot terakhir) dan `reactionTotals`. `topPosts` tetap ada agar dashboard lama tidak rusak selama deploy.
- Dependency baru `recharts` dipasang lewat `bun install` di root.

### B. Isi postingan yang tidak punya catatan jadwal

- Dugaan: setiap `<message>` di respons query `messages` membawa node `<plaintext>` berisi proto pesan. Baileys sendiri mendekode node yang sama untuk pesan newsletter yang masuk (`proto.Message.decode`). **Belum terbukti.** Langkah pertama adalah uji coba `count=5` di staging untuk memastikan node itu ada.
- Jika node itu ada, gateway mendekodenya lalu mengembalikan `text` dan `kind` (teks/foto/video/suara/polling) per pesan. API memakainya untuk postingan yang tidak punya catatan. Hasilnya postingan lama dan postingan yang dikirim langsung dari aplikasi WhatsApp tetap menampilkan isinya.
- Jika tidak ada, label cadangan dibuat dari atribut `type` dan waktu kirim, misalnya "Postingan media, 22 Des 02.51". Tujuannya supaya baris-baris di daftar tetap bisa dibedakan.

### C. Error "gagal dimuat" saat deploy

Di `app/dashboard/error.tsx` dan `app/global-error.tsx`, error karena potongan JS hilang memicu muat ulang halaman satu kali:

```ts
const CHUNK_ERROR = /ChunkLoadError|Loading chunk|Failed to load chunk|dynamically imported module/i;
useEffect(() => {
  if (!CHUNK_ERROR.test(`${error.name} ${error.message}`)) return;
  if (sessionStorage.getItem("wawa-chunk-reload")) return; // cegah reload berulang
  sessionStorage.setItem("wawa-chunk-reload", "1");
  window.location.reload();
}, [error]);
```

Penanda di `sessionStorage` dihapus setelah halaman berhasil dimuat. Error jenis lain tetap menampilkan halaman error seperti sekarang.

### D. Jadwal "Lagu" lama

`postSummary` menampilkan `mediaUrl` untuk `mediaType` "link", dan label jenisnya menjadi "Link". Tidak ada migrasi data. Jadwal `posted` terhapus sendiri setelah 24 jam, tetapi jadwal lain tetap tersimpan.

### Dampak

- A menyentuh API dan dashboard, menambah satu dependency, menambah satu menu, dan mengecilkan kartu di Ringkasan. B menyentuh gateway dan API setelah uji coba. C dan D hanya dashboard.
- Tidak menyentuh sendGuard. Beban ke WhatsApp tidak bertambah, karena B memakai respons query yang sama.

## 15. P25: Daftar jadwal sebagai agenda, tata ulang Ringkasan, teks status sidebar (2026-12-22)

Status: diminta langsung oleh pemilik repo dan diterapkan di working copy. Komponen agenda dicek dengan data contoh di Chrome headless (tema terang dan gelap, lebar HP dan desktop), memakai CSS hasil build. Belum diklik di staging dalam keadaan login.

### Masalah (dari screenshot staging)

- Panel Daftar jadwal sesak:
  - deskripsi dua baris;
  - dua baris filter, dan filter status perlu digeser ke samping (tab "Gagal" terpotong, scrollbar terlihat);
  - nama pembuat terpotong oleh badge status;
  - avatar 32px berulang di setiap baris;
  - tombol "Hapus" melayang sendiri di bawah.
- Ringkasan: pemilik repo ingin status jadwal berupa kotak di paling atas, urutan Statistik lalu Antrean kirim, dan Aktivitas terbaru memanjang dengan tinggi maksimal.
- Teks "Server terhubung" kurang bermakna bagi staf.

### Perubahan

Daftar jadwal (`components/schedule/ScheduleAgenda.tsx`):

```
Daftar jadwal                 [ ] Punya saya
[ Semua 21 | Menunggu 0 | Gagal 0 | Terkirim 21 ]
Hari ini                              3 jadwal   <- tetap terlihat saat scroll
04.58     o  Testing ini testing
Terkirim  |  Teks · Testing (Dev Only)
          |  (M) Muhammad Ismail (Anda)
          |  Hapus
Kemarin                               1 jadwal
```

- Dikelompokkan per hari (`groupByDay`, `formatDayHeading`: Hari ini, Kemarin, Besok, atau "Senin, 21 Des"). Daftar dari API sudah urut waktu menurun.
- Kolom kiri berisi jam dan kata status. Garis waktu vertikal punya titik berwarna status. Status juga ditulis, jadi tidak hanya lewat warna. Ini satu-satunya elemen yang menonjol di panel.
- Filter status menjadi empat tombol rata selebar panel, dengan jumlah di bawah labelnya, tanpa scroll samping. "Semua staf/Punya saya" menjadi kotak centang "Punya saya".
- Nama pembuat (avatar 16px) hanya tampil di mode semua staf. Keterangan hak ubah dipindah ke catatan kecil di bawah daftar.
- Tombol aksi rata kiri dengan teks. "Hapus" berwarna redup dan menjadi merah saat diarahkan, karena jarang dipakai. "Kirim ulang" tetap menonjol.

Ringkasan:
- Tiga kotak status (Menunggu, Terkirim, Gagal) di paling atas.
  - Setiap kotak bisa diklik dan membuka halaman Jadwal dengan filter yang sama.
  - Setiap kotak punya keterangan singkat, misalnya jadwal berikutnya atau riwayat 24 jam.
  - Banner "jadwal gagal" digabung ke kotak Gagal, yang berwarna merah bila ada jadwal gagal.
- Urutan halaman (revisi dari sketsa pemilik): kotak status di atas, lalu dua kolom mulai layar xl (1280px).
  - Kiri: Statistik, lalu Antrean kirim.
  - Kanan (24rem): Aktivitas terbaru, setinggi kolom kiri. Isinya di-scroll.
  - Di bawah xl semuanya bertumpuk satu kolom, dan Aktivitas terbaru dibatasi tinggi 24rem.
  - Baris aktivitas: badge status pindah ke baris nama pembuat supaya rapi di kolom sempit.

Responsif (dicek lewat render halaman dengan data tiruan di 390, 820, 1024, 1280, dan 1440px, mode terang dan gelap):
- Jadwal: lebar panel daftar 5/12 di 1024px, 4/12 mulai xl, 3/12 mulai 2xl. Tombol aksi lebih rapat di desktop.
- Statistik dan kartu Statistik di Ringkasan: kotak angka 2 kolom di HP (sebelumnya 1 kolom, terlalu panjang).
- Whitelist: email panjang dibungkus di HP, tidak dipotong.
- Akun tidak berubah: sudah satu kolom dan tidak ada yang terpotong. Login dan 404 tidak dicek ulang di putaran ini.

Sidebar:
- Status ditulis "Penjadwal aktif", "Penjadwal tidak terjangkau", atau "Memeriksa penjadwal...". Server API inilah yang menjalankan cron kirim, jadi itu yang dibutuhkan staf.
- Baris kedua menjadi "Versi 1.1.0, mode uji". Nama koleksi pindah ke tooltip.

## 16. P26: Mode preview publik `/preview` dan pratinjau saluran ala layar HP (2026-12-22, diminta langsung)

Permintaan pemilik:
- Orang tanpa akun bisa melihat dashboard lewat alamat sendiri, dengan data contoh yang sudah disiapkan, termasuk foto profil saluran contoh.
- Form Jadwal Postingan punya pratinjau tampilan saluran berbentuk layar HP yang ikut berubah saat mengetik. Panel ini ada di mode akun dan mode preview, di samping form di desktop dan di bawah form di HP.

### Pendekatan yang dipertimbangkan

1. **Route `/preview` memakai halaman yang sama, data dari penyimpanan contoh di browser (dipilih).** Satu sambungan data `useApi()` menggantikan `fetch` langsung di tiap halaman. Di `/preview` sambungan itu dijawab oleh `lib/demo/store.ts` tanpa menghubungi API, jadi tidak mungkin ada pesan WA terkirim atau data Firestore terbaca.
2. Halaman preview terpisah (salinan). Ditolak: dua salinan yang akan berbeda seiring waktu.
3. Endpoint demo di API. Ditolak: membuka jalur publik ke server yang memegang cron kirim, dan perlu deploy API.

### Rancangan

- `context/PreviewContext.tsx`: `{ demo, basePath }`. `/dashboard` = akun, `/preview` = preview. Semua link internal memakai `basePath`.
- `lib/api.ts` `useApi()`: mode akun menambah `Authorization: Bearer <token>` lalu `fetch(API_BASE_URL + path)`. Mode preview memanggil `demoFetch(path, init)`.
- `lib/demo/store.ts`: data contoh dalam memori (jadwal, statistik 90 hari, whitelist). Tambah, edit, hapus, kirim ulang, dan upload benar-benar mengubah data contoh. Jadwal contoh yang waktunya lewat berubah jadi "Terkirim". Semua kembali ke awal saat halaman dimuat ulang. Upload file disimpan sebagai blob URL di browser.
- Akun contoh "Pengunjung Preview" (avatar inisial, peran Super Admin supaya semua menu terlihat). `DemoAuthProvider` mengganti `AuthProvider` di bawah `/preview`, Firebase tidak dipakai.
- Saluran contoh "Kajian Pagi" dan "Kabar Komunitas" dengan foto profil SVG di `public/demo/`. Nama saluran asli dari `NEXT_PUBLIC_CHANNELS` tidak dipakai di preview, supaya angka contoh tidak disangka statistik saluran asli.
- Shell dashboard dipindah ke `components/DashboardShell.tsx`, dipakai `app/dashboard/layout.tsx` dan `app/preview/layout.tsx`. Di preview ada pita "Mode preview" dengan tombol "Masuk dengan akun", status sidebar "Data contoh", dan "Keluar dari preview" di menu profil.
- Login: tombol kedua "Lihat versi preview" ke `/preview`.
- SSE realtime dimatikan di preview. Daftar jadwal dimuat ulang tiap 30 detik supaya jadwal contoh yang jatuh tempo terlihat berubah status.

### Pratinjau saluran (layar HP)

- `components/schedule/ChannelPhonePreview.tsx`: kepala saluran (foto, nama), gelembung postingan sesuai jenis: teks, foto, video, pesan suara (teks pengantar sebagai gelembung terpisah lebih dulu, sama dengan gateway), polling. Jam dari waktu kirim. Format WhatsApp `*tebal*`, `_miring_`, `~coret~` ikut dirender (`lib/waFormat.ts`, ada tes).
- Tanpa logo WhatsApp. Warna latar dan gelembung mengikuti tema terang/gelap dashboard.
- Penempatan memakai container query pada form: di samping isian bila lebar form minimal 36rem (laptop 1280px ke atas), kolom HP 15rem, menempel saat di-scroll; selain itu di bawah isian, sebelum tombol simpan.
- Foto saluran asli belum tersedia dari API, jadi mode akun memakai avatar inisial nama saluran.

### Dampak

- Tidak ada perubahan API atau gateway. `/preview` tidak butuh login dan tidak pernah memanggil API.
- Perilaku mode akun tetap sama; hanya cara memanggil API yang disatukan lewat `useApi()`.

## 17. P27: Toast, popup keluar, email contoh, tombol preview di login (2026-12-22, diminta langsung)

- Notifikasi memakai `react-toastify` 11 (dependency baru di `apps/dashboard`, lockfile root). `useNotice().show()` sekarang memanggil `toast.success`/`toast.error`, jadi semua notifikasi lama ikut pindah, termasuk simpan jadwal dan tambah whitelist. Wadahnya `components/AppToaster.tsx` di `app/layout.tsx` (kanan bawah, 5 detik, animasi Bounce). Warna lewat variabel `--toastify-*` di `globals.css` yang menunjuk token tema, jadi ikut mode gelap. Toastify tidak memeriksa `prefers-reduced-motion`, jadi animasi masuk/keluarnya dipersingkat di `globals.css`. Komponen `Toast` lama dihapus.
- Keluar selalu lewat popup konfirmasi `components/LogoutDialog.tsx` (menu profil dan halaman Akun, mode akun maupun preview). Memakai `<dialog>` native: fokus terkunci, Escape dan klik latar membatalkan. Muncul dengan animasi `dialog-pop` (naik dan membesar sedikit dengan pantulan halus, latar memudar), mati saat reduced motion.
- Mode preview: email contoh memakai `@example.com`, bukan domain yayasan. `useAllowedDomain()` memberi `example.com` di preview, dipakai di Whitelist (akhiran input dan validasi) dan Akun.
- Login: tombol "Preview Dashboard" langsung di bawah "Masuk dengan Google", teks pengantar dihapus.

## 18. P28: Pesan suara hanya dari file, halaman selebar layar, pratinjau HP lebih kecil (2026-12-22, diminta langsung)

- Pesan suara: tab "Dari URL" dihilangkan, hanya upload file. Jadwal suara lama yang memakai link tetap tampil sebagai media tersimpan; saat disimpan ulang link-nya disalin ke server lewat `/api/upload/url` seperti sebelumnya.
- Semua halaman dashboard (dan preview) memakai lebar penuh: `max-w-7xl mx-auto` di `DashboardShell` dihapus, begitu juga batas `max-w-3xl` (Akun) dan `max-w-4xl` (Whitelist). Jarak tepi tetap 16/24/32px (`px-4 sm:px-6 lg:px-8`).
- Pratinjau HP: kolom 13rem (dari 15rem), layar `h-96` (dari `h-120`), teks gelembung 12px, lebar gelembung media/suara/polling `w-44`.

## 19. P29: Toolbar format teks WhatsApp, OG image, dan SEO (2026-12-22, diminta langsung)

**Toolbar format.** Dipilih toolbar di atas kotak teks (bukan editor WYSIWYG): yang tersimpan dan dikirim tetap teks dengan penanda WhatsApp, jadi tidak ada konversi yang bisa salah dan jadwal lama tetap bisa diedit.

- `components/schedule/WaFormatToolbar.tsx`: Tebal `*`, Miring `_`, Coret `~`, Monospace ```` ``` ````, Daftar simbol `- `, Daftar nomor `1. `, Kutipan `> `. Pintasan Ctrl/Cmd+B dan Ctrl/Cmd+I. Klik lagi melepas format. Perubahan lewat `execCommand("insertText")` agar Ctrl+Z tetap jalan.
- `lib/waEditor.ts` (fungsi murni + tes): spasi di tepi pilihan tidak ikut dibungkus, pilihan banyak baris dibungkus per baris (penanda WhatsApp tidak melewati baris), jenis daftar lain diganti bukan ditumpuk.
- `lib/waFormat.ts`: tambah kode sebaris `` `x` `` dan `parseWaBlocks` (daftar simbol, nomor, kutipan). Pratinjau HP menampilkan titik/nomor dengan indentasi menggantung dan garis kutipan.

**OG image dan SEO.**

- `app/opengraph-image.png` (1200x630, gaya hero login) + `opengraph-image.alt.txt`, `app/apple-icon.png` (180px). Sumber HTML-nya dirender dengan Chrome headless (tidak disimpan di repo).
- `lib/site.ts`: nama, tagline, deskripsi, `pageMeta()` (canonical, openGraph, twitter) dan `privateMeta()` (noindex). Root layout: `metadataBase`, template judul `%s · WAWA Scheduler`, `viewport.themeColor` terang/gelap.
- Judul tab per halaman: layout.tsx tipis di tiap segmen dashboard (noindex), metadata di file re-export `/preview/*` (boleh diindeks, canonical masing-masing). `/login` punya metadata sendiri.
- `robots.ts`, `sitemap.ts` (`/login`, `/preview`), `manifest.ts`.
- Env baru (dibaca saat build): `NEXT_PUBLIC_SITE_URL` dari GitHub Environment variables, `NEXT_PUBLIC_ALLOW_INDEXING` diisi CI (`true` hanya di `main`). Staging dan lokal selalu noindex dan robots menutup semua.

## 20. P30: Kelola koneksi WhatsApp dari web (2026-12-22, disetujui, diterapkan; keluarkan bot boleh dari web di semua environment)

### Masalah

Login nomor bot sekarang hanya lewat log server: QR dicetak `qrcode-terminal` di `apps/gateway/src/whatsapp/event.ts`, atau kode pairing dari env `WA_PAIRING_NUMBER` yang baru muncul setelah restart (`whatsapp/pairing.ts`). Kalau sesi dicabut (401 loggedOut), gateway berhenti dengan pesan "hapus database session untuk scan ulang", jadi harus masuk server dan menghapus tabel sesi secara manual. Dashboard tidak tahu apa-apa soal koneksi selain teks "Penjadwal aktif".

### Usulan

Halaman baru **Pengaturan > Koneksi WhatsApp** (`/dashboard/whatsapp`), khusus Super Admin. Empat keadaan:

```
TERHUBUNG                                   BELUM TERTAUT
┌───────────────────────────────────────┐   ┌───────────────────────────────────────┐
│ ● Terhubung                           │   │ Tautkan nomor bot                     │
│ +62 896-xxxx-4789 · Bot WAWA (staging)│   │ [ Scan QR ] [ Kode pairing ]          │
│ Tersambung sejak 22 Des, 03.10        │   │ ┌─────────┐ 1. Buka WhatsApp di HP bot│
│ Putus terakhir: 21 Des, 23.02         │   │ │  QR     │ 2. Perangkat tertaut      │
│   (428 connectionClosed, pulih)       │   │ │ (segar  │ 3. Tautkan perangkat      │
│                                       │   │ │  ~20 dtk)│ 4. Arahkan kamera ke QR  │
│ [Sambungkan ulang]   [Keluarkan bot]  │   │ └─────────┘                           │
└───────────────────────────────────────┘   │ Tab pairing: nomor (terisi dari env)  │
                                            │ → kode ABCD-EFGH + langkah di HP      │
MENYAMBUNG / TERPUTUS                       └───────────────────────────────────────┘
spinner + alasan terakhir + "jadwal ditahan  GATEWAY TIDAK BISA DIHUBUNGI
dan dicoba lagi otomatis". 440: peringatan   banner error + tombol Coba lagi
"sesi dibuka di server lain".
```

- Status diperbarui tiap 2 detik selama halaman terbuka (polling, tanpa SSE baru). QR dari Baileys berganti sekitar 20 detik sekali dan ikut berganti di layar.
- Kode pairing disediakan karena admin sering membuka dashboard di HP yang sama dengan nomor bot, sehingga QR tidak bisa di-scan.
- "Keluarkan bot" memakai popup konfirmasi bergaya LogoutDialog yang meminta mengetik 4 digit terakhir nomor. Sesudahnya sesi dihapus dan halaman langsung pindah ke "Belum tertaut".
- Badge di sidebar: titik "Penjadwal aktif" berubah jadi "WhatsApp terputus" (merah) bila gateway tidak terhubung. Ini berlaku untuk semua user, karena memengaruhi kiriman jadwal.
- Mode preview: halaman yang sama dengan data contoh (terhubung, dan tombol simulasi QR).

### Perubahan per service

**Gateway** (`apps/gateway`, semua di bawah `/api` yang sudah butuh `GATEWAY_API_TOKEN`):
- `GET /api/session`: `{ state: "open"|"connecting"|"qr"|"closed", waUser, name, lastConnectedAt, lastDisconnect, qr?, pairing? }`. QR mentah disimpan di memori dari event `connection.update`, tidak dicetak ke log lagi selain mode CLI lama.
- `POST /api/session/pairing { number }`: memanggil `sock.requestPairingCode`, membalas kode.
- `POST /api/session/restart`: menutup socket dan memakai jalur `restart` yang sudah ada.
- `POST /api/session/logout`: `sock.logout()`, hapus tabel `wa_creds`/`wa_keys` (whitelist dan riwayat pesan tidak disentuh), lalu start ulang untuk mendapat QR baru.
- 401 loggedOut dari server WhatsApp: sesi dibersihkan otomatis dan gateway kembali ke mode QR, tidak berhenti lagi.
- **Penjaga nomor** (sejalan dengan sendGuard): env baru `WA_EXPECTED_NUMBER`. Kalau diisi dan nomor yang tertaut berbeda, gateway langsung logout dan statusnya "nomor tidak sesuai". Staging diisi nomor DEV, jadi nomor lain tidak bisa tertaut ke gateway staging lewat web.

**API** (`apps/api`): `GET /api/wa/session`, `POST /api/wa/session/{pairing,restart,logout}`. Semuanya butuh token Firebase dan Super Admin (kecuali `GET` ringkas tanpa QR untuk badge sidebar), lalu diteruskan ke gateway dengan `GATEWAY_API_TOKEN`. QR tidak pernah dicatat di log.

**Dashboard**: halaman di atas, menu baru di sidebar (Super Admin), dependency `qrcode` untuk menggambar QR di browser (SVG).

### Dampak dan risiko

- QR atau kode pairing yang bocor bisa dipakai menautkan nomor lain ke gateway. Karena itu halaman dibatasi Super Admin, QR hanya ada di memori gateway, dan `WA_EXPECTED_NUMBER` menolak nomor yang salah.
- Logout dari web adalah aksi destruktif: bot berhenti kirim sampai ditautkan ulang. Dilindungi konfirmasi ketik digit.
- Tidak mengubah sendGuard dan aturan 1 instance per environment. Tombol restart hanya menyambung ulang socket di proses yang sama.
- Mode CLI (QR di log, `WA_PAIRING_NUMBER`) tetap jalan sebagai cadangan.

### Catatan penerapan

- Gateway: `whatsapp/session.ts` (status di memori + penjaga nomor), `whatsapp/lifecycle.ts` (satu pintu restart: permintaan berdekatan digabung jadi satu, event dari socket lama diabaikan), `whatsapp/sessionControl.ts` (logout + hapus sesi), `api/routes/session.router.ts`. Endpoint sesi ditolak (503) bila `GATEWAY_API_TOKEN` kosong. `auth.ts` mendapat `clearAuthState()` yang hanya menghapus `wa_creds` dan `wa_keys`.
- API: `routes/wa.routes.ts`, `controllers/wa.controller.ts`, `lib/waSession.ts`. Log mencatat siapa yang meminta pairing, sambung ulang, dan logout, tanpa QR atau kode.
- Dashboard: `app/dashboard/whatsapp/page.tsx` (+ `/preview/whatsapp`), `components/whatsapp/{QrCode,LogoutBotDialog}.tsx`, `lib/waSession.ts`. Sidebar mengecek `/api/wa/status` tiap 30 detik saat tab terlihat. Mode preview punya simulasi sendiri (`lib/demo/waSession.ts`) dengan tombol "Simulasikan scan (preview)".

## 21. P31: Tombol ciutkan sidebar pindah ke topbar (2026-12-23, diminta langsung)

Tombol "Ciutkan sidebar" di bawah menu dipindah ke kiri topbar (desktop saja; mobile tetap memakai tombol menu). Ikonnya berganti mengikuti keadaan: panel dengan panah ke kiri saat sidebar terbuka, panah ke kanan saat diciutkan. Ikon dipilih lewat CSS dari `html[data-sidebar]` (kelas `sidebar-expanded-only` / `sidebar-collapsed-only`), jadi langsung benar sejak render pertama tanpa berkedip. Tombol punya `aria-expanded`, `aria-controls="sidebar-utama"`, dan label "Ciutkan sidebar" / "Buka sidebar". Klik di area kosong sidebar yang diciutkan tetap membukanya. File: `components/DashboardShell.tsx`, `components/icons.tsx` (`PanelLeftCloseIcon`, `PanelLeftOpenIcon`).

## 22. P32: Media hanya dari upload file, dan daftar otomatis di kotak teks (2026-12-23, diminta langsung)

- **Tab "Dari URL" dihapus** untuk foto dan video (pesan suara sudah lebih dulu). Media hanya dari upload file. Jadwal lama yang memakai link tetap tampil sebagai media tersimpan, dan link-nya disalin ke server saat disimpan ulang (alur `/api/upload/url` yang sudah ada). File: `app/dashboard/schedule/page.tsx`.
- **Enter di daftar membuat item berikutnya:** `1. ` lalu Enter menjadi `2. `, `- ` menjadi `- `, `> ` menjadi `> `. Menyisip di tengah daftar bernomor menggeser nomor di bawahnya. Enter di item kosong keluar dari daftar. Shift+Enter tetap baris baru biasa. Tidak aktif saat mengetik dengan IME.
- **Tombol "Daftar nomor" melanjutkan nomor** dari item bernomor tepat di atasnya, bukan selalu mulai dari 1.
- Logika di `lib/waEditor.ts` (`continueList`, `toggleLines`) dengan tes di `lib/waEditor.test.ts`; Enter ditangani di `components/schedule/WaFormatToolbar.tsx` (`handleFormatShortcut`).
