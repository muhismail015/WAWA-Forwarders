import { MEDIA_LABEL, type MediaType } from "./schedules";
import { stripWa } from "./waFormat";

// Bentuk balasan GET /api/stats/:jid (apps/api/src/lib/channelStats.ts, design.md §13 / P23, §14 / P24)
export type StatsDay = {
  date: string;
  subscribers: number | null;
  totalViews: number | null;
  newViews: number | null;
};

export type PostStats = {
  messageId: string;
  timestamp: number | null; // detik
  type: string | null;
  views: number | null;
  reactions: number;
  summary: string | null;
  mediaType: MediaType | null;
  createdByName: string | null;
  recorded?: boolean;
};

export type ChannelStats = {
  jid: string;
  tracked: boolean;
  latest: { date: string; subscribers: number | null; fetchedAt: number } | null;
  days: StatsDay[];
  topPosts: (PostStats & { views: number })[];
  // Baru di P24. Opsional supaya dashboard tetap jalan saat API masih versi P23 (selama deploy).
  posts?: PostStats[];
  reactionTotals?: { code: string; count: number }[];
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export function shortDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]}`;
}

// "22 Des 02.51" dalam WIB, tidak bergantung zona waktu browser
export function shortDateTime(seconds: number): string {
  const d = new Date(seconds * 1000 + WIB_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}`;
}

export function sumNewViews(days: StatsDay[]): number | null {
  const known = days.filter((d) => d.newViews !== null);
  return known.length ? known.reduce((total, d) => total + (d.newViews ?? 0), 0) : null;
}

// Perubahan pengikut dari hari pertama yang diketahui sampai hari terakhir dalam rentang
export function subscriberChange(days: StatsDay[]): { delta: number; since: string } | null {
  const known = days.filter((d) => d.subscribers !== null);
  if (known.length < 2) return null;
  const first = known[0]!;
  const last = known[known.length - 1]!;
  return { delta: last.subscribers! - first.subscribers!, since: first.date };
}

// API versi P23 hanya mengirim topPosts
export const postsOf = (stats: ChannelStats): PostStats[] => stats.posts ?? stats.topPosts;

export function averageViews(posts: PostStats[]): number | null {
  const known = posts.filter((p) => p.views !== null);
  if (!known.length) return null;
  return Math.round(known.reduce((total, p) => total + p.views!, 0) / known.length);
}

export const totalReactions = (posts: PostStats[]) => posts.reduce((total, p) => total + p.reactions, 0);

// Rata-rata view per jenis postingan; jenis yang tidak diketahui tidak ikut
export function averageViewsByType(posts: PostStats[]): { label: string; average: number; count: number }[] {
  const groups = new Map<MediaType, number[]>();
  for (const p of posts) {
    if (p.views === null || !p.mediaType) continue;
    groups.set(p.mediaType, [...(groups.get(p.mediaType) ?? []), p.views]);
  }
  return [...groups]
    .map(([type, views]) => ({
      label: MEDIA_LABEL[type] ?? type,
      average: Math.round(views.reduce((a, b) => a + b, 0) / views.length),
      count: views.length,
    }))
    .sort((a, b) => b.average - a.average || b.count - a.count);
}

export type PostSort = "views" | "reactions" | "recent";

export function sortPosts(posts: PostStats[], by: PostSort): PostStats[] {
  const recent = (a: PostStats, b: PostStats) => (b.timestamp ?? 0) - (a.timestamp ?? 0);
  return [...posts].sort((a, b) => {
    if (by === "views") return (b.views ?? -1) - (a.views ?? -1) || recent(a, b);
    if (by === "reactions") return b.reactions - a.reactions || recent(a, b);
    return recent(a, b);
  });
}

const NO_TEXT: Record<MediaType, string> = {
  none: "Pesan teks",
  image: "Foto tanpa keterangan",
  video: "Video tanpa keterangan",
  audio: "Pesan suara",
  poll: "Polling",
};

// Atribut type dari WhatsApp ("text", "media", ...) untuk postingan yang isinya tidak diketahui
const TYPE_WORD: Record<string, string> = { text: "teks", media: "media", poll: "polling" };

// Judul baris postingan. muted = teks pengganti, bukan isi postingan.
export function postTitle(post: PostStats): { text: string; muted: boolean } {
  if (post.summary) return { text: stripWa(post.summary), muted: false };
  if (post.mediaType) return { text: NO_TEXT[post.mediaType], muted: true };
  const word = post.type ? (TYPE_WORD[post.type] ?? post.type) : null;
  const when = post.timestamp ? shortDateTime(post.timestamp) : null;
  return { text: [word ? `Postingan ${word}` : "Postingan", when].filter(Boolean).join(", "), muted: true };
}
