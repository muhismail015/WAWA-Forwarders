import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeSync } from "@/components/ThemeMenu";
import { AppToaster } from "@/components/AppToaster";
import { BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });
export const metadata: Metadata = {
  title: "WAWA Scheduler",
  description:
    "Jadwalkan postingan teks, foto, video, polling, dan audio ke saluran WhatsApp Indah Berbagi Foundation.",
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
        {/* Ekstensi Dark Reader: halaman ini sudah punya mode gelap, jangan ditimpa */}
        <meta name="darkreader-lock" />
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body
        className={`${inter.className} bg-page text-fg`}
        suppressHydrationWarning
      >
        <ThemeSync />
        <AuthProvider>{children}</AuthProvider>
        <AppToaster />
      </body>
    </html>
  );
}
