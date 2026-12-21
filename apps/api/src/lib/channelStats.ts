// Statistik saluran (design.md dashboard §13 / P23). Fungsi murni tanpa firebase-admin supaya bisa dites.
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

export type ChannelSeries = {
  latest: { date: string; subscribers: number | null; fetchedAt: number } | null;
  days: { date: string; subscribers: number | null; totalViews: number | null; newViews: number | null }[];
  topPosts: {
    messageId: string;
    timestamp: number | null;
    type: string | null;
    views: number;
    reactions: number;
    summary: string | null;
    mediaType: MediaType | null;
    createdByName: string | null;
  }[];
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
  if (!snapshots.length) return { latest: null, days: [], topPosts: [] };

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
  const topPosts = last.messages
    .filter((m) => m.messageId && m.views !== null && (m.timestamp ?? 0) * 1000 >= since)
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
    .slice(0, TOP_POSTS)
    .map((m) => {
      const post = postById.get(m.messageId!);
      return {
        messageId: m.messageId!,
        timestamp: m.timestamp,
        type: m.type,
        views: m.views ?? 0,
        reactions: m.reactions.reduce((total, r) => total + r.count, 0),
        summary: post?.summary ?? null,
        mediaType: post?.mediaType ?? null,
        createdByName: post?.createdByName ?? null,
      };
    });

  return {
    latest: { date: last.date, subscribers: last.subscribers, fetchedAt: last.fetchedAt },
    days,
    topPosts,
  };
}
