import type { Request, Response } from "express";
import type { WASocketInstance } from "../index.js";

const ELYSIA_API_URL = process.env.ELYSIA_API_URL;

export const handleSendMessage = (sock: WASocketInstance) => {
  return async (req: Request, res: Response) => {
    const { scheduleId, channelJid, text, mediaUrl, mediaType } = req.body;

    if (!channelJid) {
      return res
        .status(400)
        .json({ error: "Target JID (channelJid) wajib diisi" });
    }

    try {
      let payload: any = {};

      if (mediaType === "image" && mediaUrl) {
        const response = await fetch(mediaUrl);
        const buffer = Buffer.from(await response.arrayBuffer());
        payload = {
          image: buffer,
          caption: text || "",
        };
      } else if (mediaType === "video" && mediaUrl) {
        const response = await fetch(mediaUrl);
        const buffer = Buffer.from(await response.arrayBuffer());
        payload = {
          video: buffer,
          caption: text || "",
        };
      } else {
        payload = { text: text || "" };
      }

      const result = await sock.sendMessage(channelJid, payload);
      console.log("[Baileys API] Berhasil mengirim ke target:", channelJid);

      // --- TRIGGER KE ELYSIAJS (WEBHOOK SUKSES) ---
      if (scheduleId) {
        fetch(`${ELYSIA_API_URL}/api/schedule/webhook/baileys-callback`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scheduleId,
            status: "posted",
          }),
        }).catch((err) =>
          console.error("[Baileys API] Gagal kirim callback ke Elysia:", err),
        );
      }

      return res.json({ status: "success", data: result });
    } catch (error: unknown) {
      console.error("[Baileys API] Gagal mengirim pesan:", error);

      const errorMessage =
        error instanceof Error
          ? error.message
          : "Gagal mengirim pesan via Baileys";

      // --- TRIGGER KE ELYSIAJS (WEBHOOK GAGAL) ---
      if (scheduleId) {
        fetch(`${ELYSIA_API_URL}/api/schedule/webhook/baileys-callback`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scheduleId,
            status: "failed",
            errorMessage,
          }),
        }).catch((err) =>
          console.error("[Baileys API] Gagal kirim callback ke Elysia:", err),
        );
      }

      return res
        .status(500)
        .json({ error: "Gagal mengirim pesan via Baileys" });
    }
  };
};
