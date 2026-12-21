import { Router } from "express";
import type { WASocketInstance } from "../index.js";
import { handleSendMessage } from "../controllers/message.controller.js";

export const createMessageRouter = (
  getSock: () => WASocketInstance | null,
): Router => {
  const router = Router();

  // Endpoint: POST /api/messages/send
  router.post("/send", handleSendMessage(getSock));

  return router;
};
