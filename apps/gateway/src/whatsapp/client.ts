import makeWASocket, { fetchLatestWaWebVersion } from "baileys";
import { useSQLiteAuthState } from "../auth.js";

export async function createClient() {
  const { state, saveCreds } = useSQLiteAuthState();

  // Versi WA Web bawaan Baileys bisa usang dan ditolak server (405 saat registrasi/QR),
  // jadi ambil versi terbaru dari web.whatsapp.com. Kalau gagal, fallback ke versi bawaan.
  const { version, isLatest, error } = await fetchLatestWaWebVersion();
  console.log(
    `📦 Versi WA Web: ${version.join(".")}${isLatest ? "" : " (fallback, gagal fetch versi terbaru)"}`,
  );
  if (error) console.error("⚠️ Gagal fetch versi WA Web:", error);

  const sock = makeWASocket({
    auth: state,
    version,
  });

  sock.ev.on("creds.update", saveCreds);

  return sock;
}
