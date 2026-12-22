"use client";

import { useAuth } from "@/context/AuthContext";
import {
  CalendarIcon,
  ChartIcon,
  ChevronDownIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  CloseIcon,
  HomeIcon,
  LogoutIcon,
  MenuIcon,
  ShieldIcon,
  UserIcon,
  PhoneLinkIcon,
} from "@/components/icons";
import { LogoLockup, LogoMark } from "@/components/logo";
import { ThemeMenu } from "@/components/ThemeMenu";
import { Credits, UserAvatar } from "@/components/ui";
import { API_BASE_URL } from "@/lib/schedules";
import { SIDEBAR_KEY, type SidebarPref } from "@/lib/theme";
import { useHref, usePreview } from "@/context/PreviewContext";
import { useApi } from "@/lib/api";
import { sidebarWaStatus, type WaPublicState } from "@/lib/waSession";
import { LogoutDialog } from "@/components/LogoutDialog";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useState,
  useRef,
  useSyncExternalStore,
  type ComponentType,
  type SVGProps,
} from "react";

// Status ciut sidebar desktop disimpan di <html data-sidebar>, dipasang BOOT_SCRIPT
// sebelum render. Lebar diatur CSS (globals.css), React hanya membaca untuk aria.
function subscribeSidebar(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-sidebar"] });
  return () => observer.disconnect();
}
const readSidebarCollapsed = () =>
  document.documentElement.dataset.sidebar === "collapsed";

function setSidebarPref(pref: SidebarPref) {
  if (pref === "collapsed") document.documentElement.dataset.sidebar = "collapsed";
  else delete document.documentElement.dataset.sidebar;
  try {
    localStorage.setItem(SIDEBAR_KEY, pref);
  } catch {
    // localStorage diblokir: berlaku sampai halaman ditutup.
  }
}

type ApiInfo = {
  version: string;
  scheduleCollection?: string;
};

type NavItem = {
  name: string;
  // Relatif ke basePath: "" = Ringkasan, "/schedule" = Jadwal, dst.
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  adminOnly?: boolean;
};

const NAVIGATION: { group: string; items: NavItem[] }[] = [
  {
    group: "Menu",
    items: [
      { name: "Ringkasan", href: "", icon: HomeIcon },
      { name: "Jadwal Postingan", href: "/schedule", icon: CalendarIcon },
      { name: "Statistik", href: "/statistik", icon: ChartIcon },
    ],
  },
  {
    group: "Pengaturan",
    items: [
      { name: "Akun", href: "/account", icon: UserIcon },
      {
        name: "Whitelist Email",
        href: "/whitelist",
        icon: ShieldIcon,
        adminOnly: true,
      },
      {
        name: "Koneksi WhatsApp",
        href: "/whatsapp",
        icon: PhoneLinkIcon,
        adminOnly: true,
      },
    ],
  },
];

// Kerangka dashboard selama sesi login diperiksa: sidebar, header, judul, dan dua kartu.
function DashboardSkeleton() {
  const bar = "animate-pulse rounded-md motion-reduce:animate-none";
  return (
    <div role="status" className="flex min-h-screen bg-page">
      <span className="sr-only">Memuat dashboard...</span>
      <div
        aria-hidden="true"
        className="sidebar hidden h-screen w-64 shrink-0 flex-col gap-6 overflow-hidden bg-slate-900 px-5 py-5 md:sticky md:top-0 md:flex"
      >
        <LogoMark variant="tile" size={32} decorative />
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${bar} h-5 bg-white/10`} />
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 items-center justify-between border-b border-line bg-surface px-4 sm:px-6">
          <div className={`${bar} h-6 w-32 bg-surface-muted md:invisible`} />
          <div className={`${bar} h-8 w-8 rounded-full bg-surface-muted`} />
        </div>
        <div className="w-full space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="space-y-2">
            <div className={`${bar} h-7 w-48 bg-surface-muted`} />
            <div className={`${bar} h-4 w-72 max-w-full bg-surface-muted`} />
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="h-64 rounded-xl border border-line bg-surface lg:col-span-2" />
            <div className="h-64 rounded-xl border border-line bg-surface" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading, isSuperAdmin } = useAuth();
  const { demo } = usePreview();
  const href = useHref();
  const router = useRouter();
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  const [apiInfo, setApiInfo] = useState<ApiInfo | null>(null);
  const [isApiOnline, setIsApiOnline] = useState<boolean | null>(null);
  const [waState, setWaState] = useState<WaPublicState | null>(null);
  const api = useApi();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const isCollapsed = useSyncExternalStore(
    subscribeSidebar,
    readSidebarCollapsed,
    () => false,
  );

  // Status & versi API, dicek ulang tiap menit. Mode preview tidak menghubungi API.
  useEffect(() => {
    if (demo) return;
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
  }, [demo]);

  // Status koneksi WhatsApp gateway (design.md §20 / P30), dicek tiap 30 detik.
  // API lama tanpa /api/wa membalas 404: status tetap null dan sidebar memakai perilaku lama.
  useEffect(() => {
    if (!user) return;
    const fetchWa = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await api("/api/wa/status", { signal: AbortSignal.timeout(15000) });
        if (!res.ok) return;
        const data = (await res.json()) as { state?: WaPublicState };
        setWaState(data.state ?? null);
      } catch {
        // API tidak terjangkau sudah ditangani cek /api/info
      }
    };
    void fetchWa();
    const interval = window.setInterval(fetchWa, 30000);
    return () => window.clearInterval(interval);
  }, [api, user]);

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
    return <DashboardSkeleton />;
  }

  // Server API yang menjalankan penjadwal (cron kirim tiap menit). Bila tidak terjangkau,
  // jadwal tidak terkirim, jadi itulah yang disampaikan ke pengguna.
  const sidebarStatus = sidebarWaStatus(demo ? true : isApiOnline, waState);
  const serverStatus = demo && waState === "open" ? "Data contoh" : sidebarStatus.label;
  const displayName = user.displayName || user.email?.split("@")[0] || "Pengguna";
  const isTestData =
    apiInfo?.scheduleCollection && apiInfo.scheduleCollection !== "schedules";

  return (
    <div className="flex min-h-screen bg-page">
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
        className={`sidebar fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col bg-slate-900 text-slate-300 transition-transform duration-200 ease-out md:sticky md:top-0 md:translate-x-0 ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="Navigasi utama"
        // Saat diciutkan (desktop), klik di area kosong sidebar langsung membukanya.
        // Link dan tombol tetap menjalankan aksinya sendiri; versi keyboard = tombol "Buka sidebar".
        onClick={(e) => {
          if (!isCollapsed || !window.matchMedia("(min-width: 48rem)").matches) return;
          if ((e.target as HTMLElement).closest("a, button, [tabindex]")) return;
          setSidebarPref("expanded");
        }}
      >
        <div className="flex h-16 shrink-0 items-center justify-between overflow-hidden px-5">
          <Link href={href()} className="min-w-0" aria-label="WAWA Scheduler, ke Ringkasan">
            <span className="sidebar-expanded-only">
              <LogoLockup layout="landscape" variant="tile" tone="onDark" />
            </span>
            <span className="sidebar-collapsed-only">
              <LogoMark variant="tile" size={32} />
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

        <nav className="sidebar-nav flex-1 space-y-6 overflow-y-auto px-3 py-4">
          {NAVIGATION.map((section) => {
            const items = section.items.filter(
              (item) => !item.adminOnly || isSuperAdmin,
            );
            if (items.length === 0) return null;
            return (
              <div key={section.group}>
                <p className="sidebar-label px-3 pb-2 text-xs font-medium text-slate-400">
                  {section.group}
                </p>
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const itemHref = href(item.href);
                    const isActive = pathname === itemHref;
                    const NavIcon = item.icon;
                    return (
                      <li key={item.href}>
                        <Link
                          href={itemHref}
                          onClick={() => setIsSidebarOpen(false)}
                          aria-current={isActive ? "page" : undefined}
                          aria-label={isCollapsed ? item.name : undefined}
                          className={`sidebar-link relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                            isActive
                              ? "bg-white/10 text-white"
                              : "text-slate-400 hover:bg-white/5 hover:text-white"
                          }`}
                        >
                          <NavIcon
                            className={`h-5 w-5 shrink-0 ${isActive ? "text-emerald-400" : ""}`}
                          />
                          <span className="sidebar-label">{item.name}</span>
                          <span
                            className="sidebar-tip pointer-events-none absolute left-full top-1/2 z-10 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 text-xs text-white shadow-lg ring-1 ring-white/10"
                            aria-hidden="true"
                          >
                            {item.name}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Tombol ciutkan (desktop saja) */}
        <div className="hidden shrink-0 px-3 pb-2 md:block">
          <button
            type="button"
            onClick={() => setSidebarPref(isCollapsed ? "expanded" : "collapsed")}
            className="sidebar-link relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-400 transition hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            {isCollapsed ? (
              <ChevronsRightIcon className="h-5 w-5 shrink-0" />
            ) : (
              <ChevronsLeftIcon className="h-5 w-5 shrink-0" />
            )}
            {/* Nama tombol = teks ini (tetap terbaca pembaca layar walau disembunyikan saat ciut) */}
            <span className="sidebar-label">
              {isCollapsed ? "Buka sidebar" : "Ciutkan sidebar"}
            </span>
            <span className="sidebar-tip pointer-events-none absolute left-full top-1/2 z-10 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 text-xs text-white shadow-lg ring-1 ring-white/10" aria-hidden="true">
              Buka sidebar
            </span>
          </button>
        </div>

        {/* Status sistem */}
        <div className="sidebar-status shrink-0 border-t border-white/10 px-5 py-4 text-xs">
          {/* Saat diciutkan, bisa difokus dengan Tab supaya status terbaca lewat tooltip */}
          <div
            className="sidebar-link relative flex cursor-default items-center gap-2 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-400"
            tabIndex={isCollapsed ? 0 : undefined}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                demo && waState === "open"
                  ? "bg-amber-400"
                  : sidebarStatus.tone === "good"
                    ? "bg-emerald-400"
                    : sidebarStatus.tone === "bad"
                      ? "bg-rose-500"
                      : "bg-slate-500"
              }`}
              aria-hidden="true"
            />
            <span className="sidebar-label text-slate-300">{serverStatus}</span>
            <span className="sidebar-tip pointer-events-none absolute left-full top-1/2 z-10 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-800 px-2 py-1 text-xs text-white shadow-lg ring-1 ring-white/10" aria-hidden="true">
              {serverStatus}
            </span>
          </div>
          {apiInfo && (
            <p className="sidebar-expanded-only mt-1 pl-4 text-slate-400">
              Versi {apiInfo.version.replace(/^v/, "")}
              {isTestData && (
                <>
                  {", "}
                  <span
                    className="text-amber-400"
                    title={`Memakai data uji (koleksi ${apiInfo.scheduleCollection}), bukan data production`}
                  >
                    mode uji
                  </span>
                </>
              )}
            </p>
          )}
        </div>
      </aside>

      {/* KONTEN */}
      <div className="flex min-w-0 flex-1 flex-col">
        {demo && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 sm:px-6 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-100">
            <p>
              <span className="font-semibold">Mode preview.</span> Semua data di sini contoh. Tidak ada
              yang tersimpan atau dikirim ke WhatsApp.
            </p>
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center font-medium underline underline-offset-2 hover:no-underline sm:min-h-0"
            >
              Masuk dengan akun
            </Link>
          </div>
        )}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface px-4 sm:px-6">
          <button
            type="button"
            className="-ml-1 rounded-md p-1.5 text-fg-soft hover:bg-surface-muted md:hidden"
            onClick={() => setIsSidebarOpen(true)}
            aria-label="Buka menu"
          >
            <MenuIcon className="h-5 w-5" />
          </button>
          <span className="md:hidden">
            <LogoLockup layout="landscape" variant="tile" showTagline={false} />
          </span>

          <div className="relative ml-auto" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsProfileOpen((open) => !open)}
              aria-expanded={isProfileOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2.5 rounded-lg p-1 pr-2 text-left transition hover:bg-surface-muted"
            >
              <UserAvatar
                photoURL={user.photoURL}
                name={user.displayName}
                email={user.email}
                size={32}
              />
              <span className="hidden max-w-48 flex-col leading-tight sm:flex">
                <span className="truncate text-sm font-medium text-fg">
                  {displayName}
                </span>
                <span className="truncate text-xs text-muted">
                  {user.email}
                </span>
              </span>
              <ChevronDownIcon className="hidden h-4 w-4 text-muted sm:block" />
            </button>

            {isProfileOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 rounded-xl border border-line bg-surface p-2 shadow-lg"
              >
                <div className="border-b border-line px-3 pb-3 pt-2">
                  <p className="truncate text-sm font-medium text-fg">
                    {displayName}
                  </p>
                  <p className="truncate text-xs text-muted">{user.email}</p>
                  <p className="mt-1 text-xs text-accent-fg">
                    {isSuperAdmin ? "Super Admin" : "Staf"}
                  </p>
                </div>
                <div className="border-b border-line">
                  <ThemeMenu />
                </div>
                <div className="pt-1">
                  <Link
                    href={href("/account")}
                    role="menuitem"
                    onClick={() => setIsProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-fg-soft hover:bg-surface-muted"
                  >
                    <UserIcon className="h-4 w-4 text-muted" />
                    Akun
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsProfileOpen(false);
                      setIsLogoutOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
                  >
                    <LogoutIcon className="h-4 w-4" />
                    {demo ? "Keluar dari preview" : "Keluar"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="w-full flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer className="px-4 py-4 text-center text-xs text-muted sm:px-6">
          <Credits />
        </footer>
      </div>
      <LogoutDialog open={isLogoutOpen} onClose={() => setIsLogoutOpen(false)} />
    </div>
  );
}
