import { runInQueue } from "../../queue/messageQueue.js";
import { BlockedJidError } from "../sendGuard.js";

/**
 * Tanda ⏳ di pesan admin selama balasan `.rep` diproses (unduh media + antrean kirim).
 * Nanti diganti ✅/❌ oleh reportReplyDelivery (react baru menimpa react lama). Tidak melempar error.
 */
export async function markReplyPending(
  sock: any,
  groupJid: string | undefined,
  msgKey: any,
): Promise<void> {
  try {
    await sock.sendMessage(groupJid, { react: { text: "⏳", key: msgKey } });
  } catch (err) {
    console.error("⚠️ Gagal memberi tanda ⏳ di grup:", err);
  }
}

/**
 * Tunggu hasil kirim balasan `.rep` ke pengirim asli, lalu beri tanda di grup admin:
 * ✅ kalau terkirim, ❌ + keterangan kalau gagal atau tipe pesan tidak didukung.
 * Tidak pernah melempar error (dipanggil tanpa await dari forwarder).
 */
export async function reportReplyDelivery(
  sock: any,
  groupJid: string | undefined,
  msgKey: any,
  delivery: Promise<void> | undefined,
): Promise<void> {
  let failure: string | undefined;

  if (!delivery) {
    failure = "⚠️ Tipe pesan ini tidak didukung untuk dibalas, tidak ada yang dikirim.";
  } else {
    try {
      await delivery;
    } catch (err) {
      failure =
        err instanceof BlockedJidError
          ? `⚠️ Balasan gagal dikirim: ${err.jid} belum ada di DEV_ALLOWED_JIDS (khusus non-production).`
          : "⚠️ Balasan gagal dikirim ke pengirim. Cek log gateway.";
    }
  }

  try {
    await sock.sendMessage(groupJid, {
      react: { text: failure ? "❌" : "✅", key: msgKey },
    });

    if (failure) {
      const text = failure;
      await runInQueue(async () => {
        await sock.sendMessage(groupJid, { text });
      });
    }
  } catch (err) {
    console.error("⚠️ Gagal memberi status balasan di grup:", err);
  }
}
