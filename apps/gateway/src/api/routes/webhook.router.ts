import { Router } from "express";
import type { WASocketInstance } from "../index.js";
import { handleSheetWebhook } from "../controllers/webhook.controller.js";

export const webhookEduwisata = (
  getSock: () => WASocketInstance | null,
): Router => {
  const router = Router();

  // webhook
  router.post("/sheets", handleSheetWebhook(getSock));

  return router;
};
