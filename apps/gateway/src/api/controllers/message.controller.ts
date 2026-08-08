import type { Request, Response } from "express";
import type { WASocketInstance } from "../index.js";

export const handleSendMessage = (sock: WASocketInstance) => {
  return async (req: Request, res: Response) => {
    const { channelJid, text, mediaUrl, mediaType } = req.body;

    if (!channelJid) {
      return res
        .status(400)
        .json({ error: "Target JID (channelJid) wajib diisi" });
    }

    console.log("[Baileys API] Target JID:", channelJid);
    console.log("[Baileys API] Media Type:", mediaType);
    console.log("[Baileys API] Media URL:", mediaUrl);
    console.log("[Baileys API] Text:", text);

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
      return res.json({ status: "success", data: result });
    } catch (error) {
      console.error("[Baileys API] Gagal mengirim pesan:", error);
      return res
        .status(500)
        .json({ error: "Gagal mengirim pesan via Baileys" });
    }
  };
};
