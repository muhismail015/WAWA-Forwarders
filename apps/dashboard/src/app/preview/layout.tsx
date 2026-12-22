import type { Metadata } from "next";
import { PreviewProviders } from "./providers";

export const metadata: Metadata = {
  title: "Preview · WAWA Scheduler",
  description: "Coba dashboard WAWA Scheduler dengan data contoh, tanpa login. Tidak ada yang dikirim ke WhatsApp.",
};

export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return <PreviewProviders>{children}</PreviewProviders>;
}
