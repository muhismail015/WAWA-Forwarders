// Koneksi WhatsApp bot (design.md §20 / P30). Bentuk balasan GET /api/wa/session dan /api/wa/status.

export type WaState = "connecting" | "qr" | "open" | "closed";
export type WaPublicState = WaState | "unknown" | "unreachable";

export type WaSession = {
  state: WaState;
  qr: string | null;
  pairing: { number: string; code: string; expiresAt: string } | null;
  waUser: { id: string; number: string | null; name: string | null } | null;
  lastConnectedAt: string | null;
  lastDisconnect: { at: string; code: number | null; reason: string } | null;
  notice: string | null;
  expectedNumber?: string | null;
  defaultPairingNumber?: string | null;
};

export type WaStatus = { state: WaPublicState; connected: boolean };

// "6289675534789" → "+62 896-7553-4789"
export function formatWaNumber(number: string | null | undefined): string {
  if (!number) return "-";
  if (!number.startsWith("62")) return `+${number}`;
  const rest = number.slice(2);
  return `+62 ${[rest.slice(0, 3), rest.slice(3, 7), rest.slice(7)].filter(Boolean).join("-")}`;
}

export const lastDigits = (number: string | null | undefined, count = 4) => (number ?? "").slice(-count);

const DISCONNECT_TEXT: Record<number, string> = {
  401: "Perangkat dikeluarkan dari WhatsApp.",
  403: "Akses ditolak WhatsApp.",
  408: "Waktu tunggu habis.",
  411: "Sesi tidak cocok dengan versi perangkat.",
  428: "Koneksi ditutup server WhatsApp.",
  440: "Sesi yang sama dibuka di server lain. Pastikan hanya satu gateway yang jalan.",
  500: "Sesi rusak.",
  503: "Layanan WhatsApp sedang gangguan.",
  515: "WhatsApp meminta sambung ulang (normal setelah menautkan).",
};

export const describeDisconnect = (code: number | null | undefined) =>
  (code != null && DISCONNECT_TEXT[code]) || "Koneksi terputus.";

export type SidebarTone = "good" | "wait" | "bad";

// Status di kaki sidebar: penjadwal (API) dulu, lalu koneksi WhatsApp gateway
export function sidebarWaStatus(
  apiOnline: boolean | null,
  wa: WaPublicState | null,
): { label: string; tone: SidebarTone } {
  if (apiOnline === null) return { label: "Memeriksa penjadwal...", tone: "wait" };
  if (!apiOnline) return { label: "Penjadwal tidak terjangkau", tone: "bad" };
  switch (wa) {
    case "qr":
      return { label: "WhatsApp belum tertaut", tone: "bad" };
    case "closed":
      return { label: "WhatsApp terputus", tone: "bad" };
    case "connecting":
      return { label: "Menyambung ke WhatsApp...", tone: "wait" };
    case "unreachable":
      return { label: "Gateway tidak terjangkau", tone: "bad" };
    default:
      return { label: "Penjadwal aktif", tone: "good" };
  }
}
