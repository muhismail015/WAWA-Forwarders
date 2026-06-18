import { CONFIG } from "../../config/index.js";
import { parseRep } from "../../utils/parseRep.js";
import moment from "moment";
import { saveMessage, getMessageById } from "../../database/messages.js";

export async function forwarder(sock: any, msg: any, text: string) {
  const jid = msg.key.remoteJid;
  const isGroup = jid?.endsWith("@g.us");

  const name = msg.pushName || "Unknown";
  const number = msg.key.remoteJid?.split("@")[0] || "-";
  const date = moment().format("dddd, DD/MM/YYYY");

  const ignoredCommands = [".dbinfo", ".dbgetall", ".dbclear", ".dbdel"];

  if (!isGroup && ignoredCommands.some((cmd) => text.startsWith(cmd))) {
    return;
  }

  // ======================================================
  // 1. FORWARD PRIVATE → GROUP
  // ======================================================
  if (!isGroup && !msg.key.fromMe) {
    const forwardText =
      `📩 Pesan Dari : ${name}\n` +
      `Nomor WhatsApp : ${number}\n` +
      `Hari/Tanggal : ${date}\n` +
      "--------------------------------\n\n" +
      `${text}`;

    const sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
      text: forwardText,
    });

    // SIMPAN BASED ON TEXT (STABLE UNTUK QUOTED REPLY)
    if (sent?.key?.id) {
      saveMessage({
        waMessageId: sent.key.id,
        userJid: jid!,
        name,
        number,
        originalText: text,
        groupMessage: forwardText,
        rawMsg: JSON.stringify(msg),
      });
    }
  }

  // ======================================================
  // 2. HANDLE REPLY ADMIN (.rep)
  // ======================================================

  if (!text.startsWith(".rep")) return;

  const parsed = parseRep(text);
  if (!parsed) return;

  const context = msg.message.extendedTextMessage?.contextInfo;

  if (!context?.quotedMessage) {
    console.log("❌ NO QUOTED MESSAGE");
    return;
  }

  const replyId =
    context?.stanzaId || msg.message.extendedTextMessage?.contextInfo?.stanzaId;

  if (!replyId) {
    console.log("❌ NO REPLY ID");
    return;
  }

  // QUERY DB
  const original: any = getMessageById(replyId);

  if (!original) {
    console.log("❌ NOT FOUND IN DB");
    await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
      react: {
        text: "❌",
        key: msg.key,
      },
    });
    return;
  }

  await sock.sendMessage(
    original.user_jid,
    {
      text: `${parsed.message}\n\n-${parsed.admin}`,
    },
    original.raw_msg
      ? {
          quoted: JSON.parse(original.raw_msg),
        }
      : undefined,
  );
  await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
    react: {
      text: "✅",
      key: msg.key,
    },
  });
}
