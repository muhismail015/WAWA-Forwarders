import type { MediaType } from "./schedules";

// Bentuk balasan GET /api/stats/:jid (apps/api/src/lib/channelStats.ts, design.md §13 / P23)
export type StatsDay = {
  date: string;
  subscribers: number | null;
  totalViews: number | null;
  newViews: number | null;
};

export type TopPost = {
  messageId: string;
  timestamp: number | null;
  type: string | null;
  views: number;
  reactions: number;
  summary: string | null;
  mediaType: MediaType | null;
  createdByName: string | null;
};

export type ChannelStats = {
  jid: string;
  tracked: boolean;
  latest: { date: string; subscribers: number | null; fetchedAt: number } | null;
  days: StatsDay[];
  topPosts: TopPost[];
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function shortDate(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]}`;
}

// Garis sumbu di angka bulat (data berupa hitungan, jadi langkahnya bilangan bulat)
export function niceTicks(max: number, intervals = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / intervals;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 2.5, 5, 10]
      .map((f) => f * magnitude)
      .find((s) => s >= raw && Number.isInteger(s)) ?? Math.ceil(raw);
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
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
