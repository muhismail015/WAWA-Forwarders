// commands/whitelistCmd.ts
import {
  addWhitelist,
  removeWhitelist,
  getAllWhitelist,
} from "../../database/whitelist.js";
import { isGroupMessage } from "../../utils/checkGroup.js";

// Whitelist disimpan sebagai nomor saja (contoh: 62812345678), sama dengan
// format yang dicek isWhitelisted() dari msg.key.participantAlt.
async function resolveTargetNumber(
  sock: any,
  msg: any,
  arg: string | undefined,
): Promise<string> {
  const mentioned =
    msg.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];

  if (mentioned) {
    let jid: string = mentioned;

    // Di grup, mention biasanya berupa LID, jadi petakan dulu ke nomor HP
    if (jid.endsWith("@lid")) {
      const pn = await sock.signalRepository?.lidMapping?.getPNForLID(jid);
      if (!pn) return "";
      jid = pn;
    }

    return (jid.split("@")[0] ?? "").split(":")[0] ?? "";
  }

  // Jika input manual nomor (contoh: 628123456), bersihkan teks
  return (arg ?? "").replace(/[^0-9]/g, "");
}

export async function whitelistCmd(sock: any, msg: any, text: string) {
  if (!isGroupMessage(msg)) return;

  const jid = msg.key.remoteJid;
  const args = text.trim().split(/\s+/);
  const command = (args[0] ?? "").toLowerCase();

  // ======================================================
  // 1. COMMAND: .wladd (Tambah Whitelist)
  // ======================================================
  if (command === ".wladd") {
    const targetNumber = await resolveTargetNumber(sock, msg, args[1]);

    if (!targetNumber) {
      return sock.sendMessage(
        jid,
        {
          text: "❌ Format salah / nomor tidak ditemukan.\nContoh: `.wladd @tag` atau `.wladd 62812345678`",
        },
        { quoted: msg },
      );
    }

    addWhitelist(targetNumber);
    const targetJid = `${targetNumber}@s.whatsapp.net`;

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
    const targetNumber = await resolveTargetNumber(sock, msg, args[1]);

    if (!targetNumber) {
      return sock.sendMessage(
        jid,
        {
          text: "❌ Format salah / nomor tidak ditemukan.\nContoh: `.wldel @tag` atau `.wldel 62812345678`",
        },
        { quoted: msg },
      );
    }

    removeWhitelist(targetNumber);
    const targetJid = `${targetNumber}@s.whatsapp.net`;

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
  // 3. COMMAND: .wllist (Lihat Semua Whitelist)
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
