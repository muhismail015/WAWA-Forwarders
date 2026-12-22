import type { Metadata } from "next";
import { pageMeta } from "@/lib/site";

export { default } from "../../dashboard/schedule/page";

export const metadata: Metadata = pageMeta({
  title: "Jadwal Postingan",
  description: "Siapkan postingan teks, foto, video, polling, atau pesan suara dan lihat pratinjaunya di layar HP.",
  path: "/preview/schedule",
});
