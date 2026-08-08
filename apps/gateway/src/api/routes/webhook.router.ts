import { Router } from "express";
import type { WASocketInstance } from "../index.js";
import { handleSheetWebhook } from "../controllers/webhook.controller.js";

export const webhookEduwisata = (sock: WASocketInstance): Router => {
  const router = Router();

  // webhook
  router.post("/sheets", handleSheetWebhook);

  return router;
};
