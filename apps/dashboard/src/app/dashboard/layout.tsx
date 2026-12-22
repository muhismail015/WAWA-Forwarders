import DashboardShell from "@/components/DashboardShell";

// Kerangka dashboard dipakai bersama dengan mode preview /preview (design.md §16 / P26)
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
