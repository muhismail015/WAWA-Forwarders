import type { Metadata } from "next";
import { privateMeta } from "@/lib/site";

export const metadata: Metadata = privateMeta("Jadwal Postingan");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
