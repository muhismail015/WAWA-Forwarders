import type { MediaType, PollInput } from "../types/schedule";

// Batas mengikuti WhatsApp: pertanyaan 255 karakter, opsi 100 karakter, 2 sampai 12 opsi.
export const POLL_MAX_OPTIONS = 12;
export const POLL_QUESTION_MAX = 255;
export const POLL_OPTION_MAX = 100;
export const MAX_AUDIO_BYTES = 16 * 1024 * 1024;
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024;

export function validateScheduleContent(input: {
  text?: string | null;
  mediaType?: MediaType;
  mediaUrl?: string | null;
  poll?: PollInput | null;
}): string | null {
  const mediaType = input.mediaType || "none";

  if (mediaType === "poll") {
    const poll = input.poll;
    if (!poll || !poll.question?.trim()) return "Pertanyaan polling wajib diisi.";
    if (poll.question.trim().length > POLL_QUESTION_MAX)
      return `Pertanyaan polling maksimal ${POLL_QUESTION_MAX} karakter.`;
    const options = (poll.options ?? []).map((o) => o.trim());
    if (options.length < 2) return "Polling butuh minimal 2 opsi.";
    if (options.length > POLL_MAX_OPTIONS) return `Polling maksimal ${POLL_MAX_OPTIONS} opsi.`;
    if (options.some((o) => !o)) return "Ada opsi polling yang kosong.";
    if (options.some((o) => o.length > POLL_OPTION_MAX))
      return `Opsi polling maksimal ${POLL_OPTION_MAX} karakter.`;
    const lower = options.map((o) => o.toLowerCase());
    if (new Set(lower).size !== lower.length) return "Ada opsi polling yang sama.";
    return null;
  }

  if (mediaType === "link") {
    if (!input.mediaUrl?.trim()) return "Link lagu wajib diisi.";
    const linkError = songLinkError(input.mediaUrl);
    if (linkError) return linkError;
    if (/https?:\/\/|www\./i.test(input.text ?? ""))
      return "Teks pengantar tidak boleh berisi link lain (pratinjau diambil dari link pertama).";
    return null;
  }

  if (mediaType === "image" || mediaType === "video" || mediaType === "audio") {
    return input.mediaUrl ? null : "File media wajib diunggah.";
  }

  return input.text?.trim() ? null : "Teks postingan wajib diisi.";
}

// Jenis "Lagu" (design.md dashboard §12 / P22). Sama dengan daftar di gateway (buildPayloads.ts).
const SONG_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "open.spotify.com",
  "spotify.link",
]);

export function songLinkError(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return "Link lagu tidak valid.";
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || !SONG_HOSTS.has(parsed.hostname)) {
    return "Link lagu harus dari YouTube, YouTube Music, atau Spotify (https).";
  }
  return null;
}

// Pesan suara tahap B1 (P22): hanya ogg/opus sampai konversi ffmpeg (B2) disetujui.
export function isVoiceNoteMime(mime: string): boolean {
  return mime === "audio/ogg" || mime === "audio/opus";
}

export function normalizePoll(poll: PollInput): PollInput {
  return {
    question: poll.question.trim(),
    options: poll.options.map((o) => o.trim()),
    multiple: Boolean(poll.multiple),
  };
}

const MIME_ALIASES: Record<string, string> = {
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/mp3": "audio/mpeg",
};

export function normalizeMime(mime: string): string {
  const clean = (mime.split(";")[0] ?? "").trim().toLowerCase();
  return MIME_ALIASES[clean] ?? clean;
}

export function maxBytesFor(mime: string): number {
  return mime.startsWith("audio/") ? MAX_AUDIO_BYTES : MAX_MEDIA_BYTES;
}
