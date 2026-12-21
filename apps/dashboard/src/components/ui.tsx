"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { STATUS_LABEL, type ScheduleStatus } from "@/lib/schedules";
import Image from "next/image";
import { CloseIcon, CoffeeIcon } from "./icons";
import { LogoMark } from "./logo";

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-fg sm:text-2xl">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-muted">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Card({
  title,
  description,
  action,
  children,
  className = "",
  bodyClassName = "p-4 sm:p-6",
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-line bg-surface ${className}`}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
          <div>
            {title && (
              <h2 className="text-base font-semibold text-fg">{title}</h2>
            )}
            {description && (
              <p className="mt-0.5 text-xs text-muted">{description}</p>
            )}
          </div>
          {action}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function StatusBadge({ status }: { status: ScheduleStatus }) {
  const label = STATUS_LABEL[status] ?? STATUS_LABEL.failed;
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${label.className}`}
    >
      {label.text}
    </span>
  );
}

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-line-strong disabled:text-muted aria-busy:cursor-wait aria-busy:bg-accent aria-busy:text-on-accent aria-busy:opacity-85";

// Tombol kecil di baris daftar (Edit, Hapus, Kirim ulang).
export const rowButton =
  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60 aria-busy:cursor-wait";

export const inputClass =
  "w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-fg placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:bg-surface-muted disabled:text-muted";

export const labelClass = "mb-1.5 block text-sm font-medium text-fg-soft";

export type Notice = { type: "success" | "error"; text: string };

// Notifikasi kecil yang hilang sendiri setelah 5 detik
export function useNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const dismiss = useCallback(() => setNotice(null), []);
  return { notice, show: setNotice, dismiss };
}

export function Toast({
  notice,
  onClose,
}: {
  notice: Notice | null;
  onClose: () => void;
}) {
  if (!notice) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-x-4 bottom-4 z-50 flex items-start gap-3 rounded-lg border bg-surface px-4 py-3 text-sm shadow-lg sm:inset-x-auto sm:right-6 sm:bottom-6 sm:max-w-sm ${
        notice.type === "success"
          ? "border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
          : "border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
      }`}
    >
      <span className="flex-1">{notice.text}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Tutup notifikasi"
        className="text-muted hover:text-fg-soft"
      >
        <CloseIcon className="h-4 w-4" />
      </button>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  retrying = false,
}: {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300 sm:flex-row sm:items-center sm:justify-between"
    >
      <span>{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          aria-busy={retrying}
          className="inline-flex items-center gap-1.5 self-start rounded-md font-semibold underline underline-offset-2 hover:text-rose-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:cursor-wait disabled:no-underline sm:self-auto dark:hover:text-rose-100 dark:focus-visible:outline-rose-300"
        >
          {retrying && <Spinner />}
          {retrying ? "Memuat ulang..." : "Coba lagi"}
        </button>
      )}
    </div>
  );
}

// Blok abu-abu berdenyut yang meniru bentuk isi saat data pertama dimuat.
// Bungkus grupnya dengan <LoadingRegion> supaya pembaca layar tahu sedang memuat.
export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none ${className}`}
    />
  );
}

export function LoadingRegion({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div role="status" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

// Lingkaran berputar untuk tombol yang sedang menunggu API.
export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 animate-spin motion-reduce:animate-none ${className}`}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="3"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Layar penuh saat sesi login diperiksa / sedang dialihkan (belum ada isi untuk di-skeleton-kan).
export function PageLoader({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-page">
      <LogoMark variant="bare" size={40} decorative />
      <p role="status" className="flex items-center gap-2 text-sm text-muted">
        <Spinner />
        {label}
      </p>
    </div>
  );
}

export const AUTHOR_NAME = "Muh. Ismail";
export const AUTHOR_URL = "https://github.com/muhismail015";

// Kredit pembuat di footer: "by Muh. Ismail with <kopi>". tone "onDark" untuk hero hijau login.
export function Credits({
  tone = "auto",
  className = "",
}: {
  tone?: "auto" | "onDark";
  className?: string;
}) {
  const link =
    tone === "onDark"
      ? "text-white underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      : "text-fg-soft underline-offset-2 hover:text-fg hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
  return (
    <p className={className}>
      by{" "}
      <a
        href={AUTHOR_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={`rounded-sm font-medium ${link}`}
      >
        {AUTHOR_NAME}
      </a>{" "}
      with{" "}
      <CoffeeIcon className="inline-block h-3.5 w-3.5 -translate-y-px align-middle" />
      <span className="sr-only">kopi</span>
    </p>
  );
}

// Foto akun Google, atau inisial nama/email kalau foto tidak ada (jadwal lama, akun tanpa foto).
export function UserAvatar({
  photoURL,
  name,
  email,
  size,
}: {
  photoURL: string | null | undefined;
  name?: string | null;
  email?: string | null;
  size: number;
}) {
  if (photoURL) {
    return (
      <Image
        width={size}
        height={size}
        src={photoURL}
        alt=""
        referrerPolicy="no-referrer"
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  const initial = (name || email || "?").trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-on-accent"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.round(size * 0.42)),
      }}
    >
      {initial}
    </span>
  );
}
