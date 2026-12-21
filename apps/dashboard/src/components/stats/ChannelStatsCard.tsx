"use client";

import { useState } from "react";
import { Card, ErrorBanner, LoadingRegion, Skeleton, Spinner, outlineButton } from "@/components/ui";
import { DailyChart } from "@/components/stats/DailyChart";
import { useAuth } from "@/context/AuthContext";
import { useChannelStats } from "@/hooks/useChannelStats";
import { shortDate, subscriberChange, sumNewViews, type TopPost } from "@/lib/channelStats";
import { MEDIA_LABEL } from "@/lib/schedules";
import CHANNELS from "@/utils/constants/channels";

// Statistik saluran di Ringkasan (design.md §13 / P23)

const RANGES = [7, 30, 90] as const;
const formatNumber = (n: number) => n.toLocaleString("id-ID");
const formatFetched = (ms: number) =>
  new Date(ms).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Tile({ label, value, note }: { label: string; value: string; note?: string | undefined }) {
  return (
    <div className="rounded-lg border border-line px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-fg">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
    </div>
  );
}

function PostRow({ post, rank }: { post: TopPost; rank: number }) {
  const posted = post.timestamp
    ? new Date(post.timestamp * 1000).toLocaleDateString("id-ID", { day: "numeric", month: "short" })
    : null;
  const meta = [
    post.mediaType ? MEDIA_LABEL[post.mediaType] : null,
    posted,
    post.createdByName,
  ].filter(Boolean);
  return (
    <li className="flex items-start gap-3 py-3">
      <span className="w-5 shrink-0 pt-0.5 text-right text-sm font-semibold text-muted tabular-nums">{rank}</span>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm text-fg wrap-break-word">
          {post.summary ?? (
            <span className="text-muted">Tanpa catatan jadwal (dikirim dari aplikasi atau sebelum statistik aktif)</span>
          )}
        </p>
        {meta.length > 0 && <p className="mt-0.5 text-xs text-muted">{meta.join(" · ")}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold text-fg tabular-nums">{formatNumber(post.views)}</p>
        <p className="text-xs text-muted">
          dilihat{post.reactions > 0 ? ` · ${formatNumber(post.reactions)} reaksi` : ""}
        </p>
      </div>
    </li>
  );
}

export function ChannelStatsCard() {
  const { isSuperAdmin } = useAuth();
  const [jid, setJid] = useState(CHANNELS[0]?.channel_jid ?? "");
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const { data, error, loading, snapshotting, reload, takeSnapshot } = useChannelStats(jid, days);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);

  if (!CHANNELS.length) return null;

  const series = data?.jid === jid ? data : null;
  const change = series ? subscriberChange(series.days) : null;
  const newViews = series ? sumNewViews(series.days) : null;
  const enoughForCharts = (series?.days.length ?? 0) >= 2;

  const onSnapshot = async () => {
    setSnapshotError(await takeSnapshot());
  };

  return (
    <Card
      title="Statistik saluran"
      description={
        series?.latest
          ? `Diperbarui tiap hari pukul 03.00 WIB. Data terakhir ${formatFetched(series.latest.fetchedAt)}.`
          : "Diperbarui tiap hari pukul 03.00 WIB."
      }
      action={
        isSuperAdmin && series?.tracked ? (
          <button
            type="button"
            onClick={onSnapshot}
            disabled={snapshotting}
            aria-busy={snapshotting}
            className={`${outlineButton} min-h-11 px-3 py-1.5 text-xs sm:min-h-9`}
          >
            {snapshotting && <Spinner />}
            {snapshotting ? "Mengambil..." : "Ambil data sekarang"}
          </button>
        ) : undefined
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          {CHANNELS.length > 1 && (
            <label className="flex items-center gap-2 text-sm text-fg-soft">
              <span>Saluran</span>
              <select
                value={jid}
                onChange={(e) => setJid(e.target.value)}
                className="min-h-11 rounded-lg border border-line-strong bg-surface px-3 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent sm:min-h-9"
              >
                {CHANNELS.map((c) => (
                  <option key={c.channel_jid} value={c.channel_jid}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div role="group" aria-label="Rentang waktu" className="inline-flex rounded-lg bg-surface-muted p-1">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={days === r}
                onClick={() => setDays(r)}
                className={`min-h-9 rounded-md px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
                  days === r ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
                }`}
              >
                {r} hari
              </button>
            ))}
          </div>
        </div>

        {snapshotError && <ErrorBanner message={snapshotError} />}

        {error && !series ? (
          <ErrorBanner message={`Statistik belum bisa dimuat. ${error}`} onRetry={reload} retrying={loading} />
        ) : !series ? (
          <LoadingRegion label="Memuat statistik saluran" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
            <Skeleton className="h-44" />
          </LoadingRegion>
        ) : !series.latest ? (
          <div className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center">
            <p className="text-sm font-medium text-fg">Belum ada data statistik</p>
            <p className="mt-1 text-sm text-muted">
              {series.tracked
                ? "Data pertama diambil pukul 03.00 WIB. Grafik muncul setelah 2 hari data."
                : "Saluran ini belum dipantau. Tambahkan JID-nya ke STATS_CHANNEL_JIDS di server API."}
            </p>
          </div>
        ) : (
          <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Tile
                label="Pengikut"
                value={series.latest.subscribers === null ? "-" : formatNumber(series.latest.subscribers)}
                note={
                  change
                    ? `${change.delta > 0 ? "+" : ""}${formatNumber(change.delta)} sejak ${shortDate(change.since)}`
                    : undefined
                }
              />
              <Tile
                label={`View baru, ${days} hari terakhir`}
                value={newViews === null ? "-" : formatNumber(newViews)}
                note={newViews === null ? "Dihitung mulai hari kedua data" : undefined}
              />
            </div>

            {enoughForCharts ? (
              <div className="grid gap-6 xl:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-sm font-medium text-fg-soft">Pengikut per hari</h3>
                  <DailyChart
                    days={series.days}
                    kind="line"
                    value={(d) => d.subscribers}
                    label="Grafik pengikut per hari"
                    unit="pengikut"
                  />
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-medium text-fg-soft">View baru per hari</h3>
                  <DailyChart
                    days={series.days}
                    kind="bar"
                    value={(d) => d.newViews}
                    label="Grafik view baru per hari"
                    unit="view baru"
                  />
                </div>
              </div>
            ) : (
              <p className="rounded-lg bg-surface-muted px-4 py-3 text-sm text-muted">
                Statistik mulai terkumpul. Grafik muncul setelah 2 hari data.
              </p>
            )}

            <details className="group rounded-lg border border-line">
              <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-fg-soft hover:text-fg focus-visible:outline-2 focus-visible:outline-accent">
                Lihat angka per hari (tabel)
              </summary>
              <div className="max-h-72 overflow-auto border-t border-line">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-medium">Tanggal</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">Pengikut</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">View baru</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {[...series.days].reverse().map((d) => (
                      <tr key={d.date} className="border-t border-line">
                        <td className="px-4 py-2 text-fg-soft">{shortDate(d.date)}</td>
                        <td className="px-4 py-2 text-right text-fg">
                          {d.subscribers === null ? "-" : formatNumber(d.subscribers)}
                        </td>
                        <td className="px-4 py-2 text-right text-fg">
                          {d.newViews === null ? "-" : formatNumber(d.newViews)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>

            <div>
              <h3 className="text-sm font-medium text-fg-soft">Paling banyak dilihat, {days} hari terakhir</h3>
              {series.topPosts.length ? (
                <ol className="divide-y divide-line">
                  {series.topPosts.map((p, i) => (
                    <PostRow key={p.messageId} post={p} rank={i + 1} />
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-sm text-muted">Belum ada postingan dengan data view di rentang ini.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
