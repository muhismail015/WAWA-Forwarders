import type { Request, Response } from "express";
import type { WASocketInstance } from "../index.js";
import { checkAndSendEduwisata } from "../../whatsapp/automations/eduwisata.js";

export const handleSheetWebhook = (getSock: () => WASocketInstance | null) => {
  return async (req: Request, res: Response) => {
    // Langsung merespons 200 OK ke Google Sheets agar koneksi cepat selesai
    res.status(200).json({ status: "success", message: "Trigger received" });

    const sock = getSock();
    if (!sock) {
      console.error("❌ Client WhatsApp belum siap / socket belum terhubung.");
      return;
    }

    // Jalankan pengecekan secara asinkron setelah mendapat trigger
    checkAndSendEduwisata(sock);
  };
};
