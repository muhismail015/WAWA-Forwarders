// Gerbang perintah titik (.wladd, .dbinfo, ...).
// Aturan: bot TIDAK PERNAH membalas perintah di luar grup admin. Klien yang kebetulan
// mengetik ".rep"/".wllist" di chat pribadi tidak boleh menerima react atau pesan error.

type QueueJob = () => Promise<void>;

export type CommandDeps = {
  adminGroupJid: string | undefined;
  isWhitelisted: (number: string) => boolean;
  commands: Record<string, Function>;
  enqueue: (job: QueueJob) => unknown;
};

export async function handleCommand(
  sock: any,
  msg: any,
  text: string,
  deps: CommandDeps,
): Promise<void> {
  // Huruf besar/kecil bebas: kata perintah dinormalkan ke huruf kecil sebelum dicari dan
  // diteruskan, argumennya (nomor, ID, nama) tetap apa adanya.
  const trimmed = text.trim();
  const firstWord = trimmed.split(/\s+/)[0] ?? "";
  const command = firstWord.toLowerCase();
  const run = deps.commands[command];

  if (!run) return;
  if (msg.key?.fromMe) return;

  const jid = msg.key?.remoteJid;

  // Di luar grup admin (chat pribadi klien, grup lain): abaikan tanpa membalas apa pun.
  if (!deps.adminGroupJid || jid !== deps.adminGroupJid) {
    console.log(`ℹ️ Perintah ${command} di luar grup admin (${jid}) diabaikan.`);
    return;
  }

  const senderNumber = (msg.key.participantAlt || "").split("@")[0];

  if (!deps.isWhitelisted(senderNumber)) {
    await sock.sendMessage(jid, { react: { text: "🚫", key: msg.key } });

    await deps.enqueue(async () => {
      await sock.sendMessage(
        jid,
        { text: "⚠️ Anda tidak masuk daftar Whitelist, akses ditolak." },
        { quoted: msg },
      );
    });

    return;
  }

  await run(sock, msg, command + trimmed.slice(firstWord.length));
}
