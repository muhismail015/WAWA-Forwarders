import CHANNELS, { DEMO_CHANNELS } from "@/utils/constants/channels";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:6100";

// "audio" = pesan suara (voice note)
export type MediaType = "none" | "image" | "video" | "poll" | "audio";

export interface PollData {
  question: string;
  options: string[];
  multiple: boolean;
}
export type ScheduleStatus =
  | "pending"
  | "processing"
  | "posted"
  | "failed"
  | "cancelled";

export interface ScheduleItem {
  id: string;
  channelJid: string;
  text: string;
  mediaType: MediaType;
  mediaUrl?: string;
  mediaKey?: string;
  poll?: PollData | null;
  scheduledAt: number;
  status: ScheduleStatus;
  uid?: string;
  createdBy?: string;
  createdByName?: string | null;
  createdByPhoto?: string | null;
  errorMessage?: string;
  retryCount?: number;
  processedBy?: string;
  updatedAt?: number;
}

export const STATUS_LABEL: Record<
  ScheduleStatus,
  { text: string; className: string }
> = {
  pending: { text: "Menunggu", className: "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 ring-amber-200 dark:ring-amber-800" },
  processing: { text: "Mengirim", className: "bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 ring-blue-200 dark:ring-blue-800" },
  posted: { text: "Terkirim", className: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 ring-emerald-200 dark:ring-emerald-800" },
  failed: { text: "Gagal", className: "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 ring-rose-200 dark:ring-rose-800" },
  cancelled: { text: "Dibatalkan", className: "bg-surface-muted text-fg-soft ring-line" },
};

export const MEDIA_LABEL: Record<MediaType, string> = {
  none: "Teks",
  image: "Foto",
  video: "Video",
  poll: "Polling",
  audio: "Pesan suara",
};

// Label jenis yang aman untuk data lama: "link" (jenis Lagu yang sudah dihapus) tetap punya nama
export const mediaLabel = (type: string): string =>
  MEDIA_LABEL[type as MediaType] ?? (type === "link" ? "Link" : type);

export const channelName = (jid: string) =>
  (CHANNELS.find((c) => c.channel_jid === jid) ?? DEMO_CHANNELS.find((c) => c.channel_jid === jid))?.name || jid;

export const formatDateTime = (ts: number) =>
  new Date(ts).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const startOfDay = (ts: number) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

// "Hari ini", "Besok", atau "Sen, 27 Okt"
export const formatDayLabel = (ts: number, now: number) => {
  const diffDays = Math.round((startOfDay(ts) - startOfDay(now)) / 86400000);
  if (diffDays === 0) return "Hari ini";
  if (diffDays === 1) return "Besok";
  return new Date(ts).toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
};

// Judul kelompok hari di daftar jadwal: "Hari ini", "Kemarin", "Besok", atau "Senin, 21 Des"
export const formatDayHeading = (ts: number, now: number) => {
  const diffDays = Math.round((startOfDay(ts) - startOfDay(now)) / 86400000);
  if (diffDays === 0) return "Hari ini";
  if (diffDays === -1) return "Kemarin";
  if (diffDays === 1) return "Besok";
  return new Date(ts).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short" });
};

// Kelompokkan jadwal yang sudah berurutan menjadi per hari (waktu lokal), urutan dipertahankan
export function groupByDay<T extends { scheduledAt: number }>(items: T[]): { day: number; items: T[] }[] {
  const groups: { day: number; items: T[] }[] = [];
  for (const item of items) {
    const day = startOfDay(item.scheduledAt);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}

export const formatTime = (ts: number) =>
  new Date(ts).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });

export const describeRelative =(target: number, now: number) => {
  const diffMin = Math.round((target - now) / 60000);
  if (diffMin < 0) return null;
  if (diffMin === 0) return "menit ini";
  if (diffMin < 60) return `${diffMin} menit lagi`;
  const hours = Math.floor(diffMin / 60);
  if (hours < 24) return `${hours} jam ${diffMin % 60} menit lagi`;
  return `${Math.floor(hours / 24)} hari lagi`;
};

// Batas tunggu request data ke API. Tanpa ini, API yang menggantung membuat skeleton tampil selamanya.
export const FETCH_TIMEOUT_MS = 20000;

export { describeFetchError } from "@/lib/httpError";
