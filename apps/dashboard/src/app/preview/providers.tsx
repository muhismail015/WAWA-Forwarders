"use client";

import DashboardShell from "@/components/DashboardShell";
import { DemoAuthProvider } from "@/context/AuthContext";
import { PreviewContext, type PreviewMode } from "@/context/PreviewContext";

const PREVIEW: PreviewMode = { demo: true, basePath: "/preview" };

// Mode preview: akun contoh + data contoh di browser, tanpa login dan tanpa API (design.md §16 / P26)
export function PreviewProviders({ children }: { children: React.ReactNode }) {
  return (
    <PreviewContext.Provider value={PREVIEW}>
      <DemoAuthProvider>
        <DashboardShell>{children}</DashboardShell>
      </DemoAuthProvider>
    </PreviewContext.Provider>
  );
}
