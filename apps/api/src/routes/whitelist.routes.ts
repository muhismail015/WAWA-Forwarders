import { Elysia, t } from "elysia";
import { whitelistController } from "../controllers/whitelist.controller";

export const whitelistRoutes = new Elysia({ prefix: "/api/whitelist" })
  // 1. Check Whitelist Status (Public Endpoint dengan Bearer Check Internal)
  .get("/check", whitelistController.checkWhitelist)

  // 2. Get All Whitelist
  .get("/", whitelistController.getAllWhitelist)

  // 3. Add Email to Whitelist
  .post("/", whitelistController.addWhitelist, {
    body: t.Object({
      email: t.String(),
      addedBy: t.String(),
    }),
  })

  // 4. Delete Whitelist Item
  .delete("/:id", whitelistController.deleteWhitelist);
