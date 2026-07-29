import { Elysia, t } from "elysia";
import { cron } from "@elysiajs/cron";
import { db, authAdmin } from "../config/firebase/admin";
import { authPlugin } from "../config/firebase/auth-plugin";
import { deleteFromR2 } from "../storage/r2.js";
import type { ScheduleDoc, CreateScheduleInput } from "../types/schedule";
import { EventEmitter } from "events";

export const scheduleEvents = new EventEmitter();
const scheduleCollection = () => db.collection("schedules");

export const scheduleRoutes = new Elysia({ prefix: "/api/schedule" })
  .use(authPlugin)

  // -------------------------------------------------------------
  // CRON RUNNER (Background Process)
  // -------------------------------------------------------------
  .use(
    cron({
      name: "whatsapp-schedule-runner",
      pattern: "* * * * *",
      async run() {
        const now = Date.now();

        try {
          const snapshot = await scheduleCollection()
            .where("status", "==", "pending")
            .where("scheduledAt", "<=", now)
            .get();

          if (snapshot.empty) return;

          console.log(
            `[Cron Scheduler] Menemukan ${snapshot.size} jadwal siap kirim.`,
          );

          for (const docSnap of snapshot.docs) {
            const scheduleId = docSnap.id;

            const isClaimed = await db.runTransaction(async (transaction) => {
              const freshDoc = await transaction.get(docSnap.ref);
              if (!freshDoc.exists || freshDoc.data()?.status !== "pending") {
                return false;
              }

              transaction.update(docSnap.ref, {
                status: "processing",
                updatedAt: Date.now(),
              });
              return true;
            });

            if (!isClaimed) continue;

            const data = docSnap.data() as ScheduleDoc;

            try {
              const BAILEYS_URL = `${process.env.BAILEYS_API_URL}/api/messages/send`;

              const response = await fetch(BAILEYS_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  scheduleId,
                  channelJid: data.channelJid,
                  text: data.text,
                  mediaUrl: data.mediaUrl,
                  mediaType:
                    data.mediaType === "none" ? undefined : data.mediaType,
                }),
              });

              const result = await response.json();

              if (response.ok && result.status === "success") {
                await docSnap.ref.update({
                  status: "posted",
                  postedAt: Date.now(),
                  updatedAt: Date.now(),
                });
                console.log(
                  `[Cron Scheduler] Sukses terkirim ID: ${scheduleId}`,
                );
                if (data.mediaKey) {
                  await deleteFromR2(data.mediaKey).catch(() => {});
                }

                scheduleEvents.emit("update", { scheduleId, status: "posted" });
              } else {
                throw new Error(
                  result.error || `HTTP Status ${response.status}`,
                );
              }
            } catch (err: any) {
              console.error(
                `[Cron Scheduler] Gagal mengirim ID: ${scheduleId}`,
                err,
              );

              await docSnap.ref.update({
                status: "failed",
                errorMessage:
                  err.message || "Gagal menghubungi service Baileys",
                retryCount: (data.retryCount || 0) + 1,
                updatedAt: Date.now(),
              });

              scheduleEvents.emit("update", { scheduleId, status: "failed" });
            }
          }
        } catch (error) {
          console.error("[Cron Scheduler] Error running cron job:", error);
        }
      },
    }),
  )
  .use(
    cron({
      name: "whatsapp-schedule-cleanup",
      pattern: "0 2 * * *",
      async run() {
        const twentyFourHoursAgo = Date.now() - 24 * 60 * 60 * 1000;

        try {
          const snapshot = await scheduleCollection()
            .where("status", "==", "posted")
            .where("postedAt", "<=", twentyFourHoursAgo)
            .get();

          if (snapshot.empty) return;

          const batch = db.batch();
          snapshot.docs.forEach((doc) => batch.delete(doc.ref));
          await batch.commit();

          console.log(
            `[Cron Cleanup] Berhasil membersihkan ${snapshot.size} dokumen.`,
          );
        } catch (error) {
          console.error("[Cron Cleanup] Error pembersihan dokumen:", error);
        }
      },
    }),
  )

  // -------------------------------------------------------------
  // ENDPOINT SSE STREAM
  // -------------------------------------------------------------
  .get("/stream", async function* ({ query, headers, set }) {
    // 1. Verification Token & Headers ...
    const authHeader = headers["authorization"];
    const token =
      (query.token as string) ||
      (authHeader?.startsWith("Bearer ")
        ? authHeader.split("Bearer ")[1]
        : null);

    if (!token) {
      set.status = 401;
      return { error: "Unauthorized" };
    }

    try {
      await authAdmin.verifyIdToken(token);
    } catch {
      set.status = 401;
      return { error: "Invalid token" };
    }

    set.headers["content-type"] = "text/event-stream; charset=utf-8";
    set.headers["cache-control"] = "no-cache, no-transform";
    set.headers["connection"] = "keep-alive";
    set.headers["x-accel-buffering"] = "no";

    const queue: string[] = [];
    queue.push(JSON.stringify({ type: "CONNECTED" }));

    const onScheduleUpdate = (data: any) => {
      queue.push(JSON.stringify({ type: "REFRESH_SCHEDULES", payload: data }));
    };

    scheduleEvents.on("update", onScheduleUpdate);
    let lastPing = Date.now();

    try {
      while (true) {
        while (queue.length > 0) {
          const msg = queue.shift();
          // Gunakan format standar SSE
          yield `data: ${msg}\n\n`;
        }

        if (Date.now() - lastPing > 15000) {
          yield `data: ${JSON.stringify({ type: "PING" })}\n\n`;
          lastPing = Date.now();
        }

        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    } finally {
      scheduleEvents.off("update", onScheduleUpdate);
    }
  })

  // -------------------------------------------------------------
  // WEBHOOK CALLBACK DARI BAILEYS SERVICE
  // -------------------------------------------------------------
  .post(
    "/webhook/baileys-callback",
    async ({ body }) => {
      const { scheduleId, status, errorMessage } = body;

      await db
        .collection("schedules")
        .doc(scheduleId)
        .update({
          status,
          errorMessage: errorMessage || null,
          updatedAt: Date.now(),
        });

      scheduleEvents.emit("update", { scheduleId, status });

      return { success: true };
    },
    {
      body: t.Object({
        scheduleId: t.String(),
        status: t.String(),
        errorMessage: t.Optional(t.Nullable(t.String())),
      }),
    },
  )

  // -------------------------------------------------------------
  // ENDPOINT CRUD ROUTING
  // -------------------------------------------------------------

  // CREATE
  .post(
    "/",
    async ({ body, uid, set }) => {
      const input = body as CreateScheduleInput;

      if (!input.channelJid || !input.text || !input.scheduledAt) {
        set.status = 400;
        return { error: "channelJid, text, dan scheduledAt wajib diisi" };
      }

      const now = Date.now();
      const doc = {
        uid,
        channelJid: input.channelJid,
        text: input.text,
        mediaType: input.mediaType || "none",
        mediaUrl: input.mediaUrl || null,
        mediaKey: input.mediaKey || null,
        scheduledAt: input.scheduledAt,
        status: "pending" as const,
        errorMessage: null,
        retryCount: 0,
        postedAt: null,
        createdAt: now,
        updatedAt: now,
        createdBy: input.createdBy,
      };

      const ref = await scheduleCollection().add(doc);

      scheduleEvents.emit("update", { action: "CREATED", id: ref.id });

      set.status = 201;
      return { id: ref.id, ...doc };
    },
    {
      body: t.Object({
        channelJid: t.String(),
        text: t.String(),
        mediaType: t.Optional(
          t.Union([t.Literal("image"), t.Literal("video"), t.Literal("none")]),
        ),
        mediaUrl: t.Optional(t.Nullable(t.String())),
        mediaKey: t.Optional(t.Nullable(t.String())),
        scheduledAt: t.Number(),
        createdBy: t.String(),
      }),
    },
  )

  // LIST
  .get("/", async ({ uid, query }) => {
    let q: FirebaseFirestore.Query = scheduleCollection().where(
      "uid",
      "==",
      uid,
    );
    if (query.status) q = q.where("status", "==", query.status);

    const snap = await q.orderBy("scheduledAt", "desc").get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  })

  // DETAIL
  .get("/:id", async ({ params, uid, set }) => {
    const doc = await scheduleCollection().doc(params.id).get();
    if (!doc.exists || doc.data()?.uid !== uid) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }
    return { id: doc.id, ...doc.data() };
  })

  // EDIT
  .put("/:id", async ({ params, uid, body, set }) => {
    const ref = scheduleCollection().doc(params.id);
    const doc = await ref.get();

    if (!doc.exists || doc.data()?.uid !== uid) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }

    const current = doc.data() as ScheduleDoc;
    if (!["pending", "failed"].includes(current.status)) {
      set.status = 400;
      return { error: "Hanya schedule pending/failed yang bisa diedit" };
    }

    const updates = body as Partial<CreateScheduleInput>;

    if (
      updates.mediaKey &&
      current.mediaKey &&
      updates.mediaKey !== current.mediaKey
    ) {
      await deleteFromR2(current.mediaKey).catch(() => {});
    }

    await ref.update({
      ...updates,
      status: "pending",
      errorMessage: null,
      updatedAt: Date.now(),
    });

    scheduleEvents.emit("update", { action: "UPDATED", id: params.id });

    return { ok: true };
  })

  // CANCEL
  .post("/:id/cancel", async ({ params, uid, set }) => {
    const ref = scheduleCollection().doc(params.id);
    const doc = await ref.get();

    if (!doc.exists || doc.data()?.uid !== uid) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }

    const data = doc.data() as ScheduleDoc;
    if (data.mediaKey) await deleteFromR2(data.mediaKey).catch(() => {});

    await ref.update({ status: "cancelled", updatedAt: Date.now() });

    scheduleEvents.emit("update", { action: "CANCELLED", id: params.id });

    return { ok: true };
  })

  // DELETE
  .delete("/:id", async ({ params, uid, set }) => {
    const ref = scheduleCollection().doc(params.id);
    const doc = await ref.get();

    if (!doc.exists || doc.data()?.uid !== uid) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }

    const data = doc.data() as ScheduleDoc;
    if (data.mediaKey) await deleteFromR2(data.mediaKey).catch(() => {});

    await ref.delete();

    scheduleEvents.emit("update", { action: "DELETED", id: params.id });

    return { ok: true };
  });
