"use client";

import { useAuth } from "@/context/AuthContext";
import { useEffect, useState, useCallback } from "react";
import { EventSourcePolyfill } from "event-source-polyfill";
import CHANNELS from "@/utils/constants/channels";

interface ScheduleItem {
  id: string;
  channelJid: string;
  text: string;
  mediaType: "none" | "image" | "video";
  mediaUrl?: string;
  mediaKey?: string;
  scheduledAt: number;
  status: "pending" | "processing" | "posted" | "failed";
  createdBy?: string;
  errorMessage?: string;
}

export default function SchedulePage() {
  const { user } = useAuth();
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form States
  const [channelJid, setChannelJid] = useState(CHANNELS[0].channel_jid);
  const [text, setText] = useState("");
  const [mediaType, setMediaType] = useState<"none" | "image" | "video">(
    "none",
  );
  const [uploadSource, setUploadSource] = useState<"file" | "url">("file");
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaKey, setMediaKey] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [scheduledDate, setScheduledDate] = useState("");

  const API_BASE_URL =
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:6100";

  // 1. FETCH DATA SCHEDULES
  const fetchSchedules = useCallback(async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/schedule`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSchedules(data as ScheduleItem[]);
      }
    } catch (error) {
      console.error("Gagal mengambil jadwal:", error);
    }
  }, [user, API_BASE_URL]);

  // Executed on Initial Load
  useEffect(() => {
    if (user) {
      const timeout = window.setTimeout(() => {
        void fetchSchedules();
      }, 0);

      return () => window.clearTimeout(timeout);
    }
  }, [user, fetchSchedules]);

  // 2. KONEKSI SSE (REALTIME UPDATE)
  useEffect(() => {
    if (!user) return;
    let eventSource: EventSourcePolyfill | null = null;
    const reconnectTimeout: NodeJS.Timeout | null = null;

    const initSSE = async () => {
      try {
        // Force Refresh Token agar SSE tidak Unauthorized jika terputus/reconnect
        const token = await user.getIdToken(true);

        eventSource = new EventSourcePolyfill(
          `${API_BASE_URL}/api/schedule/stream?token=${token}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            heartbeatTimeout: 45000,
          },
        );

        eventSource.onopen = () => {
          console.log("⚡ [SSE] Connected to Schedule Stream");
        };

        eventSource.onmessage = (event) => {
          try {
            if (!event.data) return;

            // Bersihkan awalan "data: " dari Polyfill
            let rawData = event.data;
            if (typeof rawData === "string") {
              rawData = rawData.replace(/^data:\s*/, "").trim();
            }

            if (!rawData) return;
            const data = JSON.parse(rawData);

            if (data.type === "REFRESH_SCHEDULES") {
              console.log("🔄 SSE Update Received, refreshing list...");
              fetchSchedules();
            }
          } catch (e) {
            console.error("❌ Gagal parse payload SSE:", e);
          }
        };

        eventSource.onerror = () => {
          // Hanya log error jika status koneksi benar-benar CLOSED (2)
          if (eventSource?.readyState === EventSourcePolyfill.CLOSED) {
            console.error("⚠️ [SSE] Koneksi terputus total.");
          }
          // Biarkan polyfill melakukan auto-reconnect tanpa mengotori console
        };
      } catch (err) {
        console.error("Gagal inisialisasi SSE:", err);
      }
    };

    initSSE();

    return () => {
      if (eventSource) eventSource.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [user, fetchSchedules, API_BASE_URL]);

  const resetForm = () => {
    setEditingId(null);
    setText("");
    setMediaUrl("");
    setMediaKey("");
    setSelectedFile(null);
    setScheduledDate("");
    setMediaType("none");
  };

  const uploadSoftfileToR2 = async (file: File, token: string) => {
    const formData = new FormData();
    formData.append("file", file);

    setUploadingFile(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (!res.ok) throw new Error("Gagal mengunggah file ke R2");
      const data = (await res.json()) as { mediaUrl: string; mediaKey: string };
      return { url: data.mediaUrl, key: data.mediaKey };
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !scheduledDate) return;

    setLoading(true);

    // 💡 1. Buat AbortController untuk batas waktu (Timeout 15 detik)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const token = await user.getIdToken();
      let finalMediaUrl = mediaUrl;
      let finalMediaKey = mediaKey;

      // Upload file ke R2 jika ada
      if (mediaType !== "none" && uploadSource === "file" && selectedFile) {
        const uploadRes = await uploadSoftfileToR2(selectedFile, token);
        finalMediaUrl = uploadRes.url;
        finalMediaKey = uploadRes.key;
      }

      const timestamp = new Date(scheduledDate).getTime();
      const payload = {
        channelJid,
        text,
        mediaType,
        mediaUrl: mediaType !== "none" ? finalMediaUrl : null,
        mediaKey: mediaType !== "none" ? finalMediaKey : null,
        scheduledAt: timestamp,
        createdBy: user.email,
      };

      const url = editingId
        ? `${API_BASE_URL}/api/schedule/${editingId}`
        : `${API_BASE_URL}/api/schedule`;

      const method = editingId ? "PUT" : "POST";

      // 💡 2. Pasang 'signal' dari AbortController ke fetch
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal, // Pasang timeout
      });

      // 💡 3. Tangani jika response server TIDAK OK (400, 500, dsb)
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(
          (errorData as { error?: string }).error ||
            `Gagal menyimpan jadwal (HTTP ${res.status})`,
        );
      }

      // Jika Berhasil
      alert(
        editingId ? "Jadwal berhasil diperbarui!" : "Jadwal berhasil dibuat!",
      );
      resetForm();
      fetchSchedules();
    } catch (error: unknown) {
      // 💡 4. Tangani error spesifik jika terjadi timeout
      if (error instanceof Error && error.name === "AbortError") {
        alert(
          "❌ Koneksi ke server timeout (lebih dari 15 detik). Silakan coba lagi.",
        );
      } else {
        alert(
          `❌ Error: ${error instanceof Error ? error.message : "Terjadi kesalahan tidak terduga"}`,
        );
      }
    } finally {
      clearTimeout(timeoutId); // Bersihkan timeout timer
      setLoading(false); // 💡 Dipastikan SELALU kembali dari status "Menyimpan..."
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
        body: JSON.stringify({
          ...item,
          status: "pending",
          scheduledAt: new Date().getTime(),
        }),
      });

      if (res.ok) {
        alert("Pesan dijadwalkan ulang untuk dikirim!");
        fetchSchedules();
      }
    } catch (error) {
      console.error("Gagal retry pesan:", error);
    }
  };

  const handleEdit = (item: ScheduleItem) => {
    setEditingId(item.id);
    setChannelJid(item.channelJid);
    setText(item.text);
    setMediaType(item.mediaType);
    setMediaUrl(item.mediaUrl || "");
    setMediaKey(item.mediaKey || "");
    setUploadSource(item.mediaUrl ? "url" : "file");

    const dateObj = new Date(item.scheduledAt);
    dateObj.setMinutes(dateObj.getMinutes() - dateObj.getTimezoneOffset());
    setScheduledDate(dateObj.toISOString().slice(0, 16));
  };

  const handleDelete = async (id: string) => {
    if (!user || !confirm("Yakin ingin menghapus jadwal ini?")) return;

    try {
      const token = await user.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/schedule/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) fetchSchedules();
    } catch (error) {
      console.error("Gagal menghapus:", error);
    }
  };

  return (
    <div className="space-y-8 w-full">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">WA Scheduler</h1>
        <p className="text-sm text-slate-500">
          Buat dan kelola jadwal kirim pesan WhatsApp secara fleksibel.
        </p>
      </div>

      {/* FORM INPUT SCHEDULE */}
      <div className="rounded-xl border bg-white p-6 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-semibold text-slate-800">
            {editingId ? "Edit Jadwal Pesan" : "Buat Jadwal Baru"}
          </h2>
          {editingId && (
            <button
              onClick={resetForm}
              className="text-xs font-semibold text-rose-600 hover:underline"
            >
              Batal Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Target Channel / Group
              </label>
              <select
                disabled={editingId !== null}
                value={channelJid}
                onChange={(e) => setChannelJid(e.target.value)}
                className={`w-full ${
                  editingId !== null
                    ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                    : "bg-white"
                } rounded-lg border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500`}
                required
              >
                <option key="default" value="" disabled>
                  -- Pilih Channel / Group Target --
                </option>
                {CHANNELS.map((channel, index) => (
                  <option
                    key={channel.channel_jid || index}
                    value={channel.channel_jid}
                  >
                    {channel.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Waktu Pengiriman
              </label>
              <input
                type="datetime-local"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
              Pesan / Caption
            </label>
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Ketik pesan..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
              Tipe Media
            </label>
            <select
              value={mediaType}
              onChange={(e) =>
                setMediaType(e.target.value as "none" | "image" | "video")
              }
              className="w-full md:w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="none">Teks Biasa (Tanpa Media)</option>
              <option value="image">Gambar (Image)</option>
              <option value="video">Video (MP4)</option>
            </select>
          </div>

          {mediaType !== "none" && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center gap-4 border-b border-slate-200 pb-2">
                <button
                  type="button"
                  onClick={() => setUploadSource("file")}
                  className={`text-xs font-bold pb-1 transition ${
                    uploadSource === "file"
                      ? "border-b-2 border-emerald-600 text-emerald-600"
                      : "text-slate-400 hover:text-slate-600"
                  }`}
                >
                  Upload Softfile
                </button>
                <button
                  type="button"
                  onClick={() => setUploadSource("url")}
                  className={`text-xs font-bold pb-1 transition ${
                    uploadSource === "url"
                      ? "border-b-2 border-emerald-600 text-emerald-600"
                      : "text-slate-400 hover:text-slate-600"
                  }`}
                >
                  Direct URL
                </button>
              </div>

              {uploadSource === "file" ? (
                <input
                  type="file"
                  accept={
                    mediaType === "image" ? "image/*" : "video/mp4,video/*"
                  }
                  onChange={(e) =>
                    e.target.files?.[0] && setSelectedFile(e.target.files[0])
                  }
                  className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700"
                  required={!editingId && !mediaUrl}
                />
              ) : (
                <input
                  type="url"
                  placeholder="https://..."
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  required
                />
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || uploadingFile}
            className="rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:bg-slate-400"
          >
            {uploadingFile
              ? "Mengunggah Media..."
              : loading
                ? "Menyimpan..."
                : editingId
                  ? "Update Jadwal"
                  : "Simpan Jadwal"}
          </button>
        </form>
      </div>

      {/* TABEL DENGAN OVERFLOW SCROLL */}
      <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
        <div className="max-h-120 overflow-y-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="sticky top-0 bg-slate-100 border-b text-xs uppercase text-slate-500 z-10">
              <tr>
                <th className="px-6 py-3">Pesan</th>
                <th className="px-6 py-3">Media</th>
                <th className="px-6 py-3">Pembuat</th>
                <th className="px-6 py-3">Tujuan Channel</th>
                <th className="px-6 py-3">Jadwal Kirim</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {schedules.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-8 text-center text-slate-400"
                  >
                    Belum ada jadwal yang dibuat.
                  </td>
                </tr>
              ) : (
                schedules.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 max-w-xs">
                      <p className="font-medium text-slate-800 truncate">
                        {item.text}
                      </p>
                      {item.errorMessage && (
                        <p
                          className="text-xs text-rose-500 mt-1 truncate"
                          title={item.errorMessage}
                        >
                          Error: {item.errorMessage}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4 uppercase text-xs font-bold text-slate-500">
                      {item.mediaType}
                    </td>
                    <td className="px-6 py-4 text-xs font-medium text-slate-600">
                      {item.createdBy || "-"}
                    </td>
                    <td className="px-6 py-4 text-xs font-medium text-slate-600">
                      {CHANNELS.find((c) => c.channel_jid === item.channelJid)
                        ?.name || item.channelJid}
                    </td>
                    <td className="px-6 py-4 text-xs">
                      {new Date(item.scheduledAt).toLocaleString("id-ID")}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.status === "posted"
                            ? "bg-emerald-100 text-emerald-800"
                            : item.status === "pending"
                              ? "bg-amber-100 text-amber-800"
                              : item.status === "processing"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      {item.status === "failed" && (
                        <button
                          onClick={() => handleRetry(item)}
                          className="rounded px-2 py-1 text-xs font-bold bg-amber-50 text-amber-600 hover:bg-amber-100"
                        >
                          Kirim Ulang
                        </button>
                      )}
                      {item.status !== "posted" && (
                        <button
                          onClick={() => handleEdit(item)}
                          className="text-xs text-blue-600 hover:underline"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="text-xs text-rose-600 hover:underline"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
