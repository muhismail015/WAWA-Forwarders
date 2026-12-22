import { clearOldMessages, clearOldRawMessages } from "./database/messages.js";
import { createClient } from "./whatsapp/client.js";
import { registerEvents } from "./whatsapp/event.js";
import { startApiServer } from "./api/index.js";
import { handleBlockedRejection } from "./whatsapp/sendGuard.js";
import { registerSocket } from "./whatsapp/lifecycle.js";
import { session } from "./whatsapp/session.js";
import moment from "moment-timezone";
moment.locale("id");
moment.tz.setDefault("Asia/Jakarta");

async function start() {
  console.log("🚀 Memulai WhatsApp Bot...");
  session.connecting();
  const sock = await createClient();
  registerSocket(sock);
  registerEvents(sock);
}

process.on("unhandledRejection", handleBlockedRejection);

process.on("restart", () => {
  console.log("🔄 Melakukan restart koneksi...");
  start();
});

startApiServer();
start();

setInterval(
  () => {
    clearOldMessages(30);
    clearOldRawMessages(1);
    console.log("🧹 Database cleanup selesai");
  },
  24 * 60 * 60 * 1000,
);
