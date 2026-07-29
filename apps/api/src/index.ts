import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { healthRoutes } from "./routes/health";
import { authRoutes } from "./routes/auth";
import { scheduleRoutes } from "./routes/schedule";
import { uploadRoutes } from "./routes/upload";
import { channelRoutes } from "./routes/channel";
import { whitelistRoutes } from "./routes/whitelist";

const app = new Elysia()
  .use(cors({ origin: "*" })) // TODO: batasi origin ke domain frontend kamu di production
  .use(healthRoutes)
  .use(authRoutes)
  .use(scheduleRoutes)
  .use(uploadRoutes)
  .use(channelRoutes)
  .use(whitelistRoutes)
  .onError(({ code, error, set }) => {
    if (code === "VALIDATION") {
      set.status = 400;
      return {
        error: error instanceof Error ? error.message : "Validation error",
      };
    }
    if (code === "NOT_FOUND") {
      set.status = 404;
      return { error: "Endpoint tidak ditemukan" };
    }
    set.status = set.status && set.status !== 200 ? set.status : 500;
    return {
      error:
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan pada server",
    };
  })
  .listen(process.env.PORT || 3000);

console.log(`[api] Elysia jalan di http://localhost:${app.server?.port}`);
