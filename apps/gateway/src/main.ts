import { clearOldMessages, clearOldRawMessages } from "./database/messages.js";
import { createClient } from "./whatsapp/client.js";
import { registerEvents } from "./whatsapp/event.js";

async function start() {
  const sock = await createClient();
  registerEvents(sock);
}

start();

setInterval(
  () => {
    clearOldMessages(30);
    clearOldRawMessages(1);
    console.log("🧹 Database cleanup selesai");
  },
  24 * 60 * 60 * 1000,
);
