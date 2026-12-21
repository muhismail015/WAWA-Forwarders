"use client";

import { useEffect } from "react";
import Link from "next/link";
import { outlineButton, primaryButton } from "@/components/buttonStyles";
import { AlertIcon, HomeIcon } from "@/components/icons";
import { useOnline } from "@/hooks/useOnline";

// Error di halaman dashboard: tampil di area konten saja, sidebar dan header tetap bisa dipakai.
export default function DashboardError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  const online = useOnline();

  useEffect(() => {
    console.error("[Dashboard] Error halaman:", error);
  }, [error]);

  return (
    <section className="mx-auto mt-8 max-w-lg rounded-xl border border-line bg-surface p-6 text-center sm:p-8">
      <title>Terjadi kesalahan · WAWA Scheduler</title>
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
        <AlertIcon className="h-6 w-6" />
      </span>
      <h1 className="mt-4 text-lg font-semibold text-fg">
        {online ? "Halaman ini gagal dimuat" : "Koneksi internet terputus"}
      </h1>
      <p className="mt-2 text-sm text-fg-soft">
        {online
          ? "Terjadi kesalahan saat menampilkan halaman. Coba lagi, atau pindah ke halaman lain lewat menu."
          : "Periksa Wi-Fi atau data seluler Anda, lalu tekan Coba lagi."}
      </p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row [&>*]:min-h-11">
        <button type="button" onClick={() => unstable_retry()} className={primaryButton}>
          Coba lagi
        </button>
        <Link href="/dashboard" className={outlineButton}>
          <HomeIcon className="h-4 w-4" />
          Ke Ringkasan
        </Link>
      </div>
      {error.digest && (
        <p className="mt-6 text-xs text-muted">
          Kode error: <span className="font-mono">{error.digest}</span>
        </p>
      )}
    </section>
  );
}
