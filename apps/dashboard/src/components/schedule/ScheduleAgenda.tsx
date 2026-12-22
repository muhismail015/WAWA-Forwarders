"use client";

import { Spinner, UserAvatar, rowButton } from "@/components/ui";
import { authorOf, canModify } from "@/lib/authors";
import { postSummary } from "@/lib/postContent";
import {
  STATUS_LABEL,
  channelName,
  formatDateTime,
  formatDayHeading,
  formatTime,
  groupByDay,
  mediaLabel,
  type ScheduleItem,
  type ScheduleStatus,
} from "@/lib/schedules";

// Daftar jadwal sebagai agenda (design.md §15 / P25): dikelompokkan per hari, jam di kiri,
// garis waktu dengan titik warna status. Status juga ditulis, jadi tidak hanya lewat warna.

const RAIL: Record<ScheduleStatus, { dot: string; text: string }> = {
  pending: { dot: "bg-amber-400", text: "text-amber-700 dark:text-amber-300" },
  processing: { dot: "bg-blue-500", text: "text-blue-700 dark:text-blue-300" },
  posted: { dot: "bg-emerald-500", text: "text-emerald-700 dark:text-emerald-300" },
  failed: { dot: "bg-rose-500", text: "text-rose-700 dark:text-rose-300" },
  cancelled: { dot: "bg-slate-400", text: "text-muted" },
};

type RowBusy = { id: string; action: "retry" | "delete" } | null;

export function ScheduleAgenda({
  items,
  now,
  showAuthor,
  uid,
  isSuperAdmin,
  editingId,
  expandedErrorId,
  rowBusy,
  onToggleError,
  onRetry,
  onEdit,
  onDelete,
}: {
  items: ScheduleItem[];
  now: number;
  showAuthor: boolean;
  uid: string | undefined;
  isSuperAdmin: boolean;
  editingId: string | null;
  expandedErrorId: string | null;
  rowBusy: RowBusy;
  onToggleError: (id: string) => void;
  onRetry: (item: ScheduleItem) => void;
  onEdit: (item: ScheduleItem) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div>
      {groupByDay(items).map((group) => (
        <section key={group.day} aria-label={formatDayHeading(group.day, now)}>
          {/* Judul hari tetap terlihat saat di-scroll. HP: di bawah header aplikasi (h-16);
              desktop: di puncak area scroll panel. */}
          <h3 className="sticky top-16 z-10 lg:top-0 flex items-baseline justify-between border-y border-line bg-surface-muted px-4 py-1.5 text-xs font-semibold text-fg-soft sm:px-5">
            {formatDayHeading(group.day, now)}
            <span className="font-normal text-muted">{group.items.length} jadwal</span>
          </h3>
          <ol>
            {group.items.map((item) => {
              const rail = RAIL[item.status];
              const author = authorOf(item, uid);
              const allowed = canModify(item, { uid, isSuperAdmin });
              const canEdit = item.status === "pending" || item.status === "failed";
              const busy = rowBusy?.id === item.id ? rowBusy.action : null;
              const isExpanded = expandedErrorId === item.id;
              return (
                <li
                  key={item.id}
                  className={`flex px-4 sm:px-5 ${editingId === item.id ? "bg-blue-50 dark:bg-blue-950/40" : ""}`}
                >
                  {/* Jam + status */}
                  <div className="w-16 shrink-0 py-3 pr-3">
                    <p className="text-sm font-semibold tabular-nums text-fg">{formatTime(item.scheduledAt)}</p>
                    <p className={`text-[11px] font-medium ${rail.text}`}>{STATUS_LABEL[item.status].text}</p>
                  </div>

                  {/* Garis waktu + isi */}
                  <div className="relative min-w-0 flex-1 border-l border-line py-3 pl-4">
                    <span
                      className={`absolute -left-1.25 top-4.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${rail.dot}`}
                      aria-hidden="true"
                    />
                    <p className="line-clamp-2 text-sm font-medium wrap-break-word text-fg">{postSummary(item)}</p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {mediaLabel(item.mediaType)} · {channelName(item.channelJid)}
                    </p>
                    {showAuthor && (
                      <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-fg-soft" title={author.email ?? undefined}>
                        <UserAvatar photoURL={author.photoURL} name={author.name} email={author.email} size={16} />
                        <span className="truncate">
                          {author.name}
                          {author.isMe && " (Anda)"}
                        </span>
                      </p>
                    )}

                    {item.errorMessage && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => onToggleError(item.id)}
                        className={`mt-2 block w-full rounded text-left text-xs text-rose-700 hover:underline focus-visible:outline-2 focus-visible:outline-accent dark:text-rose-300 ${
                          isExpanded ? "whitespace-normal wrap-break-word" : "truncate"
                        }`}
                      >
                        {item.errorMessage}
                      </button>
                    )}
                    {isExpanded && (
                      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-md bg-surface-muted p-2 text-xs text-fg-soft">
                        <dt className="text-muted">Percobaan</dt>
                        <dd>{item.retryCount ?? 0}x</dd>
                        <dt className="text-muted">Diproses oleh</dt>
                        <dd>{item.processedBy || "-"}</dd>
                        <dt className="text-muted">Update</dt>
                        <dd>{item.updatedAt ? formatDateTime(item.updatedAt) : "-"}</dd>
                        <dt className="text-muted">ID jadwal</dt>
                        <dd className="break-all font-mono">{item.id}</dd>
                      </dl>
                    )}

                    {allowed && (
                      <div className="-ml-2.5 mt-1.5 flex flex-wrap items-center gap-0.5 [&>button]:min-h-11 lg:[&>button]:min-h-8 lg:[&>button]:px-2">
                        {item.status === "failed" && (
                          <button
                            type="button"
                            onClick={() => onRetry(item)}
                            disabled={busy !== null}
                            aria-busy={busy === "retry"}
                            className={`${rowButton} ml-2.5 bg-amber-50 font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800 dark:hover:bg-amber-900/40`}
                          >
                            {busy === "retry" && <Spinner className="h-3.5 w-3.5" />}
                            {busy === "retry" ? "Mengirim ulang..." : "Kirim ulang"}
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onEdit(item)}
                            disabled={busy !== null}
                            className={`${rowButton} text-fg-soft hover:bg-surface-muted hover:text-fg`}
                          >
                            Edit
                          </button>
                        )}
                        {/* Hapus dibuat tenang (warna redup), merah saat diarahkan: jarang dipakai */}
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          disabled={busy !== null}
                          aria-busy={busy === "delete"}
                          className={`${rowButton} text-muted hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300`}
                        >
                          {busy === "delete" && <Spinner className="h-3.5 w-3.5" />}
                          {busy === "delete" ? "Menghapus..." : "Hapus"}
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
