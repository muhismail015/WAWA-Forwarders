import type { Metadata } from "next";
import Link from "next/link";
import { StatusScreen } from "@/components/StatusScreen";
import { outlineButton, primaryButton } from "@/components/buttonStyles";
import { CalendarIcon, HomeIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Halaman tidak ditemukan",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <StatusScreen
      code="404"
      title="Halaman tidak ditemukan"
      actions={
        <>
          {/* "/" mengarahkan ke Ringkasan bila sudah login, ke halaman login bila belum */}
          <Link href="/" className={primaryButton}>
            <HomeIcon className="h-4 w-4" />
            Kembali ke dashboard
          </Link>
          <Link href="/dashboard/schedule" className={outlineButton}>
            <CalendarIcon className="h-4 w-4" />
            Buka Jadwal Postingan
          </Link>
        </>
      }
    >
      Alamat ini tidak ada atau sudah dipindah. Periksa lagi tautannya, atau
      kembali ke dashboard.
    </StatusScreen>
  );
}
