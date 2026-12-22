import type { Metadata } from "next";
import { pageMeta } from "@/lib/site";

export const metadata: Metadata = pageMeta({
  title: "Masuk",
  description:
    "Masuk dengan akun Google yayasan untuk menjadwalkan postingan ke saluran WhatsApp, atau coba dulu lewat Preview Dashboard.",
  path: "/login",
});

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
