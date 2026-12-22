import { clearAuthState } from "../auth.js";
import { session } from "./session.js";
import { getLatestSocket, restarts } from "./lifecycle.js";

// Aksi dari halaman Koneksi WhatsApp (design.md dashboard §20 / P30)

type Sock = { logout: (msg?: string) => Promise<void>; end: (err?: Error) => void };

// Keluarkan perangkat: minta WhatsApp mencabut tautan, hapus sesi lokal, lalu start ulang
// supaya QR baru muncul. Kalau socket sudah mati, logout ke server gagal: sesi lokal tetap dihapus.
export async function logoutAndReset(sock: Sock | null, message: string) {
  session.loggedOut(message);
  try {
    if (sock) await sock.logout(message);
  } catch (err) {
    console.warn("⚠️ Logout ke server WhatsApp gagal (socket sudah tertutup?):", (err as Error).message);
  }
  clearAuthState();
  restarts.schedule(1000);
}

// Sambungkan ulang socket di proses yang sama. Tetap satu instance.
export function restartSocket() {
  const sock = getLatestSocket<Sock>();
  try {
    sock?.end(new Error("Sambung ulang dari dashboard"));
  } catch {
    // socket sudah tertutup
  }
  session.connecting();
  restarts.schedule(1500);
}
