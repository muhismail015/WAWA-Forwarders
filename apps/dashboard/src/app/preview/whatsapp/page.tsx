import type { Metadata } from "next";
import { pageMeta } from "@/lib/site";

export { default } from "../../dashboard/whatsapp/page";

export const metadata: Metadata = pageMeta({
  title: "Koneksi WhatsApp",
  description: "Simulasi menautkan dan memantau nomor WhatsApp bot dengan QR atau kode pairing. Tidak menyentuh WhatsApp sungguhan.",
  path: "/preview/whatsapp",
});
