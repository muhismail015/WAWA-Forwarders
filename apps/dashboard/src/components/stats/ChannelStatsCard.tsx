"use client";

import Link from "next/link";
import { useState } from "react";
import { Card, ErrorBanner, outlineButton } from "@/components/ui";
import { ChannelSelect, PostRow, StatsEmpty, StatsSkeleton, Tile, formatFetched, formatNumber } from "./StatsParts";
import { useChannelStats } from "@/hooks/useChannelStats";
import { shortDate, subscriberChange, sumNewViews } from "@/lib/channelStats";
import { useChannels, useHref } from "@/context/PreviewContext";

// Ringkasan statistik di halaman Ringkasan: angka utama dan 3 postingan teratas, 30 hari.
// Grafik dan rincian ada di /dashboard/statistik (design.md §14 / P24 A).
const DAYS = 30;

export function ChannelStatsCard() {
  const channels = useChannels();
  const href = useHref();
  const [jid, setJid] = useState(channels[0]?.channel_jid ?? "");
  const { data, error, loading, reload } = useChannelStats(jid, DAYS);

  if (!channels.length) return null;

  const series = data?.jid === jid ? data : null;
  const change = series ? subscriberChange(series.days) : null;
  const newViews = series ? sumNewViews(series.days) : null;

  return (
    <Card
      title="Statistik saluran"
      description={
        series?.latest
          ? `${DAYS} hari terakhir. Data terakhir ${formatFetched(series.latest.fetchedAt)}.`
          : `${DAYS} hari terakhir, diperbarui tiap hari pukul 03.00 WIB.`
      }
      action={
        <Link href={href("/statistik")} className={`${outlineButton} min-h-11 px-3 py-1.5 text-xs sm:min-h-9`}>
          Lihat statistik lengkap
        </Link>
      }
    >
      <div className="space-y-5">
        <ChannelSelect value={jid} onChange={setJid} />

        {error && !series ? (
          <ErrorBanner message={`Statistik belum bisa dimuat. ${error}`} onRetry={reload} retrying={loading} />
        ) : !series ? (
          <StatsSkeleton charts={0} />
        ) : !series.latest ? (
          <StatsEmpty tracked={series.tracked} />
        ) : (
          <div className="space-y-5" aria-busy={loading}>
            <div className="grid grid-cols-2 gap-3">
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
                label={`View baru, ${DAYS} hari terakhir`}
                value={newViews === null ? "-" : formatNumber(newViews)}
                note={newViews === null ? "Dihitung mulai hari kedua data" : undefined}
              />
            </div>

            <div>
              <h3 className="text-sm font-medium text-fg-soft">Paling banyak dilihat</h3>
              {series.topPosts.length ? (
                <ol className="divide-y divide-line">
                  {series.topPosts.slice(0, 3).map((p, i) => (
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
