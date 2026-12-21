import makeWASocket, { fetchLatestWaWebVersion } from "baileys";
import { useSQLiteAuthState } from "../auth.js";
import { CONFIG } from "../config/index.js";
import {
  guardSendMessage,
  isProduction,
  normalizeJid,
  parseAllowedJids,
} from "./sendGuard.js";

const APP_ENV = process.env.APP_ENV;
const ALLOWED_JIDS = parseAllowedJids(process.env.DEV_ALLOWED_JIDS);

function warnUnsafeConfig() {
  console.log(`🌐 APP_ENV: ${APP_ENV || "(kosong → dianggap non-production)"}`);
  if (isProduction(APP_ENV)) return;

  if (ALLOWED_JIDS.size === 0) {
    console.warn("⚠️ DEV_ALLOWED_JIDS kosong: semua pengiriman akan diblokir");
  }
  const targets = {
    GROUP_JID: CONFIG.TARGET_GROUP_JID,
    CHANNEL_JID: CONFIG.TARGET_CHANNEL_JID,
    EDUWISATA_JID: CONFIG.TARGET_EDUWISATA_JID,
  };
  for (const [name, jid] of Object.entries(targets)) {
    if (jid && !ALLOWED_JIDS.has(normalizeJid(jid))) {
      console.warn(`⚠️ ${name} tidak ada di DEV_ALLOWED_JIDS: pengiriman ke sana akan diblokir`);
    }
  }
}

warnUnsafeConfig();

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

  // Semua pengiriman (forward, reply, react, API, eduwisata) lewat sock.sendMessage.
  guardSendMessage(sock, APP_ENV, ALLOWED_JIDS);

  sock.ev.on("creds.update", saveCreds);

  return sock;
}
