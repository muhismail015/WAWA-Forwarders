"use client";

import { useAuth } from "@/context/AuthContext";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";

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
  const dropdownRef = useRef<HTMLDivElement>(null);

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
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform bg-slate-900 text-white transition-transform duration-200 md:relative md:translate-x-0 ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between px-6 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 font-bold text-white text-sm">
              W
            </div>
            <span className="font-bold text-lg text-white">WAWA API</span>
          </div>
          <button
            className="md:hidden text-slate-400"
            onClick={() => setIsSidebarOpen(false)}
          >
            ✕
          </button>
        </div>

        <nav className="mt-6 px-4 space-y-6">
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
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Header */}
        <header className="flex h-16 items-center justify-between border-b bg-white px-6">
          <button
            className="text-slate-600 md:hidden"
            onClick={() => setIsSidebarOpen(true)}
          >
            ☰
          </button>

          <div className="relative ml-auto" ref={dropdownRef}>
            <button
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="flex items-center gap-2 rounded-full p-1 hover:bg-slate-100 transition"
            >
              {user.photoURL ? (
                <Image
                  width={32}
                  height={32}
                  src={user.photoURL}
                  alt="Avatar"
                  className="h-8 w-8 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                  {user.email?.charAt(0).toUpperCase()}
                </div>
              )}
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

        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
