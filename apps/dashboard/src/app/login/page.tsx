"use client";

import { useAuth } from "@/context/AuthContext";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const { user, loading, loginWithGoogle } = useAuth();
  const router = useRouter();

  // JIKA USER SUDAH LOGIN & DI-WHITELIST, OTOMATIS REDIRECT KE DASHBOARD
  useEffect(() => {
    if (!loading && user) {
      router.push("/dashboard");
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900">
        <div className="text-white text-lg">Loading...</div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-900">
      {/* SEBELAH KIRI: Hero Image + Blur Overlay */}
      <div className="relative hidden w-2/2 overflow-hidden lg:block">
        {/* Background Image */}
        <div
          className="absolute inset-0 bg-cover bg-center transition-transform duration-1000 scale-105"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1200&auto=format&fit=crop')",
          }}
        />
        {/* Glassmorphism / Blur Overlay */}
        <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-md" />

        {/* Content Overlay */}
        <div className="relative z-10 flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 font-bold text-white shadow-lg">
              W
            </div>
            <span className="text-xl font-bold tracking-wider">
              WAWA-Scheduler
            </span>
          </div>

          <div className="space-y-4">
            <blockquote className="text-2xl font-light italic leading-relaxed text-slate-200">
              {
                "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua."
              }
            </blockquote>
            <p className="text-sm font-medium text-emerald-400">
              Yayasan Indah Berbagi
            </p>
          </div>

          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} Yayasan Indah Berbagi. All rights
            reserved.
          </p>
        </div>
      </div>

      {/* SEBELAH KANAN: Form Login Section */}
      <div className="flex w-full items-center justify-center bg-white p-8 lg:w-1/2">
        <div className="w-full max-w-md space-y-8">
          <div className="text-center lg:text-left">
            <div className="inline-flex h-12 w-full items-center justify-center rounded-2xl mb-4 lg:hidden">
              <div className="flex items-center gap-2 lg:hidden">
                <div className="flex h-12 w-15 items-center justify-center rounded-xl bg-emerald-500 font-bold text-white shadow-lg">
                  W
                </div>
                <span className="text-xl font-bold tracking-wider w-full">
                  WAWA-Scheduler
                </span>
              </div>
            </div>
            <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">
              Selamat Datang
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Masuk menggunakan akun resmi dengan domain{" "}
              <strong className="text-emerald-600">@indahberbagi.org</strong>
            </p>
          </div>

          <div className="mt-8 space-y-6">
            <button
              onClick={loginWithGoogle}
              className="group relative flex w-full items-center justify-center gap-3 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white transition-all hover:bg-emerald-600 hover:shadow-lg hover:shadow-emerald-600/30 active:scale-[0.99]"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24">
                <path
                  fill="currentColor"
                  d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.761H12.545z"
                />
              </svg>
              Sign in with Google
            </button>

            <div className="rounded-lg bg-slate-50 p-4 border border-slate-100">
              <p className="text-xs text-slate-500 text-center leading-relaxed">
                Akses sistem ini terbatas hanya untuk staf & pengurus Indah
                Berbagi.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
