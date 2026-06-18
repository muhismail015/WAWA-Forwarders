import { getAllMessages } from "../../database/messages.js";
import { isGroupMessage } from "../../utils/checkGroup.js";

export async function dbgetall(sock: any, msg: any, text: string) {
  if (!isGroupMessage(msg)) return;
  if (text !== ".dbgetall") return;

  const rows: any[] = getAllMessages();

  if (!rows.length) {
    await sock.sendMessage(
      msg.key.remoteJid,
      {
        text: "Database kosong",
      },
      {
        quoted: msg,
      },
    );

    return;
  }

  const list = rows
    .map((row, index) => `[${index + 1}] ${row.wa_message_id} (${row.name})`)
    .join("\n");

  await sock.sendMessage(
    msg.key.remoteJid,
    {
      text: `📋 Daftar Pesan\n\n${list}`,
    },
    {
      quoted: msg,
    },
  );
}
