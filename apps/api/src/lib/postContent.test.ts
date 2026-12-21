import { describe, expect, test } from "bun:test";
import {
  isVoiceNoteMime,
  normalizeMime,
  validateScheduleContent,
  MAX_AUDIO_BYTES,
  maxBytesFor,
} from "./postContent";

const poll = { question: "Hadir kajian Ahad?", options: ["Ya", "Tidak"], multiple: false };

describe("validateScheduleContent", () => {
  test("teks wajib diisi untuk postingan teks", () => {
    expect(validateScheduleContent({ text: " ", mediaType: "none" })).toMatch(/teks/i);
    expect(validateScheduleContent({ text: "Halo", mediaType: "none" })).toBeNull();
  });

  test("foto, video, dan audio wajib punya file", () => {
    for (const mediaType of ["image", "video", "audio"] as const) {
      expect(validateScheduleContent({ text: "x", mediaType, mediaUrl: null })).toMatch(/file/i);
      expect(validateScheduleContent({ text: "", mediaType, mediaUrl: "https://r2/x" })).toBeNull();
    }
  });

  test("polling: teks boleh kosong, opsi 2 sampai 12, tidak kosong, tidak dobel", () => {
    expect(validateScheduleContent({ text: "", mediaType: "poll", poll })).toBeNull();
    expect(validateScheduleContent({ text: "", mediaType: "poll" })).toMatch(/pertanyaan/i);
    expect(validateScheduleContent({ text: "", mediaType: "poll", poll: { ...poll, options: ["Ya"] } })).toMatch(/2/);
    expect(
      validateScheduleContent({
        text: "",
        mediaType: "poll",
        poll: { ...poll, options: Array.from({ length: 13 }, (_, i) => `o${i}`) },
      }),
    ).toMatch(/12/);
    expect(validateScheduleContent({ text: "", mediaType: "poll", poll: { ...poll, options: ["Ya", "ya"] } })).toMatch(/sama/i);
    expect(validateScheduleContent({ text: "", mediaType: "poll", poll: { ...poll, question: "x".repeat(256) } })).toMatch(/255/);
  });

  test("lagu: wajib link https YouTube/Spotify, pengantar opsional tanpa link lain", () => {
    expect(validateScheduleContent({ text: "", mediaType: "link", mediaUrl: "https://youtu.be/abc" })).toBeNull();
    expect(
      validateScheduleContent({ text: "Lagu pagi", mediaType: "link", mediaUrl: "https://open.spotify.com/track/x" }),
    ).toBeNull();
    expect(validateScheduleContent({ text: "", mediaType: "link", mediaUrl: null })).toMatch(/link/i);
    expect(validateScheduleContent({ text: "", mediaType: "link", mediaUrl: "https://evil.com/x" })).toMatch(/YouTube/);
    expect(validateScheduleContent({ text: "", mediaType: "link", mediaUrl: "http://youtu.be/x" })).toMatch(/https/);
    expect(
      validateScheduleContent({ text: "lihat https://a.com", mediaType: "link", mediaUrl: "https://youtu.be/x" }),
    ).toMatch(/pengantar/i);
  });
});

describe("isVoiceNoteMime", () => {
  test("pesan suara tahap B1 hanya ogg/opus", () => {
    expect(isVoiceNoteMime("audio/ogg")).toBe(true);
    expect(isVoiceNoteMime("audio/opus")).toBe(true);
    expect(isVoiceNoteMime("audio/mpeg")).toBe(false);
    expect(isVoiceNoteMime("audio/mp4")).toBe(false);
    expect(isVoiceNoteMime("image/png")).toBe(false);
  });
});

describe("normalizeMime & batas ukuran", () => {
  test("audio/x-m4a disamakan dengan audio/mp4, mp3 tetap", () => {
    expect(normalizeMime("audio/x-m4a")).toBe("audio/mp4");
    expect(normalizeMime("audio/mp3")).toBe("audio/mpeg");
    expect(normalizeMime("audio/mpeg; charset=x")).toBe("audio/mpeg");
  });

  test("audio maksimal 16 MB, lainnya 50 MB", () => {
    expect(maxBytesFor("audio/mpeg")).toBe(MAX_AUDIO_BYTES);
    expect(MAX_AUDIO_BYTES).toBe(16 * 1024 * 1024);
    expect(maxBytesFor("video/mp4")).toBe(50 * 1024 * 1024);
  });
});
