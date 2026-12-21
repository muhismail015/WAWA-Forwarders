import { describe, expect, test } from "bun:test";
import { pollDraftError, postSummary, lastPosted } from "./postContent";

describe("pollDraftError", () => {
  const ok = { question: "Hadir kajian Ahad?", options: ["Ya", "Tidak"], multiple: false };

  test("valid", () => expect(pollDraftError(ok)).toBeNull());
  test("pertanyaan kosong", () => expect(pollDraftError({ ...ok, question: "  " })).toMatch(/pertanyaan/i));
  test("opsi kurang dari 2 setelah yang kosong dibuang", () =>
    expect(pollDraftError({ ...ok, options: ["Ya", " "] })).toMatch(/2 opsi/));
  test("opsi dobel, beda huruf besar kecil", () =>
    expect(pollDraftError({ ...ok, options: ["Ya", "ya"] })).toMatch(/sama/i));
});

describe("postSummary", () => {
  test("polling memakai pertanyaan", () =>
    expect(
      postSummary({ mediaType: "poll", text: "", poll: { question: "Topik?", options: ["A", "B"], multiple: false } }),
    ).toBe("Polling: Topik?"));
  test("pesan suara tanpa teks", () =>
    expect(postSummary({ mediaType: "audio", text: "" })).toBe("Pesan suara tanpa teks pengantar"));
  test("media tanpa caption", () => expect(postSummary({ mediaType: "image", text: "" })).toBe("Foto tanpa keterangan"));
  test("teks apa adanya", () => expect(postSummary({ mediaType: "none", text: "Halo" })).toBe("Halo"));
});

describe("lastPosted", () => {
  test("jadwal terkirim dengan waktu terbaru", () => {
    const items = [
      { id: "a", status: "posted", scheduledAt: 1, updatedAt: 5 },
      { id: "b", status: "posted", scheduledAt: 3 },
      { id: "c", status: "pending", scheduledAt: 9 },
    ] as const;
    expect(lastPosted([...items])?.id).toBe("a");
    expect(lastPosted([])).toBeNull();
  });
});
