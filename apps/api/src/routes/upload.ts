import { Elysia, t } from "elysia";
import { authPlugin } from "../config/firebase/auth-plugin";
import { uploadToR2 } from "../storage/r2.js";
import { detectMediaType, ALLOWED_MIME } from "../storage/media";

export const uploadRoutes = new Elysia({ prefix: "/api/upload" })
  .use(authPlugin)
  .post(
    "/",
    async ({ body, set }) => {
      const file = body.file;

      if (!file) {
        set.status = 400;
        return { error: "File wajib diunggah" };
      }
      if (!ALLOWED_MIME.includes(file.type)) {
        set.status = 400;
        return { error: "Tipe file tidak didukung" };
      }

      try {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const mediaType = detectMediaType(file.type);

        const result = await uploadToR2(buffer, file.type, "schedules");

        return {
          status: "success",
          mediaType,
          mediaUrl: result.url,
          mediaKey: result.key,
        };
      } catch (error: any) {
        console.error("[Upload Error]:", error); // Cetak ke terminal server biar gampang debug
        set.status = 500;
        return { error: `Gagal upload ke R2: ${error.message}` };
      }
    },
    {
      body: t.Object({
        // limit 50MB, samain dgn batas lama
        file: t.File({ maxSize: "50m" }),
      }),
    },
  )
  .post(
    "/url",
    async ({ body, set }) => {
      const { url } = body;

      if (!url) {
        set.status = 400;
        return { error: "URL wajib diisi" };
      }

      try {
        // Download file dari URL internet ke memori
        const response = await fetch(url);
        if (!response.ok) {
          set.status = 400;
          return {
            error: `Gagal mengunduh file dari URL (Status: ${response.status})`,
          };
        }

        const mimeType =
          response.headers.get("content-type") || "application/octet-stream";

        // Bersihkan tipe mime jika ada charset/parameter tambahan (contoh: image/jpeg; charset=utf-8)
        const cleanMime = mimeType.split(";")[0].trim();

        if (!ALLOWED_MIME.includes(cleanMime)) {
          set.status = 400;
          return { error: `Format file (${cleanMime}) tidak didukung` };
        }

        const arrayBuffer = await response.arrayBuffer();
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
    {
      body: t.Object({
        url: t.String(),
      }),
    },
  );
