"use client";

import { PlusIcon } from "@/components/icons";
import {
  Card,
  ErrorBanner,
  LoadingRegion,
  PageHeader,
  Skeleton,
  StatusBadge,
  UserAvatar,
  primaryButton,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useHref } from "@/context/PreviewContext";
import { useSchedules } from "@/hooks/useSchedules";
import { ChannelStatsCard } from "@/components/stats/ChannelStatsCard";
import { authorOf, type Author } from "@/lib/authors";
import { BACK, FRONT } from "@/components/logo";
import { lastPosted, postSummary } from "@/lib/postContent";
import {
  mediaLabel,
  type ScheduleItem,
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

// Avatar + nama pembuat jadwal (jadwal tim, P19)
function AuthorChip({ author, size = 20 }: { author: Author; size?: number }) {
  return (
    <span
      className="inline-flex min-w-0 items-center gap-1.5"
      title={author.email ?? undefined}
    >
      <UserAvatar
        photoURL={author.photoURL}
        name={author.name}
        email={author.email}
        size={size}
      />
      <span className="truncate font-medium text-fg-soft">
        {author.name}
        {author.isMe && " (Anda)"}
      </span>
    </span>
  );
}

// Kerangka antrean: blok jadwal terdekat + beberapa baris, sama bentuknya dengan isi asli
function QueueSkeleton() {
  return (
    <LoadingRegion label="Memuat antrean...">
      <div className="flex flex-col gap-4 px-4 py-5 sm:flex-row sm:px-6">
        <div className="shrink-0 space-y-2 sm:w-36">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className="min-w-0 flex-1 space-y-2 sm:border-l sm:border-line sm:pl-6">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="mt-3 h-3 w-32" />
        </div>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {[0, 1].map((i) => (
          <li key={i} className="flex items-center gap-4 px-4 py-3 sm:px-6">
            <div className="w-20 shrink-0 space-y-1.5 sm:w-28">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-3 w-16" />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </li>
        ))}
      </ul>
    </LoadingRegion>
  );
}

// Antrean kosong: dua gelembung logo dalam versi "belum terisi" (garis putus-putus),
// ajakan membuat jadwal, dan satu baris kecil postingan terakhir yang terkirim.
function EmptyQueue({ last, uid }: { last: ScheduleItem | null; uid?: string | undefined }) {
  const href = useHref();
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center sm:px-6">
      <svg width="72" height="72" viewBox="0 0 48 48" aria-hidden="true" className="mb-4">
        <path
          d={BACK}
          className="fill-none stroke-slate-400 dark:stroke-slate-500"
          strokeWidth="1.25"
          strokeDasharray="2.5 2"
        />
        <path
          d={FRONT}
          className="fill-emerald-50 stroke-emerald-400 dark:fill-emerald-950/60 dark:stroke-emerald-600"
          strokeWidth="1.25"
        />
        {[14.5, 19, 23.5].map((cx) => (
          <circle key={cx} cx={cx} cy="18.5" r="1.4" className="fill-emerald-400 dark:fill-emerald-500" />
        ))}
      </svg>
      <p className="text-base font-semibold text-fg">Antrean sedang kosong</p>
      <p className="mt-1 max-w-sm text-sm text-fg-soft">
        Belum ada postingan yang menunggu dikirim ke saluran. Jadwal yang Anda
        buat akan muncul di sini.
      </p>
      <Link href={href("/schedule")} className={`${primaryButton} mt-5`}>
        <PlusIcon className="h-4 w-4" />
        Buat jadwal
      </Link>
      {last && (
        <p className="mt-6 max-w-full truncate text-xs text-muted">
          Terakhir terkirim{" "}
          <span className="text-fg-soft">“{postSummary(last)}”</span> ·{" "}
          {formatDateTime(last.updatedAt ?? last.scheduledAt)} ·{" "}
          {authorOf(last, uid).name}
        </p>
      )}
    </div>
  );
}

function ActivitySkeleton() {
  return (
    <LoadingRegion label="Memuat aktivitas...">
      <ul className="divide-y divide-line">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex items-center gap-4 px-4 py-3 sm:px-6">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
            <Skeleton className="h-5 w-16 shrink-0" />
          </li>
        ))}
      </ul>
    </LoadingRegion>
  );
}

export default function OverviewDashboardPage() {
  const { user } = useAuth();
  const href = useHref();
  const { schedules, loaded, error, refreshing, refresh } = useSchedules();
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

  // Gagal dimuat dan belum ada data sama sekali: jangan tampilkan keadaan "kosong"
  const unavailable = loaded && Boolean(error) && schedules.length === 0;

  // Kotak status di paling atas. Tiap kotak membuka halaman Jadwal dengan filter yang sama.
  const statusTiles = [
    {
      label: "Menunggu",
      value: stats.pending,
      href: href("/schedule?status=pending"),
      dot: "bg-amber-400",
      note: nextUp
        ? `Berikutnya: ${formatDayLabel(nextUp.scheduledAt, now)}, ${formatTime(nextUp.scheduledAt)}`
        : "Antrean kosong",
      alert: false,
    },
    {
      label: "Terkirim",
      value: stats.posted,
      href: href("/schedule?status=posted"),
      dot: "bg-emerald-500",
      note: "Riwayat 24 jam terakhir",
      alert: false,
    },
    {
      label: "Gagal",
      value: stats.failed,
      href: href("/schedule?status=failed"),
      dot: "bg-rose-500",
      note: stats.failed > 0 ? "Cek errornya, lalu kirim ulang" : "Tidak ada yang gagal",
      alert: stats.failed > 0,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ringkasan"
        description="Kondisi jadwal postingan saluran seluruh staf saat ini."
        action={
          <Link href={href("/schedule")} className={primaryButton}>
            <PlusIcon className="h-4 w-4" />
            Buat jadwal
          </Link>
        }
      />

      {error && (
        <ErrorBanner
          message={`Data jadwal gagal dimuat: ${error}`}
          onRetry={() => void refresh()}
          retrying={refreshing}
        />
      )}

      {/* STATUS: kotak bisa diklik, langsung memfilter halaman Jadwal */}
      <nav aria-label="Status jadwal" className="grid grid-cols-3 gap-3">
        {statusTiles.map((tile) => (
          <Link
            key={tile.label}
            href={tile.href}
            className={`rounded-xl border px-3 py-3 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-5 sm:py-4 ${
              tile.alert
                ? "border-rose-300 bg-rose-50 hover:border-rose-400 dark:border-rose-800 dark:bg-rose-950/40 dark:hover:border-rose-700"
                : "border-line bg-surface hover:border-line-strong"
            }`}
          >
            <span className="flex items-center gap-2 text-xs font-medium text-fg-soft sm:text-sm">
              <span className={`h-2 w-2 shrink-0 rounded-full ${tile.dot}`} aria-hidden="true" />
              {tile.label}
            </span>
            <span
              className={`mt-1 block text-2xl font-semibold tabular-nums sm:text-3xl ${
                tile.alert ? "text-rose-700 dark:text-rose-300" : "text-fg"
              }`}
            >
              {!loaded ? <Skeleton className="mt-1 h-8 w-10" /> : unavailable ? "-" : tile.value}
            </span>
            {loaded && !unavailable && (
              <span
                className={`mt-1 hidden text-xs sm:block ${
                  tile.alert ? "text-rose-700 dark:text-rose-300" : "text-muted"
                }`}
              >
                {tile.note}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {/* Desktop lebar: kiri Statistik + Antrean, kanan Aktivitas setinggi kolom kiri.
          Di bawah xl semuanya bertumpuk satu kolom. */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="min-w-0 space-y-6">
      <ChannelStatsCard />

      {/* ANTREAN KIRIM */}
      <Card
        title="Antrean kirim"
        description={
          loaded && !unavailable && queue.length > 0
            ? `${queue.length} jadwal menunggu`
            : undefined
        }
        bodyClassName=""
      >
        {!loaded ? (
          <QueueSkeleton />
        ) : unavailable ? (
          <p className="px-4 py-10 text-center text-sm text-muted sm:px-6">
            Antrean belum bisa dimuat.
          </p>
        ) : !nextUp ? (
          <EmptyQueue last={lastPosted(schedules)} uid={user?.uid} />
        ) : (
          <>
            {/* Jadwal terdekat */}
            <div className="flex flex-col gap-4 bg-emerald-50/60 dark:bg-emerald-950/30 px-4 py-5 sm:flex-row sm:px-6">
              <div className="shrink-0 sm:w-36">
                <p className="text-xs font-medium uppercase tracking-wide text-accent-fg">
                  {nextUp.status === "processing"
                    ? "Sedang dikirim"
                    : "Berikutnya"}
                </p>
                <p className="mt-1 text-3xl font-semibold tabular-nums text-fg">
                  {formatTime(nextUp.scheduledAt)}
                </p>
                <p className="text-sm text-fg-soft">
                  {formatDayLabel(nextUp.scheduledAt, now)}
                </p>
                <p className="mt-1 text-xs font-medium text-accent-fg">
                  {nextUp.status === "processing"
                    ? "sedang diproses bot"
                    : (describeRelative(nextUp.scheduledAt, now) ??
                      "di menit berikutnya")}
                </p>
              </div>
              <div className="min-w-0 flex-1 sm:border-l sm:border-emerald-100 sm:dark:border-emerald-800 sm:pl-6">
                <p className="mb-2 flex text-xs">
                  <AuthorChip author={authorOf(nextUp, user?.uid)} size={24} />
                </p>
                <p className="line-clamp-4 whitespace-pre-line text-sm text-fg">
                  {postSummary(nextUp)}
                </p>
                <p className="mt-2 text-xs text-muted">
                  {channelName(nextUp.channelJid)} ·{" "}
                  {mediaLabel(nextUp.mediaType)}
                </p>
              </div>
            </div>

            {/* Jadwal-jadwal setelahnya */}
            {upcomingPreview.length > 0 && (
              <div className="border-t border-line">
                <p className="px-4 pt-4 text-xs font-medium text-muted sm:px-6">
                  Setelah itu
                </p>
                <ol className="divide-y divide-line">
                  {upcomingPreview.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-4 px-4 py-3 sm:px-6"
                    >
                      <div className="w-20 shrink-0 sm:w-28">
                        <p className="text-sm font-semibold tabular-nums text-fg">
                          {formatTime(item.scheduledAt)}
                        </p>
                        <p className="text-xs text-muted">
                          {formatDayLabel(item.scheduledAt, now)}
                        </p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-fg">
                          {postSummary(item)}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {authorOf(item, user?.uid).name} ·{" "}
                          {channelName(item.channelJid)} ·{" "}
                          {mediaLabel(item.mediaType)}
                        </p>
                      </div>
                      <p className="hidden shrink-0 text-xs text-muted sm:block">
                        {describeRelative(item.scheduledAt, now)}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {hiddenCount > 0 && (
              <div className="border-t border-line px-4 py-3 sm:px-6">
                <Link
                  href={href("/schedule?status=pending")}
                  className="text-sm font-medium text-accent-fg hover:underline"
                >
                  +{hiddenCount} jadwal lainnya
                </Link>
              </div>
            )}
          </>
        )}
      </Card>
      </div>

      {/* Kolom kanan: di xl kartu mengisi tinggi kolom kiri (absolute), isinya scroll */}
      <div className="min-w-0 xl:relative">
      <Card
        title="Aktivitas terbaru"
        description="Jadwal 24 jam terakhir dan yang akan datang"
        className="flex flex-col xl:absolute xl:inset-0"
        bodyClassName="flex min-h-0 flex-1 flex-col"
      >
        {!loaded ? (
          <ActivitySkeleton />
        ) : unavailable ? (
          <p className="px-4 py-8 text-center text-sm text-muted sm:px-6">
            Aktivitas belum bisa dimuat.
          </p>
        ) : recent.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted sm:px-6">
            Belum ada aktivitas dalam 24 jam terakhir.
          </p>
        ) : (
          <ul className="max-h-96 min-h-0 flex-1 divide-y divide-line overflow-y-auto xl:max-h-none">
            {recent.map((item) => (
              <li key={item.id} className="px-4 py-3 sm:px-5">
                {/* Badge di baris pembuat, jadi tetap rapi di kolom sempit */}
                <div className="flex items-center justify-between gap-3">
                  <p className="flex min-w-0 text-xs">
                    <AuthorChip author={authorOf(item, user?.uid)} />
                  </p>
                  <span className="shrink-0">
                    <StatusBadge status={item.status} />
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 break-words text-sm font-medium text-fg">
                  {postSummary(item)}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {formatDateTime(item.scheduledAt)} ·{" "}
                  {channelName(item.channelJid)} ·{" "}
                  {mediaLabel(item.mediaType)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
      </div>
      </div>
    </div>
  );
}
