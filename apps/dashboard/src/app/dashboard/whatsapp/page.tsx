"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { usePreview } from "@/context/PreviewContext";
import { useApi } from "@/lib/api";
import { describeFetchError, errorFromResponse } from "@/lib/httpError";
import { formatDateTime } from "@/lib/schedules";
import { describeDisconnect, formatWaNumber, type WaSession } from "@/lib/waSession";
import { Card, ErrorBanner, inputClass, labelClass, LoadingRegion, PageHeader, Skeleton, Spinner, useNotice } from "@/components/ui";
import { outlineButton, primaryButton } from "@/components/buttonStyles";
import { AlertIcon, CopyIcon, LogoutIcon } from "@/components/icons";
import { QrCode } from "@/components/whatsapp/QrCode";
import { LogoutBotDialog } from "@/components/whatsapp/LogoutBotDialog";

// Koneksi WhatsApp bot (design.md §20 / P30). Khusus Super Admin. Status diperbarui tiap 2 detik
// selama tab terlihat; QR dari gateway berganti sekitar 20 detik sekali dan ikut berganti di sini.

const POLL_MS = 2000;

// "6289675534789" → "089675534789" untuk isian nomor
const toLocal = (n: string | null | undefined) => (n ? (n.startsWith("62") ? `0${n.slice(2)}` : n) : "");
const at = (iso: string | null | undefined) => (iso ? formatDateTime(Date.parse(iso)) : "-");

type Busy = null | "restart" | "pairing" | "scan";

export default function WhatsAppPage() {
  const { isSuperAdmin } = useAuth();
  const { demo } = usePreview();
  const api = useApi();
  const { show } = useNotice();
  const [session, setSession] = useState<WaSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [tab, setTab] = useState<"qr" | "pairing">("qr");
  const [pairNumber, setPairNumber] = useState("");
  const [pairError, setPairError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const res = await api("/api/wa/session", { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw await errorFromResponse(res);
      const data = (await res.json()) as WaSession;
      setSession(data);
      setError(null);
      // Isian nomor pairing: nomor bot yang diizinkan, atau WA_PAIRING_NUMBER gateway
      setPairNumber((current) => current || toLocal(data.expectedNumber ?? data.defaultPairingNumber));
    } catch (err) {
      setError(describeFetchError(err));
    }
  }, [api]);

  // Polling hanya selama tab terlihat, supaya tab latar tidak terus memanggil gateway
  useEffect(() => {
    if (!isSuperAdmin) return;
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const first = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [isSuperAdmin, load]);

  // Hitung mundur kode pairing
  useEffect(() => {
    if (!session?.pairing) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [session?.pairing]);

  const post = async (path: string, body: unknown = {}) => {
    const res = await api(`/api/wa/session/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw await errorFromResponse(res);
    return res.json().catch(() => ({}));
  };

  const restart = async () => {
    setBusy("restart");
    try {
      await post("restart");
      show({ type: "success", text: "Menyambung ulang ke WhatsApp..." });
      await load();
    } catch (err) {
      show({ type: "error", text: `Gagal menyambung ulang: ${describeFetchError(err)}` });
    } finally {
      setBusy(null);
    }
  };

  const logout = async () => {
    try {
      await post("logout");
      show({
        type: "success",
        text: "Bot dikeluarkan. Tautkan nomor bot lagi.",
        note: demo ? "Ini simulasi, tidak ada WhatsApp yang dikeluarkan." : undefined,
      });
      setTab("qr");
      await load();
      return true;
    } catch (err) {
      show({ type: "error", text: `Gagal mengeluarkan bot: ${describeFetchError(err)}` });
      return false;
    }
  };

  const requestPairing = async (e: React.FormEvent) => {
    e.preventDefault();
    setPairError(null);
    setBusy("pairing");
    try {
      await post("pairing", { number: pairNumber });
      await load();
    } catch (err) {
      setPairError(describeFetchError(err));
    } finally {
      setBusy(null);
    }
  };

  const simulateScan = async () => {
    setBusy("scan");
    try {
      await post("simulate-scan");
      await load();
    } finally {
      setBusy(null);
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code.replace("-", ""));
      show({ type: "success", text: "Kode pairing disalin." });
    } catch {
      show({ type: "error", text: "Tidak bisa menyalin. Ketik kodenya manual." });
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Koneksi WhatsApp" />
        <Card>
          <p className="text-sm font-medium text-fg">Halaman ini khusus Super Admin</p>
          <p className="mt-1 text-sm text-muted">
            Status koneksi bot terlihat di kaki sidebar. Kalau tertulis terputus, hubungi Super Admin.
          </p>
        </Card>
      </div>
    );
  }

  const header = (
    <PageHeader
      title="Koneksi WhatsApp"
      description="Tautkan dan pantau nomor WhatsApp yang dipakai bot untuk mengirim jadwal."
    />
  );

  if (!session) {
    return (
      <div className="space-y-6">
        {header}
        {error ? (
          <ErrorBanner
            message={`Status koneksi tidak bisa dimuat: ${error}`}
            retrying={retrying}
            onRetry={async () => {
              setRetrying(true);
              await load();
              setRetrying(false);
            }}
          />
        ) : (
          <LoadingRegion label="Memuat status koneksi...">
            <Card>
              <Skeleton className="h-5 w-40" />
              <Skeleton className="mt-3 h-8 w-64 max-w-full" />
              <Skeleton className="mt-3 h-4 w-52 max-w-full" />
            </Card>
          </LoadingRegion>
        )}
      </div>
    );
  }

  const { state, waUser, pairing } = session;
  const pairingLeft = pairing ? Math.max(0, Math.round((Date.parse(pairing.expiresAt) - now) / 1000)) : 0;
  const replaced = session.lastDisconnect?.code === 440;

  return (
    <div className="space-y-6">
      {header}

      {/* Data lama tetap tampil; error polling cukup diberi tahu di atasnya */}
      {error && <ErrorBanner message={`Status terakhir mungkin usang: ${error}`} />}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3 xl:items-start">
        <div className="space-y-6 xl:col-span-2">
          {state === "open" && (
            <Card>
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
                    Terhubung
                  </p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-fg tabular-nums sm:text-3xl">
                    {formatWaNumber(waUser?.number)}
                  </p>
                  {waUser?.name && <p className="mt-0.5 text-sm text-fg-soft">{waUser.name}</p>}
                  <p className="mt-2 text-sm text-muted">Tersambung sejak {at(session.lastConnectedAt)}</p>
                </div>
                <div className="flex flex-col gap-3 sm:items-end [&>button]:min-h-11 sm:[&>button]:min-h-10">
                  <button type="button" onClick={restart} disabled={busy !== null} aria-busy={busy === "restart"} className={outlineButton}>
                    {busy === "restart" && <Spinner />}
                    Sambungkan ulang
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoutOpen(true)}
                    disabled={busy !== null}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-not-allowed disabled:opacity-60 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                  >
                    <LogoutIcon className="h-4 w-4" aria-hidden="true" />
                    Keluarkan bot
                  </button>
                </div>
              </div>
            </Card>
          )}

          {(state === "connecting" || state === "closed") && (
            <Card>
              <div role="status" className="flex items-start gap-3">
                <Spinner className="mt-0.5 h-5 w-5 text-accent-fg" />
                <div className="min-w-0">
                  <p className="font-medium text-fg">
                    {state === "connecting" ? "Menyambung ke WhatsApp..." : "Koneksi terputus, mencoba menyambung lagi..."}
                  </p>
                  {waUser?.number && <p className="mt-0.5 text-sm text-fg-soft tabular-nums">{formatWaNumber(waUser.number)}</p>}
                  {session.lastDisconnect && (
                    <p className="mt-2 text-sm text-muted">
                      Terakhir putus {at(session.lastDisconnect.at)}: {describeDisconnect(session.lastDisconnect.code)}
                    </p>
                  )}
                  <p className="mt-2 text-sm text-muted">Selama terputus, jadwal yang jatuh tempo ditahan dan dicoba ulang otomatis.</p>
                </div>
              </div>
              {replaced && (
                <p className="mt-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  Gateway berhenti menyambung karena sesi ini dibuka di server lain. Matikan gateway lain yang memakai nomor ini, lalu
                  tekan Sambungkan ulang.
                </p>
              )}
              <div className="mt-5 flex flex-col gap-3 sm:flex-row [&>button]:min-h-11 sm:[&>button]:min-h-10">
                <button type="button" onClick={restart} disabled={busy !== null} aria-busy={busy === "restart"} className={outlineButton}>
                  {busy === "restart" && <Spinner />}
                  Sambungkan ulang
                </button>
                <button
                  type="button"
                  onClick={() => setLogoutOpen(true)}
                  disabled={busy !== null || !waUser?.number}
                  className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-not-allowed disabled:opacity-60 dark:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  Keluarkan bot
                </button>
              </div>
            </Card>
          )}

          {state === "qr" && (
            <Card title="Tautkan nomor bot" description="Lakukan dari HP yang memegang nomor WhatsApp bot.">
              {session.notice && (
                <p className="mb-5 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {session.notice}
                </p>
              )}

              <div role="tablist" aria-label="Cara menautkan" className="flex items-center gap-4 border-b border-line">
                {(
                  [
                    ["qr", "Scan QR"],
                    ["pairing", "Kode pairing"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    id={`tab-${key}`}
                    aria-selected={tab === key}
                    aria-controls={`panel-${key}`}
                    onClick={() => setTab(key)}
                    className={`-mb-px min-h-11 border-b-2 pb-2 text-sm font-medium transition sm:min-h-0 ${
                      tab === key ? "border-emerald-600 text-accent-fg" : "border-transparent text-muted hover:text-fg-soft"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === "qr" ? (
                <div id="panel-qr" role="tabpanel" aria-labelledby="tab-qr" className="mt-5 flex flex-col gap-6 sm:flex-row sm:items-start">
                  <div className="w-full max-w-60 shrink-0">
                    {session.qr ? (
                      <QrCode value={session.qr} label="QR untuk menautkan WhatsApp bot" />
                    ) : (
                      <Skeleton className="aspect-square w-full" />
                    )}
                    <p className="mt-2 text-xs text-muted">QR berganti sendiri sekitar 20 detik sekali.</p>
                  </div>
                  <div className="min-w-0 text-sm text-fg-soft">
                    <ol className="list-decimal space-y-2 pl-5">
                      <li>Buka WhatsApp di HP bot.</li>
                      <li>Ketuk menu titik tiga (Android) atau Setelan (iPhone), lalu Perangkat tertaut.</li>
                      <li>Ketuk Tautkan perangkat, lalu arahkan kamera ke QR ini.</li>
                    </ol>
                    <p className="mt-4 text-muted">
                      Dashboard dibuka di HP bot itu sendiri? Pakai tab <span className="font-medium text-fg-soft">Kode pairing</span>.
                    </p>
                    {demo && (
                      <button
                        type="button"
                        onClick={simulateScan}
                        disabled={busy !== null}
                        aria-busy={busy === "scan"}
                        className={`${outlineButton} mt-5 min-h-11 sm:min-h-10`}
                      >
                        {busy === "scan" && <Spinner />}
                        Simulasikan scan (preview)
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div id="panel-pairing" role="tabpanel" aria-labelledby="tab-pairing" className="mt-5">
                  {pairing && pairingLeft > 0 ? (
                    <div>
                      <p className="text-sm text-fg-soft">Kode untuk {formatWaNumber(pairing.number)}:</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <p className="font-mono text-3xl font-semibold tracking-[0.15em] text-fg sm:text-4xl">{pairing.code}</p>
                        <button
                          type="button"
                          onClick={() => copyCode(pairing.code)}
                          aria-label="Salin kode pairing"
                          className="flex h-11 w-11 items-center justify-center rounded-lg border border-line-strong text-fg-soft hover:bg-surface-muted hover:text-fg sm:h-9 sm:w-9"
                        >
                          <CopyIcon className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-muted tabular-nums">
                        Berlaku sekitar {Math.floor(pairingLeft / 60)}:{String(pairingLeft % 60).padStart(2, "0")} lagi.
                      </p>
                      <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-fg-soft">
                        <li>Buka WhatsApp di HP bot, lalu Perangkat tertaut.</li>
                        <li>Ketuk Tautkan perangkat, lalu Tautkan dengan nomor telepon saja.</li>
                        <li>Masukkan kode di atas. Halaman ini berubah sendiri setelah tertaut.</li>
                      </ol>
                    </div>
                  ) : (
                    <form onSubmit={requestPairing} className="max-w-sm">
                      <label htmlFor="pair-number" className={labelClass}>
                        Nomor WhatsApp bot
                      </label>
                      <input
                        id="pair-number"
                        type="tel"
                        inputMode="tel"
                        autoComplete="off"
                        placeholder="0896-7553-4789"
                        value={pairNumber}
                        onChange={(e) => setPairNumber(e.target.value)}
                        aria-describedby={pairError ? "pair-error" : "pair-hint"}
                        className={inputClass}
                        required
                      />
                      {pairError ? (
                        <p id="pair-error" role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">
                          {pairError}
                        </p>
                      ) : (
                        <p id="pair-hint" className="mt-1.5 text-xs text-muted">
                          {session.expectedNumber
                            ? `Gateway ini hanya menerima ${formatWaNumber(session.expectedNumber)}.`
                            : "Boleh pakai 08xx atau +62."}
                        </p>
                      )}
                      <button type="submit" disabled={busy !== null} aria-busy={busy === "pairing"} className={`${primaryButton} mt-4 min-h-11 sm:min-h-10`}>
                        {busy === "pairing" && <Spinner />}
                        Minta kode pairing
                      </button>
                    </form>
                  )}
                </div>
              )}
            </Card>
          )}
        </div>

        <Card title="Riwayat koneksi">
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-muted">Terakhir tersambung</dt>
              <dd className="mt-0.5 text-fg">{at(session.lastConnectedAt)}</dd>
            </div>
            <div>
              <dt className="text-muted">Terakhir putus</dt>
              <dd className="mt-0.5 text-fg">
                {session.lastDisconnect ? (
                  <>
                    {at(session.lastDisconnect.at)}
                    <span className="block text-fg-soft">{describeDisconnect(session.lastDisconnect.code)}</span>
                  </>
                ) : (
                  "Belum pernah sejak gateway jalan"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Nomor yang diizinkan</dt>
              <dd className="mt-0.5 text-fg">
                {session.expectedNumber ? formatWaNumber(session.expectedNumber) : "Semua nomor (WA_EXPECTED_NUMBER kosong)"}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <LogoutBotDialog
        open={logoutOpen}
        number={waUser?.number ?? null}
        onClose={() => setLogoutOpen(false)}
        onConfirm={logout}
      />
    </div>
  );
}
