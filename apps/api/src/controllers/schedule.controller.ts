import { EventEmitter } from "events";
import { hostname } from "os";
import { db, authAdmin } from "../config/firebase/admin";
import { deleteFromR2 } from "../storage/r2.js";
import { gatewayHeaders } from "../config/gateway";
import { recordChannelPosts } from "./stats.controller";
import type { ScheduleDoc, CreateScheduleInput } from "../types/schedule";
import {
  canModifySchedule,
  scheduleAuthor,
  type ScheduleAuthor,
} from "../lib/permissions";
import { normalizePoll, validateScheduleContent } from "../lib/postContent";

// 💡 EventEmitter tetap didefinisikan di sini
export const scheduleEvents = new EventEmitter();
scheduleEvents.setMaxListeners(100);

// Pisahkan koleksi per environment. API lokal dan production memakai project Firebase yang sama,
// jadi tanpa ini cron keduanya berebut jadwal yang sama.
export const SCHEDULE_COLLECTION = process.env.SCHEDULE_COLLECTION || "schedules";
const scheduleCollection = () => db.collection(SCHEDULE_COLLECTION);

// Dicatat di dokumen (processedBy) supaya kelihatan instance mana yang memproses jadwal
export const INSTANCE_ID =
  process.env.INSTANCE_NAME || `${hostname()}:${process.env.PORT || 3000}`;

const BAILEYS_TIMEOUT_MS = 90_000;
const MAX_AUTO_RETRY = 3;
const RETRY_DELAY_MS = 60_000;
const STUCK_PROCESSING_MS = 10 * 60 * 1000;

// Jadwal tertahan di "processing" (misalnya API restart saat mengirim) dijadikan "failed",
// bukan "pending", karena pesannya mungkin sudah terkirim. User yang memutuskan kirim ulang.
async function recoverStuckSchedules(now: number) {
  // Filter updatedAt di kode agar tidak butuh composite index Firestore
  const snapshot = await scheduleCollection()
    .where("status", "==", "processing")
    .get();

  const stuck = snapshot.docs.filter(
    (d) => (d.data().updatedAt || 0) <= now - STUCK_PROCESSING_MS,
  );
  if (stuck.length === 0) return;

  const batch = db.batch();
  stuck.forEach((d) =>
    batch.update(d.ref, {
      status: "failed",
      errorMessage:
        "Proses kirim terhenti (tertahan di processing). Cek saluran sebelum kirim ulang.",
      updatedAt: now,
    }),
  );
  await batch.commit();

  console.log(
    `[Cron Scheduler] ${stuck.length} jadwal tertahan di processing ditandai failed.`,
  );
  scheduleEvents.emit("update", { type: "REFRESH_SCHEDULES" });
}

// Error fetch di Bun (mis. "Unable to connect...") tidak menyebut URL tujuan, jadi tambahkan konteksnya
function describeBaileysError(err: any, baileysUrl: string) {
  if (err?.name === "TimeoutError") {
    return "Baileys tidak merespons (timeout). Cek saluran sebelum kirim ulang, pesan mungkin sudah terkirim.";
  }
  if (err?.retryable !== undefined) {
    return err.message || "Gagal menghubungi service Baileys";
  }
  const code = err?.code ? ` [${err.code}]` : "";
  return `Tidak bisa terhubung ke Baileys di ${baileysUrl}${code}: ${err?.message}. Pastikan bot jalan dan BAILEYS_API_URL benar.`;
}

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
      await recoverStuckSchedules(now);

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
            processedBy: INSTANCE_ID,
            updatedAt: Date.now(),
          });
          return true;
        });

        if (!isClaimed) {
          console.log(
            `[Cron Scheduler] ⏭️ ID ${scheduleId} sudah diklaim instance lain, dilewati.`,
          );
          continue;
        }

        scheduleEvents.emit("update", {
          type: "REFRESH_SCHEDULES",
          payload: { scheduleId, status: "processing" },
        });

        const data = docSnap.data() as ScheduleDoc;
        let delivered = false;
        const BAILEYS_URL = `${process.env.BAILEYS_API_URL}/api/messages/send`;
        const startedAt = Date.now();

        console.log(
          `[Cron Scheduler] 📤 Mengirim ID ${scheduleId} → ${data.channelJid} (media: ${data.mediaType}, percobaan ke-${(data.retryCount || 0) + 1}) via ${BAILEYS_URL}`,
        );

        try {
          const response = await fetch(BAILEYS_URL, {
            method: "POST",
            headers: gatewayHeaders(),
            body: JSON.stringify({
              scheduleId,
              channelJid: data.channelJid,
              text: data.text,
              mediaUrl: data.mediaUrl,
              mediaType: data.mediaType === "none" ? undefined : data.mediaType,
              poll: data.mediaType === "poll" ? data.poll : undefined,
            }),
            signal: AbortSignal.timeout(BAILEYS_TIMEOUT_MS),
          });

          const rawBody = await response.text();
          let result: any = {};
          try {
            result = JSON.parse(rawBody);
          } catch {
            result = {
              error: `HTTP ${response.status}: ${rawBody.slice(0, 200)}`,
            };
          }

          if (response.ok && result.status === "success") {
            delivered = true;
            await docSnap.ref.update({
              status: "posted",
              postedAt: Date.now(),
              updatedAt: Date.now(),
            });

            console.log(
              `[Cron Scheduler] ✅ Sukses terkirim ID ${scheduleId} (${Date.now() - startedAt} ms, msgId: ${result.data?.key?.id ?? "-"})`,
            );

            if (data.mediaKey) {
              await deleteFromR2(data.mediaKey).catch(() => {});
            }

            await recordChannelPosts(scheduleId, data, result).catch((e) =>
              console.error(`[Cron Scheduler] ⚠️ Gagal mencatat postingan ${scheduleId} untuk statistik: ${e?.message || e}`),
            );

            scheduleEvents.emit("update", {
              type: "REFRESH_SCHEDULES",
              payload: { scheduleId, status: "posted" },
            });
          } else {
            const error: any = new Error(
              result.error || `HTTP Status ${response.status}`,
            );
            // 503 = socket WA sedang reconnect, pesan pasti belum terkirim
            error.retryable = response.status === 503;
            error.httpStatus = response.status;
            throw error;
          }
        } catch (err: any) {
          // Timeout tidak di-retry: pesan mungkin sudah terkirim, cegah dobel posting
          const isTimeout = err?.name === "TimeoutError";
          const isRetryable =
            !delivered &&
            (err?.retryable === true ||
              (!isTimeout && err?.retryable === undefined));
          const retryCount = (data.retryCount || 0) + 1;
          const willRetry = isRetryable && retryCount <= MAX_AUTO_RETRY;

          const errorMessage = describeBaileysError(
            err,
            process.env.BAILEYS_API_URL || "(BAILEYS_API_URL kosong)",
          );

          console.error(
            `[Cron Scheduler] ❌ Gagal mengirim ID ${scheduleId} (${Date.now() - startedAt} ms${err?.httpStatus ? `, HTTP ${err.httpStatus}` : ""}): ${errorMessage}`,
          );
          console.error(
            willRetry
              ? `[Cron Scheduler] 🔁 Dijadwalkan retry otomatis ${retryCount}/${MAX_AUTO_RETRY} dalam ${RETRY_DELAY_MS / 1000} detik.`
              : `[Cron Scheduler] ⛔ Tidak di-retry otomatis, status menjadi failed.`,
          );
          if (err?.retryable === undefined && !isTimeout) console.error(err);

          await docSnap.ref.update({
            status: willRetry ? "pending" : "failed",
            errorMessage: willRetry
              ? `${errorMessage} (retry otomatis ${retryCount}/${MAX_AUTO_RETRY})`
              : errorMessage,
            retryCount,
            ...(willRetry && { scheduledAt: Date.now() + RETRY_DELAY_MS }),
            updatedAt: Date.now(),
          });

          scheduleEvents.emit("update", {
            type: "REFRESH_SCHEDULES",
            payload: { scheduleId, status: willRetry ? "pending" : "failed" },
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
      // Filter postedAt di kode agar tidak butuh composite index (index Firestore dibuat per koleksi)
      const snapshot = await scheduleCollection()
        .where("status", "==", "posted")
        .get();
      const expired = snapshot.docs.filter(
        (d) => (d.data().postedAt || 0) <= twentyFourHoursAgo,
      );

      if (expired.length === 0) return;

      const batch = db.batch();
      expired.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();

      console.log(
        `[Cron Cleanup] Berhasil membersihkan ${expired.length} dokumen.`,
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

    await scheduleCollection()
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
  async createSchedule({ body, uid, email, name, picture, set }: any) {
    const input = body as CreateScheduleInput;

    if (!input.channelJid || !input.scheduledAt) {
      set.status = 400;
      return { error: "channelJid dan scheduledAt wajib diisi" };
    }
    const invalid = validateScheduleContent(input);
    if (invalid) {
      set.status = 400;
      return { error: invalid };
    }

    const now = Date.now();
    const doc = {
      uid,
      channelJid: input.channelJid,
      text: input.text || "",
      mediaType: input.mediaType || "none",
      mediaUrl: input.mediaType === "poll" ? null : input.mediaUrl || null,
      mediaKey: input.mediaType === "poll" ? null : input.mediaKey || null,
      poll: input.mediaType === "poll" && input.poll ? normalizePoll(input.poll) : null,
      scheduledAt: input.scheduledAt,
      status: "pending" as const,
      errorMessage: null,
      retryCount: 0,
      postedAt: null,
      createdAt: now,
      updatedAt: now,
      ...scheduleAuthor({ email, name, picture }),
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

  // Jadwal seluruh tim (P19): semua staf melihat semua jadwal
  async getAllSchedules({ query }: any) {
    let q: FirebaseFirestore.Query = scheduleCollection();
    if (query.status) q = q.where("status", "==", query.status);

    // Urutkan di kode, bukan orderBy, agar tidak butuh composite index untuk tiap koleksi
    const snap = await q.get();
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as ScheduleDoc)
      .sort((a, b) => b.scheduledAt - a.scheduledAt);
  },

  async getScheduleById({ params, set }: any) {
    const doc = await scheduleCollection().doc(params.id).get();
    if (!doc.exists) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }
    return { id: doc.id, ...doc.data() };
  },

  async updateSchedule({ params, uid, email, body, set }: any) {
    const ref = scheduleCollection().doc(params.id);
    const doc = await ref.get();

    if (!doc.exists) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }
    if (!canModifySchedule(doc.data() as ScheduleDoc, { uid, email })) {
      set.status = 403;
      return { error: "Hanya pembuat jadwal atau Super Admin yang bisa mengubahnya." };
    }

    const current = doc.data() as ScheduleDoc;
    if (!["pending", "failed"].includes(current.status)) {
      set.status = 400;
      return { error: "Hanya schedule pending/failed yang bisa diedit" };
    }

    // Kolom identitas pembuat tidak boleh diubah lewat edit (termasuk oleh Super Admin)
    const {
      uid: _uid,
      createdBy: _createdBy,
      createdByName: _createdByName,
      createdByPhoto: _createdByPhoto,
      ...updates
    } = body as Partial<CreateScheduleInput> & Partial<ScheduleAuthor> & { uid?: string };

    const merged = { ...current, ...updates };
    const invalid = validateScheduleContent(merged);
    if (invalid) {
      set.status = 400;
      return { error: invalid };
    }
    if (merged.mediaType === "poll") {
      updates.poll = normalizePoll(merged.poll!);
      updates.mediaUrl = null;
      updates.mediaKey = null;
    } else {
      updates.poll = null;
      if (merged.mediaType === "none") {
        updates.mediaUrl = null;
        updates.mediaKey = null;
      }
    }

    // File lama dihapus kalau diganti, atau kalau jenis postingan pindah ke teks/polling
    if (current.mediaKey && updates.mediaKey !== undefined && updates.mediaKey !== current.mediaKey) {
      await deleteFromR2(current.mediaKey).catch(() => {});
    }

    await ref.update({
      ...updates,
      status: "pending",
      errorMessage: null,
      retryCount: 0,
      updatedAt: Date.now(),
    });

    scheduleEvents.emit("update", {
      type: "REFRESH_SCHEDULES",
      action: "UPDATED",
      id: params.id,
    });

    return { ok: true };
  },

  async cancelSchedule({ params, uid, email, set }: any) {
    const ref = scheduleCollection().doc(params.id);
    const doc = await ref.get();

    if (!doc.exists) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }
    if (!canModifySchedule(doc.data() as ScheduleDoc, { uid, email })) {
      set.status = 403;
      return { error: "Hanya pembuat jadwal atau Super Admin yang bisa mengubahnya." };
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

  async deleteSchedule({ params, uid, email, set }: any) {
    const ref = scheduleCollection().doc(params.id);
    const doc = await ref.get();

    if (!doc.exists) {
      set.status = 404;
      return { error: "Schedule tidak ditemukan" };
    }
    if (!canModifySchedule(doc.data() as ScheduleDoc, { uid, email })) {
      set.status = 403;
      return { error: "Hanya pembuat jadwal atau Super Admin yang bisa mengubahnya." };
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
