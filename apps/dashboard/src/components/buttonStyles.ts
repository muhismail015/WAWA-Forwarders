// Kelas tombol bersama. Sengaja di modul tanpa "use client": server component (404, error)
// yang mengimpor string dari modul client hanya mendapat referensi client, bukan teks kelasnya.

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-line-strong disabled:text-muted aria-busy:cursor-wait aria-busy:bg-accent aria-busy:text-on-accent aria-busy:opacity-85";

// Tombol garis: aksi kedua di samping primaryButton.
export const outlineButton =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-accent bg-surface px-4 py-2 text-sm font-semibold text-accent-fg transition hover:bg-emerald-50 active:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:hover:bg-emerald-950/40 dark:active:bg-emerald-950/70";

// Tombol kecil di baris daftar (Edit, Hapus, Kirim ulang).
export const rowButton =
  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60 aria-busy:cursor-wait";
