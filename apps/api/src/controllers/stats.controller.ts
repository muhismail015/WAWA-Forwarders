// Statistik saluran (design.md dashboard §13 / P23): catat postingan terkirim, ambil snapshot
// harian dari gateway, dan sajikan deret harian untuk Ringkasan.
import { db } from "../config/firebase/admin";
import { gatewayHeaders } from "../config/gateway";
import {
  buildChannelSeries,
  jakartaDate,
  messageIdsFromResult,
  parseStatsJids,
  statsCollections,
  summarizePost,
  type ChannelPost,
  type ChannelSnapshot,
} from "../lib/channelStats";
import { isSuperAdmin } from "../lib/permissions";
import type { ScheduleDoc } from "../types/schedule";

const DAY_MS = 24 * 60 * 60 * 1000;
const GATEWAY_TIMEOUT_MS = 30_000;

export const STATS_COLLECTIONS = statsCollections(process.env.APP_ENV);
export const STATS_CHANNEL_JIDS = parseStatsJids(process.env.STATS_CHANNEL_JIDS);

const postsCollection = () => db.collection(STATS_COLLECTIONS.posts);
const statsCollection = () => db.collection(STATS_COLLECTIONS.stats);
const snapshotId = (jid: string, date: string) => `${jid}_${date}`;

// Dipanggil cron kirim setelah jadwal berhasil. Gagal mencatat tidak boleh membatalkan status terkirim.
export async function recordChannelPosts(scheduleId: string, data: ScheduleDoc, result: unknown) {
  const ids = messageIdsFromResult(result);
  if (!ids.length) return;
  const base = {
    channelJid: data.channelJid,
    scheduleId,
    mediaType: data.mediaType,
    summary: summarizePost(data),
    createdByName: data.createdByName ?? data.createdBy ?? null,
    postedAt: Date.now(),
  };
  const batch = db.batch();
  for (const messageId of ids) {
    batch.set(postsCollection().doc(messageId), { messageId, ...base } satisfies ChannelPost);
  }
  await batch.commit();
}

async function takeSnapshot(jid: string): Promise<ChannelSnapshot> {
  const url = `${process.env.BAILEYS_API_URL}/api/newsletters/${encodeURIComponent(jid)}/stats?count=100`;
  const res = await fetch(url, { headers: gatewayHeaders(), signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS) });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);

  const fetchedAt = Date.now();
  const snapshot: ChannelSnapshot = {
    channelJid: jid,
    date: jakartaDate(fetchedAt),
    subscribers: typeof body.subscribers === "number" ? body.subscribers : null,
    fetchedAt,
    messages: Array.isArray(body.messages) ? body.messages : [],
  };
  // Satu dokumen per hari: ambil ulang di hari yang sama menimpa snapshot hari itu
  await statsCollection().doc(snapshotId(jid, snapshot.date)).set(snapshot);
  return snapshot;
}

// Cron 03.00 WIB. Gagal = dicatat di log, dicoba lagi besok (tanpa retry beruntun).
export async function runStatsSnapshot() {
  if (!STATS_CHANNEL_JIDS.length) {
    console.log("[Stats] STATS_CHANNEL_JIDS kosong, snapshot dilewati.");
    return;
  }
  for (const jid of STATS_CHANNEL_JIDS) {
    try {
      const s = await takeSnapshot(jid);
      console.log(`[Stats] 📊 Snapshot ${jid} ${s.date}: ${s.subscribers ?? "?"} pengikut, ${s.messages.length} pesan`);
    } catch (error: any) {
      console.error(`[Stats] ❌ Snapshot ${jid} gagal: ${error?.message || error}`);
    }
  }
}

async function loadSeries(jid: string, days: number) {
  const now = Date.now();
  const dates = Array.from({ length: days }, (_, i) => jakartaDate(now - (days - 1 - i) * DAY_MS));
  // Ambil per ID dokumen supaya tidak butuh composite index Firestore
  const snaps = await db.getAll(...dates.map((d) => statsCollection().doc(snapshotId(jid, d))));
  const snapshots = snaps.filter((s) => s.exists).map((s) => s.data() as ChannelSnapshot);

  const ids = [
    ...new Set(snapshots.flatMap((s) => s.messages.map((m) => m.messageId).filter((id): id is string => !!id))),
  ];
  const postSnaps = ids.length ? await db.getAll(...ids.map((id) => postsCollection().doc(id))) : [];
  const posts = postSnaps.filter((p) => p.exists).map((p) => p.data() as ChannelPost);

  return buildChannelSeries(snapshots, posts, { now, days });
}

const clampDays = (value: unknown) => Math.min(Math.max(Number(value) || 30, 7), 90);

export const statsController = {
  // GET /api/stats/:jid?days=30
  async getChannelStats({ params, query, set }: any) {
    const jid = decodeURIComponent(params.jid);
    if (!jid.endsWith("@newsletter")) {
      set.status = 400;
      return { error: "JID saluran tidak valid." };
    }
    const series = await loadSeries(jid, clampDays(query.days));
    return { jid, tracked: STATS_CHANNEL_JIDS.includes(jid), ...series };
  },

  // POST /api/stats/:jid/snapshot — ambil data sekarang (Super Admin), untuk uji tanpa menunggu 03.00
  async refreshChannelStats({ params, query, email, set }: any) {
    if (!isSuperAdmin(email)) {
      set.status = 403;
      return { error: "Hanya Super Admin yang bisa mengambil statistik manual." };
    }
    const jid = decodeURIComponent(params.jid);
    if (!STATS_CHANNEL_JIDS.includes(jid)) {
      set.status = 400;
      return { error: "Saluran ini belum terdaftar di STATS_CHANNEL_JIDS." };
    }
    try {
      await takeSnapshot(jid);
    } catch (error: any) {
      set.status = 502;
      return { error: `Gagal mengambil statistik dari gateway: ${error?.message || error}` };
    }
    const series = await loadSeries(jid, clampDays(query.days));
    return { jid, tracked: true, ...series };
  },
};
