import type { Metadata } from "next";
import { PreviewProviders } from "./providers";
import { pageMeta, SITE_NAME } from "@/lib/site";

const meta = pageMeta({
  title: "Preview dashboard",
  description:
    "Coba dashboard WAWA Scheduler dengan data contoh, tanpa login. Tidak ada yang tersimpan atau dikirim ke WhatsApp.",
  path: "/preview",
});

// Judul halaman anak: "Jadwal Postingan · Preview · WAWA Scheduler"
export const metadata: Metadata = {
  ...meta,
  title: { default: "Preview dashboard", template: `%s · Preview · ${SITE_NAME}` },
};

export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return <PreviewProviders>{children}</PreviewProviders>;
}
