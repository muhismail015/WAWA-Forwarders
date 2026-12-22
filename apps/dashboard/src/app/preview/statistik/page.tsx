import type { Metadata } from "next";
import { pageMeta } from "@/lib/site";

export { default } from "../../dashboard/statistik/page";

export const metadata: Metadata = pageMeta({
  title: "Statistik",
  description: "Pengikut, tayangan, dan reaksi saluran contoh dalam 90 hari.",
  path: "/preview/statistik",
});
