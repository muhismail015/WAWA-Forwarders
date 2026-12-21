import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeSync } from "@/components/ThemeMenu";
import { BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });
export const metadata: Metadata = {
  title: "WAWA Scheduler",
  description:
    "Jadwalkan postingan teks, gambar, dan video ke saluran WhatsApp Indah Berbagi Foundation.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // Skrip <head> memasang kelas "dark" dan data-sidebar sebelum hidrasi.
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body
        className={`${inter.className} bg-page text-fg`}
        suppressHydrationWarning
      >
        <ThemeSync />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
