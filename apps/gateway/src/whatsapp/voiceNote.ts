import { spawn } from "node:child_process";

// Pesan suara di channel hanya tampil sebagai voice note Ogg Opus (design.md dashboard §12, P22 B2).
// Rekaman WhatsApp sudah Ogg Opus dan dikirim apa adanya; MP3/M4A/AAC/Ogg Vorbis diubah dengan ffmpeg.

const VOICE_MIME = "audio/ogg; codecs=opus";
const FFMPEG_TIMEOUT_MS = 60_000;

export const FFMPEG_VOICE_ARGS = [
  "-hide_banner",
  "-loglevel", "error",
  "-i", "pipe:0",
  "-vn",
  "-ac", "1",
  "-ar", "48000",
  "-c:a", "libopus",
  "-b:a", "48k",
  "-application", "voip",
  "-f", "ogg", "pipe:1",
];

export type RunFfmpeg = (input: Buffer, args: string[]) => Promise<Buffer>;

// Ogg Opus: halaman pertama diawali "OggS" dan memuat header "OpusHead"
export function isOggOpus(buffer: Buffer): boolean {
  if (buffer.length < 36 || buffer.toString("latin1", 0, 4) !== "OggS") return false;
  return buffer.subarray(0, 128).includes("OpusHead");
}

export async function toVoiceNote(
  media: { buffer: Buffer; mimetype: string },
  run: RunFfmpeg = runFfmpeg,
): Promise<{ buffer: Buffer; mimetype: string }> {
  if (isOggOpus(media.buffer)) return { buffer: media.buffer, mimetype: VOICE_MIME };

  const converted = await run(media.buffer, FFMPEG_VOICE_ARGS);
  if (!isOggOpus(converted)) {
    throw new Error("Hasil konversi audio bukan Ogg Opus.");
  }
  return { buffer: converted, mimetype: VOICE_MIME };
}

export function runFfmpeg(input: Buffer, args: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffmpeg", args, { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    let err = "";
    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      reject(new Error(`ffmpeg gagal: tidak selesai dalam ${FFMPEG_TIMEOUT_MS / 1000} detik`));
    }, FFMPEG_TIMEOUT_MS);

    proc.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    proc.stderr.on("data", (chunk: Buffer) => {
      err = (err + chunk.toString()).slice(-500);
    });
    proc.on("error", (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(
        new Error(e.code === "ENOENT" ? "ffmpeg gagal: ffmpeg tidak terpasang di server" : `ffmpeg gagal: ${e.message}`),
      );
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.concat(out));
      else reject(new Error(`ffmpeg gagal (kode ${code}): ${err.trim() || "tanpa pesan"}`));
    });
    // ffmpeg bisa menutup stdin lebih dulu saat masukan rusak; error EPIPE diabaikan, kode keluar yang dipakai
    proc.stdin.on("error", () => {});
    proc.stdin.end(input);
  });
}
