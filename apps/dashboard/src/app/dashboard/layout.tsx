"use client";

import { useAuth } from "@/context/AuthContext";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL;

type ApiInfo = {
  status: string;
  name: string;
  version: string;
  environment: string;
};

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading, isSuperAdmin, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [apiVersion, setApiVersion] = useState<ApiInfo>({
    status: "unknown",
    name: "-",
    version: "-",
    environment: "unknown",
  });
  const [isApiOnline, setIsApiOnline] = useState<boolean>(true);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // 💡 FETCH VERSI API ENGINE DARI ELYSIA BACKEND
  useEffect(() => {
    const fetchApiInfo = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/info`);
        if (res.ok) {
          const data = (await res.json()) as ApiInfo;
          setApiVersion({
            status: data.status,
            name: data.name,
            version: data.version,
            environment: data.environment,
          });
          setIsApiOnline(true);
        } else {
          setIsApiOnline(false);
          setApiVersion({
            status: "offline",
            name: "-",
            version: "-",
            environment: "unknown",
          });
        }
      } catch (error) {
        console.error("Gagal mengambil info versi Elysia API:", error);
        setIsApiOnline(false);
        setApiVersion({
          status: "offline",
          name: "-",
          version: "-",
          environment: "unknown",
        });
      }
    };

    fetchApiInfo();
  }, []);

  // 1. Close Profile Dropdown saat klik di luar
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 2. Lock scroll body saat Sidebar Mobile Terbuka
  useEffect(() => {
    if (isSidebarOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isSidebarOpen]);

  // 3. Redirect jika tidak terautentikasi
  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-900 text-slate-400">
        Memuat sistem...
      </div>
    );
  }

  // NAVIGASI DENGAN SUB / CATEGORY
  const navigationGroups = [
    {
      groupName: "Fitur Utama",
      items: [
        {
          name: "Overview Dashboard",
          href: "/dashboard",
          show: true,
          icon: "📊",
        },
        {
          name: "Channel Scheduler",
          href: "/dashboard/schedule",
          show: true,
          icon: "📅",
        },
      ],
    },
    {
      groupName: "Sistem & Pengaturan",
      items: [
        {
          name: "Pengaturan Akun",
          href: "/dashboard/account",
          show: true,
          icon: "👤",
        },
        {
          name: "Whitelist Email",
          href: "/dashboard/whitelist",
          show: isSuperAdmin,
          icon: "🛡️",
        },
      ],
    },
  ];

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* 💡 OVERLAY BLUR BACKDROP (MOBILE) */}
      <div
        onClick={() => setIsSidebarOpen(false)}
        className={`fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-300 md:hidden ${
          isSidebarOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
        aria-hidden="true"
      />

      {/* 💡 2. SIDEBAR (FIXED / STICKY 100VH) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col h-screen w-64 transform bg-slate-900 text-white transition-transform duration-300 ease-in-out md:sticky md:top-0 md:translate-x-0 shrink-0 ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Sidebar Header (shrink-0) */}
        <div className="flex h-16 items-center justify-between px-6 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 font-bold text-white text-sm">
              W
            </div>
            <span className="font-bold text-lg text-white">WAWA API</span>
          </div>
          <button
            className="md:hidden text-slate-400 hover:text-white p-1 rounded-lg transition"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Tutup Sidebar"
          >
            ✕
          </button>
        </div>

        {/* 💡 AREA NAVIGASI (MENGAMBIL KELUASAN RUANG & HANYA INI YANG BISA DI-SCROLL) */}
        <nav className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
          {navigationGroups.map((group) => (
            <div key={group.groupName} className="space-y-2">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group.groupName}
              </p>
              <div className="space-y-1">
                {group.items
                  .filter((item) => item.show)
                  .map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setIsSidebarOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                        pathname === item.href
                          ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/50"
                          : "text-slate-400 hover:bg-slate-800 hover:text-white"
                      }`}
                    >
                      <span>{item.icon}</span>
                      <span>{item.name}</span>
                    </Link>
                  ))}
              </div>
            </div>
          ))}
        </nav>

        {/* 💡 TOMBOL LOGOUT (DIKELUARKAN DARI SCROLL NAV & DIKUNCI TEPAT DI ATAS FOOTER SIDEBAR) */}
        <div className="p-4 border-t border-slate-800/80 shrink-0">
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition"
          >
            <span>🚪</span>
            <span>Keluar / Sign Out</span>
          </button>
        </div>

        {/* 💡 FOOTER SIDEBAR (VERSI ELYSIA API) */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 shrink-0 text-center">
          <p className="text-[11px] font-medium text-slate-400">API Version</p>
          <p className="text-[10px] font-mono text-emerald-400 mt-0.5">
            v{apiVersion.version}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* 💡 HEADER / TOPBAR (STICKY TOP) */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-white/95 backdrop-blur px-6 shadow-sm">
          <button
            className="text-slate-600 hover:text-slate-900 md:hidden p-1 rounded-lg transition"
            onClick={() => setIsSidebarOpen(true)}
            aria-label="Buka Sidebar"
          >
            ☰
          </button>

          <div className="relative ml-auto" ref={dropdownRef}>
            <button
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="flex items-center gap-3 rounded-full py-1 px-2 hover:bg-slate-100 transition text-left"
            >
              {/* Foto Profil / Avatar */}
              {user.photoURL ? (
                <Image
                  width={36}
                  height={36}
                  src={user.photoURL}
                  alt="Avatar"
                  className="h-9 w-9 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                  {user.email?.charAt(0).toUpperCase()}
                </div>
              )}

              {/* 💡 NAMA DAN EMAIL LANGSUNG MUNCUL DI HEADER */}
              <div className="hidden sm:flex flex-col max-w-[180px] leading-tight">
                <span className="text-xs font-semibold text-slate-800 truncate">
                  {user.displayName || "Pengguna WAWA"}
                </span>
                <span className="text-[11px] text-slate-500 truncate">
                  {user.email}
                </span>
              </div>

              {/* Icon Arrow Dropdown */}
              {/* <span className="text-xs text-slate-400 hidden sm:inline">
                {isProfileOpen ? "▲" : "▼"}
              </span> */}
            </button>

            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-100 bg-white p-4 shadow-xl z-50 space-y-3">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  {user.photoURL ? (
                    <Image
                      width={40}
                      height={40}
                      src={user.photoURL}
                      alt="Avatar"
                      className="h-10 w-10 rounded-full"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 font-bold text-white">
                      {user.email?.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="overflow-hidden">
                    <p className="text-sm font-semibold text-slate-800 truncate">
                      {user.displayName || "Pengguna WAWA"}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {user.email}
                    </p>
                    <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 uppercase">
                      {isSuperAdmin ? "Super Admin" : "User Standard"}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <Link
                    href="/dashboard/account"
                    onClick={() => setIsProfileOpen(false)}
                    className="block rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Pengaturan Akun
                  </Link>
                  <button
                    onClick={logout}
                    className="w-full text-left rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                  >
                    Keluar / Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-6">{children}</main>

        {/* 💡 FOOTER MAIN CONTENT */}
        <footer className="border-t border-slate-200 bg-white px-6 py-4 text-center sm:text-left flex flex-col sm:flex-row justify-between items-center gap-2 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} WAWA Environment. Uyyeah.</p>
          <div className="flex items-center gap-3 text-slate-400">
            <span className="flex items-center gap-1.5">
              Status API:{" "}
              <strong
                className={isApiOnline ? "text-emerald-600" : "text-rose-600"}
              >
                {isApiOnline ? "Online" : "Offline"}
              </strong>
            </span>
            <span>•</span>
            <span>
              {apiVersion.version.startsWith("v")
                ? apiVersion.version
                : `v${apiVersion.version}`}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
