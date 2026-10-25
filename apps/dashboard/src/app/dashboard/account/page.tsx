"use client";

import { useAuth, ALLOWED_DOMAIN } from "@/context/AuthContext";
import { CopyIcon, LogoutIcon } from "@/components/icons";
import { Card, PageHeader, Toast, useNotice } from "@/components/ui";
import Image from "next/image";

export default function AccountPage() {
  const { user, isSuperAdmin, logout } = useAuth();
  const { notice, show, dismiss } = useNotice();

  if (!user) return null;

  const displayName = user.displayName || user.email?.split("@")[0] || "Pengguna";

  const copyUid = async () => {
    try {
      await navigator.clipboard.writeText(user.uid);
      show({ type: "success", text: "ID pengguna disalin." });
    } catch {
      show({ type: "error", text: "Gagal menyalin. Salin manual dari kolom ID." });
    }
  };

  const rows = [
    {
      label: "Peran",
      value: isSuperAdmin
        ? "Super Admin: bisa mengelola whitelist email"
        : "Staf: bisa membuat dan mengelola jadwal",
    },
    { label: "Email", value: user.email ?? "-" },
    { label: "Domain", value: `@${ALLOWED_DOMAIN}` },
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Akun"
        description="Informasi akun Google yang Anda pakai untuk masuk."
      />

      <Card>
        <div className="flex items-center gap-4">
          {user.photoURL ? (
            <Image
              src={user.photoURL}
              alt=""
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-full"
            />
          ) : (
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-lg font-semibold text-white"
              aria-hidden="true"
            >
              {user.email?.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-slate-900">
              {displayName}
            </p>
            <p className="truncate text-sm text-slate-500">{user.email}</p>
          </div>
        </div>

        <dl className="mt-6 divide-y divide-slate-100 border-t border-slate-100">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-6"
            >
              <dt className="text-sm text-slate-500 sm:w-32 sm:shrink-0">
                {row.label}
              </dt>
              <dd className="min-w-0 break-all text-sm text-slate-900">
                {row.value}
              </dd>
            </div>
          ))}
          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-6">
            <dt className="text-sm text-slate-500 sm:w-32 sm:shrink-0">
              ID pengguna
            </dt>
            <dd className="flex min-w-0 items-center gap-2">
              <code className="min-w-0 truncate rounded bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700">
                {user.uid}
              </code>
              <button
                type="button"
                onClick={copyUid}
                aria-label="Salin ID pengguna"
                title="Salin"
                className="shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <CopyIcon className="h-4 w-4" />
              </button>
            </dd>
          </div>
        </dl>
      </Card>

      <Card title="Keluar" description="Akhiri sesi di perangkat ini.">
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"
        >
          <LogoutIcon className="h-4 w-4" />
          Keluar dari akun
        </button>
      </Card>

      <Toast notice={notice} onClose={dismiss} />
    </div>
  );
}
