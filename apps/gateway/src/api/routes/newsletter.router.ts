import { Router } from "express";
import { S_WHATSAPP_NET } from "baileys";
import type { WASocketInstance } from "../index.js";
import { isSendAllowed, parseAllowedJids } from "../../whatsapp/sendGuard.js";
import {
  nodeToJson,
  parseMessageUpdates,
  tryWithin,
  type Attempt,
} from "../../whatsapp/newsletterStats.js";

// Batas tunggu per varian; bawaan Baileys 60 detik terlalu lama untuk uji coba
const ATTEMPT_TIMEOUT_MS = 20_000;
const THIRTY_DAYS_S = 30 * 24 * 60 * 60;

// UJI COBA statistik channel (baca saja, tidak mengirim apa pun).
// GET /api/newsletters/:jid/stats?count=20[&raw=0]
// newsletterFetchMessages bawaan Baileys 7.2.4 tidak dijawab WhatsApp di staging
// ("Timed out waiting for response"), jadi beberapa varian query dicoba bersamaan
// dan hasil tiap varian dilaporkan terpisah.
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

    const count = String(Math.min(Math.max(Number(req.query.count) || 20, 1), 100));
    const since = String(Math.floor(Date.now() / 1000) - THIRTY_DAYS_S);
    const withRaw = req.query.raw !== "0";

    // Query IQ mentah: hanya membaca, tidak lewat sendMessage
    const iq = (to: string, tag: string, attrs: Record<string, string>) =>
      sock.query({
        tag: "iq",
        attrs: { id: sock.generateMessageTag(), type: "get", xmlns: "newsletter", to },
        content: [{ tag, attrs }],
      });

    const [subscribers, metadata, updates, updatesSince, messagesByJid] = await Promise.all([
      tryWithin(sock.newsletterSubscribers(jid), ATTEMPT_TIMEOUT_MS),
      tryWithin(sock.newsletterMetadata("jid", jid), ATTEMPT_TIMEOUT_MS),
      // A. Cara Baileys newsletterFetchMessages: <message_updates count> ke JID channel
      tryWithin(iq(jid, "message_updates", { count }), ATTEMPT_TIMEOUT_MS),
      // B. Sama, ditambah since (30 hari terakhir)
      tryWithin(iq(jid, "message_updates", { count, since }), ATTEMPT_TIMEOUT_MS),
      // C. Cara Baileys lama: <messages type="jid" jid count> ke server WhatsApp
      tryWithin(iq(S_WHATSAPP_NET, "messages", { type: "jid", jid, count }), ATTEMPT_TIMEOUT_MS),
    ]);

    // Node mentah → daftar pesan + view/reaction (dan node mentah bila diminta)
    const summarize = (a: Attempt<unknown>) =>
      a.ok
        ? {
            ok: true,
            ms: a.ms,
            messages: parseMessageUpdates(a.value as Parameters<typeof parseMessageUpdates>[0]),
            ...(withRaw && a.value ? { raw: nodeToJson(a.value as Parameters<typeof nodeToJson>[0]) } : {}),
          }
        : a;

    res.json({
      jid,
      fetchedAt: new Date().toISOString(),
      subscribers,
      metadata,
      variants: {
        "A message_updates": summarize(updates),
        "B message_updates+since": summarize(updatesSince),
        "C messages type=jid": summarize(messagesByJid),
      },
    });
  });

  return router;
};
