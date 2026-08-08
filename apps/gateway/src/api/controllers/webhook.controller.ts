import type { Request, Response } from "express";
import { checkAndSendEduwisata } from "../../whatsapp/automations/eduwisata.js";

let waSockInstance: any = null;

// Simpan instance Baileys dari main.ts / client.ts
export function setWaSocket(sock: any) {
  waSockInstance = sock;
}

export async function handleSheetWebhook(req: Request, res: Response) {
  // Langsung merespons 200 OK ke Google Sheets agar koneksi cepat selesai
  res.status(200).json({ status: "success", message: "Trigger received" });

  if (!waSockInstance) {
    console.error("❌ Client WhatsApp belum siap / socket belum terhubung.");
    return;
  }

  // Jalankan pengecekan secara asinkron setelah mendapat trigger
  checkAndSendEduwisata(waSockInstance);
}
