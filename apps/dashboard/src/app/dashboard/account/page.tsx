"use client";

import { useAuth } from "@/context/AuthContext";
import Image from "next/image";

export default function AccountPage() {
  const { user, isSuperAdmin, logout } = useAuth();

  if (!user) return null;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Pengaturan Akun</h1>
        <p className="text-sm text-slate-500">
          Informasi autentikasi profil pengguna saat ini.
        </p>
      </div>

      <div className="rounded-xl border bg-white p-6 shadow-sm space-y-6 ">
        <div className="flex items-center gap-4">
          {user.photoURL ? (
            <Image
              src={user.photoURL}
              alt={user.displayName || "User"}
              width={64}
              height={64}
              className="h-16 w-16 rounded-full border border-slate-200"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-xl font-bold text-white">
              {user.email?.charAt(0).toUpperCase()}
            </div>
          )}

          <div>
            <h2
              className="text-md font-bold text-slate-800 break-all line-clamp-1"
              title={user.displayName || "Pengguna WAWA"}
            >
              {user.displayName || "Pengguna WAWA"}
            </h2>
            <p
              className="text-sm text-slate-500 break-all line-clamp-1"
              title={user.email ?? "-"}
            >
              {user.email}
            </p>
          </div>
        </div>

        <hr className="border-slate-100" />

        <div className="space-y-4 text-sm">
          <div className="flex justify-between py-1">
            <span className="text-slate-500">Role Hak Akses</span>
            <span className="font-semibold text-slate-800">
              {isSuperAdmin ? "Super Admin" : "User Standard"}
            </span>
          </div>

          <div className="flex justify-between py-1">
            <span className="text-slate-500">Domain Email</span>
            <span className="font-semibold text-emerald-600 truncate">
              @indahberbagi.org
            </span>
          </div>

          <div className="flex justify-between py-1">
            <span className="text-slate-500 line-clamp-1">
              {`ID Pengguna (UID)`}
            </span>
            <span
              className="font-mono text-xs text-slate-600 bg-slate-100 px-2 py-1 rounded break-all"
              title={user.uid}
            >
              {user.uid}
            </span>
          </div>
        </div>

        <hr className="border-slate-100" />

        <button
          onClick={logout}
          className="w-full rounded-lg bg-rose-600 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700"
        >
          Keluar / Sign Out
        </button>
      </div>
    </div>
  );
}
