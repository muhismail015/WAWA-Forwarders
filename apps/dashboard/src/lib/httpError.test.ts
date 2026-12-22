import { describe, expect, test } from "bun:test";
import {
  ApiError,
  apiErrorMessage,
  describeFetchError,
  errorFromResponse,
} from "./httpError";

describe("apiErrorMessage", () => {
  test("4xx memakai pesan server bila ada", () => {
    expect(apiErrorMessage(403, "Hanya pembuat jadwal yang bisa mengubahnya.")).toBe(
      "Hanya pembuat jadwal yang bisa mengubahnya.",
    );
  });

  test("4xx tanpa pesan server memakai pesan per status", () => {
    expect(apiErrorMessage(401)).toBe("Sesi Anda berakhir. Keluar lalu masuk lagi.");
    expect(apiErrorMessage(404, "  ")).toBe("Data tidak ditemukan, mungkin sudah dihapus.");
    expect(apiErrorMessage(429)).toContain("Terlalu banyak permintaan");
  });

  test("5xx tidak pernah menampilkan pesan server", () => {
    expect(apiErrorMessage(500, "TypeError: x is undefined")).toBe(
      "Server sedang bermasalah. Coba lagi beberapa saat.",
    );
    expect(apiErrorMessage(507)).toBe("Server sedang bermasalah. Coba lagi beberapa saat.");
  });

  test("502, 503, 504 berarti API tidak terjangkau", () => {
    for (const s of [502, 503, 504]) {
      expect(apiErrorMessage(s)).toContain("tidak bisa dihubungi");
    }
  });

  test("status lain menyebut kodenya", () => {
    expect(apiErrorMessage(418)).toBe("Permintaan gagal (kode 418).");
  });
});

describe("errorFromResponse", () => {
  test("membaca field error dari body JSON", async () => {
    const res = new Response(JSON.stringify({ error: "File media wajib diunggah." }), {
      status: 400,
    });
    const err = await errorFromResponse(res);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(400);
    expect(err.message).toBe("File media wajib diunggah.");
  });

  test("body bukan JSON tetap menghasilkan pesan per status", async () => {
    const err = await errorFromResponse(new Response("<html>Bad gateway</html>", { status: 502 }));
    expect(err.message).toContain("tidak bisa dihubungi");
  });
});

describe("describeFetchError", () => {
  test("timeout", () => {
    expect(describeFetchError(new DOMException("t", "TimeoutError"))).toBe(
      "Server tidak merespons. Coba lagi sebentar.",
    );
  });

  test("jaringan putus", () => {
    expect(describeFetchError(new TypeError("Failed to fetch"))).toBe(
      "Tidak ada koneksi ke server. Periksa internet Anda.",
    );
  });

  test("ApiError diteruskan apa adanya", () => {
    expect(describeFetchError(new ApiError(403, "Anda tidak punya izin untuk tindakan ini."))).toBe(
      "Anda tidak punya izin untuk tindakan ini.",
    );
  });

  test("nilai bukan Error", () => {
    expect(describeFetchError("x")).toBe("Terjadi kesalahan yang tidak terduga.");
  });
});
