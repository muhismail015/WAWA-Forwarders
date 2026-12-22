import type { Metadata } from "next";
import { pageMeta } from "@/lib/site";

export { default } from "../../dashboard/account/page";

export const metadata: Metadata = pageMeta({
  title: "Akun",
  description: "Profil dan peran akun di dashboard WAWA Scheduler, versi contoh.",
  path: "/preview/account",
});
