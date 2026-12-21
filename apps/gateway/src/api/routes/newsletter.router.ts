import { Router } from "express";
import type { WASocketInstance } from "../index.js";
import { isSendAllowed, parseAllowedJids } from "../../whatsapp/sendGuard.js";
import { nodeToJson, parseMessageUpdates } from "../../whatsapp/newsletterStats.js";

// UJI COBA statistik channel (baca saja, tidak mengirim apa pun).
// GET /api/newsletters/:jid/stats?count=20[&since=<unix>][&after=<server_id>][&raw=0]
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

    const count = Math.min(Math.max(Number(req.query.count) || 20, 1), 100);
    const since = req.query.since ? Number(req.query.since) : undefined;
    const after = req.query.after ? Number(req.query.after) : undefined;

    try {
      const [subscribers, result] = await Promise.all([
        sock.newsletterSubscribers(jid).catch((e: unknown) => ({ error: String(e) })),
        // since/after undefined = atribut tidak dikirim (lihat implementasi Baileys)
        sock.newsletterFetchMessages(jid, count, since as number, after as number),
      ]);

      res.json({
        jid,
        fetchedAt: new Date().toISOString(),
        subscribers,
        messages: parseMessageUpdates(result),
        ...(req.query.raw === "0" ? {} : { raw: result ? nodeToJson(result) : null }),
      });
    } catch (error) {
      console.error(`❌ [Newsletter Stats] Gagal mengambil statistik ${jid}:`, error);
      res.status(502).json({
        error: error instanceof Error ? error.message : "Gagal mengambil statistik channel",
      });
    }
  });

  return router;
};
