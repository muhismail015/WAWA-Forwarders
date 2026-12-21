import { Elysia, t } from "elysia";
import { cron } from "@elysiajs/cron";
import { authPlugin } from "../config/firebase/auth-plugin";
import { scheduleController } from "../controllers/schedule.controller";

const mediaTypeSchema = t.Union([
  t.Literal("image"),
  t.Literal("video"),
  t.Literal("audio"),
  t.Literal("poll"),
  t.Literal("link"),
  t.Literal("none"),
]);

const pollSchema = t.Nullable(
  t.Object({
    question: t.String({ maxLength: 255 }),
    options: t.Array(t.String({ maxLength: 100 }), { minItems: 2, maxItems: 12 }),
    multiple: t.Boolean(),
  }),
);

export const scheduleRoutes = new Elysia({ prefix: "/api/schedule" })

  // 1. SSE Stream Endpoint
  .get("/stream", scheduleController.handleStream)

  // 2. Auth Middleware untuk endpoint di bawahnya
  .use(authPlugin)

  // 3. Cron Jobs
  .use(
    cron({
      name: "whatsapp-schedule-runner",
      pattern: "* * * * *",
      run: scheduleController.runScheduleRunner,
    }),
  )
  .use(
    cron({
      name: "whatsapp-schedule-cleanup",
      pattern: "0 2 * * *",
      run: scheduleController.runScheduleCleanup,
    }),
  )

  // 4. Webhook Callback
  .post("/webhook/baileys-callback", scheduleController.handleBaileysCallback, {
    body: t.Object({
      scheduleId: t.String(),
      status: t.String(),
      errorMessage: t.Optional(t.Nullable(t.String())),
    }),
  })

  // 5. CRUD Endpoints
  .post("/", scheduleController.createSchedule, {
    body: t.Object({
      channelJid: t.String(),
      // Boleh kosong untuk polling dan media tanpa keterangan; dicek di validateScheduleContent
      text: t.String(),
      mediaType: t.Optional(mediaTypeSchema),
      poll: t.Optional(pollSchema),
      mediaUrl: t.Optional(t.Nullable(t.String())),
      mediaKey: t.Optional(t.Nullable(t.String())),
      scheduledAt: t.Number(),
      // Diabaikan: pembuat diambil dari ID token (P19). Opsional demi dashboard lama.
      createdBy: t.Optional(t.String()),
    }),
  })
  .get("/", scheduleController.getAllSchedules)
  .get("/:id", scheduleController.getScheduleById)
  .put("/:id", scheduleController.updateSchedule)
  .post("/:id/cancel", scheduleController.cancelSchedule)
  .delete("/:id", scheduleController.deleteSchedule);
