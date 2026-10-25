"use client";

import {
  useAuth,
  ALLOWED_DOMAIN,
  type AuthError,
} from "@/context/AuthContext";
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
  return (
    <div className="flex items-center gap-3">
      <div
        className="flex h-10 w-10 items-center justify-center rounded-lg bg-white text-lg font-bold text-emerald-800"
        aria-hidden="true"
      >
        W
      </div>
      <span className="text-lg font-bold text-white">WAWA Scheduler</span>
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
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-slate-500" role="status">
          {user ? "Membuka dashboard..." : "Memeriksa sesi login..."}
        </p>
      </div>
    );
  }

  const error = authError ? describeAuthError(authError) : null;

  return (
    <div className="flex min-h-screen flex-col bg-white lg:flex-row">
      {/* HERO: header di mobile, setengah layar kiri di desktop */}
      <aside className="relative isolate flex flex-col justify-between gap-10 overflow-hidden bg-linear-to-br from-emerald-900 via-emerald-700 to-teal-500 px-6 py-8 text-white sm:px-10 lg:min-h-screen lg:w-1/2 lg:p-12">
        {/* Lingkaran dekoratif */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-teal-300/30 blur-2xl lg:h-112 lg:w-112" />
          <div className="absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-emerald-950/40 lg:h-120 lg:w-120" />
          <div className="absolute right-[12%] bottom-[18%] hidden h-40 w-40 rounded-full border border-white/20 lg:block" />
          <div className="absolute right-[22%] bottom-[30%] hidden h-16 w-16 rounded-full bg-white/10 lg:block" />
        </div>

        <BrandMark />

        <div className="max-w-xl">
          <h1 className="text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
            Kabar baik,
            <br />
            terkirim tepat waktu.
          </h1>
          <p className="mt-4 text-base text-emerald-50/80 lg:text-lg">
            Jadwalkan sekarang, biar WAWA yang mengirimkannya.
          </p>
        </div>

        <p className="hidden text-xs text-emerald-50/60 lg:block">
          © {new Date().getFullYear()} Yayasan Indah Berbagi
        </p>
      </aside>

      {/* FORM LOGIN */}
      <main className="flex flex-1 items-start justify-center px-6 py-10 sm:px-10 lg:w-1/2 lg:items-center lg:py-12">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-bold text-slate-900">Masuk</h2>
          <p className="mt-2 text-sm text-slate-600">
            Gunakan akun Google{" "}
            <strong className="font-semibold text-slate-800">
              @{ALLOWED_DOMAIN}
            </strong>{" "}
            yang sudah terdaftar.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-6 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-rose-800">{error.title}</p>
                <button
                  type="button"
                  onClick={clearAuthError}
                  aria-label="Tutup pesan"
                  className="text-rose-400 hover:text-rose-700"
                >
                  ✕
                </button>
              </div>
              <p className="mt-1 text-rose-700">{error.body}</p>
            </div>
          )}

          <button
            type="button"
            onClick={loginWithGoogle}
            disabled={signingIn}
            className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-wait disabled:opacity-60"
          >
            <GoogleIcon />
            {signingIn ? "Memproses login..." : "Masuk dengan Google"}
          </button>

          <p className="mt-6 text-xs leading-relaxed text-slate-500">
            Belum punya akses? Minta admin menambahkan email Anda ke
            whitelist. Akses hanya untuk staf dan pengurus Yayasan Indah
            Berbagi.
          </p>

          <p className="mt-10 text-xs text-slate-400 lg:hidden">
            © {new Date().getFullYear()} Yayasan Indah Berbagi
          </p>
        </div>
      </main>
    </div>
  );
}
