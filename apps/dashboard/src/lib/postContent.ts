import type { MediaType, PollData, ScheduleStatus } from "./schedules";

// Batas WhatsApp, sama dengan validasi di API (apps/api/src/lib/postContent.ts)
export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 12;
export const POLL_QUESTION_MAX = 255;
export const POLL_OPTION_MAX = 100;

export function pollDraftError(poll: PollData): string | null {
  if (!poll.question.trim()) return "Tulis pertanyaan polling dulu.";
  const options = poll.options.map((o) => o.trim()).filter(Boolean);
  if (options.length < POLL_MIN_OPTIONS) return `Isi minimal ${POLL_MIN_OPTIONS} opsi jawaban.`;
  const lower = options.map((o) => o.toLowerCase());
  if (new Set(lower).size !== lower.length) return "Ada opsi jawaban yang sama.";
  return null;
}

// Jenis "Lagu" (design.md §12 / P22). Sama dengan daftar di API dan gateway.
const SONG_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "open.spotify.com",
  "spotify.link",
]);

export function songDraftError(url: string, intro: string): string | null {
  if (!url.trim()) return "Tempel link lagu dulu.";
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return "Link lagu tidak valid.";
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || !SONG_HOSTS.has(parsed.hostname)) {
    return "Link harus dari YouTube, YouTube Music, atau Spotify (diawali https://).";
  }
  if (/https?:\/\/|www\./i.test(intro)) {
    return "Teks pengantar jangan berisi link lain, karena pratinjau diambil dari link pertama.";
  }
  return null;
}

const NO_TEXT: Partial<Record<MediaType, string>> = {
  image: "Foto tanpa keterangan",
  video: "Video tanpa keterangan",
  audio: "Pesan suara tanpa teks pengantar",
};

// Satu baris ringkasan isi postingan untuk daftar dan ringkasan
export function postSummary(item: {
  mediaType: MediaType;
  text: string;
  poll?: PollData | null;
  mediaUrl?: string | null;
}): string {
  if (item.mediaType === "poll" && item.poll) return `Polling: ${item.poll.question}`;
  if (item.text.trim()) return item.text;
  if (item.mediaType === "link" && item.mediaUrl) return `Lagu: ${item.mediaUrl}`;
  return NO_TEXT[item.mediaType] ?? "(tanpa isi)";
}

// Jadwal terkirim paling akhir. updatedAt diisi API saat status jadi posted.
export function lastPosted<T extends { status: ScheduleStatus; scheduledAt: number; updatedAt?: number }>(
  items: T[],
): T | null {
  let best: T | null = null;
  for (const item of items) {
    if (item.status !== "posted") continue;
    const at = item.updatedAt ?? item.scheduledAt;
    if (!best || at > (best.updatedAt ?? best.scheduledAt)) best = item;
  }
  return best;
}
