"use client";

import { AlertIcon, PlusIcon } from "@/components/icons";
import {
  Card,
  ErrorBanner,
  PageHeader,
  StatusBadge,
  primaryButton,
} from "@/components/ui";
import { useSchedules } from "@/hooks/useSchedules";
import {
  MEDIA_LABEL,
  channelName,
  describeRelative,
  formatDateTime,
  formatDayLabel,
  formatTime,
} from "@/lib/schedules";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

// Jadwal berikutnya yang ditampilkan di bawah jadwal terdekat
const QUEUE_PREVIEW = 4;

export default function OverviewDashboardPage() {
  const { schedules, loaded, error, refresh } = useSchedules();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(interval);
  }, []);

  const stats = useMemo(
    () => ({
      pending: schedules.filter(
        (s) => s.status === "pending" || s.status === "processing",
      ).length,
      posted: schedules.filter((s) => s.status === "posted").length,
      failed: schedules.filter((s) => s.status === "failed").length,
    }),
    [schedules],
  );

  // Antrean: sedang dikirim dulu, lalu yang menunggu urut waktu terdekat
  const queue = useMemo(
    () =>
      schedules
        .filter((s) => s.status === "pending" || s.status === "processing")
        .sort((a, b) => a.scheduledAt - b.scheduledAt),
    [schedules],
  );
  const [nextUp, ...upcoming] = queue;
  const upcomingPreview = upcoming.slice(0, QUEUE_PREVIEW);
  const hiddenCount = upcoming.length - upcomingPreview.length;

  const recent = useMemo(() => {
    const dayAgo = now - 24 * 60 * 60 * 1000;
    return schedules.filter((s) => s.scheduledAt >= dayAgo);
  }, [schedules, now]);

  const statRows = [
    { label: "Menunggu", value: stats.pending, text: "text-amber-700", bar: "bg-amber-400" },
    { label: "Terkirim", value: stats.posted, text: "text-emerald-700", bar: "bg-emerald-500" },
    { label: "Gagal", value: stats.failed, text: "text-rose-700", bar: "bg-rose-500" },
  ];
  const statTotal = stats.pending + stats.posted + stats.failed;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ringkasan"
        description="Kondisi jadwal postingan saluran Anda saat ini."
        action={
          <Link href="/dashboard/schedule" className={primaryButton}>
            <PlusIcon className="h-4 w-4" />
            Buat jadwal
          </Link>
        }
      />

      {error && (
        <ErrorBanner
          message={`Data jadwal gagal dimuat: ${error}`}
          onRetry={() => void refresh()}
        />
      )}

      {stats.failed > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertIcon className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="text-sm font-semibold text-rose-800">
                {stats.failed} jadwal gagal terkirim
              </p>
              <p className="text-sm text-rose-700">
                Cek pesan errornya, lalu kirim ulang dari halaman Jadwal
                Postingan.
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/schedule?status=failed"
            className="self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-sm font-medium text-rose-700 hover:bg-rose-100 sm:self-auto"
          >
            Lihat jadwal gagal
          </Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* ANTREAN KIRIM */}
        <Card
          title="Antrean kirim"
          description={
            loaded && queue.length > 0
              ? `${queue.length} jadwal menunggu`
              : undefined
          }
          className="lg:col-span-2"
          bodyClassName=""
        >
          {!loaded ? (
            <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-6">
              Memuat antrean...
            </p>
          ) : !nextUp ? (
            <div className="px-4 py-10 text-center sm:px-6">
              <p className="text-sm text-slate-600">
                Tidak ada jadwal yang menunggu dikirim.
              </p>
              <Link
                href="/dashboard/schedule"
                className="mt-2 inline-block text-sm font-medium text-emerald-700 hover:underline"
              >
                Buat jadwal baru
              </Link>
            </div>
          ) : (
            <>
              {/* Jadwal terdekat */}
              <div className="flex flex-col gap-4 bg-emerald-50/60 px-4 py-5 sm:flex-row sm:px-6">
                <div className="shrink-0 sm:w-36">
                  <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">
                    {nextUp.status === "processing"
                      ? "Sedang dikirim"
                      : "Berikutnya"}
                  </p>
                  <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">
                    {formatTime(nextUp.scheduledAt)}
                  </p>
                  <p className="text-sm text-slate-600">
                    {formatDayLabel(nextUp.scheduledAt, now)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-emerald-700">
                    {nextUp.status === "processing"
                      ? "sedang diproses bot"
                      : (describeRelative(nextUp.scheduledAt, now) ??
                        "di menit berikutnya")}
                  </p>
                </div>
                <div className="min-w-0 flex-1 sm:border-l sm:border-emerald-100 sm:pl-6">
                  <p className="line-clamp-4 whitespace-pre-line text-sm text-slate-800">
                    {nextUp.text}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    {channelName(nextUp.channelJid)} ·{" "}
                    {MEDIA_LABEL[nextUp.mediaType]}
                  </p>
                </div>
              </div>

              {/* Jadwal-jadwal setelahnya */}
              {upcomingPreview.length > 0 && (
                <div className="border-t border-slate-100">
                  <p className="px-4 pt-4 text-xs font-medium text-slate-500 sm:px-6">
                    Setelah itu
                  </p>
                  <ol className="divide-y divide-slate-100">
                    {upcomingPreview.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center gap-4 px-4 py-3 sm:px-6"
                      >
                        <div className="w-20 shrink-0 sm:w-28">
                          <p className="text-sm font-semibold tabular-nums text-slate-900">
                            {formatTime(item.scheduledAt)}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDayLabel(item.scheduledAt, now)}
                          </p>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-slate-800">
                            {item.text}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {channelName(item.channelJid)} ·{" "}
                            {MEDIA_LABEL[item.mediaType]}
                          </p>
                        </div>
                        <p className="hidden shrink-0 text-xs text-slate-500 sm:block">
                          {describeRelative(item.scheduledAt, now)}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {hiddenCount > 0 && (
                <div className="border-t border-slate-100 px-4 py-3 sm:px-6">
                  <Link
                    href="/dashboard/schedule?status=pending"
                    className="text-sm font-medium text-emerald-700 hover:underline"
                  >
                    +{hiddenCount} jadwal lainnya
                  </Link>
                </div>
              )}
            </>
          )}
        </Card>

        {/* STATUS */}
        <Card title="Status jadwal">
          <div
            className="flex h-2 overflow-hidden rounded-full bg-slate-100"
            role="img"
            aria-label={`${stats.pending} menunggu, ${stats.posted} terkirim, ${stats.failed} gagal`}
          >
            {statTotal > 0 &&
              statRows.map((row) =>
                row.value > 0 ? (
                  <div
                    key={row.label}
                    className={row.bar}
                    style={{ width: `${(row.value / statTotal) * 100}%` }}
                  />
                ) : null,
              )}
          </div>

          <dl className="mt-4 space-y-3">
            {statRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between">
                <dt className="flex items-center gap-2 text-sm text-slate-600">
                  <span
                    className={`h-2.5 w-2.5 rounded-sm ${row.bar}`}
                    aria-hidden="true"
                  />
                  {row.label}
                </dt>
                <dd className={`text-lg font-semibold tabular-nums ${row.text}`}>
                  {loaded ? row.value : "-"}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-400">
            Riwayat terkirim dihapus otomatis setelah 24 jam.
          </p>
        </Card>
      </div>

      <Card
        title="Aktivitas terbaru"
        description="Jadwal 24 jam terakhir dan yang akan datang"
        bodyClassName=""
      >
        {!loaded ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-6">
            Memuat aktivitas...
          </p>
        ) : recent.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500 sm:px-6">
            Belum ada aktivitas dalam 24 jam terakhir.
          </p>
        ) : (
          <ul className="max-h-120 divide-y divide-slate-100 overflow-y-auto">
            {recent.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-6"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {item.text}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDateTime(item.scheduledAt)} ·{" "}
                    {channelName(item.channelJid)} ·{" "}
                    {MEDIA_LABEL[item.mediaType]}
                  </p>
                </div>
                <div className="shrink-0">
                  <StatusBadge status={item.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
