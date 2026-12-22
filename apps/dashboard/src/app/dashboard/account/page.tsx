"use client";

import { useAuth } from "@/context/AuthContext";
import { useAllowedDomain } from "@/context/PreviewContext";
import { LogoutDialog } from "@/components/LogoutDialog";
import { useState } from "react";
import { CopyIcon, LogoutIcon } from "@/components/icons";
import { Card, PageHeader, useNotice } from "@/components/ui";
import Image from "next/image";

export default function AccountPage() {
  const { user, isSuperAdmin } = useAuth();
  const allowedDomain = useAllowedDomain();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const { show } = useNotice();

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
    { label: "Domain", value: `@${allowedDomain}` },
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
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-semibold text-on-accent"
              aria-hidden="true"
            >
              {user.email?.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-fg">
              {displayName}
            </p>
            <p className="truncate text-sm text-muted">{user.email}</p>
          </div>
        </div>

        <dl className="mt-6 divide-y divide-line border-t border-line">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-6"
            >
              <dt className="text-sm text-muted sm:w-32 sm:shrink-0">
                {row.label}
              </dt>
              <dd className="min-w-0 break-all text-sm text-fg">
                {row.value}
              </dd>
            </div>
          ))}
          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-6">
            <dt className="text-sm text-muted sm:w-32 sm:shrink-0">
              ID pengguna
            </dt>
            <dd className="flex min-w-0 items-center gap-2">
              <code className="min-w-0 truncate rounded bg-surface-muted px-2 py-1 font-mono text-xs text-fg-soft">
                {user.uid}
              </code>
              <button
                type="button"
                onClick={copyUid}
                aria-label="Salin ID pengguna"
                title="Salin"
                className="shrink-0 rounded-md p-1.5 text-muted hover:bg-surface-muted hover:text-fg"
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
          onClick={() => setLogoutOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-200 dark:border-rose-800 px-4 py-2 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
        >
          <LogoutIcon className="h-4 w-4" />
          Keluar dari akun
        </button>
      </Card>

      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
}
