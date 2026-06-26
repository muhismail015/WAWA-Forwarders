// commands/whitelistCmd.ts
import {
  addWhitelist,
  removeWhitelist,
  getAllWhitelist,
} from "../../database/whitelist.js";
import { isGroupMessage } from "../../utils/checkGroup.js";

export async function whitelistCmd(sock: any, msg: any, text: string) {
  if (!isGroupMessage(msg)) return;

  const jid = msg.key.remoteJid;
  const args = text.split(" ");
  const command = (args[0] ?? "").toLowerCase();

  // ======================================================
  // 1. COMMAND: .wladd (Tambah Whitelist)
  // ======================================================
  if (command === ".wladd") {
    let targetJid = "";

    // Cek apakah ada mention (@orang)
    if (msg.message?.extendedTextMessage?.contextInfo?.mentionedJid?.length) {
      targetJid = msg.message.extendedTextMessage.contextInfo.mentionedJid[0];
    } else if (args[1]) {
      // Jika input manual nomor (contoh: 628123456), bersihkan teks dan rakit JID-nya
      const cleanedNumber = args[1].replace(/[^0-9]/g, "");
      if (cleanedNumber) targetJid = `${cleanedNumber}@s.whatsapp.net`;
    }

    if (!targetJid) {
      return sock.sendMessage(
        jid,
        {
          text: "❌ Format salah.\nContoh: `.wladd @tag` atau `.wladd 62812345678`",
        },
        { quoted: msg },
      );
    }

    addWhitelist(targetJid);
    const targetNumber = targetJid.split("@")[0];

    return sock.sendMessage(
      jid,
      {
        text: `✅ Berhasil menambahkan @${targetNumber} ke whitelist.`,
        mentions: [targetJid],
      },
      { quoted: msg },
    );
  }

  // ======================================================
  // 2. COMMAND: .wldel (Hapus Whitelist)
  // ======================================================
  if (command === ".wldel") {
    let targetJid = "";

    if (msg.message?.extendedTextMessage?.contextInfo?.mentionedJid?.length) {
      targetJid = msg.message.extendedTextMessage.contextInfo.mentionedJid[0];
    } else if (args[1]) {
      const cleanedNumber = args[1].replace(/[^0-9]/g, "");
      if (cleanedNumber) targetJid = `${cleanedNumber}@s.whatsapp.net`;
    }

    if (!targetJid) {
      return sock.sendMessage(
        jid,
        {
          text: "❌ Format salah.\nContoh: `.wldel @tag` atau `.wldel 62812345678`",
        },
        { quoted: msg },
      );
    }

    removeWhitelist(targetJid);
    const targetNumber = targetJid.split("@")[0];

    return sock.sendMessage(
      jid,
      {
        text: `🗑️ Berhasil menghapus @${targetNumber} dari whitelist.`,
        mentions: [targetJid],
      },
      { quoted: msg },
    );
  }

  // ======================================================
  // 3. COMMAND: .wlgetall (Lihat Semua Whitelist)
  // ======================================================
  if (command === ".wllist") {
    const rows = getAllWhitelist();

    if (!rows.length) {
      return sock.sendMessage(
        jid,
        { text: "📄 Daftar whitelist masih kosong." },
        { quoted: msg },
      );
    }

    const mentions: string[] = [];
    const list = rows
      .map((row, index) => {
        const jid = `${row.number}@s.whatsapp.net`;
        mentions.push(jid);
        return `[${index + 1}] @${row.number}`;
      })
      .join("\n");

    return sock.sendMessage(
      jid,
      {
        text: `📋 *Daftar Whitelist Admin*\n\n${list}`,
        mentions: mentions,
      },
      { quoted: msg },
    );
  }
}
