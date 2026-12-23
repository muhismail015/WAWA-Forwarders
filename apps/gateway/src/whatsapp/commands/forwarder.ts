import { CONFIG } from "../../config/index.js";
import { isRepCommand, parseRep } from "../../utils/parseRep.js";
import moment from "moment";
import { saveMessage, getMessageById } from "../../database/messages.js";
import downloadMedia from "../../utils/downloadMediaMessage.js";
import getContextInfo from "../../utils/getContextInfo.js";
import { addToQueue, runInQueue } from "../../queue/messageQueue.js";
import { markReplyPending, reportReplyDelivery } from "./replyStatus.js";
import { isWhitelisted } from "../../database/whitelist.js";

export async function forwarder(sock: any, msg: any, text: string) {
  const jid = msg.key.remoteJid;
  const isChannel = jid?.endsWith("@newsletter");
  const isGroup = jid?.endsWith("@g.us");

  if (isChannel) return;

  const name = msg.pushName || "Unknown";
  const number = msg.key.remoteJidAlt?.split("@")[0] || "-";

  const date = moment().format("dddd, DD/MM/YYYY");

  const ignoredCommands = [".dbinfo", ".dbgetall", ".dbclear", ".dbdel"];

  const lowered = text.trim().toLowerCase();
  if (!isGroup && ignoredCommands.some((cmd) => lowered.startsWith(cmd))) {
    return;
  }

  const messageType = Object.keys(msg.message)[0];

  // ======================================================
  // 1. FORWARD PRIVATE → GROUP
  // ======================================================
  if (!isGroup && !msg.key.fromMe) {
    let sent: any;
    const forwardHeader =
      `📩 *Pesan Dari :* ${name !== "_Unknown_" ? `Kak ${name}` : "_Unknown_"}\n` +
      `📞 *No.WA :* ${number}\n` +
      `📅 *Hari/Tgl :* ${date}\n` +
      `─────────────────`;

    const handleSave = (sentMessage: any) => {
      if (sentMessage?.key?.id) {
        saveMessage({
          waMessageId: sentMessage.key.id,
          userJid: jid!,
          name,
          number,
          originalText: text,
          groupMessage: forwardHeader,
          rawMsg: JSON.stringify(msg),
        });
        // console.log(`✅ BERHASIL SIMPAN KE DB: ${sentMessage.key.id}`);
      } else {
        // console.log("⚠️ GAGAL SIMPAN: sentMessage atau ID kosong");
      }
    };

    switch (messageType) {
      case "conversation":
      case "extendedTextMessage":
        await addToQueue(async () => {
          sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            text: `${forwardHeader}\n\n${text}`,
          });
          handleSave(sent);
        });
        break;

      case "imageMessage": {
        const buffer = await downloadMedia(sock, msg);

        await addToQueue(async () => {
          sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            image: buffer,
            caption:
              `${forwardHeader}\n\n` + (msg.message.imageMessage.caption || ""),
          });
          handleSave(sent);
        });
        break;
      }

      case "videoMessage": {
        const buffer = await downloadMedia(sock, msg);

        await addToQueue(async () => {
          sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            video: buffer,
            caption:
              `${forwardHeader}\n\n` + (msg.message.videoMessage.caption || ""),
          });
          handleSave(sent);
        });
        break;
      }

      case "audioMessage": {
        const buffer = await downloadMedia(sock, msg);

        await addToQueue(async () => {
          await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            text: forwardHeader,
          });
        });
        await addToQueue(async () => {
          sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            audio: buffer,
            ptt: msg.message.audioMessage.ptt || false,
          });
          handleSave(sent);
        });
        break;
      }

      case "messageContextInfo": {
        const buffer = await downloadMedia(sock, msg);

        await addToQueue(async () => {
          sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            document: buffer,
            fileName:
              msg.message?.documentWithCaptionMessage?.message?.documentMessage
                ?.fileName,
            mimetype:
              msg.message?.documentWithCaptionMessage?.message?.documentMessage
                ?.mimetype,
            caption:
              `${forwardHeader}\n\n` +
              (msg.message?.documentWithCaptionMessage?.message?.documentMessage
                ?.caption || ""),
          });
          handleSave(sent);
        });
        break;
      }

      case "documentMessage": {
        const buffer = await downloadMedia(sock, msg);

        await addToQueue(async () => {
          sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            document: buffer,
            fileName: msg.message.documentMessage.fileName,
            mimetype: msg.message.documentMessage.mimetype,
            caption:
              `${forwardHeader}\n\n` +
              (msg.message.documentMessage.caption || ""),
          });
          handleSave(sent);
        });
        break;
      }

      case "contactMessage":
        await addToQueue(async () => {
          await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            text: forwardHeader + `\n> Mengirim kontak...,`,
          });
        });
        await addToQueue(async () => {
          sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            contacts: {
              displayName: msg.message.contactMessage.displayName,
              contacts: [
                {
                  vcard: msg.message.contactMessage.vcard,
                },
              ],
            },
          });
          handleSave(sent);
        });
        break;

      case "locationMessage":
        await addToQueue(async () => {
          sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            location: {
              degreesLatitude: msg.message.locationMessage.degreesLatitude,
              degreesLongitude: msg.message.locationMessage.degreesLongitude,
            },
          });
          handleSave(sent);
        });
        break;

      case "liveLocationMessage":
        await addToQueue(async () => {
          sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
            location: {
              degreesLatitude: msg.message.liveLocationMessage.degreesLatitude,

              degreesLongitude:
                msg.message.liveLocationMessage.degreesLongitude,
            },
          });
          handleSave(sent);
        });
        break;

      default:
        console.log("Unsupported message type:", messageType);

      // sent = await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
      //   text:
      //     `${forwardHeader}\n\n` +
      //     `⚠️ Tipe pesan tidak didukung\n` +
      //     `(${messageType})`,
      // });
    }
  }

  // ======================================================
  // 2. HANDLE REPLY ADMIN (.rep)
  // ======================================================

  const senderNumber = msg.key.participantAlt?.split("@")[0] || "-";

  if (isGroup && jid === CONFIG.TARGET_GROUP_JID) {
    if (!isWhitelisted(senderNumber)) {
      // Jika yang mengirim pesan di grup itu BUKAN nomor whitelist, langsung abaikan atau beri peringatan
      // console.log(`🚫 Akses ditolak untuk non-whitelist: ${senderNumber}`);

      if (isRepCommand(text)) {
        await sock.sendMessage(jid, { react: { text: "🚫", key: msg.key } });
        await addToQueue(async () => {
          await sock.sendMessage(
            jid,
            {
              text: "⚠️ Anda tidak masuk daftar Whitelist, akses ditolak.",
            },
            { quoted: msg },
          );
        });
      }
      return;
    }
  }

  // ======================================================
  // 3. LOGIKA PROSES REPLY (Hanya dijalankan oleh nomor Whitelist)
  // ======================================================
  const adminMessageType = Object.keys(msg.message ?? {})[0] ?? "";

  let parsed = {
    message: "",
    admin: "admin",
  };

  const context = getContextInfo(msg);
  if (!context?.quotedMessage) {
    // console.log("❌ NO QUOTED MESSAGE");
    return;
  }

  // Jalankan parseRep hanya untuk tipe pesan teks standar
  if (
    ![
      "contactMessage",
      "contactsArrayMessage",
      "locationMessage",
      "liveLocationMessage",
      "audioMessage",
    ].includes(adminMessageType)
  ) {
    const result = parseRep(text);
    if (!result) return; // Jika teks biasa tapi bukan format .rep, abaikan
    parsed = result;
  }

  const replyId = context?.stanzaId;

  if (!replyId) {
    // console.log("❌ NO REPLY ID");
    return;
  }

  // QUERY DB
  const original: any = getMessageById(replyId);
  const quotedOption = original?.raw_msg
    ? {
        quoted: JSON.parse(original?.raw_msg),
      }
    : undefined;

  if (!original) {
    const isCommand =
      isRepCommand(text) || isRepCommand(msg.message?.[adminMessageType]?.caption);

    if (isCommand) {
      await sock.sendMessage(CONFIG.TARGET_GROUP_JID, {
        react: { text: "❌", key: msg.key },
      });

      // await addToQueue(async () => {
      await sock.sendMessage(
        CONFIG.TARGET_GROUP_JID,
        {
          text: "⚠️ History pesan tidak ada/dihapus, tidak dapat membalas pesan ini.",
        },
        { quoted: msg },
      );
      // });
    }
    return;
  }

  // ⏳ dulu (unduh media + antrean anti-spam bisa beberapa detik), lalu diganti ✅/❌.
  await markReplyPending(sock, CONFIG.TARGET_GROUP_JID, msg.key);

  let delivery: Promise<void> | undefined;

  try {
    switch (adminMessageType) {
      case "extendedTextMessage":
      case "conversation":
        delivery = runInQueue(async () => {
          await sock.sendMessage(
            original.user_jid,
            {
              text: `${parsed.message}\n\n-${parsed.admin}`,
              linkPreview: true,
            },
            quotedOption,
          );
        });
        break;
  
      case "imageMessage": {
        const buffer = await downloadMedia(sock, msg);
  
        delivery = runInQueue(async () => {
          await sock.sendMessage(
            original.user_jid,
            {
              image: buffer,
              caption: `${parsed.message}\n\n-${parsed.admin}`,
            },
            quotedOption,
          );
        });
        break;
      }
  
      case "videoMessage": {
        const buffer = await downloadMedia(sock, msg);
  
        delivery = runInQueue(async () => {
          await sock.sendMessage(
            original.user_jid,
            {
              video: buffer,
              caption: `${parsed.message}\n\n-${parsed.admin}`,
            },
            quotedOption,
          );
        });
        break;
      }
  
      case "audioMessage": {
        const buffer = await downloadMedia(sock, msg);
  
        delivery = runInQueue(async () => {
          await sock.sendMessage(
            original.user_jid,
            {
              audio: buffer,
              ptt: msg.message.audioMessage.ptt,
            },
            quotedOption,
          );
        });
        break;
      }
  
      case "messageContextInfo": {
        const buffer = await downloadMedia(sock, msg);
  
        delivery = runInQueue(async () => {
          await sock.sendMessage(original.user_jid, {
            document: buffer,
            fileName:
              msg.message?.documentWithCaptionMessage?.message?.documentMessage
                ?.fileName,
            mimetype:
              msg.message?.documentWithCaptionMessage?.message?.documentMessage
                ?.mimetype,
            caption: `${parsed.message}\n\n-${parsed.admin}`,
          });
        });
  
        break;
      }
  
      case "documentMessage": {
        const buffer = await downloadMedia(sock, msg);
  
        delivery = runInQueue(async () => {
          await sock.sendMessage(
            original.user_jid,
            {
              document: buffer,
              fileName: msg.message.documentMessage.fileName,
              mimetype: msg.message.documentMessage.mimetype,
              caption: `${parsed.message}\n\n-${parsed.admin}`,
            },
            quotedOption,
          );
        });
        break;
      }
  
      case "locationMessage":
        delivery = runInQueue(async () => {
          await sock.sendMessage(
            original.user_jid,
            {
              location: {
                degreesLatitude: msg.message.locationMessage.degreesLatitude,
  
                degreesLongitude: msg.message.locationMessage.degreesLongitude,
              },
            },
            quotedOption,
          );
        });
        break;
  
      case "contactsArrayMessage":
        delivery = runInQueue(async () => {
          await sock.sendMessage(
            original.user_jid,
            {
              contacts: {
                displayName: msg.message.contactsArrayMessage.displayName,
  
                contacts: msg.message.contactsArrayMessage.contacts.map(
                  (d: any) => ({
                    vcard: d.vcard,
                  }),
                ),
              },
            },
            quotedOption,
          );
        });
        break;
  
      case "contactMessage":
        delivery = runInQueue(async () => {
          await sock.sendMessage(
            original.user_jid,
            {
              contacts: {
                displayName: msg.message.contactMessage.displayName,
  
                contacts: [
                  {
                    vcard: msg.message.contactMessage.vcard,
                  },
                ],
              },
            },
            quotedOption,
          );
        });
        break;
    }
  } catch (err) {
    // Mis. unduh media gagal: jangan biarkan ⏳ menggantung, laporkan ❌.
    console.error("❌ Gagal menyiapkan balasan .rep:", err);
    delivery = Promise.reject(err);
  }

  // ✅ hanya setelah balasan benar-benar terkirim, ❌ kalau gagal. Tidak di-await
  // supaya handler pesan tidak tertahan jeda antrean.
  void reportReplyDelivery(sock, CONFIG.TARGET_GROUP_JID, msg.key, delivery);
}
