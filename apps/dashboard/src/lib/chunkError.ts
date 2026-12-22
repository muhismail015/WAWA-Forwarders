// Error karena potongan JS hilang (design.md §14 / P24 C). Terjadi saat tab masih memakai
// HTML versi lama sementara deploy baru sudah mengganti file JS-nya. Render ulang dengan
// unstable_retry() memakai file yang sama sehingga gagal lagi; yang menolong hanya muat ulang penuh.

const CHUNK_ERROR = /ChunkLoadError|Loading (CSS )?chunk|Failed to load chunk|dynamically imported module/i;
const RELOAD_KEY = "wawa-chunk-reload";
// Muat ulang otomatis paling sering sekali per menit, supaya tidak berputar bila penyebabnya lain
const RELOAD_GAP_MS = 60_000;

export function isChunkError(error: { name?: string; message?: string } | null | undefined): boolean {
  return !!error && CHUNK_ERROR.test(`${error.name ?? ""} ${error.message ?? ""}`);
}

export function shouldAutoReload(lastReloadAt: number | null, now: number): boolean {
  return lastReloadAt === null || now - lastReloadAt > RELOAD_GAP_MS;
}

// Dipanggil error boundary: muat ulang sekali untuk error potongan JS. true = sedang memuat ulang.
export function reloadOnChunkError(error: Error): boolean {
  if (!isChunkError(error)) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY)) || null;
    if (!shouldAutoReload(last, Date.now())) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // sessionStorage diblokir: tanpa penanda, muat ulang otomatis bisa berulang, jadi dilewati
    return false;
  }
  window.location.reload();
  return true;
}
