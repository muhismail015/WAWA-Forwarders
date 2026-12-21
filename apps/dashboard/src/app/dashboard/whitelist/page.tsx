"use client";

import {
  useAuth,
  ALLOWED_DOMAIN,
  SUPER_ADMIN_EMAIL,
} from "@/context/AuthContext";
import {
  Card,
  ErrorBanner,
  PageHeader,
  Toast,
  primaryButton,
  useNotice,
} from "@/components/ui";
import { API_BASE_URL } from "@/lib/schedules";
import { useCallback, useEffect, useMemo, useState } from "react";

interface WhitelistItem {
  id: string;
  email: string;
  addedBy: string;
  createdAt: number;
}

// Terima "nama" atau "nama@indahberbagi.org"
const normalizeEmail = (input: string) => {
  const value = input.trim().toLowerCase();
  return value.includes("@") ? value : `${value}@${ALLOWED_DOMAIN}`;
};

export default function WhitelistPage() {
  const { user, isSuperAdmin } = useAuth();
  const { notice, show, dismiss } = useNotice();
  const [whitelist, setWhitelist] = useState<WhitelistItem[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchWhitelist = useCallback(async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/whitelist`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setWhitelist((await res.json()) as WhitelistItem[]);
      setFetchError(null);
    } catch (error) {
      console.error("Gagal mengambil data whitelist:", error);
      setFetchError(error instanceof Error ? error.message : "Terjadi kesalahan");
    } finally {
      setFetching(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const timeout = window.setTimeout(() => {
      void fetchWhitelist();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [user, fetchWhitelist]);

  const sorted = useMemo(
    () => [...whitelist].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [whitelist],
  );

  // Tambah email ke Whitelist
  const handleAddEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || !user) return;

    const email = normalizeEmail(newEmail);
    if (!email.endsWith(`@${ALLOWED_DOMAIN}`)) {
      setInputError(`Email harus memakai domain @${ALLOWED_DOMAIN}.`);
      return;
    }
    if (whitelist.some((item) => item.email === email)) {
      setInputError(`${email} sudah ada di whitelist.`);
      return;
    }

    setSaving(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/whitelist`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email,
          addedBy: user.email, // Mencatat email Super Admin yang menambahkan
        }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      show({ type: "success", text: `${email} sekarang bisa masuk.` });
      setNewEmail("");
      void fetchWhitelist();
    } catch (error: unknown) {
      show({
        type: "error",
        text: `Gagal menambahkan: ${(error as Error).message}`,
      });
    } finally {
      setSaving(false);
    }
  };

  // Hapus email dari Whitelist
  const handleDelete = async (item: WhitelistItem) => {
    if (
      !user ||
      !confirm(
        `Hapus ${item.email} dari whitelist? Akun ini akan langsung keluar dari dashboard.`,
      )
    )
      return;

    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/whitelist/${item.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      show({ type: "success", text: `${item.email} dihapus dari whitelist.` });
      void fetchWhitelist();
    } catch (error) {
      console.error("Gagal menghapus email:", error);
      show({
        type: "error",
        text: `Gagal menghapus: ${(error as Error).message}`,
      });
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Whitelist Email" />
        <Card>
          <p className="text-sm font-medium text-slate-900">
            Halaman ini khusus Super Admin
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Hubungi Super Admin kalau ada staf yang perlu ditambahkan atau
            dihapus aksesnya.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Whitelist Email"
        description="Hanya email di daftar ini yang bisa masuk ke dashboard."
      />

      <Card title="Tambah email">
        <form onSubmit={handleAddEmail} noValidate>
          <label htmlFor="new-email" className="sr-only">
            Email staf
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div
              className={`flex flex-1 items-center rounded-lg border bg-white focus-within:ring-2 ${
                inputError
                  ? "border-rose-400 focus-within:ring-rose-500/30"
                  : "border-slate-300 focus-within:border-emerald-500 focus-within:ring-emerald-500/30"
              }`}
            >
              <input
                id="new-email"
                type="text"
                inputMode="email"
                autoComplete="off"
                placeholder="nama"
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value);
                  setInputError(null);
                }}
                aria-invalid={Boolean(inputError)}
                aria-describedby="new-email-hint"
                className="min-w-0 flex-1 rounded-lg bg-transparent px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              {!newEmail.includes("@") && (
                <span className="pr-3 text-sm text-slate-500">
                  @{ALLOWED_DOMAIN}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={saving || !newEmail.trim()}
              className={primaryButton}
            >
              {saving ? "Menambahkan..." : "Tambah"}
            </button>
          </div>
          <p
            id="new-email-hint"
            className={`mt-2 text-xs ${inputError ? "text-rose-600" : "text-slate-500"}`}
            role={inputError ? "alert" : undefined}
          >
            {inputError ??
              "Ketik nama depan email, atau tempel email lengkap. Akses berlaku begitu disimpan."}
          </p>
        </form>
      </Card>

      {fetchError && (
        <ErrorBanner
          message={`Daftar whitelist gagal dimuat: ${fetchError}`}
          onRetry={() => void fetchWhitelist()}
        />
      )}

      <Card
        title="Email terdaftar"
        description={fetching ? undefined : `${whitelist.length} email`}
        bodyClassName=""
      >
        {fetching ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-6">
            Memuat daftar...
          </p>
        ) : sorted.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-6">
            Belum ada email terdaftar. Tambahkan email staf lewat form di atas.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {sorted.map((item) => {
              const isOwner = item.email === SUPER_ADMIN_EMAIL;
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {item.email}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {item.createdAt
                        ? `Ditambahkan ${new Date(item.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}`
                        : "Tanggal tidak tercatat"}
                      {item.addedBy && ` oleh ${item.addedBy}`}
                    </p>
                  </div>
                  {isOwner ? (
                    <span className="shrink-0 text-xs text-slate-400">
                      Super Admin
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="shrink-0 rounded-md px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      Hapus
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Toast notice={notice} onClose={dismiss} />
    </div>
  );
}
