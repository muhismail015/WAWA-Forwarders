"use client";

import { useAuth } from "@/context/AuthContext";
import {
  CalendarIcon,
  ChevronDownIcon,
  CloseIcon,
  HomeIcon,
  LogoutIcon,
  MenuIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/icons";
import { API_BASE_URL } from "@/lib/schedules";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useRef, type ComponentType, type SVGProps } from "react";

type ApiInfo = {
  version: string;
  scheduleCollection?: string;
};

type NavItem = {
  name: string;
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  adminOnly?: boolean;
};

const NAVIGATION: { group: string; items: NavItem[] }[] = [
  {
    group: "Menu",
    items: [
      { name: "Ringkasan", href: "/dashboard", icon: HomeIcon },
      { name: "Jadwal Postingan", href: "/dashboard/schedule", icon: CalendarIcon },
    ],
  },
  {
    group: "Pengaturan",
    items: [
      { name: "Akun", href: "/dashboard/account", icon: UserIcon },
      {
        name: "Whitelist Email",
        href: "/dashboard/whitelist",
        icon: ShieldIcon,
        adminOnly: true,
      },
    ],
  },
];

function Avatar({
  photoURL,
  email,
  size,
}: {
  photoURL: string | null;
  email: string | null;
  size: number;
}) {
  return photoURL ? (
    <Image
      width={size}
      height={size}
      src={photoURL}
      alt=""
      className="shrink-0 rounded-full object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <div
      className="flex shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-semibold text-white"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {email?.charAt(0).toUpperCase()}
    </div>
  );
}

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
  const [apiInfo, setApiInfo] = useState<ApiInfo | null>(null);
  const [isApiOnline, setIsApiOnline] = useState<boolean | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Status & versi API, dicek ulang tiap menit
  useEffect(() => {
    const fetchApiInfo = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/info`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setApiInfo((await res.json()) as ApiInfo);
        setIsApiOnline(true);
      } catch (error) {
        console.error("Gagal mengambil info API:", error);
        setIsApiOnline(false);
      }
    };

    void fetchApiInfo();
    const interval = window.setInterval(fetchApiInfo, 60000);
    return () => window.clearInterval(interval);
  }, []);

  // Tutup dropdown saat klik di luar, tutup dropdown & drawer dengan Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsProfileOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setIsProfileOpen(false);
      setIsSidebarOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // Kunci scroll body saat drawer mobile terbuka
  useEffect(() => {
    document.body.style.overflow = isSidebarOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isSidebarOpen]);

  // Redirect jika tidak terautentikasi
  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="text-sm text-slate-500" role="status">
          Memuat dashboard...
        </p>
      </div>
    );
  }

  const displayName = user.displayName || user.email?.split("@")[0] || "Pengguna";
  const isTestData =
    apiInfo?.scheduleCollection && apiInfo.scheduleCollection !== "schedules";

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Backdrop drawer (mobile) */}
      <div
        onClick={() => setIsSidebarOpen(false)}
        className={`fixed inset-0 z-40 bg-slate-900/50 transition-opacity duration-200 md:hidden ${
          isSidebarOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        aria-hidden="true"
      />

      {/* SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col bg-slate-900 text-slate-300 transition-transform duration-200 ease-out md:sticky md:top-0 md:translate-x-0 ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Navigasi utama"
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-sm font-bold text-white">
              W
            </span>
            <span className="text-base font-semibold text-white">
              WAWA Scheduler
            </span>
          </Link>
          <button
            type="button"
            className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white md:hidden"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Tutup menu"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {NAVIGATION.map((section) => {
            const items = section.items.filter(
              (item) => !item.adminOnly || isSuperAdmin,
            );
            if (items.length === 0) return null;
            return (
              <div key={section.group}>
                <p className="px-3 pb-2 text-xs font-medium text-slate-500">
                  {section.group}
                </p>
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const isActive = pathname === item.href;
                    const NavIcon = item.icon;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setIsSidebarOpen(false)}
                          aria-current={isActive ? "page" : undefined}
                          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                            isActive
                              ? "bg-white/10 text-white"
                              : "text-slate-400 hover:bg-white/5 hover:text-white"
                          }`}
                        >
                          <NavIcon
                            className={`h-5 w-5 ${isActive ? "text-emerald-400" : ""}`}
                          />
                          {item.name}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Status sistem */}
        <div className="shrink-0 border-t border-white/10 px-5 py-4 text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                isApiOnline === null
                  ? "bg-slate-500"
                  : isApiOnline
                    ? "bg-emerald-400"
                    : "bg-rose-500"
              }`}
              aria-hidden="true"
            />
            <span className="text-slate-300">
              {isApiOnline === null
                ? "Memeriksa server..."
                : isApiOnline
                  ? "Server terhubung"
                  : "Server tidak terhubung"}
            </span>
          </div>
          {apiInfo && (
            <p className="mt-1 pl-4 text-slate-500">
              API v{apiInfo.version.replace(/^v/, "")}
              {isTestData && (
                <>
                  {" · "}
                  <span className="text-amber-400" title="Koleksi Firestore yang dipakai API">
                    data uji ({apiInfo.scheduleCollection})
                  </span>
                </>
              )}
            </p>
          )}
        </div>
      </aside>

      {/* KONTEN */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <button
            type="button"
            className="-ml-1 rounded-md p-1.5 text-slate-600 hover:bg-slate-100 md:hidden"
            onClick={() => setIsSidebarOpen(true)}
            aria-label="Buka menu"
          >
            <MenuIcon className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-slate-900 md:hidden">
            WAWA Scheduler
          </span>

          <div className="relative ml-auto" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsProfileOpen((open) => !open)}
              aria-expanded={isProfileOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2.5 rounded-lg p-1 pr-2 text-left transition hover:bg-slate-100"
            >
              <Avatar photoURL={user.photoURL} email={user.email} size={32} />
              <span className="hidden max-w-48 flex-col leading-tight sm:flex">
                <span className="truncate text-sm font-medium text-slate-800">
                  {displayName}
                </span>
                <span className="truncate text-xs text-slate-500">
                  {user.email}
                </span>
              </span>
              <ChevronDownIcon className="hidden h-4 w-4 text-slate-400 sm:block" />
            </button>

            {isProfileOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
              >
                <div className="border-b border-slate-100 px-3 pb-3 pt-2">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {displayName}
                  </p>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                  <p className="mt-1 text-xs text-emerald-700">
                    {isSuperAdmin ? "Super Admin" : "Staf"}
                  </p>
                </div>
                <div className="pt-1">
                  <Link
                    href="/dashboard/account"
                    role="menuitem"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <UserIcon className="h-4 w-4 text-slate-400" />
                    Akun
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={logout}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"
                  >
                    <LogoutIcon className="h-4 w-4" />
                    Keluar
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer className="px-4 py-4 text-center text-xs text-slate-400 sm:px-6">
          © {new Date().getFullYear()} Yayasan Indah Berbagi
        </footer>
      </div>
    </div>
  );
}
