import { DisconnectReason } from "baileys";
import { commands } from "./commands/index.js";

export function registerEvents(sock: any) {
  sock.ev.on("messages.upsert", async ({ messages }: { messages: any[] }) => {
    const msg = messages[0];

    if (!msg?.message) return;

    // console.log("📩 MESSAGE INCOMING:", JSON.stringify(msg, null, 2));

    const text =
      msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      msg.message.imageMessage?.caption ||
      msg.message.videoMessage?.caption ||
      msg.message?.documentWithCaptionMessage?.message?.documentMessage
        ?.caption ||
      msg.message.documentMessage?.caption ||
      "";

    for (const command of commands) {
      await command(sock, msg, text);
    }
  });

  sock.ev.on(
    "connection.update",
    (update: { connection: any; lastDisconnect: any }) => {
      const { connection, lastDisconnect } = update;

      if (connection === "open") {
        console.log("CONNECTED");
      }

      if (connection === "close") {
        const shouldReconnect =
          (lastDisconnect?.error as any)?.output?.statusCode !==
          DisconnectReason.loggedOut;

        if (shouldReconnect) {
          setTimeout(() => {
            process.emit("restart"); // optional pattern (atau panggil factory ulang)
          }, 5000);
        }
      }
    },
  );

  sock.ev.on("call", async (calls: any) => {
    for (const call of calls) {
      if (call.status === "offer") {
        await sock.rejectCall(call.id, call.from);

        console.log(`📞 Menolak panggilan dari ${call.from}`);
      }
    }
  });
}
