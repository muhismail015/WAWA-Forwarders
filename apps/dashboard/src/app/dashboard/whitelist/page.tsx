"use client";

import {
  useAuth,
  ALLOWED_DOMAIN,
  SUPER_ADMIN_EMAIL,
} from "@/context/AuthContext";
import {
  Card,
  ErrorBanner,
  LoadingRegion,
  PageHeader,
  Skeleton,
  Spinner,
  Toast,
  primaryButton,
  rowButton,
  useNotice,
} from "@/components/ui";
import {
  API_BASE_URL,
  FETCH_TIMEOUT_MS,
  describeFetchError,
} from "@/lib/schedules";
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
  const [retrying, setRetrying] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchWhitelist = useCallback(async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/whitelist`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setWhitelist((await res.json()) as WhitelistItem[]);
      setFetchError(null);
    } catch (error) {
      console.error("Gagal mengambil data whitelist:", error);
      setFetchError(describeFetchError(error));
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

    setDeletingId(item.id);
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
    } finally {
      setDeletingId(null);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Whitelist Email" />
        <Card>
          <p className="text-sm font-medium text-fg">
            Halaman ini khusus Super Admin
          </p>
          <p className="mt-1 text-sm text-muted">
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
              className={`flex flex-1 items-center rounded-lg border bg-surface focus-within:ring-2 ${
                inputError
                  ? "border-rose-400 dark:border-rose-700 focus-within:ring-rose-500/30"
                  : "border-line-strong focus-within:border-emerald-500 focus-within:ring-emerald-500/30"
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
                className="min-w-0 flex-1 rounded-lg bg-transparent px-3 py-2 text-sm text-fg placeholder:text-muted focus:outline-none"
              />
              {!newEmail.includes("@") && (
                <span className="pr-3 text-sm text-muted">
                  @{ALLOWED_DOMAIN}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={saving || !newEmail.trim()}
              aria-busy={saving}
              className={primaryButton}
            >
              {saving && <Spinner />}
              {saving ? "Menambahkan..." : "Tambah"}
            </button>
          </div>
          <p
            id="new-email-hint"
            className={`mt-2 text-xs ${inputError ? "text-rose-700 dark:text-rose-300" : "text-muted"}`}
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
          onRetry={() => {
            setRetrying(true);
            void fetchWhitelist().finally(() => setRetrying(false));
          }}
          retrying={retrying}
        />
      )}

      <Card
        title="Email terdaftar"
        description={
          fetching || (fetchError && whitelist.length === 0)
            ? undefined
            : `${whitelist.length} email`
        }
        bodyClassName=""
      >
        {fetching ? (
          <LoadingRegion label="Memuat daftar email...">
            <ul className="divide-y divide-line">
              {[0, 1, 2].map((i) => (
                <li
                  key={i}
                  className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-56 max-w-full" />
                    <Skeleton className="h-3 w-40 max-w-full" />
                  </div>
                  <Skeleton className="h-6 w-14 shrink-0" />
                </li>
              ))}
            </ul>
          </LoadingRegion>
        ) : sorted.length === 0 && fetchError ? (
          <p className="px-4 py-8 text-center text-sm text-muted sm:px-6">
            Daftar email belum bisa dimuat.
          </p>
        ) : sorted.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted sm:px-6">
            Belum ada email terdaftar. Tambahkan email staf lewat form di atas.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {sorted.map((item) => {
              const isOwner = item.email === SUPER_ADMIN_EMAIL;
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-fg">
                      {item.email}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {item.createdAt
                        ? `Ditambahkan ${new Date(item.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}`
                        : "Tanggal tidak tercatat"}
                      {item.addedBy && ` oleh ${item.addedBy}`}
                    </p>
                  </div>
                  {isOwner ? (
                    <span className="shrink-0 text-xs text-muted">
                      Super Admin
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      disabled={deletingId !== null}
                      aria-busy={deletingId === item.id}
                      className={`${rowButton} shrink-0 text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40`}
                    >
                      {deletingId === item.id && (
                        <Spinner className="h-3.5 w-3.5" />
                      )}
                      {deletingId === item.id ? "Menghapus..." : "Hapus"}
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
