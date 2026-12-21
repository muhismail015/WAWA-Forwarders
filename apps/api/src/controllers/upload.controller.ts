import { uploadToR2 } from "../storage/r2.js";
import { detectMediaType, ALLOWED_MIME } from "../storage/media";
import { isVoiceNoteMime, maxBytesFor, normalizeMime } from "../lib/postContent";

const tooLarge = (mime: string, size: number) => {
  const max = maxBytesFor(mime);
  return size > max ? `Ukuran file maksimal ${max / 1024 / 1024} MB untuk jenis ini` : null;
};

// Pesan suara tahap B1 (P22): audio selain ogg/opus belum bisa diputar sebagai voice note.
const audioError = (mime: string) =>
  mime.startsWith("audio/") && !isVoiceNoteMime(mime)
    ? "Untuk sementara pesan suara hanya menerima rekaman suara WhatsApp (.ogg)."
    : null;

export const uploadController = {
  // -------------------------------------------------------------
  // HANDLER UPLOAD SOFTFILE (MULTIPART / FORM-DATA)
  // -------------------------------------------------------------
  async handleFileUpload({ body, set }: any) {
    const file = body.file;

    if (!file) {
      set.status = 400;
      return { error: "File wajib diunggah" };
    }

    const mime = normalizeMime(file.type || "");
    if (!ALLOWED_MIME.includes(mime)) {
      set.status = 400;
      return { error: `Tipe file tidak didukung (${file.type || "tidak diketahui"})` };
    }
    const voiceError = audioError(mime);
    if (voiceError) {
      set.status = 400;
      return { error: voiceError };
    }
    const sizeError = tooLarge(mime, file.size);
    if (sizeError) {
      set.status = 400;
      return { error: sizeError };
    }

    try {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const mediaType = detectMediaType(mime);

      const result = await uploadToR2(buffer, mime, "schedules");

      return {
        status: "success",
        mediaType,
        mediaUrl: result.url,
        mediaKey: result.key,
      };
    } catch (error: any) {
      console.error("[Upload Error]:", error);
      set.status = 500;
      return { error: `Gagal upload ke R2: ${error.message}` };
    }
  },

  // -------------------------------------------------------------
  // HANDLER UPLOAD DARI DIRECT URL INTERNET
  // -------------------------------------------------------------
  async handleUrlUpload({ body, set }: any) {
    const { url } = body;

    if (!url) {
      set.status = 400;
      return { error: "URL wajib diisi" };
    }

    try {
      // Download file dari URL ke memori
      const response = await fetch(url);
      if (!response.ok) {
        set.status = 400;
        return {
          error: `Gagal mengunduh file dari URL (Status: ${response.status})`,
        };
      }

      const mimeType =
        response.headers.get("content-type") || "application/octet-stream";

      // Bersihkan charset/parameter jika ada (contoh: image/jpeg; charset=utf-8)
      const cleanMime = normalizeMime(mimeType);

      if (!ALLOWED_MIME.includes(cleanMime)) {
        set.status = 400;
        return { error: `Format file (${cleanMime}) tidak didukung` };
      }

      const voiceError = audioError(cleanMime);
      if (voiceError) {
        set.status = 400;
        return { error: voiceError };
      }

      const arrayBuffer = await response.arrayBuffer();
      const sizeError = tooLarge(cleanMime, arrayBuffer.byteLength);
      if (sizeError) {
        set.status = 400;
        return { error: sizeError };
      }
      const buffer = Buffer.from(arrayBuffer);
      const mediaType = detectMediaType(cleanMime);

      // Upload ke Cloudflare R2
      const result = await uploadToR2(buffer, cleanMime, "schedules");

      return {
        status: "success",
        mediaType,
        mediaUrl: result.url,
        mediaKey: result.key,
      };
    } catch (error: any) {
      set.status = 500;
      return { error: `Gagal memproses URL: ${error.message}` };
    }
  },
};
