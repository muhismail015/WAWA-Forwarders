import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { authRoutes } from "./routes/auth";
import { scheduleRoutes } from "./routes/schedule.routes.js";
import { uploadRoutes } from "./routes/upload.routes.js";
import { whitelistRoutes } from "./routes/whitelist.routes.js";
import { healthRoutes } from "./routes/health.routes.js";

const app = new Elysia()
  .use(
    cors({
      origin: process.env.FRONTEND_URL
        ? JSON.parse(process.env.FRONTEND_URL)
        : undefined,
    }),
  ) // TODO: batasi origin ke domain frontend kamu di production
  .get("/", () => "Hi")
  .use(authRoutes)
  .use(scheduleRoutes)
  .use(uploadRoutes)
  .use(healthRoutes)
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
