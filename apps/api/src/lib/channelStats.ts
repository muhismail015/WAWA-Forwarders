// Statistik saluran (design.md dashboard §13 / P23, §14 / P24). Fungsi murni tanpa firebase-admin supaya bisa dites.
import type { MediaType, PollInput } from "../types/schedule";

const DAY_MS = 24 * 60 * 60 * 1000;
const TOP_POSTS = 5;
const SUMMARY_MAX = 120;

export type MessageStats = {
  serverId: string | null;
  messageId: string | null;
  timestamp: number | null; // detik
  type: string | null;
  views: number | null;
  reactions: { code: string; count: number }[];
  // Dari <plaintext> (gateway P24). Tidak ada di snapshot sebelum P24.
  kind?: string | null;
  text?: string | null;
};

// Dokumen channel_stats/{jid}_{YYYY-MM-DD}: satu per saluran per hari (WIB)
export type ChannelSnapshot = {
  channelJid: string;
  date: string;
  subscribers: number | null;
  fetchedAt: number; // ms
  messages: MessageStats[];
};

// Dokumen channel_posts/{messageId}: jejak postingan yang dikirim lewat dashboard
export type ChannelPost = {
  messageId: string;
  channelJid: string;
  scheduleId: string;
  mediaType: MediaType;
  summary: string;
  createdByName: string | null;
  postedAt: number;
};

export type PostStats = {
  messageId: string;
  timestamp: number | null;
  type: string | null;
  views: number | null;
  reactions: number;
  summary: string | null;
  mediaType: MediaType | null;
  createdByName: string | null;
  // true = ada catatan jadwal dari dashboard; false = isi dari pesan di WhatsApp (atau tidak ada)
  recorded: boolean;
};

export type ChannelSeries = {
  latest: { date: string; subscribers: number | null; fetchedAt: number } | null;
  days: { date: string; subscribers: number | null; totalViews: number | null; newViews: number | null }[];
  // Semua postingan dalam rentang dari snapshot terakhir, urut view terbanyak
  posts: PostStats[];
  // 5 teratas dengan view, dipertahankan untuk dashboard versi P23
  topPosts: (PostStats & { views: number })[];
  // Jumlah reaksi per emoji dari postingan dalam rentang, terbanyak dulu
  reactionTotals: { code: string; count: number }[];
};

// Staging/lokal memakai koleksi _dev karena project Firebase dipakai bersama production
export function statsCollections(appEnv: string | undefined): { posts: string; stats: string } {
  const suffix = appEnv === "production" ? "" : "_dev";
  return { posts: `channel_posts${suffix}`, stats: `channel_stats${suffix}` };
}

export function parseStatsJids(value: string | undefined): string[] {
  const jids = (value ?? "")
    .split(",")
    .map((j) => j.trim())
    .filter((j) => j.endsWith("@newsletter"));
  return [...new Set(jids)];
}

export function jakartaDate(ms: number): string {
  // en-CA memformat YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(ms));
}

// Gateway baru mengirim messageIds (semua pesan satu jadwal); gateway lama hanya data.key.id
export function messageIdsFromResult(result: any): string[] {
  if (Array.isArray(result?.messageIds)) return result.messageIds.filter((id: unknown) => typeof id === "string");
  const id = result?.data?.key?.id;
  return typeof id === "string" ? [id] : [];
}

const MEDIA_NAME: Record<MediaType, string> = {
  none: "Teks",
  image: "Foto",
  video: "Video",
  audio: "Pesan suara",
  poll: "Polling",
};

export function summarizePost(item: { mediaType: MediaType; text: string; poll?: PollInput | null }): string {
  if (item.mediaType === "poll" && item.poll) return `Polling: ${item.poll.question}`;
  const text = item.text.replace(/\s+/g, " ").trim();
  if (!text) return MEDIA_NAME[item.mediaType] ?? "Postingan";
  return text.length > SUMMARY_MAX ? `${text.slice(0, SUMMARY_MAX - 1)}…` : text;
}

const KIND_TO_MEDIA: Record<string, MediaType> = {
  text: "none",
  image: "image",
  video: "video",
  audio: "audio",
  poll: "poll",
};

export function kindToMediaType(kind: string | null | undefined): MediaType | null {
  return (kind && KIND_TO_MEDIA[kind]) || null;
}

// Ringkasan dari isi pesan di WhatsApp, untuk postingan tanpa catatan jadwal
export function summarizeSnapshotMessage(m: Pick<MessageStats, "kind" | "text">): string | null {
  const text = (m.text ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const full = m.kind === "poll" ? `Polling: ${text}` : text;
  return full.length > SUMMARY_MAX ? `${full.slice(0, SUMMARY_MAX - 1)}…` : full;
}

const sumViews = (messages: MessageStats[]): number | null => {
  const known = messages.filter((m) => m.views !== null);
  return known.length ? known.reduce((total, m) => total + (m.views ?? 0), 0) : null;
};

const previousDate = (date: string): string => {
  const d = new Date(`${date}T00:00:00Z`);
  return new Date(d.getTime() - DAY_MS).toISOString().slice(0, 10);
};

// View baru = kenaikan view pesan yang ada di kedua snapshot + seluruh view pesan yang terbit
// setelah snapshot kemarin. Hanya dihitung bila snapshot kemarin ada (tanpa akumulasi hari bolong).
function newViewsBetween(prev: ChannelSnapshot, curr: ChannelSnapshot): number {
  const before = new Map(prev.messages.filter((m) => m.messageId).map((m) => [m.messageId!, m]));
  let total = 0;
  for (const m of curr.messages) {
    if (m.views === null || !m.messageId) continue;
    const old = before.get(m.messageId);
    if (old) {
      if (old.views !== null) total += Math.max(0, m.views - old.views);
    } else if ((m.timestamp ?? 0) * 1000 > prev.fetchedAt) {
      total += m.views;
    }
  }
  return total;
}

export function buildChannelSeries(
  snapshots: ChannelSnapshot[],
  posts: ChannelPost[],
  opts: { now: number; days: number },
): ChannelSeries {
  if (!snapshots.length) return { latest: null, days: [], posts: [], topPosts: [], reactionTotals: [] };

  const sorted = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(sorted.map((s) => [s.date, s]));

  const days = sorted.map((s) => {
    const prev = byDate.get(previousDate(s.date));
    return {
      date: s.date,
      subscribers: s.subscribers,
      totalViews: sumViews(s.messages),
      newViews: prev ? newViewsBetween(prev, s) : null,
    };
  });

  const last = sorted[sorted.length - 1]!;
  const postById = new Map(posts.map((p) => [p.messageId, p]));
  const since = opts.now - opts.days * DAY_MS;
  const inRange = last.messages.filter((m) => m.messageId && (m.timestamp ?? 0) * 1000 >= since);
  const postStats: PostStats[] = inRange
    .map((m) => {
      const post = postById.get(m.messageId!);
      return {
        messageId: m.messageId!,
        timestamp: m.timestamp,
        type: m.type,
        views: m.views,
        reactions: m.reactions.reduce((total, r) => total + r.count, 0),
        summary: post?.summary ?? summarizeSnapshotMessage(m),
        mediaType: post?.mediaType ?? kindToMediaType(m.kind),
        createdByName: post?.createdByName ?? null,
        recorded: !!post,
      };
    })
    .sort((a, b) => (b.views ?? -1) - (a.views ?? -1) || (b.timestamp ?? 0) - (a.timestamp ?? 0));
  const topPosts = postStats
    .filter((p): p is PostStats & { views: number } => p.views !== null)
    .slice(0, TOP_POSTS);

  const reactionCounts = new Map<string, number>();
  for (const m of inRange) {
    for (const r of m.reactions) reactionCounts.set(r.code, (reactionCounts.get(r.code) ?? 0) + r.count);
  }
  const reactionTotals = [...reactionCounts]
    .map(([code, count]) => ({ code, count }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);

  return {
    latest: { date: last.date, subscribers: last.subscribers, fetchedAt: last.fetchedAt },
    days,
    posts: postStats,
    topPosts,
    reactionTotals,
  };
}
