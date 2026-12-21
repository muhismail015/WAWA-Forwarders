import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPayloads, songLinkError, validatePoll, voiceNoteError } from "./buildPayloads.js";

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

test("pesan suara tanpa teks: satu voice note ogg/opus", () => {
  assert.deepEqual(buildPayloads({ mediaType: "audio", text: "", media: { buffer: buf, mimetype: "audio/ogg" } }), [
    { audio: buf, mimetype: "audio/ogg; codecs=opus", ptt: true },
  ]);
});

test("pesan suara dengan teks pengantar: teks dulu, lalu voice note", () => {
  assert.deepEqual(
    buildPayloads({ mediaType: "audio", text: "Kajian pagi", media: { buffer: buf, mimetype: "audio/ogg" } }),
    [{ text: "Kajian pagi" }, { audio: buf, mimetype: "audio/ogg; codecs=opus", ptt: true }],
  );
});

test("voiceNoteError hanya menerima ogg/opus", () => {
  assert.equal(voiceNoteError("audio/ogg"), null);
  assert.equal(voiceNoteError("audio/opus"), null);
  assert.match(voiceNoteError("audio/mpeg") ?? "", /ogg/);
  assert.match(voiceNoteError("audio/mp4") ?? "", /ogg/);
});

test("lagu tanpa pengantar: link saja", () => {
  assert.deepEqual(buildPayloads({ mediaType: "link", text: "", linkUrl: "https://youtu.be/abc" }), [
    { text: "https://youtu.be/abc" },
  ]);
});

test("lagu dengan pengantar: pengantar, baris kosong, link", () => {
  assert.deepEqual(
    buildPayloads({ mediaType: "link", text: " Lagu pagi ", linkUrl: "https://open.spotify.com/track/x" }),
    [{ text: "Lagu pagi\n\nhttps://open.spotify.com/track/x" }],
  );
});

test("songLinkError: hanya https YouTube/Spotify", () => {
  for (const ok of [
    "https://www.youtube.com/watch?v=a",
    "https://youtube.com/watch?v=a",
    "https://m.youtube.com/watch?v=a",
    "https://music.youtube.com/watch?v=a",
    "https://youtu.be/a",
    "https://open.spotify.com/track/a",
    "https://spotify.link/a",
  ]) assert.equal(songLinkError(ok), null, ok);
  for (const bad of ["", "bukan url", "http://youtu.be/a", "https://evil.com/a", "https://youtube.com.evil.com/a", "https://user@evil.com"])
    assert.notEqual(songLinkError(bad), null, bad);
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
