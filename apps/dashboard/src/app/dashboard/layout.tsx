import type { Metadata } from "next";
import { privateMeta } from "@/lib/site";
import DashboardShell from "@/components/DashboardShell";

// Kerangka dashboard dipakai bersama dengan mode preview /preview (design.md §16 / P26)
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}

// Halaman di balik login: tidak diindeks. Judul anak diatur layout.tsx tiap segmen.
export const metadata: Metadata = privateMeta("Ringkasan");
