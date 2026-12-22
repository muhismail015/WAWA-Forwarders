import { Elysia, t } from "elysia";
import { authPlugin } from "../config/firebase/auth-plugin";
import { waController } from "../controllers/wa.controller";

export const waRoutes = new Elysia({ prefix: "/api/wa" })
  .use(authPlugin)
  .get("/status", waController.getStatus)
  .get("/session", waController.getSession)
  .post("/session/pairing", waController.requestPairing, {
    body: t.Object({ number: t.Optional(t.String({ maxLength: 32 })) }),
  })
  .post("/session/restart", waController.restart)
  .post("/session/logout", waController.logout);
