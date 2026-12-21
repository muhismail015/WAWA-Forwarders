"use client";

import { useEffect } from "react";
import Link from "next/link";
import { StatusScreen } from "@/components/StatusScreen";
import { outlineButton, primaryButton } from "@/components/buttonStyles";
import { HomeIcon } from "@/components/icons";
import { useOnline } from "@/hooks/useOnline";

// Error tak terduga di halaman mana pun di luar dashboard (login, beranda).
// Error di dalam /dashboard ditangani app/dashboard/error.tsx agar sidebar tetap ada.
export default function RootError({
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
    <>
      <title>Terjadi kesalahan · WAWA Scheduler</title>
      <StatusScreen
        code={online ? "500" : "Offline"}
        title={online ? "Terjadi kesalahan" : "Koneksi internet terputus"}
        actions={
          <>
            <button type="button" onClick={() => unstable_retry()} className={primaryButton}>
              Coba lagi
            </button>
            <Link href="/" className={outlineButton}>
              <HomeIcon className="h-4 w-4" />
              Kembali ke dashboard
            </Link>
          </>
        }
        footnote={
          error.digest && (
            <>
              Kode error: <span className="font-mono">{error.digest}</span>
            </>
          )
        }
      >
        {online
          ? `Halaman ini gagal ditampilkan. Coba lagi sebentar. Kalau masih gagal, hubungi admin${error.digest ? " dan sertakan kode error di bawah" : ""}.`
          : "Periksa Wi-Fi atau data seluler Anda, lalu tekan Coba lagi."}
      </StatusScreen>
    </>
  );
}
