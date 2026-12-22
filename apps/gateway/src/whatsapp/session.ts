import { normalizePairingNumber } from "./pairing.js";

// Status sesi WhatsApp untuk halaman Koneksi WhatsApp di dashboard (design.md dashboard §20 / P30).
// Hanya di memori: QR dan kode pairing tidak pernah ditulis ke disk atau ke log ringkasan.

export type SessionState = "connecting" | "qr" | "open" | "closed";

export type SessionSnapshot = {
  state: SessionState;
  qr: string | null;
  pairing: { number: string; code: string; expiresAt: string } | null;
  waUser: { id: string; number: string | null; name: string | null } | null;
  lastConnectedAt: string | null;
  lastDisconnect: { at: string; code: number | null; reason: string } | null;
  notice: string | null;
};

// Kode pairing WhatsApp berlaku beberapa menit; dashboard berhenti menampilkannya setelah ini
const PAIRING_TTL_MS = 180_000;

// "6289675534789:12@s.whatsapp.net" → "6289675534789"
export function numberFromJid(jid: string | undefined | null): string | null {
  const user = jid?.split("@")[0]?.split(":")[0];
  return user && /^\d+$/.test(user) ? user : null;
}

// WA_EXPECTED_NUMBER: kalau diisi, hanya nomor itu yang boleh tertaut ke gateway ini
export function expectedNumberMismatch(
  jid: string | undefined,
  expectedRaw: string | undefined,
): { actual: string; expected: string } | null {
  const expected = normalizePairingNumber(expectedRaw);
  if (!expected) return null;
  const actual = numberFromJid(jid) ?? "(tidak diketahui)";
  return actual === expected ? null : { actual, expected };
}

export function createSessionStore(now: () => number = Date.now) {
  let state: SessionState = "connecting";
  let qr: string | null = null;
  let pairing: { number: string; code: string; expiresAt: number } | null = null;
  let waUser: SessionSnapshot["waUser"] = null;
  let lastConnectedAt: string | null = null;
  let lastDisconnect: SessionSnapshot["lastDisconnect"] = null;
  let notice: string | null = null;
  const iso = () => new Date(now()).toISOString();

  return {
    connecting() {
      state = "connecting";
      qr = null;
    },
    setQr(value: string) {
      state = "qr";
      qr = value;
    },
    setPairing(number: string, code: string) {
      const pretty = code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
      pairing = { number, code: pretty, expiresAt: now() + PAIRING_TTL_MS };
    },
    open(user: { id: string; name?: string | null }) {
      state = "open";
      qr = null;
      pairing = null;
      notice = null;
      waUser = { id: user.id, number: numberFromJid(user.id), name: user.name ?? null };
      lastConnectedAt = iso();
    },
    closed(code: number | null, reason: string) {
      state = "closed";
      qr = null;
      lastDisconnect = { at: iso(), code, reason };
    },
    // Sesi dihapus (logout dari dashboard, dicabut dari HP, atau nomor tidak sesuai)
    loggedOut(message: string) {
      waUser = null;
      pairing = null;
      notice = message;
    },
    setNotice(message: string | null) {
      notice = message;
    },
    snapshot(): SessionSnapshot {
      const livePairing = pairing && pairing.expiresAt > now() ? pairing : null;
      return {
        state,
        qr,
        pairing: livePairing
          ? { number: livePairing.number, code: livePairing.code, expiresAt: new Date(livePairing.expiresAt).toISOString() }
          : null,
        waUser,
        lastConnectedAt,
        lastDisconnect,
        notice,
      };
    },
  };
}

export const session = createSessionStore();
