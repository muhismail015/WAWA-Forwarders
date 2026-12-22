import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { FFMPEG_VOICE_ARGS, isOggOpus, runFfmpeg, toVoiceNote } from "./voiceNote.js";

// Halaman pertama Ogg Opus: "OggS" ... "OpusHead"
const oggOpus = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(24), Buffer.from("OpusHead"), Buffer.alloc(10)]);
const oggVorbis = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(24), Buffer.from("\x01vorbis"), Buffer.alloc(10)]);
const mp3 = Buffer.from("ID3\x04\x00\x00\x00\x00\x00\x00");

test("isOggOpus mengenali Ogg Opus, menolak Vorbis dan MP3", () => {
  assert.equal(isOggOpus(oggOpus), true);
  assert.equal(isOggOpus(oggVorbis), false);
  assert.equal(isOggOpus(mp3), false);
  assert.equal(isOggOpus(Buffer.alloc(0)), false);
});

test("Ogg Opus dikirim apa adanya tanpa memanggil ffmpeg", async () => {
  let called = false;
  const out = await toVoiceNote({ buffer: oggOpus, mimetype: "audio/ogg" }, async () => {
    called = true;
    return Buffer.alloc(0);
  });
  assert.equal(called, false);
  assert.equal(out.buffer, oggOpus);
  assert.equal(out.mimetype, "audio/ogg; codecs=opus");
});

test("MP3 dan Ogg Vorbis diubah lewat ffmpeg dengan argumen voice note", async () => {
  for (const media of [
    { buffer: mp3, mimetype: "audio/mpeg" },
    { buffer: oggVorbis, mimetype: "audio/ogg" },
  ]) {
    const calls: { input: Buffer; args: string[] }[] = [];
    const out = await toVoiceNote(media, async (input, args) => {
      calls.push({ input, args });
      return oggOpus;
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.input, media.buffer);
    assert.deepEqual(calls[0]!.args, FFMPEG_VOICE_ARGS);
    assert.equal(out.buffer, oggOpus);
    assert.equal(out.mimetype, "audio/ogg; codecs=opus");
  }
});

test("hasil ffmpeg yang bukan Ogg Opus dianggap gagal", async () => {
  await assert.rejects(
    toVoiceNote({ buffer: mp3, mimetype: "audio/mpeg" }, async () => Buffer.from("rusak")),
    /bukan Ogg Opus/,
  );
});

test("error ffmpeg diteruskan", async () => {
  await assert.rejects(
    toVoiceNote({ buffer: mp3, mimetype: "audio/mpeg" }, async () => {
      throw new Error("ffmpeg gagal: Invalid data");
    }),
    /Invalid data/,
  );
});

test("argumen ffmpeg: mono 48 kHz libopus, keluaran ogg ke stdout", () => {
  const args = FFMPEG_VOICE_ARGS.join(" ");
  assert.match(args, /-i pipe:0/);
  assert.match(args, /-c:a libopus/);
  assert.match(args, /-ac 1/);
  assert.match(args, /-ar 48000/);
  assert.match(args, /-f ogg pipe:1$/);
});

// Konversi sungguhan: hanya jalan bila ffmpeg terpasang (image Docker gateway memasangnya).
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

// WAV PCM 16-bit mono, 0,5 detik nada 440 Hz
function sineWav(seconds = 0.5, rate = 8000): Buffer {
  const samples = Math.floor(seconds * rate);
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) {
    data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 12000), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

test("ffmpeg sungguhan: WAV jadi Ogg Opus", { skip: hasFfmpeg ? false : "ffmpeg tidak terpasang" }, async () => {
  const out = await toVoiceNote({ buffer: sineWav(), mimetype: "audio/wav" }, runFfmpeg);
  assert.equal(isOggOpus(out.buffer), true);
});

test("ffmpeg sungguhan: masukan rusak ditolak dengan pesan jelas", { skip: hasFfmpeg ? false : "ffmpeg tidak terpasang" }, async () => {
  await assert.rejects(runFfmpeg(Buffer.from("bukan audio"), FFMPEG_VOICE_ARGS), /ffmpeg gagal/);
});
