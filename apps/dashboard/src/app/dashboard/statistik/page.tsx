"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Card, ErrorBanner, PageHeader } from "@/components/ui";
import { CategoryBarChart, DailyAreaChart, DailyBarChart } from "@/components/stats/StatsCharts";
import {
  ChannelSelect,
  PostRow,
  STATS_RANGES,
  Segmented,
  SnapshotButton,
  StatsEmpty,
  StatsSkeleton,
  Tile,
  formatFetched,
  formatNumber,
  type StatsRange,
} from "@/components/stats/StatsParts";
import { useAuth } from "@/context/AuthContext";
import { useChannelStats } from "@/hooks/useChannelStats";
import {
  averageViews,
  averageViewsByType,
  postsOf,
  shortDate,
  sortPosts,
  subscriberChange,
  sumNewViews,
  totalReactions,
  type PostSort,
} from "@/lib/channelStats";
import { useChannels } from "@/context/PreviewContext";

// Halaman Statistik saluran (design.md §14 / P24 A)

const RANGE_OPTIONS = STATS_RANGES.map((r) => ({ value: r, text: `${r} hari` }));
const SORT_OPTIONS: { value: PostSort; text: string }[] = [
  { value: "views", text: "View" },
  { value: "reactions", text: "Reaksi" },
  { value: "recent", text: "Terbaru" },
];
const POSTS_STEP = 10;

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line p-4">
      <h2 className="mb-3 text-sm font-medium text-fg-soft">{title}</h2>
      {children}
    </section>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="rounded-lg bg-surface-muted px-4 py-3 text-sm text-muted">{children}</p>
);

export default function StatistikPage() {
  const { isSuperAdmin } = useAuth();
  const channels = useChannels();
  const [jid, setJid] = useState(channels[0]?.channel_jid ?? "");
  const [days, setDays] = useState<StatsRange>(30);
  const [sort, setSort] = useState<PostSort>("views");
  const [shown, setShown] = useState(POSTS_STEP);
  const { data, error, loading, snapshotting, reload, takeSnapshot } = useChannelStats(jid, days);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);

  const series = data?.jid === jid ? data : null;
  const posts = useMemo(() => (series ? postsOf(series) : []), [series]);
  const sorted = useMemo(() => sortPosts(posts, sort), [posts, sort]);
  const byType = useMemo(
    () => averageViewsByType(posts).map((t) => ({ title: t.label, value: t.average })),
    [posts],
  );
  const reactions = (series?.reactionTotals ?? []).map((r) => ({ title: r.code, value: r.count }));

  const change = series ? subscriberChange(series.days) : null;
  const newViews = series ? sumNewViews(series.days) : null;
  const avg = averageViews(posts);
  const enoughForCharts = (series?.days.length ?? 0) >= 2;

  const onSnapshot = async () => setSnapshotError(await takeSnapshot());

  return (
    <div className="space-y-6">
      <title>Statistik · WAWA Scheduler</title>
      <PageHeader
        title="Statistik saluran"
        description={
          series?.latest
            ? `Diperbarui tiap hari pukul 03.00 WIB. Data terakhir ${formatFetched(series.latest.fetchedAt)}.`
            : "Diperbarui tiap hari pukul 03.00 WIB."
        }
        action={isSuperAdmin && series?.tracked ? <SnapshotButton busy={snapshotting} onClick={onSnapshot} /> : undefined}
      />

      {!channels.length ? (
        <Note>Belum ada saluran. Isi NEXT_PUBLIC_CHANNELS saat build dashboard.</Note>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <ChannelSelect value={jid} onChange={setJid} />
            <Segmented label="Rentang waktu" options={RANGE_OPTIONS} value={days} onChange={setDays} />
          </div>

          {snapshotError && <ErrorBanner message={snapshotError} />}

          {error && !series ? (
            <ErrorBanner message={`Statistik belum bisa dimuat. ${error}`} onRetry={reload} retrying={loading} />
          ) : !series ? (
            <StatsSkeleton tiles={4} charts={4} />
          ) : !series.latest ? (
            <StatsEmpty tracked={series.tracked} />
          ) : (
            <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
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
                  label={`View baru, ${days} hari`}
                  value={newViews === null ? "-" : formatNumber(newViews)}
                  note={newViews === null ? "Dihitung mulai hari kedua data" : undefined}
                />
                <Tile
                  label="Reaksi"
                  value={formatNumber(totalReactions(posts))}
                  note={`Dari ${formatNumber(posts.length)} postingan`}
                />
                <Tile
                  label="Rata-rata view per postingan"
                  value={avg === null ? "-" : formatNumber(avg)}
                />
              </div>

              <div className="grid gap-4 xl:grid-cols-2">
                <Panel title="Pengikut per hari">
                  {enoughForCharts ? (
                    <DailyAreaChart
                      days={series.days}
                      value={(d) => d.subscribers}
                      title="Grafik pengikut per hari"
                      unit="pengikut"
                    />
                  ) : (
                    <Note>Grafik muncul setelah 2 hari data.</Note>
                  )}
                </Panel>
                <Panel title="View baru per hari">
                  {enoughForCharts ? (
                    <DailyBarChart
                      days={series.days}
                      value={(d) => d.newViews}
                      title="Grafik view baru per hari"
                      unit="view baru"
                    />
                  ) : (
                    <Note>Grafik muncul setelah 2 hari data.</Note>
                  )}
                </Panel>
                <Panel title="Rata-rata view per jenis postingan">
                  {byType.length ? (
                    <CategoryBarChart data={byType} title="Rata-rata view per jenis postingan" unit="view rata-rata" />
                  ) : (
                    <Note>Jenis postingan belum diketahui. Terisi untuk jadwal yang terkirim setelah statistik aktif.</Note>
                  )}
                </Panel>
                <Panel title="Reaksi per emoji">
                  {reactions.length ? (
                    <CategoryBarChart data={reactions} title="Jumlah reaksi per emoji" unit="reaksi" />
                  ) : (
                    <Note>Belum ada reaksi di rentang ini.</Note>
                  )}
                </Panel>
              </div>

              <details className="rounded-lg border border-line">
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

              <Card
                title={`Semua postingan, ${days} hari terakhir`}
                description={`${formatNumber(posts.length)} postingan. View dan reaksi dari data terakhir.`}
                action={<Segmented label="Urutkan postingan" options={SORT_OPTIONS} value={sort} onChange={setSort} />}
                bodyClassName="px-4 sm:px-6"
              >
                {sorted.length ? (
                  <>
                    <ol className="divide-y divide-line">
                      {sorted.slice(0, shown).map((p) => (
                        <PostRow key={p.messageId} post={p} />
                      ))}
                    </ol>
                    {sorted.length > shown && (
                      <div className="border-t border-line py-3 text-center">
                        <button
                          type="button"
                          onClick={() => setShown((n) => n + POSTS_STEP)}
                          className="min-h-11 rounded-md px-3 text-sm font-medium text-accent-fg hover:underline focus-visible:outline-2 focus-visible:outline-accent sm:min-h-9"
                        >
                          Tampilkan {Math.min(POSTS_STEP, sorted.length - shown)} lagi
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="py-6 text-sm text-muted">Belum ada postingan di rentang ini.</p>
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
