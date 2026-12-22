// Koneksi WhatsApp dari dashboard (design.md dashboard §20 / P30)

const STATES = ["connecting", "qr", "open", "closed"] as const;
export type WaState = (typeof STATES)[number] | "unknown";

// Untuk badge sidebar semua user: hanya keadaan, tanpa QR, kode pairing, atau nomor bot
export function publicStatus(snapshot: unknown): { state: WaState; connected: boolean } {
  const raw = (snapshot as { state?: unknown } | null)?.state;
  const state: WaState = (STATES as readonly unknown[]).includes(raw) ? (raw as WaState) : "unknown";
  return { state, connected: state === "open" };
}

export function gatewayErrorMessage(status: number, body: unknown): string {
  const error = (body as { error?: unknown } | null)?.error;
  return typeof error === "string" && error.trim() ? error : `Gateway membalas HTTP ${status}.`;
}
