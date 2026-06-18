import { getDbInfo } from "../../database/messages.js";
import fs from "fs";
import { isGroupMessage } from "../../utils/checkGroup.js";

export async function dbinfo(sock: any, msg: any, text: string) {
  if (!isGroupMessage(msg)) return;
  if (text !== ".dbinfo") return;

  const info: any = getDbInfo();

  const size = fs.statSync("data/session.db").size;

  const sizeMB = (size / 1024 / 1024).toFixed(2);

  await sock.sendMessage(
    msg.key.remoteJid,
    {
      text:
        `📦 Database Info\n\n` +
        `Total Data : ${info.total}\n` +
        `Ukuran DB : ${sizeMB} MB`,
    },
    {
      quoted: msg,
    },
  );

  return;
}
