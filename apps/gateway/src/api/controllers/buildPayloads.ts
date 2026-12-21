// Isi pesan Baileys per jenis postingan jadwal (design.md dashboard §10 / P20, §12 / P22).
// Satu jadwal bisa jadi lebih dari satu pesan: pesan suara + teks pengantar = teks dulu, lalu
// voice note (WhatsApp tidak punya caption untuk audio).

export type PostType = "none" | "image" | "video" | "audio" | "poll" | "link";

// Jenis "Lagu" (design.md dashboard §12 / P22): hanya link YouTube/Spotify, supaya pratinjau
// link tidak diambil dari alamat sembarang.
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

// Pesan suara (P22 tahap B1): channel hanya menampilkan voice note ogg/opus. Format lain butuh konversi.
export function voiceNoteError(mimetype: string): string | null {
  return mimetype === "audio/ogg" || mimetype === "audio/opus"
    ? null
    : `Pesan suara harus berkas .ogg (opus), bukan ${mimetype || "format tidak dikenal"}.`;
}

export type PollInput = { question: string; options: string[]; multiple: boolean };

export const POLL_MAX_OPTIONS = 12;

export function validatePoll(poll: PollInput | undefined | null): string | null {
  if (!poll || !poll.question?.trim()) return "Pertanyaan polling wajib diisi.";
  const options = (poll.options ?? []).map((o) => o.trim());
  if (options.length < 2) return "Polling butuh minimal 2 opsi.";
  if (options.length > POLL_MAX_OPTIONS) return `Polling maksimal ${POLL_MAX_OPTIONS} opsi.`;
  if (options.some((o) => !o)) return "Ada opsi polling yang kosong.";
  const lower = options.map((o) => o.toLowerCase());
  if (new Set(lower).size !== lower.length) return "Ada opsi polling yang sama.";
  return null;
}

export function buildPayloads(input: {
  mediaType: PostType;
  text: string;
  media?: { buffer: Buffer; mimetype: string } | undefined;
  poll?: PollInput | undefined;
  linkUrl?: string | undefined;
}): Record<string, unknown>[] {
  const text = input.text ?? "";

  // Link ditaruh terakhir; Baileys membuat pratinjau dari link pertama di teks.
  if (input.mediaType === "link" && input.linkUrl) {
    const intro = text.trim();
    const url = input.linkUrl.trim();
    return [{ text: intro ? `${intro}\n\n${url}` : url }];
  }

  if (input.mediaType === "poll" && input.poll) {
    return [
      {
        poll: {
          name: input.poll.question.trim(),
          values: input.poll.options.map((o) => o.trim()),
          // 1 = satu pilihan; 0 = boleh pilih berapa pun (sama dengan WhatsApp)
          selectableCount: input.poll.multiple ? 0 : 1,
        },
      },
    ];
  }

  if (input.mediaType === "audio" && input.media) {
    const audio = { audio: input.media.buffer, mimetype: "audio/ogg; codecs=opus", ptt: true };
    return text.trim() ? [{ text }, audio] : [audio];
  }

  if ((input.mediaType === "image" || input.mediaType === "video") && input.media) {
    return [{ [input.mediaType]: input.media.buffer, caption: text }];
  }

  return [{ text }];
}
