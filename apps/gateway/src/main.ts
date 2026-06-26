import { clearOldMessages, clearOldRawMessages } from "./database/messages.js";
import { createClient } from "./whatsapp/client.js";
import { registerEvents } from "./whatsapp/event.js";
import moment from "moment-timezone";
moment.locale("id");
moment.tz.setDefault("Asia/Jakarta");

async function start() {
  console.log("🚀 Memulai WhatsApp Bot...");
  const sock = await createClient();
  registerEvents(sock);
}

process.on("restart", () => {
  console.log("🔄 Melakukan restart koneksi...");
  start();
});

start();

setInterval(
  () => {
    clearOldMessages(30);
    clearOldRawMessages(1);
    console.log("🧹 Database cleanup selesai");
  },
  24 * 60 * 60 * 1000,
);
