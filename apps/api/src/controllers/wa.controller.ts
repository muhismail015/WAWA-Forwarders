// Koneksi WhatsApp dari dashboard (design.md dashboard §20 / P30). API hanya meneruskan ke
// gateway dengan GATEWAY_API_TOKEN; QR dan kode pairing tidak pernah ditulis ke log.
import { gatewayHeaders } from "../config/gateway";
import { isSuperAdmin } from "../lib/permissions";
import { gatewayErrorMessage, publicStatus } from "../lib/waSession";

const GATEWAY_TIMEOUT_MS = 20_000;

async function callGateway(path: string, init: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`${process.env.BAILEYS_API_URL}/api/session${path}`, {
    method: init.method ?? "GET",
    headers: gatewayHeaders(),
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
  });
  const body: unknown = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

// Gateway mati / tidak bisa dihubungi → 502 dengan pesan yang bisa ditampilkan dashboard
async function proxy(set: { status?: number | string }, path: string, init?: { method?: string; body?: unknown }) {
  try {
    const result = await callGateway(path, init);
    if (!result.ok) {
      set.status = result.status;
      return { error: gatewayErrorMessage(result.status, result.body) };
    }
    return result.body;
  } catch (err: any) {
    console.error(`[WA Session] ❌ Gateway tidak bisa dihubungi (${path || "/"}): ${err?.message || err}`);
    set.status = 502;
    return { error: "Gateway WhatsApp tidak bisa dihubungi. Pastikan service gateway jalan." };
  }
}

const forbidden = (set: { status?: number | string }) => {
  set.status = 403;
  return { error: "Hanya Super Admin yang bisa mengelola koneksi WhatsApp." };
};

export const waController = {
  // GET /api/wa/status — badge sidebar, semua user yang login
  async getStatus({ set }: any) {
    try {
      const result = await callGateway("");
      if (!result.ok) return { state: "unknown", connected: false };
      return publicStatus(result.body);
    } catch {
      set.status = 200;
      return { state: "unreachable", connected: false };
    }
  },

  // GET /api/wa/session — halaman Koneksi WhatsApp (Super Admin)
  async getSession({ email, set }: any) {
    if (!isSuperAdmin(email)) return forbidden(set);
    return proxy(set, "");
  },

  async requestPairing({ email, body, set }: any) {
    if (!isSuperAdmin(email)) return forbidden(set);
    const number = typeof body?.number === "string" ? body.number : undefined;
    console.log(`[WA Session] Kode pairing diminta oleh ${email}`);
    return proxy(set, "/pairing", { method: "POST", body: { number } });
  },

  async restart({ email, set }: any) {
    if (!isSuperAdmin(email)) return forbidden(set);
    console.log(`[WA Session] Sambung ulang diminta oleh ${email}`);
    return proxy(set, "/restart", { method: "POST", body: {} });
  },

  async logout({ email, set }: any) {
    if (!isSuperAdmin(email)) return forbidden(set);
    console.log(`[WA Session] 🚪 Logout bot diminta oleh ${email}`);
    return proxy(set, "/logout", { method: "POST", body: {} });
  },
};
