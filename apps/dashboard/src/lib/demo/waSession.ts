import type { WaSession } from "../waSession";

// Simulasi halaman Koneksi WhatsApp di mode preview. Tidak ada timer: keadaan dihitung dari
// waktu permintaan, jadi bisa dites tanpa menunggu. Nomor dan QR hanya contoh.

const DEMO_NUMBER = "6281200000000";
const DEMO_QR = "https://contoh.invalid/wawa-scheduler-preview-bukan-qr-whatsapp";

export function createDemoWa(createdAt: number) {
  let state: WaSession["state"] = "open";
  let linkedAt = createdAt;
  let openAt: number | null = null; // terhubung otomatis pada waktu ini (pairing/scan/restart)
  let pairing: WaSession["pairing"] = null;
  let notice: string | null = null;
  let lastDisconnect: WaSession["lastDisconnect"] = null;
  const iso = (t: number) => new Date(t).toISOString();

  const tick = (now: number) => {
    if (openAt !== null && now >= openAt) {
      state = "open";
      linkedAt = openAt;
      openAt = null;
      pairing = null;
      notice = null;
    }
  };

  const session = (now: number): WaSession => {
    tick(now);
    const linked = state === "open" || state === "connecting";
    return {
      state,
      qr: state === "qr" ? DEMO_QR : null,
      pairing,
      waUser: linked ? { id: `${DEMO_NUMBER}:1@s.whatsapp.net`, number: DEMO_NUMBER, name: "Bot Contoh" } : null,
      // Gateway asli tetap mengingat waktu tersambung terakhir walau sesi sudah dikeluarkan
      lastConnectedAt: iso(linkedAt),
      lastDisconnect,
      notice,
      expectedNumber: null,
      defaultPairingNumber: null,
    };
  };

  return {
    session,
    status: (now: number) => {
      const s = session(now);
      return { state: s.state, connected: s.state === "open" };
    },
    logout(now: number) {
      tick(now);
      state = "qr";
      openAt = null;
      pairing = null;
      notice = "Bot dikeluarkan dari dashboard. Tautkan nomor bot lagi.";
      lastDisconnect = { at: iso(now), code: 401, reason: "401 loggedOut" };
      return { status: 202, body: { ok: true } };
    },
    restart(now: number) {
      tick(now);
      if (state === "qr") return { status: 202, body: { ok: true } };
      state = "connecting";
      openAt = now + 2_500;
      return { status: 202, body: { ok: true } };
    },
    pairing(rawNumber: string, now: number) {
      tick(now);
      let digits = rawNumber.replace(/\D/g, "");
      if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
      if (digits.length < 10) return { status: 400, body: { error: "Nomor tidak valid. Contoh: 0896-7553-4789." } };
      if (state !== "qr") return { status: 409, body: { error: "Gateway belum siap menautkan. Keluarkan bot dulu." } };
      pairing = { number: digits, code: "CONT-OH12", expiresAt: iso(now + 180_000) };
      openAt = now + 6_000;
      return { status: 200, body: { pairing } };
    },
    simulateScan(now: number) {
      tick(now);
      if (state === "qr") openAt = now + 1_500;
      return { status: 202, body: { ok: true } };
    },
  };
}
