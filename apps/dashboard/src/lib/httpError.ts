// Pesan error API yang bisa dibaca staf, menggantikan "HTTP 500" mentah.

const STATUS_MESSAGE: Record<number, string> = {
  400: "Data yang dikirim tidak valid.",
  401: "Sesi Anda berakhir. Keluar lalu masuk lagi.",
  403: "Anda tidak punya izin untuk tindakan ini.",
  404: "Data tidak ditemukan, mungkin sudah dihapus.",
  409: "Data sudah berubah. Muat ulang halaman lalu coba lagi.",
  413: "Berkas terlalu besar.",
  415: "Jenis berkas tidak didukung.",
  422: "Data yang dikirim tidak valid.",
  429: "Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.",
  500: "Server sedang bermasalah. Coba lagi beberapa saat.",
};

const UNREACHABLE =
  "Server API sedang tidak bisa dihubungi atau sedang dimulai ulang. Coba lagi sebentar.";

// 4xx: pesan dari server lebih spesifik (sudah berbahasa Indonesia), jadi dipakai bila ada.
// 5xx: selalu pesan umum, supaya detail internal server tidak tampil ke staf.
export function apiErrorMessage(status: number, serverMessage?: string | null): string {
  const fromServer = serverMessage?.trim();
  if (status >= 400 && status < 500 && fromServer) return fromServer;
  if (status === 502 || status === 503 || status === 504) return UNREACHABLE;
  if (STATUS_MESSAGE[status]) return STATUS_MESSAGE[status];
  if (status >= 500) return STATUS_MESSAGE[500];
  return `Permintaan gagal (kode ${status}).`;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// Baca body error API ({ error: "..." }) lalu ubah jadi ApiError dengan pesan yang ramah.
export async function errorFromResponse(res: Response): Promise<ApiError> {
  const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
  const serverMessage = typeof body?.error === "string" ? body.error : null;
  return new ApiError(res.status, apiErrorMessage(res.status, serverMessage));
}

export function describeFetchError(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return "Server tidak merespons. Coba lagi sebentar.";
    }
    // fetch() melempar TypeError bila jaringan putus atau server tidak bisa dijangkau
    if (err.name === "TypeError") {
      return "Tidak ada koneksi ke server. Periksa internet Anda.";
    }
    return err.message;
  }
  return "Terjadi kesalahan yang tidak terduga.";
}
