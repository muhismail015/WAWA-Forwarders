"use client";

import { useAuth } from "@/context/AuthContext";
import {
  API_BASE_URL,
  FETCH_TIMEOUT_MS,
  describeFetchError,
  type ScheduleItem,
} from "@/lib/schedules";
import { errorFromResponse } from "@/lib/httpError";
import { useApi } from "@/lib/api";
import { usePreview } from "@/context/PreviewContext";
import { EventSourcePolyfill } from "event-source-polyfill";
import { useCallback, useEffect, useState } from "react";

// Daftar jadwal milik user + update realtime lewat SSE (dipakai Ringkasan & Jadwal)
export function useSchedules() {
  const { user } = useAuth();
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const api = useApi();
  const { demo } = usePreview();

  const refresh = useCallback(async () => {
    if (!user) return;
    setRefreshing(true);
    try {
      const res = await api("/api/schedule", { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) throw await errorFromResponse(res);
      setSchedules((await res.json()) as ScheduleItem[]);
      setError(null);
    } catch (err) {
      console.error("Gagal mengambil jadwal:", err);
      setError(describeFetchError(err));
    } finally {
      setLoaded(true);
      setRefreshing(false);
    }
  }, [user, api]);

  // Executed on Initial Load
  useEffect(() => {
    if (!user) return;
    const timeout = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [user, refresh]);

  // Preview tidak punya SSE: muat ulang berkala supaya jadwal contoh yang jatuh tempo berganti status
  useEffect(() => {
    if (!demo) return;
    const interval = window.setInterval(() => void refresh(), 30000);
    return () => window.clearInterval(interval);
  }, [demo, refresh]);

  // KONEKSI SSE (REALTIME UPDATE)
  useEffect(() => {
    if (!user || demo) return;
    let eventSource: EventSourcePolyfill | null = null;
    let cancelled = false;

    const initSSE = async () => {
      try {
        // Force Refresh Token agar SSE tidak Unauthorized jika terputus/reconnect
        const token = await user.getIdToken(true);
        if (cancelled) return;

        eventSource = new EventSourcePolyfill(
          `${API_BASE_URL}/api/schedule/stream?token=${token}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            heartbeatTimeout: 45000,
          },
        );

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
            if (data.type === "REFRESH_SCHEDULES") void refresh();
          } catch (e) {
            console.error("❌ Gagal parse payload SSE:", e);
          }
        };

        eventSource.onerror = () => {
          // Hanya log error jika status koneksi benar-benar CLOSED (2)
          if (eventSource?.readyState === EventSourcePolyfill.CLOSED) {
            console.error("⚠️ [SSE] Koneksi terputus total.");
          }
        };
      } catch (err) {
        console.error("Gagal inisialisasi SSE:", err);
      }
    };

    void initSSE();

    return () => {
      cancelled = true;
      eventSource?.close();
    };
  }, [user, demo, refresh]);

  return { schedules, loaded, error, refreshing, refresh };
}
