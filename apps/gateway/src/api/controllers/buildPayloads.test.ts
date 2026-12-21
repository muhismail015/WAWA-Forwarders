import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPayloads, validatePoll } from "./buildPayloads.js";

const buf = Buffer.from("x");

test("teks biasa", () => {
  assert.deepEqual(buildPayloads({ mediaType: "none", text: "Halo" }), [{ text: "Halo" }]);
});

test("gambar dengan caption", () => {
  assert.deepEqual(buildPayloads({ mediaType: "image", text: "Cap", media: { buffer: buf, mimetype: "image/png" } }), [
    { image: buf, caption: "Cap" },
  ]);
});

test("polling satu pilihan", () => {
  assert.deepEqual(
    buildPayloads({
      mediaType: "poll",
      text: "",
      poll: { question: "Hadir kajian?", options: ["Ya", "Tidak"], multiple: false },
    }),
    [{ poll: { name: "Hadir kajian?", values: ["Ya", "Tidak"], selectableCount: 1 } }],
  );
});

test("polling boleh banyak pilihan memakai selectableCount 0", () => {
  const [p] = buildPayloads({
    mediaType: "poll",
    text: "",
    poll: { question: "Topik?", options: ["A", "B", "C"], multiple: true },
  });
  assert.equal((p as any).poll.selectableCount, 0);
});

test("audio tanpa teks: satu pesan audio", () => {
  assert.deepEqual(buildPayloads({ mediaType: "audio", text: "", media: { buffer: buf, mimetype: "audio/mpeg" } }), [
    { audio: buf, mimetype: "audio/mpeg", ptt: false },
  ]);
});

test("audio dengan teks pengantar: teks dulu, lalu audio", () => {
  assert.deepEqual(
    buildPayloads({ mediaType: "audio", text: "Murottal pagi", media: { buffer: buf, mimetype: "audio/mp4" } }),
    [{ text: "Murottal pagi" }, { audio: buf, mimetype: "audio/mp4", ptt: false }],
  );
});

test("validatePoll menolak pertanyaan kosong, opsi < 2, > 12, kosong, atau dobel", () => {
  assert.match(validatePoll({ question: " ", options: ["A", "B"], multiple: false }) ?? "", /pertanyaan/i);
  assert.match(validatePoll({ question: "Q", options: ["A"], multiple: false }) ?? "", /2/);
  assert.match(
    validatePoll({ question: "Q", options: Array.from({ length: 13 }, (_, i) => `o${i}`), multiple: false }) ?? "",
    /12/,
  );
  assert.match(validatePoll({ question: "Q", options: ["A", " "], multiple: false }) ?? "", /kosong/i);
  assert.match(validatePoll({ question: "Q", options: ["A", "a "], multiple: false }) ?? "", /sama/i);
  assert.equal(validatePoll({ question: "Q", options: ["A", "B"], multiple: false }), null);
});
