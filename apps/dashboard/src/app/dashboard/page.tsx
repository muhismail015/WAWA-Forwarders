"use client";

import { useAuth } from "@/context/AuthContext";
import { useEffect, useState, useCallback, useMemo } from "react";
import { EventSourcePolyfill } from "event-source-polyfill";
import Link from "next/link";
import CHANNELS from "@/utils/constants/channels";

interface ScheduleItem {
  id: string;
  channelJid: string;
  text: string;
  mediaType: "none" | "image" | "video";
  scheduledAt: number;
  status: "pending" | "processing" | "posted" | "failed";
  createdBy?: string;
  errorMessage?: string;
}

export default function OverviewDashboardPage() {
  const { user } = useAuth();
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const API_BASE_URL =
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:6100";

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 60 * 1000);

    return () => clearInterval(interval);
  }, []);

  // 1. Fetch Data Awal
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
      console.error("Gagal mengambil data jadwal:", error);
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

  // 2. Realtime SSE Connection Setup
  useEffect(() => {
    if (!user) return;

    let eventSource: EventSourcePolyfill | null = null;
    const reconnectTimeout: NodeJS.Timeout | null = null;

    const connectSSE = async () => {
      try {
        // Force refresh token agar tidak expired jika SSE reconnect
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
          console.log("⚡ [SSE] Terhubung ke Backend Stream");
        };

        eventSource.onmessage = (event) => {
          try {
            if (!event.data) return;

            // 💡 Bersihkan awalan "data: " dan spasi jika ada dari EventSourcePolyfill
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

    connectSSE();

    return () => {
      if (eventSource) eventSource.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [user, fetchSchedules, API_BASE_URL]);

  // 3. Memoized Metrics
  const stats = useMemo(() => {
    const total = schedules.length;
    const pending = schedules.filter((s) => s.status === "pending").length;
    const posted = schedules.filter((s) => s.status === "posted").length;
    const failed = schedules.filter((s) => s.status === "failed").length;
    return { total, pending, posted, failed };
  }, [schedules]);

  const last24HoursSchedules = useMemo(() => {
    const twentyFourHoursAgo = now - 24 * 60 * 60 * 1000;
    return schedules.filter((item) => item.scheduledAt >= twentyFourHoursAgo);
  }, [schedules, now]);

  return (
    <div className="space-y-8 w-full">
      <div className="flex flex-col lg:flex-row w-full justify-between items-start lg:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">System Overview</h1>
          <p className="text-sm text-slate-500">
            Statistik dan aktivitas pengiriman pesan 24 jam terakhir.
          </p>
        </div>
        <Link
          href="/dashboard/schedule"
          className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition"
        >
          + Buat Jadwal Baru
        </Link>
      </div>

      {/* ANGKA RINGKASAN STATISTIK */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-400">
            Total Pesan
          </p>
          <p className="mt-2 text-3xl font-extrabold text-slate-800">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-5">
          <p className="text-xs font-bold uppercase text-amber-600">Pending</p>
          <p className="mt-2 text-3xl font-extrabold text-amber-900">
            {stats.pending}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-5">
          <p className="text-xs font-bold uppercase text-emerald-600">
            Terbaru Sukses
          </p>
          <p className="mt-2 text-3xl font-extrabold text-emerald-900">
            {stats.posted}
          </p>
        </div>
        <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-5">
          <p className="text-xs font-bold uppercase text-rose-600">
            Gagal Kirim
          </p>
          <p className="mt-2 text-3xl font-extrabold text-rose-900">
            {stats.failed}
          </p>
        </div>
      </div>

      {/* TABLE AKTIVITAS */}
      <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
        <div className="border-b bg-slate-50 px-6 py-4 flex justify-between items-center">
          <h3 className="font-semibold text-slate-800">
            Aktivitas 24 Jam Terakhir
          </h3>
          <span className="text-xs text-slate-400">
            Terjadwal & Riwayat Terbaru
          </span>
        </div>

        <div className="p-3 space-y-4 min-h-100">
          {last24HoursSchedules.length === 0 ? (
            <p className="text-center py-6 text-sm text-slate-400">
              Tidak ada aktivitas pengiriman dalam 24 jam terakhir.
            </p>
          ) : (
            <div className="overflow-x-auto overflow-y-auto max-h-100">
              <div className="space-y-3 min-w-max">
                {last24HoursSchedules.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between min-w-175 rounded-lg border border-slate-100 p-4 bg-slate-100 hover:bg-slate-200 transition"
                  >
                    <div className="space-y-1 max-w-lg">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {item.text}
                      </p>
                      <div className="flex items-center gap-3 text-xs text-slate-400">
                        <span>
                          {new Date(item.scheduledAt).toLocaleString("id-ID")}
                        </span>
                        <span>•</span>
                        <span className="max-w-38 truncate">
                          by: {item.createdBy || "-"}
                        </span>
                        <span>•</span>
                        <span className="max-w-38 truncate">
                          {CHANNELS.find(
                            (c) => c.channel_jid === item.channelJid,
                          )?.name || item.channelJid}
                        </span>
                        <span>•</span>
                        <span className="uppercase font-bold">
                          {item.mediaType}
                        </span>
                      </div>
                    </div>
                    <div>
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
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
