"use client";

import { useAuth } from "@/context/AuthContext";
import { useEffect, useMemo, useRef, useState } from "react";
import CHANNELS from "@/utils/constants/channels";
import { CloseIcon } from "@/components/icons";
import {
  Card,
  ErrorBanner,
  PageHeader,
  StatusBadge,
  Toast,
  inputClass,
  labelClass,
  primaryButton,
  useNotice,
} from "@/components/ui";
import { useSchedules } from "@/hooks/useSchedules";
import {
  API_BASE_URL,
  MEDIA_LABEL,
  channelName,
  describeRelative,
  formatDateTime,
  type MediaType,
  type ScheduleItem,
} from "@/lib/schedules";

// Sama dengan validasi di API (src/storage/media.ts dan batas t.File 50m)
const ALLOWED_MIME: Record<Exclude<MediaType, "none">, string[]> = {
  image: ["image/jpeg", "image/png", "image/webp"],
  video: ["video/mp4"],
};
const MAX_FILE_SIZE = 50 * 1024 * 1024;
// Batas caption media di WhatsApp
const CAPTION_LIMIT = 1024;

type QuickTime = "1m" | "2m" | "5m" | "1h" | "tomorrow5";

type Filter = "all" | "pending" | "failed" | "posted";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "pending", label: "Menunggu" },
  { key: "failed", label: "Gagal" },
  { key: "posted", label: "Terkirim" },
];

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
  const { user } = useAuth();
  const { schedules, loaded, error: listError, refresh } = useSchedules();
  const { notice, show: setNotice, dismiss } = useNotice();
  const [loading, setLoading] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedErrorId, setExpandedErrorId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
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

  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((f) => [
          f.key,
          schedules.filter((s) => matchesFilter(s, f.key)).length,
        ]),
      ) as Record<Filter, number>,
    [schedules],
  );
  const visibleSchedules = useMemo(
    () => schedules.filter((s) => matchesFilter(s, filter)),
    [schedules, filter],
  );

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
    clearMedia();
  };

  const changeMediaType = (type: MediaType) => {
    if (type === mediaType) return;
    setMediaType(type);
    clearMedia();
  };

  const pickFile = (file: File | undefined) => {
    if (!file || mediaType === "none") return;
    if (!ALLOWED_MIME[mediaType].includes(file.type)) {
      setMediaError(
        mediaType === "image"
          ? "Format gambar harus JPG, PNG, atau WEBP."
          : "Format video harus MP4.",
      );
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setMediaError(
        `Ukuran file ${formatSize(file.size)}, maksimal ${formatSize(MAX_FILE_SIZE)}.`,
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
      if (!res.ok || !data.mediaUrl || !data.mediaKey) {
        throw new Error(data.error || "Gagal mengunggah media");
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
    if (
      mediaType !== "none" &&
      !selectedFile &&
      !hasStoredMedia &&
      !mediaUrl.trim()
    ) {
      setMediaError(
        `Pilih ${mediaType === "image" ? "gambar" : "video"} dulu, atau ganti tipe ke Teks.`,
      );
      return;
    }

    setLoading(true);

    try {
      const token = await user.getIdToken();
      let finalMediaUrl = mediaUrl;
      let finalMediaKey = mediaKey;

      if (mediaType !== "none" && selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        const uploaded = await uploadMedia("/api/upload", formData, token);
        finalMediaUrl = uploaded.url;
        finalMediaKey = uploaded.key;
      } else if (mediaType !== "none" && !hasStoredMedia) {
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
        text,
        mediaType,
        mediaUrl: mediaType !== "none" ? finalMediaUrl : null,
        mediaKey: mediaType !== "none" ? finalMediaKey : null,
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

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(
          (errorData as { error?: string }).error ||
            `Gagal menyimpan jadwal (HTTP ${res.status})`,
        );
      }

      setNotice({
        type: "success",
        text: editingId ? "Jadwal diperbarui." : "Jadwal disimpan.",
      });
      resetForm();
      void refresh();
    } catch (error: unknown) {
      const isTimeout =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      setNotice({
        type: "error",
        text: isTimeout
          ? "Server tidak merespons lebih dari 15 detik. Coba lagi."
          : `Gagal menyimpan: ${error instanceof Error ? error.message : "kesalahan tidak terduga"}`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (item: ScheduleItem) => {
    if (!user) return;
    if (!confirm("Kirim ulang pesan ini sekarang?")) return;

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

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(
          (errorData as { error?: string }).error ||
            `Gagal kirim ulang (HTTP ${res.status})`,
        );
      }

      setNotice({
        type: "success",
        text: "Pesan dijadwalkan ulang, dikirim di menit berikutnya.",
      });
      void refresh();
    } catch (error) {
      console.error("Gagal retry pesan:", error);
      setNotice({
        type: "error",
        text: `Gagal kirim ulang: ${error instanceof Error ? error.message : "kesalahan tidak terduga"}`,
      });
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
    setUploadSource(item.mediaUrl && !item.mediaKey ? "url" : "file");
    setScheduledDate(toLocalInputValue(new Date(item.scheduledAt)));
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleDelete = async (id: string) => {
    if (!user || !confirm("Yakin ingin menghapus jadwal ini?")) return;

    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/schedule/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (editingId === id) resetForm();
      setNotice({ type: "success", text: "Jadwal dihapus." });
      void refresh();
    } catch (error) {
      console.error("Gagal menghapus:", error);
      setNotice({
        type: "error",
        text: `Gagal menghapus: ${error instanceof Error ? error.message : "kesalahan tidak terduga"}`,
      });
    }
  };

  // Media yang sudah ada di R2 (saat edit), ditampilkan sebagai preview
  const storedMediaUrl = mediaKey && mediaUrl ? mediaUrl : null;
  const previewUrl = filePreviewUrl || storedMediaUrl;
  const scheduledTs = scheduledDate ? new Date(scheduledDate).getTime() : null;
  const relativeHint =
    scheduledTs !== null ? describeRelative(scheduledTs, now) : null;
  const isPastTime = scheduledTs !== null && scheduledTs < now - 60000;
  const captionTooLong = mediaType !== "none" && text.length > CAPTION_LIMIT;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jadwal Postingan"
        description="Siapkan postingan, bot mengirimnya ke saluran sesuai jadwal."
      />

      {/* FORM INPUT SCHEDULE */}
      <div ref={formRef} className="scroll-mt-20">
        <Card
          title={editingId ? "Edit jadwal" : "Jadwal baru"}
          className={editingId ? "ring-2 ring-blue-200" : ""}
          action={
            editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                Batal edit
              </button>
            )
          }
        >
          <form onSubmit={handleSubmit} className="space-y-5">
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
                  <p className="mt-1 text-xs text-slate-500">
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
                      className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:border-emerald-400 hover:text-emerald-700"
                    >
                      {label}
                    </button>
                  ))}
                  {isPastTime ? (
                    <span className="text-xs text-amber-700">
                      Waktu sudah lewat, langsung dikirim di menit berikutnya.
                    </span>
                  ) : (
                    relativeHint && (
                      <span className="text-xs text-slate-500">
                        Dikirim {relativeHint}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>

            <fieldset>
              <legend className={labelClass}>Jenis postingan</legend>
              <div className="inline-flex rounded-lg border border-slate-300 p-0.5">
                {(["none", "image", "video"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={mediaType === type}
                    onClick={() => changeMediaType(type)}
                    className={`rounded-md px-4 py-1.5 text-sm transition ${
                      mediaType === type
                        ? "bg-emerald-600 font-medium text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {MEDIA_LABEL[type]}
                  </button>
                ))}
              </div>
            </fieldset>

            {mediaType !== "none" && (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                {previewUrl ? (
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    <div className="relative shrink-0 self-start">
                      {mediaType === "image" ? (
                        // eslint-disable-next-line @next/next/no-img-element -- preview blob/R2, bukan aset statis
                        <img
                          src={previewUrl}
                          alt="Preview media"
                          className="h-36 w-36 rounded-lg border border-slate-200 bg-white object-cover"
                        />
                      ) : (
                        <video
                          src={previewUrl}
                          controls
                          className="h-36 w-full max-w-64 rounded-lg border border-slate-200 bg-black"
                        />
                      )}
                      <button
                        type="button"
                        onClick={clearMedia}
                        aria-label="Hapus media"
                        title="Hapus media"
                        className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-rose-50 hover:text-rose-600"
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="min-w-0 text-sm">
                      {selectedFile ? (
                        <>
                          <p className="truncate font-medium text-slate-700">
                            {selectedFile.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatSize(selectedFile.size)} · diunggah saat
                            jadwal disimpan
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-slate-500">
                          Media tersimpan. Hapus untuk menggantinya.
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <div
                      role="tablist"
                      className="flex items-center gap-4 border-b border-slate-200"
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
                              ? "border-emerald-600 text-emerald-700"
                              : "border-transparent text-slate-500 hover:text-slate-700"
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
                            ? "border-emerald-500 bg-emerald-50"
                            : "border-slate-300 bg-white hover:border-emerald-400"
                        }`}
                      >
                        <span className="text-sm font-medium text-slate-700">
                          Tarik file ke sini atau{" "}
                          <span className="text-emerald-700 underline">
                            pilih file
                          </span>
                        </span>
                        <span className="mt-1 text-xs text-slate-500">
                          {mediaType === "image" ? "JPG, PNG, WEBP" : "MP4"} ·
                          maks {formatSize(MAX_FILE_SIZE)}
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
                            placeholder="https://contoh.com/gambar.jpg"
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
                              className="rounded-lg border border-slate-300 bg-white px-3 text-slate-500 hover:text-rose-600"
                            >
                              <CloseIcon className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          Harus link langsung ke file{" "}
                          {mediaType === "image" ? "gambar" : "video"}, bukan
                          halaman web. Media disalin ke server saat jadwal
                          disimpan.
                        </p>
                      </div>
                    )}
                  </>
                )}

                {mediaError && (
                  <p role="alert" className="text-xs text-rose-600">
                    {mediaError}
                  </p>
                )}
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <label htmlFor="caption" className="text-sm font-medium text-slate-700">
                  {mediaType === "none" ? "Isi pesan" : "Caption"}
                </label>
                <span
                  className={`text-xs ${captionTooLong ? "font-semibold text-rose-600" : "text-slate-400"}`}
                >
                  {text.length}
                  {mediaType !== "none" && ` / ${CAPTION_LIMIT}`}
                </span>
              </div>
              <textarea
                id="caption"
                rows={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Tulis pesan yang akan dikirim ke saluran..."
                className={inputClass}
                required
              />
              {captionTooLong && (
                <p className="mt-1 text-xs text-rose-600">
                  Caption media di WhatsApp maksimal {CAPTION_LIMIT} karakter.
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={loading || uploadingFile || captionTooLong}
                className={primaryButton}
              >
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

      {listError && (
        <ErrorBanner
          message={`Gagal memuat daftar jadwal: ${listError}`}
          onRetry={() => void refresh()}
        />
      )}

      {/* DAFTAR JADWAL */}
      <Card
        title="Daftar jadwal"
        bodyClassName=""
        action={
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
                onClick={() => setFilter(f.key)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-sm transition ${
                  filter === f.key
                    ? "bg-slate-900 font-medium text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {f.label}
                <span
                  className={`ml-1.5 text-xs ${filter === f.key ? "text-slate-300" : "text-slate-400"}`}
                >
                  {counts[f.key]}
                </span>
              </button>
            ))}
          </div>
        }
      >
        {visibleSchedules.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-6">
            {!loaded
              ? "Memuat jadwal..."
              : listError
                ? "Daftar jadwal tidak bisa dimuat."
                : filter !== "all"
                  ? "Tidak ada jadwal dengan status ini."
                  : "Belum ada jadwal. Isi form di atas untuk membuat jadwal pertama."}
          </p>
        ) : (
          <ul className="max-h-160 divide-y divide-slate-100 overflow-y-auto">
            {visibleSchedules.map((item) => {
              const isExpanded = expandedErrorId === item.id;
              const canEdit =
                item.status === "pending" || item.status === "failed";
              return (
                <li
                  key={item.id}
                  className={`flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:gap-6 sm:px-6 ${
                    editingId === item.id ? "bg-blue-50" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3 sm:block">
                      <p className="line-clamp-2 text-sm font-medium text-slate-800 sm:truncate">
                        {item.text}
                      </p>
                      <span className="shrink-0 sm:hidden">
                        <StatusBadge status={item.status} />
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDateTime(item.scheduledAt)} ·{" "}
                      {channelName(item.channelJid)} ·{" "}
                      {MEDIA_LABEL[item.mediaType] ?? item.mediaType}
                      {item.createdBy && (
                        <span className="hidden md:inline">
                          {" · "}
                          {item.createdBy}
                        </span>
                      )}
                    </p>

                    {item.errorMessage && (
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedErrorId(isExpanded ? null : item.id)
                        }
                        className={`mt-2 block w-full text-left text-xs text-rose-600 hover:underline ${
                          isExpanded ? "whitespace-normal wrap-break-word" : "truncate"
                        }`}
                      >
                        {item.errorMessage}
                      </button>
                    )}
                    {isExpanded && (
                      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-md bg-slate-50 p-2 text-xs text-slate-600">
                        <dt className="text-slate-400">Percobaan</dt>
                        <dd>{item.retryCount ?? 0}x</dd>
                        <dt className="text-slate-400">Diproses oleh</dt>
                        <dd>{item.processedBy || "-"}</dd>
                        <dt className="text-slate-400">Update</dt>
                        <dd>
                          {item.updatedAt ? formatDateTime(item.updatedAt) : "-"}
                        </dd>
                        <dt className="text-slate-400">ID jadwal</dt>
                        <dd className="break-all font-mono">{item.id}</dd>
                      </dl>
                    )}
                  </div>

                  <div className="hidden shrink-0 sm:block">
                    <StatusBadge status={item.status} />
                  </div>

                  <div className="flex shrink-0 items-center gap-1 sm:justify-end">
                    {item.status === "failed" && (
                      <button
                        type="button"
                        onClick={() => handleRetry(item)}
                        className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 hover:bg-amber-100"
                      >
                        Kirim ulang
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="rounded-md px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      Hapus
                    </button>
                  </div>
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
