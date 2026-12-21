import { Elysia, t } from "elysia";
import {
  authPlugin,
  SUPER_ADMIN_EMAIL,
} from "../config/firebase/auth-plugin";
import { whitelistController } from "../controllers/whitelist.controller";

export const whitelistRoutes = new Elysia({ prefix: "/api/whitelist" })
  // 1. Check Whitelist Status (Public Endpoint dengan Bearer Check Internal)
  .get("/check", whitelistController.checkWhitelist)

  // 2. Endpoint di bawah ini wajib login sebagai Super Admin
  .use(authPlugin)
  .onBeforeHandle(({ email, set }) => {
    if (email !== SUPER_ADMIN_EMAIL) {
      set.status = 403;
      return { error: "Hanya Super Admin yang bisa mengelola whitelist" };
    }
  })

  // 3. Get All Whitelist
  .get("/", whitelistController.getAllWhitelist)

  // 4. Add Email to Whitelist
  .post("/", whitelistController.addWhitelist, {
    body: t.Object({
      email: t.String(),
      addedBy: t.String(),
    }),
  })

  // 5. Delete Whitelist Item
  .delete("/:id", whitelistController.deleteWhitelist);
