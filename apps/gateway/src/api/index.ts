import express from "express";
import type makeWASocket from "baileys";
import { CONFIG } from "../config/index.js";
import { createMessageRouter } from "./routes/message.router.js";
import { webhookEduwisata } from "./routes/webhook.router.js";

// Tipe penampung instance socket agar tidak error
export type WASocketInstance = ReturnType<typeof makeWASocket>;

export function startApiServer(sock: WASocketInstance) {
  const app = express();
  app.use(express.json());

  // Health check endpoint
  app.get("/health", (req, res) => {
    res.json({ status: "running", timestamp: new Date().toISOString() });
  });

  // Mount API Routers
  app.use("/api/messages", createMessageRouter(sock));

  // Eduwisata webhook route
  app.use("/api/webhook", webhookEduwisata(sock));

  const PORT = CONFIG.PORT;
  app.listen(PORT, () => {
    console.log(`[Baileys Server] Running on http://localhost:${PORT}`);
  });
}
