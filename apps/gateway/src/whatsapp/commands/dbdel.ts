import { deleteMessageByWaId } from "../../database/messages.js";
import { isGroupMessage } from "../../utils/checkGroup.js";

export async function dbdel(sock: any, msg: any, text: string) {
  if (!isGroupMessage(msg)) return;
  if (!text.startsWith(".dbdel")) return;

  const id = text.split(" ")[1];

  if (!id) {
    await sock.sendMessage(msg.key.remoteJid, {
      text: "Format: .dbdel <wa_message_id>",
    });

    return;
  }

  const result = deleteMessageByWaId(id);

  await sock.sendMessage(
    msg.key.remoteJid,
    {
      text: `✅ Data berhasil dihapus\n` + `Result: ${result.changes}`,
    },
    {
      quoted: msg,
    },
  );

  return;
}
