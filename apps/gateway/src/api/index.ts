import express from "express";
import type makeWASocket from "baileys";
import { CONFIG } from "../config/index.js";
import { createMessageRouter } from "./routes/message.router.js";
import { createNewsletterRouter } from "./routes/newsletter.router.js";
import { webhookEduwisata } from "./routes/webhook.router.js";
import { createSessionRouter } from "./routes/session.router.js";
import { requireGatewayToken } from "./auth.js";

// Tipe penampung instance socket agar tidak error
export type WASocketInstance = ReturnType<typeof makeWASocket>;

// Socket aktif saat ini. Diganti setiap kali reconnect, server Express tetap satu.
let currentSock: WASocketInstance | null = null;
let isConnected = false;
let serverStarted = false;
let lastConnectedAt: string | null = null;
let lastDisconnect: { at: string; reason: string } | null = null;

// Selama reconnect, socket lama sudah tertutup. Kembalikan null agar endpoint membalas 503.
export const getSock = () => (isConnected ? currentSock : null);

export function setActiveSock(sock: WASocketInstance) {
  currentSock = sock;
  isConnected = true;
  lastConnectedAt = new Date().toISOString();
}

export function markDisconnected(sock: WASocketInstance, reason: string) {
  if (sock !== currentSock) return;
  isConnected = false;
  lastDisconnect = { at: new Date().toISOString(), reason };
}

// Dipanggil sekali saat start, tidak menunggu koneksi WA "open",
// supaya selama connect/reconnect pemanggil mendapat 503 yang jelas, bukan connection refused.
export function startApiServer() {
  if (serverStarted) return;
  serverStarted = true;

  const app = express();
  app.use(express.json());

  // Log setiap request: method, path, status, durasi
  app.use((req, res, next) => {
    const startedAt = Date.now();
    res.on("finish", () => {
      const icon = res.statusCode >= 400 ? "❌" : "✅";
      console.log(
        `[Baileys API] ${icon} ${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - startedAt} ms)`,
      );
    });
    next();
  });

  // Health check endpoint
  app.get("/health", (req, res) => {
    res.json({
      status: "running",
      connected: isConnected,
      waUser: isConnected ? currentSock?.user?.id ?? null : null,
      lastConnectedAt,
      lastDisconnect,
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Semua /api/* butuh token (kecuali GATEWAY_API_TOKEN kosong). /health tetap terbuka.
  const token = process.env.GATEWAY_API_TOKEN;
  if (!token?.trim()) {
    console.warn(
      "⚠️ GATEWAY_API_TOKEN kosong: endpoint /api/* gateway TANPA autentikasi. Isi env ini di gateway dan api.",
    );
  }
  app.use("/api", requireGatewayToken(token));

  // Mount API Routers
  app.use("/api/messages", createMessageRouter(getSock));

  // Uji coba statistik channel (baca saja)
  app.use("/api/newsletters", createNewsletterRouter(getSock));

  // Eduwisata webhook route
  app.use("/api/webhook", webhookEduwisata(getSock));
  app.use("/api/session", createSessionRouter());

  const PORT = CONFIG.PORT;
  app.listen(PORT, () => {
    console.log(`[Baileys Server] Running on http://localhost:${PORT}`);
  });
}
