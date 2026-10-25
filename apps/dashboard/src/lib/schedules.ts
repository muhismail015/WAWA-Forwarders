import CHANNELS from "@/utils/constants/channels";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:6100";

export type MediaType = "none" | "image" | "video";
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
  scheduledAt: number;
  status: ScheduleStatus;
  createdBy?: string;
  errorMessage?: string;
  retryCount?: number;
  processedBy?: string;
  updatedAt?: number;
}

export const STATUS_LABEL: Record<
  ScheduleStatus,
  { text: string; className: string }
> = {
  pending: { text: "Menunggu", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  processing: { text: "Mengirim", className: "bg-blue-50 text-blue-800 ring-blue-200" },
  posted: { text: "Terkirim", className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  failed: { text: "Gagal", className: "bg-rose-50 text-rose-800 ring-rose-200" },
  cancelled: { text: "Dibatalkan", className: "bg-slate-100 text-slate-600 ring-slate-200" },
};

export const MEDIA_LABEL: Record<MediaType, string> = {
  none: "Teks",
  image: "Gambar",
  video: "Video",
};

export const channelName = (jid: string) =>
  CHANNELS.find((c) => c.channel_jid === jid)?.name || jid;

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
