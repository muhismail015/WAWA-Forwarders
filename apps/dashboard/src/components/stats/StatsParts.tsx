"use client";

import { LoadingRegion, Skeleton, Spinner, outlineButton } from "@/components/ui";
import { postTitle, type PostStats } from "@/lib/channelStats";
import { MEDIA_LABEL } from "@/lib/schedules";
import { useChannels } from "@/context/PreviewContext";

// Bagian yang dipakai bersama kartu Ringkasan dan halaman Statistik (design.md §13, §14)

export const STATS_RANGES = [7, 30, 90] as const;
export type StatsRange = (typeof STATS_RANGES)[number];

export const formatNumber = (n: number) => n.toLocaleString("id-ID");
export const formatFetched = (ms: number) =>
  new Date(ms).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function Tile({ label, value, note }: { label: string; value: string; note?: string | undefined }) {
  return (
    <div className="min-w-0 rounded-lg border border-line px-3 py-3 sm:px-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-fg tabular-nums">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
    </div>
  );
}

export function PostRow({ post, rank }: { post: PostStats; rank?: number }) {
  const title = postTitle(post);
  const posted = post.timestamp
    ? new Date(post.timestamp * 1000).toLocaleDateString("id-ID", { day: "numeric", month: "short" })
    : null;
  const meta = [post.mediaType ? MEDIA_LABEL[post.mediaType] : null, posted, post.createdByName].filter(Boolean);
  return (
    <li className="flex items-start gap-3 py-3">
      {rank !== undefined && (
        <span className="w-5 shrink-0 pt-0.5 text-right text-sm font-semibold text-muted tabular-nums">{rank}</span>
      )}
      <div className="min-w-0 flex-1">
        <p className={`line-clamp-2 text-sm wrap-break-word ${title.muted ? "text-muted" : "text-fg"}`}>{title.text}</p>
        {meta.length > 0 && <p className="mt-0.5 text-xs text-muted">{meta.join(" · ")}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold text-fg tabular-nums">
          {post.views === null ? "-" : formatNumber(post.views)}
        </p>
        <p className="text-xs text-muted">
          dilihat{post.reactions > 0 ? ` · ${formatNumber(post.reactions)} reaksi` : ""}
        </p>
      </div>
    </li>
  );
}

export function ChannelSelect({ value, onChange }: { value: string; onChange: (jid: string) => void }) {
  const channels = useChannels();
  if (channels.length < 2) return null;
  return (
    <label className="flex items-center gap-2 text-sm text-fg-soft">
      <span>Saluran</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 cursor-pointer rounded-lg border border-line-strong bg-surface px-3 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent sm:min-h-9"
      >
        {channels.map((c) => (
          <option key={c.channel_jid} value={c.channel_jid}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}

// Tombol pilihan bersama: rentang hari dan urutan daftar postingan
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; text: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-lg bg-surface-muted p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-9 rounded-md px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
            value === o.value ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
          }`}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}

export function SnapshotButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-busy={busy}
      className={`${outlineButton} min-h-11 px-3 py-1.5 text-xs sm:min-h-9`}
    >
      {busy && <Spinner />}
      {busy ? "Mengambil..." : "Ambil data sekarang"}
    </button>
  );
}

export function StatsEmpty({ tracked }: { tracked: boolean }) {
  return (
    <div className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center">
      <p className="text-sm font-medium text-fg">Belum ada data statistik</p>
      <p className="mt-1 text-sm text-muted">
        {tracked
          ? "Data pertama diambil pukul 03.00 WIB. Grafik muncul setelah 2 hari data."
          : "Saluran ini belum dipantau. Tambahkan JID-nya ke STATS_CHANNEL_JIDS di server API."}
      </p>
    </div>
  );
}

export function StatsSkeleton({ tiles = 2, charts = 1 }: { tiles?: number; charts?: number }) {
  return (
    <LoadingRegion label="Memuat statistik saluran" className="space-y-4">
      <div className={`grid grid-cols-2 gap-3 ${tiles > 2 ? "xl:grid-cols-4" : ""}`}>
        {Array.from({ length: tiles }, (_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
      <div className={`grid gap-4 ${charts > 1 ? "xl:grid-cols-2" : ""}`}>
        {Array.from({ length: charts }, (_, i) => (
          <Skeleton key={i} className="h-56" />
        ))}
      </div>
    </LoadingRegion>
  );
}
