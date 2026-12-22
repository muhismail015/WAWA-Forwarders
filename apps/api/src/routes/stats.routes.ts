import { Elysia } from "elysia";
import { cron } from "@elysiajs/cron";
import { authPlugin } from "../config/firebase/auth-plugin";
import { runStatsSnapshot, statsController } from "../controllers/stats.controller";

export const statsRoutes = new Elysia({ prefix: "/api/stats" })
  .use(
    cron({
      name: "channel-stats-snapshot",
      pattern: "0 3 * * *",
      timezone: "Asia/Jakarta",
      run: runStatsSnapshot,
    }),
  )
  .use(authPlugin)
  .get("/:jid", statsController.getChannelStats)
  .post("/:jid/snapshot", statsController.refreshChannelStats);
