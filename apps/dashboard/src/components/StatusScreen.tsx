import type { ReactNode } from "react";
import { HeroBubbles } from "@/components/HeroBubbles";
import { LogoLockup } from "@/components/logo";

// Layar penuh untuk 404 dan error: latar hijau + gelembung chat yang sama dengan hero login,
// isi di panel 90% buram agar teks tetap terbaca walau gelembung lewat di belakangnya.
// Tanpa hook, jadi bisa dipakai server component (404) maupun client component (error).
export function StatusScreen({
  code,
  title,
  children,
  actions,
  footnote,
}: {
  code: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  footnote?: ReactNode;
}) {
  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-linear-to-br from-emerald-950 via-emerald-800 to-teal-700 px-4 py-16">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20">
        <div className="absolute -left-24 -bottom-24 h-80 w-80 rounded-full bg-teal-300/20 blur-2xl lg:h-112 lg:w-112" />
      </div>
      <HeroBubbles />

      <div className="w-full max-w-xl rounded-2xl border border-white/40 bg-surface/90 p-8 text-center shadow-xl shadow-emerald-950/30 backdrop-blur-sm dark:border-white/10 sm:p-10">
        <div className="flex justify-center">
          <LogoLockup layout="landscape" variant="tile" showTagline={false} />
        </div>
        <p className="mt-8 text-6xl font-bold tabular-nums tracking-tight text-accent-fg">
          {code}
        </p>
        <h1 className="mt-2 text-xl font-semibold text-fg">{title}</h1>
        <div className="mx-auto mt-2 max-w-sm text-sm text-fg-soft">{children}</div>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row [&>*]:min-h-11 sm:[&>*]:whitespace-nowrap">
          {actions}
        </div>
        {footnote && <div className="mt-6 text-xs text-muted">{footnote}</div>}
      </div>
    </main>
  );
}
