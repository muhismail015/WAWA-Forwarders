"use client";

import { useAuth } from "@/context/AuthContext";
import { useEffect, useMemo, useRef, useState } from "react";
import CHANNELS from "@/utils/constants/channels";
import { CloseIcon } from "@/components/icons";
import {
  Card,
  ErrorBanner,
  LoadingRegion,
  PageHeader,
  Skeleton,
  Spinner,
  StatusBadge,
  Toast,
  inputClass,
  labelClass,
  primaryButton,
  rowButton,
  useNotice,
  UserAvatar,
} from "@/components/ui";
import { useSchedules } from "@/hooks/useSchedules";
import { authorOf, canModify } from "@/lib/authors";
import {
  API_BASE_URL,
  MEDIA_LABEL,
  channelName,
  describeRelative,
  formatDateTime,
  type MediaType,
  type PollData,
  type ScheduleItem,
} from "@/lib/schedules";
import { pollDraftError, postSummary, songDraftError } from "@/lib/postContent";
import {
  apiErrorMessage,
  describeFetchError,
  errorFromResponse,
} from "@/lib/httpError";
import { PostTypePicker } from "@/components/schedule/PostTypePicker";
import { PollFields, emptyPoll } from "@/components/schedule/PollFields";

type FileMediaType = "image" | "video" | "audio";
const isFileMedia = (type: MediaType): type is FileMediaType =>
  type === "image" || type === "video" || type === "audio";

// Sama dengan validasi di API (apps/api/src/storage/media.ts dan lib/postContent.ts)
const ALLOWED_MIME: Record<FileMediaType, string[]> = {
  image: ["image/jpeg", "image/png", "image/webp"],
  video: ["video/mp4"],
  // Pesan suara tahap B1 (design.md §12 / P22): hanya rekaman ogg/opus sampai konversi mp3/m4a disetujui
  audio: ["audio/ogg", "audio/opus"],
};
const MAX_FILE_SIZE: Record<FileMediaType, number> = {
  image: 50 * 1024 * 1024,
  video: 50 * 1024 * 1024,
  audio: 16 * 1024 * 1024,
};
const MEDIA_COPY: Record<FileMediaType, { noun: string; formats: string; placeholder: string }> = {
  image: { noun: "gambar", formats: "JPG, PNG, WEBP", placeholder: "https://contoh.com/gambar.jpg" },
  video: { noun: "video", formats: "MP4", placeholder: "https://contoh.com/video.mp4" },
  audio: {
    noun: "rekaman suara",
    formats: "OGG (rekaman suara WhatsApp)",
    placeholder: "https://contoh.com/rekaman.ogg",
  },
};
// Batas caption media di WhatsApp
const CAPTION_LIMIT = 1024;

type QuickTime = "1m" | "2m" | "5m" | "1h" | "tomorrow5";

type Filter = "all" | "pending" | "failed" | "posted";
type OwnerFilter = "everyone" | "mine";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "pending", label: "Menunggu" },
  { key: "failed", label: "Gagal" },
  { key: "posted", label: "Terkirim" },
];

// Daftar dimuat sekaligus dari API; yang tampil dibatasi agar kolom tidak memanjang
const LIST_PAGE_SIZE = 7;

const matchesFilter = (item: ScheduleItem, filter: Filter) =>
  filter === "all" ||
  item.status === filter ||
  (filter === "pending" && item.status === "processing");

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;

// Format yang dibutuhkan input datetime-local (waktu lokal, tanpa detik)
const toLocalInputValue = (date: Date) => {
  const d = new Date(date);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export default function SchedulePage() {
  const { user, isSuperAdmin } = useAuth();
  const {
    schedules,
    loaded,
    error: listError,
    refreshing,
    refresh,
  } = useSchedules();
  // Aksi baris yang sedang menunggu API; tombol lain di baris itu ikut nonaktif
  const [rowBusy, setRowBusy] = useState<{
    id: string;
    action: "retry" | "delete";
  } | null>(null);
  const { notice, show: setNotice, dismiss } = useNotice();
  const [loading, setLoading] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedErrorId, setExpandedErrorId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>("everyone");
  // Jumlah baris daftar yang tampil; kembali ke LIST_PAGE_SIZE tiap ganti filter
  const [shownCount, setShownCount] = useState(LIST_PAGE_SIZE);
  const [now, setNow] = useState(() => Date.now());
  const formRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form States
  const [channelJid, setChannelJid] = useState(CHANNELS[0]?.channel_jid ?? "");
  const [text, setText] = useState("");
  const [mediaType, setMediaType] = useState<MediaType>("none");
  const [uploadSource, setUploadSource] = useState<"file" | "url">("file");
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaKey, setMediaKey] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [scheduledDate, setScheduledDate] = useState("");
  const [poll, setPoll] = useState<PollData>(emptyPoll);
  const [pollError, setPollError] = useState<string | null>(null);

  // Preview lokal file yang dipilih. Dibuat di handler (bukan effect/memo) agar
  // tidak ikut ter-revoke oleh double-invoke StrictMode; di-revoke saat diganti/unmount.
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const replaceFilePreview = (file: File | null) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = file ? URL.createObjectURL(file) : null;
    setFilePreviewUrl(previewUrlRef.current);
    setSelectedFile(file);
  };
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  // Jam untuk keterangan "dikirim X menit lagi"
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(interval);
  }, []);

  // Filter awal dari URL, mis. /dashboard/schedule?status=failed dari halaman Ringkasan
  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const status = new URLSearchParams(window.location.search).get("status");
      if (FILTERS.some((f) => f.key === status)) setFilter(status as Filter);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  // Filter pembuat dulu, lalu status; angka di tab status mengikuti filter pembuat
  const ownerSchedules = useMemo(
    () =>
      ownerFilter === "mine"
        ? schedules.filter((s) => s.uid === user?.uid)
        : schedules,
    [schedules, ownerFilter, user?.uid],
  );
  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((f) => [
          f.key,
          ownerSchedules.filter((s) => matchesFilter(s, f.key)).length,
        ]),
      ) as Record<Filter, number>,
    [ownerSchedules],
  );
  const visibleSchedules = useMemo(
    () => ownerSchedules.filter((s) => matchesFilter(s, filter)),
    [ownerSchedules, filter],
  );
  const shownSchedules = visibleSchedules.slice(0, shownCount);
  const hiddenCount = visibleSchedules.length - shownSchedules.length;

  const clearMedia = () => {
    replaceFilePreview(null);
    setMediaUrl("");
    setMediaKey("");
    setMediaError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const resetForm = () => {
    setEditingId(null);
    setText("");
    setScheduledDate("");
    setMediaType("none");
    setUploadSource("file");
    setPoll(emptyPoll());
    setPollError(null);
    clearMedia();
  };

  const changeMediaType = (type: MediaType) => {
    if (type === mediaType) return;
    setMediaType(type);
    setPollError(null);
    clearMedia();
  };

  const pickFile = (file: File | undefined) => {
    if (!file || !isFileMedia(mediaType)) return;
    if (!ALLOWED_MIME[mediaType].includes(file.type)) {
      setMediaError(
        `Format ${MEDIA_COPY[mediaType].noun} harus ${MEDIA_COPY[mediaType].formats}.`,
      );
      return;
    }
    if (file.size > MAX_FILE_SIZE[mediaType]) {
      setMediaError(
        `Ukuran file ${formatSize(file.size)}, maksimal ${formatSize(MAX_FILE_SIZE[mediaType])}.`,
      );
      return;
    }
    setMediaError(null);
    replaceFilePreview(file);
  };

  const setQuickTime = (preset: QuickTime) => {
    const date = new Date();
    const addMinutes = { "1m": 1, "2m": 2, "5m": 5, "1h": 60 } as const;
    if (preset !== "tomorrow5") {
      // Mulai dari awal menit, cron API berjalan tiap pergantian menit
      date.setSeconds(0, 0);
      date.setMinutes(date.getMinutes() + addMinutes[preset]);
    }
    if (preset === "tomorrow5") {
      date.setDate(date.getDate() + 1);
      date.setHours(5, 0, 0, 0);
    }
    setScheduledDate(toLocalInputValue(date));
  };

  const uploadMedia = async (
    endpoint: "/api/upload" | "/api/upload/url",
    body: FormData | string,
    token: string,
  ) => {
    setUploadingFile(true);
    try {
      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        headers:
          typeof body === "string"
            ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
            : { Authorization: `Bearer ${token}` },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        mediaUrl?: string;
        mediaKey?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(apiErrorMessage(res.status, data.error));
      }
      if (!data.mediaUrl || !data.mediaKey) {
        throw new Error("Gagal mengunggah media");
      }
      return { url: data.mediaUrl, key: data.mediaKey };
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !scheduledDate) return;

    const hasStoredMedia = Boolean(mediaKey && mediaUrl);
    const withFile = isFileMedia(mediaType);
    if (withFile && !selectedFile && !hasStoredMedia && !mediaUrl.trim()) {
      setMediaError(
        `Pilih ${MEDIA_COPY[mediaType].noun} dulu, atau ganti jenis ke Teks.`,
      );
      return;
    }
    if (mediaType === "poll") {
      const invalid = pollDraftError(poll);
      setPollError(invalid);
      if (invalid) return;
    }
    if (mediaType === "link") {
      const invalid = songDraftError(mediaUrl, text);
      setMediaError(invalid);
      if (invalid) return;
    }

    setLoading(true);

    try {
      const token = await user.getIdToken();
      let finalMediaUrl = mediaUrl;
      let finalMediaKey = mediaKey;

      if (withFile && selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        const uploaded = await uploadMedia("/api/upload", formData, token);
        finalMediaUrl = uploaded.url;
        finalMediaKey = uploaded.key;
      } else if (withFile && !hasStoredMedia) {
        // URL baru diketik user: salin ke R2 agar URL yang tidak valid langsung ketahuan
        const uploaded = await uploadMedia(
          "/api/upload/url",
          JSON.stringify({ url: mediaUrl.trim() }),
          token,
        );
        finalMediaUrl = uploaded.url;
        finalMediaKey = uploaded.key;
      }

      const payload = {
        channelJid,
        // Polling WhatsApp tidak punya keterangan, jadi teks tidak dikirim
        text: mediaType === "poll" ? "" : text,
        mediaType,
        mediaUrl: withFile ? finalMediaUrl : mediaType === "link" ? mediaUrl.trim() : null,
        mediaKey: withFile ? finalMediaKey : null,
        poll:
          mediaType === "poll"
            ? {
                question: poll.question.trim(),
                options: poll.options.map((o) => o.trim()).filter(Boolean),
                multiple: poll.multiple,
              }
            : null,
        scheduledAt: new Date(scheduledDate).getTime(),
        createdBy: user.email,
      };

      const res = await fetch(
        editingId
          ? `${API_BASE_URL}/api/schedule/${editingId}`
          : `${API_BASE_URL}/api/schedule`,
        {
          method: editingId ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(15000),
        },
      );

      if (!res.ok) throw await errorFromResponse(res);

      setNotice({
        type: "success",
        text: editingId ? "Jadwal diperbarui." : "Jadwal disimpan.",
      });
      resetForm();
      void refresh();
    } catch (error: unknown) {
      setNotice({
        type: "error",
        text: `Gagal menyimpan: ${describeFetchError(error)}`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (item: ScheduleItem) => {
    if (!user) return;
    if (!confirm("Kirim ulang pesan ini sekarang?")) return;

    setRowBusy({ id: item.id, action: "retry" });
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/schedule/${item.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        // API otomatis mengembalikan status ke pending
        body: JSON.stringify({ scheduledAt: new Date().getTime() }),
      });

      if (!res.ok) throw await errorFromResponse(res);

      setNotice({
        type: "success",
        text: "Pesan dijadwalkan ulang, dikirim di menit berikutnya.",
      });
      void refresh();
    } catch (error) {
      console.error("Gagal retry pesan:", error);
      setNotice({
        type: "error",
        text: `Gagal kirim ulang: ${describeFetchError(error)}`,
      });
    } finally {
      setRowBusy(null);
    }
  };

  const handleEdit = (item: ScheduleItem) => {
    setEditingId(item.id);
    setChannelJid(item.channelJid);
    setText(item.text);
    setMediaType(item.mediaType);
    replaceFilePreview(null);
    setMediaError(null);
    setMediaUrl(item.mediaUrl || "");
    setMediaKey(item.mediaKey || "");
    setPoll(item.poll ? { ...item.poll, options: [...item.poll.options] } : emptyPoll());
    setPollError(null);
    setUploadSource(item.mediaUrl && !item.mediaKey ? "url" : "file");
    setScheduledDate(toLocalInputValue(new Date(item.scheduledAt)));
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleDelete = async (id: string) => {
    if (!user || !confirm("Yakin ingin menghapus jadwal ini?")) return;

    setRowBusy({ id, action: "delete" });
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/schedule/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw await errorFromResponse(res);
      if (editingId === id) resetForm();
      setNotice({ type: "success", text: "Jadwal dihapus." });
      void refresh();
    } catch (error) {
      console.error("Gagal menghapus:", error);
      setNotice({
        type: "error",
        text: `Gagal menghapus: ${describeFetchError(error)}`,
      });
    } finally {
      setRowBusy(null);
    }
  };

  // Media yang sudah ada di R2 (saat edit), ditampilkan sebagai preview
  const storedMediaUrl = mediaKey && mediaUrl ? mediaUrl : null;
  const previewUrl = filePreviewUrl || storedMediaUrl;
  const scheduledTs = scheduledDate ? new Date(scheduledDate).getTime() : null;
  const relativeHint =
    scheduledTs !== null ? describeRelative(scheduledTs, now) : null;
  const isPastTime = scheduledTs !== null && scheduledTs < now - 60000;
  // Audio: teks dikirim sebagai pesan terpisah, jadi batas caption tidak berlaku
  const hasCaption = mediaType === "image" || mediaType === "video";
  const captionTooLong = hasCaption && text.length > CAPTION_LIMIT;
  const textLabel =
    mediaType === "none"
      ? "Isi pesan"
      : mediaType === "audio" || mediaType === "link"
        ? "Teks pengantar (opsional)"
        : "Keterangan (opsional)";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jadwal Postingan"
        description="Siapkan postingan, bot mengirimnya ke saluran sesuai jadwal."
      />

      {listError && (
        <ErrorBanner
          message={`Gagal memuat daftar jadwal: ${listError}`}
          onRetry={() => void refresh()}
          retrying={refreshing}
        />
      )}

      {/* Desktop: form lebar di kiri, daftar ringkas menempel di kanan; HP: satu kolom */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* FORM INPUT SCHEDULE */}
      <div
        ref={formRef}
        className="scroll-mt-20 lg:col-span-8 2xl:col-span-9"
      >
        <Card
          title={editingId ? "Edit jadwal" : "Jadwal baru"}
          className={editingId ? "ring-2 ring-blue-200 dark:ring-blue-800" : ""}
          action={
            editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-sm font-medium text-fg-soft hover:text-fg"
              >
                Batal edit
              </button>
            )
          }
        >
          <form onSubmit={handleSubmit} className="space-y-5">
            <PostTypePicker value={mediaType} onChange={changeMediaType} />

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <label htmlFor="channel" className={labelClass}>
                  Saluran tujuan
                </label>
                <select
                  id="channel"
                  disabled={editingId !== null}
                  value={channelJid}
                  onChange={(e) => setChannelJid(e.target.value)}
                  className={inputClass}
                  required
                >
                  {CHANNELS.length === 0 && (
                    <option value="">Belum ada saluran (isi NEXT_PUBLIC_CHANNELS)</option>
                  )}
                  {CHANNELS.map((channel) => (
                    <option key={channel.channel_jid} value={channel.channel_jid}>
                      {channel.name}
                    </option>
                  ))}
                </select>
                {editingId && (
                  <p className="mt-1 text-xs text-muted">
                    Saluran tidak bisa diubah saat edit.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="scheduledAt" className={labelClass}>
                  Waktu kirim
                </label>
                <input
                  id="scheduledAt"
                  type="datetime-local"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className={inputClass}
                  required
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {(
                    [
                      ["1m", "+1 menit"],
                      ["2m", "+2 menit"],
                      ["5m", "+5 menit"],
                      ["1h", "+1 jam"],
                      ["tomorrow5", "Besok 05:00"],
                    ] as const
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQuickTime(preset)}
                      className="rounded-md border border-line px-2 py-1 text-xs text-fg-soft hover:border-emerald-400 dark:hover:border-emerald-700 hover:text-accent-fg"
                    >
                      {label}
                    </button>
                  ))}
                  {isPastTime ? (
                    <span className="text-xs text-amber-700 dark:text-amber-300">
                      Waktu sudah lewat, langsung dikirim di menit berikutnya.
                    </span>
                  ) : (
                    relativeHint && (
                      <span className="text-xs text-muted">
                        Dikirim {relativeHint}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>

            {mediaType === "link" && (
              <div>
                <label htmlFor="song-link" className="mb-1.5 block text-sm font-medium text-fg-soft">
                  Link lagu
                </label>
                <input
                  id="song-link"
                  type="url"
                  inputMode="url"
                  placeholder="https://open.spotify.com/track/..."
                  value={mediaUrl}
                  onChange={(e) => {
                    setMediaUrl(e.target.value);
                    setMediaError(null);
                  }}
                  aria-invalid={mediaError ? true : undefined}
                  aria-describedby="song-link-hint"
                  className={inputClass}
                />
                <p id="song-link-hint" className="mt-1 text-xs text-muted">
                  YouTube, YouTube Music, atau Spotify. Pengikut melihat kartu pratinjau lagu dan bisa
                  membukanya.
                </p>
                {mediaError && (
                  <p role="alert" className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                    {mediaError}
                  </p>
                )}
              </div>
            )}

            {mediaType === "poll" && (
              <PollFields poll={poll} onChange={(next) => { setPoll(next); setPollError(null); }} error={pollError} />
            )}

            {isFileMedia(mediaType) && (
              <div className="space-y-3 rounded-lg border border-line bg-surface-muted p-4">
                {previewUrl ? (
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    <div className="relative shrink-0 self-start">
                      {mediaType === "image" ? (
                        // eslint-disable-next-line @next/next/no-img-element -- preview blob/R2, bukan aset statis
                        <img
                          src={previewUrl}
                          alt="Preview media"
                          className="h-36 w-36 rounded-lg border border-line bg-surface object-cover"
                        />
                      ) : mediaType === "video" ? (
                        <video
                          src={previewUrl}
                          controls
                          className="h-36 w-full max-w-64 rounded-lg border border-line bg-black"
                        />
                      ) : (
                        <audio
                          src={previewUrl}
                          controls
                          aria-label="Putar audio"
                          className="w-64 max-w-full"
                        />
                      )}
                      <button
                        type="button"
                        onClick={clearMedia}
                        aria-label="Hapus media"
                        title="Hapus media"
                        className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface text-fg-soft shadow-sm hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-200"
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="min-w-0 text-sm">
                      {selectedFile ? (
                        <>
                          <p className="truncate font-medium text-fg-soft">
                            {selectedFile.name}
                          </p>
                          <p className="text-xs text-muted">
                            {formatSize(selectedFile.size)} · diunggah saat
                            jadwal disimpan
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-muted">
                          Media tersimpan. Hapus untuk menggantinya.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <div
                      role="tablist"
                      className="flex items-center gap-4 border-b border-line"
                    >
                      {(
                        [
                          ["file", "Upload file"],
                          ["url", "Dari URL"],
                        ] as const
                      ).map(([source, label]) => (
                        <button
                          key={source}
                          type="button"
                          role="tab"
                          aria-selected={uploadSource === source}
                          onClick={() => {
                            setUploadSource(source);
                            setMediaError(null);
                          }}
                          className={`-mb-px border-b-2 pb-2 text-sm font-medium transition ${
                            uploadSource === source
                              ? "border-emerald-600 text-accent-fg"
                              : "border-transparent text-muted hover:text-fg-soft"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {uploadSource === "file" ? (
                      <label
                        key="file-source"
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDragging(true);
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDragging(false);
                          pickFile(e.dataTransfer.files?.[0]);
                        }}
                        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition ${
                          isDragging
                            ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
                            : "border-line-strong bg-surface hover:border-emerald-400 dark:hover:border-emerald-700"
                        }`}
                      >
                        <span className="text-sm font-medium text-fg-soft">
                          Tarik file ke sini atau{" "}
                          <span className="text-accent-fg underline">
                            pilih file
                          </span>
                        </span>
                        <span className="mt-1 text-xs text-muted">
                          {MEDIA_COPY[mediaType].formats} · maks{" "}
                          {formatSize(MAX_FILE_SIZE[mediaType])}
                        </span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          className="sr-only"
                          accept={ALLOWED_MIME[mediaType].join(",")}
                          onChange={(e) => pickFile(e.target.files?.[0])}
                        />
                      </label>
                    ) : (
                      <div key="url-source" className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="url"
                            aria-label="URL media"
                            placeholder={MEDIA_COPY[mediaType].placeholder}
                            value={mediaUrl}
                            onChange={(e) => {
                              setMediaUrl(e.target.value);
                              setMediaKey("");
                              setMediaError(null);
                            }}
                            className={inputClass}
                          />
                          {mediaUrl && (
                            <button
                              type="button"
                              onClick={clearMedia}
                              aria-label="Kosongkan URL"
                              className="rounded-lg border border-line-strong bg-surface px-3 text-muted hover:text-rose-700 dark:hover:text-rose-200"
                            >
                              <CloseIcon className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-muted">
                          Harus link langsung ke file{" "}
                          {MEDIA_COPY[mediaType].noun}, bukan
                          halaman web. Media disalin ke server saat jadwal
                          disimpan.
                        </p>
                      </div>
                    )}
                  </>
                )}

                {mediaError && (
                  <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
                    {mediaError}
                  </p>
                )}
              </div>
            )}

            {mediaType !== "poll" && (
            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <label htmlFor="caption" className="text-sm font-medium text-fg-soft">
                  {textLabel}
                </label>
                <span
                  className={`text-xs ${captionTooLong ? "font-semibold text-rose-700 dark:text-rose-300" : "text-muted"}`}
                >
                  {text.length}
                  {hasCaption && ` / ${CAPTION_LIMIT}`}
                </span>
              </div>
              <textarea
                id="caption"
                rows={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  mediaType === "audio"
                    ? "Dikirim sebagai pesan terpisah tepat sebelum pesan suara."
                    : mediaType === "link"
                      ? "Ditulis di atas link lagu, dalam pesan yang sama."
                      : "Tulis pesan yang akan dikirim ke saluran..."
                }
                className={inputClass}
                required={mediaType === "none"}
              />
              {captionTooLong && (
                <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">
                  Keterangan media di WhatsApp maksimal {CAPTION_LIMIT} karakter.
                </p>
              )}
            </div>
            )}

            <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-end">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-line-strong px-4 py-2 text-sm font-medium text-fg-soft hover:bg-surface-muted"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={loading || uploadingFile || captionTooLong}
                aria-busy={loading || uploadingFile}
                className={primaryButton}
              >
                {(loading || uploadingFile) && <Spinner />}
                {uploadingFile
                  ? "Mengunggah media..."
                  : loading
                    ? "Menyimpan..."
                    : editingId
                      ? "Simpan perubahan"
                      : "Simpan jadwal"}
              </button>
            </div>
          </form>
        </Card>
      </div>

      {/* DAFTAR JADWAL */}
      <Card
        title="Daftar jadwal"
        // Desktop: kartu menempel dan setinggi layar maksimal; isinya scroll di dalam
        className="lg:sticky lg:top-20 lg:col-span-4 lg:flex lg:max-h-[calc(100dvh-6rem)] lg:flex-col lg:overflow-hidden 2xl:col-span-3"
        bodyClassName="lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
        description={
          ownerFilter === "everyone"
            ? "Jadwal seluruh staf. Hanya pembuat dan Super Admin yang bisa mengubahnya."
            : "Jadwal yang Anda buat."
        }
        action={
          <div className="flex max-w-full flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Pembuat jadwal"
            className="flex gap-1 rounded-lg bg-surface-muted p-1"
          >
            {(
              [
                { key: "everyone", label: "Semua staf" },
                { key: "mine", label: "Punya saya" },
              ] as const
            ).map((o) => (
              <button
                key={o.key}
                type="button"
                aria-pressed={ownerFilter === o.key}
                onClick={() => {
                  setOwnerFilter(o.key);
                  setShownCount(LIST_PAGE_SIZE);
                }}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-sm transition focus-visible:outline-2 focus-visible:outline-accent ${
                  ownerFilter === o.key
                    ? "bg-surface font-medium text-fg shadow-sm"
                    : "text-fg-soft hover:text-fg"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          <div
            role="tablist"
            aria-label="Filter status"
            className="flex max-w-full gap-1 overflow-x-auto"
          >
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={filter === f.key}
                onClick={() => {
                  setFilter(f.key);
                  setShownCount(LIST_PAGE_SIZE);
                }}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-sm transition focus-visible:outline-2 focus-visible:outline-accent ${
                  filter === f.key
                    ? "bg-fg font-medium text-page"
                    : "text-fg-soft hover:bg-surface-muted"
                }`}
              >
                {f.label}
                <span
                  className={`ml-1.5 text-xs ${filter === f.key ? "opacity-75" : "text-muted"}`}
                >
                  {counts[f.key]}
                </span>
              </button>
            ))}
          </div>
          </div>
        }
      >
        {!loaded ? (
          <LoadingRegion label="Memuat jadwal...">
            <ul className="divide-y divide-line">
              {[0, 1, 2, 3].map((i) => (
                <li
                  key={i}
                  className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                  <Skeleton className="hidden h-5 w-16 shrink-0 sm:block" />
                  <Skeleton className="h-6 w-24 shrink-0" />
                </li>
              ))}
            </ul>
          </LoadingRegion>
        ) : visibleSchedules.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted sm:px-6">
            {listError
                ? "Daftar jadwal tidak bisa dimuat."
                : filter !== "all"
                  ? "Tidak ada jadwal dengan status ini."
                  : ownerFilter === "mine"
                    ? "Anda belum membuat jadwal. Isi form Jadwal baru untuk membuat yang pertama."
                    : "Belum ada jadwal dari staf mana pun. Isi form Jadwal baru untuk membuat jadwal pertama."}
          </p>
        ) : (
          <>
          <ul className="divide-y divide-line">
            {shownSchedules.map((item) => {
              const isExpanded = expandedErrorId === item.id;
              const canEdit =
                item.status === "pending" || item.status === "failed";
              const busy = rowBusy?.id === item.id ? rowBusy.action : null;
              const author = authorOf(item, user?.uid);
              const allowed = canModify(item, { uid: user?.uid, isSuperAdmin });
              return (
                <li
                  key={item.id}
                  className={`flex gap-3 px-4 py-3.5 sm:px-5 ${
                    editingId === item.id ? "bg-blue-50 dark:bg-blue-950/40" : ""
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    <UserAvatar
                      photoURL={author.photoURL}
                      name={author.name}
                      email={author.email}
                      size={32}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-xs text-muted" title={author.email ?? undefined}>
                        <span className="font-semibold text-fg-soft">{author.name}</span>
                        {author.isMe && " (Anda)"}
                      </p>
                      <span className="shrink-0">
                        <StatusBadge status={item.status} />
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-sm font-medium wrap-break-word text-fg">
                      {postSummary(item)}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {formatDateTime(item.scheduledAt)} ·{" "}
                      {channelName(item.channelJid)} ·{" "}
                      {MEDIA_LABEL[item.mediaType] ?? item.mediaType}
                    </p>

                    {item.errorMessage && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedErrorId(isExpanded ? null : item.id)
                        }
                        className={`mt-2 block w-full text-left text-xs text-rose-700 dark:text-rose-300 hover:underline ${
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
                        <dd>
                          {item.updatedAt ? formatDateTime(item.updatedAt) : "-"}
                        </dd>
                        <dt className="text-muted">ID jadwal</dt>
                        <dd className="break-all font-mono">{item.id}</dd>
                      </dl>
                    )}

                  {allowed && (
                  <div className="mt-2 flex flex-wrap items-center gap-1 [&>button]:min-h-11 lg:[&>button]:min-h-8">
                    {item.status === "failed" && (
                      <button
                        type="button"
                        onClick={() => handleRetry(item)}
                        disabled={busy !== null}
                        aria-busy={busy === "retry"}
                        className={`${rowButton} bg-amber-50 font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800 dark:hover:bg-amber-900/40`}
                      >
                        {busy === "retry" && <Spinner className="h-3.5 w-3.5" />}
                        {busy === "retry" ? "Mengirim ulang..." : "Kirim ulang"}
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        disabled={busy !== null}
                        className={`${rowButton} text-fg-soft hover:bg-surface-muted`}
                      >
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      disabled={busy !== null}
                      aria-busy={busy === "delete"}
                      className={`${rowButton} text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40`}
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
          </ul>
          {hiddenCount > 0 && (
            <div className="border-t border-line p-3">
              <button
                type="button"
                onClick={() => setShownCount((n) => n + LIST_PAGE_SIZE)}
                className="min-h-11 w-full rounded-lg text-sm font-medium text-accent-fg transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent active:bg-line lg:min-h-9"
              >
                Tampilkan {Math.min(LIST_PAGE_SIZE, hiddenCount)} lagi
                <span className="ml-1 font-normal text-muted">(sisa {hiddenCount})</span>
              </button>
            </div>
          )}
          </>
        )}
      </Card>
      </div>

      <Toast notice={notice} onClose={dismiss} />
    </div>
  );
}
