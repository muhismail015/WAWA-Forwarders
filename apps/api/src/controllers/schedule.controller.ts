import { EventEmitter } from "events";
import { db, authAdmin } from "../config/firebase/admin";
import { deleteFromR2 } from "../storage/r2.js";
import type { ScheduleDoc, CreateScheduleInput } from "../types/schedule";

// 💡 EventEmitter tetap didefinisikan di sini
export const scheduleEvents = new EventEmitter();
scheduleEvents.setMaxListeners(100);

const scheduleCollection = () => db.collection("schedules");

export const scheduleController = {
  // -------------------------------------------------------------
  // SSE STREAM HANDLER
  // -------------------------------------------------------------
  async handleStream({ query, headers, set }: any) {
    const authHeader = headers["authorization"];
    const token =
      (query.token as string) ||
      (authHeader?.startsWith("Bearer ")
        ? authHeader.split("Bearer ")[1]
        : null);

    if (!token) {
      set.status = 401;
      return { error: "Token tidak ditemukan" };
    }

    try {
      await authAdmin.verifyIdToken(token);
    } catch {
      set.status = 401;
      return { error: "Token tidak valid atau kedaluwarsa" };
    }

    let onScheduleUpdate: (data: any) => void;
    let pingInterval: Timer;

    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();

        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "CONNECTED" })}\n\n`),
        );

        onScheduleUpdate = (eventPayload: any) => {
          try {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(eventPayload)}\n\n`),
            );
          } catch (e) {
            // Stream ditutup
          }
        };

        scheduleEvents.on("update", onScheduleUpdate);

        pingInterval = setInterval(() => {
          try {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "PING" })}\n\n`),
            );
          } catch (e) {
            clearInterval(pingInterval);
          }
        }, 15000);
      },

      cancel() {
        if (pingInterval) clearInterval(pingInterval);
        if (onScheduleUpdate) scheduleEvents.off("update", onScheduleUpdate);
        console.log("🔌 SSE Client terputus & listener berhasil dibersihkan.");
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "X-Accel-Buffering": "no",
      },
    });
  },

  // -------------------------------------------------------------
  // CRON LOGICS
  // -------------------------------------------------------------
  async runScheduleRunner() {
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

        scheduleEvents.emit("update", {
          type: "REFRESH_SCHEDULES",
          payload: { scheduleId, status: "processing" },
        });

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
              mediaType: data.mediaType === "none" ? undefined : data.mediaType,
            }),
          });

          const result = await response.json();

          if (response.ok && result.status === "success") {
            await docSnap.ref.update({
              status: "posted",
              postedAt: Date.now(),
              updatedAt: Date.now(),
            });

            console.log(`[Cron Scheduler] Sukses terkirim ID: ${scheduleId}`);

            if (data.mediaKey) {
              await deleteFromR2(data.mediaKey).catch(() => {});
            }

            scheduleEvents.emit("update", {
              type: "REFRESH_SCHEDULES",
              payload: { scheduleId, status: "posted" },
            });
          } else {
            throw new Error(result.error || `HTTP Status ${response.status}`);
          }
        } catch (err: any) {
          console.error(
            `[Cron Scheduler] Gagal mengirim ID: ${scheduleId}`,
            err,
          );
          console.log(err);

          await docSnap.ref.update({
            status: "failed",
            errorMessage: err.message || "Gagal menghubungi service Baileys",
            retryCount: (data.retryCount || 0) + 1,
            updatedAt: Date.now(),
          });

          scheduleEvents.emit("update", {
            type: "REFRESH_SCHEDULES",
            payload: { scheduleId, status: "failed" },
          });
        }
      }
    } catch (error) {
      console.error("[Cron Scheduler] Error running cron job:", error);
    }
  },

  async runScheduleCleanup() {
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

      scheduleEvents.emit("update", { type: "REFRESH_SCHEDULES" });
    } catch (error) {
      console.error("[Cron Cleanup] Error pembersihan dokumen:", error);
    }
  },

  // -------------------------------------------------------------
  // WEBHOOK HANDLER
  // -------------------------------------------------------------
  async handleBaileysCallback({ body }: any) {
    const { scheduleId, status, errorMessage } = body;

    await db
      .collection("schedules")
      .doc(scheduleId)
      .update({
        status,
        errorMessage: errorMessage || null,
        updatedAt: Date.now(),
      });

    scheduleEvents.emit("update", {
      type: "REFRESH_SCHEDULES",
      payload: { scheduleId, status, errorMessage },
    });

    return { success: true };
  },

  // -------------------------------------------------------------
  // CRUD HANDLERS
  // -------------------------------------------------------------
  async createSchedule({ body, uid, set }: any) {
    const input = body as CreateScheduleInput;
    console.log("input:", input);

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

    scheduleEvents.emit("update", {
      type: "REFRESH_SCHEDULES",
      action: "CREATED",
      id: ref.id,
    });

    set.status = 201;
    return { id: ref.id, ...doc };
  },

  async getAllSchedules({ uid, query }: any) {
    let q: FirebaseFirestore.Query = scheduleCollection().where(
      "uid",
      "==",
      uid,
    );
    if (query.status) q = q.where("status", "==", query.status);

    const snap = await q.orderBy("scheduledAt", "desc").get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  async getScheduleById({ params, uid, set }: any) {
    const doc = await scheduleCollection().doc(params.id).get();
    if (!doc.exists || doc.data()?.uid !== uid) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }
    return { id: doc.id, ...doc.data() };
  },

  async updateSchedule({ params, uid, body, set }: any) {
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

    scheduleEvents.emit("update", {
      type: "REFRESH_SCHEDULES",
      action: "UPDATED",
      id: params.id,
    });

    return { ok: true };
  },

  async cancelSchedule({ params, uid, set }: any) {
    const ref = scheduleCollection().doc(params.id);
    const doc = await ref.get();

    if (!doc.exists || doc.data()?.uid !== uid) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }

    const data = doc.data() as ScheduleDoc;
    if (data.mediaKey) await deleteFromR2(data.mediaKey).catch(() => {});

    await ref.update({ status: "cancelled", updatedAt: Date.now() });

    scheduleEvents.emit("update", {
      type: "REFRESH_SCHEDULES",
      action: "CANCELLED",
      id: params.id,
    });

    return { ok: true };
  },

  async deleteSchedule({ params, uid, set }: any) {
    const ref = scheduleCollection().doc(params.id);
    const doc = await ref.get();

    if (!doc.exists || doc.data()?.uid !== uid) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }

    const data = doc.data() as ScheduleDoc;
    if (data.mediaKey) await deleteFromR2(data.mediaKey).catch(() => {});

    await ref.delete();

    scheduleEvents.emit("update", {
      type: "REFRESH_SCHEDULES",
      action: "DELETED",
      id: params.id,
    });

    return { ok: true };
  },
};
