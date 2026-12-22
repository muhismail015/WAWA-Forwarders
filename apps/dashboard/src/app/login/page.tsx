"use client";

import {
  useAuth,
  ALLOWED_DOMAIN,
  type AuthError,
} from "@/context/AuthContext";
import { HeroBubbles } from "@/components/HeroBubbles";
import { LogoLockup } from "@/components/logo";
import { Credits, PageLoader, Spinner } from "@/components/ui";
import { outlineButton } from "@/components/buttonStyles";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

function describeAuthError(error: AuthError): { title: string; body: string } {
  const email = error.email ?? "Akun ini";
  switch (error.code) {
    case "domain":
      return {
        title: "Akun ini tidak bisa dipakai",
        body: `${email} bukan akun @${ALLOWED_DOMAIN}. Masuk lagi dengan akun yayasan.`,
      };
    case "not_whitelisted":
      return {
        title: "Email belum terdaftar",
        body: `${email} belum punya akses. Minta admin menambahkannya di menu Whitelist Email, lalu masuk lagi.`,
      };
    case "check_failed":
      return {
        title: "Akses belum bisa diperiksa",
        body: "Server tidak merespons saat memeriksa akses Anda. Coba lagi dalam beberapa saat.",
      };
    case "revoked":
      return {
        title: "Akses Anda dicabut",
        body: `Admin menghapus ${email} dari whitelist. Hubungi admin kalau ini keliru.`,
      };
    case "popup_blocked":
      return {
        title: "Popup login diblokir",
        body: "Browser memblokir jendela login Google. Izinkan popup untuk situs ini, lalu coba lagi.",
      };
    default:
      return {
        title: "Login gagal",
        body: error.detail || "Terjadi kesalahan saat login. Coba lagi.",
      };
  }
}

function BrandMark() {
  // Lockup mendatar bertile, sama dengan sidebar; versi besar di desktop.
  return (
    <div className="self-start">
      <div className="lg:hidden">
        <LogoLockup layout="landscape" variant="tile" tone="onDark" />
      </div>
      <div className="hidden lg:block">
        <LogoLockup layout="landscape" variant="tile" tone="onDark" size="lg" />
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const { user, loading, signingIn, authError, clearAuthError, loginWithGoogle } =
    useAuth();
  const router = useRouter();

  // JIKA USER SUDAH LOGIN & DI-WHITELIST, OTOMATIS REDIRECT KE DASHBOARD
  useEffect(() => {
    if (!loading && user) {
      router.replace("/dashboard");
    }
  }, [user, loading, router]);

  if (loading || user) {
    return (
      <PageLoader
        label={user ? "Membuka dashboard..." : "Memeriksa sesi login..."}
      />
    );
  }

  const error = authError ? describeAuthError(authError) : null;

  return (
    <div className="flex min-h-screen flex-col bg-surface lg:flex-row">
      {/* HERO: header di mobile, setengah layar kiri di desktop */}
      <aside className="relative isolate flex flex-col justify-between gap-10 overflow-hidden bg-linear-to-br from-emerald-950 via-emerald-800 to-teal-700 px-6 py-8 text-white sm:px-10 lg:min-h-screen lg:w-1/2 lg:p-12">
        {/* Cahaya diam di pojok + gelembung chat yang melayang */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-teal-300/20 blur-2xl lg:h-112 lg:w-112" />
        </div>
        <HeroBubbles />

        <BrandMark />

        <div className="max-w-xl">
          <h1 className="text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
            Tulis sekarang,
            <br />
            tayang nanti.
          </h1>
          <p className="mt-4 text-base text-emerald-50/90 lg:text-lg">
            Penjadwal postingan saluran WhatsApp.
          </p>
        </div>

        <Credits tone="onDark" className="hidden text-xs text-emerald-50/80 lg:block" />
      </aside>

      {/* FORM LOGIN */}
      <main className="flex flex-1 items-start justify-center px-6 py-10 sm:px-10 lg:w-1/2 lg:items-center lg:py-12">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-bold text-fg">Masuk</h2>
          <p className="mt-2 text-sm text-fg-soft">
            Gunakan akun Google{" "}
            <strong className="font-semibold text-fg">
              @{ALLOWED_DOMAIN}
            </strong>{" "}
            yang sudah terdaftar.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-6 rounded-lg border border-rose-200 bg-rose-50 p-4 dark:border-rose-800 dark:bg-rose-950/40 text-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-rose-800 dark:text-rose-200">{error.title}</p>
                <button
                  type="button"
                  onClick={clearAuthError}
                  aria-label="Tutup pesan"
                  className="text-rose-700 hover:text-rose-900 dark:text-rose-300 dark:hover:text-rose-100"
                >
                  ✕
                </button>
              </div>
              <p className="mt-1 text-rose-700 dark:text-rose-300">{error.body}</p>
            </div>
          )}

          <button
            type="button"
            onClick={loginWithGoogle}
            disabled={signingIn}
            aria-busy={signingIn}
            className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg border border-line-strong bg-surface px-5 py-3 text-sm font-semibold text-fg transition hover:border-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-wait disabled:bg-surface-muted"
          >
            {signingIn ? <Spinner className="h-5 w-5 text-muted" /> : <GoogleIcon />}
            {signingIn ? "Memproses login..." : "Masuk dengan Google"}
          </button>

          {/* Mode preview publik (design.md §16 / P26): data contoh, tanpa login */}
          <Link href="/preview" className={`${outlineButton} mt-3 min-h-11 w-full`}>
            Preview Dashboard
          </Link>

          <p className="mt-6 text-xs leading-relaxed text-muted">
            Belum punya akses? Minta admin menambahkan email Anda ke
            whitelist. Akses hanya untuk staf dan pengurus Yayasan Indah
            Berbagi.
          </p>

          <Credits className="mt-10 text-xs text-muted lg:hidden" />
        </div>
      </main>
    </div>
  );
}
