import { getDbInfo } from "../../database/messages.js";
import fs from "fs";
import { DB_PATH } from "../../database/sqlite.js";
import { isGroupMessage } from "../../utils/checkGroup.js";

export async function dbinfo(sock: any, msg: any, text: string) {
  if (!isGroupMessage(msg)) return;
  if (text !== ".dbinfo") return;
  const info: any = getDbInfo();

  // Ikut DATA_DIR (Docker: /data/session.db), bukan path relatif cwd
  const size = fs.statSync(DB_PATH).size;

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
