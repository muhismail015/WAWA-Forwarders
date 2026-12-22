import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { authRoutes } from "./routes/auth";
import { scheduleRoutes } from "./routes/schedule.routes.js";
import { uploadRoutes } from "./routes/upload.routes.js";
import { whitelistRoutes } from "./routes/whitelist.routes.js";
import { healthRoutes } from "./routes/health.routes.js";
import { statsRoutes } from "./routes/stats.routes.js";
import { waRoutes } from "./routes/wa.routes.js";
import { STATS_CHANNEL_JIDS, STATS_COLLECTIONS } from "./controllers/stats.controller";
import {
  INSTANCE_ID,
  SCHEDULE_COLLECTION,
} from "./controllers/schedule.controller";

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
  .use(statsRoutes)
  .use(waRoutes)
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
console.log(`[api] Instance        : ${INSTANCE_ID}`);
console.log(`[api] Koleksi jadwal  : ${SCHEDULE_COLLECTION}`);
console.log(
  `[api] Statistik       : ${STATS_COLLECTIONS.stats} / ${STATS_COLLECTIONS.posts}, saluran: ${STATS_CHANNEL_JIDS.length ? STATS_CHANNEL_JIDS.join(", ") : "(STATS_CHANNEL_JIDS kosong)"}`,
);
console.log(`[api] BAILEYS_API_URL : ${process.env.BAILEYS_API_URL || "(kosong!)"}`);

// Cek awal supaya salah alamat atau bot mati langsung kelihatan di console
fetch(`${process.env.BAILEYS_API_URL}/health`, {
  signal: AbortSignal.timeout(5000),
})
  .then((res) => res.json())
  .then((health: any) =>
    console.log(
      `[api] ✅ Baileys bisa dihubungi (connected WA: ${health.connected ?? "?"})`,
    ),
  )
  .catch((err) =>
    console.error(
      `[api] ⚠️ Baileys TIDAK bisa dihubungi di ${process.env.BAILEYS_API_URL}: ${err.message}`,
    ),
  );
