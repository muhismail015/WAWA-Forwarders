import { useId } from "react";

// Logo WAWA: dua gelembung chat yang saling menyambung ("WA to WA").
// Desain & varian: apps/dashboard/design.md §7.A.

export const BACK =
  "M25 19h8a7 7 0 0 1 7 7v3a7 7 0 0 1-4 6.3V41l-6-5h-5a7 7 0 0 1-7-7v-3a7 7 0 0 1 7-7z";
export const FRONT =
  "M15 10h8a7 7 0 0 1 7 7v3a7 7 0 0 1-7 7h-5l-6 5.5v-5.9A7 7 0 0 1 8 20v-3a7 7 0 0 1 7-7z";

type Tone = "auto" | "onDark";

const BARE_COLORS: Record<Tone, { front: string; back: string }> = {
  // Di atas surface: mengikuti mode terang/gelap.
  auto: {
    front: "fill-emerald-600 dark:fill-emerald-400",
    back: "fill-emerald-300 dark:fill-emerald-200",
  },
  // Di atas latar gelap/hijau tua (sidebar, panel login).
  onDark: { front: "fill-white", back: "fill-emerald-200" },
};

export function LogoMark({
  variant = "tile",
  size = 32,
  tone = "auto",
  className = "",
  decorative = false,
}: {
  variant?: "tile" | "bare";
  size?: number;
  tone?: Tone;
  className?: string;
  /** true bila teks "WAWA Scheduler" sudah tampil di sebelahnya (lockup). */
  decorative?: boolean;
}) {
  // Celah antar gelembung dibuat dengan mask (transparan), jadi cocok di latar apa pun.
  const maskId = `wawa-gap-${useId().replace(/:/g, "")}`;
  const tile = variant === "tile";
  const colors = tile
    ? { front: "fill-white", back: "fill-emerald-200" }
    : BARE_COLORS[tone];

  return (
    <svg
      {...(decorative
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": "WAWA Scheduler" })}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48">
          <rect width="48" height="48" fill="white" />
          <path
            d={FRONT}
            transform="translate(0 -1.5)"
            fill="black"
            stroke="black"
            strokeWidth={3}
            strokeLinejoin="round"
          />
        </mask>
      </defs>
      {tile && <rect width="48" height="48" rx="12" className="fill-emerald-600" />}
      <g mask={`url(#${maskId})`}>
        <path d={BACK} transform="translate(0 -1.5)" className={colors.back} />
      </g>
      <path d={FRONT} transform="translate(0 -1.5)" className={colors.front} />
    </svg>
  );
}

export function LogoLockup({
  layout,
  variant = "tile",
  tone = "auto",
  showTagline = true,
  size = "md",
}: {
  layout: "landscape" | "portrait";
  variant?: "tile" | "bare";
  tone?: Tone;
  showTagline?: boolean;
  /** Hanya untuk landscape: "lg" dipakai di hero login desktop. */
  size?: "md" | "lg";
}) {
  const main = tone === "onDark" ? "text-white" : "text-fg";
  const sub = tone === "onDark" ? "text-white/75" : "text-muted";

  if (layout === "portrait") {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <LogoMark variant={variant} tone={tone} size={72} decorative />
        <div className="flex flex-col items-center">
          <span className={`text-3xl font-bold tracking-wider ${main}`}>WAWA</span>
          <span className={`text-sm font-medium uppercase tracking-[0.24em] ${sub}`}>
            Scheduler
          </span>
          {showTagline && (
            <span className={`mt-1.5 text-[10px] tracking-wide ${sub}`}>
              Part of WAWA-Forwarder
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`flex min-w-0 items-center ${size === "lg" ? "gap-3" : "gap-2.5"}`}>
      <LogoMark variant={variant} tone={tone} size={size === "lg" ? 44 : 32} decorative />
      <div className="flex min-w-0 flex-col leading-tight">
        <span className={`truncate ${size === "lg" ? "text-xl" : "text-base"}`}>
          <span className={`font-bold tracking-wide ${main}`}>WAWA</span>{" "}
          <span className={`font-medium ${sub}`}>Scheduler</span>
        </span>
        {showTagline && (
          <span className={`truncate ${size === "lg" ? "text-xs" : "text-[11px]"} ${sub}`}>
            Part of WAWA-Forwarder
          </span>
        )}
      </div>
    </div>
  );
}
