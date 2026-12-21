// Penjaga pengiriman: di luar production, gateway hanya boleh mengirim ke JID
// yang terdaftar di DEV_ALLOWED_JIDS. APP_ENV kosong/tidak dikenal = non-production (fail-closed).

export class BlockedJidError extends Error {
  constructor(public readonly jid: string) {
    super(`[sendGuard] Kirim ke ${jid} diblokir: bukan production dan tidak ada di DEV_ALLOWED_JIDS`);
    this.name = "BlockedJidError";
  }
}

export function isProduction(appEnv: string | undefined): boolean {
  return appEnv?.trim().toLowerCase() === "production";
}

// 628111:5@s.whatsapp.net -> 628111@s.whatsapp.net
export function normalizeJid(jid: string): string {
  return jid.trim().replace(/:\d+@/, "@");
}

export function parseAllowedJids(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((j) => j.trim())
      .filter(Boolean)
      .map(normalizeJid),
  );
}

export function isSendAllowed(
  jid: string,
  appEnv: string | undefined,
  allowed: Set<string>,
): boolean {
  if (isProduction(appEnv)) return true;
  return allowed.has(normalizeJid(jid));
}

// Dipasang di process.on("unhandledRejection"): kiriman yang diblokir di handler event
// (tanpa try/catch) tidak boleh mematikan proses. Error lain dilempar ulang → perilaku Node tetap.
export function handleBlockedRejection(reason: unknown): void {
  if (reason instanceof BlockedJidError) return;
  throw reason;
}

type SendMessageFn = (jid: string, ...args: any[]) => Promise<any>;

export function guardSendMessage<T extends { sendMessage: SendMessageFn }>(
  sock: T,
  appEnv: string | undefined,
  allowed: Set<string>,
): T {
  if (isProduction(appEnv)) return sock;

  const original = sock.sendMessage.bind(sock);
  sock.sendMessage = (async (jid: string, ...args: any[]) => {
    if (!isSendAllowed(jid, appEnv, allowed)) {
      const err = new BlockedJidError(jid);
      console.error(`🚫 ${err.message}`);
      throw err;
    }
    return original(jid, ...args);
  }) as T["sendMessage"];
  return sock;
}
