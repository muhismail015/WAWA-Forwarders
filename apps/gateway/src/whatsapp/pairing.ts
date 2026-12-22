import { session } from "./session.js";

// Login WhatsApp dengan kode pairing (tanpa scan QR), cocok untuk server/Dokploy.
// Aktif kalau env WA_PAIRING_NUMBER diisi dan sesi belum terdaftar.

// "089675534789" / "+62 896-7553-4789" -> "6289675534789"
export function normalizePairingNumber(raw: string | undefined): string | null {
  let digits = (raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  return digits.length >= 10 ? digits : null;
}

const requested = new WeakSet<object>();

// Dipanggil dari connection.update saat event `qr` muncul (socket sudah siap meminta kode).
export async function maybeRequestPairingCode(sock: any): Promise<boolean> {
  const number = normalizePairingNumber(process.env.WA_PAIRING_NUMBER);
  if (!number || sock.authState?.creds?.registered || requested.has(sock)) {
    return false;
  }
  requested.add(sock);

  try {
    const code: string = await sock.requestPairingCode(number);
    session.setPairing(number, code);
    const pretty = code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
    console.log("==================================================");
    console.log(`🔑 KODE PAIRING untuk ${number}: ${pretty}`);
    console.log("   HP → WhatsApp → Perangkat tertaut → Tautkan perangkat");
    console.log("   → 'Tautkan dengan nomor telepon saja' → masukkan kode di atas.");
    console.log("   Kode kedaluwarsa dalam beberapa menit; restart app untuk kode baru.");
    console.log("==================================================");
  } catch (err) {
    console.error("❌ Gagal meminta kode pairing:", err);
  }
  return true;
}
