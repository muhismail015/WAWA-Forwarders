import type { Metadata } from "next";
import { pageMeta } from "@/lib/site";

export { default } from "../../dashboard/whitelist/page";

export const metadata: Metadata = pageMeta({
  title: "Whitelist Email",
  description: "Kelola email yang boleh masuk ke dashboard, dengan data contoh.",
  path: "/preview/whitelist",
});
