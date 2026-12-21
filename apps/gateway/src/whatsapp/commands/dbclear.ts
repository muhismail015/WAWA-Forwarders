import { clearAllMessages, clearOldMessages } from "../../database/messages.js";
import { isGroupMessage } from "../../utils/checkGroup.js";

export async function dbclear(sock: any, msg: any, text: string) {
  if (!isGroupMessage(msg)) return;
  const args = text.trim().split(/\s+/);
  if (args[0] !== ".dbclear") return;

  // .dbclear
  if (args.length === 1) {
    clearAllMessages();

    await sock.sendMessage(
      msg.key.remoteJid,
      {
        text: "✅ Semua data berhasil dihapus",
      },
      {
        quoted: msg,
      },
    );

    return;
  }

  // .dbclear 30
  const days = Number(args[1]);

  if (!isNaN(days)) {
    const result = clearOldMessages(days);

    await sock.sendMessage(
      msg.key.remoteJid,
      {
        text: `✅ ${result.changes} data lebih dari ${days} hari dihapus`,
      },
      {
        quoted: msg,
      },
    );

    return;
  }
}
