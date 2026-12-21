import { Router } from "express";
import { S_WHATSAPP_NET } from "baileys";
import type { WASocketInstance } from "../index.js";
import { isSendAllowed, parseAllowedJids } from "../../whatsapp/sendGuard.js";
import { parseMessageUpdates, parseSubscribers, tryWithin } from "../../whatsapp/newsletterStats.js";
import { decodePlaintext } from "../../whatsapp/messagePreview.js";

// Bawaan Baileys menunggu 60 detik; query yang berhasil di staging dijawab sekitar 200 ms
const QUERY_TIMEOUT_MS = 20_000;

// Statistik channel, hanya membaca (design.md dashboard §13 / P23). Dipanggil cron harian API.
// GET /api/newsletters/:jid/stats?count=100
// → { jid, fetchedAt, subscribers, messages: [{ serverId, messageId, timestamp, type, views, reactions, kind, text }] }
// kind/text dari <plaintext> (design.md §14 / P24 B); null bila WhatsApp tidak menyertakannya.
// Di luar production hanya untuk JID di DEV_ALLOWED_JIDS, sama dengan aturan kirim.
export const createNewsletterRouter = (
  getSock: () => WASocketInstance | null,
): Router => {
  const router = Router();

  router.get("/:jid/stats", async (req, res) => {
    const jid = req.params.jid;
    if (!jid.endsWith("@newsletter")) {
      res.status(400).json({ error: "JID harus berakhiran @newsletter." });
      return;
    }
    const allowed = parseAllowedJids(process.env.DEV_ALLOWED_JIDS);
    if (!isSendAllowed(jid, process.env.APP_ENV, allowed)) {
      res.status(403).json({ error: `${jid} tidak ada di DEV_ALLOWED_JIDS (non-production).` });
      return;
    }

    const sock = getSock();
    if (!sock) {
      res.status(503).json({ error: "WhatsApp belum terhubung." });
      return;
    }

    const count = String(Math.min(Math.max(Number(req.query.count) || 100, 1), 100));

    const [metadata, messages] = await Promise.all([
      tryWithin(sock.newsletterMetadata("jid", jid), QUERY_TIMEOUT_MS),
      // Query IQ mentah ke server WhatsApp: hanya membaca, tidak lewat sendMessage
      tryWithin(
        sock.query({
          tag: "iq",
          attrs: { id: sock.generateMessageTag(), type: "get", xmlns: "newsletter", to: S_WHATSAPP_NET },
          content: [{ tag: "messages", attrs: { type: "jid", jid, count } }],
        }),
        QUERY_TIMEOUT_MS,
      ),
    ]);

    if (!messages.ok) {
      console.error(`[Baileys API] ❌ Statistik ${jid} gagal: ${messages.error}`);
      res.status(502).json({ error: `Gagal mengambil statistik pesan: ${messages.error}` });
      return;
    }
    if (!metadata.ok) {
      console.warn(`[Baileys API] ⚠️ Metadata ${jid} gagal, pengikut kosong: ${metadata.error}`);
    }

    res.json({
      jid,
      fetchedAt: new Date().toISOString(),
      subscribers: metadata.ok ? parseSubscribers(metadata.value) : null,
      messages: parseMessageUpdates(messages.value as Parameters<typeof parseMessageUpdates>[0], decodePlaintext),
    });
  });

  return router;
};
