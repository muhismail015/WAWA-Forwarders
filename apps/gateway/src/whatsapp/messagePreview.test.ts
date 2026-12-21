import { test } from "node:test";
import assert from "node:assert/strict";
import { proto } from "baileys";
import { decodePlaintext, describeMessage } from "./messagePreview.js";

const encode = (message: proto.IMessage) => proto.Message.encode(message).finish();

test("describeMessage: teks, extended text, foto, video, suara, polling", () => {
  assert.deepEqual(describeMessage({ conversation: "Halo  semua\n\nsalam" }), { kind: "text", text: "Halo semua salam" });
  assert.deepEqual(describeMessage({ extendedTextMessage: { text: "Link https://x.id" } }), {
    kind: "text",
    text: "Link https://x.id",
  });
  assert.deepEqual(describeMessage({ imageMessage: { caption: "Foto kajian" } }), { kind: "image", text: "Foto kajian" });
  assert.deepEqual(describeMessage({ imageMessage: {} }), { kind: "image", text: null });
  assert.deepEqual(describeMessage({ videoMessage: { caption: "" } }), { kind: "video", text: null });
  assert.deepEqual(describeMessage({ audioMessage: { ptt: true } }), { kind: "audio", text: null });
  assert.deepEqual(describeMessage({ pollCreationMessageV3: { name: "Hadir?" } }), { kind: "poll", text: "Hadir?" });
  assert.deepEqual(describeMessage({ reactionMessage: { text: "👍" } }), { kind: "other", text: null });
  assert.equal(describeMessage(null), null);
});

test("describeMessage: teks panjang dipotong 200 karakter", () => {
  const preview = describeMessage({ conversation: "a".repeat(500) });
  assert.equal(preview?.text?.length, 200);
  assert.ok(preview?.text?.endsWith("…"));
});

test("decodePlaintext: bytes dan string biner hasil encode proto", () => {
  const bytes = encode({ imageMessage: { caption: "Poster acara" } });
  assert.deepEqual(decodePlaintext(bytes), { kind: "image", text: "Poster acara" });
  assert.deepEqual(decodePlaintext(Buffer.from(bytes).toString("binary")), { kind: "image", text: "Poster acara" });
});

test("decodePlaintext: data rusak tidak melempar", () => {
  assert.equal(decodePlaintext(new Uint8Array([0xff, 0xff, 0xff, 0xff])), null);
});
